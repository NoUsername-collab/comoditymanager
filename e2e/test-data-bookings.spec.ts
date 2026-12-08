import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";

/**
 * test-data/rezervari-test.html — test bookings page for check-in / check-out.
 * Run with: npm run test:e2e:test-data (static file, no dev server or sign-in).
 */

const PAGE_URL = pathToFileURL(path.resolve(__dirname, "../test-data/rezervari-test.html")).href;

type Params = {
  today?: string;
  seed?: number;
  random?: number;
  mode?: "day" | "night";
  tab?: string;
};

async function open(page: Page, params: Params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) q.set(k, String(v));
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(`${PAGE_URL}?${q}`);
  await expect(page.locator("body")).toHaveAttribute("data-tests-failed", /\d+/);
  return errors;
}

/** Reference dates that stress the calendar: month/year end, leap day, DST, Friday, Sunday. */
const REFERENCE_DATES = [
  "2026-11-20", // Friday
  "2026-11-30", // month end
  "2026-12-31", // year end
  "2027-01-01", // new year
  "2027-03-28", // DST change (Romania)
  "2027-10-31", // DST change back
  "2028-02-28",
  "2028-02-29", // leap day
  "2026-11-22", // Sunday
];

test.describe("Rezervări de test — self-tests", () => {
  for (const today of REFERENCE_DATES) {
    test(`all in-page tests pass for reference ${today}`, async ({ page }) => {
      const errors = await open(page, { today, seed: 7, random: 60, tab: "tests" });
      const body = page.locator("body");
      await expect(body).toHaveAttribute("data-ref", today);
      await expect(body).toHaveAttribute("data-tests-failed", "0");
      expect(Number(await body.getAttribute("data-tests-passed"))).toBeGreaterThan(100);
      await expect(page.locator('[data-testid="test-row"][data-pass="false"]')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test("scenario expectations and invariants hold for two years of reference dates", async ({
    page,
  }) => {
    await open(page, { random: 0 });
    const failures = await page.evaluate(() => {
      const { Dates, build } = (window as unknown as { CasaTest: CasaTestApi }).CasaTest;
      const out: string[] = [];
      let ref = "2026-01-01";
      for (let i = 0; i < 730; i++) {
        const { report } = build(ref, { seed: 1 + (i % 37), randomCount: 40 });
        for (const r of report.results) if (!r.pass) out.push(`${ref} ${r.suite} ${r.name}`);
        ref = Dates.addDays(ref, 1);
      }
      return out;
    });
    expect(failures).toEqual([]);
  });
});

test.describe("Rezervări de test — scenarios on a fixed day", () => {
  const today = "2026-11-20";

  test("each scenario shows the expected operational state", async ({ page }) => {
    await open(page, { today, random: 0 });
    const expected: Record<string, string> = {
      S01: "de_sosit",
      S02: "cazat",
      S03: "cerere",
      S04: "anulat",
      S06: "pleaca_azi",
      S07: "plecat",
      S08: "neprezentat",
      S12: "plecat",
      S13: "viitor",
      S17: "restant",
      S18: "restant",
      S19: "neprezentat",
      S20: "partial",
      S24: "invalid",
      S25: "invalid",
    };
    for (const [id, state] of Object.entries(expected)) {
      await expect(page.getByTestId(`booking-${id}`)).toHaveAttribute("data-state", state);
    }
    await expect(page.locator(".card.is-fail")).toHaveCount(0);
    await expect(page.locator('[data-testid="check"].check--ok')).toHaveCount(31);
  });

  test("KPIs count today's arrivals, departures, overdue stays and conflicts", async ({ page }) => {
    await open(page, { today, random: 0 });
    const kpi = (name: string) => page.getByTestId(`kpi-${name}`).locator(".kpi__value");
    await expect(kpi("rezervări")).toHaveText("31");
    // S01 S02 S03 S05 S09b S21 S22, and S11 (monthEnd-10 = 20 Nov); S04 is cancelled
    await expect(kpi("sosiri-azi")).toHaveText("8");
    // S06 S07 S08 S09a
    await expect(kpi("plecări-azi")).toHaveText("4");
    // S17 S18 (S16 is closed)
    await expect(kpi("restanțe")).toHaveText("2");
    // Camera 7: S09a leaves, S09b arrives
    await expect(kpi("turnover-camere")).toHaveText("1");
    // S23a×S23b, S23b×S23c
    await expect(kpi("conflicte")).toHaveText("2");
    await expect(kpi("teste")).toHaveText(/^(\d+)\/\1$/);
  });

  test("timeline marks conflicts but not same-day turnover", async ({ page }) => {
    await open(page, { today, random: 0, tab: "timeline" });
    await page.locator("#tl-after").fill("30");
    await page.locator("#tl-after").dispatchEvent("input");
    for (const id of ["S23a", "S23b", "S23c"]) {
      await expect(page.getByTestId(`bar-${id}`)).toHaveClass(/is-conflict/);
    }
    for (const id of ["S09a", "S09b", "S01", "S13"]) {
      await expect(page.getByTestId(`bar-${id}`)).not.toHaveClass(/is-conflict/);
    }
    // invalid stays are not drawn
    await expect(page.getByTestId("bar-S24")).toHaveCount(0);
    await expect(page.getByTestId("bar-S25")).toHaveCount(0);
  });

  test("filters narrow the list by text and by state", async ({ page }) => {
    await open(page, { today, random: 0 });
    await page.getByTestId("search").fill("S23");
    await expect(page.locator(".card")).toHaveCount(3);
    await page.getByTestId("search").fill("");
    await page.getByTestId("filter-state").selectOption("restant");
    await expect(page.locator(".card")).toHaveCount(2);
    await expect(page.getByTestId("booking-S17")).toBeVisible();
    await expect(page.getByTestId("booking-S18")).toBeVisible();
  });

  test("changing the reference day recomputes everything", async ({ page }) => {
    await open(page, { today, random: 0 });
    await page.getByTestId("ref-date").fill("2026-11-21");
    await page.getByTestId("ref-date").dispatchEvent("change");
    await expect(page.locator("body")).toHaveAttribute("data-ref", "2026-11-21");
    await expect(page.locator("body")).toHaveAttribute("data-tests-failed", "0");
    await expect(page.getByTestId("booking-S01")).toHaveAttribute("data-state", "de_sosit");
  });
});

test.describe("Rezervări de test — generator and export", () => {
  test("the same seed gives the same bookings", async ({ page }) => {
    await open(page, { random: 0 });
    const same = await page.evaluate(() => {
      const { build } = (window as unknown as { CasaTest: CasaTestApi }).CasaTest;
      const a = build("2026-11-20", { seed: 99, randomCount: 50 }).bookings;
      const b = build("2026-11-20", { seed: 99, randomCount: 50 }).bookings;
      const c = build("2026-11-20", { seed: 100, randomCount: 50 }).bookings;
      return {
        same: JSON.stringify(a) === JSON.stringify(b),
        differs: JSON.stringify(a) !== JSON.stringify(c),
        n: a.length,
      };
    });
    expect(same).toEqual({ same: true, differs: true, n: 81 });
  });

  test("JSON export has BookingRow fields for every booking", async ({ page }) => {
    await open(page, { today: "2026-11-20", seed: 42, random: 20, tab: "export" });
    const data = JSON.parse(await page.getByTestId("export").inputValue()) as {
      meta: { ref: string; count: number };
      bookings: Record<string, unknown>[];
    };
    expect(data.meta.ref).toBe("2026-11-20");
    expect(data.bookings).toHaveLength(51);
    for (const b of data.bookings) {
      for (const key of [
        "id",
        "check_in",
        "check_out",
        "status",
        "guest_name",
        "guest_email",
        "num_adults",
        "num_children",
        "room_ids",
        "room_names",
        "actual_check_in_at",
        "actual_check_out_at",
      ]) {
        expect(b, `${String(b.id)} lacks ${key}`).toHaveProperty(key);
      }
      expect(["cerere_noua", "confirmata", "anulata"]).toContain(b.status);
    }
  });

  test("CSV export has a header and one line per booking", async ({ page }) => {
    await open(page, { today: "2026-11-20", random: 0, tab: "export" });
    await page.getByTestId("export-format").selectOption("csv");
    const lines = (await page.getByTestId("export").inputValue()).split("\n");
    expect(lines[0]).toBe(
      "id,check_in,check_out,status,guest_name,guest_email,guest_phone,num_adults,num_children,room_names,total_price,actual_check_in_at,actual_check_out_at,state,nights",
    );
    expect(lines).toHaveLength(32);
  });
});

test.describe("Rezervări de test — theme and layout", () => {
  test("night mode from the URL and no horizontal scroll on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const errors = await open(page, { mode: "night", random: 30 });
    await expect(page.locator("html")).toHaveAttribute("data-mode", "night");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe("rgb(11, 13, 18)");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});

/** Shape of window.CasaTest used inside page.evaluate. */
type CasaTestApi = {
  Dates: { addDays: (iso: string, n: number) => string };
  build: (
    ref: string,
    opts?: { seed?: number; randomCount?: number },
  ) => {
    bookings: unknown[];
    report: { results: { pass: boolean; suite: string; name: string }[] };
  };
};
