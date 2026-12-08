import { listStaffGuestRequests } from "@/services/guest-reception-requests";
import type { StaffGuestRequest } from "@/domain/guest-app/reception-request";

/** The requests page: open requests of the property and those handled in the last day. */
export async function loadGuestRequestsPage(): Promise<{
  requests: StaffGuestRequest[];
  error: boolean;
  /** When they were read, so the ages shown match on server and browser. */
  loadedAt: number;
}> {
  const loadedAt = Date.now();
  try {
    return { requests: await listStaffGuestRequests(new Date(loadedAt)), error: false, loadedAt };
  } catch {
    return { requests: [], error: true, loadedAt };
  }
}
