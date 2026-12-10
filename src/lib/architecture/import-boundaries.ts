import fs from "node:fs";
import path from "node:path";

type ImportViolation = {
  file: string;
  line: number;
  importPath: string;
  rule: string;
};

type LayerRule = {
  id: string;
  /** Directory prefix under src/ (e.g. "domain") */
  layer: string;
  /** Regex patterns for forbidden import paths */
  forbidden: RegExp[];
};

const SRC = path.resolve(process.cwd(), "src");

const ADMIN_CLIENT_IMPORT = /^@\/lib\/supabase\/(?:admin|admin-public)$/;

/** Allowed import directions — see ARCHITECTURE.md */
const LAYER_RULES: LayerRule[] = [
  {
    id: "domain-no-services",
    layer: "domain",
    forbidden: [/^@\/services\//],
  },
  {
    id: "domain-no-app",
    layer: "domain",
    forbidden: [/^@\/app\//],
  },
  {
    id: "components-no-app",
    layer: "components",
    forbidden: [/^@\/app\//],
  },
  {
    id: "features-no-app",
    layer: "features",
    forbidden: [/^@\/app\//],
  },
  {
    id: "services-no-app",
    layer: "services",
    forbidden: [/^@\/app\//],
  },
  {
    id: "services-no-components",
    layer: "services",
    forbidden: [/^@\/components\//],
  },
  {
    id: "components-no-supabase-client",
    layer: "components",
    forbidden: [/^@\/lib\/supabase\/client$/],
  },
  {
    id: "features-no-supabase-client",
    layer: "features",
    forbidden: [/^@\/lib\/supabase\/client$/],
  },
  // The service-role client skips row level security; only services (and lib) may hold it.
  ...(["app", "features", "components", "layout"] as const).map((layer) => ({
    id: `${layer}-no-admin-client`,
    layer,
    forbidden: [ADMIN_CLIENT_IMPORT],
  })),
];

/** Static imports and re-exports, and dynamic import("…") calls. */
const IMPORT_RE =
  /(?:(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,]+\s+from\s+)?|import\(\s*)["'](@\/[^"']+)["']/g;

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "__tests__") continue;
      out.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function layerForFile(filePath: string): string | null {
  const rel = path.relative(SRC, filePath).replace(/\\/g, "/");
  for (const rule of LAYER_RULES) {
    if (rel.startsWith(`${rule.layer}/`)) return rule.layer;
  }
  return null;
}

function rulesForLayer(layer: string): LayerRule[] {
  return LAYER_RULES.filter((r) => r.layer === layer);
}

function lineNumberAt(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

/** Scan src/ for layer boundary violations (multiline imports included). */
export function auditImportBoundaries(root = SRC): ImportViolation[] {
  const violations: ImportViolation[] = [];

  for (const file of listSourceFiles(root)) {
    const layer = layerForFile(file);
    if (!layer) continue;

    const content = fs.readFileSync(file, "utf8");
    const relFile = path.relative(process.cwd(), file).replace(/\\/g, "/");
    const rules = rulesForLayer(layer);

    IMPORT_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = IMPORT_RE.exec(content)) !== null) {
      const importPath = match[1];
      for (const rule of rules) {
        for (const forbidden of rule.forbidden) {
          if (forbidden.test(importPath)) {
            violations.push({
              file: relFile,
              line: lineNumberAt(content, match.index),
              importPath,
              rule: rule.id,
            });
          }
        }
      }
    }
  }

  return violations;
}

type DualModuleViolation = {
  file: string;
  directory: string;
  rule: "services-no-dual-module";
};

const IMPLEMENTATION_EXPORT = /\bexport\s+(?:async\s+)?(?:function|class|const)\b/;

function isImplementationModule(content: string): boolean {
  return IMPLEMENTATION_EXPORT.test(content);
}

/**
 * `src/services/foo.ts` + `src/services/foo/` is allowed only when the file
 * is a re-export shim. Duplicate implementations (e.g. rooms-admin) are forbidden.
 */
export function auditDualServiceModules(root = SRC): DualModuleViolation[] {
  const servicesDir = path.join(root, "services");
  if (!fs.existsSync(servicesDir)) return [];

  const violations: DualModuleViolation[] = [];
  for (const entry of fs.readdirSync(servicesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(servicesDir, entry.name);
    const sibling = path.join(servicesDir, `${entry.name}.ts`);
    if (!fs.existsSync(sibling)) continue;
    const content = fs.readFileSync(sibling, "utf8");
    if (!isImplementationModule(content)) continue;
    violations.push({
      file: path.relative(process.cwd(), sibling).replace(/\\/g, "/"),
      directory: path.relative(process.cwd(), dir).replace(/\\/g, "/"),
      rule: "services-no-dual-module",
    });
  }
  return violations;
}

type DirectQueryViolation = {
  file: string;
  line: number;
  call: string;
  rule: "queries-only-in-services";
};

/** Layers that reach the database only through services. */
const NO_DIRECT_QUERY_LAYERS = ["app", "features", "components", "layout"];

const DIRECT_QUERY_RE = /\.(?:from|rpc)\(\s*["'`][\w.]+["'`]|\.storage\b|\.auth\.admin\b/g;

/**
 * Table reads and writes, database functions, storage and user administration live in
 * src/services; app routes, features, components and layout call those services.
 */
export function auditDirectQueries(root = SRC): DirectQueryViolation[] {
  const violations: DirectQueryViolation[] = [];
  for (const layer of NO_DIRECT_QUERY_LAYERS) {
    const dir = path.join(root, layer);
    if (!fs.existsSync(dir)) continue;
    for (const file of listSourceFiles(dir)) {
      const content = fs.readFileSync(file, "utf8");
      DIRECT_QUERY_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = DIRECT_QUERY_RE.exec(content)) !== null) {
        violations.push({
          file: path.relative(process.cwd(), file).replace(/\\/g, "/"),
          line: lineNumberAt(content, match.index),
          call: match[0],
          rule: "queries-only-in-services",
        });
      }
    }
  }
  return violations;
}
