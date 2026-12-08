/**
 * Makes the admin account you log in with while developing, ready to use:
 * the user exists in Supabase Auth with a confirmed email and the password
 * from ADMIN_INITIAL_PASSWORD, and is an admin of the guesthouse in
 * DEV_TENANT_SLUG. Running it again resets the password; nothing else changes.
 *
 * Reads, from the env file given (default .env.local):
 *   ADMIN_EMAIL             optional; the address the "Admin" username stands for
 *                           (the app's default is admin@zalmox.app, so is this)
 *   ADMIN_INITIAL_PASSWORD  required; never printed
 *   DEV_TENANT_SLUG         the guesthouse to join as admin
 *
 *   npm run setup-admin            → .env.local
 *   npm run setup-admin:staging    → .env.staging.local
 */
import { createClient } from "@supabase/supabase-js";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { loadEnvFile } from "./lib/load-env.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = process.argv[2] ?? ".env.local";

const { path: envPath, loaded } = loadEnvFile(root, envFile);
if (!loaded) {
  console.error(`Missing ${envPath}`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
// Same default as getAdminEmail() in src/lib/auth/constants.ts: "Admin" logs in as this.
const email = (process.env.ADMIN_EMAIL?.trim() || "admin@zalmox.app").toLowerCase();
const password = process.env.ADMIN_INITIAL_PASSWORD;
const tenantSlug = process.env.DEV_TENANT_SLUG?.trim();

if (!url || !serviceKey) {
  console.error(
    `NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing from ${envFile}.`,
  );
  process.exit(1);
}
if (!password) {
  console.error(`Set ADMIN_INITIAL_PASSWORD in ${envFile}, then run this again.`);
  process.exit(1);
}
if (!tenantSlug) {
  console.error(
    `Set DEV_TENANT_SLUG in ${envFile} to the guesthouse to administer, then run this again.`,
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: tenant, error: tenantError } = await supabase
  .from("tenants")
  .select("id, slug, display_name")
  .eq("slug", tenantSlug)
  .maybeSingle();
if (tenantError || !tenant) {
  console.error(`No guesthouse "${tenantSlug}" in this database (${new URL(url).hostname}).`);
  process.exit(1);
}

/** The user with this email, looking through every page of users. */
async function findUser(address) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const found = data.users.find((user) => user.email?.toLowerCase() === address);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
}

let user = await findUser(email);
if (user) {
  const { error } = await supabase.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
  });
  if (error) {
    console.error(`Could not update ${email}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Updated ${email}: password reset, email confirmed.`);
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "admin" },
  });
  if (error) {
    console.error(`Could not create ${email}: ${error.message}`);
    process.exit(1);
  }
  user = data.user;
  console.log(`Created ${email}.`);
}

const { data: member } = await supabase
  .from("tenant_members")
  .select("id, role, is_active")
  .eq("tenant_id", tenant.id)
  .eq("user_id", user.id)
  .maybeSingle();

if (!member) {
  const { error } = await supabase.from("tenant_members").insert({
    tenant_id: tenant.id,
    user_id: user.id,
    email,
    role: "admin",
    is_active: true,
  });
  if (error) {
    console.error(`Could not add ${email} to ${tenant.slug}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Added as admin of ${tenant.display_name} (${tenant.slug}).`);
} else if (!member.is_active) {
  const { error } = await supabase
    .from("tenant_members")
    .update({ is_active: true })
    .eq("id", member.id);
  if (error) {
    console.error(`Could not reactivate ${email} on ${tenant.slug}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Reactivated as ${member.role} of ${tenant.display_name} (${tenant.slug}).`);
} else {
  console.log(`Already ${member.role} of ${tenant.display_name} (${tenant.slug}).`);
}

console.log(`\nLog in with username "Admin" (or ${email}) and ADMIN_INITIAL_PASSWORD.`);
