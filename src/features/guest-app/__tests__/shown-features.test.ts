import { describe, expect, it } from "vitest";
import { DEFAULT_GUEST_APP_SETTINGS } from "@/domain/guest-app/defaults";
import type { GuestAppFeatureId } from "@/domain/guest-app/types";
import { shownGuestAppFeatures } from "@/features/guest-app/feature-labels";
import type { GuestAppResolvedContext } from "@/services/guest-app/resolve-context";

function context(overrides: Partial<GuestAppResolvedContext> = {}): GuestAppResolvedContext {
  return {
    settings: DEFAULT_GUEST_APP_SETTINGS,
    booking: { totalPrice: null } as GuestAppResolvedContext["booking"],
    locale: "ro",
    hotel: {},
    wifi: {},
    travelTips: [],
    facilities: [],
    services: [],
    menu: [],
    galleryItems: [],
    greenStay: { enabled: false },
    precheckinSubmitted: false,
    precheckinPrefill: {} as GuestAppResolvedContext["precheckinPrefill"],
    greenStayPendingDates: [],
    feedbackSubmitted: false,
    receptionRequests: [],
    stayHours: null,
    currency: "RON",
    ordering: { enabled: false, open: false },
    orders: [],
    charges: [],
    ...overrides,
  };
}

const ids = (ctx: GuestAppResolvedContext): GuestAppFeatureId[] =>
  shownGuestAppFeatures(ctx).map((feature) => feature.id);

describe("the sections a guest sees", () => {
  it("leaves out a section with nothing in it yet", () => {
    expect(ids(context())).toEqual(["online_checkin", "services"]);
  });

  it("always shows Services, where a guest asks reception for things, even with no services listed", () => {
    expect(ids(context({ services: [] }))).toContain("services");
  });

  it("brings a section in once it has content", () => {
    expect(
      ids(
        context({
          wifi: { networkName: "Casa", password: "secret" },
          travelTips: ["Lacul e la 5 minute"],
          hotel: { phone: "+40 700 000 000" },
        }),
      ),
    ).toEqual(["hotel_info", "online_checkin", "wifi", "services", "travel_tips"]);
  });

  it("shows the menu once it has a dish, after the facilities", () => {
    const menu = [{ id: "c", name: "Mic dejun", note: "", hours: "", dishes: [] }];
    expect(ids(context({ menu, facilities: [{ title: "Piscină" }] }))).toEqual([
      "online_checkin",
      "facilities",
      "dining",
      "services",
    ]);
  });

  it("keeps a section the property switched off out, whatever it holds", () => {
    const settings = {
      ...DEFAULT_GUEST_APP_SETTINGS,
      features: DEFAULT_GUEST_APP_SETTINGS.features.map((feature) =>
        feature.id === "wifi" ? { ...feature, state: "hidden" as const } : feature,
      ),
    };
    expect(ids(context({ settings, wifi: { networkName: "Casa" } }))).not.toContain("wifi");
  });
});
