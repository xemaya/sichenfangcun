/**
 * 对手 AI · 西堤街坊牌手
 * 轻量启发式推演：给所有「手牌 × 空槽 × 目标」评分，选择对己方最有利的落子。
 * 微调夹在落子前评分；终局前的 postPlay 窗口则逐一比较 6 条战线 × ±2。
 * 没有随机数（同局面必走同一步），也绝不读取对方手牌：
 * 只读公开盘面、战线读数与自己的手牌，用高危压力区启发式估算风险。
 */
import { getCard } from './cards.js';
import {
  LINE_IDS,
  applyClamp,
  cardPoints,
  computeLineData,
  legalPlayActions,
  passTurn,
  playCard,
} from './engine.js';

const WIN = 1_000_000;
const CLAMP_SHORTLIST = 2;
const CLAMP_PLAYS_PER_LINE = 3;

/** 从指定视角评估当前或已终局局面。 */
export function evaluateState(state, perspective = 'blue') {
  if (state.status === 'finished' && state.result) {
    const r = state.result;
    if (r.winner === 'draw') return 0;
    const win = r.winner === perspective;
    const lineDiff = (perspective === 'red' ? r.redLines - r.blueLines : r.blueLines - r.redLines);
    const totalDiff = (perspective === 'red' ? r.redTotal - r.blueTotal : r.blueTotal - r.redTotal);
    return (win ? WIN : -WIN) + totalDiff * 8 + lineDiff * 12;
  }
  let value = 0;
  let ownPoints = 0;
  let oppPoints = 0;
  for (let cell = 0; cell < 9; cell++) {
    const inst = state.board[cell];
    if (!inst || inst.blank) continue;
    const p = cardPoints(state, cell, inst);
    if (inst.owner === perspective) ownPoints += p;
    else oppPoints += p;
  }
  // 胜负只看存活牌点数，因此点数差是主权重；战线差只作为压力形势的参考。
  value += (ownPoints - oppPoints) * 9;
  for (const lid of LINE_IDS) {
    const d = computeLineData(state, lid);
    const own = perspective === 'red' ? d.red : d.blue;
    const other = perspective === 'red' ? d.blue : d.red;
    const diff = own - other;
    if (diff > 0) value += 6 + Math.min(diff, 12) * 0.4;
    else if (diff < 0) value -= 6 + Math.min(-diff, 12) * 0.4;

    if (d.weld) continue;

    // 不读对方手牌，只读公开的战线读数：
    // 1) 己方最高牌若在红线前 4 点内，下一手就可能被人推爆裁掉 —— 扣风险分。
    // 2) 己方若有 01 留白，则应主动把这条线的压力往红线推（每次爆表 +4）。
    let ownMax = 0;
    let oppMax = 0;
    let ownPaper = false;
    for (const c of d.cards) {
      if (c.blank) continue;
      if (c.owner === perspective) {
        ownMax = Math.max(ownMax, c.value);
        if (c.cardId === '01') ownPaper = true;
      } else {
        oppMax = Math.max(oppMax, c.value);
      }
    }
    const margin = d.threshold - d.total;
    const danger = Math.min(4, Math.max(0, 4 - margin));
    if (danger > 0 && ownMax > 0 && ownMax >= oppMax) {
      value -= (ownMax * 1.15 + 2) * danger * 0.55;
    }
    if (ownPaper) value += 4 + danger * 2.2;
  }
  return value;
}

function safeApplyClamp(state, line, sign) {
  return applyClamp(state, line, sign, { trace: false }).state;
}
function safePlay(state, action) {
  return playCard(state, action, { trace: false }).state;
}

/** 落子（或任何动作）结束后，把状态推进到“该对方行动”的视角，用于评分。 */
function quickAfterAI(state, aiColor) {
  if (state.status === 'finished') return evaluateState(state, aiColor);
  if (state.turn === aiColor && state.phase === 'postPlay') {
    // 快速评分中假设用夹选择最优：先看结束回合
    let best = evaluateState(passTurn(state), aiColor);
    if (state.clamp.available && state.clamp.owner === aiColor) {
      for (const line of LINE_IDS) {
        for (const sign of [2, -2]) {
          let t = safeApplyClamp(state, line, sign);
          if (t.status !== 'finished') t = passTurn(t);
          best = Math.max(best, evaluateState(t, aiColor));
        }
      }
    }
    return best;
  }
  return evaluateState(state, aiColor);
}

function quickAfterPlay(state, action, aiColor) {
  return quickAfterAI(safePlay(state, action), aiColor);
}

function actionSortKey(action) {
  if (action.type === 'clamp') return `${action.line}:${action.sign}`;
  if (action.type === 'pass') return 'pass';
  return `${action.cardId}:${action.cell}:${action.rotation ?? 0}`;
}

function rankActions(actions) {
  return [...actions].sort((a, b) => actionSortKey(a).localeCompare(actionSortKey(b)));
}

/**
 * 选择当前局面下 AI 的下一步。
 * @param {object} state
 * @param {'red'|'blue'} aiColor
 * @returns {{type:'play',cardId:string,cell:number,target?:number}|{type:'clamp',line:string,sign:number}|{type:'pass'}|null}
 */
export function aiNextAction(state, aiColor = 'blue') {
  if (!state || state.status !== 'playing' || state.turn !== aiColor) return null;
  if (state.phase === 'postPlay') return choosePostPlay(state, aiColor);
  if (state.phase !== 'playing') return null;
  return choosePlaying(state, aiColor);
}

function chooseBestPlay(state, aiColor) {
  const actions = rankActions(legalPlayActions(state));
  if (actions.length === 0) return { action: null, score: -Infinity };
  let best = { action: actions[0], score: -Infinity };
  for (const action of actions) {
    const score = quickAfterPlay(state, action, aiColor);
    if (score > best.score + 1e-9) best = { action, score };
  }
  return best;
}

function choosePlaying(state, aiColor) {
  const base = chooseBestPlay(state, aiColor);
  if (!base.action) return null;
  if (!(state.clamp.available && state.clamp.owner === aiColor)) return base.action;

  // 落子前用夹：排出 12 种微调夹 × 最佳落子的组合，只看前 2 种（不读对方手牌）。
  const clampCandidates = [];
  for (const line of LINE_IDS) {
    for (const sign of [2, -2]) {
      let afterClamp = safeApplyClamp(state, line, sign);
      if (afterClamp.status === 'finished') {
        clampCandidates.push({
          clamp: { type: 'clamp', line, sign },
          q: evaluateState(afterClamp, aiColor),
          plays: [],
          terminal: true,
        });
        continue;
      }
      if (afterClamp.turn !== aiColor || afterClamp.phase !== 'playing') continue;
      const plays = legalPlayActions(afterClamp);
      if (plays.length === 0) continue;
      const ranked = plays
        .map((action) => ({ action, q: quickAfterPlay(afterClamp, action, aiColor) }))
        .sort((a, b) => b.q - a.q || actionSortKey(a.action).localeCompare(actionSortKey(b.action)))
        .slice(0, CLAMP_PLAYS_PER_LINE);
      clampCandidates.push({
        clamp: { type: 'clamp', line, sign },
        q: ranked[0].q,
        plays: ranked,
        terminal: false,
      });
    }
  }
  clampCandidates.sort((a, b) => b.q - a.q || actionSortKey(a.clamp).localeCompare(actionSortKey(b.clamp)));

  let bestClamp = null;
  let bestClampScore = -Infinity;
  for (const cand of clampCandidates.slice(0, CLAMP_SHORTLIST)) {
    const candBest = cand.terminal ? cand.q : Math.max(...cand.plays.map((p) => p.q));
    // 很保守地偏向“把夹留到下一手”：只有明显更好才在落子前用掉。
    if (candBest > bestClampScore) {
      bestClampScore = candBest;
      bestClamp = cand.clamp;
    }
  }
  if (bestClamp && bestClampScore > base.score + 3) return bestClamp;
  return base.action;
}

function choosePostPlay(state, aiColor) {
  if (!(state.clamp.available && state.clamp.owner === aiColor)) return { type: 'pass' };

  let passState = passTurn(state);
  let bestAction = { type: 'pass' };
  let bestScore = evaluateState(passState, aiColor);

  for (const line of LINE_IDS) {
    for (const sign of [2, -2]) {
      let t = safeApplyClamp(state, line, sign);
      if (t.status === 'finished') {
        const v = evaluateState(t, aiColor);
        if (v > bestScore + 0.5) {
          bestScore = v;
          bestAction = { type: 'clamp', line, sign };
        }
        continue;
      }
      t = passTurn(t);
      const v = evaluateState(t, aiColor);
      if (v > bestScore + 0.5) {
        bestScore = v;
        bestAction = { type: 'clamp', line, sign };
      }
    }
  }
  return bestAction;
}

/** 执行一个 AI 动作（并应用），方便测试与无 UI 回放。 */
export function applyAIAction(state, action) {
  if (!action) return state;
  if (action.type === 'play') return safePlay(state, action);
  if (action.type === 'clamp') return safeApplyClamp(state, action.line, action.sign);
  if (action.type === 'pass') return passTurn(state);
  throw new Error(`未知 AI 动作：${action.type}`);
}
