import { getTranslations } from "next-intl/server";
import "@/styles/features/admin/admin-guest-requests.css";
import { AdminPageFrame } from "@/components/admin/shell/AdminPageFrame";
import { loadGuestRequestsPage } from "@/features/guest-requests/loaders";
import { GuestOrdersBoard } from "@/features/guest-requests/ui/GuestOrdersBoard";
import { GuestRequestsBoard } from "@/features/guest-requests/ui/GuestRequestsBoard";

export default async function AdminGuestRequestsPage() {
  const [t, { requests, orders, currency, error, loadedAt }] = await Promise.all([
    getTranslations("admin.pages.guestRequests"),
    loadGuestRequestsPage(),
  ]);
  return (
    <AdminPageFrame title={t("title")} description={t("description")}>
      {error ? <p className="guest-requests__error">{t("loadError")}</p> : null}
      {orders.length > 0 ? (
        <GuestOrdersBoard orders={orders} currency={currency} now={loadedAt} />
      ) : null}
      <GuestRequestsBoard requests={requests} now={loadedAt} />
    </AdminPageFrame>
  );
}
