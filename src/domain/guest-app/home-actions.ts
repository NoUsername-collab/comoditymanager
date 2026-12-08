import type { GuestAppFeatureDef, GuestAppFeatureId } from "./types";
import { isGuestDepartureDay, resolveGuestStayPhase } from "./stay-milestone";

type HomeActionLabelKey = "ctaCheckinToday" | "ctaPrepareCheckin" | "ctaConnectWifi" | "ctaSeeTips";

/** The one thing the home screen asks the guest to do now, as a section of the app. */
export type GuestHomePrimaryAction = {
  featureId: GuestAppFeatureId;
  /** Key under `guestApp.home`. */
  labelKey: HomeActionLabelKey;
};

function shown(features: GuestAppFeatureDef[], id: GuestAppFeatureId): boolean {
  return features.some((feature) => feature.id === id && feature.state !== "hidden");
}

/**
 * The home screen's main button, for the moment of the stay: check in before
 * arriving, then the Wi‑Fi, then what to do nearby. None on the day of
 * departure, which has its own panel, and none for the Wi‑Fi while its card is
 * already on the screen.
 */
export function guestHomePrimaryAction(input: {
  today: string;
  checkIn: string;
  checkOut: string;
  checkedInAt: string | null;
  features: GuestAppFeatureDef[];
  hasWifiCredentials: boolean;
  wifiCardShown: boolean;
}): GuestHomePrimaryAction | null {
  const { today, checkIn, checkOut, checkedInAt, features } = input;
  if (isGuestDepartureDay({ today, checkOut, checkedInAt })) return null;
  const phase = resolveGuestStayPhase({ today, checkIn, checkOut, checkedInAt });

  if (phase === "confirmed" && shown(features, "online_checkin")) {
    return {
      featureId: "online_checkin",
      labelKey: today === checkIn ? "ctaCheckinToday" : "ctaPrepareCheckin",
    };
  }
  if (
    input.hasWifiCredentials &&
    !input.wifiCardShown &&
    phase !== "checked_out" &&
    shown(features, "wifi")
  ) {
    return { featureId: "wifi", labelKey: "ctaConnectWifi" };
  }
  if (phase === "checked_in" && shown(features, "travel_tips")) {
    return { featureId: "travel_tips", labelKey: "ctaSeeTips" };
  }
  return null;
}
