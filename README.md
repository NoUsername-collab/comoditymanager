# Zalmox

Multi-tenant property management system (PMS) for pensions and small hotels — Gantt calendar, check-in with MRZ/passport scanning, fiscal invoicing, guest stay app, public booking site, and platform admin.

**Stack:** Next.js 16 · React 19 · Supabase · TypeScript · Tailwind CSS 4 · Vitest

## Quick start (local dev)

The app runs here; the database and accounts are in Supabase (cloud). Each command reads one env file:

```bash
npm install
npm run setup-admin:staging   # once: admin account for DEV_TENANT_SLUG
npm run dev:staging           # .env.staging.local → http://localhost:3010/ro/admin
npm run dev                   # .env.local         → http://localhost:3000
```

Step by step, and what to do when login fails: **[docs/dezvoltare-locala.md](./docs/dezvoltare-locala.md)**.

**Staff pe un tenant:** preferat signup (`/signup`) sau provision din `/platform-admin`. `npm run setup-staff` rămâne pentru legacy dev (vezi `.env.example`).

## Verify

```bash
npm run typecheck
npm test
npm run build
```

Baseline: **1,308+ tests**, strict TypeScript.

**CI:** GitHub Actions — `npm test`, `test:security`, `typecheck`, `build` on push/PR to `main` ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

## Project map

| Area | Route | Code |
|------|-------|------|
| Tenant admin (reception) | `/admin/*` | `src/components/admin/`, `src/styles/features/admin/` |
| Platform admin | `/platform-admin/*` | `src/components/platform-admin/`, `src/lib/platform-admin/` |
| Public site + booking | `/`, `/calendar` | `src/features/public-site/` |
| Guest stay app | `/stay/[code]` | `src/features/guest-app/` |
| Platform landing | `/landing`, `/signup` | `src/app/[locale]/(platform)/` |

**Architecture:** [ARCHITECTURE.md](./ARCHITECTURE.md) — layers, imports, CSS. Enforced by `import-boundaries.test.ts` and `css-boundaries.test.ts`.

## Documentation

**[docs/README.md](./docs/README.md)** — index.

| Doc | Audience |
|-----|----------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Engineers |
| [PRODUCTION-READINESS.md](./PRODUCTION-READINESS.md) | Smoke test + checklist tenant / infra |
| [docs/vercel-env.md](./docs/vercel-env.md) | Deploy — Vercel env |
| [docs/tenant-security.md](./docs/tenant-security.md) | Multi-tenant isolation |
| [docs/acces-staff.md](./docs/acces-staff.md) | Operators — login |
| [docs/DDD.md](./docs/DDD.md) | Domain boundaries |

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Development server |
| `npm test` | Unit + architecture tests |
| `npm run test:e2e` | Playwright e2e |
| `npm run env:check` | Validate `.env.local` |
| `npm run setup-platform-admin` | Platform admin (Supabase Auth) |
| `npm run setup-staff` | Legacy dev — tenant admin + operator |

## License

Private — Zalmox.
