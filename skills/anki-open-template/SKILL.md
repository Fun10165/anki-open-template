---
name: anki-open-template
description: Use when maintaining or extending anki-open-template (TypeScript runtime, HTML shells, CSS, build/APKG scripts). Do not use for authoring study cards.
disable-model-invocation: true
---

# Anki Open Template

1. Edit sources only: `src/`, `templates/`, `styles.css`, `scripts/generate_apkg.py`. Never hand-edit generated `front.html` / `back.html`.
2. Rebuild and pass the single deterministic verification gate:

```bash
npm run build && npm run check
```

`npm run check` runs ES2018 typecheck, ESLint, generated-HTML parity (`--check`), 9-field & session-cleanup invariants, DOM/XSS Vitest suite, and Python APKG tests. Fix any failure at the source.

3. When changing layout or CSS, render real card screenshots (light + dark, desktop + mobile) and visually inspect them before finishing.
4. For the 9-field card data contract, read [references/card-schema.md](./references/card-schema.md).
