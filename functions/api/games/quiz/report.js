import { errorJson, json, readJsonBody } from '../../../_lib/response.js';
import { authenticateRequest } from '../../../_lib/telegramAuth.js';
import { checkRateLimit, rateLimitErrorResponse } from '../../../_lib/rateLimit.js';

export async function onRequestPost(context) {
  const auth = await authenticateRequest(context);
  if (!auth.ok) return auth.response;

  let body = {};
  try {
    body = await readJsonBody(context.request);
  } catch {
    return errorJson('INVALID_BODY', 'Invalid JSON body.', 400);
  }

  const { db, tgUser } = auth;
  const now = Date.now();
  const rl = await checkRateLimit(db, `quiz_report:${tgUser.telegramId}`, 10, 60_000, now, {
    failClosed: true,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl, 'Too many reports. Please wait.');
  }

  const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : '';
  if (!questionId || reason.length < 3) {
    return errorJson('INVALID_REPORT', 'Question ID and reason required.', 400);
  }

  const reportId = crypto.randomUUID ? crypto.randomUUID() : `qrep_${now}`;
  await db
    .prepare(
      `INSERT INTO quiz_reports (id, question_id, telegram_id, reason, status, created_at)
       VALUES (?, ?, ?, ?, 'open', ?)`
    )
    .bind(reportId, questionId, tgUser.telegramId, reason, now)
    .run();

  return json({ ok: true, reportId });
}
