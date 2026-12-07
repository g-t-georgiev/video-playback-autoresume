/** Formats a date as `HH:MM`, or `--:--` when no date is given. */
export function formatClock(date: Date | null): string {
  if (!date) return "--:--";

  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}
