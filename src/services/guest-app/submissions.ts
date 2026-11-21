import { GUEST_RECEPTION_REQUEST_LIMIT } from "@/domain/guest-app/reception-request";
import { withTenantId } from "@/lib/tenant/scope";
import { getGuestAppPublicDb } from "./public-db";

/**
 * What a guest sends from the guest app for their stay. The caller has already checked the
 * guest's access code; the tenant comes from the host.
 *
 * "migration" means the table is missing (the database is behind the code).
 */
export type GuestSubmissionResult = "ok" | "migration" | "failed" | "tooMany";

function outcome(error: { message: string } | null, table: string): GuestSubmissionResult {
  if (!error) return "ok";
  return error.message.includes(table) ? "migration" : "failed";
}

export type GuestPrecheckin = {
  lastName: string;
  firstName: string;
  phone: string;
  email: string | null;
  documentType: string | null;
  documentNumber: string | null;
  nationalId: string | null;
  birthDate: string | null;
  nationality: string | null;
  notes: string | null;
};

/** The guest's own details before arrival; a second submission replaces the first. */
export async function saveGuestPrecheckin(
  bookingId: string,
  input: GuestPrecheckin,
): Promise<GuestSubmissionResult> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { error } = await supabase.from("guest_precheckin_submissions").upsert(
    withTenantId(tenantId, {
      booking_id: bookingId,
      guest_last_name: input.lastName,
      guest_first_name: input.firstName,
      guest_phone: input.phone,
      guest_email: input.email,
      document_type: input.documentType,
      document_number: input.documentNumber,
      national_id: input.nationalId,
      birth_date: input.birthDate,
      nationality: input.nationality,
      notes: input.notes,
      submitted_at: new Date().toISOString(),
    }),
    { onConflict: "booking_id" },
  );
  return outcome(error, "guest_precheckin_submissions");
}

/** A day the guest's room is not cleaned (one request per day). */
export async function saveGuestGreenStayRequest(
  bookingId: string,
  input: { skipDate: string; note: string | null },
): Promise<GuestSubmissionResult> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { error } = await supabase.from("guest_green_stay_requests").upsert(
    withTenantId(tenantId, {
      booking_id: bookingId,
      skip_date: input.skipDate,
      note: input.note,
      status: "pending",
    }),
    { onConflict: "booking_id,skip_date" },
  );
  return outcome(error, "guest_green_stay_requests");
}

/** A message to reception; a stay may send at most GUEST_RECEPTION_REQUEST_LIMIT. */
export async function addGuestReceptionRequest(
  bookingId: string,
  message: string,
): Promise<GuestSubmissionResult> {
  const table = "guest_reception_requests";
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { count, error: countError } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("booking_id", bookingId);
  if (countError) return outcome(countError, table);
  if ((count ?? 0) >= GUEST_RECEPTION_REQUEST_LIMIT) return "tooMany";

  const { error } = await supabase
    .from(table)
    .insert(withTenantId(tenantId, { booking_id: bookingId, message, status: "pending" }));
  return outcome(error, table);
}

/** The guest's rating of the stay; a second rating replaces the first. */
export async function saveGuestFeedback(
  bookingId: string,
  input: { stars: number; comment: string },
): Promise<GuestSubmissionResult> {
  const { tenantId, supabase } = await getGuestAppPublicDb();
  const { error } = await supabase.from("guest_feedback").upsert(
    withTenantId(tenantId, {
      booking_id: bookingId,
      stars: input.stars,
      comment: input.comment,
      submitted_at: new Date().toISOString(),
    }),
    { onConflict: "booking_id" },
  );
  return outcome(error, "guest_feedback");
}
