// @vitest-environment node

import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

interface TemplateFieldValues {
  id: string;
  type: string;
  question: string;
  options: string;
  answer: string;
  notes: string;
  extra: string;
  audio: string;
  occlusionImage: string;
  tags: string;
  deck: string;
}

const EMPTY_FIELDS: TemplateFieldValues = {
  id: "TEST",
  type: "qa",
  question: "Question",
  options: "",
  answer: "Answer",
  notes: "",
  extra: "",
  audio: "",
  occlusionImage: "",
  tags: "test",
  deck: "Tests",
};

function renderTemplate(
  side: "front" | "back",
  overrides: Partial<TemplateFieldValues>,
  storedSettings?: Record<string, unknown>,
  beforeParseHook?: (window: JSDOM["window"]) => void,
): JSDOM {
  const fields = { ...EMPTY_FIELDS, ...overrides };
  let template = fs.readFileSync(path.join(process.cwd(), `${side}.html`), "utf8");
  const replacements: Record<string, string> = {
    "{{id}}": fields.id,
    "{{type}}": fields.type,
    "{{question}}": fields.question,
    "{{options}}": fields.options,
    "{{answer}}": fields.answer,
    "{{notes}}": fields.notes,
    "{{extra}}": fields.extra,
    "{{audio}}": fields.audio,
    "{{occlusion_image}}": fields.occlusionImage,
    "{{Tags}}": fields.tags,
    "{{Deck}}": fields.deck,
  };
  Object.entries(replacements).forEach(([placeholder, value]) => {
    template = template.split(placeholder).join(value);
  });
  return new JSDOM(`<!doctype html><html><body class="card">${template}</body></html>`, {
    runScripts: "dangerously",
    url: "https://anki-template.test/",
    beforeParse(window) {
      if (storedSettings) {
        window.localStorage.setItem("AAS-SETTINGS", JSON.stringify(storedSettings));
      }
      if (beforeParseHook) {
        beforeParseHook(window);
      }
    },
  });
}

const CHOICE_FIELDS: Partial<TemplateFieldValues> = {
  id: "CHOICE-DISPLAY",
  type: "choice",
  question: "Question",
  options: "One||Two||Three||Four",
  answer: "2",
};

afterEach(() => {
  vi.useRealTimers();
});

describe("generated template field contract", () => {
  it("preserves literal angle brackets in the prompt and QA answer", () => {
    const dom = renderTemplate("back", {
      id: "R07",
      question: "What does &lt;div&gt; mean? C++ 类型 std::vector&lt;int&gt;。",
      answer: "std::vector&lt;int&gt;",
    });
    const document = dom.window.document;
    expect(document.getElementById("prompt")?.textContent).toContain("<div>");
    expect(document.getElementById("prompt")?.textContent).toContain("std::vector<int>");
    expect(document.getElementById("back-interaction")?.textContent).toContain("std::vector<int>");
    expect(document.querySelector("#back-interaction int")).toBeNull();
  });

  it("keeps dollars literal inside code elements", () => {
    const dom = renderTemplate("front", {
      id: "R08",
      question: "Shell 示例：<code>echo $HOME</code>；价格示例：<code>$5</code>；公式 $x$。",
    });
    const document = dom.window.document;
    const code = Array.from(document.querySelectorAll("#prompt code")).map((element) => element.textContent);
    expect(code).toEqual(["echo $HOME", "$5"]);
    expect(document.getElementById("prompt")?.innerHTML).toContain("\\(x\\)");
  });

  it("parses escaped extra JSON and renders its node as inert text", () => {
    const dom = renderTemplate("front", {
      id: "R09",
      type: "mindmap",
      extra: '{"mindmap":[{"text":"&lt;img src=x onerror=document.documentElement.dataset.injected=1&gt;"}]}',
    });
    const document = dom.window.document;
    const label = document.querySelector(".mindmap-label");
    expect(label?.textContent).toContain("<img src=x onerror=");
    expect(label?.querySelector("img")).toBeNull();
    expect(document.documentElement.dataset.injected).toBeUndefined();
  });

  it("sanitizes rich HTML and normalizes occlusion images", () => {
    const dom = renderTemplate("front", {
      id: "O-SAFE",
      type: "occlusion",
      extra: '{"masks":[{"id":"1","x":10,"y":10,"w":20,"h":20,"label":"&lt;img src=x onerror=alert(1)&gt;"}]}',
      occlusionImage: '<img src="red.png" onerror="document.documentElement.dataset.injected=1">',
    });
    const document = dom.window.document;
    const image = document.querySelector(".occlusion-canvas img");
    expect(image?.classList.contains("occlusion-image")).toBe(true);
    expect(image?.getAttribute("src")).toBe("red.png");
    expect(image?.hasAttribute("onerror")).toBe(false);
    expect(document.querySelector(".occlusion-mask img")).toBeNull();
    expect(document.documentElement.dataset.injected).toBeUndefined();
  });

  it("shows choice options immediately by default", () => {
    const dom = renderTemplate("front", CHOICE_FIELDS);
    expect(dom.window.document.querySelectorAll(".option-card")).toHaveLength(4);
    expect(dom.window.document.getElementById("choice-reveal")).toBeNull();
    dom.window.close();
  });

  it("keeps manual choice options inaccessible until explicitly revealed", () => {
    const dom = renderTemplate("front", CHOICE_FIELDS, { choiceDisplay: "manual" });
    const document = dom.window.document;
    const revealCommands: string[] = [];
    Object.assign(dom.window, { pycmd: (command: string) => revealCommands.push(command) });
    expect(document.querySelectorAll(".option-card")).toHaveLength(0);
    expect(document.getElementById("setting-choice-delay-row")?.classList.contains("hidden")).toBe(true);
    expect((document.getElementById("setting-choice-delay-ms") as HTMLInputElement).disabled).toBe(true);
    const reveal = document.getElementById("choice-reveal") as HTMLButtonElement;
    expect(reveal.textContent).toBe("显示选项");
    reveal.click();
    expect(document.querySelectorAll(".option-card")).toHaveLength(4);
    expect(document.querySelectorAll(".selected-option")).toHaveLength(0);
    expect(dom.window.sessionStorage.length).toBe(0);
    expect(revealCommands).toEqual([]);
    dom.window.close();
  });

  it("reveals delayed choice options only after the configured interval", () => {
    vi.useFakeTimers();
    const dom = renderTemplate("front", CHOICE_FIELDS, { choiceDisplay: "delay", choiceDelayMs: 750 });
    const document = dom.window.document;
    expect(document.querySelectorAll(".option-card")).toHaveLength(0);
    expect(document.getElementById("setting-choice-delay-row")?.classList.contains("hidden")).toBe(false);
    expect((document.getElementById("setting-choice-delay-ms") as HTMLInputElement).disabled).toBe(false);
    expect(document.querySelector(".choice-gate")?.textContent).toContain("750 ms");
    vi.advanceTimersByTime(749);
    expect(document.querySelectorAll(".option-card")).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(document.querySelectorAll(".option-card")).toHaveLength(4);
    dom.window.close();
  });

  it("cancels a pending delay when switching to manual mode", () => {
    vi.useFakeTimers();
    const dom = renderTemplate("front", CHOICE_FIELDS, { choiceDisplay: "delay", choiceDelayMs: 750 });
    const document = dom.window.document;
    const select = document.getElementById("setting-choice-display") as HTMLSelectElement;
    select.value = "manual";
    select.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    vi.advanceTimersByTime(750);
    expect(document.querySelectorAll(".option-card")).toHaveLength(0);
    expect(document.getElementById("choice-reveal")).not.toBeNull();
    dom.window.close();
  });

  it("persists the manual display mode across a template refresh", () => {
    const first = renderTemplate("front", CHOICE_FIELDS);
    const select = first.window.document.getElementById("setting-choice-display") as HTMLSelectElement;
    select.value = "manual";
    select.dispatchEvent(new first.window.Event("change", { bubbles: true }));
    const persisted = JSON.parse(first.window.localStorage.getItem("AAS-SETTINGS") || "{}");
    first.window.close();

    const refreshed = renderTemplate("front", CHOICE_FIELDS, persisted);
    expect(refreshed.window.document.querySelectorAll(".option-card")).toHaveLength(0);
    expect(refreshed.window.document.getElementById("choice-reveal")).not.toBeNull();
    refreshed.window.close();
  });

  it("does not render the startup probe and exposes dialog semantics", () => {
    const dom = renderTemplate("front", {});
    const document = dom.window.document;
    expect(document.getElementById("anki-startup-probe")).toBeNull();
    const modal = document.getElementById("settings-modal");
    expect(modal?.getAttribute("role")).toBe("dialog");
    expect(modal?.getAttribute("aria-modal")).toBe("true");
    expect(modal?.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps question variants consistent from front to back and clears variant state", () => {
    const fields: Partial<TemplateFieldValues> = {
      id: "VAR-1",
      type: "qa",
      question: "Primary stem",
      answer: "Canonical answer",
      extra: JSON.stringify({ variants: ["Variant stem A", "Variant stem B"] }),
    };
    const front = renderTemplate("front", fields, undefined, (win) => {
      win.Math.random = () => 0.99;
    });
    expect(front.window.document.getElementById("prompt")?.textContent).toBe("Variant stem B");
    expect(front.window.document.getElementById("variant-badge")?.textContent).toBe("变体 3/3");
    const savedEntries: Array<[string, string]> = [];
    for (let i = 0; i < front.window.sessionStorage.length; i += 1) {
      const k = front.window.sessionStorage.key(i);
      if (k) {
        savedEntries.push([k, front.window.sessionStorage.getItem(k) || ""]);
      }
    }
    front.window.close();

    const back = renderTemplate("back", fields, undefined, (win) => {
      for (const [k, v] of savedEntries) {
        win.sessionStorage.setItem(k, v);
      }
    });
    expect(back.window.document.getElementById("prompt")?.textContent).toBe("Variant stem B");
    expect(back.window.document.getElementById("variant-badge")?.textContent).toBe("变体 3/3");
    expect(back.window.sessionStorage.length).toBe(0);
    back.window.close();
  });

  it("supports fill cards with extra.variants and SuperMemo random_one cloze expansion", () => {
    const fields: Partial<TemplateFieldValues> = {
      id: "FILL-VAR-1",
      type: "fill",
      question: "A 是 {{c1::发端::角}}，B 是 {{c2::收端::角}}",
      answer: "发端 || 收端",
      extra: JSON.stringify({
        cloze_mode: "random_one",
        variants: [
          "反向问：{{c1::收端}} 接收来自 {{c2::发端}} 的帧",
          "无挖空的无效变体应被忽略",
        ],
      }),
    };
    // Pool has 2 valid stems x 2 clozes = 4 items; 0.6 picks index 2 ("反向问：{{c1::收端}} 接收来自 发端 的帧")
    const front = renderTemplate("front", fields, undefined, (win) => {
      win.Math.random = () => 0.6;
    });
    const frontDoc = front.window.document;
    expect(frontDoc.getElementById("variant-badge")?.textContent).toBe("变体 3/4");
    const inputs = frontDoc.querySelectorAll<HTMLInputElement>("input.fill-input");
    expect(inputs).toHaveLength(1);
    expect(frontDoc.getElementById("prompt")?.textContent).toContain("接收来自 发端 的帧");
    inputs[0].value = "收端";
    inputs[0].dispatchEvent(new front.window.Event("input", { bubbles: true }));

    const savedEntries: Array<[string, string]> = [];
    for (let i = 0; i < front.window.sessionStorage.length; i += 1) {
      const k = front.window.sessionStorage.key(i);
      if (k) {
        savedEntries.push([k, front.window.sessionStorage.getItem(k) || ""]);
      }
    }
    front.window.close();

    const back = renderTemplate("back", fields, undefined, (win) => {
      for (const [k, v] of savedEntries) {
        win.sessionStorage.setItem(k, v);
      }
    });
    const backDoc = back.window.document;
    expect(backDoc.getElementById("variant-badge")?.textContent).toBe("变体 3/4");
    const rows = backDoc.querySelectorAll(".result-row");
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector(".result-user")?.classList.contains("is-correct")).toBe(true);
    expect(rows[0].querySelector(".result-answer")?.textContent).toContain("收端");
    expect(back.window.sessionStorage.length).toBe(0);
    back.window.close();
  });

  it("renders salience role without confidence bar", () => {
    const dom = renderTemplate("front", {
      id: "SAL-1",
      type: "qa",
      question: "What trade-off showed up in your project this week?",
      extra: JSON.stringify({ role: "salience", topic_repo: "abstraction" }),
    });
    const doc = dom.window.document;
    expect(doc.getElementById("card-type")?.textContent).toBe("启明卡");
    expect(doc.querySelector(".salience-card")).not.toBeNull();
    expect(doc.getElementById("confidence-bar")?.classList.contains("hidden")).toBe(true);
    dom.window.close();
  });

  it("activates recall-before-recognition scaffold when FSRS stability >= 21 days", () => {
    const dom = renderTemplate("front", CHOICE_FIELDS, undefined, (win) => {
      Object.assign(win, { __ankiPortalState: { stability: 28.4, lapses: 0, reps: 5 } });
    });
    const doc = dom.window.document;
    expect(doc.querySelectorAll(".option-card")).toHaveLength(0);
    expect(doc.querySelector(".choice-gate-message")?.textContent).toContain("稳定度已达 28 天");
    expect(doc.getElementById("choice-reveal")).not.toBeNull();
    dom.window.close();
  });

  it("flags high-confidence misses and renders desktop portal only when pycmd exists", () => {
    const fields: Partial<TemplateFieldValues> = {
      ...CHOICE_FIELDS,
      id: "PORTAL-1",
      extra: JSON.stringify({ topic_repo: "威猛先生", mn_link: "marginnote5app://note/123" }),
    };

    // Mobile / AnkiWeb (no pycmd) -> portal panel stays hidden
    const mobileBack = renderTemplate("back", fields);
    expect(mobileBack.window.document.getElementById("portal-panel")?.classList.contains("hidden")).toBe(true);
    mobileBack.window.close();

    // Desktop front: mark confidence "high", choose wrong option 1 (answer is 2)
    const front = renderTemplate("front", fields, { autoFlip: false });
    const highBtn = front.window.document.querySelector<HTMLButtonElement>('[data-confidence="high"]');
    highBtn?.click();
    const firstOpt = front.window.document.querySelector<HTMLButtonElement>('[data-option-key="1"]');
    firstOpt?.click();
    const sessionDump: Record<string, string> = {};
    for (let i = 0; i < front.window.sessionStorage.length; i += 1) {
      const k = front.window.sessionStorage.key(i);
      if (k) {
        sessionDump[k] = front.window.sessionStorage.getItem(k) || "";
      }
    }
    front.window.close();

    // Desktop back with pycmd + leech state
    const sent: string[] = [];
    const back = renderTemplate("back", fields, undefined, (win) => {
      for (const [k, v] of Object.entries(sessionDump)) {
        win.sessionStorage.setItem(k, v);
      }
      Object.assign(win, {
        pycmd: (msg: string) => sent.push(msg),
        __ankiPortalEnabled: true,
        __ankiPortalState: { stability: 24, lapses: 3, reps: 7 },
      });
    });
    const doc = back.window.document;
    expect(doc.getElementById("confidence-alert")?.classList.contains("is-miss")).toBe(true);
    expect(doc.getElementById("portal-panel")?.classList.contains("hidden")).toBe(false);
    expect(doc.getElementById("portal-leech-btn")?.classList.contains("portal-btn-danger")).toBe(true);
    expect(doc.getElementById("portal-task-btn")?.classList.contains("portal-btn-highlight")).toBe(true);

    doc.getElementById("confidence-log-miss")?.click();
    doc.getElementById("portal-cheatsheet-btn")?.click();
    doc.getElementById("portal-mn-btn")?.click();

    const captureInput = doc.getElementById("portal-capture-input") as HTMLInputElement;
    captureInput.value = "次氯酸钠";
    doc.getElementById("portal-capture-btn")?.click();
    expect(doc.getElementById("portal-capture-status")?.textContent).toContain("次氯酸钠");

    // Verify safe text-only cheatsheet callback (no XSS)
    const portalWin = back.window as unknown as { __ankiPortalShowCheatsheet?: (text: string) => void };
    portalWin.__ankiPortalShowCheatsheet?.("<img src=x onerror=alert(1)>\n骨架第一行");
    const sheet = doc.getElementById("portal-cheatsheet");
    expect(sheet?.classList.contains("hidden")).toBe(false);
    expect(sheet?.querySelector("img")).toBeNull();
    expect(sheet?.textContent).toContain("骨架第一行");

    expect(sent.some((m) => m.startsWith("dtp:confidence_miss:"))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:cheatsheet:"))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:open_mn:"))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:capture:"))).toBe(true);
    back.window.close();
  });

  it("supports front keyboard shortcuts for confidence, manual reveal, choice options, and settings", () => {
    const dom = renderTemplate("front", CHOICE_FIELDS, { choiceDisplay: "manual", autoFlip: false });
    const win = dom.window;
    const doc = win.document;
    const press = (key: string, init: KeyboardEventInit = {}) => {
      doc.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
    };

    // Confidence rating: z (稳) -> x (糊) -> x (toggle off) -> c (蒙), ignore Cmd+Z / Ctrl+C
    press("z");
    expect(doc.querySelector('[data-confidence="high"]')?.classList.contains("is-active")).toBe(true);
    press("c", { ctrlKey: true });
    expect(doc.querySelector('[data-confidence="high"]')?.classList.contains("is-active")).toBe(true);
    press("x");
    expect(doc.querySelector('[data-confidence="medium"]')?.classList.contains("is-active")).toBe(true);
    press("x");
    expect(doc.querySelector(".confidence-chip.is-active")).toBeNull();
    press("c");
    expect(doc.querySelector('[data-confidence="low"]')?.classList.contains("is-active")).toBe(true);

    // Settings modal via ',' (and Chinese '，') suppresses card shortcuts while open
    press("，");
    expect(doc.getElementById("settings-modal")?.classList.contains("hidden")).toBe(false);
    press("q");
    expect(doc.querySelectorAll(".option-card")).toHaveLength(0);
    press("Escape");
    expect(doc.getElementById("settings-modal")?.classList.contains("hidden")).toBe(true);

    // Manual choice reveal via 'q', then select option B via 'g'
    press("q");
    expect(doc.querySelectorAll(".option-card")).toHaveLength(4);
    press("g");
    const selected = doc.querySelector(".option-card.selected-option");
    expect(selected?.getAttribute("data-option-key")).toBe("2");
    dom.window.close();
  });

  it("supports fill and occlusion keyboard shortcuts without hijacking text input", () => {
    const fillDom = renderTemplate("front", {
      id: "FILL-KBD",
      type: "fill",
      question: "TCP hits {{c1::ssthresh::threshold}}.",
      answer: "ssthresh",
    }, { autoFlip: false });
    const fWin = fillDom.window;
    const fDoc = fWin.document;
    fDoc.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true }));
    const input = fDoc.querySelector(".fill-input") as HTMLInputElement;
    expect(fDoc.activeElement).toBe(input);

    // Typing 'z' inside input must NOT toggle confidence
    input.value = "z";
    input.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "z", bubbles: true, cancelable: true }));
    expect(fDoc.querySelector(".confidence-chip.is-active")).toBeNull();

    // Escape blurs input, then 'w' clears input
    input.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(fDoc.activeElement).not.toBe(input);
    fDoc.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "w", bubbles: true, cancelable: true }));
    expect((fDoc.querySelector(".fill-input") as HTMLInputElement).value).toBe("");
    fillDom.window.close();

    const occDom = renderTemplate("front", {
      id: "OCC-KBD",
      type: "occlusion",
      extra: JSON.stringify({
        masks: [
          { id: "1", x: 10, y: 10, w: 20, h: 20, label: "A" },
          { id: "2", x: 40, y: 40, w: 20, h: 20, label: "B" },
        ],
      }),
      occlusionImage: '<img src="red.png">',
    });
    const oWin = occDom.window;
    const oDoc = oWin.document;
    oDoc.dispatchEvent(new oWin.KeyboardEvent("keydown", { key: "n", bubbles: true, cancelable: true }));
    expect(oDoc.querySelectorAll(".occlusion-mask.is-revealed")).toHaveLength(1);
    oDoc.dispatchEvent(new oWin.KeyboardEvent("keydown", { key: "w", bubbles: true, cancelable: true }));
    expect(oDoc.querySelectorAll(".occlusion-mask.is-revealed")).toHaveLength(2);
    occDom.window.close();
  });

  it("supports back portal and confidence-miss shortcuts and cleans up front listeners on reuse", () => {
    const fields: Partial<TemplateFieldValues> = {
      ...CHOICE_FIELDS,
      id: "BACK-KBD",
      extra: JSON.stringify({ topic_repo: "os", mn_link: "marginnote5app://note/1" }),
    };
    const sent: string[] = [];
    const dom = renderTemplate("back", fields, undefined, (win) => {
      win.sessionStorage.setItem(`AAS-CONFIDENCE-${encodeURIComponent("Tests")}::BACK-KBD`, "high");
      win.sessionStorage.setItem(`AAS-SELECTED-${encodeURIComponent("Tests")}::BACK-KBD`, "1");
      Object.assign(win, {
        pycmd: (msg: string) => sent.push(msg),
        __ankiPortalEnabled: true,
        __ankiPortalState: { stability: 24, lapses: 3, reps: 7 },
      });
    });
    const win = dom.window;
    const doc = win.document;
    const press = (key: string) => {
      doc.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    };

    press("x");
    press("g");
    press("p");
    press("w");
    press("n");
    press("l");
    expect(sent.some((m) => m.startsWith("dtp:confidence_miss:"))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:cheatsheet:"))).toBe(true);
    expect(sent.some((m) => m.includes('"mode":"task"'))).toBe(true);
    expect(sent.some((m) => m.includes('"mode":"understand"'))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:open_mn:"))).toBe(true);
    expect(sent.some((m) => m.includes('"mode":"leech"'))).toBe(true);

    // '/' focuses capture input; typing 'g' inside it does not re-trigger cheatsheet
    const beforeCount = sent.length;
    press("/");
    const captureInput = doc.getElementById("portal-capture-input") as HTMLInputElement;
    expect(doc.activeElement).toBe(captureInput);
    captureInput.dispatchEvent(new win.KeyboardEvent("keydown", { key: "g", bubbles: true, cancelable: true }));
    expect(sent.length).toBe(beforeCount);
    captureInput.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(doc.activeElement).not.toBe(captureInput);
    dom.window.close();
  });

  it("toggles the shortcut help modal via '?' / '？' on both front and back and suppresses card keys while open", () => {
    const frontDom = renderTemplate("front", CHOICE_FIELDS, { autoFlip: false });
    const fWin = frontDom.window;
    const fDoc = fWin.document;
    fDoc.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "?", shiftKey: true, bubbles: true, cancelable: true }));
    const fModal = fDoc.getElementById("shortcut-help-modal");
    expect(fModal?.classList.contains("hidden")).toBe(false);
    expect(fModal?.textContent).toContain("把握度自评");

    // While help modal is open, 'z' must not mark confidence
    fDoc.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "z", bubbles: true, cancelable: true }));
    expect(fDoc.querySelector(".confidence-chip.is-active")).toBeNull();

    // Pressing '？' closes help modal
    fDoc.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "？", shiftKey: true, bubbles: true, cancelable: true }));
    expect(fModal?.classList.contains("hidden")).toBe(true);

    // Header '?' button also opens it, and Escape closes it
    fDoc.getElementById("shortcuts-trigger")?.click();
    expect(fModal?.classList.contains("hidden")).toBe(false);
    fDoc.dispatchEvent(new fWin.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(fModal?.classList.contains("hidden")).toBe(true);
    frontDom.window.close();

    const backSent: string[] = [];
    const backDom = renderTemplate("back", {
      ...CHOICE_FIELDS,
      extra: JSON.stringify({ topic_repo: "os" }),
    }, undefined, (win) => {
      Object.assign(win, { pycmd: (msg: string) => backSent.push(msg), __ankiPortalEnabled: true });
    });
    const bWin = backDom.window;
    const bDoc = bWin.document;
    backSent.length = 0; // ignore initial mount read_attempts request
    bDoc.dispatchEvent(new bWin.KeyboardEvent("keydown", { key: "?", shiftKey: true, bubbles: true, cancelable: true }));
    expect(bDoc.getElementById("shortcut-help-modal")?.classList.contains("hidden")).toBe(false);
    bDoc.dispatchEvent(new bWin.KeyboardEvent("keydown", { key: "g", bubbles: true, cancelable: true }));
    expect(backSent).toEqual([]);
    bDoc.dispatchEvent(new bWin.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(bDoc.getElementById("shortcut-help-modal")?.classList.contains("hidden")).toBe(true);
    backDom.window.close();
  });

  it("renders SuperMemo-style source backlink on both mobile (offline excerpt) and desktop (pycmd drawer + openers)", () => {
    const sourceExtra = JSON.stringify({
      topic_repo: "networks-notes/units/u01-physical-encoding",
      source: {
        label: "Ch2 2.6 基带编码 · 课件 p.9",
        file: "networks-notes/units/u01-physical-encoding/lecture.md",
        section: "基带编码",
        pdf: "Chapter2-Physical-Layer.pdf",
        page: 9,
        session: "agy:00000000-0000-0000-0000-000000000001#42",
        excerpt: "AMI 将比特 0 编为零电平，比特 1 交替编为 +1 与 -1。",
      },
    });

    // 1) Mobile / standalone / classmate desktop without portal addon: shows location + offline verbatim drawer, hides local-file buttons & portal
    const mobileDom = renderTemplate("back", {
      ...CHOICE_FIELDS,
      id: "SRC-MOB",
      extra: sourceExtra,
    }, undefined, (win) => {
      // Simulate another user's Anki Desktop: pycmd exists, but __ankiPortalEnabled is NOT set
      Object.assign(win, { pycmd: () => {} });
    });
    const mDoc = mobileDom.window.document;
    const mPanel = mDoc.getElementById("source-panel");
    expect(mPanel?.classList.contains("hidden")).toBe(false);
    expect(mPanel?.textContent).toContain("Ch2 2.6 基带编码 · 课件 p.9");
    expect(mDoc.getElementById("source-file-btn")).toBeNull();
    expect(mDoc.getElementById("source-pdf-btn")).toBeNull();
    expect(mDoc.getElementById("portal-panel")?.classList.contains("hidden")).toBe(true);
    const mReadBtn = mDoc.getElementById("source-read-btn");
    expect(mReadBtn?.textContent).toContain("展开原讲稿");
    mReadBtn?.click();
    expect(mDoc.getElementById("source-drawer")?.classList.contains("hidden")).toBe(false);
    expect(mDoc.getElementById("source-drawer-body")?.textContent).toContain("比特 0 编为零电平");
    mReadBtn?.click();
    expect(mDoc.getElementById("source-drawer")?.classList.contains("hidden")).toBe(true);
    mobileDom.window.close();

    // 2) Desktop Anki (with pycmd + lapses >= 2): sends read_source / open_source / open_pdf and renders callback
    const sent: string[] = [];
    const deskDom = renderTemplate("back", {
      ...CHOICE_FIELDS,
      id: "SRC-DESK",
      extra: sourceExtra,
    }, undefined, (win) => {
      Object.assign(win, {
        pycmd: (msg: string) => sent.push(msg),
        __ankiPortalEnabled: true,
        __ankiPortalState: { stability: 3, lapses: 2, reps: 5 },
      });
    });
    const dWin = deskDom.window as typeof deskDom.window & {
      __ankiPortalShowSource?: (payload: { text: string; origin: string }) => void;
    };
    const dDoc = dWin.document;
    expect(dDoc.getElementById("source-panel")?.classList.contains("is-lapsed")).toBe(true);
    expect(dDoc.getElementById("source-pdf-btn")?.textContent).toContain("跳课件 p.9");

    // Shortcuts: k (read_source), f (open_source), j (open_pdf)
    dDoc.dispatchEvent(new dWin.KeyboardEvent("keydown", { key: "k", bubbles: true, cancelable: true }));
    dDoc.dispatchEvent(new dWin.KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true }));
    dDoc.dispatchEvent(new dWin.KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
    expect(sent.some((m) => m.startsWith("dtp:read_source:"))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:open_source:"))).toBe(true);
    expect(sent.some((m) => m.startsWith("dtp:open_pdf:"))).toBe(true);

    // Desktop callback replaces drawer content with full lecture section
    dWin.__ankiPortalShowSource?.({
      text: "完整讲稿段落：AMI 消除直流分量。",
      origin: "来自本地讲稿 · lecture.md § 基带编码",
    });
    expect(dDoc.getElementById("source-drawer-origin")?.textContent).toContain("lecture.md § 基带编码");
    expect(dDoc.getElementById("source-drawer-body")?.textContent).toContain("完整讲稿段落");
    deskDom.window.close();
  });

  it("logs desktop fill attempts silently and appends mistake notes to card notes", () => {
    const fillFields: Partial<TemplateFieldValues> = {
      id: "F-ATT-1",
      type: "fill",
      question: "第 4 次 ACK 丢失后对方重传 {{c1::FIN}}",
      answer: "FIN",
      notes: "原解析",
    };

    // Front: user types wrong answer "报文"
    const front = renderTemplate("front", fillFields);
    const input = front.window.document.querySelector<HTMLInputElement>("input.fill-input");
    expect(input).not.toBeNull();
    if (input) {
      input.value = "报文";
      input.dispatchEvent(new front.window.Event("input", { bubbles: true }));
    }
    const saved: Array<[string, string]> = [];
    for (let i = 0; i < front.window.sessionStorage.length; i += 1) {
      const k = front.window.sessionStorage.key(i);
      if (k) {
        saved.push([k, front.window.sessionStorage.getItem(k) || ""]);
      }
    }
    front.window.close();

    // Mobile back (no __ankiPortalEnabled): zero portal messages, no note input
    const mobileSent: string[] = [];
    const mobileBack = renderTemplate("back", fillFields, undefined, (win) => {
      for (const [k, v] of saved) {
        win.sessionStorage.setItem(k, v);
      }
      Object.assign(win, { pycmd: (m: string) => mobileSent.push(m) });
    });
    expect(mobileSent).toEqual([]);
    expect(mobileBack.window.document.getElementById("portal-note-input")).toBeNull();
    mobileBack.window.close();

    // Desktop back (with __ankiPortalEnabled): emits dtp:log_attempt automatically & supports C -> append_note
    const desktopSent: string[] = [];
    const desktopBack = renderTemplate("back", fillFields, undefined, (win) => {
      for (const [k, v] of saved) {
        win.sessionStorage.setItem(k, v);
      }
      Object.assign(win, {
        pycmd: (m: string) => desktopSent.push(m),
        __ankiPortalEnabled: true,
        __ankiPortalState: { cardId: 101, noteId: 202, lapses: 1, reps: 3 },
      });
    });
    const dWin = desktopBack.window as typeof desktopBack.window & {
      __ankiPortalNoteAppended?: (payload: { notes?: string; appended?: string }) => void;
    };
    const dDoc = dWin.document;
    const attemptMsg = desktopSent.find((m) => m.startsWith("dtp:log_attempt:"));
    expect(attemptMsg).toBeDefined();
    const attemptPayload = JSON.parse((attemptMsg || "").slice("dtp:log_attempt:".length));
    expect(attemptPayload.code).toBe("F-ATT-1");
    expect(attemptPayload.outcome).toBe("wrong");
    expect(attemptPayload.items[0]).toEqual({ user: "报文", expected: "FIN", status: "wrong" });

    // Shortcut 'c' focuses mistake-note input; Enter sends dtp:append_note
    dDoc.dispatchEvent(new dWin.KeyboardEvent("keydown", { key: "c", bubbles: true, cancelable: true }));
    const noteInput = dDoc.getElementById("portal-note-input") as HTMLInputElement;
    expect(dDoc.activeElement).toBe(noteInput);
    noteInput.value = "把第 3 次挥手的 FIN 混成了普通报文";
    noteInput.dispatchEvent(new dWin.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    const noteMsg = desktopSent.find((m) => m.startsWith("dtp:append_note:"));
    expect(noteMsg).toBeDefined();
    const notePayload = JSON.parse((noteMsg || "").slice("dtp:append_note:".length));
    expect(notePayload.note_id).toBe(202);
    expect(notePayload.text).toBe("把第 3 次挥手的 FIN 混成了普通报文");

    // Callback refreshes notes-panel immediately
    dWin.__ankiPortalNoteAppended?.({
      notes: "原解析<br>[错因 12-23] 把第 3 次挥手的 FIN 混成了普通报文",
      appended: "[错因 12-23] 把第 3 次挥手的 FIN 混成了普通报文",
    });
    expect(dDoc.getElementById("notes-panel")?.textContent).toContain("[错因 12-23] 把第 3 次挥手的 FIN 混成了普通报文");
    desktopBack.window.close();
  });

  it("renders cross-platform 4-tier priority badges on front and back and omits when untagged", () => {
    const cases: Array<[string, string, string]> = [
      ["priority::p0_misconception", "is-p0", "P0 曾误·必盯"],
      ["priority::p1_exam_core", "is-p1", "P1 必考"],
      ["priority::p2_union", "is-p2", "P2 并集"],
      ["priority::p3_extension", "is-p3", "P3 拓展"],
    ];
    for (const [tag, cls, label] of cases) {
      for (const side of ["front", "back"] as const) {
        const dom = renderTemplate(side, { id: "PRIO-1", tags: `os ${tag}` });
        const badge = dom.window.document.getElementById("priority-badge");
        expect(badge).not.toBeNull();
        expect(badge?.classList.contains(cls)).toBe(true);
        expect(badge?.textContent).toBe(label);
        dom.window.close();
      }
    }

    const untagged = renderTemplate("front", { id: "PRIO-0", tags: "os" });
    expect(untagged.window.document.getElementById("priority-badge")).toBeNull();
    untagged.window.close();
  });

  it("supports QA desktop self-check logging and renders back-side attempt history strip", () => {
    const sent: string[] = [];
    const dom = renderTemplate(
      "back",
      { id: "QA-ATT-1", type: "qa", question: "switch() 漏切内核栈会怎样？", answer: "弹出旧进程现场" },
      undefined,
      (win) => {
        Object.assign(win, {
          pycmd: (m: string) => sent.push(m),
          __ankiPortalEnabled: true,
          __ankiPortalState: { cardId: 301, noteId: 401, lapses: 1, reps: 2 },
        });
      },
    );
    const dWin = dom.window as typeof dom.window & {
      __ankiPortalShowAttempts?: (payload: {
        attempts?: Array<{ ts?: string; outcome?: string; items?: Array<{ user?: string; status?: string }> }>;
      }) => void;
    };
    const dDoc = dWin.document;

    // On initial mount with no auto-logged fill/choice draft, requests read_attempts
    expect(sent.some((m) => m.startsWith("dtp:read_attempts:"))).toBe(true);

    // Clicking "卡壳/答偏" logs self-check attempt and disables both buttons
    const okBtn = dDoc.getElementById("portal-self-ok") as HTMLButtonElement | null;
    const missBtn = dDoc.getElementById("portal-self-miss") as HTMLButtonElement | null;
    expect(okBtn).not.toBeNull();
    expect(missBtn).not.toBeNull();
    missBtn?.click();
    expect(okBtn?.disabled).toBe(true);
    expect(missBtn?.disabled).toBe(true);
    const logMsg = sent.find((m) => m.startsWith("dtp:log_attempt:"));
    expect(logMsg).toBeDefined();
    const payload = JSON.parse((logMsg || "").slice("dtp:log_attempt:".length));
    expect(payload.kind).toBe("qa");
    expect(payload.outcome).toBe("wrong");

    // Host callback renders compact attempt chips cleanly
    dWin.__ankiPortalShowAttempts?.({
      attempts: [
        { ts: "2026-12-23T05:10:00Z", outcome: "wrong", items: [{ user: "自测卡壳/答偏", status: "wrong" }] },
        { ts: "2026-12-23T06:20:00Z", outcome: "correct", items: [{ user: "自测答对", status: "correct" }] },
      ],
    });
    const strip = dDoc.getElementById("portal-attempts");
    expect(strip?.classList.contains("hidden")).toBe(false);
    expect(strip?.querySelectorAll(".attempt-chip")).toHaveLength(2);
    expect(strip?.textContent).toContain("近期作答 (2)");
    dom.window.close();
  });

  it("supports structured multi-answer variants for QA and choice cards across front and back", () => {
    // 1. QA structured variant with its own distinct answer & notes
    const qaFields: Partial<TemplateFieldValues> = {
      id: "VAR-STRUCT-QA",
      type: "qa",
      question: "Base stem",
      answer: "Base answer",
      notes: "Base note",
      extra: JSON.stringify({
        variants: [
          {
            question: "Reverse stem: why must fault return I_curr?",
            answer: "Variant-specific answer: faulting instruction has not completed yet.",
            notes: "Variant-specific note",
          },
        ],
      }),
    };
    const qaFront = renderTemplate("front", qaFields, undefined, (win) => {
      win.Math.random = () => 0.9; // pick index 1
    });
    expect(qaFront.window.document.getElementById("prompt")?.textContent).toBe(
      "Reverse stem: why must fault return I_curr?",
    );
    expect(qaFront.window.document.getElementById("variant-badge")?.textContent).toBe("变体 2/2");
    const qaSaved: Array<[string, string]> = [];
    for (let i = 0; i < qaFront.window.sessionStorage.length; i += 1) {
      const k = qaFront.window.sessionStorage.key(i);
      if (k) {
        qaSaved.push([k, qaFront.window.sessionStorage.getItem(k) || ""]);
      }
    }
    qaFront.window.close();

    const qaBack = renderTemplate("back", qaFields, undefined, (win) => {
      for (const [k, v] of qaSaved) {
        win.sessionStorage.setItem(k, v);
      }
    });
    expect(qaBack.window.document.getElementById("back-interaction")?.textContent).toContain(
      "Variant-specific answer: faulting instruction has not completed yet.",
    );
    expect(qaBack.window.document.getElementById("back-interaction")?.textContent).not.toContain("Base answer");
    expect(qaBack.window.document.getElementById("notes-panel")?.textContent).toContain("Variant-specific note");
    expect(qaBack.window.document.getElementById("notes-panel")?.textContent).toContain("Base note");
    qaBack.window.close();

    // 2. Choice structured variant with its own distinct options & keyed answer
    const chFields: Partial<TemplateFieldValues> = {
      id: "VAR-STRUCT-CH",
      type: "choice",
      question: "Base choice question",
      options: "Base A||Base B",
      answer: "1",
      extra: JSON.stringify({
        variants: [
          {
            question: "Variant choice question",
            options: ["Alt Opt 1", "Alt Opt 2", "Alt Opt 3"],
            answer: "3",
          },
        ],
      }),
    };
    const chFront = renderTemplate("front", chFields, { autoFlip: false }, (win) => {
      win.Math.random = () => 0.9;
    });
    const opts = chFront.window.document.querySelectorAll<HTMLButtonElement>(".option-card");
    expect(opts).toHaveLength(3);
    expect(opts[2].textContent).toContain("Alt Opt 3");
    opts[2].click();
    const chSaved: Array<[string, string]> = [];
    for (let i = 0; i < chFront.window.sessionStorage.length; i += 1) {
      const k = chFront.window.sessionStorage.key(i);
      if (k) {
        chSaved.push([k, chFront.window.sessionStorage.getItem(k) || ""]);
      }
    }
    chFront.window.close();

    const chBack = renderTemplate("back", chFields, undefined, (win) => {
      for (const [k, v] of chSaved) {
        win.sessionStorage.setItem(k, v);
      }
    });
    expect(chBack.window.document.querySelectorAll(".result-card")).toHaveLength(3);
    expect(chBack.window.document.querySelector(".result-card.is-correct")?.textContent).toContain("Alt Opt 3");
    expect(chBack.window.document.getElementById("answer-summary")?.textContent).toContain("正确答案：C");
    chBack.window.close();
  });
});
