export const DAILY_QUOTES: readonly string[] = [
  'Simplicity is about subtracting the obvious and adding the meaningful.',
  'Focus is a matter of deciding what things you are not going to do.',
  'Small daily improvements over time lead to stunning results.',
  'Do one thing at a time, and do it well.',
  'Clarity precedes mastery.',
  'What gets measured gets improved.',
  'Slow is smooth, and smooth is fast.',
  'Start where you are. Use what you have. Do what you can.',
  'Action cures fear; momentum cures doubt.',
  'Protect your attention like your time depends on it.',
  'Make it work, make it right, make it fast.',
  'Consistency beats intensity when intensity fades.',
  'Less noise, more signal.',
  'A calm mind brings inner strength and self-confidence.',
  'Great work is built in quiet, uninterrupted hours.',
  'Done is better than perfect.',
  'The best time to start was yesterday; the next best time is now.',
  'Discipline is choosing between what you want now and what you want most.',
  'Stay curious, stay humble, keep shipping.',
  'Energy flows where attention goes.',
  'Order your space, quiet your mind.',
  'Progress, not perfection.',
  'Say no to good so you can say yes to great.',
  'Think long-term; execute today.',
  'Every expert was once a beginner who refused to quit.',
  'Rest is part of the work, not the opposite of it.',
  'Build things you would want to use every day.',
  'Keep the main thing the main thing.',
  'Today is a fresh page.',
  'Deep work compounds quietly.',
];

/** Same quote all day, or the user's own. */
export function pickDailyQuote(dateKey: string, offset = 0, custom?: string): string {
  const trimmed = custom?.trim();
  if (trimmed) return trimmed;
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const idx = (hash + offset) % DAILY_QUOTES.length;
  return DAILY_QUOTES[idx];
}
