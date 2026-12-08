/** How long identity documents are kept after a guest's last stay (months). */
export const GUEST_RETENTION_DEFAULT_MONTHS = 60;

/** The periods an owner can choose; the database accepts 6 to 120. */
export const GUEST_RETENTION_CHOICES = [12, 24, 36, 60, 120] as const;

export function isGuestRetentionMonths(value: number): boolean {
  return Number.isInteger(value) && value >= 6 && value <= 120;
}

/**
 * The shortest period the law allows a property: in Romania the arrival and
 * departure forms are kept 5 years (HG 237/2001), so their documents too. The
 * database applies the same floor when it purges (migration 125).
 */
export function minimumGuestRetentionMonths(country: string | null | undefined): number {
  return (country ?? "RO").toUpperCase() === "RO" ? 60 : 6;
}

/** The periods this property may choose. */
export function guestRetentionChoices(country: string | null | undefined): number[] {
  const minimum = minimumGuestRetentionMonths(country);
  return GUEST_RETENTION_CHOICES.filter((months) => months >= minimum);
}

/** Whether this property may keep documents this long (no shorter than the law). */
export function isAllowedGuestRetention(
  months: number,
  country: string | null | undefined,
): boolean {
  return isGuestRetentionMonths(months) && months >= minimumGuestRetentionMonths(country);
}

/** The file name a guest's data export is saved under. */
export function guestExportFileName(guestId: string, today: string): string {
  return `oaspete-${guestId.slice(0, 8)}-${today}.json`;
}
