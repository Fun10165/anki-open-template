# Anki Open Template

[中文](./README.md) | English

[![CI](https://github.com/Fun10165/anki-open-template/actions/workflows/ci.yml/badge.svg)](https://github.com/Fun10165/anki-open-template/actions/workflows/ci.yml)

A multi-format Anki card template designed primarily for Chinese study cards. One note type handles single-choice, multi-choice, QA, cloze fill-in, image occlusion, mindmap, and audio cards across Anki Desktop, AnkiDroid, AnkiMobile, and AnkiWeb, with automatic dark mode and three light themes (`warm`, `mint`, `slate`).

> Note: Typography, spacing, and UI labels are tuned for Chinese study cards; no dedicated English typography tuning is applied.

## Previews

### Choice Card (Light · Automatic Grading & Notes)

![Choice back light](screens/choice-back-light.png)

### QA Card (Dark · Prompt Variants & Confidence Check)

![QA back dark](screens/qa-back-dark.png)

### Fill-in & Mindmap Cards (Front)

![Fill front light](screens/fill-front-light.png)

![Mindmap front light](screens/mindmap-front-light.png)

### Mobile Narrow Screen (Manual Option Reveal)

<img src="screens/mobile-choice-light.png" alt="Mobile manual option reveal" width="360">

## Features

- **Six card formats in one note type**:
  - **Choice (`choice`)**: single- or multi-select with back-side grading, hit summary, missed/wrong highlights, and optional auto-flip.
  - **QA (`qa`)**: clean prompt, reference answer, and notes layout for conceptual recall.
  - **Fill-in (`fill`)**: inline cloze `{{c1::answer::hint}}` with three input styles (`line`, `box`, `mask`) and front-side input checking.
  - **Image occlusion (`occlusion`)**: click-to-reveal masks, reveal-next, reveal-all, and configurable reveal order (`tb-lr` / `lr-tb`).
  - **Mindmap (`mindmap`)**: collapsible tree outline with optional inline `{{c1::answer}}` blanks inside nodes.
  - **Audio (`audio`)**: embeds native Anki `[sound:...]` audio alongside any card type.
- **Anti-overfitting review controls**:
  - **Delayed or manual option reveal** (choice cards only): hide options until a timer elapses (`0`–`60000` ms) or until you tap **显示选项**, encouraging active recall before seeing choices.
  - **Random option order**: shuffle choices per review so you do not memorize letter positions.
  - **Prompt variants**: add alternative phrasings in `extra.variants` to rotate how the same concept is asked.
  - **Confidence self-check (`稳 / 糊 / 蒙`)**: mark confidence on the front; high-confidence misses are flagged on the back.
- **Readable technical notes**:
  - Clean light (`warm` / `mint` / `slate`) and dark mode styling with inline Markdown (`` `code` ``, `**bold**`) and MathJax (`$...$`, `$$...$$`) support.
  - Front-side notes are hidden by default to prevent spoilers and can be toggled in the built-in card settings modal.

## Keyboard Shortcuts (Desktop)

All bindings avoid Anki Desktop's built-in reviewer/global shortcuts (`1`–`7`, `a/b/d/e/i/m/o/r/s/t/u/v/y`, `Space`/`Enter`), ignore modified keypresses (`Cmd`/`Ctrl`/`Alt`), and stay inactive while typing inside inputs. Desktop buttons show inline keycap hints; touch and narrow screens hide them automatically.

| Context | Key | Action |
| --- | --- | --- |
| Front & Back | `?` | Toggle the full keyboard shortcut reference modal |
| Front (all) | `Z` / `X` / `C` | Toggle confidence rating: **稳** / **糊** / **蒙** |
| Front (all) | `,` / `Esc` | Toggle settings modal (`Esc` also blurs inputs) |
| Front (choice) | `Q` | Reveal options in manual mode |
| Front (choice) | `F` `G` `H` `J` `K` `L` | Select visible options 1–6 |
| Front (fill) | `F` / `Q` / `W` | Focus first empty blank / Check / Clear |
| Front (occlusion) | `N` / `W` | Reveal next mask / Toggle all masks |
| Back (desktop portal) | `X` / `G` / `P` / `W` / `N` / `L` / `/` | Log miss / Cheatsheet / Practice / Re-explain / MarginNote / Leech / Focus capture input |

## Quick Start

### Option 1: Import the Sample Deck (Recommended)

Generate a ready-to-import `.apkg` containing the note type and sample cards for every format:

```bash
uv sync --frozen
uv run scripts/generate_apkg.py
```

Import the generated `anki-open-template-test.apkg` into Anki.

### Option 2: Set Up the Note Type Manually

1. Create a note type in Anki with these **9 fields in order**:
   `id`, `type`, `question`, `options`, `answer`, `notes`, `extra`, `audio`, `occlusion_image`
2. Paste the repository files into the note type's card template editor:
   - [`front.html`](./front.html) → Front Template
   - [`back.html`](./back.html) → Back Template
   - [`styles.css`](./styles.css) → Styling
3. See [card-schema.md](./skills/anki-open-template/references/card-schema.md) for the exact 9-field schema, `extra` JSON formats, and Python packaging contract, and [TEST_DATA.md](./TEST_DATA.md) for manual test cards.

## Development & Verification

Runtime source code lives in `src/` (TypeScript) and HTML skeletons live in `templates/`. Root `front.html` and `back.html` are generated artifacts—edit the source files and rebuild instead of editing generated HTML directly.

```bash
npm install
npm run build   # TypeScript typecheck + ESLint + bundle front.html / back.html
npm run check   # Full gate: typecheck, lint, template freshness, invariants, JS & Python tests
```

## License & Credits

- Licensed under [GPL-3.0-only](./LICENSE).
- Originally derived from [git9527/anki-awesome-select](https://github.com/git9527/anki-awesome-select).
