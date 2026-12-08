import { describe, expect, it } from "vitest";
import {
  foldText,
  searchCommands,
  type SearchableCommand,
} from "@/features/public-site/editor/model/command-search";

const commands: SearchableCommand[] = [
  { id: "photo", label: "Schimbă poza mare", hint: "Prima poză pe care o văd oaspeții." },
  { id: "photos", label: "Adaugă poze", hint: "Camerele, curtea: galeria site-ului." },
  { id: "look", label: "Schimbă culorile", hint: "Culorile, literele și aranjarea." },
  { id: "google", label: "Cum apari pe Google", keywords: ["SEO"] },
  { id: "gallery", label: "Galerie foto" },
];

const ids = (query: string) => searchCommands(commands, query).map((command) => command.id);

describe("editor command search", () => {
  it("folds diacritics and case", () => {
    expect(foldText("Schimbă Ștefan țară")).toBe("schimba stefan tara");
  });

  it("lists everything, in order, before anything is typed", () => {
    expect(ids("")).toEqual(["photo", "photos", "look", "google", "gallery"]);
  });

  it("matches the start of words with or without diacritics", () => {
    expect(ids("culo")).toEqual(["look"]);
    expect(ids("adauga")).toEqual(["photos"]);
    expect(ids("seo")).toEqual(["google"]);
  });

  it("needs every typed word", () => {
    expect(ids("schimba poza")).toEqual(["photo"]);
    expect(ids("schimba zzz")).toEqual([]);
  });

  it("puts names before lines and names that start with the word first", () => {
    // "galerie" starts the gallery's name and is only in the photos line.
    expect(ids("gal")).toEqual(["gallery", "photos"]);
    // Both names hold "poz"; the line of "Schimbă poza mare" holds it too.
    expect(ids("poz")).toEqual(["photo", "photos"]);
  });
});
