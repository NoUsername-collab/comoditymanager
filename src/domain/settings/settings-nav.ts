import type { PermissionGroupId, TeamPermissions } from "@/domain/settings/team-permissions";
import { canStaffPermission } from "@/domain/settings/team-permissions";

export type SettingsNavItem = {
  id: string;
  labelKey: string;
  descriptionKey?: string;
  href: string;
  matchPath?: string;
  roles?: Array<"owner" | "admin" | "operator">;
  memberRoles?: Array<"owner" | "admin" | "operator">;
  permissionGroup?: PermissionGroupId;
  /** Only useful once the owner has invited someone. */
  requiresTeam?: boolean;
};

export type SettingsNavGroup = {
  id: string;
  labelKey: string;
  items: SettingsNavItem[];
};

/** Legacy ?section= values → dedicated routes */
export const SETTINGS_SECTION_REDIRECTS: Record<string, string> = {
  appearance: "/admin/settings/appearance",
  statistics: "/admin/settings/team-permissions",
  booking: "/admin/settings/booking",
  fiscal: "/admin/settings/fiscal",
  checkin: "/admin/settings/checkin",
  email: "/admin/settings/email",
  identity: "/admin/settings/identity",
  preferences: "/admin/settings/security",
  history: "/admin/istoric",
};

/**
 * Where an old settings address now lives: `/admin/settings?section=…` and
 * `/admin/settings/statistics`. Null for any other address. The proxy sends
 * these on before a page renders: a redirect from inside a panel page, once
 * the panel's layout has started streaming, breaks the client router.
 */
export function legacySettingsRedirect(path: string, searchParams: URLSearchParams): string | null {
  const normalized = path.replace(/\/$/, "") || "/";
  if (normalized === "/admin/settings/statistics") return "/admin/settings/team-permissions";
  if (normalized === "/admin/settings/menu") return "/admin/settings/restaurant";
  if (normalized === "/admin/settings") {
    const section = searchParams.get("section");
    return section ? (SETTINGS_SECTION_REDIRECTS[section] ?? null) : null;
  }
  return null;
}

export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = [
  {
    id: "pension",
    labelKey: "navGroupPension",
    items: [
      {
        id: "overview",
        labelKey: "navOverview",
        descriptionKey: "navOverviewDesc",
        href: "/admin/settings",
      },
      {
        id: "identity",
        labelKey: "navIdentity",
        descriptionKey: "navIdentityDesc",
        href: "/admin/settings/identity",
        matchPath: "/admin/settings/identity",
        permissionGroup: "pension_settings",
      },
      {
        id: "photos",
        labelKey: "navPhotos",
        descriptionKey: "navPhotosDesc",
        href: "/admin/settings/photos",
        matchPath: "/admin/settings/photos",
        permissionGroup: "pension_settings",
      },
    ],
  },
  {
    id: "rooms",
    labelKey: "navGroupRooms",
    items: [
      {
        id: "location",
        labelKey: "navLocation",
        descriptionKey: "navLocationDesc",
        href: "/admin/settings/location",
        matchPath: "/admin/settings/location",
        permissionGroup: "location_structure",
      },
    ],
  },
  {
    id: "channels",
    labelKey: "navGroupChannels",
    items: [
      {
        id: "guest-app",
        labelKey: "navGuestApp",
        descriptionKey: "navGuestAppDesc",
        href: "/admin/settings/guest-app",
        matchPath: "/admin/settings/guest-app",
        permissionGroup: "pension_settings",
      },
      {
        id: "public-site",
        labelKey: "navPublicSite",
        descriptionKey: "navPublicSiteDesc",
        href: "/admin/settings/public-site",
        matchPath: "/admin/settings/public-site",
        permissionGroup: "pension_settings",
      },
      {
        id: "email",
        labelKey: "navEmail",
        descriptionKey: "navEmailDesc",
        href: "/admin/settings/email",
        matchPath: "/admin/settings/email",
        permissionGroup: "pension_settings",
      },
      {
        id: "ical",
        labelKey: "navIcal",
        descriptionKey: "navIcalDesc",
        href: "/admin/settings/ical",
        matchPath: "/admin/settings/ical",
        permissionGroup: "pension_settings",
      },
    ],
  },
  {
    id: "stay",
    labelKey: "navGroupStay",
    items: [
      {
        id: "booking",
        labelKey: "navBooking",
        descriptionKey: "navBookingDesc",
        href: "/admin/settings/booking",
        matchPath: "/admin/settings/booking",
        permissionGroup: "pension_settings",
      },
      {
        id: "checkin",
        labelKey: "navCheckin",
        descriptionKey: "navCheckinDesc",
        href: "/admin/settings/checkin",
        matchPath: "/admin/settings/checkin",
        permissionGroup: "pension_settings",
      },
    ],
  },
  {
    id: "restaurant",
    labelKey: "navGroupRestaurant",
    items: [
      {
        id: "restaurant",
        labelKey: "navRestaurant",
        descriptionKey: "navRestaurantDesc",
        href: "/admin/settings/restaurant",
        matchPath: "/admin/settings/restaurant",
        permissionGroup: "pension_settings",
      },
    ],
  },
  {
    id: "money",
    labelKey: "navGroupMoney",
    items: [
      {
        id: "fiscal",
        labelKey: "navFiscal",
        descriptionKey: "navFiscalDesc",
        href: "/admin/settings/fiscal",
        matchPath: "/admin/settings/fiscal",
        permissionGroup: "pension_settings",
      },
    ],
  },
  {
    id: "team",
    labelKey: "navGroupTeam",
    items: [
      {
        id: "team",
        labelKey: "navTeam",
        descriptionKey: "navTeamDesc",
        href: "/admin/settings/staff",
        matchPath: "/admin/settings/staff",
        permissionGroup: "team_admin",
      },
      {
        id: "team-permissions",
        labelKey: "navTeamPermissions",
        descriptionKey: "navTeamPermissionsDesc",
        href: "/admin/settings/team-permissions",
        matchPath: "/admin/settings/team-permissions",
        memberRoles: ["owner"],
        requiresTeam: true,
      },
    ],
  },
  {
    id: "account",
    labelKey: "navGroupAccount",
    items: [
      {
        id: "security",
        labelKey: "navSecurity",
        descriptionKey: "navSecurityDesc",
        href: "/admin/settings/security",
        matchPath: "/admin/settings/security",
      },
      {
        id: "billing",
        labelKey: "navBilling",
        descriptionKey: "navBillingDesc",
        href: "/admin/settings/billing",
        matchPath: "/admin/settings/billing",
        memberRoles: ["owner"],
      },
    ],
  },
  {
    id: "later",
    labelKey: "navGroupLater",
    items: [
      {
        id: "domains",
        labelKey: "navDomains",
        descriptionKey: "navDomainsDesc",
        href: "/admin/settings/domains",
        matchPath: "/admin/settings/domains",
        permissionGroup: "pension_settings",
      },
      {
        id: "appearance",
        labelKey: "navAppearance",
        descriptionKey: "navAppearanceDesc",
        href: "/admin/settings/appearance",
        matchPath: "/admin/settings/appearance",
        permissionGroup: "pension_settings",
      },
    ],
  },
];

export function filterSettingsNav(
  groups: SettingsNavGroup[],
  ctx: {
    role: "admin" | "operator";
    memberRole: "owner" | "admin" | "operator";
    teamPermissions?: TeamPermissions | null;
    /** Defaults to true so nothing hides when the team is unknown. */
    hasTeam?: boolean;
  },
): SettingsNavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.memberRoles && !item.memberRoles.includes(ctx.memberRole)) {
          return false;
        }
        if (item.roles && !item.roles.includes(ctx.role)) return false;
        if (item.requiresTeam && ctx.hasTeam === false) return false;
        if (item.permissionGroup) {
          if (!canStaffPermission(ctx.memberRole, item.permissionGroup, ctx.teamPermissions)) {
            return false;
          }
        }
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);
}

/** Matches `src/i18n/routing.ts` — strip locale if usePathname ever keeps it. */
const SETTINGS_LOCALE_PREFIX = /^\/(ro|en|bg)(?=\/|$)/;

function normalizeSettingsPath(pathname: string): string {
  let path = pathname.split(/[?#]/)[0] ?? pathname;
  path = path.replace(/\/$/, "") || "/";
  path = path.replace(SETTINGS_LOCALE_PREFIX, "") || "/";
  return path;
}

function settingsLayoutSegmentToNavId(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const group of SETTINGS_NAV_GROUPS) {
    for (const item of group.items) {
      if (item.id === "overview") continue;
      const path = item.matchPath ?? item.href;
      const segment = path.split("/").filter(Boolean).at(-1);
      if (segment) map[segment] = item.id;
    }
  }
  return map;
}

const SETTINGS_SEGMENT_TO_NAV_ID = settingsLayoutSegmentToNavId();

/**
 * Active settings nav item. Prefer the layout child segment (reliable in
 * the settings layout) and fall back to the longest matching path.
 */
export function resolveActiveSettingsNavId(
  pathname: string,
  layoutSegment?: string | null,
): string {
  if (layoutSegment) {
    const fromSegment = SETTINGS_SEGMENT_TO_NAV_ID[layoutSegment];
    if (fromSegment) return fromSegment;
  }

  const normalized = normalizeSettingsPath(pathname);
  let bestId: string | null = null;
  let bestLen = 0;

  for (const group of SETTINGS_NAV_GROUPS) {
    for (const item of group.items) {
      if (item.id === "overview") continue;
      const path = item.matchPath ?? item.href;
      if (normalized === path || normalized.startsWith(`${path}/`)) {
        if (path.length > bestLen) {
          bestId = item.id;
          bestLen = path.length;
        }
      }
    }
  }

  if (bestId) return bestId;
  if (normalized.includes("/settings/location")) return "location";
  if (normalized.includes("/settings/team-permissions")) return "team-permissions";
  return "overview";
}
