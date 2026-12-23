export interface TemplateFields {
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

export interface CardData {
  id: string;
  kind: "choice" | "qa" | "fill" | "occlusion" | "mindmap";
  question: string;
  options: string[];
  answers: string[];
  notes: string;
  extra: Record<string, unknown>;
  audio: string;
  occlusionImage: string;
  tags: string[];
  deck: string;
  label: string;
}

export interface Settings {
  showType: boolean;
  showDeck: boolean;
  showNotesFront: boolean;
  autoFlip: boolean;
  randomOptions: boolean;
  choiceStats: boolean;
  choiceDisplay: "immediate" | "delay" | "manual";
  choiceDelayMs: number;
  fillMode: "line" | "box" | "mask";
  occlusionOrder: "tb-lr" | "lr-tb";
  theme: "warm" | "mint" | "slate";
}

export interface ClozeToken {
  answer: string;
  hint: string;
}

export interface Mask {
  id?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  label?: string;
}

export interface MindmapNode {
  text?: string;
  children?: MindmapNode[];
}

export interface PortalCardState {
  stability?: number;
  lapses?: number;
  reps?: number;
  cardId?: number;
  noteId?: number;
}

export interface CardSourceBacklink {
  label: string;
  file: string;
  section: string;
  commit: string;
  pdf: string;
  page?: number;
  session: string;
  excerpt: string;
}

export interface CardVariantSpec {
  question: string;
  options?: string[];
  answers?: string[];
  notes?: string;
}

export interface CardUmbilical {
  topicRepo: string;
  commit: string;
  subskill: string;
  mnLink: string;
  role: "salience" | "pain_point" | "";
  variants: CardVariantSpec[];
  clozeMode: "all" | "random_one";
  disableScaffold: boolean;
  source: CardSourceBacklink | null;
}

export interface ResolvedQuestion {
  question: string;
  options: string[];
  answers: string[];
  notes: string;
  variantNotes: string;
  variantIndex: number;
  variantTotal: number;
}

export type ConfidenceLevel = "high" | "medium" | "low";

export interface CardPriorityBadge {
  tier: "p0" | "p1" | "p2" | "p3";
  label: string;
}

export interface AttemptHistoryEntry {
  ts?: string;
  outcome?: string;
  confidence?: string;
  items?: Array<{ user?: string; expected?: string; status?: string }>;
}

interface PortalWindow extends Window {
  pycmd?: (message: string) => void;
  __ankiPortalEnabled?: boolean;
  __ankiPortalState?: PortalCardState;
  __ankiPortalShowCheatsheet?: (text: string) => void;
  __ankiPortalShowSource?: (payload: string | { text?: string; origin?: string }) => void;
  __ankiPortalNoteAppended?: (payload: { notes?: string; appended?: string }) => void;
  __ankiPortalShowAttempts?: (payload: { attempts?: AttemptHistoryEntry[] }) => void;
  __ankiOpenTemplateKeydown?: (event: KeyboardEvent) => void;
}

export const ANKI_RESERVED_KEYS = new Set([
  "1", "2", "3", "4", "5", "6", "7",
  "a", "b", "d", "e", "i", "m", "o", "r", "s", "t", "u", "v", "y",
  " ", "enter", "return", "f5", "*", "=", "-", "!", "@",
]);

export const SHORTCUTS = {
  common: {
    help: "?",
  },
  front: {
    confidenceHigh: "z",
    confidenceMedium: "x",
    confidenceLow: "c",
    choiceReveal: "q",
    choiceOptions: ["f", "g", "h", "j", "k", "l"] as const,
    fillFocus: "f",
    fillSubmit: "q",
    fillClear: "w",
    maskNext: "n",
    maskToggle: "w",
    settings: ",",
  },
  back: {
    confidenceMiss: "x",
    sourceRead: "k",
    sourceOpenFile: "f",
    sourceOpenPdf: "j",
    portalCheatsheet: "g",
    portalTask: "p",
    portalUnderstand: "w",
    portalMn: "n",
    portalLeech: "l",
    portalNote: "c",
    portalCapture: "/",
  },
} as const;

export const DEFAULT_SETTINGS: Settings = {
  showType: true,
  showDeck: false,
  showNotesFront: false,
  autoFlip: true,
  randomOptions: false,
  choiceStats: true,
  choiceDisplay: "immediate",
  choiceDelayMs: 1500,
  fillMode: "line",
  occlusionOrder: "tb-lr",
  theme: "warm",
};

const SETTINGS_SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  settings: "AAS-SETTINGS",
  selectedPrefix: "AAS-SELECTED-",
  fillPrefix: "AAS-FILL-",
  occlusionPrefix: "AAS-OCCLUSION-",
  orderPrefix: "AAS-ORDER-",
  confidencePrefix: "AAS-CONFIDENCE-",
  variantPrefix: "AAS-VARIANT-",
};

const OPEN_BRACE = String.fromCharCode(123);
const CLOSE_BRACE = String.fromCharCode(125);
const CLOZE_START = `${OPEN_BRACE}${OPEN_BRACE}c`;
const CLOZE_END = `${CLOSE_BRACE}${CLOSE_BRACE}`;

export function trim(value: unknown): string {
  return String(value ?? "").replace(/^\s+|\s+$/g, "");
}

function getText(id: string): string {
  const element = document.getElementById(id);
  return element ? element.textContent || "" : "";
}

function cloneHtmlWithResolvedImages(element: HTMLElement): string {
  const clone = element.cloneNode(true) as HTMLElement;
  const originalImages = element.querySelectorAll<HTMLImageElement>("img[src]");
  const cloneImages = clone.querySelectorAll<HTMLImageElement>("img[src]");
  for (let index = 0; index < originalImages.length; index += 1) {
    const cloneImage = cloneImages[index];
    const originalImage = originalImages[index];
    if (!cloneImage || !originalImage) {
      continue;
    }
    const rawSrc = trim(originalImage.getAttribute("src") || "");
    cloneImage.setAttribute("src", rawSrc || originalImage.src || "");
  }
  return clone.innerHTML || "";
}

function getHtml(id: string): string {
  const element = document.getElementById(id);
  return element ? cloneHtmlWithResolvedImages(element as HTMLElement) : "";
}

export function readFields(): TemplateFields {
  return {
    id: trim(getText("raw-id")) || "0",
    type: trim(getText("raw-type")),
    question: getHtml("raw-question"),
    options: getHtml("raw-options"),
    answer: trim(getText("raw-answer")),
    notes: getHtml("raw-notes"),
    extra: trim(getText("raw-extra")),
    audio: trim(getHtml("raw-audio")),
    occlusionImage: getHtml("raw-occlusion-image"),
    tags: trim(getText("raw-tags")),
    deck: trim(getText("raw-deck")),
  };
}

export function parseJSON<T>(value: string, fallback: T): T {
  try {
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function loadSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    const parsed = parseJSON<Record<string, unknown>>(raw || "", {});
    const schemaVersion = typeof parsed.settingsVersion === "number" ? parsed.settingsVersion : 1;
    // Older template versions defaulted `showNotesFront` to true, spoiling answers on the front.
    const showNotesFront = schemaVersion >= SETTINGS_SCHEMA_VERSION && typeof parsed.showNotesFront === "boolean"
      ? parsed.showNotesFront
      : DEFAULT_SETTINGS.showNotesFront;
    return {
      showType: typeof parsed.showType === "boolean" ? parsed.showType : DEFAULT_SETTINGS.showType,
      showDeck: typeof parsed.showDeck === "boolean" ? parsed.showDeck : DEFAULT_SETTINGS.showDeck,
      showNotesFront,
      autoFlip: typeof parsed.autoFlip === "boolean" ? parsed.autoFlip : DEFAULT_SETTINGS.autoFlip,
      randomOptions: typeof parsed.randomOptions === "boolean" ? parsed.randomOptions : DEFAULT_SETTINGS.randomOptions,
      choiceStats: typeof parsed.choiceStats === "boolean" ? parsed.choiceStats : DEFAULT_SETTINGS.choiceStats,
      choiceDisplay: parsed.choiceDisplay === "delay" || parsed.choiceDisplay === "manual" || parsed.choiceDisplay === "immediate"
        ? parsed.choiceDisplay
        : DEFAULT_SETTINGS.choiceDisplay,
      choiceDelayMs: typeof parsed.choiceDelayMs === "number" && Number.isFinite(parsed.choiceDelayMs)
        ? Math.min(60000, Math.max(0, Math.round(parsed.choiceDelayMs)))
        : DEFAULT_SETTINGS.choiceDelayMs,
      fillMode: parsed.fillMode === "box" || parsed.fillMode === "mask" || parsed.fillMode === "line"
        ? parsed.fillMode
        : DEFAULT_SETTINGS.fillMode,
      occlusionOrder: parsed.occlusionOrder === "lr-tb" || parsed.occlusionOrder === "tb-lr"
        ? parsed.occlusionOrder
        : DEFAULT_SETTINGS.occlusionOrder,
      theme: parsed.theme === "mint" || parsed.theme === "slate" || parsed.theme === "warm"
        ? parsed.theme
        : DEFAULT_SETTINGS.theme,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.settings,
      JSON.stringify({ ...settings, settingsVersion: SETTINGS_SCHEMA_VERSION }),
    );
  } catch {
    // Ignore storage failures in restrictive environments.
  }
}

export function cardStateKey(card: Pick<CardData, "deck" | "id">): string {
  return `${encodeURIComponent(card.deck || "_")}::${encodeURIComponent(card.id)}`;
}

export function loadSessionState(prefix: string, stateKey: string, fallback: string): string {
  try {
    const value = window.sessionStorage.getItem(prefix + stateKey);
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function saveSessionState(prefix: string, stateKey: string, value: string): void {
  try {
    window.sessionStorage.setItem(prefix + stateKey, value);
  } catch {
    // Ignore storage failures in restrictive environments.
  }
}

export function clearSessionState(prefix: string, stateKey: string): void {
  try {
    window.sessionStorage.removeItem(prefix + stateKey);
  } catch {
    // Ignore storage failures in restrictive environments.
  }
}

export function clearReviewState(stateKey: string): void {
  clearSessionState(STORAGE_KEYS.selectedPrefix, stateKey);
  clearSessionState(STORAGE_KEYS.fillPrefix, stateKey);
  clearSessionState(STORAGE_KEYS.occlusionPrefix, stateKey);
  clearSessionState(STORAGE_KEYS.orderPrefix, stateKey);
  clearSessionState(STORAGE_KEYS.confidencePrefix, stateKey);
  clearSessionState(STORAGE_KEYS.variantPrefix, stateKey);
}

export function splitItems(value: string): string[] {
  const normalized = trim(value);
  if (!normalized) {
    return [];
  }
  if (normalized.indexOf("||") > -1) {
    return normalized.split("||").map((item) => trim(item)).filter(Boolean);
  }
  return normalized.split("\n").map((item) => trim(item)).filter(Boolean);
}

export function normalizeType(rawType: string, fields: TemplateFields, extra: Record<string, unknown>): CardData["kind"] {
  const value = trim(rawType).toLowerCase();
  if (value === "choice" || value === "single" || value === "multiple" || value === "选择题") {
    return "choice";
  }
  if (value === "fill" || value === "cloze" || value === "填空题") {
    return "fill";
  }
  if (value === "occlusion" || value === "mixed" || value === "挖空混合" || value === "图片遮挡") {
    return "occlusion";
  }
  if (value === "mindmap" || value === "思维导图") {
    return "mindmap";
  }
  if (trim(fields.options)) {
    return "choice";
  }
  if (fields.question.indexOf(CLOZE_START) > -1) {
    return "fill";
  }
  if (typeof extra.image === "string" && Array.isArray(extra.masks)) {
    return "occlusion";
  }
  if (Array.isArray(extra.mindmap)) {
    return "mindmap";
  }
  return "qa";
}

export function typeLabel(
  kind: CardData["kind"],
  answers: string[],
  extra?: Record<string, unknown>,
): string {
  if (kind === "choice") {
    return answers.length > 1 ? "多选题" : "单选题";
  }
  if (kind === "fill") {
    return "填空题";
  }
  if (kind === "occlusion") {
    return "图片遮挡";
  }
  if (kind === "mindmap") {
    return "思维导图";
  }
  if (extra?.role === "salience") {
    return "启明卡";
  }
  return "问答题";
}

export function normalizeCard(fields: TemplateFields): CardData {
  const extra = parseJSON<Record<string, unknown>>(fields.extra, {});
  const answers = splitItems(fields.answer);
  const kind = normalizeType(fields.type, fields, extra);
  return {
    id: fields.id,
    kind,
    question: fields.question,
    options: splitItems(fields.options),
    answers,
    notes: fields.notes,
    extra,
    audio: fields.audio,
    occlusionImage: fields.occlusionImage,
    tags: fields.tags ? fields.tags.split(" ").map((item) => trim(item)).filter(Boolean) : [],
    deck: fields.deck,
    label: typeLabel(kind, answers, extra),
  };
}

export function resolveCardPriority(
  card: Pick<CardData, "tags" | "extra">,
): CardPriorityBadge | null {
  const tags = card.tags.map((t) => t.toLowerCase());
  const rawExtra = typeof card.extra.priority === "string" ? trim(card.extra.priority).toLowerCase() : "";
  if (tags.includes("priority::p0_misconception") || rawExtra === "p0_misconception") {
    return { tier: "p0", label: "P0 曾误·必盯" };
  }
  if (tags.includes("priority::p1_exam_core") || rawExtra === "p1_exam_core") {
    return { tier: "p1", label: "P1 必考" };
  }
  if (tags.includes("priority::p2_union") || rawExtra === "p2_union") {
    return { tier: "p2", label: "P2 并集" };
  }
  if (tags.includes("priority::p3_extension") || rawExtra === "p3_extension") {
    return { tier: "p3", label: "P3 拓展" };
  }
  return null;
}

export function mountPriorityBadge(card: Pick<CardData, "tags" | "extra">): void {
  const existing = document.getElementById("priority-badge");
  const info = resolveCardPriority(card);
  if (!info) {
    if (existing) {
      existing.remove();
    }
    return;
  }
  let el = existing;
  if (!el) {
    el = document.createElement("span");
    el.id = "priority-badge";
    const anchor = document.getElementById("card-type") || document.getElementById("card-id");
    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertBefore(el, anchor.nextSibling);
    }
  }
  el.className = `priority-badge is-${info.tier}`;
  el.textContent = info.label;
}

export function extractUmbilical(extra: Record<string, unknown>): CardUmbilical {
  const rawRole = typeof extra.role === "string" ? trim(extra.role).toLowerCase() : "";
  const role: CardUmbilical["role"] = rawRole === "salience" || rawRole === "pain_point" ? rawRole : "";
  const variants: CardVariantSpec[] = [];
  if (Array.isArray(extra.variants)) {
    for (const item of extra.variants) {
      if (typeof item === "string") {
        const q = trim(item);
        if (q) {
          variants.push({ question: q });
        }
        continue;
      }
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        const q = typeof obj.question === "string" ? trim(obj.question) : "";
        if (!q) {
          continue;
        }
        const spec: CardVariantSpec = { question: q };
        if (typeof obj.answer === "string" && trim(obj.answer)) {
          spec.answers = splitItems(obj.answer);
        } else if (Array.isArray(obj.answer)) {
          const arr = obj.answer.map((v) => trim(v)).filter(Boolean);
          if (arr.length) {
            spec.answers = arr;
          }
        }
        if (typeof obj.options === "string" && trim(obj.options)) {
          spec.options = splitItems(obj.options);
        } else if (Array.isArray(obj.options)) {
          const arr = obj.options.map((v) => trim(v)).filter(Boolean);
          if (arr.length) {
            spec.options = arr;
          }
        }
        if (typeof obj.notes === "string" && trim(obj.notes)) {
          spec.notes = trim(obj.notes);
        }
        variants.push(spec);
      }
    }
  }
  const commit = typeof extra.commit === "string" ? trim(extra.commit) : "";
  let source: CardSourceBacklink | null = null;
  if (extra.source && typeof extra.source === "object" && !Array.isArray(extra.source)) {
    const rawSource = extra.source as Record<string, unknown>;
    const rawPage = typeof rawSource.page === "number"
      ? rawSource.page
      : typeof rawSource.page === "string" && /^\d+$/.test(trim(rawSource.page))
        ? Number.parseInt(trim(rawSource.page), 10)
        : Number.NaN;
    const candidate: CardSourceBacklink = {
      label: typeof rawSource.label === "string" ? trim(rawSource.label) : "",
      file: typeof rawSource.file === "string" ? trim(rawSource.file) : "",
      section: typeof rawSource.section === "string" ? trim(rawSource.section) : "",
      commit: typeof rawSource.commit === "string" ? trim(rawSource.commit) : commit,
      pdf: typeof rawSource.pdf === "string" ? trim(rawSource.pdf) : "",
      page: Number.isInteger(rawPage) && rawPage > 0 ? rawPage : undefined,
      session: typeof rawSource.session === "string" ? trim(rawSource.session) : "",
      excerpt: typeof rawSource.excerpt === "string" ? trim(rawSource.excerpt) : "",
    };
    if (
      candidate.label
      || candidate.file
      || candidate.section
      || candidate.pdf
      || candidate.session
      || candidate.excerpt
    ) {
      source = candidate;
    }
  }
  const rawClozeMode = typeof extra.cloze_mode === "string" ? trim(extra.cloze_mode).toLowerCase() : "";
  const clozeMode: CardUmbilical["clozeMode"] = rawClozeMode === "random_one" ? "random_one" : "all";
  return {
    topicRepo: typeof extra.topic_repo === "string" ? trim(extra.topic_repo) : "",
    commit,
    subskill: typeof extra.subskill === "string" ? trim(extra.subskill) : "",
    mnLink: typeof extra.mn_link === "string" ? trim(extra.mn_link) : "",
    role,
    variants,
    clozeMode,
    disableScaffold: extra.disable_scaffold === true,
    source,
  };
}

export function expandRandomOneCloze(question: string): string[] {
  const spans: Array<{ start: number; end: number; content: string; rawAnswer: string }> = [];
  let cursor = 0;
  while (cursor < question.length) {
    const start = question.indexOf(CLOZE_START, cursor);
    if (start === -1) {
      break;
    }
    const firstSep = question.indexOf("::", start);
    const end = question.indexOf(CLOZE_END, firstSep + 2);
    if (firstSep === -1 || end === -1) {
      break;
    }
    const content = question.substring(firstSep + 2, end);
    const sep = findClozeSeparator(content);
    const rawAnswer = (sep === -1 ? content : content.substring(0, sep)).replace(/\\::/g, "::");
    spans.push({ start, end: end + 2, content, rawAnswer });
    cursor = end + 2;
  }
  if (spans.length < 2) {
    return [question];
  }
  return spans.map((_, keepIndex) => {
    let out = "";
    let last = 0;
    spans.forEach((span, idx) => {
      out += question.substring(last, span.start);
      out += idx === keepIndex ? `${CLOZE_START}1::${span.content}${CLOZE_END}` : span.rawAnswer;
      last = span.end;
    });
    out += question.substring(last);
    return out;
  });
}

function mergeVariantNotes(baseNotes: string, variantNotes: string): string {
  const cleanVariant = trim(variantNotes);
  const cleanBase = trim(baseNotes);
  if (!cleanVariant) {
    return baseNotes;
  }
  if (!cleanBase) {
    return cleanVariant;
  }
  return `${cleanVariant}<br>${cleanBase}`;
}

export function resolveQuestionVariant(
  card: Pick<CardData, "kind" | "question" | "options" | "answers" | "notes" | "extra">,
  stateKey: string,
  mode: "front" | "back",
): ResolvedQuestion {
  const umbilical = extractUmbilical(card.extra);
  const baseEntry: Omit<ResolvedQuestion, "variantIndex" | "variantTotal"> = {
    question: card.question,
    options: card.options,
    answers: card.answers,
    notes: card.notes,
    variantNotes: "",
  };
  let pool: Array<Omit<ResolvedQuestion, "variantIndex" | "variantTotal">>;
  if (card.kind === "fill") {
    const validVariants = umbilical.variants.filter((item) => collectClozeTokens(item.question).length > 0);
    const stemEntries: Array<Omit<ResolvedQuestion, "variantIndex" | "variantTotal">> = [
      baseEntry,
      ...validVariants.map((item) => ({
        question: item.question,
        options: card.options,
        answers: item.answers && item.answers.length ? item.answers : card.answers,
        notes: mergeVariantNotes(card.notes, item.notes || ""),
        variantNotes: item.notes || "",
      })),
    ];
    if (umbilical.clozeMode === "random_one") {
      pool = [];
      stemEntries.forEach((entry) => {
        expandRandomOneCloze(entry.question).forEach((expanded) => {
          pool.push({ ...entry, question: expanded });
        });
      });
    } else {
      pool = stemEntries;
    }
  } else {
    pool = [
      baseEntry,
      ...umbilical.variants.map((item) => ({
        question: item.question,
        options: item.options && item.options.length ? item.options : card.options,
        answers: item.answers && item.answers.length ? item.answers : card.answers,
        notes: mergeVariantNotes(card.notes, item.notes || ""),
        variantNotes: item.notes || "",
      })),
    ];
  }
  if (pool.length <= 1) {
    return { ...baseEntry, variantIndex: 0, variantTotal: 1 };
  }
  const storedRaw = loadSessionState(STORAGE_KEYS.variantPrefix, stateKey, "");
  const storedIndex = storedRaw ? Number.parseInt(storedRaw, 10) : Number.NaN;
  if (Number.isInteger(storedIndex) && storedIndex >= 0 && storedIndex < pool.length) {
    return { ...pool[storedIndex], variantIndex: storedIndex, variantTotal: pool.length };
  }
  if (mode === "front") {
    const picked = Math.floor(Math.random() * pool.length);
    saveSessionState(STORAGE_KEYS.variantPrefix, stateKey, String(picked));
    return { ...pool[picked], variantIndex: picked, variantTotal: pool.length };
  }
  return { ...pool[0], variantIndex: 0, variantTotal: pool.length };
}

export function getPortalState(): PortalCardState | null {
  const portalWindow = window as PortalWindow;
  const raw = portalWindow.__ankiPortalState;
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const stability = typeof raw.stability === "number" && Number.isFinite(raw.stability) ? raw.stability : undefined;
  const lapses = typeof raw.lapses === "number" && Number.isFinite(raw.lapses) ? raw.lapses : undefined;
  const reps = typeof raw.reps === "number" && Number.isFinite(raw.reps) ? raw.reps : undefined;
  const cardId = typeof raw.cardId === "number" && Number.isFinite(raw.cardId) ? raw.cardId : undefined;
  const noteId = typeof raw.noteId === "number" && Number.isFinite(raw.noteId) ? raw.noteId : undefined;
  return { stability, lapses, reps, cardId, noteId };
}

export function hasDesktopPycmd(): boolean {
  const portalWindow = window as PortalWindow;
  return typeof portalWindow.pycmd === "function";
}

export function hasDesktopPortalAddon(): boolean {
  if (!hasDesktopPycmd()) {
    return false;
  }
  const portalWindow = window as PortalWindow;
  return Boolean(portalWindow.__ankiPortalEnabled);
}

export function isDesktopPortalAvailable(_umbilical: CardUmbilical): boolean {
  return hasDesktopPortalAddon();
}

export function sendPortalCommand(action: string, payload: Record<string, unknown>): boolean {
  const portalWindow = window as PortalWindow;
  if (typeof portalWindow.pycmd !== "function") {
    return false;
  }
  portalWindow.pycmd(`dtp:${action}:${JSON.stringify(payload)}`);
  return true;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element) {
    return false;
  }
  const tagName = element.tagName ? element.tagName.toLowerCase() : "";
  return tagName === "input" || tagName === "textarea" || tagName === "select" || Boolean(element.isContentEditable);
}

export function normalizeShortcutKey(event: KeyboardEvent): string {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) {
    return "";
  }
  if (event.key === "?" || event.key === "？") {
    return SHORTCUTS.common.help;
  }
  if (event.shiftKey) {
    return "";
  }
  if (event.key === "，") {
    return ",";
  }
  if (event.key === "、") {
    return "/";
  }
  return event.key.length === 1 ? event.key.toLowerCase() : event.key;
}

export function registerKeydownHandler(handler: (event: KeyboardEvent) => void): void {
  const portalWindow = window as PortalWindow;
  if (portalWindow.__ankiOpenTemplateKeydown) {
    document.removeEventListener("keydown", portalWindow.__ankiOpenTemplateKeydown);
  }
  portalWindow.__ankiOpenTemplateKeydown = handler;
  document.addEventListener("keydown", handler);
}

const SHORTCUT_HELP_MODAL_ID = "shortcut-help-modal";

interface ShortcutHelpRow {
  keys: string[];
  label: string;
}

function renderShortcutHelpSection(title: string, rows: ShortcutHelpRow[], active: boolean): string {
  const items = rows
    .map((row) => {
      const keysHtml = row.keys.map((key) => `<kbd class="inline-kbd">${escapeHtml(key)}</kbd>`).join('<span class="shortcut-sep">/</span>');
      return `<div class="shortcut-row"><span class="shortcut-keys">${keysHtml}</span><span class="shortcut-desc">${escapeHtml(row.label)}</span></div>`;
    })
    .join("");
  return `<section class="shortcut-group${active ? " is-current" : ""}"><div class="shortcut-group-title">${escapeHtml(title)}${active ? '<span class="shortcut-current-tag">当前</span>' : ""}</div><div class="shortcut-list">${items}</div></section>`;
}

export function isShortcutHelpOpen(): boolean {
  const modal = document.getElementById(SHORTCUT_HELP_MODAL_ID);
  return Boolean(modal && !modal.classList.contains("hidden"));
}

export function closeShortcutHelpModal(): void {
  const modal = document.getElementById(SHORTCUT_HELP_MODAL_ID);
  if (modal) {
    modal.className = "modal hidden";
    modal.setAttribute("aria-hidden", "true");
  }
  const trigger = document.getElementById("shortcuts-trigger");
  if (trigger) {
    trigger.setAttribute("aria-expanded", "false");
  }
}

export function toggleShortcutHelpModal(side: "front" | "back"): void {
  if (isShortcutHelpOpen()) {
    closeShortcutHelpModal();
    return;
  }
  let modal = document.getElementById(SHORTCUT_HELP_MODAL_ID);
  if (!modal) {
    modal = document.createElement("div");
    modal.id = SHORTCUT_HELP_MODAL_ID;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "shortcut-help-title");
    document.body.appendChild(modal);
  }

  const frontRows: ShortcutHelpRow[] = [
    { keys: [SHORTCUTS.front.confidenceHigh.toUpperCase(), SHORTCUTS.front.confidenceMedium.toUpperCase(), SHORTCUTS.front.confidenceLow.toUpperCase()], label: "把握度自评：稳 / 糊 / 蒙（再按取消）" },
    { keys: [SHORTCUTS.front.choiceReveal.toUpperCase()], label: "选择题手动模式下显示选项" },
    { keys: SHORTCUTS.front.choiceOptions.map((k) => k.toUpperCase()), label: "按屏幕顺序选第 1–6 个选项" },
    { keys: [SHORTCUTS.front.fillFocus.toUpperCase(), SHORTCUTS.front.fillSubmit.toUpperCase(), SHORTCUTS.front.fillClear.toUpperCase()], label: "填空题：聚焦输入框 / 检查填写 / 清空输入" },
    { keys: [SHORTCUTS.front.maskNext.toUpperCase(), SHORTCUTS.front.maskToggle.toUpperCase()], label: "图片遮挡：显示下一个 / 切换全部" },
    { keys: [SHORTCUTS.front.settings, "Esc"], label: "开关设置弹窗 / 退出输入框焦点" },
    { keys: ["Space"], label: "翻到背面（Anki 默认）" },
  ];
  const backRows: ShortcutHelpRow[] = [
    { keys: [SHORTCUTS.back.confidenceMiss.toUpperCase()], label: "高置信度打脸：记入盲区日志" },
    { keys: [SHORTCUTS.back.sourceRead.toUpperCase()], label: "展开 / 收起原讲稿溯源" },
    { keys: [SHORTCUTS.back.sourceOpenFile.toUpperCase()], label: "打开本地原讲稿文件" },
    { keys: [SHORTCUTS.back.sourceOpenPdf.toUpperCase()], label: "跳转课件 PDF 原页" },
    { keys: [SHORTCUTS.back.portalCheatsheet.toUpperCase()], label: "看20行骨架" },
    { keys: [SHORTCUTS.back.portalTask.toUpperCase()], label: "实操 / 深挖" },
    { keys: [SHORTCUTS.back.portalUnderstand.toUpperCase()], label: "无压重讲" },
    { keys: [SHORTCUTS.back.portalMn.toUpperCase()], label: "回 MarginNote 书页" },
    { keys: [SHORTCUTS.back.portalLeech.toUpperCase()], label: "水蛭急救" },
    { keys: [SHORTCUTS.back.portalNote.toUpperCase()], label: "聚焦补错因输入框（直写卡片 notes 并同步）" },
    { keys: [SHORTCUTS.back.portalCapture, "Esc"], label: "聚焦入池输入框 / 退出焦点" },
  ];

  modal.className = "modal";
  modal.setAttribute("aria-hidden", "false");
  modal.innerHTML = `
    <div class="modal-card shortcut-modal-card">
      <div class="modal-head">
        <div id="shortcut-help-title">键盘快捷键（桌面端）</div>
        <button id="shortcut-help-close" class="ghost-button" type="button" data-kbd="Esc">关闭</button>
      </div>
      <div class="shortcut-help-note">全部避开 Anki 内置热键（1–7、a/b/d/e/i/m/o/r/s/t/u/v/y）；在输入框打字或按 Cmd/Ctrl/Alt 时不触发。按 <kbd class="inline-kbd">?</kbd> 或 <kbd class="inline-kbd">Esc</kbd> 关闭。</div>
      <div class="shortcut-groups">
        ${renderShortcutHelpSection("正面", frontRows, side === "front")}
        ${renderShortcutHelpSection("背面（桌面扩展）", backRows, side === "back")}
      </div>
    </div>
  `;

  const trigger = document.getElementById("shortcuts-trigger");
  if (trigger) {
    trigger.setAttribute("aria-expanded", "true");
  }
  modal.onclick = (event) => {
    if (event.target === modal) {
      closeShortcutHelpModal();
    }
  };
  const closeBtn = document.getElementById("shortcut-help-close") as HTMLButtonElement | null;
  if (closeBtn) {
    closeBtn.onclick = closeShortcutHelpModal;
    closeBtn.focus();
  }
}

export function setTheme(theme: Settings["theme"]): void {
  document.documentElement.setAttribute("data-theme", theme);
}

export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing element: ${id}`);
  }
  return element as T;
}

export function listToFlagMap(items: string[]): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  items.forEach((item) => {
    if (item) {
      flags[item] = true;
    }
  });
  return flags;
}

export function flagMapToList(flags: Record<string, boolean>): string[] {
  return Object.keys(flags)
    .filter((key) => flags[key])
    .sort();
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .split("&").join("&amp;")
    .split("<").join("&lt;")
    .split(">").join("&gt;");
}

export function escapeAttribute(value: string): string {
  return escapeHtml(value).split('"').join("&quot;");
}

export function htmlToText(html: string): string {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = sanitizeRichHtml(html);
  return wrapper.textContent || "";
}

function sanitizeRichHtml(html: string): string {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = String(html || "");
  const allowedTags: Record<string, true> = {
    A: true,
    B: true,
    BLOCKQUOTE: true,
    BR: true,
    CODE: true,
    DIV: true,
    EM: true,
    HR: true,
    I: true,
    IMG: true,
    LI: true,
    OL: true,
    P: true,
    PRE: true,
    RP: true,
    RT: true,
    RUBY: true,
    SPAN: true,
    STRONG: true,
    SUB: true,
    SUP: true,
    TABLE: true,
    TBODY: true,
    TD: true,
    TFOOT: true,
    TH: true,
    THEAD: true,
    TR: true,
    UL: true,
  };
  const droppedTags: Record<string, true> = {
    BASE: true,
    BUTTON: true,
    EMBED: true,
    FORM: true,
    IFRAME: true,
    INPUT: true,
    LINK: true,
    MATH: true,
    META: true,
    OBJECT: true,
    OPTION: true,
    SCRIPT: true,
    SELECT: true,
    STYLE: true,
    SVG: true,
    TEXTAREA: true,
  };
  const commonAttributes: Record<string, true> = {
    "aria-hidden": true,
    "aria-label": true,
    class: true,
    role: true,
    title: true,
  };
  const attributesByTag: Record<string, Record<string, true>> = {
    A: { href: true, rel: true, target: true },
    IMG: { alt: true, height: true, loading: true, src: true, width: true },
    TD: { colspan: true, rowspan: true },
    TH: { colspan: true, rowspan: true, scope: true },
  };
  const getDocumentScheme = (): string => {
    const candidates = [
      typeof document !== "undefined" ? String(document.baseURI || "") : "",
      typeof window !== "undefined" && window.location ? String(window.location.protocol || "") : "",
    ];
    for (let index = 0; index < candidates.length; index += 1) {
      const match = candidates[index].toLowerCase().match(/^([a-z][a-z0-9+.-]*):/);
      if (match && match[1] && match[1] !== "javascript" && match[1] !== "vbscript" && match[1] !== "data") {
        return match[1];
      }
    }
    return "";
  };
  const documentScheme = getDocumentScheme();
  const hasSafeUrl = (value: string, image: boolean): boolean => {
    const normalized = value.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
    const scheme = normalized.match(/^([a-z][a-z0-9+.-]*):/);
    if (!scheme) {
      return true;
    }
    if (image && normalized.startsWith("data:image/")) {
      return /^data:image\/(?:gif|jpeg|png|webp);base64,/.test(normalized);
    }
    const allowedSchemes: Record<string, true> = image
      ? {
        anki: true,
        "anki-media": true,
        ankimobile: true,
        app: true,
        applewebdata: true,
        blob: true,
        capacitor: true,
        file: true,
        http: true,
        https: true,
        local: true,
      }
      : { http: true, https: true, mailto: true };
    if (image && documentScheme && scheme[1] === documentScheme) {
      return true;
    }
    return Boolean(allowedSchemes[scheme[1]]);
  };
  const sanitize = (element: Element): void => {
    Array.from(element.children).forEach((child) => {
      if (droppedTags[child.tagName]) {
        child.remove();
        return;
      }
      if (!allowedTags[child.tagName]) {
        sanitize(child);
        child.replaceWith(...Array.from(child.childNodes));
        return;
      }
      const tagAttributes = attributesByTag[child.tagName] || {};
      Array.from(child.attributes).forEach((attribute) => {
        const name = attribute.name.toLowerCase();
        if (!commonAttributes[name] && !tagAttributes[name]) {
          child.removeAttribute(attribute.name);
          return;
        }
        if ((name === "src" || name === "href") && !hasSafeUrl(attribute.value, child.tagName === "IMG")) {
          child.removeAttribute(attribute.name);
        }
      });
      if (child.tagName === "A" && child.getAttribute("target") === "_blank") {
        child.setAttribute("rel", "noopener noreferrer");
      }
      sanitize(child);
    });
  };
  sanitize(wrapper);
  return wrapper.innerHTML;
}

export function normalizeOcclusionImageHtml(html: string): string {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = sanitizeRichHtml(html);
  wrapper.querySelectorAll("img").forEach((image) => image.classList.add("occlusion-image"));
  return wrapper.innerHTML;
}

export function convertMathDelimiters(text: string): string {
  let result = "";
  let index = 0;
  let inInline = false;
  let inBlock = false;
  while (index < text.length) {
    const current = text.charAt(index);
    const next = text.charAt(index + 1);
    if (current === "\\") {
      if (next === "$") {
        result += "$";
        index += 2;
        continue;
      }
      result += current;
      index += 1;
      continue;
    }
    if (current === "$" && next === "$" && !inInline) {
      result += inBlock ? "\\]" : "\\[";
      inBlock = !inBlock;
      index += 2;
      continue;
    }
    if (current === "$" && !inBlock) {
      if (!inInline) {
        // Only open inline math if there is a matching unescaped closing `$` ahead
        let hasClosing = false;
        for (let look = index + 1; look < text.length; look += 1) {
          if (text.charAt(look) === "\\") {
            look += 1;
            continue;
          }
          if (text.charAt(look) === "$" && text.charAt(look + 1) !== "$") {
            hasClosing = true;
            break;
          }
        }
        if (!hasClosing) {
          result += current;
          index += 1;
          continue;
        }
      }
      result += inInline ? "\\)" : "\\(";
      inInline = !inInline;
      index += 1;
      continue;
    }
    result += current;
    index += 1;
  }
  return result;
}

function renderInlineMarkdownSegment(text: string): string {
  // Process code spans first so `$` and `*` inside backticks stay completely literal.
  const codePattern = /`([^`\n]+)`/g;
  let result = "";
  let lastIndex = 0;
  let match = codePattern.exec(text);
  while (match !== null) {
    result += renderInlineFormattingAndMath(text.slice(lastIndex, match.index));
    result += `<code class="inline-code">${escapeHtml(match[1])}</code>`;
    lastIndex = match.index + match[0].length;
    match = codePattern.exec(text);
  }
  result += renderInlineFormattingAndMath(text.slice(lastIndex));
  return result;
}

function renderInlineFormattingAndMath(text: string): string {
  const mathNormalized = convertMathDelimiters(text);
  let escaped = escapeHtml(mathNormalized);
  // Bold: **text** (non-greedy, single line)
  escaped = escaped.replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>");
  // Knowledge durability tier badges
  escaped = escaped
    .replace(/\[必然约束\]/g, '<span class="tier-badge tier-forced">必然约束</span>')
    .replace(/\[维度取舍(?:[：:][^\]\n]+)?\]/g, (full) => {
      const inner = full.slice(1, -1);
      return `<span class="tier-badge tier-tradeoff">${inner}</span>`;
    })
    .replace(/\[具体实现(?:\/特定语境)?\]/g, (full) => {
      const inner = full.slice(1, -1);
      return `<span class="tier-badge tier-impl">${inner}</span>`;
    });
  return escaped;
}

function normalizeMathInSafeHtml(html: string): string {
  if (!trim(html)) {
    return html;
  }
  const wrapper = document.createElement("div");
  wrapper.innerHTML = html;
  const skippedTags: Record<string, true> = { CODE: true, PRE: true, MATH: true };
  const walk = (node: Node): void => {
    let child = node.firstChild;
    while (child) {
      const next = child.nextSibling;
      if (child.nodeType === Node.TEXT_NODE) {
        const raw = child.nodeValue || "";
        const rendered = renderInlineMarkdownSegment(raw);
        if (rendered !== escapeHtml(raw)) {
          const span = document.createElement("span");
          span.innerHTML = rendered;
          const nodes = Array.from(span.childNodes);
          (child as ChildNode).replaceWith(...nodes);
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const element = child as Element;
        if (!skippedTags[element.tagName] && !element.classList.contains("MathJax") && !element.closest("mjx-container")) {
          walk(child);
        }
      }
      child = next;
    }
  };
  walk(wrapper);
  return wrapper.innerHTML;
}

export function normalizeMathHtml(html: string): string {
  return normalizeMathInSafeHtml(sanitizeRichHtml(html));
}

export function queueMathTypeset(ids: string[]): void {
  const globalMathJax = window as Window & {
    MathJax?: {
      startup?: { promise: Promise<unknown> };
      typesetClear?: () => void;
      typesetPromise?: (nodes: HTMLElement[]) => Promise<unknown>;
    };
  };
  try {
    const api = globalMathJax.MathJax;
    if (!api || !api.startup || !api.typesetPromise) {
      return;
    }
    const nodes = ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => Boolean(node));
    if (!nodes.length) {
      return;
    }
    api.startup.promise
      .then(() => {
        if (api.typesetClear) {
          api.typesetClear();
        }
        return api.typesetPromise ? api.typesetPromise(nodes) : Promise.resolve();
      })
      .catch(() => {
        // Ignore MathJax failures and leave raw text visible.
      });
  } catch {
    // Ignore MathJax failures and leave raw text visible.
  }
}

function findClozeSeparator(content: string): number {
  for (let index = 0; index < content.length - 1; index += 1) {
    if (content[index] !== ":" || content[index + 1] !== ":") {
      continue;
    }
    let precedingBackslashes = 0;
    for (let slash = index - 1; slash >= 0 && content[slash] === "\\"; slash -= 1) {
      precedingBackslashes += 1;
    }
    if (precedingBackslashes % 2 === 0) {
      return index;
    }
  }
  return -1;
}

function parseClozeContent(content: string): ClozeToken {
  const separator = findClozeSeparator(content);
  const decode = (value: string): string => htmlToText(value.replace(/\\::/g, "::"));
  return {
    answer: decode(separator === -1 ? content : content.substring(0, separator)),
    hint: decode(separator === -1 ? "" : content.substring(separator + 2)),
  };
}

export function collectClozeTokens(question: string): ClozeToken[] {
  const tokens: ClozeToken[] = [];
  let cursor = 0;
  while (cursor < question.length) {
    const start = question.indexOf(CLOZE_START, cursor);
    if (start === -1) {
      break;
    }
    const firstSep = question.indexOf("::", start);
    const end = question.indexOf(CLOZE_END, firstSep + 2);
    if (firstSep === -1 || end === -1) {
      break;
    }
    const content = question.substring(firstSep + 2, end);
    tokens.push(parseClozeContent(content));
    cursor = end + 2;
  }
  return tokens;
}

export function renderCloze(
  question: string,
  mode: "front" | "back",
  fillMode?: Settings["fillMode"],
  draft?: Record<string, string>,
  counter: { order: number } = { order: 0 },
): string {
  question = sanitizeRichHtml(question);
  let html = "";
  let cursor = 0;
  while (cursor < question.length) {
    const start = question.indexOf(CLOZE_START, cursor);
    if (start === -1) {
      html += question.substring(cursor);
      break;
    }
    const firstSep = question.indexOf("::", start);
    const end = question.indexOf(CLOZE_END, firstSep + 2);
    if (firstSep === -1 || end === -1) {
      html += question.substring(cursor);
      break;
    }
    html += question.substring(cursor, start);
    const content = question.substring(firstSep + 2, end);
    const { answer, hint } = parseClozeContent(content);
    counter.order += 1;
    const order = counter.order;
    if (mode === "back") {
      html += `<span class="inline-answer">${escapeHtml(answer)}</span>`;
    } else if (fillMode) {
      const value = draft?.[String(order)] || "";
      const placeholder = hint || "请输入";
      html += `<span class="fill-slot fill-slot-${fillMode}"><input class="fill-input" data-fill-index="${order}" value="${escapeAttribute(value)}" placeholder="${escapeAttribute(placeholder)}"></span>`;
    } else {
      html += `<span class="inline-blank">${escapeHtml(hint || "请作答")}</span>`;
    }
    cursor = end + 2;
  }
  return normalizeMathInSafeHtml(html);
}

export type FillMatchStatus = "correct" | "review" | "wrong";

function normalizeFormulaForCompare(raw: string): string {
  let text = trim(raw);
  text = text.replace(/\\\(|\\\)|\\\[|\\\]|\$\$/g, "").replace(/\$/g, "");
  text = text.replace(/\\(?:text|mathrm|operatorname|mathbf)\s*\{([^{}]*)\}/g, "$1");
  text = text.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "($1)/($2)");
  text = text.replace(/\\log_\{?2\}?/g, "log2").replace(/log_\{?2\}?/g, "log2");
  text = text.replace(/\\log_\{?10\}?/g, "log10").replace(/log_\{?10\}?/g, "log10");
  text = text.replace(/\\(?:le|leq)\b|≤/g, "<=").replace(/\\(?:ge|geq)\b|≥/g, ">=");
  text = text.replace(/\\approx\b|≈/g, "~");
  text = text.replace(/\\(?:cdot|times)\b|[×·*]/g, "");
  text = text.replace(/\\(?:dots|cdots|ldots)\b/g, "...");
  text = text.replace(/\\([a-zA-Z]+)/g, "$1");
  text = text.replace(/\\[ ,;]/g, "").replace(/\s+/g, "");
  text = text.replace(/[{}]/g, "");
  // Relax outer parentheses on exponent/log arguments and single-token numerator/denominator
  text = text.replace(/\^\(([^()]+)\)/g, "^$1");
  text = text.replace(/(log(?:2|10)?)\(([A-Za-z0-9_]+)\)/g, "$1$2");
  text = text.replace(/\(([A-Za-z0-9_]+)\)/g, "$1");
  return text;
}

function multisetDice(a: string, b: string): number {
  if (!a || !b) {
    return 0;
  }
  const counts = new Map<string, number>();
  for (const ch of a) {
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  let overlap = 0;
  for (const ch of b) {
    const left = counts.get(ch) || 0;
    if (left > 0) {
      overlap += 1;
      counts.set(ch, left - 1);
    }
  }
  return (2 * overlap) / (a.length + b.length);
}

export function compareFillAnswer(userRaw: string, expectedRaw: string): FillMatchStatus {
  const userTrim = trim(userRaw);
  const expectedTrim = trim(expectedRaw);
  if (!userTrim) {
    return "wrong";
  }
  if (userTrim === expectedTrim) {
    return "correct";
  }
  const normUser = normalizeFormulaForCompare(userTrim);
  const normExpected = normalizeFormulaForCompare(expectedTrim);
  if (normUser && normUser === normExpected) {
    return "correct";
  }
  // Strict red on pure numbers or tiny atomic symbols (e.g. 100 vs 1000, L/R vs d/v)
  if (/^[+-]?\d+(?:\.\d+)?$/.test(normExpected) || normExpected.length <= 3) {
    return "wrong";
  }
  // Soft amber only when substantial symbol/character overlap indicates alternate ordering or wording
  if (multisetDice(normUser, normExpected) >= 0.65) {
    return "review";
  }
  return "wrong";
}

export function renderInlineCloze(
  question: string,
  mode: "front" | "back",
  fillMode?: Settings["fillMode"],
  draft?: Record<string, string>,
  counter?: { order: number },
): string {
  return renderCloze(escapeHtml(question), mode, fillMode, draft, counter);
}

export function revealAnswer(): void {
  const globalWindow = window as Window & {
    pycmd?: (message: string) => void;
    study?: { drawAnswer: () => void };
    showAnswer?: () => void;
    anki?: unknown;
    sendMessage2?: (channel: string, message: string) => void;
  };
  if (typeof globalWindow.pycmd === "function") {
    globalWindow.pycmd("ans");
    return;
  }
  if (globalWindow.study && typeof globalWindow.study.drawAnswer === "function") {
    globalWindow.study.drawAnswer();
    return;
  }
  if (typeof globalWindow.showAnswer === "function") {
    globalWindow.showAnswer();
    return;
  }
  if (globalWindow.anki && typeof globalWindow.sendMessage2 === "function") {
    globalWindow.sendMessage2("ankitap", "midCenter");
  }
}

export function mountAudio(container: HTMLElement, audioField: string): void {
  if (!trim(audioField)) {
    container.innerHTML = "";
    return;
  }
  container.innerHTML = `<div class="audio-player audio-player-native"><div class="audio-native-label">音频</div><div class="audio-native-body">${audioField}</div></div>`;
}

export function renderTags(tags: string[]): string {
  const visible = tags.filter((tag) => tag !== "dual-track" && !tag.startsWith("topic::"));
  return visible.map((tag) => `<span class="tag-chip">${escapeHtml(tag)}</span>`).join("");
}

export function normalizeMasks(value: unknown): Mask[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seenIds = new Set<string>();
  const masks: Mask[] = [];
  value.forEach((candidate, index) => {
    if (!candidate || typeof candidate !== "object") {
      return;
    }
    const x = Number("x" in candidate ? candidate.x : Number.NaN);
    const y = Number("y" in candidate ? candidate.y : Number.NaN);
    const w = Number("w" in candidate ? candidate.w : Number.NaN);
    const h = Number("h" in candidate ? candidate.h : Number.NaN);
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
      return;
    }
    let id = trim("id" in candidate ? candidate.id : "") || String(index + 1);
    if (seenIds.has(id)) {
      id = `${id}-${index + 1}`;
    }
    seenIds.add(id);
    const left = Math.max(0, Math.min(100, x));
    const top = Math.max(0, Math.min(100, y));
    masks.push({
      id,
      x: left,
      y: top,
      w: Math.max(0.1, Math.min(100 - left, w)),
      h: Math.max(0.1, Math.min(100 - top, h)),
      label: "label" in candidate && typeof candidate.label === "string" ? candidate.label : "",
    });
  });
  return masks;
}

export function sortMasks(masks: Mask[], order: Settings["occlusionOrder"]): Mask[] {
  return [...masks].sort((left, right) => {
    if (order === "lr-tb") {
      return Number(left.x || 0) - Number(right.x || 0) || Number(left.y || 0) - Number(right.y || 0);
    }
    return Number(left.y || 0) - Number(right.y || 0) || Number(left.x || 0) - Number(right.x || 0);
  });
}
