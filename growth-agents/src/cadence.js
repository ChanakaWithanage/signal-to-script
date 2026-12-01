const FIRST_REVIEW_DAY = Date.UTC(2026, 11, 1) / 86_400_000;
export const REVIEW_INTERVAL_DAYS = 3;

export function isReviewDay(timestamp) {
  const elapsedDays = Math.floor(timestamp / 86_400_000) - FIRST_REVIEW_DAY;
  return elapsedDays >= 0 && elapsedDays % REVIEW_INTERVAL_DAYS === 0;
}
