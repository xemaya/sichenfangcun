/**
 * 《司辰方寸》· 4:44
 * 入口：牌组构筑 → 开局 → 3D 牌桌 → 落子/异能/爆表/终局 → 六线裁定。
 */
import {
  BOILER_ACTIONS,
  PORT_ORDER,
  PORT_SYMBOL,
  CARDS,
  CARD_BY_ID,
  RECOMMENDED_DECK,
  WHITE_DECK,
  getCard,
  validateDeck,
} from './game/cards.js';
import {
  PERSONAS,
  DEFAULT_PERSONA_ID,
  getPersona,
  isPersonaId,
} from './game/personas.js';
import {
  LINE_IDS,
  LINE_META,
  applyClamp,
  cardPorts,
  cardValueInLine,
  cellCol,
  cellLabel,
  cellRow,
  computeAllLines,
  computeLineData,
  createGame,
  describeEvents,
  isProtected,
  legalPlayActions,
  livePoints,
  liveTally,
  makeRng,
  otherColor,
  passTurn,
  playCard,
} from './game/engine.js';
import { MATCH_RULES, MATCH_RULE_IDS, DEFAULT_MATCH_RULE, getMatchRule } from './game/match-rules.js';
import { PLAIN_DECK, COMPANION_CARDS, buildPlainDeck } from './game/cards.js';
import { aiNextAction } from './game/ai.js';
import { TableScene } from './three/table.js';
import { Sfx } from './audio.js';

/* ------------------------------------------------------------------ */
/* 基础工具                                                             */
/* ------------------------------------------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const colorName = (c) => (c === 'red' ? '红方' : '蓝方');
const toneOf = (c) => (c === 'red' ? 'red' : 'blue');
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;

/* ------------------------------------------------------------------ */
/* DOM                                                                 */
/* ------------------------------------------------------------------ */

const dom = {
  app: $('#app'),
  sceneShell: $('#scene-shell'),
  canvas: $('#scene'),
  boardOverlay: $('#board-overlay'),
  cellLayer: $('#cell-layer'),
  weightLayer: $('#weight-layer'),
  gaugeLayer: $('#gauge-layer'),
  pressureStrip: $('#pressure-strip'),
  floatLayer: $('#float-layer'),
  flashLayer: $('#flash-layer'),
  roundPlaque: $('.round-plaque'),
  roundLabel: $('#round-label'),
  turnLabel: $('#turn-label'),
  phaseLabel: $('#phase-label'),
  tallyHuman: $('#tally-human'),
  tallyAi: $('#tally-ai'),
  tallyFoeName: $('#tally-foe-name'),
  foeBacks: $('#foe-backs'),
  foeHandLabel: $('#foe-hand-label'),
  personaBubble: $('#persona-bubble'),
  personaBubbleSeal: $('#persona-bubble-seal'),
  personaBubbleName: $('#persona-bubble-name'),
  personaBubbleText: $('#persona-bubble-text'),
  clampWidget: $('#clamp-widget'),
  clampIndicator: $('#clamp-indicator'),
  clampOwnerLine: $('#clamp-owner-line'),
  clampActions: $('#clamp-actions'),
  logList: $('#log-list'),
  logEmpty: $('#log-empty'),
  btnRules: $('#btn-rules'),
  btnSound: $('#btn-sound'),
  soundLabel: $('#sound-label'),
  soundGlyph: $('#sound-glyph'),
  btnMenu: $('#btn-menu'),
  btnLog: $('#btn-log'),
  toolMenu: $('#tool-menu'),
  btnRestart: $('#btn-restart'),
  btnToTitle: $('#btn-to-title'),
  eventBanner: $('#event-banner'),
  bannerKicker: $('#banner-kicker'),
  bannerTitle: $('#banner-title'),
  promptBar: $('#prompt-bar'),
  promptText: $('#prompt-text'),
  promptActions: $('#prompt-actions'),
  handDock: $('#hand-dock'),
  humanSideDot: $('#human-side-dot'),
  humanRoleEn: $('#human-role-en'),
  humanRoleLabel: $('#human-role-label'),
  handCount: $('#hand-count'),
  deckCount: $('#deck-count'),
  handCards: $('#hand-cards'),
  hintText: $('#hint-text'),
  screenTitle: $('#screen-title'),
  screenSetup: $('#screen-setup'),
  screenRules: $('#screen-rules'),
  screenResult: $('#screen-result'),
  btnStart: $('#btn-start'),
  btnPlain: $('#btn-plain'),
  btnPressure: $('#btn-pressure'),
  heatReadout: $('#heat-readout'),
  heatValue: $('#heat-value'),
  heatThreshold: $('#heat-threshold'),
  screenPlain: $('#screen-plain'),
  plainCompanionGrid: $('#plain-companion-grid'),
  plainPickCount: $('#plain-pick-count'),
  btnPlainStart: $('#btn-plain-start'),
  btnPlainClose: $('#btn-plain-close'),
  btnCodexTitle: $('#btn-codex-title'),
  btnRulesTitle: $('#btn-rules-title'),
  btnSetupClose: $('#btn-setup-close'),
  deckGrid: $('#deck-grid'),
  selectedCount: $('#selected-count'),
  setupHint: $('#setup-hint'),
  deckSummary: $('#deck-summary'),
  summaryPoints: $('#summary-points'),
  btnRandomDeck: $('#btn-random-deck'),
  btnRecommendedDeck: $('#btn-recommended-deck'),
  btnClearDeck: $('#btn-clear-deck'),
  btnBeginMatch: $('#btn-begin-match'),
  sideRadios: $$('input[name="player-side"]'),
  whiteToggle: $('#white-mode-toggle'),
  matchRuleList: $('#match-rule-list'),
  matchRuleDesc: $('#match-rule-desc'),
  matchRuleShort: $('#match-rule-short'),
  setupPanel: $('#screen-setup .setup-panel'),
  opponentList: $('#opponent-list'),
  opponentBlurb: $('#opponent-blurb'),
  btnRulesClose: $('#btn-rules-close'),
  ruleTabs: $$('.rule-tab'),
  rulesScroll: $('#rules-scroll'),
  rulesPane: $('#rules-pane'),
  codexPane: $('#codex-pane'),
  resultPane: $('#result-pane'),
  tooltip: $('#tooltip'),
  toast: $('#toast'),
  srLive: $('#sr-live'),
  bootCover: $('#boot-cover'),
  fatalError: $('#fatal-error'),
  fatalErrorText: $('#fatal-error-text'),
  setupVeil: $('#screen-setup .modal-veil'),
  rulesVeil: $('#screen-rules .modal-veil'),
};

/* ------------------------------------------------------------------ */
/* 应用状态                                                             */
/* ------------------------------------------------------------------ */

let table = null;
const sfx = new Sfx();
let ready = false;

let state = null; // 当前已提交的规则状态
let viewState = null; // 当前展示的快照（演出中会短暂领先/落后于 state）
let currentStats = null; // computeAllLines(viewState)
let humanColor = 'blue';
let aiColor = 'red';
let busy = false;
let actionEpoch = 0;

let selectedCardId = null;
let selectedRotation = 0;
let clampMode = null; // {sign, origin}
let previewPlay = null;
let previewClamp = null;
let previewCutSet = new Set();
let previewTags = new Map();
let hoverCell = null;

let deck = [...RECOMMENDED_DECK];
let chosenSide = 'blue';
let whiteMode = false;
let matchRuleId = DEFAULT_MATCH_RULE;
let plainPlayerCompanions = ['c_vista', 'c_gem'];
let plainAICompanions = [];
let chosenOpponent = DEFAULT_PERSONA_ID;
let activePersona = getPersona(DEFAULT_PERSONA_ID);
let setupOrigin = null; // 'title' | 'result'
let soundOn = true;

let logEntries = [];
let promptSignature = '__unset__';
let bannerTimer = null;
let toastTimer = null;
let tooltipHideTimer = null;
let lastFocusedBeforeOverlay = null;
let hoveredHandId = null;
let lastPointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
let gaugePrevTotals = {};
let personaLineTimer = null;

const MAX_HAND = 5;

const overlay = {
  cells: [],
  weights: [],
  gauges: {},
};

/* ------------------------------------------------------------------ */
/* 初始化：浮层 DOM、牌组网格、规则、图鉴                               */
/* ------------------------------------------------------------------ */

function buildOverlays() {
  dom.cellLayer.innerHTML = '';
  dom.weightLayer.innerHTML = '';
  dom.gaugeLayer.innerHTML = '';
  for (let cell = 0; cell < 9; cell++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cell-hit empty';
    btn.dataset.cell = String(cell);
    btn.innerHTML =
      `<span class="cell-coord">R${cellRow(cell) + 1} · C${cellCol(cell) + 1}</span>` +
      `<span class="cell-plus" aria-hidden="true">＋</span>` +
      `<span class="cell-tag" aria-hidden="true"></span>`;
    btn.addEventListener('pointerenter', () => onCellEnter(cell));
    btn.addEventListener('pointerleave', () => onCellLeave(cell));
    btn.addEventListener('click', () => onCellClick(cell));
    btn.addEventListener('focus', () => onCellFocus(cell));
    btn.addEventListener('blur', () => onCellBlur(cell));
    dom.cellLayer.appendChild(btn);
    overlay.cells[cell] = btn;

    const wrap = document.createElement('div');
    wrap.className = 'card-weight';
    wrap.hidden = true;
    wrap.innerHTML = '<span class="weight-chip"></span>';
    dom.weightLayer.appendChild(wrap);
    overlay.weights[cell] = wrap;
  }
  for (const lid of LINE_IDS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gauge-ticket';
    btn.dataset.line = lid;
    btn.innerHTML = '<span class="gauge-card"></span>';
    btn.addEventListener('pointerenter', () => onGaugeEnter(lid));
    btn.addEventListener('pointerleave', () => onGaugeLeave(lid));
    btn.addEventListener('click', () => onGaugeClick(lid));
    btn.addEventListener('focus', () => onGaugeFocus(lid));
    btn.addEventListener('blur', () => onGaugeBlur(lid));
    dom.gaugeLayer.appendChild(btn);
    overlay.gauges[lid] = btn;
  }
}

function buildDeckGrid() {
  dom.deckGrid.innerHTML = CARDS.map(
    (c) =>
      `<button type="button" class="deck-choice" data-card-id="${c.id}" aria-pressed="false" aria-label="选择 ${esc(c.name)}，横 ${c.row} / 纵 ${c.col}，${esc(c.rarity)}">` +
      `<img src="cards/${c.id}.svg" alt="${esc(c.name)} 卡面" draggable="false" />` +
      `<span class="picked-mark" aria-hidden="true">✓</span><span class="deck-num">No.${c.id}</span></button>`,
  ).join('');
}

function buildOpponentOptions() {
  if (!dom.opponentList) return;
  dom.opponentList.innerHTML = PERSONAS.map(
    (p) =>
      `<label class="opponent-option" data-persona="${p.id}" style="--opp-accent:${p.accent}" title="${esc(p.blurb)}">` +
      `<input type="radio" name="opponent" value="${p.id}" />` +
      `<span class="opp-seal" aria-hidden="true">${esc(p.seal)}</span>` +
      `<span class="opp-copy"><strong>${esc(p.name)}</strong><small>${esc(p.title)}</small></span>` +
      `<em class="opp-level">${esc(p.level)}</em>` +
      `</label>`,
  ).join('');
}

function buildMatchRuleOptions() {
  if (!dom.matchRuleList) return;
  dom.matchRuleList.innerHTML = MATCH_RULE_IDS.map((id) => {
    const r = MATCH_RULES[id];
    return `<button type="button" class="match-rule" data-rule-id="${id}" role="radio" aria-checked="false">` +
      `<strong>${esc(r.name)}</strong><small>${esc(r.short)}</small></button>`;
  }).join('');
  dom.matchRuleList.addEventListener('click', (e) => {
    const btn = e.target.closest('.match-rule');
    if (!btn || whiteMode) return;
    matchRuleId = btn.dataset.ruleId;
    sfx.select();
    savePreferences();
    updateSetupUI();
  });
}

function pickAICompanions() {
  const pool = COMPANION_CARDS.map((c) => c.id);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 2);
}

function buildPlainCompanionGrid() {
  if (!dom.plainCompanionGrid) return;
  dom.plainCompanionGrid.innerHTML = COMPANION_CARDS.map((c) =>
    `<button type="button" class="plain-comp" data-companion-id="${c.id}" aria-pressed="false">` +
      `<img src="cards/${c.id}.svg" alt="${esc(c.name)} 伙伴牌" draggable="false">` +
      `<span class="plain-comp-info"><strong>${esc(c.name)} · ${c.value}</strong><small>${esc(c.traitLabel)}：${esc({ reverse: '引爆清最小', gem: '存活翻倍', ember: '被爆留3分', shield: '首次免爆', chain: '连坐次大' }[c.trait] || '')}</small></span>` +
    `</button>`,
  ).join('');
  dom.plainCompanionGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.plain-comp');
    if (!btn) return;
    const id = btn.dataset.companionId;
    const i = plainPlayerCompanions.indexOf(id);
    if (i >= 0) plainPlayerCompanions.splice(i, 1);
    else if (plainPlayerCompanions.length >= 2) {
      toast('最多带 2 只伙伴。先点掉一只，再换。');
      return;
    } else plainPlayerCompanions.push(id);
    sfx.select();
    updatePlainPicker();
  });
}

function updatePlainPicker() {
  if (!dom.plainCompanionGrid) return;
  for (const btn of $$('.plain-comp', dom.plainCompanionGrid)) {
    const on = plainPlayerCompanions.includes(btn.dataset.companionId);
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (dom.plainPickCount) dom.plainPickCount.textContent = `已选 ${plainPlayerCompanions.length} / 2`;
}

function openPlainSetup() {
  if (!dom.screenPlain) return;
  updatePlainPicker();
  dom.screenPlain.hidden = false;
  lastFocusedBeforeOverlay = document.activeElement;
  setTimeout(() => dom.btnPlainStart?.focus({ preventScroll: true }), 60);
}

function closePlainSetup() {
  if (dom.screenPlain) dom.screenPlain.hidden = true;
  if (lastFocusedBeforeOverlay?.focus) lastFocusedBeforeOverlay.focus({ preventScroll: true });
  lastFocusedBeforeOverlay = null;
}

function startPlainFromPicker() {
  dom.screenPlain.hidden = true;
  plainAICompanions = pickAICompanions();
  startMatch({ variant: 'plain', companions: [...plainPlayerCompanions], aiCompanions: [...plainAICompanions] });
}

const ACTION_HINT = {
  rotate: '横⇄纵 · 邻牌两数互换',
  value: '牌 ±2 · 邻牌两数增减',
  valve: '限 ±2 · 整线红线推拉',
};

function rulesMarkup() {
  const facts = [
    ['3×3', '九宫格'],
    ['14', '默认红线'],
    ['3', '动词'],
    ['5 vs 4', '蓝先手'],
  ];
  const factsHtml = facts.map(([v, t]) => `<div class="rules-fact"><b>${v}</b><span>${t}</span></div>`).join('');
  const actions = Object.entries(BOILER_ACTIONS)
    .filter(([key]) => key !== 'none')
    .map(
      ([key, a]) =>
        `<div class="rule-action" style="--act:${a.color}">` +
        `<span class="ra-glyph" aria-hidden="true">${a.glyph}</span>` +
        `<strong>${esc(a.label)}</strong>` +
        `<small>${esc(ACTION_HINT[key])}</small>` +
        `</div>`,
    )
    .join('');

  return `
    <div class="rules-hero rules-hero--compact">
      <div class="rules-quote">
        <span class="rq-small">《四四戏》核心规则书 v4.4 · 一屏读完</span>
        <h3>九格落满，点数定局。</h3>
        <p>每张牌正交直连两块表：<b>右缘暖铜横标加横行（→）</b>、<b>底缘青钢纵标加纵列（↓）</b>，亮金王冠高亮终局主计分值。落子按边缘尖嘴或贯通导压管触发一次；标准局超压裁成 0 点空白废纸，<b>死灰局</b>烧成 3/3 死灰并向四邻溅射。</p>
      </div>
      <div class="rules-facts">${factsHtml}</div>
    </div>

    <div class="rule-steps">
      <div class="rule-step">
        <span class="step-no">1</span>
        <div><h4>拍牌</h4><p>选一张手牌落入空槽：右缘横标加本行，底缘纵标加本列；<b>锋利尖嘴</b>打相邻牌（校码/拨向），<b>平口法兰管</b>改整条行/列红线（调阀）。</p></div>
      </div>
      <div class="rule-step">
        <span class="step-no">2</span>
        <div><h4>检压</h4><p>六条战线实时求和。任意一线 <b>总压力 &gt; 红线</b>，把该线<b>当前轴值最高的存活牌</b>裁成 0 点空白废纸；若本局是<b>死灰局</b>，则改为 3/3 死灰并向四邻溅射 +1/+1，可级联。</p></div>
      </div>
      <div class="rule-step">
        <span class="step-no">3</span>
        <div><h4>终局</h4><p>九格填满，每张存活牌取<b>王冠高亮的主计分值（max(横, 纵)）</b>，双方相加；点数多者胜，相同作和。</p></div>
      </div>
    </div>

    <div class="rule-actions-title">三个动词 · 尖嘴打邻牌，法兰管拧整线</div>
    <div class="rule-actions">${actions}</div>

    <div class="rule-notes">
      <span><b>14</b> 默认红线；超过才爆，等于安全。</span>
      <span><b>标准局</b>：空白废纸 0 点；<b>死灰局</b>：3/3 残压、终局 0 分、绝缘。</span>
      <span><b>拨向（横⇄纵）</b>只交换右缘与底缘两数；卡体不旋转、技能不重触发。</span>
    </div>

    <div class="rule-presets">
      ${MATCH_RULE_IDS.map((id) => {
        const r = MATCH_RULES[id];
        return `<span><b>${esc(r.name)}</b>${esc(r.desc)}</span>`;
      }).join('')}
    </div>
    <p class="rule-footnote">更细的结算口径：标准局裁成 0 点空白废纸；死灰局裁成 3/3 死灰，先整批翻面，再向四邻存活牌溅射 +1/+1，随后重算并级联。死灰不受拨向/校码/溅射影响；整线只剩死灰时停机。终局只比存活牌 max(横, 纵) 之和；低值局改取 min。</p>
  `;
}

function codexMarkup() {
  const legend = `
    <div class="codex-legend">
      <span><i class="c-common"></i>普通 ×6</span>
      <span><i class="c-rare"></i>稀有 ×6</span>
      <span><i class="c-mythic"></i>传说 ×3</span>
    </div>`;
  const cardsHtml = CARDS.map(
    (c) =>
      `<div class="codex-card" data-card-id="${c.id}" tabindex="0" role="group" aria-label="${esc(c.name)}，${esc(c.rarity)}，横 ${c.row} / 纵 ${c.col}。${esc(c.effect)}">` +
      `<img src="cards/${c.id}.svg" alt="${esc(c.name)} 卡面" draggable="false" />` +
      `<div class="codex-caption"><strong>${esc(c.name)}</strong><span>→${c.row} ↓${c.col} · ${esc(c.keyword)}</span></div></div>`,
  ).join('');
  return `
    <div class="codex-head">
      <div><h3>十五张风物牌 · 正交双轨铜版定稿</h3><p>右缘暖铜横标直指横行表，底缘青钢纵标直指纵列表；射流尖嘴专打邻牌，贯通法兰铜管专改整线红线。</p></div>
      ${legend}
    </div>
    <div class="codex-grid">${cardsHtml}</div>
    <p class="codex-footnote">构筑限制：每套卡组恰好 8 张，同名限带 1 张；开局抽 5 张起手，本局不再补牌。右缘横标只加横行，底缘纵标只加纵列；王冠星芒标示终局主计分值。</p>
  `;
}

function buildRulesAndCodex() {
  dom.rulesPane.innerHTML = rulesMarkup();
  dom.codexPane.innerHTML = codexMarkup();
}

function switchRulesTab(tab) {
  for (const btn of dom.ruleTabs) {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  dom.rulesPane.hidden = tab !== 'rules';
  dom.codexPane.hidden = tab !== 'codex';
  dom.rulesScroll.scrollTop = 0;
  dom.rulesPane.style.animation = 'none';
  dom.codexPane.style.animation = 'none';
  // reflow to restart the gentle pane entrance
  void dom.rulesScroll.offsetWidth;
  dom.rulesPane.style.animation = '';
  dom.codexPane.style.animation = '';
}

/* ------------------------------------------------------------------ */
/* 牌组构筑 UI                                                           */
/* ------------------------------------------------------------------ */

function updateSetupUI() {
  const count = deck.length;
  if (dom.whiteToggle) dom.whiteToggle.checked = whiteMode;
  dom.setupPanel?.classList.toggle('is-white', whiteMode);
  dom.selectedCount.textContent = whiteMode ? '8' : String(count);
  dom.setupHint.textContent = whiteMode ? '白牌试验：双方固定 1–8' : count === 8 ? '恰好八件，可以开牌' : `还差 ${8 - count} 件 · 同名限带一张`;
  for (const btn of $$('.deck-choice', dom.deckGrid)) {
    const on = deck.includes(btn.dataset.cardId);
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.disabled = whiteMode;
  }
  const picked = CARDS.filter((c) => deck.includes(c.id));
  dom.summaryPoints.textContent = whiteMode ? '1–8' : `${picked.reduce((s, c) => s + Math.max(c.row, c.col), 0)} 点`;
  if (whiteMode) {
    dom.deckSummary.innerHTML = WHITE_DECK.map((id) => {
      const c = getCard(id);
      return `<div class="summary-row is-white-row"><span class="idx">${id.slice(1)}</span><span class="name">白牌 ${c.row} / ${c.col}</span><span class="pts">${c.row}<small>横</small></span></div>`;
    }).join('');
  } else if (picked.length === 0) {
    dom.deckSummary.innerHTML = '<p class="setup-empty">还没挑风物。可以从上方十五件里任选八件，或点“推荐构筑”。</p>';
  } else {
    dom.deckSummary.innerHTML = picked
      .map(
        (c) =>
          `<div class="summary-row"><span class="idx">${c.id}</span><span class="name">${esc(c.name)}</span><span class="pts">${c.row}/${c.col}<small>${esc(c.keyword)}</small></span></div>`,
      )
      .join('');
  }
  dom.btnBeginMatch.disabled = whiteMode ? false : !validateDeck(deck).ok;
  chosenSide = 'blue';
  for (const radio of $$('input[name="opponent"]', dom.opponentList)) {
    radio.checked = radio.value === chosenOpponent;
  }
  const opp = getPersona(chosenOpponent);
  dom.opponentBlurb.textContent = `${opp.level} · ${opp.title} — ${opp.blurb}`;
  dom.btnRandomDeck.disabled = whiteMode || deck.length >= 8;
  dom.btnRecommendedDeck.disabled = whiteMode;
  dom.btnClearDeck.disabled = whiteMode || deck.length === 0;

  const activeRule = getMatchRule(whiteMode ? 'standard' : matchRuleId);
  if (dom.matchRuleShort) dom.matchRuleShort.textContent = whiteMode ? '白牌固定' : activeRule.name;
  if (dom.matchRuleDesc) {
    dom.matchRuleDesc.textContent = whiteMode
      ? '白牌试验固定标准局：无动词、死灰关闭，只比 max 点数和。'
      : activeRule.desc;
  }
  for (const btn of $$('.match-rule', dom.matchRuleList)) {
    const on = btn.dataset.ruleId === activeRule.id;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    btn.disabled = whiteMode;
  }
}

function toggleDeckCard(id) {
  if (deck.includes(id)) {
    deck = deck.filter((x) => x !== id);
  } else if (deck.length >= 8) {
    toast('牌组已经选满八张。先移除一件，再添新风物。');
    return;
  } else {
    deck = [...deck, id];
  }
  sfx.select();
  updateSetupUI();
  savePreferences();
}

function fillDeckRandom() {
  const rest = CARDS.map((c) => c.id).filter((id) => !deck.includes(id));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  while (deck.length < 8 && rest.length) deck.push(rest.shift());
  sfx.select();
  updateSetupUI();
  savePreferences();
}

function openSetup(origin) {
  if (busy) {
    toast('牌局正在结算中，稍候再调整牌组。');
    return;
  }
  sfx.ensure();
  closeToolMenu();
  setupOrigin = origin;
  if (origin === 'result') dom.screenResult.hidden = true;
  if (origin === 'title') dom.screenTitle.hidden = false;
  updateSetupUI();
  dom.screenSetup.hidden = false;
  lastFocusedBeforeOverlay = document.activeElement;
  setTimeout(() => dom.btnBeginMatch.focus({ preventScroll: true }), 60);
}

function closeSetup() {
  if (dom.screenSetup.hidden) return;
  dom.screenSetup.hidden = true;
  if (setupOrigin === 'result') {
    dom.screenResult.hidden = false;
  } else if (setupOrigin === 'title' || !state) {
    dom.screenTitle.hidden = false;
  } else {
    dom.screenTitle.hidden = false;
  }
  setupOrigin = null;
  restoreFocus();
}

function openRules(tab = 'rules') {
  sfx.ensure();
  closeToolMenu();
  hideTooltip();
  switchRulesTab(tab);
  dom.screenRules.hidden = false;
  lastFocusedBeforeOverlay = document.activeElement;
  setTimeout(() => dom.btnRulesClose.focus({ preventScroll: true }), 40);
}

function closeRules() {
  if (dom.screenRules.hidden) return;
  dom.screenRules.hidden = true;
  restoreFocus();
}

function restoreFocus() {
  if (lastFocusedBeforeOverlay && typeof lastFocusedBeforeOverlay.focus === 'function') {
    lastFocusedBeforeOverlay.focus({ preventScroll: true });
  }
  lastFocusedBeforeOverlay = null;
}

/* ------------------------------------------------------------------ */
/* Preferences                                                          */
/* ------------------------------------------------------------------ */

function loadPreferences() {
  try {
    const raw = localStorage.getItem('sichen-fangcun-prefs-v1');
    if (!raw) return;
    const p = JSON.parse(raw);
    if (p && validateDeck(p.deck).ok) deck = [...p.deck];
    chosenSide = 'blue';
    if (p && isPersonaId(p.opponent)) chosenOpponent = p.opponent;
    if (p && typeof p.whiteMode === 'boolean') whiteMode = p.whiteMode;
    if (p && MATCH_RULES[p.matchRuleId]) matchRuleId = p.matchRuleId;
    if (p && typeof p.sound === 'boolean') soundOn = p.sound;
  } catch {
    /* 忽略损坏的本地偏好 */
  }
  activePersona = getPersona(chosenOpponent);
  sfx.setEnabled(soundOn);
}

function savePreferences() {
  try {
    localStorage.setItem(
      'sichen-fangcun-prefs-v1',
      JSON.stringify({ deck, side: chosenSide, opponent: chosenOpponent, whiteMode, matchRuleId, sound: soundOn }),
    );
  } catch {
    /* 隐私模式下不可用也无妨 */
  }
}

/* ------------------------------------------------------------------ */
/* 提示 / 报幕 / 浮字 / 音效                                             */
/* ------------------------------------------------------------------ */

function toast(text, duration = 2200) {
  dom.toast.textContent = text;
  dom.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), duration);
}

function showBanner(kicker, title, tone = '') {
  dom.bannerKicker.textContent = kicker;
  dom.bannerTitle.textContent = title;
  dom.eventBanner.className = `event-banner show ${tone}`;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => dom.eventBanner.classList.remove('show'), 1280);
}

function hidePersonaLine() {
  clearTimeout(personaLineTimer);
  dom.personaBubble.classList.remove('is-visible');
  dom.personaBubble.hidden = true;
}

function showPersonaLine(text, duration = 3000) {
  if (!text) return;
  dom.personaBubble.style.setProperty('--persona-accent', activePersona.accent);
  dom.personaBubbleSeal.textContent = activePersona.seal;
  dom.personaBubbleName.textContent = `${activePersona.name} · ${activePersona.level}`;
  dom.personaBubbleText.textContent = `「${text}」`;
  dom.personaBubble.hidden = false;
  dom.personaBubble.classList.remove('is-visible');
  void dom.personaBubble.offsetWidth;
  dom.personaBubble.classList.add('is-visible');
  clearTimeout(personaLineTimer);
  personaLineTimer = setTimeout(() => {
    dom.personaBubble.classList.remove('is-visible');
    dom.personaBubble.hidden = true;
  }, duration);
}

function triggerFlash(tone = 'warm') {
  dom.flashLayer.classList.remove('is-flashing');
  dom.flashLayer.dataset.tone = tone;
  void dom.flashLayer.offsetWidth;
  dom.flashLayer.classList.add('is-flashing');
}

function spawnFloatAtPoint(text, point, tone = '', offset = 0) {
  const el = document.createElement('span');
  el.className = `float-text ${tone}`;
  el.textContent = text;
  el.style.left = `${point.x + (Math.random() - 0.5) * 16}px`;
  el.style.top = `${point.y + offset}px`;
  dom.floatLayer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

function spawnFloatAtCell(text, cell, tone = '', offsetY = -10) {
  if (!table) return;
  const { x, z } = table.cellCenter(cell);
  const p = table.projectPoint(x, 0.42, z);
  spawnFloatAtPoint(text, p, tone, offsetY);
}

function spawnFloatAtGauge(text, lid, tone = '') {
  if (!table) return;
  spawnFloatAtPoint(text, table.gaugeScreenPoint(lid), tone, 0);
}

/* ------------------------------------------------------------------ */
/* 对局记录                                                              */
/* ------------------------------------------------------------------ */

function addLog(tone, text, turnNo = state?.turnNo ?? 1) {
  logEntries.unshift({ tone: tone || 'gold', text, turnNo });
  if (logEntries.length > 70) logEntries.length = 70;
  renderLog();
  if (dom.btnLog && !dom.app.classList.contains('show-log')) dom.btnLog.classList.add('has-news');
  dom.srLive.textContent = text;
}

function renderLog() {
  const shown = logEntries.slice(0, 36);
  dom.logList.innerHTML = shown
    .map(
      (e) =>
        `<li class="log-entry ${e.tone || 'gold'}"><div class="le-meta"><span class="le-dot"></span>第 ${e.turnNo} 手</div><span>${esc(e.text)}</span></li>`,
    )
    .join('');
  dom.logEmpty.hidden = shown.length > 0;
  dom.logList.scrollTop = 0;
}

/* ------------------------------------------------------------------ */
/* 顶栏、手牌、提示、微调夹 HUD                                          */
/* ------------------------------------------------------------------ */

function canHumanAct() {
  return Boolean(state && state.status === 'playing' && state.turn === humanColor && !busy);
}

function updateChrome() {
  refreshTopPlaque();
  refreshClampWidget();
  refreshHandState();
  refreshFoeHand();
  refreshGuidance();
  refreshGaugeModes();
  refreshSoundLabel();
}

function refreshTopPlaque() {
  if (!state) return;
  const total = state.turnNo;
  const finished = state.status === 'finished';
  const aiTurn = state.turn === aiColor;
  const humanTurn = state.turn === humanColor;
  let small = '';
  let big = '';
  let thinking = false;

  if (finished) {
    small = '终局';
    big = '点数已定';
  } else if (busy) {
    if (aiTurn) {
      small = `第 ${total} 手`;
      big = `${activePersona.name}推演中…`;
      thinking = true;
    } else {
      small = `第 ${total} 手`;
      big = state.phase === 'postPlay' ? '最后拨夹机会' : '结算中…';
    }
  } else if (state.phase === 'postPlay' && humanTurn) {
    small = `第 ${total} 手 · 终局前`;
    big = '最后拨夹机会';
  } else if (humanTurn) {
    small = state.variant === 'white' ? `第 ${total} 手 · 白牌试验` : `第 ${total} 手 · ${state.rule?.short || colorName(state.turn)}`;
    big = '你的回合';
  } else {
    small = `第 ${total} 手 · ${state.rule?.short || '标准'}`;
    big = `${activePersona.name}推演中…`;
    thinking = true;
  }

  dom.roundLabel.textContent = small;
  dom.turnLabel.textContent = big;
  dom.roundPlaque.classList.toggle('is-thinking', thinking);
}

function refreshFoeHand() {
  if (!state) return;
  const n = state.hands[aiColor]?.length ?? 0;
  const handSize = state.rule?.handSize || MAX_HAND;
  let html = '';
  for (let i = 0; i < handSize; i++) {
    html += i < n ? '<img src="cards/back.svg" alt="" draggable="false" />' : '<span class="foe-empty" aria-hidden="true"></span>';
  }
  dom.foeBacks.innerHTML = html;
  dom.foeHandLabel.textContent = `${activePersona.name} · ${n} 张`;
}

function refreshHandState() {
  if (!state) return;
  const n = state.hands[humanColor]?.length ?? 0;
  dom.handCount.textContent = `手牌 ${n} / ${state.rule?.handSize || MAX_HAND}`;
  dom.deckCount.textContent = `牌库 ${state.decks[humanColor]?.length ?? 0} 张`;
  const canPick = canHumanAct() && state.phase === 'playing' && !clampMode;
  for (const btn of $$('.hand-card', dom.handCards)) {
    const id = btn.dataset.cardId;
    btn.disabled = !canPick;
    btn.classList.toggle('is-selected', id === selectedCardId);
    btn.classList.toggle('is-muted', !canPick && id !== selectedCardId);
    btn.setAttribute('aria-pressed', id === selectedCardId ? 'true' : 'false');
  }
  dom.humanSideDot.className = 'side-gem blue';
  dom.humanRoleEn.textContent = 'YOUR HAND · BLUE';
  dom.humanRoleLabel.textContent = '你 · 蓝方 · 先手';
}

function refreshClampWidget() {
  if (!state) return;
  const c = state.clamp;
  const own = c.owner === humanColor;
  const avail = c.available;
  const myTurn = state.turn === humanColor && state.status === 'playing';
  dom.clampWidget.classList.toggle('is-human', own);
  dom.clampWidget.classList.toggle('is-mine', own && avail && myTurn && !busy);
  dom.clampWidget.classList.toggle('is-spent', !avail);

  if (avail) {
    dom.clampIndicator.textContent = own && myTurn && !busy ? '可用' : own ? '你的' : '对手';
    dom.clampOwnerLine.textContent = own
      ? myTurn
        ? state.phase === 'postPlay'
          ? '终局前最后拨夹机会'
          : '选一个方向拨动'
        : '留着，等你的回合'
      : `${colorName(c.owner)} · 尚未使用`;
  } else {
    dom.clampIndicator.textContent = '已用';
    const lm = c.line ? LINE_META[c.line] : null;
    dom.clampOwnerLine.textContent = `${lm ? lm.short : '—'} ${c.value > 0 ? '+2' : '−2'} 已拨`;
  }

  const showActions = own && avail && myTurn && !busy && state.phase === 'playing' && !clampMode;
  dom.clampActions.hidden = !showActions;
  for (const btn of $$('[data-clamp-sign]', dom.clampActions)) {
    btn.classList.toggle('is-active', Boolean(clampMode && Number(btn.dataset.clampSign) === clampMode.sign));
    btn.disabled = !own || !avail || !myTurn || busy;
  }
}

function refreshSoundLabel() {
  dom.soundLabel.textContent = `音效 · ${soundOn ? '开' : '关'}`;
  dom.btnSound.classList.toggle('is-off', !soundOn);
  dom.btnSound.title = soundOn ? '音效：开' : '音效：关';
  dom.btnSound.setAttribute('aria-label', soundOn ? '关闭音效' : '打开音效');
}

function closeToolMenu() {
  if (!dom.toolMenu) return;
  dom.toolMenu.hidden = true;
  dom.btnMenu.setAttribute('aria-expanded', 'false');
}

function setLogOpen(open) {
  dom.app.classList.toggle('show-log', Boolean(open));
  dom.btnLog.setAttribute('aria-expanded', open ? 'true' : 'false');
  dom.btnLog.classList.toggle('is-active', Boolean(open));
  if (open) {
    dom.btnLog.classList.remove('has-news');
    dom.logList.scrollTop = 0;
  }
}

function setPrompt(sig, text = '', actionsHtml = '') {
  if (sig === promptSignature) return;
  promptSignature = sig;
  if (!sig) {
    dom.promptBar.hidden = true;
    dom.promptText.textContent = '';
    dom.promptActions.innerHTML = '';
    return;
  }
  dom.promptBar.hidden = false;
  dom.promptText.innerHTML = text;
  dom.promptActions.innerHTML = actionsHtml;
  dom.promptBar.style.animation = 'none';
  void dom.promptBar.offsetWidth;
  dom.promptBar.style.animation = '';
}

function overloadWarning(pv) {
  if (!pv) return '';
  const lines = [...new Set((pv.bursts || []).map((e) => e.line).filter(Boolean))]
    .map((lid) => LINE_META[lid]?.short || lid.toUpperCase());
  const names = (pv.cutInfo || []).slice(0, 4).map((e) => getCard(e.cardId).name);
  if (!names.length) {
    for (const cell of (pv.cutCells || []).slice(0, 4)) {
      const inst = pv.state.board[cell];
      names.push(inst ? getCard(inst.cardId).name : cellLabel(cell));
    }
  }
  const extra = (pv.cutCells || []).length > names.length ? ` 等 ${pv.cutCells.length} 张` : '';
  const placed = pv.cutCells.includes(pv.cell);
  return `⚠ 落子即过载${lines.length ? `（${lines.join('、')}）` : ''}：将裁掉 ${names.join('、')}${extra}${placed ? '，包括这张新牌' : ''}。`;
}

function refreshGuidance() {
  if (!state) {
    dom.hintText.textContent = '先选一张手牌';
    setPrompt(null);
    return;
  }
  let hint = '';
  let sig = null;
  let text = '';
  let actions = '';
  const humanTurn = state.turn === humanColor;
  const playing = state.status === 'playing';

  if (!playing) {
    hint = '终局已定';
  } else if (!humanTurn) {
    hint = `${activePersona.name}思考中…`;
  } else if (busy) {
    hint = state.phase === 'postPlay' ? '决定是否用夹' : '结算中…';
  } else if (selectedCardId) {
    const card = getCard(selectedCardId);
    sig = `selected:${selectedCardId}:${state.turnNo}`;
    if (state.variant === 'pressure') {
      hint = '压力锅：每裁一张，所有红线一起下降；被裁牌移除，空格可继续落';
      text = `【${esc(card.name)} · 单数字 ${card.value}】→ 行/列求和达到当前红线就炸，炸完格子空出来继续放`;
    } else if (state.variant === 'plain') {
      hint = '素版：悬停空槽，表盘直接报还差几点爆';
      text = `【${esc(card.name)} · 单数字 ${card.value}${card.trait ? ` · ${esc(card.traitLabel)}` : ''}】→ 行/列求和超过 14，裁掉该线最大牌`;
    } else if (card.plain) {
      hint = '白牌没有动词；悬停空槽可预演行/列压力变化';
      text = `【白牌 横→${card.row} / ↓纵${card.col}】→ 悬停空槽预演，点击落子`;
    } else {
      const mag = card.verb === 'rotate' ? '横⇄纵' : card.verb === 'value' ? `牌 ${signed(card.n)}` : `限 ${signed(card.n)}`;
      const hwLabel = card.verb === 'valve' ? '导压管' : '喷嘴';
      hint = '悬停空槽可实时预演 3D 管线、邻牌改数与压力表红线';
      text = `【${esc(card.name)} · ${esc(card.keyword)}（${mag}）· ${hwLabel} ${portSymbols(card.ports)}】→ 空槽落子`;
    }
    if (previewPlay && previewPlay.cutCells.length) {
      sig = `selected:${selectedCardId}:${state.turnNo}:warn:${previewPlay.cell}:${previewPlay.cutCells.join(',')}`;
      hint = '⚠ 这次落子会立即触发过载裁剪';
      text = `<span class="prompt-danger">${esc(overloadWarning(previewPlay))}</span>`;
    }
    actions = '<button type="button" class="prompt-btn" data-prompt-action="cancel-select">收回</button>';
  } else {
    hint = '先选一张手牌';
  }

  dom.hintText.textContent = hint;
  dom.hintText.classList.toggle('is-danger', Boolean(previewPlay?.cutCells?.length));
  setPrompt(sig, text, actions);
  dom.promptBar.classList.toggle('is-danger', Boolean(previewPlay?.cutCells?.length));
}

/* ------------------------------------------------------------------ */
/* 棋盘快照渲染：压力表票据、实时比分（3D 牌面自身已实时重绘唯一大数字）  */
/* ------------------------------------------------------------------ */

function refreshTally(snapshot = viewState) {
  if (!snapshot) return;
  const live = livePoints(snapshot);
  const bounty = snapshot.pressure ? snapshot.bounty || { red: 0, blue: 0 } : { red: 0, blue: 0 };
  dom.tallyHuman.textContent = String(snapshot.pressure ? (bounty.blue || 0) : live.blue + (bounty.blue || 0));
  dom.tallyAi.textContent = String(snapshot.pressure ? (bounty.red || 0) : live.red + (bounty.red || 0));
  if (dom.tallyFoeName) dom.tallyFoeName.textContent = activePersona?.name || '对手';
}

function refreshWeights() {
  // 3D 实体卡面右缘与底缘已实时重绘大号战术双标，隐藏旧悬浮小胶囊彻底消除新旧数字打架
  for (let cell = 0; cell < 9; cell++) {
    const wrap = overlay.weights[cell];
    if (wrap) wrap.hidden = true;
  }
}

function gaugeRuleHtml(d) {
  return d.weld ? '<span class="gauge-rule">已焊死</span>' : `<span class="gauge-rule">红线 <b>${d.threshold}</b></span>`;
}

function refreshGaugeTickets(stats, { preview = false } = {}) {
  if (!stats) return;
  for (const lid of LINE_IDS) {
    const btn = overlay.gauges[lid];
    const d = stats[lid];
    const card = btn.firstElementChild;
    const prev = gaugePrevTotals[lid];
    const delta = typeof prev === 'number' ? d.total - prev : 0;
    const bump = delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : '';
    const base = currentStats?.[lid];
    const previewDelta = preview && base ? d.total - base.total : 0;
    const thDelta = preview && base ? d.threshold - base.threshold : 0;
    const deltaChip = previewDelta
      ? `<span class="g-delta${d.overloaded ? ' is-danger' : ''}">${previewDelta > 0 ? '+' : '−'}${Math.abs(previewDelta)}</span>`
      : '';
    const thText = d.weld
      ? '焊'
      : thDelta !== 0
        ? `/ ${base.threshold}→${d.threshold}`
        : `/ ${d.threshold}`;
    const thCls = thDelta < 0
      ? ' is-low is-shift'
      : thDelta > 0
        ? ' is-high is-shift'
        : d.threshold > 14
          ? ' is-high'
          : d.threshold < 14
            ? ' is-low'
            : '';
    const fill = Math.max(0, Math.min(1, d.total / Math.max(1, d.threshold)));
    const plainRemain = (state?.variant === 'plain' || state?.variant === 'pressure') ? `<span class="g-rem">${d.total > d.threshold ? '爆!' : `余 ${d.threshold - d.total}`}</span>` : '';
    card.innerHTML =
      `<span class="g-row"><b class="g-name">${d.short}</b><b class="g-total${bump}">${d.total}</b>${deltaChip}<small class="g-th${thCls}">${thText}</small>${plainRemain}</span>` +
      `<span class="g-bar"><i class="g-fill" style="--p:${fill.toFixed(3)}"></i></span>`;
    if (!preview) gaugePrevTotals[lid] = d.total;
    btn.classList.toggle('danger', Boolean(d.overloaded));
    btn.classList.toggle('is-weld', Boolean(d.weld));
    btn.classList.toggle('is-preview', Boolean(preview));
    btn.classList.toggle('is-th-preview', Boolean(thDelta !== 0));
    btn.classList.toggle('is-near', !d.weld && !d.overloaded && d.total >= d.threshold - 3);
  }
  renderPressureStrip(stats);
  if (dom.heatReadout) {
    const pressure = state?.variant === 'pressure';
    dom.heatReadout.hidden = !pressure;
    if (pressure) {
      const heat = Number(state.heat || 0);
      if (dom.heatValue) dom.heatValue.textContent = `锅压 ${heat}`;
      if (dom.heatThreshold) dom.heatThreshold.textContent = `红线 ${Math.max(Number(state.heatFloor || 10), 14 - heat)}`;
    }
  }
  refreshGaugeModes();
}

function renderPressureStrip(stats) {
  if (!dom.pressureStrip || !stats) return;
  dom.pressureStrip.innerHTML = LINE_IDS.map((lid) => {
    const d = stats[lid];
    return `<span class="ps-item${d.overloaded ? ' is-danger' : ''}"><b>${d.short}</b>${d.total}<i>/</i>${d.threshold}</span>`;
  }).join('');
}

function updateBoardZoom() {
  if (!table) return;
  const active = Boolean(selectedCardId) && !busy && Boolean(state) && state.status === 'playing' && state.turn === humanColor && state.phase === 'playing';
  // 落盘时放大整张牌桌；不再只放大牌面内容。
  table.setZoom(active ? 1.25 : 1);
  table.setCardZoom(1);
  const zoomed = active;
  dom.app.classList.toggle('is-board-zoom', zoomed);
  if (dom.pressureStrip) dom.pressureStrip.hidden = !zoomed;
}

function refreshGaugeModes() {
  if (!state) return;
  for (const lid of LINE_IDS) {
    const btn = overlay.gauges[lid];
    const active = Boolean(clampMode);
    btn.classList.toggle('is-clamp-target', active);
    let danger = false;
    if (active && currentStats) {
      const d = currentStats[lid];
      danger = !d.weld && d.total + clampMode.sign > d.threshold;
    }
    btn.classList.toggle('is-clamp-danger', danger);
    const d = currentStats?.[lid];
    let aria = d
      ? `${LINE_META[lid].label}，压力 ${d.total}，红线 ${d.threshold}${d.weld ? '，已焊死' : ''}`
      : LINE_META[lid].label;
    if (active) aria += `。点击使用微调夹 ${clampMode.sign > 0 ? '增加 2 点' : '减少 2 点'}压力`;
    btn.setAttribute('aria-label', aria);
  }
}

function refreshSnapshotDom(snapshot) {
  viewState = snapshot;
  currentStats = computeAllLines(snapshot);
  refreshWeights(snapshot);
  refreshGaugeTickets(currentStats, { preview: false });
  refreshTally(snapshot);
  refreshCellClasses();
  refreshGaugeModes();
}

/* ------------------------------------------------------------------ */
/* 棋盘点击区域的类与无障碍标签                                           */
/* ------------------------------------------------------------------ */

function refreshCellClasses() {
  if (!state) return;
  const myPlaying = state.status === 'playing' && state.turn === humanColor && state.phase === 'playing';
  const canPlace = myPlaying && !busy && Boolean(selectedCardId) && !clampMode;
  for (let cell = 0; cell < 9; cell++) {
    const btn = overlay.cells[cell];
    const inst = viewState?.board[cell];
    const cls = ['cell-hit', inst ? 'occupied' : 'empty'];
    if (!inst && canPlace) cls.push('playable');
    if (previewCutSet.has(cell)) cls.push('preview-cut');
    if (busy) cls.push('is-disabled');
    const tag = previewTags.get(cell);
    const tagEl = btn.querySelector('.cell-tag');
    if (tag && !busy) {
      cls.push('has-tag', 'preview-target');
      if (tagEl) {
        tagEl.textContent = tag.text;
        tagEl.className = `cell-tag ${tag.tone}`.trim();
      }
    } else if (tagEl) {
      tagEl.textContent = '';
      tagEl.className = 'cell-tag';
    }
    btn.className = cls.join(' ');

    let label = `${cellLabel(cell)}，`;
    if (inst) {
      if (inst.blank) label += inst.ember ? '余烬牌，压力 0，终局 3 分，无法再落子' : `${Number(inst.row) > 0 ? '死灰废纸' : '空白废纸'}，终局 0 分，无法再落子`;
      else label += `${colorName(inst.owner)}的 ${getCard(inst.cardId).name}`;
    } else {
      label += canPlace ? '空槽，点击落子' : '空槽';
    }
    btn.setAttribute('aria-label', label);
  }
  updateBoardZoom();
}

/* ------------------------------------------------------------------ */
/* 手牌渲染                                                              */
/* ------------------------------------------------------------------ */

function renderHand(snapshot = state) {
  hoveredHandId = null;
  if (!snapshot) {
    dom.handCards.innerHTML = '';
    return;
  }
  const ids = snapshot.hands[humanColor] || [];
  const cards = ids
    .map((id, i) => {
      const c = getCard(id);
      return (
        `<button type="button" class="hand-card${c.plain ? ' is-white-card' : ''}" data-card-id="${id}" aria-pressed="false" ` +
        `aria-label="手牌 ${i + 1}：${esc(c.name)}，横 ${c.row} / 纵 ${c.col}。按数字键 ${i + 1} 选中">` +
        `<img src="cards/${id}.svg" alt="${esc(c.name)} 卡面" draggable="false" /><span class="hand-key">${i + 1}</span></button>`
      );
    })
    .join('');
  const deckLeft = snapshot.decks?.[humanColor]?.length ?? 0;
  const deck = `<div class="hand-deck" aria-label="牌库剩余 ${deckLeft} 张">` +
    `<img src="cards/back.svg" alt="" draggable="false" />` +
    `<span class="hand-deck-count">牌库 ${deckLeft}</span></div>`;
  dom.handCards.innerHTML = cards + deck;
  refreshHandState();
}

/* ------------------------------------------------------------------ */
/* Tooltip                                                              */
/* ------------------------------------------------------------------ */

function positionTooltip(x, y) {
  if (dom.tooltip.hidden) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tw = dom.tooltip.offsetWidth || 280;
  const th = dom.tooltip.offsetHeight || 200;
  let left = x + 18;
  let top = y + 16;
  if (left + tw > vw - 12) left = x - tw - 16;
  if (top + th > vh - 12) top = y - th - 14;
  left = Math.max(10, Math.min(vw - tw - 10, left));
  top = Math.max(10, Math.min(vh - th - 10, top));
  dom.tooltip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}

function showTooltip(html, evt = null, zoom = false) {
  if (evt && Number.isFinite(evt.clientX)) lastPointer = { x: evt.clientX, y: evt.clientY };
  clearTimeout(tooltipHideTimer);
  dom.tooltip.classList.toggle('is-card-zoom', Boolean(zoom));
  dom.tooltip.innerHTML = html;
  dom.tooltip.hidden = false;
  positionTooltip(lastPointer.x, lastPointer.y);
  requestAnimationFrame(() => dom.tooltip.classList.add('is-visible'));
}

function hideTooltip() {
  clearTimeout(tooltipHideTimer);
  dom.tooltip.classList.remove('is-visible');
  tooltipHideTimer = setTimeout(() => {
    dom.tooltip.hidden = true;
  }, 150);
}

function anchorTooltipAtElement(el) {
  const r = el.getBoundingClientRect();
  lastPointer = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  positionTooltip(lastPointer.x, lastPointer.y);
}

function portSymbols(ports) {
  return PORT_ORDER.filter((d) => ports.includes(d)).map((d) => PORT_SYMBOL[d]).join(' ') || '—';
}

function cardTooltipHtml(cardId, { cell = null, inst = null, snapshot = null } = {}) {
  const c = getCard(cardId);
  const action = BOILER_ACTIONS[c.action] || BOILER_ACTIONS.none;
  if (inst?.blank) {
    if (inst.ember) {
      return (
        `<div class="tt-head"><h4 class="tt-name">余烬 · ${esc(c.name)}</h4><span class="tt-rarity">0 压 · 3 分</span></div>` +
        `<div class="tt-stats"><span>压力 <b>0</b></span><span>终局 <b>3</b> 分</span><span>仍归 ${inst.owner === 'blue' ? '玩家' : '电脑'}</span></div>` +
        `<p class="tt-effect">克莱普西被裁后没有变成 0 分废纸：压力归 0，终局仍计 3 分。它占住的格子不能再落子。</p>`
      );
    }
    const ash = Number(inst.row) || 0;
    const dead = ash > 0;
    return (
      `<div class="tt-head"><h4 class="tt-name">${dead ? '死灰废纸' : '空白废纸'}</h4><span class="tt-rarity">${dead ? `${ash} / ${ash}` : '0 / 0'}</span></div>` +
      `<div class="tt-stats"><span>横行残压 <b>${ash}</b></span><span>纵列残压 <b>${ash}</b></span><span>终局 <b>0</b> 分</span></div>` +
      `<p class="tt-effect">${dead ? '死灰仍占据格位，不能再落子；向所在行/列各施加残压，不受拨向、校码与溅射影响。' : '空白废纸仍占据格位，不能再落子；本局没有死灰残压。'}</p>` +
      `<p class="tt-flavor">“烧尽的纸，也会压住管道。”</p>`
    );
  }
  const mag = c.verb === 'rotate' ? '横⇄纵' : c.verb === 'none' ? '—' : c.verb === 'value' ? `牌 ${signed(c.n)}` : `限 ${signed(c.n)}`;
  if (c.plain && Number.isFinite(c.value)) {
    const ownerText = inst?.neutral ? '镇盘 · 无主' : inst?.owner === 'red' ? '电脑' : inst?.owner === 'blue' ? '玩家' : '素版';
    return (
      `<div class="tt-head"><h4 class="tt-name">${esc(c.name)}</h4><span class="tt-rarity">${ownerText}</span></div>` +
      `<div class="tt-stats"><span>单数字 <b>${c.value}</b></span><span>${c.trait ? c.traitLabel : '普通素牌'}</span><span>终局 <b>${c.trait === 'gem' ? c.value * 2 : c.value}</b> 分</span></div>` +
      `<p class="tt-effect">${c.trait ? esc(c.effect) : '素版：落子后只做行/列求和；任一线 &gt; 14，就裁掉该线当前最大的存活牌。'}</p>` +
      `<p class="tt-flavor">“大字一张，够看，也够赌。”</p>`
    );
  }
  if (c.plain) {
    return (
      `<div class="tt-head"><h4 class="tt-name">${esc(c.name)}</h4><span class="tt-rarity">白牌试验</span></div>` +
      `<div class="tt-stats"><span>横→ <b>${c.row}</b></span><span>↓纵 <b>${c.col}</b></span><span>没有动词</span></div>` +
      `<p class="tt-effect">白牌只有两个数字：右缘横标加横行，底缘纵标加纵列。可以被拨向互换。</p>`
    );
  }
  const rv = inst && snapshot ? cardValueInLine(snapshot, cell, inst, `r${cellRow(cell)}`) : c.row;
  const cv = inst && snapshot ? cardValueInLine(snapshot, cell, inst, `c${cellCol(cell)}`) : c.col;
  const hwName = c.verb === 'valve' ? '导压管' : '喷嘴';
  let cellLine = '';
  if (inst && snapshot) {
    if (inst.blank) {
      cellLine = `<div class="tt-line">此格现在是【空白废纸】· 0 点 · 仍占据格位，不能再落子。</div>`;
    } else {
      const scoreVal = snapshot.scoreMode === 'min' ? Math.min(rv, cv) : Math.max(rv, cv);
      cellLine = `<div class="tt-line">${cellLabel(cell)} 实时读数 · 横→ <b>${rv}</b> · ↓纵 <b>${cv}</b> · 主计分 <b>${scoreVal}</b></div>`;
    }
  }
  return (
    `<div class="tt-head"><h4 class="tt-name">${esc(c.name)}</h4><span class="tt-rarity ${c.rarityKey}">${esc(c.rarity)} · No.${c.id}</span></div>` +
    `<div class="tt-stats"><span>基础横→ <b>${c.row}</b></span><span>基础↓纵 <b>${c.col}</b></span><span>动词 <b>${esc(action.label)}</b> ${esc(mag)}</span><span>${hwName} <b>${portSymbols(c.ports)}</b></span></div>` +
    `<p class="tt-effect">${esc(c.effect)}</p>` +
    `<p class="tt-flavor">“${esc(c.flavor)}”</p>` +
    cellLine
  );
}

function cardZoomHtml(cardId, ctx = {}) {
  return (
    `<div class="zoom-wrap"><div class="zoom-art"><img src="cards/${cardId}.svg" alt="" draggable="false"></div>` +
    `<div class="zoom-text">${cardTooltipHtml(cardId, ctx)}</div></div>`
  );
}

function lineTooltipHtml(lid, snapshot = viewState) {
  if (!snapshot) return '';
  const d = computeLineData(snapshot, lid);
  if (snapshot.variant === 'plain' || snapshot.variant === 'pressure') {
    const remain = d.threshold - d.total;
    return (
      `<div class="tt-head"><h4 class="tt-name">${LINE_META[lid].label}</h4><span class="tt-rarity">气压表</span></div>` +
      `<div class="tt-stats"><span>当前 <b>${d.total}</b></span><span>阈值 <b>${d.threshold}</b></span><span>${d.overloaded ? '<b>爆!</b>' : `余 <b>${remain}</b>`}</span></div>` +
      `<p class="tt-effect">${d.overloaded ? '这条线已达到红线：裁掉当前最大的存活牌。' : `还差 ${remain} 点爆线；只做加法，没有动词。`}</p>`
    );
  }
  const bits = [`红 <span class="tt-red">${d.red}</span>`, `蓝 <span class="tt-blue">${d.blue}</span>`];
  if (d.ash) bits.push(`死灰残压 <b>${d.ash}</b>`);
  const status = d.overloaded
    ? `<b>当前超压 +${d.overage}</b>：需要继续裁剪。`
    : `当前安全，距红线还差 ${Math.max(0, d.threshold - d.total)} 点。`;
  return (
    `<div class="tt-head"><h4 class="tt-name">${LINE_META[lid].label}</h4><span class="tt-rarity">压力表</span></div>` +
    `<div class="tt-stats">${bits.map((b) => `<span>${b}</span>`).join('')}<span>Σ 总压力 <b>${d.total}</b> / 红线 <b>${d.threshold}</b></span></div>` +
    `<p class="tt-effect">${status}</p>` +
    `<div class="tt-line">若压力 <b>&gt;</b> 红线：当场裁剪该线当前轴值最高的存活牌；并列最高者全部裁剪。</div>`
  );
}

/* ------------------------------------------------------------------ */
/* 预览：落子 3D 管线预演 / 铜夹预演                                     */
/* ------------------------------------------------------------------ */

function compareCutCells(preState, postState) {
  const out = [];
  for (let c = 0; c < 9; c++) {
    const before = preState.board[c];
    const after = postState.board[c];
    // 新落下的牌如果当场被裁，preState 里没有它；也必须算进预演裁剪。
    if ((after && after.blank) || (!after && before)) {
      if (!before || !before.blank) out.push(c);
    }
  }
  return out;
}

/** 把预演出的落子异能事件，翻译成棋盘上的前后变化短标签。 */
function buildPreviewTags(events = []) {
  const tags = new Map();
  const put = (cell, text, tone) => {
    if (!Number.isInteger(cell) || cell < 0) return;
    const prev = tags.get(cell);
    if (prev) {
      if (prev.text.includes(text)) return;
      prev.text += ` · ${text}`;
      if (tone) prev.tone = tone;
    } else {
      tags.set(cell, { text, tone: tone || '' });
    }
  };
  const splashCount = new Map();
  for (const ev of events) {
    if (ev.type === 'splash') {
      splashCount.set(ev.targetCell, (splashCount.get(ev.targetCell) || 0) + 1);
      continue;
    }
    switch (ev.type) {
      case 'inject': {
        const amt = Math.abs(ev.amount ?? 2);
        const afterStr = ev.after ? ` →${ev.after.row} ↓${ev.after.col}` : '';
        put(ev.targetCell, `+${amt}${afterStr}`, 'is-up');
        break;
      }
      case 'steal': {
        const amt = Math.abs(ev.amount ?? 2);
        const afterStr = ev.after ? ` →${ev.after.row} ↓${ev.after.col}` : '';
        put(ev.targetCell, `−${amt}${afterStr}`, 'is-down');
        break;
      }
      case 'rotate': {
        const afterStr = ev.after ? ` →${ev.after.row} ↓${ev.after.col}` : '';
        put(ev.targetCell, `⇄${afterStr}`, 'is-mark');
        break;
      }
      default:
        break;
    }
  }
  for (const [cell, n] of splashCount) put(cell, `溅射 +${n}/+${n}`, 'is-up');
  return tags;
}

function applyPreviewVisuals() {
  const pv = previewPlay || previewClamp;
  if (!pv) {
    table.clearGhost();
    table.clearPortPreview();
    table.restoreGauges();
    previewCutSet.clear();
    previewTags = new Map();
    refreshGaugeTickets(currentStats, { preview: false });
    refreshCellClasses();
    refreshGaugeModes();
    return;
  }
  const stats = computeAllLines(pv.state);
  previewCutSet = new Set(pv.cutCells || []);
  previewTags = previewPlay ? buildPreviewTags(previewPlay.events) : new Map();
  if (previewPlay && previewPlay.cutCells.includes(previewPlay.cell)) {
    previewTags.set(previewPlay.cell, { text: '落子即裁', tone: 'is-down' });
  }
  if (previewPlay?.values && !state.plain && !previewPlay.cutCells.includes(previewPlay.cell)) {
    const { rv, cv } = previewPlay.values;
    previewTags.set(previewPlay.cell, {
      text: `→${rv} ↓${cv}`,
      tone: 'is-axis is-split',
    });
  }
  if (previewPlay?.cutCells.includes(previewPlay.cell)) {
    previewTags.set(previewPlay.cell, { text: '落子即裁', tone: 'is-down' });
  }
  if (previewPlay) {
    table.showPortPreview(previewPlay.cell, previewPlay.cardId, state, previewPlay);
  }
  table.setGaugeData(stats);
  refreshGaugeTickets(stats, { preview: true });
  refreshCellClasses();
  refreshGaugeModes();
}

function clearPreviews() {
  previewPlay = null;
  previewClamp = null;
  previewCutSet = new Set();
  previewTags = new Map();
  if (table) {
    table.clearGhost();
    table.clearPortPreview();
    table.restoreGauges();
  }
  if (currentStats) refreshGaugeTickets(currentStats, { preview: false });
  refreshCellClasses();
  refreshGaugeModes();
  refreshGuidance();
}

function clearAllModes() {
  selectedCardId = null;
  selectedRotation = 0;
  clampMode = null;
  hoverCell = null;
  clearPreviews();
  hideTooltip();
  updateBoardZoom();
}

function setPlayPreview(cardId, cell) {
  if (busy || !state || state.status !== 'playing' || state.turn !== humanColor) return;
  let res;
  try {
    res = playCard(state, { cardId, cell });
  } catch (err) {
    return;
  }
  const cutCells = compareCutCells(state, res.state);
  const events = (res.events || []).filter((e) => e.type !== 'cut' && e.type !== 'burst');
  const bursts = (res.events || []).filter((e) => e.type === 'burst');
  const cutInfo = (res.events || []).filter((e) => e.type === 'cut');
  const placed = res.state.board[cell];
  const values = placed
    ? {
        rv: cardValueInLine(res.state, cell, placed, `r${cellRow(cell)}`),
        cv: cardValueInLine(res.state, cell, placed, `c${cellCol(cell)}`),
      }
    : null;
  const sameGhost = previewPlay && previewPlay.cardId === cardId && previewPlay.cell === cell && table && table.ghost;
  if (!sameGhost) table.showGhost(cardId, cell, state.scoreMode);
  previewPlay = { cardId, cell, state: res.state, cutCells, cutInfo, bursts, events, values };
  previewClamp = null;
  applyPreviewVisuals();
  refreshGuidance();
}

function setClampPreview(lid) {
  if (!clampMode || busy || !state || state.turn !== humanColor) return;
  let res;
  try {
    res = applyClamp(state, lid, clampMode.sign, { trace: false });
  } catch (err) {
    return;
  }
  const cutCells = compareCutCells(state, res.state);
  previewClamp = { line: lid, sign: clampMode.sign, state: res.state, cutCells };
  previewPlay = null;
  table.clearGhost();
  table.clearPortPreview();
  applyPreviewVisuals();
}

/* ------------------------------------------------------------------ */
/* 鼠标 / 聚焦交互：棋盘、手牌、压力表                                   */
/* ------------------------------------------------------------------ */

function onCellEnter(cell) {
  hoverCell = cell;
  if (!state || busy) return;
  // 终局前的最后拨夹窗口：别再让悬停特写盖住提示条。
  if (state.phase === 'postPlay') return;
  const inst = viewState?.board[cell];
  if (clampMode) {
    return;
  }
  if (selectedCardId) {
    if (!inst) {
      setPlayPreview(selectedCardId, cell);
    } else {
      clearPreviews();
      showTooltip(cardZoomHtml(inst.cardId, { cell, inst, snapshot: viewState }), lastPointer, true);
    }
    return;
  }
  if (inst) showTooltip(cardZoomHtml(inst.cardId, { cell, inst, snapshot: viewState }), lastPointer, true);
}

function onCellLeave(cell) {
  if (hoverCell === cell) hoverCell = null;
  if (!busy) {
    clearPreviews();
    hideTooltip();
  }
}

function onCellFocus(cell) {
  if (!state) return;
  if (state.phase === 'postPlay') return;
  const inst = viewState?.board[cell];
  if (inst) {
    showTooltip(cardZoomHtml(inst.cardId, { cell, inst, snapshot: viewState }), null, true);
    anchorTooltipAtElement(overlay.cells[cell]);
  }
  else if (!busy && selectedCardId && !clampMode) setPlayPreview(selectedCardId, cell);
}

function onCellBlur(cell) {
  if (hoverCell === cell) hoverCell = null;
  if (!busy) {
    clearPreviews();
    hideTooltip();
  }
}

function onGaugeEnter(lid) {
  if (!state || busy) return;
  let html = lineTooltipHtml(lid);
  if (clampMode) {
    setClampPreview(lid);
    if (previewClamp) {
      const cuts = previewClamp.cutCells.map((c) => cellLabel(c));
      const d = currentStats[lid];
      const base = d ? d.total : 0;
      html += `<div class="tt-line">落夹后：Σ <b>${base + clampMode.sign}</b>${cuts.length ? `；将当场裁掉 <b>${cuts.join('、')}</b>` : '；不会当场裁剪'}</div>`;
    }
  }
  showTooltip(html, lastPointer);
}

function onGaugeLeave(lid) {
  if (clampMode) clearPreviews();
  hideTooltip();
}

function onGaugeFocus(lid) {
  if (!state || busy) return;
  showTooltip(lineTooltipHtml(lid));
  anchorTooltipAtElement(overlay.gauges[lid]);
}

function onGaugeBlur(lid) {
  if (clampMode) clearPreviews();
  hideTooltip();
}

function onGaugeClick(lid) {
  sfx.ensure();
  if (busy) return;
  if (clampMode) {
    humanUseClamp(lid, clampMode.sign);
    return;
  }
  if (state && state.clamp.available && state.clamp.owner === humanColor && state.turn === humanColor) {
    // clicking a gauge without selecting a sign is a gentle nudge, not an accidental clamp
    if (state.phase === 'playing' || state.phase === 'postPlay') {
      toast('先从左侧面板（或提示条）选 +2 增压 / −2 泄压，再点压力表。');
    }
    return;
  }
  // 非可用状态：仅提示
  if (state && state.status === 'playing') toast('黄铜微调夹属于后手蓝方，整局只能拨动一次。');
}

function onCellClick(cell) {
  sfx.ensure();
  if (busy) return;
  if (clampMode) {
    toast('现在正在拨动微调夹，请点击一块压力表，或按 Esc 取消。');
    return;
  }
  if (!state || state.status !== 'playing') return;
  if (state.turn !== humanColor) {
    toast(`${activePersona.name}正在推演，请稍候。`);
    return;
  }
  if (state.phase !== 'playing') {
    toast('终局前最后拨夹机会：用夹，或点“直接结算”。');
    return;
  }
  if (!selectedCardId) {
    if (!state.board[cell]) toast('先从下方手牌里选一张风物，再落入空槽。');
    return;
  }
  if (state.board[cell]) {
    toast('这个格子已经有牌了。空白废纸也会一直占着格子。');
    return;
  }
  // 零二次点选：端口已经焊在牌的四边，落子即按端口方向结算。
  humanPlay({ cardId: selectedCardId, cell });
}

/* ------------------------------------------------------------------ */
/* 手牌点击 / 悬停                                                       */
/* ------------------------------------------------------------------ */

function selectHandCard(cardId) {
  if (busy || !state || state.status !== 'playing' || state.turn !== humanColor || state.phase !== 'playing' || clampMode) return;
  if (selectedCardId === cardId) {
    selectedCardId = null;
    selectedRotation = 0;
    clearPreviews();
    sfx.turn();
    renderHand(state);
    updateChrome();
    return;
  }
  selectedCardId = cardId;
  selectedRotation = 0;
  clearPreviews();
  hideTooltip();
  sfx.select();
  renderHand(state);
  updateChrome();
  refreshCellClasses();
}

function deselectCard() {
  if (!selectedCardId) return;
  selectedCardId = null;
  selectedRotation = 0;
  clearPreviews();
  hideTooltip();
  sfx.turn();
  renderHand(state);
  updateChrome();
  refreshCellClasses();
}

function bindHandEvents() {
  dom.handCards.addEventListener('click', (e) => {
    const btn = e.target.closest('.hand-card');
    if (!btn || btn.disabled) return;
    selectHandCard(btn.dataset.cardId);
  });
  dom.handCards.addEventListener('pointerover', (e) => {
    const btn = e.target.closest('.hand-card');
    if (!btn) return;
    if (hoveredHandId === btn.dataset.cardId) return;
    hoveredHandId = btn.dataset.cardId;
    showTooltip(cardZoomHtml(btn.dataset.cardId), e, true);
  });
  dom.handCards.addEventListener('pointerout', (e) => {
    const btn = e.target.closest('.hand-card');
    if (!btn) return;
    const to = e.relatedTarget?.closest?.('.hand-card');
    if (to) return;
    hoveredHandId = null;
    hideTooltip();
  });
}

/* ------------------------------------------------------------------ */
/* 模式：微调夹                                                         */
/* ------------------------------------------------------------------ */

function beginClampMode(sign, origin = 'playing') {
  if (busy || !state || state.status !== 'playing' || state.turn !== humanColor) return;
  if (!state.clamp.available || state.clamp.owner !== humanColor) {
    toast('黄铜微调夹属于后手蓝方。');
    return;
  }
  const effectiveOrigin = state.phase === 'postPlay' ? 'postPlay' : 'playing';
  if (origin === 'postPlay' && effectiveOrigin !== 'postPlay') return;
  if (effectiveOrigin === 'playing' && state.phase !== 'playing') return;
  if (clampMode && clampMode.sign === sign) {
    cancelClampMode();
    return;
  }
  sfx.ensure();
  hideTooltip();
  clearPreviews();
  selectedCardId = null;
  clampMode = { sign, origin: effectiveOrigin };
  sfx.select();
  renderHand(state);
  updateChrome();
  refreshCellClasses();
  refreshGaugeModes();
}

function cancelClampMode() {
  if (!clampMode) return;
  clampMode = null;
  clearPreviews();
  sfx.turn();
  updateChrome();
  refreshCellClasses();
  refreshGaugeModes();
}

/* ------------------------------------------------------------------ */
/* 演出：快照更新、事件、日志、音效                                       */
/* ------------------------------------------------------------------ */

async function waitAnimation(ms, ep) {
  await sleep(ms);
  return ep === actionEpoch;
}

function appendStepLogs(step, actor) {
  if (!step.events || step.events.length === 0) return;
  let tone = toneOf(actor);
  if (step.kind === 'burst') tone = 'danger';
  else if (step.kind === 'weld') tone = 'teal';
  else if (step.kind === 'clamp') tone = step.events[0].value > 0 ? 'danger' : 'teal';
  const lines = describeEvents(step.state, step.events);
  for (const text of lines) addLog(tone, text, step.state.turnNo || 1);
}

function applyEventSfx(events = []) {
  for (const ev of events) sfx.event(ev.type);
}

function spawnEventFloats(step) {
  if (!table || !step.events) return;
  for (const ev of step.events) {
    switch (ev.type) {
      case 'inject':
        spawnFloatAtCell(`牌 +${Math.abs(ev.amount ?? 2)}`, ev.targetCell, '');
        break;
      case 'steal':
        spawnFloatAtCell(`牌 −${Math.abs(ev.amount ?? 2)}`, ev.targetCell, 'teal');
        break;
      case 'alarm':
        spawnFloatAtGauge(
          `红线 ${ev.value >= 0 ? '+' : '−'}${Math.abs(ev.value)} (${ev.after})`,
          ev.line,
          ev.value >= 0 ? 'teal' : 'danger',
        );
        break;
      case 'splash':
        spawnFloatAtCell('溅射 +1/+1', ev.targetCell, '', -14);
        break;
      case 'rotate':
        spawnFloatAtCell(
          ev.after ? `横⇄纵 →${ev.after.row} ↓${ev.after.col}` : '横⇄纵',
          ev.targetCell,
          'teal',
        );
        break;
      case 'weld':
        for (const lid of ev.lines) spawnFloatAtGauge('❖ 已焊死', lid, 'teal');
        break;
      case 'clamp':
        spawnFloatAtGauge(ev.value > 0 ? '+2 增压' : '−2 泄压', ev.line, ev.value > 0 ? 'danger' : 'teal');
        break;
      case 'burst': {
        for (const cell of ev.cutCells || []) spawnFloatAtCell('过载裁剪', cell, 'danger', -8);
        break;
      }
      default:
        break;
    }
  }
}

async function applySnapshotToBoard(snapshot, { entryCell = null, animate = true } = {}) {
  viewState = snapshot;
  currentStats = computeAllLines(snapshot);
  if (entryCell != null) await table.syncBoard(snapshot, { entryCell, animate });
  else {
    await table.syncBoard(snapshot, { animate });
  }
  refreshWeights(snapshot);
  refreshGaugeTickets(currentStats, { preview: false });
  refreshTally(snapshot);
  refreshCellClasses();
  refreshGaugeModes();
}

/** 落子三拍物理演出：第一拍落槽蓄压 → 第二拍物理传动形变/飞牌换标 → 第三拍推针检压与过载爆表 */
async function animateSteps(steps, ep, actor) {
  for (const step of steps) {
    if (ep !== actionEpoch) return false;
    if (step.kind === 'place') {
      // 第一拍：落格咬合 + 端口蓄压点亮
      await table.syncBoard(step.state, { entryCell: step.cell, animate: true });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshCellClasses();
      refreshGaugeModes();
      if (!(await waitAnimation(60, ep))) return false;
    } else if (step.kind === 'onPlay') {
      // 第二拍：先播放物理传动（射流涨缩 / 3D 飞牌换标 / 整线导压扫红线），到位瞬间再把全局状态与指针推到位
      const playedInst = step.state.board[step.cell];
      const playedCard = playedInst ? getCard(playedInst.cardId) : null;
      const act = playedCard ? BOILER_ACTIONS[playedCard.action] : null;
      appendStepLogs(step, actor);
      if (step.events.length > 0) {
        applyEventSfx(step.events);
        spawnEventFloats(step);
        if (act && playedCard.verb !== 'none') {
          const mag =
            playedCard.verb === 'rotate'
              ? '横⇄纵'
              : playedCard.verb === 'value'
                ? `牌 ${signed(playedCard.n)}`
                : `限 ${signed(playedCard.n)}`;
          const cool = playedCard.verb === 'rotate' || (playedCard.verb === 'valve' && playedCard.n > 0);
          showBanner(`${act.en} · ON PLAY`, `${act.glyph} ${act.label} · ${mag}`, cool ? 'tone-teal' : 'tone-danger');
          triggerFlash(cool ? 'teal' : 'warm');
        }
      }
      await table.playVerbTransmission(step.cell, playedCard, step.events, step.state);
      if (ep !== actionEpoch) return false;
      await table.syncBoard(step.state, { animate: false });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshCellClasses();
      refreshGaugeModes();
      if (step.events.length > 0 && !(await waitAnimation(70, ep))) return false;
    } else if (step.kind === 'weld') {
      await table.syncBoard(step.state, { animate: true });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshGaugeModes();
      appendStepLogs(step, actor);
      sfx.weld();
      spawnEventFloats(step);
      showBanner('PRESSURE SEALED', '压力表焊死', 'tone-teal');
      triggerFlash('teal');
      await table.playEvents(step.events);
      if (ep !== actionEpoch) return false;
      if (!(await waitAnimation(140, ep))) return false;
    } else if (step.kind === 'burst') {
      // 第三拍：过载红线爆表裁剪与死灰十字溅射
      const ev = step.events[0];
      appendStepLogs(step, actor);
      spawnEventFloats(step);
      sfx.burst();
      showBanner('4:44 · OVERLOAD CLIP', '过载裁剪', 'tone-danger');
      triggerFlash('warm');
      await table.chargeBurst(ev);
      if (ep !== actionEpoch) return false;
      await table.syncBoard(step.state, { animate: true });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshCellClasses();
      refreshGaugeModes();
      await table.releaseBurst(ev);
      if (ep !== actionEpoch) return false;
      if (ev.splashed?.length) table.playSplash(ev.splashed);
      if (ev.cutCells?.length) sfx.cut();
      if (!(await waitAnimation(180, ep))) return false;
    } else if (step.kind === 'clamp') {
      await table.syncBoard(step.state, { animate: true });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshGaugeModes();
      const ev = step.events[0];
      appendStepLogs(step, actor);
      sfx.clamp();
      spawnEventFloats(step);
      showBanner('BRASS CALIPER', `${LINE_META[step.line].short} ${ev.value > 0 ? '+2 · 增压' : '−2 · 泄压'}`, ev.value > 0 ? 'tone-danger' : 'tone-teal');
      triggerFlash(ev.value > 0 ? 'warm' : 'teal');
      await table.playEvents(step.events);
      if (ep !== actionEpoch) return false;
      if (!(await waitAnimation(140, ep))) return false;
    }
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* 状态提交与回合流转                                                     */
/* ------------------------------------------------------------------ */

async function commitState(newState, ep) {
  if (ep !== actionEpoch) return false;
  state = newState;
  viewState = state;
  selectedCardId = null;
  selectedRotation = 0;
  clampMode = null;
  hideTooltip();
  previewPlay = null;
  previewClamp = null;
  previewCutSet = new Set();
  previewTags = new Map();
  if (table) {
    table.clearGhost();
    table.clearPortPreview();
  }
  await table.syncBoard(state, { animate: false });
  if (ep !== actionEpoch) return false;
  currentStats = computeAllLines(state);
  refreshSnapshotDom(state);
  renderHand(state);
  updateChrome();
  refreshGuidance();
  return true;
}

function aiTone() {
  return toneOf(aiColor);
}

function aiLabel(actor) {
  return actor === 'red' ? '红方' : '蓝方';
}

async function presentResult(ep) {
  if (ep !== actionEpoch) return;
  busy = true;
  updateChrome();
  refreshGuidance();
  hideTooltip();
  await sleep(560);
  if (ep !== actionEpoch) return;

  const r = state.result;
  if (r.winner === humanColor) sfx.win();
  else if (r.winner === 'draw') sfx.draw();
  else sfx.lose();

  renderResultPane();
  dom.screenResult.hidden = false;
  dom.resultPane.scrollTop = 0;
  busy = false;
  updateChrome();
  refreshGuidance();
  lastFocusedBeforeOverlay = null;
  setTimeout(() => {
    const btn = $('[data-result-action="again"]', dom.resultPane);
    btn?.focus({ preventScroll: true });
    dom.resultPane.scrollTop = 0;
  }, 80);
}

async function advanceAfterAction(ep) {
  if (ep !== actionEpoch || !state) return;
  if (state.status === 'finished') {
    await presentResult(ep);
    return;
  }
  if (state.turn === aiColor) {
    busy = true;
    updateChrome();
    refreshGuidance();
    refreshHandState();
    await runAITurnLoop(ep);
    return;
  }
  busy = false;
  updateChrome();
  refreshGuidance();
  refreshCellClasses();
}

async function runAITurnLoop(ep) {
  if (ep !== actionEpoch) return;
  while (ep === actionEpoch && state && state.status === 'playing' && state.turn === aiColor) {
    busy = true;
    selectedCardId = null;
    clampMode = null;
    updateChrome();
    refreshGuidance();
    refreshHandState();
    const delay = state.phase === 'postPlay' ? 440 : 760;
    await sleep(delay);
    if (ep !== actionEpoch) return;

    let action = null;
    try {
      action = aiNextAction(state, aiColor);
    } catch (err) {
      console.error('AI 决策失败', err);
      action = null;
    }
    if (!action) {
      console.error('AI 没有返回动作', { phase: state.phase, turn: state.turn });
      if (state.phase === 'postPlay') action = { type: 'pass' };
      else {
        // 极端的无牌可下情形：直接把回合交还，避免界面卡死。
        busy = false;
        updateChrome();
        refreshGuidance();
        return;
      }
    }

    if (action.type === 'pass') {
      sfx.turn();
      addLog('gold', `${activePersona.name}收好手牌，结束了回合。`, state.turnNo);
      const ns = passTurn(state);
      if (!(await commitState(ns, ep))) return;
      continue;
    }

    busy = true;
    let res = null;
    try {
      if (action.type === 'play') {
        const c = getCard(action.cardId);
        res = playCard(state, action);
        addLog(aiTone(), `${activePersona.name} 落子 ${cellLabel(action.cell)} ·【${c.name}】`, state.turnNo);
        sfx.place();
        const lines = activePersona.playLines;
        showPersonaLine(lines[(state.turnNo + action.cell) % lines.length], 2500);
      } else if (action.type === 'clamp') {
        res = applyClamp(state, action.line, action.sign);
        showPersonaLine(activePersona.clampLine, 2600);
      } else {
        throw new Error(`未知 AI 动作：${action.type}`);
      }
    } catch (err) {
      console.error('AI 动作执行失败', err);
      toast(`${activePersona.name}这一手失算了，回合交还给你。`);
      let ns;
      try {
        ns = state.phase === 'postPlay' ? passTurn(state) : state;
      } catch {
        ns = state;
      }
      await commitState(ns, ep);
      break;
    }

    if (!(await animateSteps(res.steps, ep, aiColor))) return;
    if (!(await commitState(res.state, ep))) return;
  }
  if (ep !== actionEpoch) return;
  if (!state) return;
  if (state.status === 'finished') {
    await presentResult(ep);
    return;
  }
  busy = false;
  updateChrome();
  refreshGuidance();
  refreshCellClasses();
}

/* ------------------------------------------------------------------ */
/* 人类动作：落子 / 用夹 / 结束回合                                      */
/* ------------------------------------------------------------------ */

function guardHumanTurn(expectedPhase = null) {
  if (busy) return false;
  if (!state || state.status !== 'playing' || state.turn !== humanColor) return false;
  if (expectedPhase && state.phase !== expectedPhase) return false;
  return true;
}

async function humanPlay(action) {
  if (!guardHumanTurn('playing')) return;
  if (!selectedCardId && action.cardId !== selectedCardId) {
    // 只允许从当前手牌里落子；此处不做信任假设
  }
  if (state.hands[humanColor].indexOf(action.cardId) < 0) return;
  sfx.ensure();
  const ep = actionEpoch;
  const actor = humanColor;
  const actionTurnNo = state.turnNo;
  const card = getCard(action.cardId);
  busy = true;
  selectedCardId = null;
  clampMode = null;
  clearPreviews();
  hideTooltip();
  try {
    renderHand(state);
    const leaving = dom.handCards.querySelector(`.hand-card[data-card-id="${action.cardId}"]`);
    leaving?.classList.add('is-leaving');
  } catch {
    /* DOM 里找不到要离开的牌也不影响引擎结算 */
  }
  updateChrome();
  refreshGuidance();

  let res;
  try {
    res = playCard(state, action);
  } catch (err) {
    console.error(err);
    busy = false;
    renderHand(state);
    updateChrome();
    refreshGuidance();
    refreshCellClasses();
    toast(`这一手不合规则：${err.message}`);
    return;
  }
  addLog(toneOf(actor), `你在 ${cellLabel(action.cell)} 落下【${card.name}】。`, actionTurnNo);
  sfx.place();

  const ok = await animateSteps(res.steps, ep, actor);
  if (!ok || ep !== actionEpoch) return;
  if (!(await commitState(res.state, ep))) return;
  await advanceAfterAction(ep);
}

async function humanUseClamp(lid, sign) {
  if (!guardHumanTurn()) return;
  if (!state.clamp.available || state.clamp.owner !== humanColor) return;
  if (sign !== 2 && sign !== -2) return;
  sfx.ensure();
  const ep = actionEpoch;
  const wasPostPlay = state.phase === 'postPlay';
  busy = true;
  clampMode = null;
  selectedCardId = null;
  clearPreviews();
  hideTooltip();
  updateChrome();
  refreshGuidance();

  let res;
  try {
    res = applyClamp(state, lid, sign);
  } catch (err) {
    console.error(err);
    busy = false;
    updateChrome();
    refreshGuidance();
    refreshCellClasses();
    toast(`微调夹没能拨动：${err.message}`);
    return;
  }
  const ok = await animateSteps(res.steps, ep, humanColor);
  if (!ok || ep !== actionEpoch) return;
  if (!(await commitState(res.state, ep))) return;

  if (wasPostPlay && state.status === 'playing' && state.phase === 'postPlay') {
    sfx.turn();
    addLog('gold', '铜夹拨定，终局前的最后一手交还对手。', state.turnNo);
    const ns = passTurn(state);
    if (!(await commitState(ns, ep))) return;
  }
  await advanceAfterAction(ep);
}

async function humanEndTurn() {
  if (!guardHumanTurn('postPlay')) return;
  sfx.ensure();
  const ep = actionEpoch;
  busy = true;
  clampMode = null;
  clearPreviews();
  hideTooltip();
  updateChrome();
  refreshGuidance();
  await sleep(160);
  if (ep !== actionEpoch) return;
  const ns = passTurn(state);
  sfx.turn();
  addLog(
    'gold',
    state.clamp.available && state.clamp.owner === humanColor ? '你没有拨动铜夹，直接结算。' : '你直接结算。',
    state.turnNo,
  );
  if (!(await commitState(ns, ep))) return;
  await advanceAfterAction(ep);
}

/* ------------------------------------------------------------------ */
/* 读取引擎结果并展示终局                                                 */
/* ------------------------------------------------------------------ */

function renderResultPane() {
  const r = state.result;
  if (!r) return;
  let title = '';
  let titleCls = '';
  let sub = '';
  if (r.winner === 'draw') {
    title = '点数持平，茶凉了一半。';
    sub = r.variant === 'pressure'
      ? `双方引爆点完全相同（${humanColor === 'blue' ? r.blueTotal : r.redTotal} : ${humanColor === 'blue' ? r.redTotal : r.blueTotal}），此局作和。`
      : `双方存活牌点数完全相同（${humanColor === 'blue' ? r.blueTotal : r.redTotal} : ${humanColor === 'blue' ? r.redTotal : r.blueTotal}），此局作和。`;
  } else {
    const humanWon = r.winner === humanColor;
    title = humanWon ? '这一桌，归你了。' : `${activePersona.name}收走了这一局。`;
    titleCls = humanWon ? 'is-blue' : 'is-red';
    const humanPts = humanColor === 'blue' ? r.blueTotal : r.redTotal;
    const aiPts = humanColor === 'blue' ? r.redTotal : r.blueTotal;
    const winnerName = humanWon ? '你' : activePersona.name;
    const scoreWord = r.scoreMode === 'min' ? '较低值点数' : '点数';
    sub = r.variant === 'pressure'
      ? `${winnerName}以引爆点 ${humanPts} : ${aiPts} 取胜。`
      : `${winnerName}以存活牌${scoreWord} ${humanPts} : ${aiPts} 取胜。`;
  }
  const lineNames = { r0: 'R1', r1: 'R2', r2: 'R3', c0: 'C1', c1: 'C2', c2: 'C3' };
  const linesHtml = LINE_IDS.map((lid) => {
    const l = r.lines[lid];
    const name = LINE_META[lid];
    const lineCls = l.winner ? (l.winner === 'red' ? 'won-red' : 'won-blue') : '';
    const winText = l.winner
      ? `${l.winner === humanColor ? '你' : '对手'}领先`
      : l.red === 0 && l.blue === 0
        ? l.ash > 0 ? '死灰承压' : '无人得分'
        : '平局';
    const humanLine = humanColor === 'blue' ? l.blue : l.red;
    const aiLine = humanColor === 'blue' ? l.red : l.blue;
    const leftCls = humanColor === 'blue' ? 'rb' : 'rr';
    const rightCls = humanColor === 'blue' ? 'rr' : 'rb';
    return (
      `<div class="result-line ${lineCls}">` +
      `<div class="rl-top"><span class="rl-name">${lineNames[lid]}<small>${name.type === 'row' ? '横行' : '纵列'}</small></span>` +
      `<span class="rl-winner ${l.winner || ''}">${winText}</span></div>` +
      `<div class="rl-score"><span class="${leftCls}">${humanLine}</span><span class="rmid">:</span><span class="${rightCls}">${aiLine}</span>${l.neutral ? `<span class="rl-neutral">+${l.neutral} 镇</span>` : ''}${l.ash ? `<span class="rl-ash">+${l.ash} 灰</span>` : ''}</div></div>`
    );
  }).join('');

  const motto = r.variant === 'pressure'
    ? '压力锅 · 引爆点定胜负 · 存活牌不计分'
    : r.variant === 'plain'
    ? '素版 · 单数字 · 固定 14 · 1 张镇盘牌'
    : r.winner === 'draw'
    ? '双方点数相同 · 作和'
    : r.scoreMode === 'min'
      ? `${r.ruleName || '低值局'} · 存活牌取较低值 · 点数多者胜`
      : r.handSize === 4
        ? `${r.ruleName || '空一格'} · 八格落满 · 留一格空位`
        : `${r.ruleName || '标准局'} · 九格落满 · 存活牌点数和定胜负`;
  const humanTotal = humanColor === 'blue' ? r.blueTotal : r.redTotal;
  const aiTotal = humanColor === 'blue' ? r.redTotal : r.blueTotal;
  const humanTotalLines = humanColor === 'blue' ? r.blueLines : r.redLines;
  const aiTotalLines = humanColor === 'blue' ? r.redLines : r.blueLines;
  const personaQuote =
    r.winner === 'draw'
      ? activePersona.drawLine
      : r.winner === aiColor
        ? activePersona.winLine
        : activePersona.loseLine;

  dom.resultPane.innerHTML =
    `<div class="result-hero">` +
    `<span class="result-overline">终局裁定 · FINAL LEDGER</span>` +
    `<h2 class="result-title ${titleCls}">${esc(title)}</h2>` +
    `<p class="result-sub">${esc(sub)}</p>` +
    `<div class="result-motto">${esc(motto)}</div>` +
    `</div>` +
    `<div class="result-scoreboard">` +
    `<div class="rs-side player"><span>玩家</span><strong>${humanTotal}</strong></div>` +
    `<span class="rs-colon">:</span>` +
    `<div class="rs-side foe"><strong>${aiTotal}</strong><span>${esc(activePersona.name)}</span></div>` +
    `</div>` +
    (r.variant === 'pressure' ? `<div class="result-bounty">引爆点 ${r.bounty?.blue || 0} : ${r.bounty?.red || 0}　·　存活牌只作战况，不计分</div>` : '') +
    `<div class="result-lines">${linesHtml}</div>` +
    `<div class="result-tiebreak"><span>${r.variant === 'pressure' ? '战线存活只作战况，不计分' : '战线对比（只影响压力表，不决定胜负）'}</span><b>你 ${humanTotalLines} 条 · ${esc(activePersona.name)} ${aiTotalLines} 条</b></div>` +
    `<blockquote class="result-quote"><p>「${esc(personaQuote)}」</p><cite>— ${esc(activePersona.name)} · ${esc(activePersona.title)}</cite></blockquote>` +
    `<div class="result-actions">` +
    `<button type="button" class="btn btn-primary" data-result-action="again"><span class="btn-main">再来一局</span></button>` +
    ((r.variant === 'plain' || r.variant === 'pressure') ? '' : `<button type="button" class="btn btn-ghost" data-result-action="adjust">调整牌组</button>`) +
    `<button type="button" class="btn btn-text" data-result-action="title">回到封面</button>` +
    `</div>` +
    `<p class="result-footnote">牌桌仍然可查看：悬停任意牌面，可读它的点数与效果。</p>`;
}

function showTitle() {
  actionEpoch++;
  busy = false;
  clearAllModes();
  setPrompt(null);
  promptSignature = '__unset__';
  setLogOpen(false);
  closeToolMenu();
  gaugePrevTotals = {};
  dom.screenTitle.hidden = false;
  dom.screenSetup.hidden = true;
  dom.screenRules.hidden = true;
  dom.screenPlain.hidden = true;
  dom.screenResult.hidden = true;
  dom.app.classList.remove('mode-game');
  dom.app.classList.remove('plain-mode');
  dom.app.classList.remove('pressure-mode');
  dom.app.classList.add('mode-title');
  setupOrigin = null;
  hoveredHandId = null;
  hidePersonaLine();
  if (table) {
    table.clearGhost();
    table.clearPortPreview();
  }
  // 中断可能在途的结算动画；界面的下一次开局会重新 reset。
  dom.sceneShell.classList.remove('is-thinking');
}

/* ------------------------------------------------------------------ */
/* 开始新局                                                              */
/* ------------------------------------------------------------------ */

async function startMatch({ side = 'blue', cards = null, rng = null, opponent = chosenOpponent, variant = null, rule = null, companions = plainPlayerCompanions, aiCompanions = plainAICompanions } = {}) {
  const isPlain = variant === 'plain';
  const isPressure = variant === 'pressure';
  const isWhite = (variant || (whiteMode ? 'white' : 'classic')) === 'white';
  plainPlayerCompanions = Array.isArray(companions) ? companions.slice(0, 2) : [];
  plainAICompanions = Array.isArray(aiCompanions) ? aiCompanions.slice(0, 2) : [];
  const plainBlueDeck = isPressure ? [...PLAIN_DECK] : buildPlainDeck(plainPlayerCompanions);
  const plainRedDeck = isPressure ? [...PLAIN_DECK] : buildPlainDeck(plainAICompanions);
  const useDeck = isPlain || isPressure ? plainBlueDeck : isWhite ? [...WHITE_DECK] : [...(cards || deck)];
  if (!isPlain && !isPressure && !isWhite && !validateDeck(useDeck).ok) {
    toast('需要恰好八张不重复的风物，才能落座开牌。');
    return;
  }
  const ep = ++actionEpoch;
  sfx.ensure();
  const persona = getPersona(opponent);
  const activeRule = isPressure
    ? { id: 'pressure', name: '压力锅', short: '压力锅', desc: '炸个不停 · 被裁牌移除 · 锅压每裁一张 −1', scoreMode: 'max', threshold: 14, handSize: 4, ashPressure: 0, splashMode: 'none' }
    : isPlain
    ? { id: 'plain', name: '素版', short: '素版', desc: '单数字 · 固定 14 · 1 张镇盘 · 摸 4 打 1', scoreMode: 'max', threshold: 14, handSize: 4, ashPressure: 0, splashMode: 'none' }
    : getMatchRule(isWhite ? 'standard' : (rule || matchRuleId));
  if (!isWhite && !isPlain && !isPressure && !rule) matchRuleId = activeRule.id;
  humanColor = 'blue';
  aiColor = 'red';
  chosenSide = 'blue';
  chosenOpponent = persona.id;
  activePersona = persona;
  whiteMode = isWhite;
  if (!isWhite && !isPlain && !isPressure) deck = [...useDeck];
  savePreferences();

  busy = true;
  selectedCardId = null;
  selectedRotation = 0;
  clampMode = null;
  previewPlay = null;
  previewClamp = null;
  previewCutSet = new Set();
  hoveredHandId = null;
  hideTooltip();
  hidePersonaLine();
  setPrompt(null);
  promptSignature = '__unset__';
  setLogOpen(false);
  closeToolMenu();
  gaugePrevTotals = {};

  dom.screenTitle.hidden = true;
  dom.screenSetup.hidden = true;
  dom.screenRules.hidden = true;
  dom.screenResult.hidden = true;
  dom.app.classList.remove('mode-title');
  dom.app.classList.add('mode-game');
  dom.app.classList.toggle('white-mode', isWhite);
  dom.app.classList.toggle('plain-mode', isPlain);
  dom.app.classList.toggle('pressure-mode', isPressure);
  setupOrigin = null;

  const actualRng = rng || Math.random;
  let newState;
  try {
    newState = createGame(
      isPlain || isPressure ? plainRedDeck : isWhite ? [...WHITE_DECK] : useDeck,
      isPlain || isPressure ? plainBlueDeck : isWhite ? [...WHITE_DECK] : [...persona.deck],
      {
        rng: actualRng,
        variant: isPressure ? 'pressure' : isPlain ? 'plain' : isWhite ? 'white' : 'classic',
        rule: activeRule,
      },
    );
    if (!newState.plain) newState.turn = 'blue';
    newState.turnNo = 0;
  } catch (err) {
    console.error(err);
    busy = false;
    toast(`牌组无法开牌：${err.message}`);
    return;
  }
  state = newState;
  viewState = state;
  currentStats = computeAllLines(state);
  logEntries = [];
  renderLog();
  if (table) {
    table.resetBoard();
    await table.syncBoard(state, { animate: false });
  }
  if (ep !== actionEpoch) return;
  refreshSnapshotDom(state);
  renderHand(state);
  updateChrome();
  refreshGuidance();
  addLog(
    'gold',
    isPressure
      ? `压力锅开局 · 每裁一张锅压 -1 · 对手【${persona.name}】`
      : isPlain
      ? `素版开局 · 你带 ${plainPlayerCompanions.map((id) => COMPANION_CARDS.find((c) => c.id === id)?.name || id).join('、') || '无伙伴'} · 电脑带 ${plainAICompanions.map((id) => COMPANION_CARDS.find((c) => c.id === id)?.name || id).join('、') || '无伙伴'}。`
      : isWhite
        ? `白牌试验 · 双方各持 1–8 数字牌 · 对手【${persona.name}】`
        : `牌局开始 · ${state.rule?.name || '标准局'} · 对手【${persona.name} · ${persona.title}】。`,
  );
  showPersonaLine(persona.startLine, 3800);
  sfx.turn();
  await sleep(520);
  if (ep !== actionEpoch) return;
  busy = false;
  updateChrome();
  refreshGuidance();
  refreshCellClasses();

  if (state.turn === aiColor) {
    await advanceAfterAction(ep);
  }
}

/* ------------------------------------------------------------------ */
/* 弹窗：终局 / 规则 / 设置 操作                                          */
/* ------------------------------------------------------------------ */

function handleResultAction(action) {
  sfx.ensure();
  if (busy) return;
  if (action === 'again') {
    dom.screenResult.hidden = true;
    startMatch({ side: humanColor, cards: [...deck], variant: state?.variant === 'plain' ? 'plain' : state?.variant === 'pressure' ? 'pressure' : whiteMode ? 'white' : 'classic', companions: plainPlayerCompanions, aiCompanions: pickAICompanions() });
  } else if (action === 'adjust') {
    openSetup('result');
  } else if (action === 'title') {
    dom.screenResult.hidden = true;
    showTitle();
  }
}

function closeAnyModal() {
  if (!dom.screenRules.hidden) {
    closeRules();
    return true;
  }
  if (!dom.screenPlain.hidden) {
    closePlainSetup();
    return true;
  }
  if (!dom.screenSetup.hidden) {
    closeSetup();
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* 全局事件绑定                                                          */
/* ------------------------------------------------------------------ */

function bindGlobalEvents() {
  // window pointer move: tooltip follows cursor + table parallax is handled in table
  window.addEventListener(
    'pointermove',
    (e) => {
      lastPointer = { x: e.clientX, y: e.clientY };
      if (!dom.tooltip.hidden) positionTooltip(e.clientX, e.clientY);
    },
    { passive: true },
  );

  // quick tools: one small menu instead of a permanent text column
  document.addEventListener('click', (e) => {
    if (!dom.toolMenu.hidden && !e.target.closest('.menu-wrap')) closeToolMenu();
  });
  dom.btnMenu.addEventListener('click', () => {
    sfx.ensure();
    sfx.select();
    const open = dom.toolMenu.hidden;
    dom.toolMenu.hidden = !open;
    dom.btnMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  dom.btnLog.addEventListener('click', () => {
    sfx.ensure();
    sfx.select();
    setLogOpen(!dom.app.classList.contains('show-log'));
    closeToolMenu();
  });
  dom.toolMenu.addEventListener('click', (e) => {
    if (e.target.closest('button')) closeToolMenu();
  });

  // prompt bar actions
  dom.promptActions.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-prompt-action]');
    if (!btn) return;
    const action = btn.dataset.promptAction;
    sfx.ensure();
    if (action === 'cancel-select') deselectCard();
    else if (action === 'cancel-clamp') cancelClampMode();
    else if (action === 'end-turn') humanEndTurn();
    else if (action === 'clamp-select') beginClampMode(Number(btn.dataset.sign), state?.phase === 'postPlay' ? 'postPlay' : 'playing');
  });

  // clamp panel sign buttons
  dom.clampActions.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-clamp-sign]');
    if (!btn || btn.disabled) return;
    beginClampMode(Number(btn.dataset.clampSign), state?.phase === 'postPlay' ? 'postPlay' : 'playing');
  });

  // hand
  bindHandEvents();

  // title buttons
  dom.btnStart.addEventListener('click', () => {
    sfx.ensure();
    sfx.select();
    openSetup('title');
  });
  dom.btnPlain?.addEventListener('click', () => {
    sfx.ensure();
    sfx.select();
    openPlainSetup();
  });
  dom.btnPressure?.addEventListener('click', () => {
    sfx.ensure();
    sfx.select();
    startMatch({ variant: 'pressure' });
  });
  dom.btnPlainStart?.addEventListener('click', () => {
    sfx.ensure();
    sfx.select();
    startPlainFromPicker();
  });
  dom.btnPlainClose?.addEventListener('click', () => {
    sfx.turn();
    closePlainSetup();
  });
  dom.btnCodexTitle.addEventListener('click', () => {
    sfx.ensure();
    openRules('codex');
  });
  dom.btnRulesTitle.addEventListener('click', () => {
    sfx.ensure();
    openRules('rules');
  });

  // setup buttons
  dom.deckGrid.addEventListener('click', (e) => {
    const b = e.target.closest('.deck-choice');
    if (b) toggleDeckCard(b.dataset.cardId);
  });
  dom.btnRandomDeck.addEventListener('click', () => {
    sfx.ensure();
    fillDeckRandom();
  });
  dom.btnRecommendedDeck.addEventListener('click', () => {
    sfx.ensure();
    deck = [...RECOMMENDED_DECK];
    sfx.select();
    updateSetupUI();
    savePreferences();
  });
  dom.btnClearDeck.addEventListener('click', () => {
    sfx.ensure();
    deck = [];
    sfx.turn();
    updateSetupUI();
    savePreferences();
  });
  for (const radio of dom.sideRadios) {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        chosenSide = radio.value;
        sfx.select();
        savePreferences();
      }
    });
  }
  dom.whiteToggle?.addEventListener('change', () => {
    whiteMode = Boolean(dom.whiteToggle.checked);
    sfx.ensure();
    sfx.select();
    updateSetupUI();
    savePreferences();
  });
  dom.opponentList.addEventListener('change', (e) => {
    const radio = e.target.closest('input[name="opponent"]');
    if (!radio || !radio.checked) return;
    chosenOpponent = radio.value;
    activePersona = getPersona(chosenOpponent);
    sfx.ensure();
    sfx.select();
    updateSetupUI();
    savePreferences();
  });
  dom.btnBeginMatch.addEventListener('click', () => {
    if (dom.btnBeginMatch.disabled) {
      toast('还差几件风物，正好凑满八件再开牌。');
      return;
    }
    sfx.ensure();
    const side = chosenSide;
    const cards = [...deck];
    dom.screenSetup.hidden = true;
    setupOrigin = null;
    startMatch({ side, cards, opponent: chosenOpponent, variant: whiteMode ? 'white' : 'classic' });
  });
  dom.btnSetupClose.addEventListener('click', () => closeSetup());
  dom.setupVeil.addEventListener('click', () => closeSetup());

  // rules
  dom.btnRulesClose.addEventListener('click', () => closeRules());
  dom.rulesVeil.addEventListener('click', () => closeRules());
  for (const btn of dom.ruleTabs) btn.addEventListener('click', () => switchRulesTab(btn.dataset.tab));

  // tooltips for setup / codex
  const addCardTooltips = (root) => {
    root.addEventListener('pointerover', (e) => {
      const el = e.target.closest('[data-card-id]');
      if (!el) return;
      showTooltip(cardTooltipHtml(el.dataset.cardId), e);
    });
    root.addEventListener('pointerout', (e) => {
      const from = e.target.closest('[data-card-id]');
      if (!from) return;
      const to = e.relatedTarget?.closest?.('[data-card-id]');
      if (to) return;
      hideTooltip();
    });
    root.addEventListener('focusin', (e) => {
      const el = e.target.closest('[data-card-id]');
      if (!el) return;
      showTooltip(cardTooltipHtml(el.dataset.cardId));
      anchorTooltipAtElement(el);
    });
    root.addEventListener('focusout', (e) => {
      if (e.target.closest?.('[data-card-id]')) hideTooltip();
    });
  };
  addCardTooltips(dom.deckGrid);
  addCardTooltips(dom.codexPane);

  // result pane actions
  dom.resultPane.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-result-action]');
    if (btn) handleResultAction(btn.dataset.resultAction);
  });

  // utility buttons
  dom.btnRules.addEventListener('click', () => {
    sfx.ensure();
    openRules('rules');
  });
  dom.btnSound.addEventListener('click', () => {
    soundOn = !soundOn;
    sfx.setEnabled(soundOn);
    refreshSoundLabel();
    savePreferences();
    if (soundOn) sfx.select();
    toast(soundOn ? '音效已打开。' : '音效已关闭，牌桌安静下来了。', 1400);
  });
  dom.btnRestart.addEventListener('click', () => {
    if (busy) {
      toast('牌局正在结算中，等这一手落定再重开。');
      return;
    }
    sfx.ensure();
    startMatch({ side: humanColor, cards: [...deck] });
  });
  dom.btnToTitle.addEventListener('click', () => {
    if (busy) {
      toast('牌局正在结算中，等这一手落定再回封面。');
      return;
    }
    showTitle();
  });

  // keyboard
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!dom.toolMenu.hidden) {
        closeToolMenu();
        e.preventDefault();
        return;
      }
      if (!dom.screenRules.hidden) {
        closeRules();
        e.preventDefault();
        return;
      }
      if (!dom.screenSetup.hidden) {
        closeSetup();
        e.preventDefault();
        return;
      }
      if (!dom.screenTitle.hidden || !dom.screenResult.hidden) return;
      if (busy) return;
      if (clampMode) {
        cancelClampMode();
        e.preventDefault();
      } else if (selectedCardId) {
        deselectCard();
        e.preventDefault();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!dom.screenRules.hidden || !dom.screenSetup.hidden || !dom.screenTitle.hidden || !dom.screenResult.hidden) return;
    if (e.key === 'l' || e.key === 'L') {
      setLogOpen(!dom.app.classList.contains('show-log'));
      return;
    }
    if (e.key >= '1' && e.key <= '5') {
      if (!canHumanAct() || state.phase !== 'playing' || clampMode) return;
      const n = Number(e.key) - 1;
      const cardId = state.hands[humanColor][n];
      if (cardId) {
        selectHandCard(cardId);
        e.preventDefault();
      }
    }
  });

  // stop hover effects if window loses focus (pointer leaves browser / alt-tab)
  window.addEventListener('blur', () => {
    closeToolMenu();
    if (busy) return;
    if (!state) return;
    if (!dom.screenRules.hidden || !dom.screenSetup.hidden || !dom.screenTitle.hidden || !dom.screenResult.hidden) return;
    clearPreviews();
    hideTooltip();
  });
}

/* ------------------------------------------------------------------ */
/* 开局背景 / 调试接口                                                    */
/* ------------------------------------------------------------------ */

function hideBoot() {
  dom.app.classList.remove('is-booting');
  dom.app.classList.add('is-ready');
}

async function boot() {
  dom.app.classList.add('mode-title');
  loadPreferences();
  buildOverlays();
  buildDeckGrid();
  buildOpponentOptions();
  buildMatchRuleOptions();
  buildPlainCompanionGrid();
  buildRulesAndCodex();
  updateSetupUI();
  refreshSoundLabel();
  bindGlobalEvents();

  dom.app.style.setProperty('--ready', '1');
  hideBoot();

  try {
    table = new TableScene(dom.canvas);
    await table.init();
    table.onFrame = layoutOverlays;
    ready = true;
  } catch (err) {
    console.error('3D 牌桌初始化失败', err);
    dom.fatalError.hidden = false;
    dom.fatalErrorText.textContent = `3D 牌桌初始化失败：${err?.message || '未知错误'}。请刷新重试，或换一个支持 WebGL 的浏览器。`;
    return;
  }

  showTitle();
  exposeDebugApi();
  // A little late ping on the table: the pointer hint fades into the background.
  setTimeout(() => {
    if (!dom.screenTitle.hidden) dom.app.classList.add('ready-title');
  }, 900);
}

/* ------------------------------------------------------------------ */
/* 叠加层定位（每帧跟随相机）                                             */
/* ------------------------------------------------------------------ */

function layoutOverlays() {
  if (!table || !table.ready) return;
  for (let cell = 0; cell < 9; cell++) {
    const btn = overlay.cells[cell];
    const r = table.cellRect(cell);
    btn.style.width = `${r.w.toFixed(1)}px`;
    btn.style.height = `${r.h.toFixed(1)}px`;
    btn.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0)`;
  }
  for (const lid of LINE_IDS) {
    const p = table.gaugeTicketPoint(lid);
    overlay.gauges[lid].style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }
  if (viewState) {
    for (let cell = 0; cell < 9; cell++) {
      const wrap = overlay.weights[cell];
      if (wrap.hidden) continue;
      const inst = viewState.board[cell];
      if (!inst) continue;
      const p = table.cardChipPoint(cell, inst.blank ? 0 : inst.rotation || 0);
      wrap.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    }
  }
}

/* ------------------------------------------------------------------ */
/* 调试与自动化（仅用于本地 QA，不显示在界面里）                            */
/* ------------------------------------------------------------------ */

async function debugLoadState(newState, { human = 'red', logs = [], opponent = null } = {}) {
  const ep = ++actionEpoch;
  busy = false;
  selectedCardId = null;
  selectedRotation = 0;
  clampMode = null;
  clearPreviews();
  hideTooltip();
  hidePersonaLine();
  humanColor = human === 'blue' ? 'blue' : 'red';
  aiColor = otherColor(humanColor);
  if (opponent && isPersonaId(opponent)) {
    chosenOpponent = opponent;
    activePersona = getPersona(opponent);
  }
  state = structuredClone(newState);
  whiteMode = state.variant === 'white';
  viewState = state;
  currentStats = computeAllLines(state);
  logEntries = [...logs];
  setLogOpen(false);
  closeToolMenu();
  gaugePrevTotals = {};
  dom.screenTitle.hidden = true;
  dom.screenSetup.hidden = true;
  dom.screenRules.hidden = true;
  dom.screenResult.hidden = true;
  dom.app.classList.remove('mode-title');
  dom.app.classList.add('mode-game');
  dom.app.classList.toggle('white-mode', whiteMode);
  table.resetBoard();
  table.clearGhost();
  renderLog();
  await table.syncBoard(state, { animate: false });
  if (ep !== actionEpoch) return;
  refreshSnapshotDom(state);
  renderHand(state);
  updateChrome();
  refreshGuidance();
  refreshCellClasses();
}

function exposeDebugApi() {
  window.__sichen = {
    getState: () => state,
    getViewState: () => viewState,
    getFlags: () => ({
      busy,
      humanColor,
      aiColor,
      selectedCardId,
      clampMode,
      epoch: actionEpoch,
      promptSignature,
      overlay: { selectedCount: deck.length, setupOrigin },
    }),
    getDeck: () => [...deck],
    setDeck: (d) => {
      deck = [...d];
      updateSetupUI();
    },
    startMatch: (opts) => startMatch(opts || {}),
    debugLoadState,
    table: () => table,
    engine: {
      createGame,
      playCard,
      applyClamp,
      passTurn,
      computeAllLines,
      computeLineData,
      livePoints,
  liveTally,
      legalPlayActions,
          cardValueInLine,
      cellLines: (cell) => [rowLineForDebug(cell), colLineForDebug(cell)],
      otherColor,
      makeRng,
    },
    aiNextAction,
    sfx,
  };
}

function rowLineForDebug(cell) {
  return `r${cellRow(cell)}`;
}
function colLineForDebug(cell) {
  return `c${cellCol(cell)}`;
}

/* 启动 */
boot().catch((err) => {
  console.error(err);
  dom.fatalError.hidden = false;
  dom.fatalErrorText.textContent = `启动失败：${err?.message || '未知错误'}`;
});
