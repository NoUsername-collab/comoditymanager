import type { HudIconName } from "@/components/admin/AdminHudIcons";

export type AdminMoreLink = {
  href: string;
  labelKey:
    | "reception"
    | "guestRequests"
    | "statistics"
    | "settings"
    | "availability"
    | "buildings"
    | "rooms"
    | "devlog";
  icon: HudIconName;
  locationConfig?: boolean;
};

export const ADMIN_MORE_LINKS: AdminMoreLink[] = [
  { href: "/receptie", labelKey: "reception", icon: "phone" },
  { href: "/admin/cereri", labelKey: "guestRequests", icon: "inbox" },
  { href: "/admin/statistics", labelKey: "statistics", icon: "chart" },
  { href: "/admin/disponibilitate", labelKey: "availability", icon: "grid" },
  { href: "/admin/settings", labelKey: "settings", icon: "gear" },
  { href: "/admin/buildings", labelKey: "buildings", icon: "building", locationConfig: true },
  { href: "/admin/rooms", labelKey: "rooms", icon: "bed", locationConfig: true },
  { href: "/admin/devlog", labelKey: "devlog", icon: "history" },
];

export type AdminMoreLinksFilter = {
  locationUnlocked: boolean;
  statisticsAccess?: boolean;
};

export function filterAdminMoreLinks(
  links: AdminMoreLink[],
  { locationUnlocked, statisticsAccess = false }: AdminMoreLinksFilter,
): AdminMoreLink[] {
  return links.filter((link) => {
    if (link.labelKey === "statistics" && !statisticsAccess) return false;
    if (link.locationConfig && !locationUnlocked) return false;
    return true;
  });
}
