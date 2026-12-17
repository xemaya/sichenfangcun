/**
 * 《司辰方寸》· 4:44
 * 入口：牌组构筑 → 开局 → 3D 牌桌 → 落子/异能/爆表/终局 → 六线裁定。
 */
import { CARDS, CARD_BY_ID, RECOMMENDED_DECK, getCard, validateDeck } from './game/cards.js';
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
  liveTally,
  makeRng,
  otherColor,
  passTurn,
  playCard,
  targetOptions,
} from './game/engine.js';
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
  floatLayer: $('#float-layer'),
  flashLayer: $('#flash-layer'),
  roundPlaque: $('.round-plaque'),
  roundLabel: $('#round-label'),
  turnLabel: $('#turn-label'),
  phaseLabel: $('#phase-label'),
  tallyRed: $('#tally-red'),
  tallyBlue: $('#tally-blue'),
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
let humanColor = 'red';
let aiColor = 'blue';
let busy = false;
let actionEpoch = 0;

let selectedCardId = null;
let targetMode = null; // {cardId, cell, options, name}
let clampMode = null; // {sign, origin}
let previewPlay = null;
let previewClamp = null;
let previewCutSet = new Set();
let hoverCell = null;

let deck = [...RECOMMENDED_DECK];
let chosenSide = 'red';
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
    btn.innerHTML = `<span class="cell-coord">R${cellRow(cell) + 1} · C${cellCol(cell) + 1}</span><span class="cell-plus" aria-hidden="true">＋</span>`;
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
      `<button type="button" class="deck-choice" data-card-id="${c.id}" aria-pressed="false" aria-label="选择 ${esc(c.name)}，${c.base} 点，${c.rarity}">` +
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

function rulesMarkup() {
  const facts = [
    ['3 × 3', '九宫空槽'],
    ['14', '默认过载红线'],
    ['5 + 4', '先手五子 · 后手四子'],
    ['1 次', '后手黄铜微调夹'],
    ['15', '首批原型风物'],
    ['≈ 45 s', '一局推演'],
  ];
  const factsHtml = facts.map(([v, t]) => `<div class="rules-fact"><b>${v}</b><span>${t}</span></div>`).join('');

  return `
    <div class="rules-hero">
      <div class="rules-quote">
        <span class="rq-small">《四四戏》官方雅称 · 核心规则书 v1.1</span>
        <h3>九格方寸，六线锅炉。</h3>
        <p>红蓝双方轮流把风物牌拍进 3×3 黄铜九宫。每一子落下，先执行卡面的【落子】异能，再重算横三行、竖三列共六条战线的蒸汽压力；任何一条线的总压力越过红线，立刻当场执行【4:44 过载裁剪】。九格落满，六线定局者胜。</p>
      </div>
      <div class="rules-facts">${factsHtml}</div>
    </div>

    <div class="rule-steps">
      <div class="rule-step">
        <span class="step-no">1</span>
        <div><h4>落子 · 触发 On-Play</h4><p>选一张手牌，落入空槽。执行当前牌的即时效果：<b>护盾、偷点、拧齿轮、乱鸣、塞火星</b>。所有需要选目标的异能，都在此时一次选定，<strong>没有回合外响应</strong>。</p></div>
      </div>
      <div class="rule-step">
        <span class="step-no">2</span>
        <div><h4>检压 · 4:44 过载裁剪</h4><p>实时重算六线压力（含箭头加成、火星、铜夹与红线变化）。只要任意战线 <b>总压力 &gt; 红线</b>，便当场裁剪该线上<strong>当前点数最高的存活牌</strong>；并列最高者<strong>全部同时裁剪</strong>，翻成一张 0 点的【空白废纸】。</p></div>
      </div>
      <div class="rule-step">
        <span class="step-no">3</span>
        <div><h4>终局 · 六线裁定</h4><p>九格填满即终局。逐条比较横三行与竖三列上红蓝双方的<strong>存活牌点数之和</strong>，大者赢下该战线；赢线多者胜。若赢线数相同，再比盘面所有存活牌的身价总和。</p></div>
      </div>
    </div>

    <div class="rule-split">
      <div class="rule-card danger">
        <h4>4:44 过载裁剪 · 灰烬规则</h4>
        <ul>
          <li>每条线默认红线 <b>14</b>；<b>&gt;</b> 红线才爆，<b>=</b> 红线安全。</li>
          <li>压力 = 红蓝双方该线存活点数之和 + 【火星压力】 + 【铜夹修正】。箭头牌只有指向当前战线时才计入箭头加成。</li>
          <li>被裁的牌变成<b>空白废纸（0 点）</b>，失去一切异能，但<strong>仍占据该格</strong>，不能在此格再落新牌。</li>
          <li>若最高牌带【露水护盾】，则先破碎护盾、保留原点数；若本次爆表没有裁掉任何牌，该线本轮挂起，同一股超压不会二次追斩。要等下一次落子或用夹后，才重新检定。</li>
          <li>一次裁剪让红线扩容失效、连携消失或【留白】成长后，会重新检定所有战线，直到没有可执行的过载。</li>
        </ul>
      </div>
      <div class="rule-card">
        <h4>六条战线 · 每一条都独立记账</h4>
        <p><b>R1 / R2 / R3</b> 为三条横行；<b>C1 / C2 / C3</b> 为三条竖列。每块压力表都显示：红方点数、蓝方点数、额外压力与<b>Σ 总压力 / 红线</b>。</p>
        <p>【记分】只认红蓝双方存活卡牌的点数；<b>火星压力与铜夹修正只进压力表，不进任何一方得分</b>。</p>
        <p>【箭头】带铜齿箭头的牌，只在箭头所指的那一条战线额外计入 <b>+X</b>：朝左/朝右进横行，朝上/朝下进竖列；另一条垂直战线只算它的基础点数。</p>
      </div>
    </div>

    <div class="rule-split">
      <div class="rule-card">
        <h4>铜齿箭头 · 拧转与锁线</h4>
        <p><b>07 老调律匠</b>落子时，把上下左右相邻的一张牌顺时针旋转 90°；若该牌带铜齿箭头，其箭头加成再永久 <b>+1</b>。没有箭头也能转，但只有牌面朝向会变。若有多个相邻目标，可在选目标时点【跳过拨齿】纯落子，不旋转任何牌。</p>
        <p><b>14 零号肥鸟</b>落子时，把所有相邻（上下左右）的带箭头卡牌同时顺时针旋转 90°。一次合页转动，可能让一条原本安全的竖列当场越过红线。</p>
        <p><b>10 四四街钟</b>落子后、爆表检定前，若它所在的横行或竖列<strong>恰好只有两张当前点数为 4 的牌</strong>（含它自己），该线压力表永久【焊死】：本局不再触发过载爆表。三张 4 点牌不算“恰好两张”。</p>
      </div>
      <div class="rule-card">
        <h4>黄铜微调夹 · 后手的翻盘筹码</h4>
        <p>后手（蓝方）整局自带一次实体铜夹：可在自己的<b>任意一个回合</b>，把夹子夹在六块压力表中的任意一块，并拨向 <b>+2 增压</b> 或 <b>−2 泄压</b>。</p>
        <p>这个修正<strong>直接改变该线的总压力读数</strong>，不计入任何一方得分，并且永久留在表上。若拨动后当场越过红线，立即触发过载裁剪。</p>
        <p>整局仅一次。前三次落子后自动换手，不再停下来确认；只有在第 8 手（盘面只剩最后一格）且夹尚未使用时，才会出现<b>终局前最后一次拨夹机会</b>：<b>+2 / −2 / 直接结算</b>。</p>
      </div>
    </div>

    <div class="rule-split">
      <div class="rule-card">
        <h4>街坊羁绊 · 铁链与同行</h4>
        <ul>
          <li><b>02 黄油卷 ↔ 03 炸鱼摊</b>：只要同行或同列同时存在彼此（不分敌我），两张牌各自 +2 点。这是牌面点数增益：加值会同时计入它们的横行与竖列。03 落子时若场上同行/同列没有 02，则右侧相邻的一张牌 +1。</li>
          <li><b>15 铁链连船</b>：在场时，所在横行其余己方牌各获得 2 点（其纵列也按加值后的点数计入）；该横行过载时，只要线上存在可裁的敌方牌，就只在敌方里挑最高者裁剪，无视敌我谁的点数更大。</li>
          <li><b>12 茶壶河狸</b>：在场时，使其所在横行与竖列的红线同时 +4；被裁后扩容失效，并立即重新检定所有战线。</li>
          <li><b>05 乱鸣</b>写下的横行红线 −2、<b>13 火星</b>塞入的竖列 +3 会留在表上；已经写进压力表的修正不会因牌被裁撤而撤回。</li>
        </ul>
      </div>
      <div class="rule-card">
        <h4>免裁、护盾与已裁的废纸</h4>
        <ul>
          <li><b>01 空白晒纸</b>免疫过载裁剪；每当它所在的行或列发生一次过载裁剪，它永久 +4 点（可能越炸越厚）。</li>
          <li><b>11 晒背小守宫</b>在最顶行 R1 时点数变为 7；在正中心格时点数变为 3，且永远不会被裁剪。</li>
          <li><b>04 两叶嫩芽</b>落子时，为上下左右相邻的一张己方牌套上【露水护盾】：抵消一次裁剪、保留原点数；护盾只挡一次，挡下后该线本轮挂起，下一次动作才重新检定。</li>
          <li><b>06 偷秒谷鸟</b>只吸正上/正下方的一张敌方牌；没有敌方邻牌就不发动，不会吸自己人。</li>
          <li><b>09 黄铜备忘匣</b>只数它<b>落子前</b>已经存在的空白废纸（不分敌我），每张 +3 点；当次爆表才产生的废纸不算。</li>
        </ul>
      </div>
    </div>

    <div class="rule-example">
      <h4>30 秒算例：一张 3 点谷鸟怎样连扳两条线</h4>
      <p>蓝方在 R1 已有 7 点【诺蒙】与 5 点【巴顿叔】，总压力 12，离 14 只差 2 点。你在 R1 中间空槽拍下 3 点【偷秒谷鸟】，先执行 On-Play【窃时】：偷走正下方蓝牌 2 点，谷鸟自己变成 5 点。随后重算 R1：<b>7 + 5 + 5 = 17 &gt; 14</b>，当场爆表！全行最高的蓝方 7 点【诺蒙】被裁成空白废纸，R1 剩下 5 比 5；而你正下方那口被吸走 2 点的竖列，也随之易主。</p>
    </div>

    <p class="rule-footnote">结算次序裁定：同一时刻若有多条战线超压，先结算刚落下棋子（或刚拨动铜夹）所在的那条线（同格先横行、后纵列），随后按 R1 → R3、C1 → C3 的固定顺序逐条裁剪；每裁剪一次都重新计算全部六线。02 / 03 / 15 的 +2 是牌面点数增益，两条战线都按加值后的点数计入；只有箭头加成仍严格限定在箭头所指的那条战线。落子后的【四点四十四】焊表检查在首次爆表检定之前。若赢线数与盘面身价总和仍完全相同，则此局作和。</p>
  `;
}

function codexMarkup() {
  const legend = `
    <div class="codex-legend">
      <span><i class="c-common"></i>普通 ×7</span>
      <span><i class="c-rare"></i>稀有 ×4</span>
      <span><i class="c-mythic"></i>神兽 ×4</span>
    </div>`;
  const cardsHtml = CARDS.map(
    (c) =>
      `<div class="codex-card" data-card-id="${c.id}" tabindex="0" role="group" aria-label="${esc(c.name)}，${esc(c.rarity)}，${c.base} 点。${esc(c.effect)}">` +
      `<img src="cards/${c.id}.svg" alt="${esc(c.name)} 卡面" draggable="false" />` +
      `<div class="codex-caption"><strong>${esc(c.name)}</strong><span><b>${c.base}</b> 点</span></div></div>`,
  ).join('');
  return `
    <div class="codex-head">
      <div><h3>十五件风物 · 首批原型卡</h3><p>悬停或聚焦任意卡面，可展开完整效果、风味与当前规则文本。四套流派已配平，可作为完整 8 张卡组直接互搏。</p></div>
      ${legend}
    </div>
    <div class="codex-grid">${cardsHtml}</div>
    <p class="codex-footnote">构筑限制：每套卡组恰好 8 张，同名风物限带 1 张；开局随机抽 5 张起手，本局不再补牌。每张牌左下角为<b>基点</b>；箭头牌的立体铜齿会从卡框探出，只为其指向的战线提供加成。</p>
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
  dom.selectedCount.textContent = String(count);
  dom.setupHint.textContent = count === 8 ? '恰好八件，可以开牌' : `还差 ${8 - count} 件 · 同名限带一张`;
  for (const btn of $$('.deck-choice', dom.deckGrid)) {
    const on = deck.includes(btn.dataset.cardId);
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const picked = CARDS.filter((c) => deck.includes(c.id));
  dom.summaryPoints.textContent = `${picked.reduce((s, c) => s + c.base, 0)} 基点`;
  if (picked.length === 0) {
    dom.deckSummary.innerHTML = '<p class="setup-empty">还没挑风物。可以从上方十五件里任选八件，或点“推荐构筑”。</p>';
  } else {
    dom.deckSummary.innerHTML = picked
      .map(
        (c) =>
          `<div class="summary-row"><span class="idx">${c.id}</span><span class="name">${esc(c.name)}</span><span class="pts">${c.base}<small>点</small></span></div>`,
      )
      .join('');
  }
  dom.btnBeginMatch.disabled = !validateDeck(deck).ok;
  for (const radio of dom.sideRadios) radio.checked = radio.value === chosenSide;
  for (const radio of $$('input[name="opponent"]', dom.opponentList)) {
    radio.checked = radio.value === chosenOpponent;
  }
  const opp = getPersona(chosenOpponent);
  dom.opponentBlurb.textContent = `${opp.level} · ${opp.title} — ${opp.blurb}`;
  dom.btnRandomDeck.disabled = deck.length >= 8;
  dom.btnRecommendedDeck.disabled = false;
  dom.btnClearDeck.disabled = deck.length === 0;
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
    if (p && (p.side === 'red' || p.side === 'blue')) chosenSide = p.side;
    if (p && isPersonaId(p.opponent)) chosenOpponent = p.opponent;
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
      JSON.stringify({ deck, side: chosenSide, opponent: chosenOpponent, sound: soundOn }),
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
    big = '六线已定';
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
    small = `第 ${total} 手 · ${colorName(state.turn)}`;
    big = '你的回合';
  } else {
    small = `第 ${total} 手 · ${colorName(state.turn)}`;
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
  let html = '';
  for (let i = 0; i < MAX_HAND; i++) {
    html += i < n ? '<img src="cards/back.svg" alt="" draggable="false" />' : '<span class="foe-empty" aria-hidden="true"></span>';
  }
  dom.foeBacks.innerHTML = html;
  dom.foeHandLabel.textContent = `${activePersona.name} · ${n} 张`;
}

function refreshHandState() {
  if (!state) return;
  const n = state.hands[humanColor]?.length ?? 0;
  dom.handCount.textContent = `手牌 ${n} / ${MAX_HAND}`;
  dom.deckCount.textContent = `牌库 ${state.decks[humanColor]?.length ?? 0} 张`;
  const canPick = canHumanAct() && state.phase === 'playing' && !clampMode && !targetMode;
  for (const btn of $$('.hand-card', dom.handCards)) {
    const id = btn.dataset.cardId;
    btn.disabled = !canPick;
    btn.classList.toggle('is-selected', id === selectedCardId);
    btn.classList.toggle('is-muted', !canPick && id !== selectedCardId);
    btn.setAttribute('aria-pressed', id === selectedCardId ? 'true' : 'false');
  }
  dom.humanSideDot.className = `side-gem ${humanColor}`;
  dom.humanRoleEn.textContent = `YOUR HAND · ${humanColor.toUpperCase()}`;
  dom.humanRoleLabel.textContent = humanColor === 'red' ? '红方 · 先手' : '蓝方 · 后手';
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

  const showActions = own && avail && myTurn && !busy && state.phase === 'playing' && !clampMode && !targetMode;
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
  } else if (clampMode) {
    const s = clampMode.sign > 0 ? '＋2' : '−2';
    hint = '点击一块压力表';
    sig = `clamp:${clampMode.sign}:${clampMode.origin}`;
    text = `黄铜微调夹 <b>${s}</b> → 选压力表`;
    actions = '<button type="button" class="prompt-btn" data-prompt-action="cancel-clamp">取消</button>';
  } else if (targetMode) {
    const card = getCard(targetMode.cardId);
    hint = '选择一个高亮目标';
    sig = `target:${targetMode.cardId}:${targetMode.cell}:${targetMode.options.join(',')}`;
    text = `【${esc(card.keyword)}】→ 选目标`;
    actions =
      (card.id === '07'
        ? '<button type="button" class="prompt-btn" data-prompt-action="skip-target">跳过拨齿</button>'
        : '') +
      '<button type="button" class="prompt-btn" data-prompt-action="cancel-target">取消</button>';
  } else if (state.phase === 'postPlay') {
    hint = '终局前最后机会：用夹，或直接结算';
    sig = `post:${state.clamp.available}:${state.turnNo}`;
    text = state.clamp.available
      ? '终局前最后一次拨夹机会：+2 / −2 / 直接结算'
      : '落子已定 · 直接结算';
    actions = state.clamp.available
      ? '<button type="button" class="prompt-btn plus" data-prompt-action="clamp-select" data-sign="2">+2</button>' +
        '<button type="button" class="prompt-btn minus" data-prompt-action="clamp-select" data-sign="-2">−2</button>' +
        '<button type="button" class="prompt-btn primary" data-prompt-action="end-turn">直接结算</button>'
      : '<button type="button" class="prompt-btn primary" data-prompt-action="end-turn">直接结算</button>';
  } else if (selectedCardId) {
    const card = getCard(selectedCardId);
    const needsTarget = ['04', '06', '07'].includes(card.id);
    hint = needsTarget ? '选一个空槽（落子后选目标）' : '选一个空槽落子';
    sig = `selected:${selectedCardId}:${state.turnNo}`;
    text = `【${esc(card.keyword)}】→ 空槽落子`;
    actions = '<button type="button" class="prompt-btn" data-prompt-action="cancel-select">收回</button>';
  } else {
    hint = '先选一张手牌';
  }

  dom.hintText.textContent = hint;
  setPrompt(sig, text, actions);
}

/* ------------------------------------------------------------------ */
/* 棋盘快照渲染：权重、压力表票据、实时比分                               */
/* ------------------------------------------------------------------ */

function refreshTally(snapshot = viewState) {
  if (!snapshot) return;
  const live = liveTally(snapshot);
  dom.tallyRed.textContent = String(live.redLines);
  dom.tallyBlue.textContent = String(live.blueLines);
}

function refreshWeights(snapshot = viewState) {
  if (!snapshot) return;
  for (let cell = 0; cell < 9; cell++) {
    const wrap = overlay.weights[cell];
    const chip = wrap.firstElementChild;
    const inst = snapshot.board[cell];
    if (!inst) {
      wrap.hidden = true;
      continue;
    }
    wrap.hidden = false;
    if (inst.blank) {
      chip.className = 'weight-chip is-ash';
      chip.innerHTML = '—';
      continue;
    }
    const rv = cardValueInLine(snapshot, cell, inst, `r${cellRow(cell)}`);
    const cv = cardValueInLine(snapshot, cell, inst, `c${cellCol(cell)}`);
    let html = '';
    if (rv === cv) {
      html += `<b>${rv}</b>`;
    } else {
      html += `<span class="w-lab">横</span><b>${rv}</b><span class="w-sep"></span><span class="w-lab">竖</span><b>${cv}</b>`;
    }
    if (inst.shield > 0) html += '<em class="chip-status shield" title="露水护盾">盾</em>';
    if (isProtected(snapshot, cell, inst)) html += '<em class="chip-status immune" title="免疫过载裁剪">免</em>';
    chip.className = `weight-chip is-${inst.owner}${inst.bonus || inst.drain ? ' is-buffed' : ''}`;
    chip.innerHTML = html;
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
    const hasCards = d.red + d.blue > 0;
    const bar = hasCards
      ? `<i class="gr" style="--n:${d.red}"></i><i class="gb" style="--n:${d.blue}"></i>`
      : '<i class="gz"></i>';
    card.innerHTML =
      `<span class="g-row"><b class="g-name">${d.short}</b><b class="g-total${bump}">${d.total}</b><small class="g-th${d.threshold > 14 ? ' is-high' : d.threshold < 14 ? ' is-low' : ''}">${d.weld ? '焊' : `/ ${d.threshold}`}</small></span>` +
      `<span class="g-bar">${bar}</span>`;
    gaugePrevTotals[lid] = d.total;
    btn.classList.toggle('danger', Boolean(d.overloaded));
    btn.classList.toggle('is-weld', Boolean(d.weld));
    btn.classList.toggle('is-preview', Boolean(preview));
    btn.classList.toggle('lead-red', d.red > d.blue);
    btn.classList.toggle('lead-blue', d.blue > d.red);
  }
  refreshGaugeModes();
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
  const canPlace = myPlaying && !busy && Boolean(selectedCardId) && !targetMode && !clampMode;
  const targetSet = targetMode ? new Set(targetMode.options) : null;
  for (let cell = 0; cell < 9; cell++) {
    const btn = overlay.cells[cell];
    const inst = viewState?.board[cell];
    const cls = ['cell-hit', inst ? 'occupied' : 'empty'];
    if (!inst && canPlace) cls.push('playable');
    if (targetSet && targetSet.has(cell)) cls.push('target-candidate');
    if (previewCutSet.has(cell)) cls.push('preview-cut');
    if (busy) cls.push('is-disabled');
    btn.className = cls.join(' ');

    let label = `${cellLabel(cell)}，`;
    if (inst) {
      if (inst.blank) label += '空白废纸，0 点，无法再落子';
      else label += `${colorName(inst.owner)}的 ${getCard(inst.cardId).name}`;
    } else {
      label += canPlace ? '空槽，点击落子' : '空槽';
    }
    if (targetSet && targetSet.has(cell)) label += '，可选为异能目标';
    btn.setAttribute('aria-label', label);
  }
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
  dom.handCards.innerHTML = ids
    .map((id, i) => {
      const c = getCard(id);
      return (
        `<button type="button" class="hand-card" data-card-id="${id}" aria-pressed="false" ` +
        `aria-label="手牌 ${i + 1}：${esc(c.name)}，${c.base} 点，${esc(c.keyword)}。按数字键 ${i + 1} 选中">` +
        `<img src="cards/${id}.svg" alt="${esc(c.name)} 卡面" draggable="false" /><span class="hand-key">${i + 1}</span></button>`
      );
    })
    .join('');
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

function cardTooltipHtml(cardId, { cell = null, inst = null, snapshot = null } = {}) {
  const c = getCard(cardId);
  const extra = [];
  if (c.arrow) extra.push(`<span>铜齿箭头 <b>${c.arrow.bonus > 0 ? `+${c.arrow.bonus}` : ''}</b> · 初始${['朝上', '朝右', '朝下', '朝左'][c.arrow.initialDir]}</span>`);
  let cellLine = '';
  if (inst && snapshot) {
    if (inst.blank) {
      cellLine = `<div class="tt-line">此格现在是【空白废纸】· 0 点 · 仍占据格位，不能再落子。</div>`;
    } else {
      const rv = cardValueInLine(snapshot, cell, inst, `r${cellRow(cell)}`);
      const cv = cardValueInLine(snapshot, cell, inst, `c${cellCol(cell)}`);
      const bits = [`横行 <b>${rv}</b> 点`, `纵列 <b>${cv}</b> 点`];
      if (inst.shield > 0) bits.push('【露水护盾】×' + inst.shield);
      if (isProtected(snapshot, cell, inst)) bits.push('免疫裁剪');
      if (inst.rotation !== (c.arrow ? c.arrow.initialDir : 0)) bits.push(`已转 ${(inst.rotation * 90) % 360}°`);
      cellLine = `<div class="tt-line">${cellLabel(cell)} · ${bits.join(' · ')}</div>`;
    }
  }
  return (
    `<div class="tt-head"><h4 class="tt-name">${esc(c.name)}</h4><span class="tt-rarity ${c.rarityKey}">${esc(c.rarity)} · No.${c.id}</span></div>` +
    `<div class="tt-stats"><span>基础 <b>${c.base}</b> 点</span>${extra.join('')}<span class="tt-flow">${esc(c.keyword)}</span></div>` +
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
  const bits = [`红 <span class="tt-red">${d.red}</span>`, `蓝 <span class="tt-blue">${d.blue}</span>`];
  if (d.spark) bits.push(`火星 +${d.spark}`);
  if (d.clamp) bits.push(`铜夹 ${signed(d.clamp)}`);
  const status = d.weld
    ? '<b>压力表已焊死</b>：本局不再触发过载爆表。'
    : d.overloaded
      ? `<b>当前超压 +${d.overage}</b>：需要继续裁剪。`
      : `当前安全，距红线还差 ${Math.max(0, d.threshold - d.total)} 点。`;
  return (
    `<div class="tt-head"><h4 class="tt-name">${LINE_META[lid].label}</h4><span class="tt-rarity">压力表</span></div>` +
    `<div class="tt-stats">${bits.map((b) => `<span>${b}</span>`).join('')}<span>Σ 总压力 <b>${d.total}</b> / 红线 <b>${d.threshold}</b></span></div>` +
    `<p class="tt-effect">${status}</p>` +
    `<div class="tt-line">若压力 <b>&gt;</b> 红线：当场裁剪该线当前点数最高的存活牌；并列最高者全部裁剪。</div>`
  );
}

/* ------------------------------------------------------------------ */
/* 预览：落子预演 / 铜夹预演                                             */
/* ------------------------------------------------------------------ */

function compareCutCells(preState, postState) {
  const out = [];
  for (let c = 0; c < 9; c++) {
    const before = preState.board[c];
    const after = postState.board[c];
    if (before && !before.blank && after && after.blank) out.push(c);
  }
  return out;
}

function applyPreviewVisuals() {
  const pv = previewPlay || previewClamp;
  if (!pv) {
    table.clearGhost();
    table.restoreGauges();
    previewCutSet.clear();
    refreshGaugeTickets(currentStats, { preview: false });
    refreshCellClasses();
    refreshGaugeModes();
    return;
  }
  const stats = computeAllLines(pv.state);
  previewCutSet = new Set(pv.cutCells || []);
  table.setGaugeData(stats);
  refreshGaugeTickets(stats, { preview: true });
  refreshCellClasses();
  refreshGaugeModes();
}

function clearPreviews() {
  previewPlay = null;
  previewClamp = null;
  previewCutSet = new Set();
  if (table) {
    table.clearGhost();
    table.restoreGauges();
  }
  if (currentStats) refreshGaugeTickets(currentStats, { preview: false });
  refreshCellClasses();
  refreshGaugeModes();
}

function clearAllModes() {
  selectedCardId = null;
  targetMode = null;
  clampMode = null;
  hoverCell = null;
  clearPreviews();
  hideTooltip();
}

function setPlayPreview(cardId, cell, target = undefined) {
  if (busy || !state || state.status !== 'playing' || state.turn !== humanColor) return;
  const opts = targetOptions(state, cardId, cell, humanColor);
  let t = target;
  if (opts.length > 0) {
    if (t === undefined || !opts.includes(t)) t = opts[0];
  } else t = undefined;
  let res;
  try {
    res = playCard(state, { cardId, cell, target: t }, { trace: false });
  } catch (err) {
    /* 非法预演位置（比如格子已满）直接清理 */
    return;
  }
  const cutCells = compareCutCells(state, res.state);
  const sameGhost = previewPlay && previewPlay.cardId === cardId && previewPlay.cell === cell && table && table.ghost;
  if (!sameGhost) table.showGhost(cardId, cell);
  previewPlay = { cardId, cell, target: t, state: res.state, cutCells };
  previewClamp = null;
  applyPreviewVisuals();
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
  if (targetMode) {
    if (targetMode.options.includes(cell)) {
      setPlayPreview(targetMode.cardId, targetMode.cell, cell);
      if (inst && inst.blank) return;
    } else {
      clearPreviews();
    }
    if (inst) showTooltip(cardZoomHtml(inst.cardId, { cell, inst, snapshot: viewState }), lastPointer, true);
    return;
  }
  if (clampMode) {
    return;
  }
  if (selectedCardId) {
    if (!inst) {
      setPlayPreview(selectedCardId, cell, undefined);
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
  else if (!busy && selectedCardId && !targetMode && !clampMode) setPlayPreview(selectedCardId, cell, undefined);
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
  if (targetMode) {
    if (!targetMode.options.includes(cell)) {
      toast('请选择一个高亮的异能与目标。');
      return;
    }
    const { cardId, cell: originCell } = targetMode;
    targetMode = null;
    clearPreviews();
    humanPlay({ cardId, cell: originCell, target: cell });
    return;
  }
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
  const opts = targetOptions(state, selectedCardId, cell, humanColor);
  if (opts.length > 1) {
    targetMode = {
      cardId: selectedCardId,
      cell,
      options: opts,
      name: getCard(selectedCardId).keyword,
    };
    clearPreviews();
    sfx.select();
    updateChrome();
    refreshCellClasses();
    return;
  }
  const action = { cardId: selectedCardId, cell };
  if (opts.length === 1) action.target = opts[0];
  humanPlay(action);
}

/* ------------------------------------------------------------------ */
/* 手牌点击 / 悬停                                                       */
/* ------------------------------------------------------------------ */

function selectHandCard(cardId) {
  if (busy || !state || state.status !== 'playing' || state.turn !== humanColor || state.phase !== 'playing' || clampMode || targetMode) return;
  if (selectedCardId === cardId) {
    selectedCardId = null;
    clearPreviews();
    sfx.turn();
    renderHand(state);
    updateChrome();
    return;
  }
  selectedCardId = cardId;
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
  targetMode = null;
  clearPreviews();
  hideTooltip();
  sfx.turn();
  renderHand(state);
  updateChrome();
  refreshCellClasses();
}

function skipTargetSelection() {
  if (!targetMode || targetMode.cardId !== '07') return;
  const { cardId, cell } = targetMode;
  targetMode = null;
  clearPreviews();
  sfx.select();
  humanPlay({ cardId, cell, skipTarget: true });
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
/* 模式：目标 / 微调夹                                                   */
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
  targetMode = null;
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

function cancelTargetMode() {
  if (!targetMode) return;
  targetMode = null;
  clearPreviews();
  sfx.turn();
  updateChrome();
  refreshCellClasses();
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
      case 'shield':
        spawnFloatAtCell('露水护盾', ev.targetCell, 'teal');
        break;
      case 'steal':
        spawnFloatAtCell('−2', ev.targetCell, 'danger');
        spawnFloatAtCell('谷鸟 +2', ev.cell, '', -22);
        break;
      case 'rotate':
        spawnFloatAtCell(ev.arrowGain ? '齿轮 +1' : '转 90°', ev.targetCell, '');
        break;
      case 'whirl':
        spawnFloatAtCell('齿轮齐转', ev.cell, 'teal');
        break;
      case 'pepperRight':
        spawnFloatAtCell('+1', ev.targetCell, '');
        break;
      case 'alarm':
        spawnFloatAtGauge('红线 −2', ev.line, 'danger');
        break;
      case 'spark':
        spawnFloatAtGauge('火星 +3', ev.line, 'danger');
        break;
      case 'reclaim':
        spawnFloatAtCell(`+${ev.gain}`, ev.cell, '');
        break;
      case 'weld':
        for (const lid of ev.lines) spawnFloatAtGauge('已焊死', lid, 'teal');
        break;
      case 'clamp':
        spawnFloatAtGauge(ev.value > 0 ? '+2 增压' : '−2 泄压', ev.line, ev.value > 0 ? 'danger' : 'teal');
        break;
      case 'burst': {
        for (const cell of ev.cutCells || []) spawnFloatAtCell('裁成废纸', cell, 'danger', -8);
        for (const cell of ev.shieldCells || []) spawnFloatAtCell('护盾碎裂', cell, 'teal', -8);
        for (const b of ev.buffed || []) spawnFloatAtCell('留白 +4', b.cell, '', -26);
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

async function animateSteps(steps, ep, actor) {
  for (const step of steps) {
    if (ep !== actionEpoch) return false;
    if (step.kind === 'place') {
      await table.syncBoard(step.state, { entryCell: step.cell, animate: true });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshCellClasses();
      refreshGaugeModes();
      if (!(await waitAnimation(70, ep))) return false;
    } else if (step.kind === 'onPlay') {
      await table.syncBoard(step.state, { animate: true });
      if (ep !== actionEpoch) return false;
      viewState = step.state;
      currentStats = computeAllLines(step.state);
      refreshWeights(step.state);
      refreshGaugeTickets(currentStats, { preview: false });
      refreshTally(step.state);
      refreshCellClasses();
      refreshGaugeModes();
      appendStepLogs(step, actor);
      applyEventSfx(step.events);
      spawnEventFloats(step);
      await table.playEvents(step.events);
      if (ep !== actionEpoch) return false;
      if (!(await waitAnimation(75, ep))) return false;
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
      if (ev.cutCells?.length) sfx.cut();
      if (!(await waitAnimation(150, ep))) return false;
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
  targetMode = null;
  clampMode = null;
  hideTooltip();
  previewPlay = null;
  previewClamp = null;
  previewCutSet = new Set();
  if (table) table.clearGhost();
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
  dom.screenResult.scrollTop = 0;
  busy = false;
  updateChrome();
  refreshGuidance();
  lastFocusedBeforeOverlay = null;
  setTimeout(() => {
    const btn = $('[data-result-action="again"]', dom.resultPane);
    btn?.focus({ preventScroll: true });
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
    targetMode = null;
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
  targetMode = null;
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
  targetMode = null;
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
    title = '六线持平，茶凉了一半。';
    sub = '战线数与盘面存活身价总和都完全相同，此局作和。';
  } else {
    const humanWon = r.winner === humanColor;
    title = humanWon ? '这一桌，归你了。' : `${activePersona.name}收走了这一局。`;
    titleCls = humanWon ? 'is-red' : 'is-blue';
    if (humanWon) titleCls = humanColor === 'red' ? 'is-red' : 'is-blue';
    else titleCls = aiColor === 'red' ? 'is-red' : 'is-blue';
    const wc = colorName(r.winner);
    if (r.decidedBy === 'total') sub = `六条战线打成 ${r.redLines} : ${r.blueLines}，${wc}以盘面存活卡牌身价总和较高取胜。`;
    else sub = `${wc}赢下更多战线：红方 ${r.redLines} 条，蓝方 ${r.blueLines} 条。`;
  }
  const lineNames = { r0: 'R1', r1: 'R2', r2: 'R3', c0: 'C1', c1: 'C2', c2: 'C3' };
  const linesHtml = LINE_IDS.map((lid) => {
    const l = r.lines[lid];
    const name = LINE_META[lid];
    const lineCls = l.winner ? (l.winner === 'red' ? 'won-red' : 'won-blue') : '';
    const winText = l.winner ? `${colorName(l.winner)} 赢线` : l.red === 0 && l.blue === 0 ? '无人得分' : '平局';
    return (
      `<div class="result-line ${lineCls}">` +
      `<div class="rl-top"><span class="rl-name">${lineNames[lid]}<small>${name.type === 'row' ? '横行' : '纵列'}</small></span>` +
      `<span class="rl-winner ${l.winner || ''}">${winText}</span></div>` +
      `<div class="rl-score"><span class="rr">${l.red}</span><span class="rmid">:</span><span class="rb">${l.blue}</span></div></div>`
    );
  }).join('');

  const motto =
    r.decidedBy === 'lines'
      ? '六线定局 · 赢下更多战线的一方胜出'
      : r.decidedBy === 'total'
        ? '六线打平 · 盘面身价总和定胜负'
        : '六线持平 · 身价亦持平，作和';
  const tbWinner = r.decidedBy === 'total' ? ` · ${colorName(r.winner)}胜` : '';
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
    `<div class="rs-side red"><span>红方战线</span><strong>${r.redLines}</strong></div>` +
    `<span class="rs-colon">:</span>` +
    `<div class="rs-side blue"><strong>${r.blueLines}</strong><span>蓝方战线</span></div>` +
    `</div>` +
    `<div class="result-lines">${linesHtml}</div>` +
    `<div class="result-tiebreak"><span>盘面存活卡牌身价总和（每张牌取横/竖较高身价计一次）</span><b>红方 ${r.redTotal} · 蓝方 ${r.blueTotal}${tbWinner}</b></div>` +
    `<blockquote class="result-quote"><p>「${esc(personaQuote)}」</p><cite>— ${esc(activePersona.name)} · ${esc(activePersona.title)}</cite></blockquote>` +
    `<div class="result-actions">` +
    `<button type="button" class="btn btn-primary" data-result-action="again"><span class="btn-main">再来一局</span></button>` +
    `<button type="button" class="btn btn-ghost" data-result-action="adjust">调整牌组</button>` +
    `<button type="button" class="btn btn-text" data-result-action="title">回到封面</button>` +
    `</div>`;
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
  dom.screenResult.hidden = true;
  dom.app.classList.remove('mode-game');
  dom.app.classList.add('mode-title');
  setupOrigin = null;
  hoveredHandId = null;
  hidePersonaLine();
  if (table) table.clearGhost();
  // 中断可能在途的结算动画；界面的下一次开局会重新 reset。
  dom.sceneShell.classList.remove('is-thinking');
}

/* ------------------------------------------------------------------ */
/* 开始新局                                                              */
/* ------------------------------------------------------------------ */

async function startMatch({ side = chosenSide, cards = null, rng = null, opponent = chosenOpponent } = {}) {
  const useDeck = [...(cards || deck)];
  if (!validateDeck(useDeck).ok) {
    toast('需要恰好八张不重复的风物，才能落座开牌。');
    return;
  }
  const ep = ++actionEpoch;
  sfx.ensure();
  const persona = getPersona(opponent);
  humanColor = side === 'blue' ? 'blue' : 'red';
  aiColor = otherColor(humanColor);
  chosenSide = humanColor;
  chosenOpponent = persona.id;
  activePersona = persona;
  deck = [...useDeck];
  savePreferences();

  busy = true;
  selectedCardId = null;
  targetMode = null;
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
  setupOrigin = null;

  const actualRng = rng || Math.random;
  let newState;
  try {
    newState = createGame(useDeck, [...persona.deck], { rng: actualRng });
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
    `牌局开始 · 对手【${persona.name} · ${persona.title}】${state.clamp.available ? '；蓝方持有黄铜微调夹。' : '。'}`,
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
    startMatch({ side: humanColor, cards: [...deck] });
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
    else if (action === 'cancel-target') cancelTargetMode();
    else if (action === 'skip-target') skipTargetSelection();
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
    startMatch({ side, cards, opponent: chosenOpponent });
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
      if (targetMode) {
        cancelTargetMode();
        e.preventDefault();
      } else if (clampMode) {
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
      if (!canHumanAct() || state.phase !== 'playing' || clampMode || targetMode) return;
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
  targetMode = null;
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
      targetMode,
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
      liveTally,
      legalPlayActions,
      targetOptions,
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
