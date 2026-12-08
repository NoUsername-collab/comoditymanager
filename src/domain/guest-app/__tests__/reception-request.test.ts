import { describe, expect, it } from "vitest";
import {
  GUEST_QUICK_REQUEST_KINDS,
  guestRequestFromRow,
  hasOpenRequestOfKind,
  offeredQuickRequests,
  sortStaffRequests,
  type GuestReceptionRequestSnapshot,
} from "@/domain/guest-app/reception-request";
import { guestReceptionRequestInputSchema } from "@/domain/guest-app/stay-action-schemas";
import { parseGuestAppSettingsInput } from "@/domain/settings/schemas/guest-app";
import { DEFAULT_GUEST_APP_SETTINGS } from "@/domain/guest-app/defaults";

function request(
  partial: Partial<GuestReceptionRequestSnapshot> & { id: string },
): GuestReceptionRequestSnapshot {
  return {
    kind: "message",
    message: "",
    status: "pending",
    createdAt: "2026-12-08T10:00:00.000Z",
    handledAt: null,
    ...partial,
  };
}

describe("guest requests", () => {
  it("reads a row, falling back to a pending message for anything unknown", () => {
    expect(
      guestRequestFromRow({
        id: "a",
        kind: "towels",
        message: "",
        status: "done",
        created_at: "2026-12-08T10:00:00Z",
        handled_at: "2026-12-08T10:05:00Z",
      }),
    ).toEqual({
      id: "a",
      kind: "towels",
      message: "",
      status: "done",
      createdAt: "2026-12-08T10:00:00Z",
      handledAt: "2026-12-08T10:05:00Z",
    });
    const odd = guestRequestFromRow({ id: "b", kind: "spa", status: "lost", created_at: "x" });
    expect(odd.kind).toBe("message");
    expect(odd.status).toBe("pending");
    expect(odd.handledAt).toBeNull();
  });

  it("does not send the same quick request twice while it is open; a message always goes", () => {
    const sent = [
      { kind: "towels" as const, status: "seen" as const },
      { kind: "taxi" as const, status: "done" as const },
      { kind: "message" as const, status: "pending" as const },
    ];
    expect(hasOpenRequestOfKind(sent, "towels")).toBe(true);
    expect(hasOpenRequestOfKind(sent, "taxi")).toBe(false);
    expect(hasOpenRequestOfKind(sent, "cleaning")).toBe(false);
    expect(hasOpenRequestOfKind(sent, "message")).toBe(false);
  });

  it("offers every quick request until the owner picks, then the picked ones in order", () => {
    expect(offeredQuickRequests(undefined)).toEqual([...GUEST_QUICK_REQUEST_KINDS]);
    expect(offeredQuickRequests([])).toEqual([]);
    expect(offeredQuickRequests(["taxi", "spa", "towels"])).toEqual(["towels", "taxi"]);
  });

  it("lists new requests first, oldest first, then taken ones, then done ones newest first", () => {
    const sorted = sortStaffRequests([
      request({ id: "done-old", status: "done", createdAt: "2026-12-08T08:00:00Z" }),
      request({ id: "seen", status: "seen", createdAt: "2026-12-08T07:00:00Z" }),
      request({ id: "new-late", createdAt: "2026-12-08T11:00:00Z" }),
      request({ id: "done-new", status: "done", createdAt: "2026-12-08T09:00:00Z" }),
      request({ id: "new-early", createdAt: "2026-12-08T09:30:00Z" }),
    ]);
    expect(sorted.map((r) => r.id)).toEqual([
      "new-early",
      "new-late",
      "seen",
      "done-new",
      "done-old",
    ]);
  });

  it("needs words for a free message but not for a quick request", () => {
    const code = "abcde-fghijk";
    expect(
      guestReceptionRequestInputSchema.safeParse({ accessCode: code, message: "x" }).success,
    ).toBe(false);
    const quick = guestReceptionRequestInputSchema.safeParse({
      accessCode: code,
      kind: "towels",
      message: "  ",
    });
    expect(quick.success && quick.data).toEqual({ accessCode: code, kind: "towels", message: "" });
    const plain = guestReceptionRequestInputSchema.safeParse({
      accessCode: code,
      message: "Hi there",
    });
    expect(plain.success && plain.data.kind).toBe("message");
    expect(
      guestReceptionRequestInputSchema.safeParse({ accessCode: code, kind: "spa", message: "x" })
        .success,
    ).toBe(false);
  });

  it("saves the quick requests a property offers and refuses unknown ones", () => {
    const base = {
      enabled: true,
      usePrimaryContact: true,
      appearance: {},
      features: DEFAULT_GUEST_APP_SETTINGS.features,
      content: { requests: { kinds: ["towels", "taxi"] } },
    };
    expect(parseGuestAppSettingsInput(base).ok).toBe(true);
    expect(
      parseGuestAppSettingsInput({ ...base, content: { requests: { kinds: ["spa"] } } }).ok,
    ).toBe(false);
  });
});

describe("guestReceptionRequestInputSchema", () => {
  it("accepts a short note", () => {
    const parsed = guestReceptionRequestInputSchema.safeParse({
      accessCode: "abcd1234",
      message: "  Prosoape, vă rog  ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.message).toBe("Prosoape, vă rog");
  });

  it("rejects a one-character note", () => {
    expect(
      guestReceptionRequestInputSchema.safeParse({
        accessCode: "abcd1234",
        message: "a",
      }).success,
    ).toBe(false);
  });
});
