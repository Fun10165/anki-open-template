import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const EXPECTED_FIELDS = [
  "id",
  "type",
  "question",
  "options",
  "answer",
  "notes",
  "extra",
  "audio",
  "occlusion_image",
];

const EXPECTED_RAW_IDS = [
  "raw-id",
  "raw-type",
  "raw-question",
  "raw-options",
  "raw-answer",
  "raw-notes",
  "raw-extra",
  "raw-audio",
  "raw-occlusion-image",
  "raw-tags",
  "raw-deck",
];

const failures = [];

function fail(msg) {
  failures.push(msg);
}

async function checkTemplates() {
  for (const side of ["front", "back"]) {
    const tplPath = path.join(root, "templates", `${side}.template.html`);
    const htmlPath = path.join(root, `${side}.html`);
    const tpl = await fs.readFile(tplPath, "utf8");
    for (const rawId of EXPECTED_RAW_IDS) {
      if (!tpl.includes(`id="${rawId}"`)) {
        fail(
          `templates/${side}.template.html is missing hidden field binding id="${rawId}". Keep all 11 raw-* field elements intact.`,
        );
      }
    }
    const generated = await fs.readFile(htmlPath, "utf8");
    if (generated.includes("/*__SCRIPT__*/")) {
      fail(
        `${side}.html still contains an unreplaced /*__SCRIPT__*/ placeholder. Run "npm run build".`,
      );
    }
  }
}

async function checkPythonFieldContract() {
  const py = await fs.readFile(path.join(root, "scripts", "generate_apkg.py"), "utf8");
  const match = py.match(/fields\s*=\s*\[([\s\S]*?)\]/);
  if (!match) {
    fail("scripts/generate_apkg.py must define fields=[...] inside build_model() for the 9-field Anki model.");
    return;
  }
  const parsed = Array.from(match[1].matchAll(/\{"name"\s*:\s*"([^"]+)"\}/g), (m) => m[1]);
  if (JSON.stringify(parsed) !== JSON.stringify(EXPECTED_FIELDS)) {
    fail(
      `scripts/generate_apkg.py model fields mismatch: got ${JSON.stringify(parsed)}, expected ${JSON.stringify(EXPECTED_FIELDS)}.`,
    );
  }
}

async function checkSharedRuntimeInvariants() {
  const shared = await fs.readFile(path.join(root, "src", "shared.ts"), "utf8");

  // 1. Every raw-* binding must be read in src/shared.ts.
  for (const rawId of EXPECTED_RAW_IDS) {
    if (!shared.includes(`"${rawId}"`)) {
      fail(`src/shared.ts does not reference "${rawId}" in readFields().`);
    }
  }

  // 2. Every review-scoped *Prefix key in STORAGE_KEYS must be cleared in clearReviewState().
  const keysBlock = shared.match(/export const STORAGE_KEYS\s*=\s*\{([\s\S]*?)\};/);
  const clearBlock = shared.match(/export function clearReviewState\([\s\S]*?\n\}/);
  if (!keysBlock || !clearBlock) {
    fail("src/shared.ts must export STORAGE_KEYS and clearReviewState().");
    return;
  }
  const prefixes = Array.from(keysBlock[1].matchAll(/\b(\w+Prefix)\s*:/g), (m) => m[1]);
  for (const key of prefixes) {
    if (!clearBlock[0].includes(`STORAGE_KEYS.${key}`)) {
      fail(
        `Session state leak: STORAGE_KEYS.${key} is not cleared inside clearReviewState() in src/shared.ts. Add clearSessionState(STORAGE_KEYS.${key}, stateKey).`,
      );
    }
  }
}

async function checkNoHardcodedMachinePaths() {
  const dirs = ["src", "templates", "scripts", "skills"];
  const rootFiles = ["AGENTS.md", "README.md", "en.md", "package.json"];
  const targets = [];

  for (const f of rootFiles) {
    const full = path.join(root, f);
    try {
      await fs.access(full);
      targets.push(full);
    } catch {
      // Optional root file.
    }
  }

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === "__pycache__" || ent.name === "node_modules" || ent.name.startsWith(".")) {
        continue;
      }
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(full);
      } else if (/\.(ts|js|mjs|py|html|md|yaml|yml|json)$/.test(ent.name)) {
        targets.push(full);
      }
    }
  }

  for (const d of dirs) {
    await walk(path.join(root, d));
  }

  const absPathRe = /(\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/)/;
  for (const file of targets) {
    const content = await fs.readFile(file, "utf8");
    const m = content.match(absPathRe);
    if (m) {
      fail(
        `${path.relative(root, file)} contains hardcoded personal path "${m[1]}". Use relative paths or Path(__file__).`,
      );
    }
  }
}

await checkTemplates();
await checkPythonFieldContract();
await checkSharedRuntimeInvariants();
await checkNoHardcodedMachinePaths();

if (failures.length > 0) {
  console.error("anki-open-template invariant check failed:\n");
  for (const f of failures) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
}
console.log("anki-open-template invariants OK (9-field contract, session cleanup, templates, portability).");
