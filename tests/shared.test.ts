// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  ANKI_RESERVED_KEYS,
  DEFAULT_SETTINGS,
  SHORTCUTS,
  cardStateKey,
  collectClozeTokens,
  compareFillAnswer,
  expandRandomOneCloze,
  loadSettings,
  normalizeMasks,
  normalizeMathHtml,
  normalizeOcclusionImageHtml,
  normalizeShortcutKey,
  registerKeydownHandler,
  renderCloze,
  renderInlineCloze,
  saveSettings,
} from "../src/shared";

describe("safe field rendering", () => {
  it("keeps code dollars literal while converting surrounding math", () => {
    const result = normalizeMathHtml('<code>echo $HOME</code><pre>$5</pre><span>$x$</span>');
    expect(result).toContain("<code>echo $HOME</code>");
    expect(result).toContain("<pre>$5</pre>");
    expect(result).toContain("<span>\\(x\\)</span>");
  });

  it("renders inline markdown code, bold, and tier badges safely without XSS", () => {
    const result = normalizeMathHtml("[必然约束] 执行 `int t = x + 1;` 与 **$HOME** 时不解析 `$x$` 但解析 $y$");
    const container = document.createElement("div");
    container.innerHTML = result;
    expect(container.querySelector(".tier-forced")?.textContent).toBe("必然约束");
    const codes = Array.from(container.querySelectorAll("code.inline-code")).map((el) => el.textContent);
    expect(codes).toEqual(["int t = x + 1;", "$x$"]);
    expect(container.querySelector("strong")?.textContent).toBe("$HOME");
    expect(container.innerHTML).toContain("\\(y\\)");
  });

  it("removes executable markup from rich HTML", () => {
    const result = normalizeMathHtml('<script>window.pwned=1</script><img src="x" onerror="window.pwned=1"><a href="javascript:alert(1)">safe</a>');
    const container = document.createElement("div");
    container.innerHTML = result;
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")?.hasAttribute("onerror")).toBe(false);
    expect(container.querySelector("a")?.hasAttribute("href")).toBe(false);
  });

  it("drops forms, SVG, MathML, and unsafe URL actions", () => {
    const result = normalizeMathHtml('<form action="javascript:alert(1)"><input type="submit"></form><svg onload="alert(1)"><circle></circle></svg><math><mtext>x</mtext></math>');
    const container = document.createElement("div");
    container.innerHTML = result;
    expect(container.querySelector("form, input, svg, math")).toBeNull();
  });

  it("preserves the supported formatting and media tags", () => {
    const source = '<div><strong>strong</strong><em>em</em><br><img class="content-image" src="media.png" alt="media"><table><thead><tr><th scope="col">H</th></tr></thead><tbody><tr><td colspan="1">D</td></tr></tbody></table><a href="https://example.com" target="_blank">link</a></div>';
    const result = normalizeMathHtml(source);
    const container = document.createElement("div");
    container.innerHTML = result;
    expect(container.querySelector("strong")?.textContent).toBe("strong");
    expect(container.querySelector("em")?.textContent).toBe("em");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("media.png");
    expect(container.querySelector("table td")?.textContent).toBe("D");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://example.com");
    expect(container.querySelector("a")?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("preserves generated fill inputs while dropping field-provided controls", () => {
    const result = renderCloze('Answer {{c1::42}}<input onclick="window.pwned=1">', "front", "line", { "1": "draft" });
    const container = document.createElement("div");
    container.innerHTML = result;
    const inputs = container.querySelectorAll("input.fill-input");
    expect(inputs).toHaveLength(1);
    expect(inputs[0].getAttribute("value")).toBe("draft");
    expect(inputs[0].hasAttribute("onclick")).toBe(false);
  });

  it("renders mindmap text as text rather than HTML", () => {
    const result = renderInlineCloze('<img src=x onerror="window.pwned=1">', "front");
    const container = document.createElement("div");
    container.innerHTML = result;
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img src=x onerror=");
  });

  it("adds the occlusion image class and removes handlers", () => {
    const result = normalizeOcclusionImageHtml('<img src="red.png" onerror="window.pwned=1">');
    const container = document.createElement("div");
    container.innerHTML = result;
    const image = container.querySelector("img");
    expect(image?.classList.contains("occlusion-image")).toBe(true);
    expect(image?.hasAttribute("onerror")).toBe(false);
  });

  it("preserves iOS AnkiMobile WebView image URLs while still stripping unsafe schemes", () => {
    const allowed = [
      "ch2_multiplexing_4ways.png",
      "ankimobile://media/ch2_multiplexing_4ways.png",
      "anki-media://ch2_multiplexing_4ways.png",
      "applewebdata://1234-5678/ch2_multiplexing_4ways.png",
    ];
    for (const src of allowed) {
      const result = normalizeOcclusionImageHtml(`<img src="${src}">`);
      const container = document.createElement("div");
      container.innerHTML = result;
      expect(container.querySelector("img")?.getAttribute("src")).toBe(src);
    }

    const blocked = normalizeOcclusionImageHtml('<img src="javascript:alert(1)"><img src="data:text/html,<script>1</script>">');
    const container = document.createElement("div");
    container.innerHTML = blocked;
    container.querySelectorAll("img").forEach((img) => {
      expect(img.hasAttribute("src")).toBe(false);
    });
  });
});

describe("normalized state and data", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    const storage: Storage = {
      get length() {
        return values.size;
      },
      clear: () => values.clear(),
      getItem: (key) => values.get(key) ?? null,
      key: (index) => Array.from(values.keys())[index] ?? null,
      removeItem: (key) => values.delete(key),
      setItem: (key, value) => values.set(key, value),
    };
    Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
  });

  it("namespaces review state by deck and card id", () => {
    expect(cardStateKey({ deck: "Deck A", id: "C01" })).not.toBe(cardStateKey({ deck: "Deck B", id: "C01" }));
  });

  it("rejects invalid persisted settings values", () => {
    window.localStorage.setItem("AAS-SETTINGS", JSON.stringify({
      showType: "yes",
      fillMode: "invalid",
      theme: "unknown",
      randomOptions: true,
    }));
    const settings = loadSettings();
    expect(settings.showType).toBe(true);
    expect(settings.fillMode).toBe("line");
    expect(settings.theme).toBe("warm");
    expect(settings.randomOptions).toBe(true);
  });

  it("hides front notes by default and migrates legacy unversioned showNotesFront", () => {
    expect(loadSettings().showNotesFront).toBe(false);
    window.localStorage.setItem("AAS-SETTINGS", JSON.stringify({ showNotesFront: true }));
    expect(loadSettings().showNotesFront).toBe(false);
    saveSettings({ ...DEFAULT_SETTINGS, showNotesFront: true });
    expect(loadSettings().showNotesFront).toBe(true);
  });

  it("persists choice display settings and clamps delay boundaries", () => {
    saveSettings({ ...DEFAULT_SETTINGS, choiceDisplay: "manual", choiceDelayMs: -250 });
    expect(loadSettings()).toMatchObject({ choiceDisplay: "manual", choiceDelayMs: 0 });

    window.localStorage.setItem("AAS-SETTINGS", JSON.stringify({ choiceDisplay: "delay", choiceDelayMs: 99999 }));
    expect(loadSettings()).toMatchObject({ choiceDisplay: "delay", choiceDelayMs: 60000 });
  });

  it("filters invalid masks and clamps valid coordinates", () => {
    const masks = normalizeMasks([
      { id: "a", x: -10, y: 90, w: 40, h: 30, label: "safe" },
      { id: "b", x: 10, y: 10, w: 0, h: 10 },
      { id: "c", x: "nan", y: 10, w: 10, h: 10 },
    ]);
    expect(masks).toEqual([{ id: "a", x: 0, y: 90, w: 40, h: 10, label: "safe" }]);
  });

  it("decodes escaped cloze answers for comparison and display", () => {
    expect(collectClozeTokens("{{c1::String\\::new()}}")).toEqual([
      { answer: "String::new()", hint: "" },
    ]);
    expect(renderCloze("{{c1::String\\::new()}}", "back")).toContain("String::new()");
    expect(collectClozeTokens("{{c1::vector&lt;int&gt;::type}}")).toEqual([
      { answer: "vector<int>", hint: "type" },
    ]);
  });

  it("expands random_one multi-cloze prompts into single-cloze variants while unwrapping escaped answers", () => {
    const prompt = "调用 {{c1::String\\::new()::构造}} 返回 {{c2::空串::值}} 耗时 {{c3::$O(1)$::复杂度}}";
    const expanded = expandRandomOneCloze(prompt);
    expect(expanded).toHaveLength(3);
    expect(expanded[0]).toBe("调用 {{c1::String\\::new()::构造}} 返回 空串 耗时 $O(1)$");
    expect(expanded[1]).toBe("调用 String::new() 返回 {{c1::空串::值}} 耗时 $O(1)$");
    expect(expanded[2]).toBe("调用 String::new() 返回 空串 耗时 {{c1::$O(1)$::复杂度}}");
    expect(expandRandomOneCloze("仅一个空 {{c1::A}}")).toEqual(["仅一个空 {{c1::A}}"]);
  });
});

describe("keyboard shortcut invariants", () => {
  it("never collides with Anki Desktop reserved shortcuts", () => {
    const allFrontKeys = [
      SHORTCUTS.front.confidenceHigh,
      SHORTCUTS.front.confidenceMedium,
      SHORTCUTS.front.confidenceLow,
      SHORTCUTS.front.choiceReveal,
      ...SHORTCUTS.front.choiceOptions,
      SHORTCUTS.front.fillFocus,
      SHORTCUTS.front.fillSubmit,
      SHORTCUTS.front.fillClear,
      SHORTCUTS.front.maskNext,
      SHORTCUTS.front.maskToggle,
      SHORTCUTS.front.settings,
    ];
    const allBackKeys = Object.values(SHORTCUTS.back);
    for (const key of [SHORTCUTS.common.help, ...allFrontKeys, ...allBackKeys]) {
      expect(ANKI_RESERVED_KEYS.has(key)).toBe(false);
    }
    expect(new Set(allBackKeys).size).toBe(allBackKeys.length);
  });

  it("normalizes single keys, tolerates Chinese punctuation, and ignores modifiers", () => {
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "Z" }))).toBe("z");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "?", shiftKey: true }))).toBe("?");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "？", shiftKey: true }))).toBe("?");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "，" }))).toBe(",");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "、" }))).toBe("/");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "z", metaKey: true }))).toBe("");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "c", ctrlKey: true }))).toBe("");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "x", altKey: true }))).toBe("");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "z", shiftKey: true }))).toBe("");
    expect(normalizeShortcutKey(new KeyboardEvent("keydown", { key: "z", repeat: true }))).toBe("");
  });

  it("replaces previous keydown listeners across Anki card transitions", () => {
    const calls: string[] = [];
    registerKeydownHandler(() => calls.push("first"));
    registerKeydownHandler(() => calls.push("second"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "z", bubbles: true }));
    expect(calls).toEqual(["second"]);
  });

  it("grades formula shorthands with normalization and 3-state feedback", () => {
    expect(compareFillAnswer("B_baud log_2{M}", "$B_{baud}\\log_2 M$")).toBe("correct");
    expect(compareFillAnswer("2*B*log2(M)", "$2B\\log_2 M$")).toBe("correct");
    expect(compareFillAnswer("10^(D/10)", "$10^{D/10}$")).toBe("correct");
    expect(compareFillAnswer("B log2(1+S/N)", "$B\\log_2(1+S/N)$")).toBe("correct");
    expect(compareFillAnswer("\\frac{L}{R}", "$L / R$")).toBe("correct");
    expect(compareFillAnswer("log2(M) * B_baud", "$B_{baud}\\log_2 M$")).toBe("review");
    expect(compareFillAnswer("(h-1)L/R + M/R", "$M/R+(h-1)L/R$")).toBe("review");
    expect(compareFillAnswer("振幅和相位", "振幅与相位")).toBe("review");
    expect(compareFillAnswer("发送时延", "传播时延")).toBe("wrong");
    expect(compareFillAnswer("100", "$1000$")).toBe("wrong");
    expect(compareFillAnswer("d_trans", "$d_{prop}$")).toBe("wrong");
    expect(compareFillAnswer("L/R", "$d / v$")).toBe("wrong");
  });
});
