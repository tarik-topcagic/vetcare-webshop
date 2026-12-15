export function daysUntilLabel(days: number): string {
  if (days === 1) return 'sutra';
  const mod100 = days % 100;
  const mod10 = days % 10;
  const suffix = mod10 === 1 && mod100 !== 11 ? 'dan' : 'dana';
  return `za ${days} ${suffix}`;
}
