import { guestSiteBrand } from "@/features/guest-app/themes/loader";
import { getBookingRulesSettings } from "@/services/booking-rules-settings";
import { resolveTenantCountryForRequest } from "@/lib/tenant/resolve-fiscal-tenant";
import { getCountryFiscalProfile } from "@/domain/fiscal/country-fiscal-profile";
import { DEFAULT_CHECKIN_SETTINGS, getCheckinSettings } from "@/services/checkin";
import { resolveTransactionalEmailIdentity } from "@/services/email-identity";
import { DEFAULT_EMAIL_SETTINGS, getEmailSettings } from "@/services/email-settings";
import { ensureGuestAppSettingsRow } from "@/services/guest-app/mutations";
import { listLocationStructure } from "@/services/location-structure";
import { getPensionIdentity } from "@/services/pension-identity";
import { EMPTY_PENSION_CONTACT } from "@/domain/settings/pension-identity";
import { getPensionSettings, pensionStatisticsVisibility } from "@/services/pension-settings";
import { loadMonthComparison } from "@/services/month-comparison";
import { loadStatisticsReport } from "@/services/statistics";
import { loadSiteStatistics } from "@/services/statistics-site";
import { listMediaAssets } from "@/services/media-library";
import { getMenuForEditing } from "@/services/menu";
import { getGuestAppSettings } from "@/services/guest-app/settings";
import { todayIso } from "@/lib/stay-dates";
import {
  getPublicSiteAdminBundle,
  getPublicSiteConfigForAdmin,
} from "@/services/public-site/queries";
import {
  ensureBuildingPoliciesFromLegacy,
  listRoomOptions,
  listRoomTypes,
} from "@/services/room-catalog";
import { resolveSetupIssues } from "@/services/setup-issues";
import { getOnboardingSnapshot } from "@/services/onboarding";
import { listStaffAccountsForCurrentTenant } from "@/services/staff-accounts";
import { listTenantDomains } from "@/services/tenant-domains";
import { listRoomIcalOverview } from "@/services/ical-sync";
import { requestOrigin } from "@/lib/tenant/site-url";
import { getTenantFiscalSettings } from "@/services/tenant-fiscal-settings";
import { listActiveTenantMembers } from "@/services/tenant-members";
import { resolveRequestTenant } from "@/lib/tenant/active";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import type { TenantMemberRole } from "@/domain/tenant/types";

export async function loadSettingsOverviewData(opts: {
  email: string | null | undefined;
  memberRole: TenantMemberRole | null;
}) {
  const [setupIssues, identity, publicConfig, emailSettings, snapshot] = await Promise.all([
    resolveSetupIssues({
      email: opts.email,
      memberRole: opts.memberRole,
    }),
    getPensionIdentity().catch(() => null),
    getPublicSiteConfigForAdmin().catch(() => null),
    getEmailSettings().catch(() => null),
    getOnboardingSnapshot().catch(() => null),
  ]);
  return {
    setupIssues,
    identity,
    publicConfig,
    emailSettings,
    roomCount: snapshot?.roomCount ?? 0,
  };
}

export async function loadPensionIdentity() {
  return getPensionIdentity();
}

export async function loadBookingRulesSettings() {
  return getBookingRulesSettings().catch(() => null);
}

export async function loadStaffMembersPage() {
  const tenant = await resolveRequestTenant();
  const [members, staffAccounts] = await Promise.all([
    tenant ? listActiveTenantMembers(tenant.id) : Promise.resolve([]),
    listStaffAccountsForCurrentTenant(),
  ]);
  return { tenant, members, staffAccounts };
}

export async function loadSettingsEmailPage() {
  const [emailSettings, emailIdentity] = await Promise.all([
    getEmailSettings().catch(() => DEFAULT_EMAIL_SETTINGS),
    resolveTransactionalEmailIdentity().catch(() => null),
  ]);
  return { emailSettings, emailIdentity };
}

export async function loadSettingsFiscalPage() {
  const [bookingRules, checkinSettings, tenantFiscalSettings, tenant] = await Promise.all([
    getBookingRulesSettings().catch(() => null),
    getCheckinSettings().catch(() => DEFAULT_CHECKIN_SETTINGS),
    getTenantFiscalSettings().catch(() => null),
    resolveRequestTenant(),
  ]);
  return { bookingRules, checkinSettings, tenantFiscalSettings, tenant };
}

export async function loadPublicSiteThemeForAdmin() {
  return getPublicSiteConfigForAdmin();
}

export async function loadPublicSiteAdminBundle() {
  return getPublicSiteAdminBundle().catch(() => null);
}

export async function loadGuestAppSettingsPage() {
  const tenant = await resolveRequestTenant();
  if (!tenant) {
    return {
      tenant: null,
      settings: null,
      displayName: "",
      publicThemeId: "noir",
      siteBrand: null,
      logoUrl: "",
      primaryContact: { ...EMPTY_PENSION_CONTACT },
      primaryAddress: null,
    };
  }
  const [settings, identity, publicConfig] = await Promise.all([
    ensureGuestAppSettingsRow(tenant.id).catch(() => null),
    getPensionIdentity().catch(() => null),
    getPublicSiteConfigForAdmin().catch(() => null),
  ]);
  return {
    tenant,
    settings,
    displayName: identity?.displayName?.trim() || tenant.display_name,
    publicThemeId: publicConfig?.themeId ?? "noir",
    siteBrand: guestSiteBrand(publicConfig),
    logoUrl: publicConfig?.chrome.logoUrl ?? identity?.logoUrl ?? "",
    primaryContact: identity?.contact ?? { ...EMPTY_PENSION_CONTACT },
    primaryAddress: identity?.address ?? null,
  };
}

export async function loadSettingsDomainsPage() {
  const [tenant, domains] = await Promise.all([
    resolveRequestTenant(),
    requireTenantIdForData().then((id) => listTenantDomains(id)),
  ]);
  return { tenant, domains };
}

export async function loadLocationSetupCatalog() {
  try {
    const [catalogTypes, catalogOptions, photos] = await Promise.all([
      listRoomTypes(true),
      listRoomOptions(true),
      // The room types stay editable even if the photos cannot be read.
      listMediaAssets().catch(() => []),
    ]);
    return { ok: true as const, catalogTypes, catalogOptions, photos };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "catalogUnavailable",
    };
  }
}

export async function loadLocationStructurePage() {
  const structuresPromise = listLocationStructure();
  const [structuresResult, catalogResult, policyEntriesResult] = await Promise.allSettled([
    structuresPromise,
    listRoomOptions(true),
    structuresPromise.then((loadedStructures) =>
      Promise.all(
        loadedStructures.map(async (s) => {
          try {
            const policies = await ensureBuildingPoliciesFromLegacy(
              s.building.id,
              s.building.ac_mode,
            );
            return [s.building.id, policies] as const;
          } catch {
            return [
              s.building.id,
              [] as Awaited<ReturnType<typeof ensureBuildingPoliciesFromLegacy>>,
            ] as const;
          }
        }),
      ),
    ),
  ]);

  if (structuresResult.status === "rejected") {
    throw structuresResult.reason;
  }

  const policiesByBuilding: Record<
    string,
    Awaited<ReturnType<typeof ensureBuildingPoliciesFromLegacy>>
  > = {};
  if (policyEntriesResult.status === "fulfilled") {
    for (const [buildingId, policies] of policyEntriesResult.value) {
      policiesByBuilding[buildingId] = policies;
    }
  }

  return {
    structures: structuresResult.value,
    catalogOptions: catalogResult.status === "fulfilled" ? catalogResult.value : [],
    policiesByBuilding,
  };
}

export async function loadStatisticsPageAccess() {
  const pension = await getPensionSettings().catch(() => null);
  return {
    pension,
    visibility: pensionStatisticsVisibility(pension),
  };
}

export async function loadStatisticsMonthCompare() {
  return loadMonthComparison().catch(() => null);
}

/** The photo library and the room types a photo can belong to. */
export async function loadMediaLibraryPage() {
  const [assets, types] = await Promise.all([
    listMediaAssets(),
    listRoomTypes(true).catch(() => []),
  ]);
  return { assets, roomTypes: types.map((t) => ({ id: t.id, name: t.name })) };
}

/** The public site's visits and requests; null when they cannot be read. */
export async function loadSiteStatisticsPage() {
  return loadSiteStatistics(todayIso()).catch(() => null);
}

/** Rooms with their export address and imported calendars. */
export async function loadSettingsIcalPage() {
  const [rooms, origin] = await Promise.all([listRoomIcalOverview(), requestOrigin()]);
  return { rooms, origin };
}

export async function loadStatisticsReportPage() {
  return loadStatisticsReport()
    .then((value) => ({ status: "fulfilled" as const, value }))
    .catch((reason) => ({ status: "rejected" as const, reason }));
}

/** The menu as staff edit it, with the site's languages and the food photos to pick from. */
/** Settings → Restaurant: the menu, and the switch for ordering from it with what it depends on. */
export async function loadRestaurantPage() {
  const [editing, assets, site, country, rules, guestApp, email] = await Promise.all([
    getMenuForEditing(),
    listMediaAssets(),
    getPublicSiteConfigForAdmin().catch(() => null),
    resolveTenantCountryForRequest(),
    getBookingRulesSettings(),
    getGuestAppSettings(),
    getEmailSettings().catch(() => DEFAULT_EMAIL_SETTINGS),
  ]);
  const profile = getCountryFiscalProfile(country);
  return {
    orders: {
      enabled: guestApp.content.orders?.enabled === true,
      guestAppEnabled: guestApp.enabled,
      emailsOn: email.email_enabled && email.email_notify_guest_request,
      menuHasDishes: editing.menu.some((category) => category.items.length > 0),
    },
    menu: editing.menu,
    currency: editing.currency,
    // Rates are asked for only where the property charges VAT.
    vat: {
      enabled: rules.invoiceVatEnabled,
      choices: profile.vatRateChoices,
      foodRate: profile.defaultFoodVatRate,
    },
    photos: assets,
    primaryLocale: site?.primaryLocale ?? "ro",
    locales: site?.locales ?? ["ro" as const],
  };
}
