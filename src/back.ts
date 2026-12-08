import {
  SHORTCUTS,
  STORAGE_KEYS,
  type ConfidenceLevel,
  type Mask,
  type MindmapNode,
  byId,
  cardStateKey,
  clearReviewState,
  closeShortcutHelpModal,
  collectClozeTokens,
  escapeHtml,
  extractUmbilical,
  getPortalState,
  hasDesktopPycmd,
  htmlToText,
  isDesktopPortalAvailable,
  isEditableTarget,
  isShortcutHelpOpen,
  listToFlagMap,
  loadSessionState,
  loadSettings,
  mountAudio,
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
  byId("answer-summary").textContent = settings.choiceStats
    ? `正确答案：${letters(card.answers) || "未作答"} · 你的作答：${letters(selectedList) || "未作答"} · 命中：${hits}/${card.answers.length || 1}`
    : `正确答案：${letters(card.answers) || "未作答"}`;
}

function renderFill(): void {
  const tokens = collectClozeTokens(resolvedQuestion.question);
  let hasAnyDraft = false;
  let allMatched = tokens.length > 0;
  const rows = tokens
    .map((token, index) => {
      const value = fillDraft[String(index + 1)] || "";
      if (trim(value)) {
        hasAnyDraft = true;
      }
      const matched = trim(value) === trim(token.answer);
      if (!matched) {
        allMatched = false;
      }
      return `<div class="result-row"><span class="result-index">空${index + 1}</span><span class="result-user ${matched ? "is-correct" : "is-wrong"}">${escapeHtml(value || "未填写")}</span><span class="result-answer">正确答案：${escapeHtml(token.answer)}</span></div>`;
    })
    .join("");
  reviewOutcome = !hasAnyDraft ? "self" : allMatched ? "correct" : "wrong";
  byId("back-interaction").innerHTML = `<div class="result-list">${rows}</div>`;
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

function renderMindmapNode(node: MindmapNode, depth: number, budget: { count: number }): string {
  if (depth > 32 || budget.count >= 1000) {
    return "";
  }
  budget.count += 1;
  const children = Array.isArray(node.children) ? node.children : [];
  const childHtml = children
    .map((child) => renderMindmapNode(child, depth + 1, budget))
    .filter(Boolean)
    .join("");
  const childrenMarkup = childHtml ? `<ul class="mindmap-children">${childHtml}</ul>` : "";
  return `<li class="mindmap-node"><span class="mindmap-toggle" aria-hidden="true">${childHtml ? "▾" : "•"}</span><div class="mindmap-label">${renderInlineCloze(String(node.text || ""), "back")}</div>${childrenMarkup}</li>`;
}

function renderMindmap(): void {
  const tree = Array.isArray(card.extra.mindmap) ? (card.extra.mindmap as MindmapNode[]) : [];
  const budget = { count: 0 };
  byId("back-interaction").innerHTML = `<ul class="mindmap-root">${tree.map((node) => renderMindmapNode(node, 0, budget)).join("")}</ul>`;
  byId("answer-summary").textContent = "思维导图已展开";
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
  const canLogMiss = hasDesktopPycmd();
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

  panel.className = "portal-panel";
  panel.innerHTML = `
    <div class="portal-head">
      <div class="portal-title">双线学习传送门</div>
      <div class="portal-meta">${escapeHtml(metaParts.join(" · "))}${statusChip}</div>
    </div>
    ${buttons.length ? `<div class="portal-actions">${buttons.join("")}</div>` : ""}
    <pre id="portal-cheatsheet" class="portal-cheatsheet hidden"></pre>
    <div class="portal-capture">
      <input id="portal-capture-input" class="portal-capture-input" type="text" placeholder="复习冒出新概念？按 / 聚焦，回车静默入重线池…" aria-keyshortcuts="${SHORTCUTS.back.portalCapture}">
      <button id="portal-capture-btn" class="portal-btn" type="button">入池</button>
    </div>
    <div id="portal-capture-status" class="portal-capture-status hidden" role="status" aria-live="polite"></div>
  `;

  const cheatsheetEl = document.getElementById("portal-cheatsheet");
  const portalWindow = window as Window & { __ankiPortalShowCheatsheet?: (text: string) => void };
  portalWindow.__ankiPortalShowCheatsheet = (text: string) => {
    if (!cheatsheetEl) {
      return;
    }
    cheatsheetEl.textContent = text;
    cheatsheetEl.classList.remove("hidden");
  };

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
  renderPortalPanel();
  mountAudio(byId("audio-panel"), card.audio);
  bindKeyboardShortcuts();
  clearReviewState(stateKey);
  queueMathTypeset(["prompt", "back-interaction", "notes-panel"]);
}

main();
