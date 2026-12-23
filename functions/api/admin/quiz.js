import { errorJson, json, readJsonBody } from '../../_lib/response.js';
import { requireAdminRequest } from '../../_lib/telegramAuth.js';
import { QUIZ_CATEGORIES, loadMergedQuizBank } from '../../_lib/quizBank.js';

export async function onRequestGet(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  const { db } = auth;
  const url = new URL(context.request.url);
  const category = (url.searchParams.get('category') || '').trim();
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();

  const bank = await loadMergedQuizBank(db);
  let items = Array.from(bank.values());
  if (category) items = items.filter((item) => item.category === category);
  if (q) {
    items = items.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q)
    );
  }

  const reports = await db
    .prepare('SELECT * FROM quiz_reports ORDER BY created_at DESC LIMIT 50')
    .all();

  return json({
    ok: true,
    totalCount: bank.size,
    categories: QUIZ_CATEGORIES,
    questions: items.slice(0, 60),
    reports: reports?.results || [],
  });
}

export async function onRequestPost(context) {
  const auth = await requireAdminRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db } = auth;
  const now = Date.now();
  const action = String(body.action || 'upsert');

  if (action === 'toggle') {
    const id = String(body.id || '').trim();
    const bank = await loadMergedQuizBank(db);
    const existing = bank.get(id);
    if (!existing) return errorJson('NOT_FOUND', 'Question not found.', 404);
    const active = body.active ? 1 : 0;
    await db
      .prepare(
        `INSERT INTO quiz_questions (id, category, difficulty, question_text, options_json, correct_id, explanation, language, source, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET active = excluded.active, updated_at = excluded.updated_at`
      )
      .bind(
        id,
        existing.category,
        existing.difficulty,
        existing.text,
        JSON.stringify(existing.options),
        existing.correctId,
        existing.explanation,
        existing.language || 'en',
        existing.source || 'admin',
        active,
        now,
        now
      )
      .run();
    return json({ ok: true, id, active: Boolean(active) });
  }

  if (action === 'resolve_report') {
    const reportId = String(body.reportId || '').trim();
    await db
      .prepare("UPDATE quiz_reports SET status = 'resolved' WHERE id = ?")
      .bind(reportId)
      .run();
    return json({ ok: true, reportId });
  }

  // Upsert question (add or edit)
  const id = String(body.id || `custom_${now}`).trim().slice(0, 48);
  const category = QUIZ_CATEGORIES.includes(body.category) ? body.category : 'General Knowledge';
  const difficulty = ['easy', 'medium', 'moderate'].includes(body.difficulty)
    ? body.difficulty
    : 'easy';
  const text = String(body.text || '').trim();
  const options = Array.isArray(body.options) ? body.options.map((o) => String(o).trim()) : [];
  const correctId = Number(body.correctId);
  const explanation = String(body.explanation || '').trim();

  if (text.length < 6 || options.length !== 4 || options.some((o) => !o) || !Number.isInteger(correctId) || correctId < 0 || correctId > 3) {
    return errorJson('INVALID_QUESTION', 'Provide text, 4 non-empty options, and correctId (0-3).', 400);
  }

  await db
    .prepare(
      `INSERT INTO quiz_questions (id, category, difficulty, question_text, options_json, correct_id, explanation, language, source, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'en', 'admin', 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         category = excluded.category,
         difficulty = excluded.difficulty,
         question_text = excluded.question_text,
         options_json = excluded.options_json,
         correct_id = excluded.correct_id,
         explanation = excluded.explanation,
         active = 1,
         updated_at = excluded.updated_at`
    )
    .bind(id, category, difficulty, text, JSON.stringify(options), correctId, explanation || 'Verified answer.', now, now)
    .run();

  return json({ ok: true, id });
}
