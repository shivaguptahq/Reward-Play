export const DIAMONDS_PER_UNIT = 1000;
export const RUPEES_PER_UNIT = 100;
export const MIN_WITHDRAW = 1000;
export const MAX_WITHDRAW = 100000;
export const PROCESSING_TEXT = 'Withdrawal can take up to 24 to 72 hours';

export function computeRupeesTruncated(diamonds) {
  const safe = Number(diamonds);
  if (!Number.isFinite(safe) || safe <= 0) return 0;
  const paise = Math.floor((safe * RUPEES_PER_UNIT * 100) / DIAMONDS_PER_UNIT);
  return paise / 100;
}

export function formatRupeesTruncated(diamonds) {
  return computeRupeesTruncated(diamonds).toFixed(2);
}
