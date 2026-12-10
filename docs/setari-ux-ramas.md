# Setări: ce a rămas din raportul UX (10 decembrie 2026)

Raportul a criticat paginile de setări pentru cineva care nu e obișnuit cu aplicațiile. Ramura este `feature/guest-menu`, cu [PR #2](https://github.com/NoUsername-collab/comoditymanager/pull/2) și Auto-fix pornit.

## Făcut și pus în PR #2

- **`ced9b2ee`, reparațiile mici (punctul 1 din raport):**
  - contactul din aplicația oaspeților spune acum de unde vin datele;
  - formularul cu care proprietarul deschide „Clădiri și camere” pentru 2 ore apare pe Prezentare generală; înainte nu apărea nicăieri, deci un admin nu putea intra niciodată;
  - „X zile” arată acum numărul de zile;
  - eticheta „Website” e tradusă;
  - textul emailului pentru cereri spune că acoperă și comenzile din meniu;
  - lângă setarea CNP e o explicație despre OPANAF 381/2026 (setarea nu e obligatorie).
- **`ca35c3c8`, prețurile includ mereu TVA:**
  - factura scoate TVA-ul din preț, nu îl adaugă peste;
  - pe pagina Fiscal nu mai e comutator;
  - migrarea **134** trebuie rulată pe staging și în producție.

## De făcut, în ordinea propusă

Planul de lucru, cu ordinea de după etapa „Restaurant”: [plan-setari-dupa-restaurant.md](plan-setari-dupa-restaurant.md).

### 1. Lista de configurare pe trei trepte
**Problema:** Prezentarea generală arată „100% · Gata” după doar 4 bife: nume și email, camere, site online, emailuri. Nu verifică prețurile, datele fiscale, regulile de check-in, pozele sau aplicația oaspeților.

**De făcut:** trei trepte, fiecare rând cu buton direct spre câmpul lipsă:
- **Înainte de primul oaspete:** preț pe cameră, ore de sosire și plecare, date fiscale și seria de facturi, regula de plată;
- **Recomandat:** poze, politica de anulare, aplicația oaspeților;
- **Opțional:** meniu, sezoane, domeniu propriu.

**Fișiere:** `src/domain/settings/settings-completion.ts`, `src/features/settings/ui/SettingsOverview.tsx`, `src/features/settings/loaders.ts` (`loadSettingsOverviewData`).

### 2. Un singur fel de salvare și o singură pornire pe secțiune
- **Check-in are două butoane de salvare:** „Salvează orele” (`src/features/settings/ui/OperationalHoursForm.tsx`) și bara de jos. Orele trebuie mutate în ciorna paginii (`CheckinSettingsPanel` / `useSettingsDraft`).
- **Aplicația oaspeților arată altfel decât restul setărilor:** se deschide pe tot ecranul, cu Salvează sus. Restul paginilor au bara jos.
- **O secțiune din aplicația oaspeților se pornește în două locuri:** în lista „Funcții” și cu comutatorul propriu (Fără curățenie, Card oaspete, Comenzi din meniu). Trebuie să rămână un singur loc. Fișiere: `GuestAppSettingsForm.tsx`, `guest-app-preview-model.ts`.
- **Comenzile din meniu** se pornesc în Aplicația oaspeților, dar meniul se scrie în Setări → Meniu. Ar fi mai logic ca pornirea să fie lângă meniu.

### 3. Setările regrupate în 6 secțiuni, după ce are de făcut proprietarul
**Acum:** 16 pagini în 7 grupuri. Lista e în `src/domain/settings/settings-nav.ts`.

**Grupurile propuse:**
1. **Pensiunea ta:** identitate, cu o singură adresă și un singur contact; poze; domeniu.
2. **Camere și prețuri:** camere, preț de bază, weekend și sezoane, copii, paturi și pătuțuri.
3. **Rezervări și sosiri:** ore, anulare, check-in, plată la sosire, Booking/Airbnb.
4. **Oaspeți:** aplicația oaspeților, meniul și comenzile, cererile, emailurile.
5. **Bani și acte:** TVA, facturi, ANAF, abonament.
6. **Echipă și acces:** membri, permisiuni, securitate.

**Tot aici:**
- „Panoul meu” se mută în meniul contului;
- grupul „Pentru mai târziu” dispare;
- adresele vechi se redirecționează (ca în `legacySettingsRedirect`).

**Probleme care se rezolvă odată cu regruparea:**
- „Rezervări & prețuri” nu conține prețurile, care sunt la camere;
- același loc are nume diferite: „Setări → Locație” în textul despre copii, „Clădiri și camere” în meniu;
- abonamentul (`/settings/billing`) și permisiunile echipei (`/settings/team-permissions`) nu apar în meniu;
- taxa pentru pat suplimentar e la Rezervări, dar stocul de paturi e la Locație.

### 4. Câmpuri ușoare pentru începători
- **Facilități și Servicii** se scriu acum ca text „Titlu | Descriere”, cu bară verticală. Trebuie o listă cu rânduri: un câmp de titlu, unul de descriere, un buton de emoji.
- **Sezoanele** se aleg din patru liste (lună și zi, de două ori). Trebuie un calendar cu interval. Fișier: `BookingRulesSettingsPanel.tsx`.
- **Termeni fără explicație:** iCal, „Persoane identificate / cameră”, „Distribuire chei”, „Grupuri: cine completează datele”, „Certificat clasificare”, „Cotă redusă cazare — verificați la ANAF”. Fiecare are nevoie de o propoziție cu un exemplu.
- **Taxele de sosire devreme și plecare târzie** sunt „doar orientative”. Acum că există Nota șederii, pot ajunge pe notă cu un clic.

### 5. Pe telefon
- Lista celor 16 secțiuni apare **înaintea** conținutului. Pe mobil ar trebui să fie o listă separată, din care intri într-o pagină.
- Butonul plutitor „Previzualizare” din Aplicația oaspeților acoperă textul de sub el.

### 6. Mărunțișuri găsite pe drum
- Când aplicația oaspeților are contactul ei, linkul „Schimbă în Identitate pensiune” de sub el trimite în locul greșit.
- După „Editează date” → Salvează, datele din antetul rezervării se schimbă abia după reîncărcarea paginii. Problema exista dinainte.
- Coloana `pension_settings.invoice_prices_include_vat` trebuie ștearsă într-o migrare, după ce codul din `ca35c3c8` ajunge în producție.

## Neterminat din etapa 3 (comenzi din meniu)
Lipsește testul în browser al unei comenzi. Pașii:
1. Rezervarea de test „Test Meniu” (cod `pmzyr-am2jbo`, 10–12 dec.) trebuie să aibă check-in. Wizardul cere date de identitate, deci îl face proprietarul.
2. Oaspetele comandă supă și vin. În meniul din staging e un vin la 21%, ca factura să aibă două cote de TVA.
3. În panou, comanda se preia și se marchează livrată, din `/admin/cereri`.
4. De verificat: comanda apare ca linie pe nota șederii, iar factura arată TVA-ul pe fiecare cotă.
