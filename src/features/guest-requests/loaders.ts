import { listStaffGuestRequests } from "@/services/guest-reception-requests";
import { listStaffGuestOrders } from "@/services/guest-orders";
import type { StaffGuestOrder } from "@/domain/guest-app/order";
import { getPropertyCurrency } from "@/services/menu";
import { requireTenantIdForData } from "@/lib/tenant/guards";
import type { StaffGuestRequest } from "@/domain/guest-app/reception-request";

/**
 * The requests page: open guest requests and menu orders of the property, and
 * those handled in the last day.
 */
export async function loadGuestRequestsPage(): Promise<{
  requests: StaffGuestRequest[];
  orders: StaffGuestOrder[];
  currency: string;
  error: boolean;
  /** When they were read, so the ages shown match on server and browser. */
  loadedAt: number;
}> {
  const loadedAt = Date.now();
  try {
    const now = new Date(loadedAt);
    const tenantId = await requireTenantIdForData();
    const [requests, orders, currency] = await Promise.all([
      listStaffGuestRequests(now),
      listStaffGuestOrders(now),
      getPropertyCurrency(tenantId),
    ]);
    return { requests, orders, currency, error: false, loadedAt };
  } catch {
    return { requests: [], orders: [], currency: "RON", error: true, loadedAt };
  }
}
