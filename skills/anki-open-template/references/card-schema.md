# Card Schema Reference (9-Field Contract)

Every card uses these 9 Anki note fields (leave unused fields empty):

`id`, `type`, `question`, `options`, `answer`, `notes`, `extra`, `audio`, `occlusion_image`

## Supported Card Types

- **Choice (`choice`)**: `options` joined by `||` (or newlines); `answer` uses 1-based indices (`1` or `1||3||5`). Multi-answer questions must state multiple answers may be correct. Avoid surface cues (e.g. correct option much longer than distractors).
- **QA (`qa`)**: `options` empty; `answer` is plain text (literal `<...>` such as `std::vector<int>` stays plain text, never HTML).
- **Fill (`fill`)**: `options` empty; inline cloze in `question` uses `{{c1::answer::hint}}` (hint optional). Escape literal `::` inside an answer as `\::` (e.g. `{{c1::String\::new()}}`), while keeping canonical `answer` unescaped (`String::new()`), multiple answers joined by `||`. Supports `extra.variants` (array of cloze-containing alternative stems) and `extra.cloze_mode: "random_one"` (SuperMemo-style: on multi-cloze prompts, randomly hides 1 cloze slot and reveals the others per review; combines multiplicatively with `extra.variants`).
- **Occlusion (`occlusion`)**: `occlusion_image` holds rendered `<img>` HTML; `extra` is strict JSON `{"image": "file.png", "masks": [{"id": "1", "x": 10, "y": 10, "w": 25, "h": 30, "label": "区域1"}]}`. Mask labels are plain text.
- **Mindmap (`mindmap`)**: `extra` is strict JSON `{"mindmap": [{"text": "节点", "children": [{"text": "子节点：{{c1::答案}}"}]}]}`. Node text is plain text.
- **Audio (`qa` + `audio`)**: `audio` holds Anki sound markup `[sound:file.ext]`.

## Default ID Prefixes

`C` choice · `Q` QA · `F` fill · `O` occlusion · `M` mindmap · `A` audio · `R` regression

## Python Packaging Safety (`scripts/generate_apkg.py`)

- Pass ordinary strings as `str` (auto-escaped by `prepare_note_fields()`).
- Wrap intentional rich HTML in `question`, `options`, `notes`, or `occlusion_image` with `trusted_html(...)` **after** all string concatenation is complete.
- Never wrap `answer`, `extra`, mask labels, or mindmap node text with `trusted_html(...)`.
- `write_deck()` derives stable GUIDs from `(DECK_ID, card id)` and rejects duplicate IDs.
