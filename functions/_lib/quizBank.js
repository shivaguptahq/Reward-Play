import { QUIZ_DATA_PART_1 } from './quizData1.js';
import { QUIZ_DATA_PART_2 } from './quizData2.js';
import { QUIZ_DATA_PART_3 } from './quizData3.js';

export const QUIZ_CATEGORIES = [
  'General Knowledge',
  'Science',
  'Sports',
  'India',
  'Technology',
];

export const DIFFICULTY_TENTHS = {
  easy: 2,   // 0.2 diamonds
  medium: 3, // 0.3 diamonds
  hard: 5,   // 0.5 diamonds
};

function hydrateTuple(tuple) {
  return {
    id: tuple[0],
    category: tuple[1],
    difficulty: tuple[2],
    text: tuple[3],
    options: tuple[4],
    correctId: tuple[5],
    explanation: tuple[6],
    language: 'en',
    source: 'RewardPlay Verified Bank',
    active: true,
  };
}

export const BUILTIN_QUIZ_BANK = [
  ...QUIZ_DATA_PART_1,
  ...QUIZ_DATA_PART_2,
  ...QUIZ_DATA_PART_3,
].map(hydrateTuple);

export const BUILTIN_BY_ID = new Map(BUILTIN_QUIZ_BANK.map((q) => [q.id, q]));

function seededHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffleWithSeed(arr, seedStr) {
  const copy = [...arr];
  let s = seededHash(seedStr) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Shuffles the 4 options for a question and returns the new `options` array and updated `correctId`.
 */
export function shuffleQuestionOptions(question, seedStr) {
  const opts = Array.isArray(question.options) ? question.options : [];
  const origCorrectIdx = Number(question.correctId || 0);
  const indexed = opts.map((text, origIdx) => ({
    text,
    isCorrect: origIdx === origCorrectIdx,
  }));
  const mixed = shuffleWithSeed(indexed, `${seedStr}_opts_${question.id}`);
  const nextCorrectId = mixed.findIndex((item) => item.isCorrect);
  return {
    ...question,
    options: mixed.map((item) => item.text),
    correctId: nextCorrectId >= 0 ? nextCorrectId : 0,
  };
}

export async function loadMergedQuizBank(db) {
  const map = new Map(BUILTIN_BY_ID);
  if (!db) return map;
  try {
    const res = await db.prepare('SELECT * FROM quiz_questions').all();
    for (const row of res?.results || []) {
      let opts = ['Option A', 'Option B', 'Option C', 'Option D'];
      try {
        opts = JSON.parse(row.options_json);
      } catch {
        // ignore
      }
      if (QUIZ_CATEGORIES.includes(row.category)) {
        map.set(row.id, {
          id: row.id,
          category: row.category,
          difficulty: row.difficulty,
          text: row.question_text,
          options: Array.isArray(opts) ? opts : [],
          correctId: Number(row.correct_id || 0),
          explanation: row.explanation || '',
          language: row.language || 'en',
          source: row.source || 'admin',
          active: Boolean(row.active),
        });
      }
    }
  } catch {
    // Graceful fallback if quiz_questions empty/unmigrated
  }
  return map;
}

/**
 * Selects 10 unique random questions per game: 3 easy, 4 medium, 3 hard,
 * avoiding repeats against `excludedIds` while keeping exact 3/4/3 distribution.
 */
export function pickByDifficulty343({ pool, excludedIds, seed }) {
  const pickBucket = (diff, count, alreadyPickedIds, bucketSeed) => {
    const unseen = shuffleWithSeed(
      pool.filter((q) => q.difficulty === diff && !excludedIds.has(q.id) && !alreadyPickedIds.has(q.id)),
      `${bucketSeed}_unseen`
    );
    const chosen = unseen.slice(0, count);
    chosen.forEach((q) => alreadyPickedIds.add(q.id));

    if (chosen.length < count) {
      const seenFallback = shuffleWithSeed(
        pool.filter((q) => q.difficulty === diff && !alreadyPickedIds.has(q.id)),
        `${bucketSeed}_fallback`
      );
      for (const q of seenFallback) {
        if (chosen.length >= count) break;
        chosen.push(q);
        alreadyPickedIds.add(q.id);
      }
    }
    return chosen;
  };

  const pickedIds = new Set();
  const easy = pickBucket('easy', 3, pickedIds, `${seed}_e`);
  const medium = pickBucket('medium', 4, pickedIds, `${seed}_m`);
  const hard = pickBucket('hard', 3, pickedIds, `${seed}_h`);

  let combined = shuffleWithSeed([...easy, ...medium, ...hard], `${seed}_order`);

  if (combined.length < 10) {
    const extras = shuffleWithSeed(
      pool.filter((q) => !pickedIds.has(q.id)),
      `${seed}_extra`
    );
    for (const q of extras) {
      if (combined.length >= 10) break;
      combined.push(q);
      pickedIds.add(q.id);
    }
  }

  return combined.slice(0, 10).map((q) => shuffleQuestionOptions(q, seed));
}

export async function selectQuizQuestions({
  db,
  telegramId,
  category = 'General Knowledge',
  sessionSeed = `${Date.now()}`,
}) {
  const bankMap = await loadMergedQuizBank(db);
  const activeAll = Array.from(bankMap.values()).filter(
    (q) => q.active && Array.isArray(q.options) && q.options.length === 4 && q.correctId >= 0 && q.correctId < 4
  );

  // Exclude recently seen questions when possible
  const excludedIds = new Set();
  let nextQuizSeq = 1;
  if (db && telegramId) {
    const maxRow = await db
      .prepare('SELECT MAX(quiz_seq) AS maxSeq FROM quiz_question_history WHERE telegram_id = ?')
      .bind(telegramId)
      .first();
    const maxSeq = Number(maxRow?.maxSeq || 0);
    nextQuizSeq = maxSeq + 1;
    const minRecentSeq = Math.max(1, maxSeq - 1);
    const seenRows = await db
      .prepare(
        'SELECT question_id FROM quiz_question_history WHERE telegram_id = ? AND quiz_seq >= ?'
      )
      .bind(telegramId, minRecentSeq)
      .all();
    for (const r of seenRows?.results || []) {
      excludedIds.add(r.question_id);
    }
  }

  const normalizedCat = QUIZ_CATEGORIES.includes(category) ? category : QUIZ_CATEGORIES[0];
  const catPool = activeAll.filter((q) => q.category === normalizedCat);

  const selected = pickByDifficulty343({
    pool: catPool.length >= 10 ? catPool : activeAll,
    excludedIds,
    seed: `${sessionSeed}_${normalizedCat}`,
  });

  return { questions: selected, nextQuizSeq };
}

export function stripQuestionAnswers(questions) {
  return questions.map((q, index) => ({
    index,
    id: q.id,
    category: q.category,
    difficulty: q.difficulty,
    text: q.text,
    options: q.options,
  }));
}
