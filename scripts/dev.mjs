/**
 * Starts the app on this computer against one Supabase project, and says which.
 *
 *   npm run dev            → .env.local          http://localhost:3000
 *   npm run dev:staging    → .env.staging.local  http://localhost:3010
 *
 * The values of the chosen file win over anything else Next.js reads, so the
 * staging run never talks to the database of .env.local. A guesthouse's admin
 * opens on plain localhost only with DEV_TENANT_SLUG in that file (or at
 * http://<slug>.localhost:<port>). See docs/dezvoltare-locala.md.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ENVIRONMENTS = {
  local: { file: ".env.local", port: 3000 },
  staging: { file: ".env.staging.local", port: 3010 },
};

const name = (process.argv.find((arg) => arg.startsWith("--env="))?.slice(6) ?? "local").trim();
const environment = ENVIRONMENTS[name];
if (!environment) {
  console.error(`Unknown --env=${name}. Use one of: ${Object.keys(ENVIRONMENTS).join(", ")}.`);
  process.exit(1);
}

const envPath = resolve(root, environment.file);
if (!existsSync(envPath)) {
  console.error(
    `Missing ${environment.file}. Copy .env.example to it and fill in the Supabase keys.`,
  );
  process.exit(1);
}

/** KEY=value lines; quotes around a value are dropped. */
function parseEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    values[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return values;
}

const fileValues = parseEnv(readFileSync(envPath, "utf8"));
const env = { ...process.env, ...fileValues };
// A shell or editor may set this to options Next.js refuses.
delete env.NODE_OPTIONS;
// Next.js would still read .env.local and fill in every key the chosen file
// lacks (ADMIN_EMAIL, secrets of another project…). This flag, which Next.js
// sets itself once it has loaded the env files (@next/env), makes it skip
// them: the chosen file is then the only source.
if (environment.file !== ".env.local") env.__NEXT_PROCESSED_ENV = "true";
const port = String(process.env.PORT ?? environment.port);
env.PORT = port;

function projectRef(url) {
  try {
    return new URL(url).hostname.split(".")[0];
  } catch {
    return null;
  }
}

const ref = projectRef(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
const tenant = env.DEV_TENANT_SLUG?.trim();
const lines = [
  `Environment   ${name} (${environment.file})`,
  `Supabase      ${ref ?? "MISSING NEXT_PUBLIC_SUPABASE_URL"}`,
  `Guesthouse    ${tenant ?? "none: set DEV_TENANT_SLUG, or open http://<slug>.localhost:" + port}`,
  `Admin         http://localhost:${port}/ro/admin`,
];
const width = Math.max(...lines.map((line) => line.length));
console.log(`\n┌${"─".repeat(width + 2)}┐`);
for (const line of lines) console.log(`│ ${line.padEnd(width)} │`);
console.log(`└${"─".repeat(width + 2)}┘\n`);

if (!ref || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error(`The Supabase URL and keys are missing from ${environment.file}.`);
  process.exit(1);
}

const next = resolve(root, "node_modules/next/dist/bin/next");
spawn(process.execPath, [next, "dev", "-p", port], { cwd: root, env, stdio: "inherit" }).on(
  "exit",
  (code) => process.exit(code ?? 0),
);
