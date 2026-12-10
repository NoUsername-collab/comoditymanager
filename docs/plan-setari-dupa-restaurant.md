# Planul setărilor după etapa „Restaurant”

Planul pornește după ce e gata **Setări → Restaurant**: programul restaurantului, meniul, pornirea comenzilor și emailul pentru comenzi, toate într-un grup al lor. Aplicația oaspeților doar afișează ce e acolo.

Ce a rămas din raport și de ce e nevoie de fiecare punct: [setari-ux-ramas.md](setari-ux-ramas.md).

## Ordinea și de ce e aceasta

Ordinea din raport era 1 → 6. Aici e alta:

- **Mărunțișurile vin primele.** Sunt mici și nu depind de nimic.
- **Regruparea se face înaintea listei de configurare.** Lista trimite spre câmpuri, deci are nevoie de adresele definitive. Altfel ar trebui scrisă de două ori.
- **Meniul de pe telefon se face odată cu regruparea.** Ambele schimbă același meniu (`settings-nav.ts`).
- **Butonul „Previzualizare” se repară odată cu salvarea unică.** Ambele schimbă pagina Aplicația oaspeților.

| Etapa | Ce | Puncte din raport | Migrare | Mărime |
|---|---|---|---|---|
| A | Mărunțișuri | 6 (fără coloana TVA) | nu | mică |
| B | Setările în 7 grupuri + meniul pe telefon | 3, 5a | nu | medie |
| C | Un singur fel de salvare | 2, 5b | nu | medie |
| D | Lista de configurare pe trei trepte | 1 | nu | medie |
| E | Câmpuri ușoare pentru începători | 4 | poate, la Facilități | mare |
| F | Ștergerea coloanei vechi de TVA | 6 | da (135) | mică |

Fiecare etapă e un commit (sau câteva) cu verificare în browser pe staging. După ce se unește PR #2, fiecare etapă primește ramura și PR-ul ei, ca să poată fi revizuită separat.

## A. Mărunțișuri

- **Linkul de sub contactul aplicației oaspeților.** Când aplicația are contactul ei, „Schimbă în Identitate pensiune” trebuie să deschidă sertarul „Alt contact doar pentru aplicația oaspeților”, nu Identitate. Fișiere: `IdentityContactSummary.tsx`, `GuestAppSettingsForm.tsx`.
- **Antetul rezervării.** După „Editează date” → Salvează, antetul trebuie să arate noile date fără reîncărcarea paginii. Întâi de găsit cauza: lipsește `revalidatePath`/`router.refresh()` după acțiune, sau antetul ține starea veche în client.

**Gata când:** pe staging, ambele merg fără reîncărcare și fără pași în plus.

## B. Setările în 7 grupuri și meniul pe telefon

Grupurile propuse în raport erau 6. Restaurantul are acum grupul lui, deci sunt 7:

1. **Pensiunea ta:** identitate (o singură adresă și un singur contact), poze, domeniu.
2. **Camere și prețuri:** clădiri și camere, preț de bază, weekend și sezoane, copii, paturi suplimentare și pătuțuri (taxa și stocul în același loc).
3. **Rezervări și sosiri:** ore, anulare, check-in, plată la sosire, Booking/Airbnb (iCal).
4. **Restaurant:** program, meniu, comenzi (din etapa Restaurant).
5. **Oaspeți:** aplicația oaspeților, cererile, emailurile.
6. **Bani și acte:** TVA, facturi, ANAF, abonament.
7. **Echipă și acces:** membri, permisiuni, securitate.

**De făcut:**
- `src/domain/settings/settings-nav.ts`: grupurile noi. Abonamentul și permisiunile echipei intră în meniu. „Pentru mai târziu” dispare. „Panoul meu” se mută în meniul contului.
- Prețurile ies din „Rezervări & prețuri” și ajung lângă camere, cu pagina lor sau cu o secțiune clară.
- Același nume peste tot: „Clădiri și camere”, nu „Locație”. Se caută textele care încă spun „Setări → Locație”.
- **Adresele vechi:** fiecare pagină mutată primește redirecționare în `SETTINGS_SECTION_REDIRECTS` / proxy (`src/lib/proxy/tenant-app.ts`), cu un test pentru fiecare adresă veche.
- **Pe telefon:** `/admin/settings` arată doar lista grupurilor. O secțiune se deschide pe pagina ei, cu „← Setări” sus. Lista nu mai apare deasupra conținutului.

**Gata când:**
- fiecare adresă veche duce la locul nou;
- pe 375 px nicio pagină de setări nu începe cu lista secțiunilor;
- testele de navigare și de permisiuni (admin, operator) trec.

## C. Un singur fel de salvare

**Regula:** fiecare pagină de setări are o singură bară de salvare, jos, iar o funcție se pornește dintr-un singur loc.

- **Check-in:** „Salvează orele” dispare. Orele intră în ciorna paginii (`OperationalHoursForm.tsx` → `CheckinSettingsPanel` / `useSettingsDraft`).
- **Aplicația oaspeților:**
  - previzualizarea devine un panou alături pe ecranele late și un buton în bara de jos pe telefon;
  - butonul plutitor dispare, deci nu mai acoperă textul;
  - salvarea se mută jos, ca în rest (`GuestAppStudio.tsx`).
- **Pornirile duble:** Fără curățenie, Card oaspete, Comenzi din meniu (mutată deja în Restaurant). Rămâne un singur comutator, iar celălalt loc arată starea cu un link (`guest-app-preview-model.ts`).
- **La plecare:** fiecare pagină spune „Ai modificări nesalvate” când pleci cu schimbări nesalvate.

**Gata când:** pe toate paginile de setări există o singură bară de salvare; niciun comutator nu apare de două ori; schimbările nesalvate sunt semnalate.

## D. Lista de configurare pe trei trepte

**Înlocuiește** cele 4 bife din `settings-completion.ts` / `SettingsSetupProgress.tsx` / `SettingsOverview.tsx`.

- **Înainte de primul oaspete (obligatoriu):**
  - fiecare cameră are preț;
  - orele de sosire și plecare;
  - CUI, seria de facturi și TVA;
  - regula de plată;
  - emailul de contact.
- **Recomandat:** poze pentru fiecare cameră, politica de anulare, aplicația oaspeților (Wi-Fi și contact), site public.
- **Opțional:** restaurant (meniu și program), sezoane, domeniu propriu, Booking/Airbnb, echipă.

**Cum arată:**
- fiecare rând spune ce lipsește (de exemplu „2 camere fără preț”);
- fiecare rând duce direct la câmpul lipsă;
- procentul ține cont doar de treapta „Înainte de primul oaspete”;
- „Gata” apare doar când acea treaptă e completă.

**Datele** vin dintr-un singur loader (`loadSettingsOverviewData`). Calculul rămâne o funcție pură în `src/domain/settings`, cu teste pentru fiecare regulă.

**Gata când:** o pensiune nouă vede de la început ce o oprește să primească oaspeți, iar fiecare link deschide câmpul potrivit.

## E. Câmpuri ușoare pentru începători

- **Facilități și Servicii:** o listă cu rânduri (titlu, descriere, emoji, mutare sus/jos, ștergere) în loc de textul „Titlu | Descriere”.
  - Întâi de verificat cum e stocat textul. Dacă e un singur câmp text, trebuie o migrare care îl transformă în listă JSON, fără să piardă ce au scris pensiunile.
  - Aplicația oaspeților și site-ul citesc noul format.
- **Sezoanele:** un calendar cu interval în loc de patru liste (`BookingRulesSettingsPanel.tsx`). Se păstrează sezoanele care trec peste Anul Nou (de exemplu 20 dec. → 10 ian.).
- **Termenii:** câte o propoziție cu un exemplu pentru iCal, „Persoane identificate / cameră”, „Distribuire chei”, „Grupuri: cine completează datele”, „Certificat clasificare”, „Cotă redusă cazare”. Textele se scriu în ro, en și bg.
- **Taxele de sosire devreme și plecare târzie:** în loc de „orientative”, un buton pe rezervare care le pune pe nota șederii, cu TVA-ul lor.

**Gata când:** niciun câmp nu cere o sintaxă specială; sezoanele se aleg pe calendar; datele existente arată la fel după migrare.

## F. Ștergerea coloanei vechi de TVA

**Doar după** ce codul din `ca35c3c8` rulează în producție și migrarea 134 a fost aplicată peste tot.

- Migrarea `135`: `alter table pension_settings drop constraint pension_settings_prices_include_vat_check, drop column invoice_prices_include_vat`.

**Gata când:** migrarea a rulat pe staging și în producție, iar căutarea `prices_include_vat` în cod nu găsește nimic în afara migrărilor.

## Rămas separat de acest plan

- **Testul unei comenzi din meniu**, de la oaspete până la factura cu două cote de TVA. Așteaptă check-in-ul rezervării „Test Meniu”. Pașii sunt în raport.
- **Restaurantul pentru clienți din afară:** mese, plată fără cameră, bon fiscal. Se face doar când îl cer pensiunile.
