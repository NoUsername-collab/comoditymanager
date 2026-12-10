import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GuestMenuSection } from "@/domain/menu/guest-view";

const ro = JSON.parse(readFileSync("messages/ro.json", "utf8")).guestApp.menu;

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, string>) => {
    const text = key.split(".").reduce((o: Record<string, unknown>, k) => o[k] as never, ro);
    return String(text).replace(/\{(\w+)\}/g, (_, name) => values?.[name] ?? "");
  },
}));
vi.mock("next/image", () => ({
  default: ({ src }: { src: string }) => <img src={src} alt="" />,
}));

const { GuestMenuPanel } = await import("../GuestMenuPanel");

const menu: GuestMenuSection[] = [
  {
    id: "c1",
    name: "Mic dejun",
    note: "Inclus în prețul camerei",
    hours: "08:00–10:30",
    dishes: [
      {
        id: "d1",
        name: "Omletă cu brânză",
        description: "Trei ouă",
        price: "25,50 RON",
        photo: { url: "https://x.supabase.co/o.webp", position: "50% 50%" },
        allergens: ["eggs", "milk"],
        tags: ["vegetarian"],
        available: true,
      },
      {
        id: "d2",
        name: "Clătite",
        description: "",
        price: null,
        photo: null,
        allergens: [],
        tags: [],
        available: false,
      },
    ],
  },
  { id: "c2", name: "Băuturi", note: "", hours: "", dishes: [] },
];

describe("the guest menu screen", () => {
  it("shows hours, prices, marks, allergens, and what is off today", async () => {
    const html = renderToStaticMarkup(await GuestMenuPanel({ menu }));
    expect(html).toContain('href="#menu-c1"');
    expect(html).toContain("Se servește 08:00–10:30");
    expect(html).toContain("Inclus în prețul camerei");
    expect(html).toContain("25,50 RON");
    expect(html).toContain("Vegetarian");
    expect(html).toContain("Alergeni: ouă, lapte");
    expect(html).toContain('src="https://x.supabase.co/o.webp"');
    expect(html).toMatch(
      /data-unavailable="1"[\s\S]*Clătite[\s\S]*Inclus[\s\S]*Nu e disponibil azi/,
    );
    expect(html).toContain("Întreabă la recepție");
  });
});
