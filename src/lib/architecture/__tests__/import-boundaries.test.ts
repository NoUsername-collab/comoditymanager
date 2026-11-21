import { describe, it, expect } from "vitest";
import {
  auditImportBoundaries,
  auditDirectQueries,
  auditDualServiceModules,
} from "@/lib/architecture/import-boundaries";

/** Rules that must always pass — zero violations. */
const STRICT_RULES = new Set([
  "domain-no-services",
  "domain-no-app",
  "features-no-app",
  "services-no-app",
  "services-no-components",
  "components-no-app",
  "components-no-supabase-client",
  "features-no-supabase-client",
  "app-no-admin-client",
  "features-no-admin-client",
  "components-no-admin-client",
  "layout-no-admin-client",
]);

describe("import boundary audit", () => {
  it("enforces strict layer rules (domain, features, services, components)", () => {
    const violations = auditImportBoundaries().filter((v) => STRICT_RULES.has(v.rule));

    if (violations.length > 0) {
      const report = violations
        .map((v) => `  ${v.file}:${v.line} [${v.rule}] → ${v.importPath}`)
        .join("\n");
      expect.fail(`Strict import violations:\n${report}\nSee ARCHITECTURE.md.`);
    }

    expect(violations).toEqual([]);
  });

  it("keeps database calls in services (no .from/.rpc/storage/auth.admin above them)", () => {
    const violations = auditDirectQueries();
    if (violations.length > 0) {
      const report = violations.map((v) => `  ${v.file}:${v.line} → ${v.call}`).join("\n");
      expect.fail(`Database calls outside src/services:\n${report}\nMove them into a service.`);
    }
    expect(violations).toEqual([]);
  });

  it("forbids duplicate service implementations (file + folder)", () => {
    const violations = auditDualServiceModules();
    if (violations.length > 0) {
      const report = violations.map((v) => `  ${v.file} + ${v.directory} [${v.rule}]`).join("\n");
      expect.fail(
        `Dual service modules:\n${report}\nKeep a re-export shim or a folder, not both implementations.`,
      );
    }
    expect(violations).toEqual([]);
  });
});
