import { describe, expect, it } from "vitest";
import { guestHomePrimaryAction } from "../home-actions";
import type { GuestAppFeatureDef, GuestAppFeatureId } from "../types";

const live = (...ids: GuestAppFeatureId[]) =>
  ids.map((id) => ({ id, state: "live" }) as GuestAppFeatureDef);

const stay = {
  checkIn: "2026-06-15",
  checkOut: "2026-06-18",
  hasWifiCredentials: true,
  wifiCardShown: false,
};

describe("the home screen's one main action", () => {
  it("asks for check-in before arrival, and says so on the day", () => {
    const features = live("online_checkin", "wifi");
    expect(
      guestHomePrimaryAction({ ...stay, today: "2026-06-10", checkedInAt: null, features }),
    ).toEqual({ featureId: "online_checkin", labelKey: "ctaPrepareCheckin" });
    expect(
      guestHomePrimaryAction({ ...stay, today: "2026-06-15", checkedInAt: null, features }),
    ).toEqual({ featureId: "online_checkin", labelKey: "ctaCheckinToday" });
  });

  it("points at the Wi‑Fi once in, unless its card is already on the screen", () => {
    const features = live("wifi", "travel_tips");
    const inHouse = { ...stay, today: "2026-06-16", checkedInAt: "2026-06-15T14:00:00Z", features };
    expect(guestHomePrimaryAction(inHouse)?.featureId).toBe("wifi");
    expect(guestHomePrimaryAction({ ...inHouse, wifiCardShown: true })).toEqual({
      featureId: "travel_tips",
      labelKey: "ctaSeeTips",
    });
  });

  it("has none on the day of departure, which has its own panel", () => {
    expect(
      guestHomePrimaryAction({
        ...stay,
        today: "2026-06-18",
        checkedInAt: "2026-06-15T14:00:00Z",
        features: live("wifi", "travel_tips"),
      }),
    ).toBeNull();
  });

  it("skips a section the property hides", () => {
    expect(
      guestHomePrimaryAction({
        ...stay,
        today: "2026-06-10",
        checkedInAt: null,
        features: [{ id: "online_checkin", state: "hidden" } as GuestAppFeatureDef],
        hasWifiCredentials: false,
      }),
    ).toBeNull();
  });
});
