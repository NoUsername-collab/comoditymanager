/*
 * Guest requests (migrations 105, 132): a free message, or one of the things
 * guests ask for most, where their own words are optional. Reception takes a
 * request (seen) and marks it done; the guest sees each step.
 */

export const GUEST_RECEPTION_REQUEST_MAX = 400;
/** Requests one stay may send in all; past it, the guest is asked to call. */
export const GUEST_RECEPTION_REQUEST_LIMIT = 20;

/** The quick requests, in the order guests see them. */
export const GUEST_QUICK_REQUEST_KINDS = [
  "towels",
  "toiletries",
  "bedding",
  "cleaning",
  "maintenance",
  "late_checkout",
  "taxi",
] as const;
export type GuestQuickRequestKind = (typeof GUEST_QUICK_REQUEST_KINDS)[number];
export type GuestRequestKind = "message" | GuestQuickRequestKind;

export const GUEST_REQUEST_ICONS: Record<GuestRequestKind, string> = {
  message: "💬",
  towels: "🧺",
  toiletries: "🧴",
  bedding: "🛏️",
  cleaning: "🧹",
  maintenance: "🔧",
  late_checkout: "🕐",
  taxi: "🚕",
};

export type GuestReceptionRequestStatus = "pending" | "seen" | "done";

export type GuestReceptionRequestSnapshot = {
  id: string;
  kind: GuestRequestKind;
  /** The guest's words; may be empty for a quick request. */
  message: string;
  status: GuestReceptionRequestStatus;
  createdAt: string;
  handledAt: string | null;
};

/** A request as staff see it on the requests page: with its stay. */
export type StaffGuestRequest = GuestReceptionRequestSnapshot & {
  bookingId: string;
  guestName: string;
  roomLabels: string[];
  checkIn: string;
  checkOut: string;
};

export function isGuestRequestKind(raw: unknown): raw is GuestRequestKind {
  return raw === "message" || GUEST_QUICK_REQUEST_KINDS.includes(raw as GuestQuickRequestKind);
}

export function guestRequestFromRow(row: Record<string, unknown>): GuestReceptionRequestSnapshot {
  const status = row.status;
  return {
    id: String(row.id),
    kind: isGuestRequestKind(row.kind) ? row.kind : "message",
    message: typeof row.message === "string" ? row.message : "",
    status: status === "seen" || status === "done" ? status : "pending",
    createdAt: String(row.created_at),
    handledAt: typeof row.handled_at === "string" ? row.handled_at : null,
  };
}

/**
 * Whether the stay already has this quick request open, so a second tap does
 * not send it twice. A free message can always be sent again.
 */
export function hasOpenRequestOfKind(
  requests: Pick<GuestReceptionRequestSnapshot, "kind" | "status">[],
  kind: GuestRequestKind,
): boolean {
  return kind !== "message" && requests.some((r) => r.kind === kind && r.status !== "done");
}

/** The quick requests a property offers; all of them until it picks. */
export function offeredQuickRequests(
  kinds: readonly string[] | undefined,
): GuestQuickRequestKind[] {
  if (!kinds) return [...GUEST_QUICK_REQUEST_KINDS];
  return GUEST_QUICK_REQUEST_KINDS.filter((kind) => kinds.includes(kind));
}

/** Open requests first (new before taken, oldest first), then the handled ones, newest first. */
export function sortStaffRequests<T extends GuestReceptionRequestSnapshot>(requests: T[]): T[] {
  const rank = { pending: 0, seen: 1, done: 2 } as const;
  return [...requests].sort((a, b) => {
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return a.status === "done"
      ? b.createdAt.localeCompare(a.createdAt)
      : a.createdAt.localeCompare(b.createdAt);
  });
}
