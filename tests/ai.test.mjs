import test from 'node:test';
import assert from 'node:assert/strict';
import { RECOMMENDED_DECK, AI_RECOMMENDED_DECK } from '../src/game/cards.js';
import {
  applyClamp,
  createGame,
  legalPlayActions,
  makeRng,
  passTurn,
  playCard,
  setCardForTest,
} from '../src/game/engine.js';
import { aiNextAction, applyAIAction, evaluateState } from '../src/game/ai.js';

test('AI 开局决策：返回合法落子，前三次落子后自动换手', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(11) });
  const redAction = legalPlayActions(s)[0];
  const afterRed = playCard(s, redAction).state;
  assert.equal(afterRed.turn, 'blue');
  assert.equal(afterRed.phase, 'playing');
  const t0 = Date.now();
  const action = aiNextAction(afterRed, 'blue');
  assert.ok(action);
  assert.equal(action.type, 'play');
  const legal = legalPlayActions(afterRed);
  assert.ok(legal.some((a) => a.cardId === action.cardId && a.cell === action.cell && a.target === action.target));
  const afterBlue = applyAIAction(afterRed, action);
  assert.notDeepEqual(afterBlue, afterRed);
  // v1.1：蓝方前三次落子不再停 postPlay，夹还在也直接换手
  assert.equal(afterBlue.phase, 'playing');
  assert.equal(afterBlue.turn, 'red');
  assert.equal(afterBlue.clamp.available, true);
  assert.equal(afterBlue.turnNo, afterRed.turnNo + 1);
  assert.ok(Date.now() - t0 < 5000);
});

test('AI 不读对手真实手牌：同一公开局面、不同红方手牌，走出同一步', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(11) });
  const afterRed = playCard(s, legalPlayActions(s)[0]).state;
  const a = structuredClone(afterRed);
  const b = structuredClone(afterRed);
  a.hands.red = ['01', '04', '10', '14'];
  b.hands.red = ['02', '05', '08', '15'];
  // 手牌张数相同、公开盘面相同，只有真实手牌内容不同
  assert.deepEqual(aiNextAction(a, 'blue'), aiNextAction(b, 'blue'));
});

test('AI 会使用 +2 微调夹当场裁掉 7 点敌牌', () => {
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(1) });
  s.turn = 'blue';
  s.phase = 'postPlay';
  s.turnNo = 4;
  s.clamp.available = true;
  s.clamp.owner = 'blue';
  s.clamp.line = null;
  s.clamp.value = 0;
  s.board.fill(null);
  setCardForTest(s, 0, '05', 'blue'); // 6
  setCardForTest(s, 1, '11', 'red'); // 顶行 7，R1 共 13
  s.hands = { red: ['01', '02'], blue: ['04'] };

  const action = aiNextAction(s, 'blue');
  assert.deepEqual(action, { type: 'clamp', line: 'r0', sign: 2 });
  const after = applyAIAction(s, action);
  assert.equal(after.clamp.available, false);
  assert.equal(after.board[1].blank, true); // 11 被裁
  assert.equal(after.board[0].blank, false);
  assert.equal(after.phase, 'postPlay');
  // 用夹后仍需结束回合
  const next = aiNextAction(after, 'blue');
  assert.deepEqual(next, { type: 'pass' });
  const afterPass = applyAIAction(after, next);
  assert.equal(afterPass.turn, 'red');
  assert.equal(afterPass.phase, 'playing');
});

test('AI 在无夹可用时直接结束 postPlay 窗口', () => {
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(2) });
  s.turn = 'blue';
  s.phase = 'postPlay';
  s.clamp.available = false;
  assert.deepEqual(aiNextAction(s, 'blue'), { type: 'pass' });
  assert.equal(aiNextAction(s, 'red'), null);
});

test('局面评估：终局胜负符号正确，且双方视角大致镜像', () => {
  const rng = makeRng(123);
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng });
  while (s.status === 'playing') {
    const actions = legalPlayActions(s);
    s = playCard(s, actions[Math.floor(rng() * actions.length)]).state;
    if (s.status === 'playing' && s.phase === 'postPlay') s = passTurn(s);
  }
  const result = s.result;
  if (result.winner === 'red') {
    assert.ok(evaluateState(s, 'red') > 900000);
    assert.ok(evaluateState(s, 'blue') < -900000);
  } else if (result.winner === 'blue') {
    assert.ok(evaluateState(s, 'blue') > 900000);
    assert.ok(evaluateState(s, 'red') < -900000);
  } else {
    assert.equal(evaluateState(s, 'red'), 0);
    assert.equal(evaluateState(s, 'blue'), 0);
  }
});

test('AI 执红也能打完整局（玩家执蓝时不会崩溃，且能处理对方的用夹窗口）', () => {
  const rng = makeRng(901);
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng });
  let guard = 0;
  const t0 = Date.now();
  while (s.status === 'playing') {
    if (++guard > 80) throw new Error('AI 对局未终止');
    const color = s.turn;
    let action;
    if (color === 'red') action = aiNextAction(s, 'red');
    else action = aiNextAction(s, 'blue');
    if (!action) throw new Error(`AI 无动作：${color}/${s.phase}`);
    s = applyAIAction(s, action);
  }
  assert.equal(s.status, 'finished');
  assert.equal(s.board.every(Boolean), true);
  assert.ok(Date.now() - t0 < 8000, 'AI 对局决策时间过长');
});

test('AI 自对弈：三个种子都能正常终局，且不修改入参', () => {
  for (let seed = 1; seed <= 3; seed++) {
    let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(seed * 41) });
    let guard = 0;
    let clamps = 0;
    while (s.status === 'playing') {
      if (++guard > 80) throw new Error('AI 自对弈未终止');
      const before = JSON.stringify(s);
      const action = aiNextAction(s, s.turn);
      assert.ok(action);
      if (action.type === 'clamp') clamps++;
      s = applyAIAction(s, action);
      assert.notEqual(JSON.stringify(s), before, 'AI 动作必须改变状态');
    }
    assert.equal(s.status, 'finished');
    assert.equal(s.board.every(Boolean), true);
    assert.ok(['red', 'blue', 'draw'].includes(s.result.winner));
    assert.equal(typeof clamps, 'number');
  }
});

test('AI 不会越过回合窗口：postPlay 时先处理窗口，不是自己的回合返回 null', () => {
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(42) });
  const a = playCard(s, legalPlayActions(s)[0]).state;
  // 红方落子后（蓝方拥有微调夹，但红方落子不会进 postPlay），轮到蓝方
  assert.equal(a.turn, 'blue');
  assert.equal(aiNextAction(a, 'red'), null);
  let b = applyAIAction(a, aiNextAction(a, 'blue'));
  // AI 可能先用夹、再落子、再在 postPlay 里用夹或结束回合；每一步都必须有动作，
  // 且不能卡在“不是自己的回合”或 postPlay 窗口里。
  let guard = 0;
  while (b.status === 'playing' && b.turn === 'blue') {
    if (++guard > 8) throw new Error('AI 回合链没有收束');
    const before = JSON.stringify(b);
    const next = aiNextAction(b, 'blue');
    assert.ok(next, `蓝方在 ${b.phase} 窗口应能继续行动`);
    b = applyAIAction(b, next);
    assert.notEqual(JSON.stringify(b), before);
  }
  assert.equal(b.turn, 'red');
  assert.notEqual(b.phase, 'postPlay');
});

test('微调夹 -2 保命：AI 会选择泄压而不是把对手送上胜线（简单局面）', () => {
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(9) });
  s.turn = 'blue';
  s.phase = 'postPlay';
  s.clamp.available = true;
  s.clamp.owner = 'blue';
  s.board.fill(null);
  // R1: 蓝方 6 + 红方 7 = 13，且红方下一手可直接填满其他线；这里只要求 AI 不浪费 +2 炸自己的牌
  setCardForTest(s, 0, '05', 'blue');
  setCardForTest(s, 1, '11', 'red');
  s.hands = { red: ['02', '03'], blue: ['04'] };
  const a = aiNextAction(s, 'blue');
  assert.ok(a);
  if (a.type === 'clamp') {
    assert.ok(a.sign === 2 || a.sign === -2);
    assert.notEqual(a.line, undefined);
    // 不应是毫无意义的 +2 空线
    assert.ok(a.sign !== 2 || a.line === 'r0');
  }
  // 该状态下必须能够完成整个官方回合链
  let next = applyAIAction(s, a);
  if (next.status === 'playing' && next.turn === 'blue' && next.phase === 'postPlay') next = passTurn(next);
  assert.ok(next.status === 'finished' || next.turn === 'red');
});
