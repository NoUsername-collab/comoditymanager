# Dezvoltare locală

Aplicația rulează pe calculatorul tău, dar **baza de date și conturile sunt în Supabase (cloud)**. Nu există bază de date locală: alegi doar la ce proiect Supabase se conectează serverul local.

## Cele două medii

| Comandă | Fișier citit | Adresă | Pentru ce |
|---|---|---|---|
| `npm run dev` | `.env.local` | http://localhost:3000 | proiectul tău de dezvoltare |
| `npm run dev:staging` | `.env.staging.local` | http://localhost:3010 | staging (date de test, cont de admin pregătit) |

Fiecare comandă citește **doar** fișierul ei. Staging nu preia nimic din `.env.local`. La pornire, terminalul afișează mediul, proiectul Supabase, pensiunea și adresa de admin. Pagina de login le afișează și ea, doar în dezvoltare, sub formular.

> Next.js scrie la pornire `Environments: .env.local` și pe staging. Rândul doar anunță că fișierul există; valorile lui nu sunt folosite (vezi `scripts/dev.mjs`).

## Pornire în 3 pași (staging)

1. **Fișierul de mediu.** Copiezi `.env.example` în `.env.staging.local` (o singură dată) și completezi:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: din Supabase → proiectul de staging → *Settings → API*;
   - `DEV_TENANT_SLUG`: pensiunea al cărei admin se deschide pe `localhost` (pe staging: `hospira`);
   - `ADMIN_INITIAL_PASSWORD`: parola contului de admin de test, aleasă de tine.
2. **Contul de admin.** Creează contul (dacă lipsește), îi setează parola, îi confirmă emailul și îl face admin al pensiunii din `DEV_TENANT_SLUG`. Poate fi rulat oricând din nou: doar resetează parola.
   ```powershell
   npm run setup-admin:staging
   ```
3. **Pornire.**
   ```powershell
   npm run dev:staging
   ```
   Deschizi http://localhost:3010/ro/admin și te loghezi cu utilizatorul **`Admin`** (adică `admin@zalmox.app`, sau `ADMIN_EMAIL` dacă e setat) și parola din `ADMIN_INITIAL_PASSWORD`.

Pentru `npm run dev` pașii sunt aceiași, cu `.env.local` și `npm run setup-admin`.

## Când nu merge

| Vezi | Cauza |
|---|---|
| „Invalid user or password” | Contul nu există în **acest** proiect Supabase sau parola diferă. Rulezi din nou `setup-admin` pe același mediu. Terminalul serverului scrie codul exact (`[auth] login refused: …`). |
| Sub formular: „no guesthouse” | Lipsește `DEV_TENANT_SLUG`. Altă variantă: deschizi `http://<slug>.localhost:<port>`. |
| „Nu ești membru al pensiunii” | Contul există, dar nu e legat de pensiune. Rulezi `setup-admin` (îl adaugă ca admin). |
| Terminalul spune că lipsesc cheile Supabase | Fișierul de mediu nu are URL-ul sau cheile. |
