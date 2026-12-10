# Documentation index

Onboarding for **Zalmox** (platformă multi-tenant). Start: [README](../README.md) → [ARCHITECTURE](../ARCHITECTURE.md).

## Engineer
- [dezvoltare-locala.md](./dezvoltare-locala.md) — **pornire locală**: `npm run dev` / `dev:staging`, cont de admin de test
- [tenant-security.md](./tenant-security.md) — izolare tenant, `DEV_TENANT_SLUG`
- [DDD.md](./DDD.md) — limite domain
- [roadmap-gantt-wave3.md](./roadmap-gantt-wave3.md) — ce rămâne de făcut la calendarul Gantt (zoom pe an, sărbători)
- [copii-paturi-patuturi.md](./copii-paturi-patuturi.md) — copii, paturi suplimentare, pătuțuri, stoc și taxe
- `npm test` — include import/CSS boundary audits

## Operare (live sau tenant nou)
- [PRODUCTION-READINESS.md](../PRODUCTION-READINESS.md) — **smoke test** + checklist infra
- [zalmox-app-dns-cutover.md](./zalmox-app-dns-cutover.md) — **DNS `zalmox.app`** + teste post-migrare (când ești deblocat)
- [vercel-env.md](./vercel-env.md) — variabile Vercel
- [stripe-billing.md](./stripe-billing.md) — plata abonamentelor Light / PRO (Stripe)
- [acces-staff.md](./acces-staff.md) — login staff pe domeniul pensiunii

## Legacy names (în tranziție)
- `ADMIN_EMAIL` / `setup-staff` → doar dev legacy; producție = `tenant_members` + signup/provision
