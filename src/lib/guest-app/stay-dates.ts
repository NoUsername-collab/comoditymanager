function dayMs(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00`).getTime();
}

export function daysUntilDate(today: string, target: string): number {
  return Math.round((dayMs(target) - dayMs(today)) / 86_400_000);
}
