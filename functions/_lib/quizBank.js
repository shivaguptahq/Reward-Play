import { QUIZ_DATA_PART_1 } from './quizData1.js';
import { QUIZ_DATA_PART_2 } from './quizData2.js';
import { QUIZ_DATA_PART_3 } from './quizData3.js';

export const QUIZ_CATEGORIES = [
  'General Knowledge',
  'Science',
  'Geography',
  'History',
  'Sports',
  'Technology',
  'Animals',
  'Space',
  'Everyday Knowledge',
  'Entertainment',
  'Mixed',
];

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

const BUILTIN_BY_ID = new Map(BUILTIN_QUIZ_BANK.map((q) => [q.id, q]));

function seededHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithSeed(arr, seedStr) {
  const copy = [...arr];
  let s = seededHash(seedStr) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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
  } catch {
    // Graceful fallback if quiz_questions empty/unmigrated
  }
  return map;
}

function pickByDifficulty({ pool, excludedIds, seed }) {
  const freshPool = pool.filter((q) => !excludedIds.has(q.id));
  const fallbackPool = freshPool.length >= 15 ? freshPool : pool;

  const pickBucket = (diff, count, alreadyPickedIds, bucketSeed) => {
    const primary = fallbackPool.filter((q) => q.difficulty === diff && !alreadyPickedIds.has(q.id));
    const secondary = pool.filter((q) => q.difficulty === diff && !alreadyPickedIds.has(q.id));
    const combined = shuffleWithSeed(primary.length >= count ? primary : secondary, bucketSeed);
    const chosen = combined.slice(0, count);
    chosen.forEach((q) => alreadyPickedIds.add(q.id));
    return chosen;
  };

  const pickedIds = new Set();
  const easy = pickBucket('easy', 7, pickedIds, `${seed}_e`);
  const medium = pickBucket('medium', 2, pickedIds, `${seed}_m`);
  const moderate = pickBucket('moderate', 1, pickedIds, `${seed}_mod`);

  // Order: first 3 are ALWAYS easy (Section 12C), then remaining 4 easy, 2 medium, 1 moderate
  const openingEasy = easy.slice(0, 3);
  const rest = shuffleWithSeed([...easy.slice(3), ...medium, ...moderate], `${seed}_rest`);
  let combined = [...openingEasy, ...rest];

  // Guarantee exact count of 10 unique questions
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
  return combined.slice(0, 10);
}

export async function selectQuizQuestions({
  db,
  telegramId,
  category = 'Mixed',
  mode = 'standard',
  dayUtc = new Date().toISOString().slice(0, 10),
  sessionSeed = `${Date.now()}`,
}) {
  const bankMap = await loadMergedQuizBank(db);
  const activeAll = Array.from(bankMap.values()).filter(
    (q) => q.active && Array.isArray(q.options) && q.options.length === 4 && q.correctId >= 0 && q.correctId < 4
  );

  // Daily Challenge shares the exact same 10 questions across all users per UTC day
  if (mode === 'daily') {
    if (db) {
      const existingDaily = await db
        .prepare('SELECT question_ids_json FROM quiz_daily_sets WHERE day_utc = ? LIMIT 1')
        .bind(dayUtc)
        .first();
      if (existingDaily?.question_ids_json) {
        try {
          const ids = JSON.parse(existingDaily.question_ids_json);
          const resolved = ids.map((id) => bankMap.get(id)).filter((q) => q && q.active);
          if (resolved.length === 10) {
            return { questions: resolved, nextQuizSeq: 0 };
          }
        } catch {
          // regenerate below if invalid
        }
      }
    }

    const dailyChosen = pickByDifficulty({
      pool: activeAll,
      excludedIds: new Set(),
      seed: `daily_challenge_${dayUtc}`,
    });

    if (db && dailyChosen.length === 10) {
      await db
        .prepare(
          'INSERT OR IGNORE INTO quiz_daily_sets (day_utc, question_ids_json, created_at) VALUES (?, ?, ?)'
        )
        .bind(dayUtc, JSON.stringify(dailyChosen.map((q) => q.id)), Date.now())
        .run()
        .catch(() => {});
    }
    return { questions: dailyChosen, nextQuizSeq: 0 };
  }

  // Exclude questions user saw in the last 20 quizzes
  const excludedIds = new Set();
  let nextQuizSeq = 1;
  if (db && telegramId) {
    const maxRow = await db
      .prepare('SELECT MAX(quiz_seq) AS maxSeq FROM quiz_question_history WHERE telegram_id = ?')
      .bind(telegramId)
      .first();
    const maxSeq = Number(maxRow?.maxSeq || 0);
    nextQuizSeq = maxSeq + 1;
    const minRecentSeq = Math.max(1, maxSeq - 19);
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

  const normalizedCat = QUIZ_CATEGORIES.includes(category) ? category : 'Mixed';
  const catPool =
    normalizedCat === 'Mixed'
      ? activeAll
      : activeAll.filter((q) => q.category === normalizedCat);

  const selected = pickByDifficulty({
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
