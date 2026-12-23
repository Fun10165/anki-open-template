import {
  SHORTCUTS,
  STORAGE_KEYS,
  type AttemptHistoryEntry,
  type ConfidenceLevel,
  type Mask,
  type MindmapNode,
  byId,
  cardStateKey,
  clearReviewState,
  closeShortcutHelpModal,
  collectClozeTokens,
  compareFillAnswer,
  escapeHtml,
  extractUmbilical,
  getPortalState,
  hasDesktopPortalAddon,
  htmlToText,
  isDesktopPortalAvailable,
  isEditableTarget,
  isShortcutHelpOpen,
  listToFlagMap,
  loadSessionState,
  loadSettings,
  mountAudio,
  mountPriorityBadge,
  normalizeCard,
  normalizeMasks,
  normalizeMathHtml,
  normalizeOcclusionImageHtml,
  normalizeShortcutKey,
  queueMathTypeset,
  readFields,
  registerKeydownHandler,
  renderCloze,
  renderInlineCloze,
  renderTags,
  resolveQuestionVariant,
  sendPortalCommand,
  setTheme,
  sortMasks,
  splitItems,
  toggleShortcutHelpModal,
  trim,
  typeLabel,
} from "./shared";

interface ChoiceOption {
  key: string;
  label: string;
}

const card = normalizeCard(readFields());
const settings = loadSettings();
const stateKey = cardStateKey(card);
const umbilical = extractUmbilical(card.extra);
const portalState = getPortalState();
const resolvedQuestion = resolveQuestionVariant(card, stateKey, "back");
card.question = resolvedQuestion.question;
card.options = resolvedQuestion.options;
card.answers = resolvedQuestion.answers;
card.notes = resolvedQuestion.notes;
card.label = typeLabel(card.kind, card.answers, card.extra);
const selectedList = splitItems(loadSessionState(STORAGE_KEYS.selectedPrefix, stateKey, ""));
const fillDraft = parseDraft(loadSessionState(STORAGE_KEYS.fillPrefix, stateKey, "{}"));
const visibleMasks = listToFlagMap(splitItems(loadSessionState(STORAGE_KEYS.occlusionPrefix, stateKey, "")));
const optionOrder = splitItems(loadSessionState(STORAGE_KEYS.orderPrefix, stateKey, ""));
const savedConfidenceRaw = loadSessionState(STORAGE_KEYS.confidencePrefix, stateKey, "");
const savedConfidence: ConfidenceLevel | "" =
  savedConfidenceRaw === "high" || savedConfidenceRaw === "medium" || savedConfidenceRaw === "low"
    ? savedConfidenceRaw
    : "";
let reviewOutcome: "correct" | "wrong" | "self" = "self";
let desktopAttemptLoggedThisTurn = false;

function parseDraft(raw: string): Record<string, string> {
  try {
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function renderHeader(): void {
  byId("card-id").textContent = `#${card.id}`;
  byId("card-type").textContent = settings.showType ? card.label : "";
  mountPriorityBadge(card);
  const badge = document.getElementById("variant-badge");
  if (badge) {
    if (resolvedQuestion.variantTotal > 1) {
      badge.textContent = `变体 ${resolvedQuestion.variantIndex + 1}/${resolvedQuestion.variantTotal}`;
      badge.className = "variant-badge";
    } else {
      badge.textContent = "";
      badge.className = "variant-badge hidden";
    }
  }
  byId("deck-name").textContent = settings.showDeck ? card.deck : "";
  byId("tag-bar").innerHTML = renderTags(card.tags);
}

function renderPrompt(): void {
  byId("prompt").innerHTML = card.kind === "fill"
    ? renderCloze(resolvedQuestion.question, "back")
    : normalizeMathHtml(resolvedQuestion.question);
}

function letters(keys: string[]): string {
  return keys
    .map((key) => Number.parseInt(key, 10))
    .filter((value) => !Number.isNaN(value))
    .map((value) => String.fromCharCode(64 + value))
    .join(", ");
}

function getChoiceOrder(): ChoiceOption[] {
  const items = card.options.map((label, index) => ({ key: String(index + 1), label }));
  if (optionOrder.length !== items.length) {
    return items;
  }
  const arranged = optionOrder
    .map((key) => items.find((item) => item.key === key))
    .filter((item): item is ChoiceOption => Boolean(item));
  return arranged.length === items.length ? arranged : items;
}

function renderChoice(): void {
  const selected = listToFlagMap(selectedList);
  const answers = listToFlagMap(card.answers);
  let hits = 0;
  const html = getChoiceOrder()
    .map((option, index) => {
      let status = "未作答";
      let extraClass = "";
      const isSelected = Boolean(selected[option.key]);
      const isCorrect = Boolean(answers[option.key]);
      if (isCorrect && isSelected) {
        extraClass = " is-correct";
        status = "答对";
        hits += 1;
      } else if (isCorrect) {
        extraClass = " is-missed";
        status = "正确但未选";
      } else if (isSelected) {
        extraClass = " is-wrong";
        status = "误选";
      }
      return `<div class="option-card result-card${extraClass}"><span class="option-index">${String.fromCharCode(65 + index)}</span><span class="option-label">${normalizeMathHtml(option.label)}</span><span class="option-result">${status}</span></div>`;
    })
    .join("");
  byId("back-interaction").innerHTML = `<div class="option-list">${html}</div>`;
  const expectedCount = card.answers.length || 1;
  if (selectedList.length === 0) {
    reviewOutcome = "self";
  } else if (hits === expectedCount && selectedList.length === expectedCount) {
    reviewOutcome = "correct";
  } else {
    reviewOutcome = "wrong";
  }
  if (selectedList.length > 0) {
    logDesktopAttempt(reviewOutcome, [
      {
        user: letters(selectedList),
        expected: letters(card.answers),
        status: reviewOutcome,
      },
    ]);
  }
  byId("answer-summary").textContent = settings.choiceStats
    ? `正确答案：${letters(card.answers) || "未作答"} · 你的作答：${letters(selectedList) || "未作答"} · 命中：${hits}/${card.answers.length || 1}`
    : `正确答案：${letters(card.answers) || "未作答"}`;
}

interface AttemptRecordItem {
  user: string;
  expected: string;
  status: string;
}

function logDesktopAttempt(
  outcome: "self" | "correct" | "wrong",
  items: AttemptRecordItem[],
): void {
  if (!hasDesktopPortalAddon() || items.length === 0) {
    return;
  }
  desktopAttemptLoggedThisTurn = true;
  sendPortalCommand("log_attempt", {
    card_id: portalState?.cardId ?? 0,
    note_id: portalState?.noteId ?? 0,
    code: card.id,
    kind: card.kind,
    deck: card.deck,
    topic_repo: umbilical.topicRepo,
    variant_index: resolvedQuestion.variantIndex,
    variant_total: resolvedQuestion.variantTotal,
    confidence: savedConfidence || "",
    outcome,
    question: htmlToText(resolvedQuestion.question).slice(0, 140),
    items,
  });
}

function renderFillRows(tokens: { answer: string }[]): {
  rowsHtml: string;
  hasAnyDraft: boolean;
  outcome: "self" | "correct" | "wrong";
  items: AttemptRecordItem[];
} {
  let hasAnyDraft = false;
  let allCorrect = tokens.length > 0;
  let hasWrong = false;
  const items: AttemptRecordItem[] = [];
  const rows = tokens
    .map((token, index) => {
      const value = fillDraft[String(index + 1)] || "";
      if (trim(value)) {
        hasAnyDraft = true;
      }
      const status = compareFillAnswer(value, token.answer);
      items.push({ user: trim(value), expected: token.answer, status });
      if (status !== "correct") {
        allCorrect = false;
      }
      if (status === "wrong") {
        hasWrong = true;
      }
      const statusClass =
        status === "correct" ? "is-correct" : status === "review" ? "is-review" : "is-wrong";
      const suffix = status === "review" ? "（写法有别，请核对）" : "";
      const renderedAnswer = normalizeMathHtml(escapeHtml(token.answer));
      return `<div class="result-row"><span class="result-index">空${index + 1}</span><span class="result-user ${statusClass}">${escapeHtml(value || "未填写")}${suffix}</span><span class="result-answer">正确答案：${renderedAnswer}</span></div>`;
    })
    .join("");
  const outcome = !hasAnyDraft ? "self" : hasWrong ? "wrong" : allCorrect ? "correct" : "self";
  return { rowsHtml: rows, hasAnyDraft, outcome, items };
}

function renderFill(): void {
  const tokens = collectClozeTokens(resolvedQuestion.question);
  const { rowsHtml, hasAnyDraft, outcome, items } = renderFillRows(tokens);
  reviewOutcome = outcome;
  if (hasAnyDraft) {
    logDesktopAttempt(outcome, items);
  }
  byId("back-interaction").innerHTML = `<div class="result-list">${rowsHtml}</div>`;
  byId("answer-summary").textContent = "填空答案已回显";
}

function getOcclusionMasks(): Mask[] {
  return sortMasks(normalizeMasks(card.extra.masks), settings.occlusionOrder);
}

function renderOcclusion(): void {
  const masks = getOcclusionMasks();
  const occlusionImage = normalizeOcclusionImageHtml(card.occlusionImage);
  if (!trim(occlusionImage) || !masks.length) {
    byId("back-interaction").innerHTML = '<div class="info-card">图片遮挡数据无效，无法展示背面结果。</div>';
    byId("answer-summary").textContent = "遮挡数据无效";
    return;
  }
  const maskHtml = masks
    .map((mask, index) => {
      const id = String(mask.id || index + 1);
      const revealed = visibleMasks[id] ? " is-revealed" : "";
      return `<div class="occlusion-mask is-answer${revealed}" style="left:${mask.x}%;top:${mask.y}%;width:${mask.w}%;height:${mask.h}%;"><span>${escapeHtml(mask.label || "")}</span></div>`;
    })
    .join("");
  byId("back-interaction").innerHTML = `<div class="occlusion-shell"><div class="occlusion-canvas">${occlusionImage}${maskHtml}</div></div>`;
  byId("answer-summary").textContent = "已显示全部遮挡区域";
}

function renderMindmapNode(
  node: MindmapNode,
  depth: number,
  budget: { count: number },
  tokensOut: { answer: string }[],
): string {
  if (depth > 32 || budget.count >= 1000) {
    return "";
  }
  budget.count += 1;
  const text = String(node.text || "");
  collectClozeTokens(text).forEach((token) => tokensOut.push(token));
  const children = Array.isArray(node.children) ? node.children : [];
  const childHtml = children
    .map((child) => renderMindmapNode(child, depth + 1, budget, tokensOut))
    .filter(Boolean)
    .join("");
  const childrenMarkup = childHtml ? `<ul class="mindmap-children">${childHtml}</ul>` : "";
  return `<li class="mindmap-node"><span class="mindmap-toggle" aria-hidden="true">${childHtml ? "▾" : "•"}</span><div class="mindmap-label">${renderInlineCloze(text, "back")}</div>${childrenMarkup}</li>`;
}

function renderMindmap(): void {
  const tree = Array.isArray(card.extra.mindmap) ? (card.extra.mindmap as MindmapNode[]) : [];
  const budget = { count: 0 };
  const tokens: { answer: string }[] = [];
  const treeHtml = `<ul class="mindmap-root">${tree.map((node) => renderMindmapNode(node, 0, budget, tokens)).join("")}</ul>`;
  const { rowsHtml, hasAnyDraft, outcome, items } = renderFillRows(tokens);
  reviewOutcome = outcome;
  if (hasAnyDraft) {
    logDesktopAttempt(outcome, items);
  }
  const resultHtml = hasAnyDraft ? `<div class="result-list">${rowsHtml}</div>` : "";
  byId("back-interaction").innerHTML = `${treeHtml}${resultHtml}`;
  byId("answer-summary").textContent = hasAnyDraft ? "思维导图填写已核对" : "思维导图已展开";
}

function renderNotes(): void {
  const panel = byId("notes-panel");
  if (!trim(card.notes)) {
    panel.className = "notes-panel hidden";
    panel.innerHTML = "";
    return;
  }
  panel.className = "notes-panel";
  panel.innerHTML = `<div class="notes-title">解析 / 笔记</div><div class="notes-content">${normalizeMathHtml(card.notes)}</div>`;
}

function renderInteraction(): void {
  if (card.kind === "choice") {
    renderChoice();
    return;
  }
  if (card.kind === "fill") {
    renderFill();
    return;
  }
  if (card.kind === "occlusion") {
    renderOcclusion();
    return;
  }
  if (card.kind === "mindmap") {
    renderMindmap();
    return;
  }
  const answer = card.answers.join(" / ") || "请结合解析阅读";
  byId("back-interaction").innerHTML = `<div class="info-card qa-answer-card"><span class="qa-answer-label">参考结论</span><div class="qa-answer-body">${normalizeMathHtml(escapeHtml(answer))}</div></div>`;
  byId("answer-summary").textContent = card.answers.length ? "参考结论已显示" : "已翻到背面";
}

function renderConfidenceAlert(): void {
  const box = document.getElementById("confidence-alert");
  if (!box) {
    return;
  }
  if (savedConfidence !== "high") {
    box.className = "confidence-alert hidden";
    box.innerHTML = "";
    return;
  }
  const canLogMiss = hasDesktopPortalAddon();
  if (reviewOutcome === "wrong") {
    box.className = "confidence-alert is-miss";
    box.innerHTML = `<span class="confidence-alert-text">高置信度打脸：自评「稳」但答错了，这类错觉记忆最值得立刻修正。</span>${
      canLogMiss
        ? `<button id="confidence-log-miss" class="portal-btn portal-btn-danger" type="button" data-kbd="${SHORTCUTS.back.confidenceMiss.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.confidenceMiss}">记入盲区日志</button>`
        : ""
    }`;
  } else if (reviewOutcome === "self") {
    box.className = "confidence-alert is-remind";
    box.innerHTML = `<span class="confidence-alert-text">自评「稳」· 若刚才其实没想对，按 Again 并记录盲区。</span>${
      canLogMiss
        ? `<button id="confidence-log-miss" class="portal-btn" type="button" data-kbd="${SHORTCUTS.back.confidenceMiss.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.confidenceMiss}">其实想错了</button>`
        : ""
    }`;
  } else {
    box.className = "confidence-alert hidden";
    box.innerHTML = "";
    return;
  }
  const logBtn = document.getElementById("confidence-log-miss") as HTMLButtonElement | null;
  if (logBtn) {
    logBtn.onclick = () => {
      sendPortalCommand("confidence_miss", {
        card_id: card.id,
        topic_repo: umbilical.topicRepo,
        deck: card.deck,
        question: htmlToText(resolvedQuestion.question).slice(0, 140),
      });
      logBtn.textContent = "已记盲区";
      logBtn.disabled = true;
    };
  }
}

function formatSourceLocation(source: NonNullable<typeof umbilical.source>): string {
  if (source.label) {
    return source.label;
  }
  const parts: string[] = [];
  if (source.file) {
    const fileLabel = source.section ? `${source.file} § ${source.section}` : source.file;
    parts.push(fileLabel);
  }
  if (source.pdf) {
    parts.push(source.page ? `${source.pdf} p.${source.page}` : source.pdf);
  }
  if (source.session) {
    parts.push(source.session);
  }
  return parts.join(" · ") || "已关联原讲稿";
}

function renderSourceDrawerBody(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = trim(raw);
    if (!trimmed) {
      blocks.push('<div class="source-gap"></div>');
      continue;
    }
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push('<hr class="source-hr">');
      continue;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push(`<div class="source-h">${escapeHtml(heading[2])}</div>`);
      continue;
    }
    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      blocks.push(`<blockquote class="source-quote">${escapeHtml(quote[1])}</blockquote>`);
      continue;
    }
    const bullet = raw.match(/^(\s*)[-*]\s+(.+)$/);
    if (bullet) {
      const indent = bullet[1].length >= 2 ? " is-nested" : "";
      blocks.push(`<div class="source-li${indent}">• ${escapeHtml(bullet[2])}</div>`);
      continue;
    }
    blocks.push(`<div class="source-p">${escapeHtml(raw)}</div>`);
  }
  return normalizeMathHtml(blocks.join(""));
}

function renderSourcePanel(): void {
  const panel = document.getElementById("source-panel");
  if (!panel) {
    return;
  }
  const source = umbilical.source;
  if (!source) {
    panel.className = "source-panel hidden";
    panel.innerHTML = "";
    return;
  }

  const desktop = hasDesktopPortalAddon();
  const canReadDesktop = desktop && Boolean(source.file || source.session);
  const canToggleDrawer = canReadDesktop || Boolean(source.excerpt);
  const lapses = portalState?.lapses ?? 0;
  const lapsedRemind = lapses >= 2;
  const locationText = formatSourceLocation(source);

  const actions: string[] = [];
  if (canToggleDrawer) {
    actions.push(
      `<button class="portal-btn${lapsedRemind ? " portal-btn-highlight" : ""}" id="source-read-btn" type="button" data-kbd="${SHORTCUTS.back.sourceRead.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.sourceRead}" aria-expanded="false">展开原讲稿</button>`,
    );
  }
  if (desktop && source.file) {
    actions.push(
      `<button class="portal-btn" id="source-file-btn" type="button" data-kbd="${SHORTCUTS.back.sourceOpenFile.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.sourceOpenFile}">打开讲稿文件</button>`,
    );
  }
  if (desktop && source.pdf) {
    const pdfLabel = source.page ? `跳课件 p.${source.page}` : "打开课件 PDF";
    actions.push(
      `<button class="portal-btn" id="source-pdf-btn" type="button" data-kbd="${SHORTCUTS.back.sourceOpenPdf.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.sourceOpenPdf}">${pdfLabel}</button>`,
    );
  }

  const metaItems: string[] = [];
  if (source.section) {
    metaItems.push(`小节：${source.section}`);
  }
  if (source.pdf && source.page) {
    metaItems.push(`课件 p.${source.page}`);
  } else if (source.pdf) {
    metaItems.push(source.pdf);
  }
  if (desktop && source.session) {
    metaItems.push(`会话 ${source.session}`);
  }
  const badgeHtml = lapsedRemind
    ? '<span class="portal-badge portal-badge-danger">遗忘建议回看</span>'
    : "";

  panel.className = `source-panel${lapsedRemind ? " is-lapsed" : ""}`;
  panel.innerHTML = `
    <div class="source-head">
      <div class="source-title-row">
        <span class="source-title">原讲稿溯源</span>
        ${badgeHtml}
      </div>
      <div class="source-location">${escapeHtml(locationText)}</div>
      ${metaItems.length ? `<div class="source-meta">${escapeHtml(metaItems.join(" · "))}</div>` : ""}
    </div>
    ${actions.length ? `<div class="portal-actions source-actions">${actions.join("")}</div>` : ""}
    <div id="source-drawer" class="source-drawer hidden">
      <div id="source-drawer-origin" class="source-drawer-origin hidden"></div>
      <div id="source-drawer-body" class="source-drawer-body"></div>
    </div>
  `;

  const drawerEl = document.getElementById("source-drawer");
  const drawerOriginEl = document.getElementById("source-drawer-origin");
  const drawerBodyEl = document.getElementById("source-drawer-body");
  const readBtn = document.getElementById("source-read-btn");
  let loadedFromDesktop = false;

  const showDrawerText = (text: string, origin?: string): void => {
    if (!drawerEl || !drawerBodyEl) {
      return;
    }
    if (drawerOriginEl) {
      if (origin) {
        drawerOriginEl.textContent = origin;
        drawerOriginEl.classList.remove("hidden");
      } else {
        drawerOriginEl.textContent = "";
        drawerOriginEl.classList.add("hidden");
      }
    }
    drawerBodyEl.innerHTML = renderSourceDrawerBody(text);
    drawerEl.classList.remove("hidden");
    readBtn?.setAttribute("aria-expanded", "true");
    queueMathTypeset(["source-drawer-body"]);
  };

  const portalWindow = window as Window & {
    __ankiPortalShowSource?: (payload: string | { text?: string; origin?: string }) => void;
  };
  portalWindow.__ankiPortalShowSource = (payload) => {
    loadedFromDesktop = true;
    if (typeof payload === "string") {
      showDrawerText(payload);
      return;
    }
    const text = trim(payload?.text || "") || source.excerpt || "（未读取到原讲稿内容）";
    const origin = trim(payload?.origin || "");
    showDrawerText(text, origin);
  };

  if (readBtn) {
    readBtn.onclick = () => {
      if (!drawerEl) {
        return;
      }
      const isOpen = !drawerEl.classList.contains("hidden");
      if (isOpen) {
        drawerEl.classList.add("hidden");
        readBtn.setAttribute("aria-expanded", "false");
        return;
      }
      if (canReadDesktop) {
        if (loadedFromDesktop && drawerBodyEl?.innerHTML) {
          drawerEl.classList.remove("hidden");
          readBtn.setAttribute("aria-expanded", "true");
          return;
        }
        if (source.excerpt) {
          showDrawerText(source.excerpt, "原讲稿正文 · 正在核对本地讲稿文件…");
        } else {
          showDrawerText("正在读取本地原讲稿…");
        }
        sendPortalCommand("read_source", {
          file: source.file,
          section: source.section,
          commit: source.commit,
          session: source.session,
          topic_repo: umbilical.topicRepo,
          excerpt: source.excerpt,
          card_id: card.id,
        });
        window.setTimeout(() => {
          if (!loadedFromDesktop && drawerOriginEl && source.excerpt) {
            drawerOriginEl.textContent = "原讲稿正文（重启 Anki 桌面端后将自动联动本地讲稿与课件跳转）";
          }
        }, 500);
        return;
      }
      if (source.excerpt) {
        showDrawerText(source.excerpt, "原讲稿正文（离线可用）");
      }
    };
  }

  const fileBtn = document.getElementById("source-file-btn");
  if (fileBtn) {
    fileBtn.onclick = () => {
      sendPortalCommand("open_source", {
        file: source.file,
        section: source.section,
        topic_repo: umbilical.topicRepo,
      });
    };
  }

  const pdfBtn = document.getElementById("source-pdf-btn");
  if (pdfBtn) {
    pdfBtn.onclick = () => {
      sendPortalCommand("open_pdf", {
        pdf: source.pdf,
        page: source.page,
        topic_repo: umbilical.topicRepo,
      });
    };
  }
}

function renderPortalPanel(): void {
  const panel = document.getElementById("portal-panel");
  if (!panel) {
    return;
  }
  if (!isDesktopPortalAvailable(umbilical)) {
    panel.className = "portal-panel hidden";
    panel.innerHTML = "";
    return;
  }

  const stability = portalState?.stability;
  const lapses = portalState?.lapses ?? 0;
  const isLeech = lapses >= 3;
  const isReadyToTransfer = typeof stability === "number" && stability >= 21;
  const questionPreview = htmlToText(resolvedQuestion.question).slice(0, 140);

  const metaParts: string[] = [];
  if (umbilical.topicRepo) {
    metaParts.push(`主题：${umbilical.topicRepo}`);
  }
  if (typeof stability === "number") {
    metaParts.push(`稳定度 ${Math.round(stability)}d`);
  }
  if (typeof portalState?.lapses === "number") {
    metaParts.push(`遗忘 ${portalState.lapses} 次`);
  }
  const statusChip = isLeech
    ? '<span class="portal-badge portal-badge-danger">水蛭警戒</span>'
    : isReadyToTransfer
      ? '<span class="portal-badge portal-badge-good">已达迁移门槛</span>'
      : "";

  const buttons: string[] = [];
  if (umbilical.topicRepo) {
    buttons.push(`<button class="portal-btn" id="portal-cheatsheet-btn" type="button" data-kbd="${SHORTCUTS.back.portalCheatsheet.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.portalCheatsheet}">看20行骨架</button>`);
    buttons.push(
      `<button class="portal-btn${isReadyToTransfer ? " portal-btn-highlight" : ""}" id="portal-task-btn" type="button" data-kbd="${SHORTCUTS.back.portalTask.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.portalTask}">实操 / 深挖</button>`,
    );
    buttons.push(`<button class="portal-btn" id="portal-understand-btn" type="button" data-kbd="${SHORTCUTS.back.portalUnderstand.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.portalUnderstand}">无压重讲</button>`);
  }
  if (umbilical.mnLink) {
    buttons.push(`<button class="portal-btn" id="portal-mn-btn" type="button" data-kbd="${SHORTCUTS.back.portalMn.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.portalMn}">回 MarginNote 书页</button>`);
  }
  if (umbilical.topicRepo || isLeech) {
    buttons.push(
      `<button class="portal-btn${isLeech ? " portal-btn-danger" : ""}" id="portal-leech-btn" type="button" data-kbd="${SHORTCUTS.back.portalLeech.toUpperCase()}" aria-keyshortcuts="${SHORTCUTS.back.portalLeech}">水蛭急救</button>`,
    );
  }

  const selfLogHtml =
    card.kind === "qa" || card.kind === "occlusion"
      ? `<div class="portal-self-log"><span>记录本次自测：</span><button id="portal-self-ok" class="portal-btn" type="button">答对</button><button id="portal-self-miss" class="portal-btn portal-btn-danger" type="button">卡壳/答偏</button></div>`
      : "";

  panel.className = "portal-panel";
  panel.innerHTML = `
    <div class="portal-head">
      <div class="portal-title">双线学习传送门</div>
      <div class="portal-meta">${escapeHtml(metaParts.join(" · "))}${statusChip}</div>
    </div>
    ${buttons.length ? `<div class="portal-actions">${buttons.join("")}</div>` : ""}
    ${selfLogHtml}
    <div id="portal-attempts" class="portal-attempts hidden"></div>
    <pre id="portal-cheatsheet" class="portal-cheatsheet hidden"></pre>
    <div class="portal-capture portal-note-row">
      <input id="portal-note-input" class="portal-capture-input" type="text" placeholder="补一句错因？按 C 聚焦，回车直写卡片 notes（随 AnkiWeb 同步到手机）…" aria-keyshortcuts="${SHORTCUTS.back.portalNote}">
      <button id="portal-note-btn" class="portal-btn" type="button">补错因</button>
    </div>
    <div id="portal-note-status" class="portal-capture-status hidden" role="status" aria-live="polite"></div>
    <div class="portal-capture">
      <input id="portal-capture-input" class="portal-capture-input" type="text" placeholder="复习冒出新概念？按 / 聚焦，回车静默入重线池…" aria-keyshortcuts="${SHORTCUTS.back.portalCapture}">
      <button id="portal-capture-btn" class="portal-btn" type="button">入池</button>
    </div>
    <div id="portal-capture-status" class="portal-capture-status hidden" role="status" aria-live="polite"></div>
  `;

  const cheatsheetEl = document.getElementById("portal-cheatsheet");
  const attemptsEl = document.getElementById("portal-attempts");
  const portalWindow = window as Window & {
    __ankiPortalShowCheatsheet?: (text: string) => void;
    __ankiPortalNoteAppended?: (payload: { notes?: string; appended?: string }) => void;
    __ankiPortalShowAttempts?: (payload: { attempts?: AttemptHistoryEntry[] }) => void;
  };
  portalWindow.__ankiPortalShowCheatsheet = (text: string) => {
    if (!cheatsheetEl) {
      return;
    }
    cheatsheetEl.textContent = text;
    cheatsheetEl.classList.remove("hidden");
  };
  portalWindow.__ankiPortalShowAttempts = (payload) => {
    if (!attemptsEl) {
      return;
    }
    const list = Array.isArray(payload?.attempts) ? payload.attempts : [];
    if (list.length === 0) {
      attemptsEl.className = "portal-attempts hidden";
      attemptsEl.innerHTML = "";
      return;
    }
    const rows = list
      .slice(-4)
      .reverse()
      .map((entry) => {
        const ts = escapeHtml(String(entry.ts || "").slice(5, 16).replace("T", " "));
        const items = Array.isArray(entry.items) ? entry.items : [];
        const detail = items.length
          ? items
            .map((it) => {
              const u = trim(String(it.user || ""));
              const st = String(it.status || "");
              const badgeText = st === "correct" ? "对" : st === "review" ? "核" : "错";
              return u ? `「${escapeHtml(u.slice(0, 24))}」(${badgeText})` : `(${badgeText})`;
            })
            .join(" / ")
          : escapeHtml(String(entry.outcome || "self"));
        const cls = entry.outcome === "wrong" ? "is-wrong" : entry.outcome === "correct" ? "is-correct" : "is-review";
        return `<span class="attempt-chip ${cls}">${ts} ${detail}</span>`;
      })
      .join("");
    attemptsEl.className = "portal-attempts";
    attemptsEl.innerHTML = `<span class="attempts-label">近期作答 (${list.length})：</span>${rows}`;
  };

  const selfOkBtn = document.getElementById("portal-self-ok") as HTMLButtonElement | null;
  const selfMissBtn = document.getElementById("portal-self-miss") as HTMLButtonElement | null;
  const recordSelfAttempt = (ok: boolean): void => {
    logDesktopAttempt(ok ? "correct" : "wrong", [
      {
        user: ok ? "自测答对" : "自测卡壳/答偏",
        expected: (card.answers.join(" / ") || card.kind).slice(0, 80),
        status: ok ? "correct" : "wrong",
      },
    ]);
    if (selfOkBtn) {
      selfOkBtn.disabled = true;
    }
    if (selfMissBtn) {
      selfMissBtn.disabled = true;
    }
  };
  if (selfOkBtn) {
    selfOkBtn.onclick = () => recordSelfAttempt(true);
  }
  if (selfMissBtn) {
    selfMissBtn.onclick = () => recordSelfAttempt(false);
  }
  if (!desktopAttemptLoggedThisTurn) {
    sendPortalCommand("read_attempts", {
      code: card.id,
      card_id: portalState?.cardId ?? 0,
      limit: 5,
    });
  }

  const noteInput = document.getElementById("portal-note-input") as HTMLInputElement | null;
  const noteBtn = document.getElementById("portal-note-btn");
  const noteStatus = document.getElementById("portal-note-status");
  portalWindow.__ankiPortalNoteAppended = (payload) => {
    if (payload && typeof payload.notes === "string") {
      card.notes = resolvedQuestion.variantNotes
        ? `${resolvedQuestion.variantNotes}<br>${payload.notes}`
        : payload.notes;
      renderNotes();
      queueMathTypeset(["notes-panel"]);
    }
    if (noteStatus) {
      noteStatus.textContent = payload?.appended
        ? `已写入卡片 notes（同步后手机可见）：${payload.appended}`
        : "已写入卡片 notes（同步后手机可见）";
      noteStatus.classList.remove("hidden");
    }
  };
  const submitMistakeNote = (): void => {
    if (!noteInput) {
      return;
    }
    const text = trim(noteInput.value);
    if (!text) {
      return;
    }
    sendPortalCommand("append_note", {
      note_id: portalState?.noteId ?? 0,
      card_id: portalState?.cardId ?? 0,
      code: card.id,
      deck: card.deck,
      text,
    });
    noteInput.value = "";
    if (noteStatus) {
      noteStatus.textContent = `正在写入卡片 notes：${text}`;
      noteStatus.classList.remove("hidden");
    }
  };
  if (noteBtn) {
    noteBtn.onclick = submitMistakeNote;
  }
  if (noteInput) {
    noteInput.onkeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submitMistakeNote();
      }
    };
  }

  const cheatsheetBtn = document.getElementById("portal-cheatsheet-btn");
  if (cheatsheetBtn) {
    cheatsheetBtn.onclick = () => {
      if (cheatsheetEl && !cheatsheetEl.classList.contains("hidden") && cheatsheetEl.textContent) {
        cheatsheetEl.classList.add("hidden");
        return;
      }
      sendPortalCommand("cheatsheet", {
        topic_repo: umbilical.topicRepo,
        card_id: card.id,
      });
    };
  }

  const launch = (mode: "task" | "understand" | "leech"): void => {
    sendPortalCommand("launch", {
      mode,
      topic_repo: umbilical.topicRepo,
      card_id: card.id,
      deck: card.deck,
      lapses,
      question: questionPreview,
    });
  };

  const taskBtn = document.getElementById("portal-task-btn");
  if (taskBtn) {
    taskBtn.onclick = () => launch("task");
  }
  const understandBtn = document.getElementById("portal-understand-btn");
  if (understandBtn) {
    understandBtn.onclick = () => launch("understand");
  }
  const leechBtn = document.getElementById("portal-leech-btn");
  if (leechBtn) {
    leechBtn.onclick = () => launch("leech");
  }
  const mnBtn = document.getElementById("portal-mn-btn");
  if (mnBtn) {
    mnBtn.onclick = () => {
      sendPortalCommand("open_mn", { url: umbilical.mnLink });
    };
  }

  const captureInput = document.getElementById("portal-capture-input") as HTMLInputElement | null;
  const captureBtn = document.getElementById("portal-capture-btn");
  const captureStatus = document.getElementById("portal-capture-status");
  const submitCapture = (): void => {
    if (!captureInput) {
      return;
    }
    const term = trim(captureInput.value);
    if (!term) {
      return;
    }
    sendPortalCommand("capture", {
      term,
      source_card: card.id,
      topic_repo: umbilical.topicRepo,
    });
    captureInput.value = "";
    if (captureStatus) {
      captureStatus.textContent = `已静默入重线池：${term}`;
      captureStatus.classList.remove("hidden");
    }
  };
  if (captureBtn) {
    captureBtn.onclick = submitCapture;
  }
  if (captureInput) {
    captureInput.onkeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submitCapture();
      }
    };
  }
}

function bindKeyboardShortcuts(): void {
  const buttonMap: Record<string, string> = {
    [SHORTCUTS.back.confidenceMiss]: "confidence-log-miss",
    [SHORTCUTS.back.sourceRead]: "source-read-btn",
    [SHORTCUTS.back.sourceOpenFile]: "source-file-btn",
    [SHORTCUTS.back.sourceOpenPdf]: "source-pdf-btn",
    [SHORTCUTS.back.portalCheatsheet]: "portal-cheatsheet-btn",
    [SHORTCUTS.back.portalTask]: "portal-task-btn",
    [SHORTCUTS.back.portalUnderstand]: "portal-understand-btn",
    [SHORTCUTS.back.portalMn]: "portal-mn-btn",
    [SHORTCUTS.back.portalLeech]: "portal-leech-btn",
  };
  registerKeydownHandler((event) => {
    if (isEditableTarget(event.target)) {
      if (event.key === "Escape") {
        (event.target as HTMLElement).blur();
        event.preventDefault();
      }
      return;
    }

    const key = normalizeShortcutKey(event);
    if (!key) {
      return;
    }

    if (isShortcutHelpOpen()) {
      if (key === "Escape" || key === SHORTCUTS.common.help) {
        event.preventDefault();
        closeShortcutHelpModal();
      }
      return;
    }

    if (key === SHORTCUTS.common.help) {
      event.preventDefault();
      toggleShortcutHelpModal("back");
      return;
    }

    if (key === SHORTCUTS.back.portalNote) {
      const input = document.getElementById("portal-note-input") as HTMLInputElement | null;
      if (input) {
        event.preventDefault();
        input.focus();
      }
      return;
    }

    if (key === SHORTCUTS.back.portalCapture) {
      const input = document.getElementById("portal-capture-input") as HTMLInputElement | null;
      if (input) {
        event.preventDefault();
        input.focus();
      }
      return;
    }

    const targetId = buttonMap[key];
    if (!targetId) {
      return;
    }
    const button = document.getElementById(targetId) as HTMLButtonElement | null;
    if (button && !button.disabled) {
      event.preventDefault();
      button.click();
    }
  });
}

function main(): void {
  closeShortcutHelpModal();
  setTheme(settings.theme);
  renderHeader();
  renderPrompt();
  renderInteraction();
  renderConfidenceAlert();
  renderNotes();
  renderSourcePanel();
  renderPortalPanel();
  mountAudio(byId("audio-panel"), card.audio);
  bindKeyboardShortcuts();
  clearReviewState(stateKey);
  queueMathTypeset(["prompt", "back-interaction", "notes-panel"]);
}

main();
