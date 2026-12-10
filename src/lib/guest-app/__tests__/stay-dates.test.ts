import { describe, expect, it } from "vitest";
import { daysUntilDate } from "../stay-dates";

describe("daysUntilDate", () => {
  it("counts days until target", () => {
    expect(daysUntilDate("2026-06-10", "2026-06-12")).toBe(2);
    expect(daysUntilDate("2026-06-12", "2026-06-12")).toBe(0);
  });
});
