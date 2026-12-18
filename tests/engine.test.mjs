import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, BOILER_ACTIONS, RECOMMENDED_DECK, AI_RECOMMENDED_DECK, WHITE_DECK, getCard, validateDeck } from '../src/game/cards.js';
import {
  BASE_THRESHOLD,
  LINE_IDS,
  applyClamp,
  cardPorts,
  cardValueInLine,
  cellLabel,
  cellLines,
  computeAllLines,
  computeFinalScores,
  computeLineData,
  createGame,
  isProtected,
  legalPlayActions,
  makeRng,
  passTurn,
  playCard,
  setCardForTest,
  createEmptyLines,
  rotateDirection,
} from '../src/game/engine.js';

const RED_DECK = ['01', '02', '03', '04', '05', '06', '07', '08'];
const BLUE_DECK = ['09', '10', '11', '12', '13', '14', '15', '02'];

function fresh(redHand = [], blueHand = []) {
  const filler = (deck, hand) => {
    const base = [...new Set([...hand, ...deck])].slice(0, 8);
    for (const id of deck) if (base.length < 8 && !base.includes(id)) base.push(id);
    return base;
  };
  const s = createGame(filler(RED_DECK, redHand), filler(BLUE_DECK, blueHand), { rng: makeRng(100) });
  s.hands = { red: [...redHand], blue: [...blueHand] };
  if (s.hands.red.length === 0) s.hands.red.push('01');
  if (s.hands.blue.length === 0) s.hands.blue.push('03');
  s.phase = 'playing';
  s.turn = 'red';
  s.turnNo = 1;
  return s;
}

function put(s, cell, cardId, owner, overrides = {}) {
  return setCardForTest(s, cell, cardId, owner, overrides);
}

function makeBlank(s, cell, cardId, owner) {
  put(s, cell, cardId, owner);
  const inst = s.board[cell];
  inst.blank = true;
  inst.bonus = 0;
  inst.drain = 0;
  inst.shield = 0;
  return s;
}

test('v1.2 零文字卡：15 张卡、5 种锅炉动作、1~4 个铜嘴端口', () => {
  assert.equal(CARDS.length, 15);
  assert.deepEqual(CARDS.map((c) => c.id), Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0')));
  assert.equal(new Set(CARDS.map((c) => c.name)).size, 15);
  assert.equal(CARDS.filter((c) => c.rarity === '普通').length, 7);
  assert.equal(CARDS.filter((c) => c.rarity === '稀有').length, 4);
  assert.equal(CARDS.filter((c) => c.rarity === '神兽').length, 4);
  assert.deepEqual(Object.keys(BOILER_ACTIONS).sort(), ['boost', 'relief', 'shift', 'siphon', 'valve']);
  for (const c of CARDS) {
    assert.ok(BOILER_ACTIONS[c.action], `${c.name} 缺少锅炉动作`);
    assert.ok(c.ports.length >= 1 && c.ports.length <= 4, `${c.name} 的铜嘴必须 1~4 个`);
    assert.equal(new Set(c.ports).size, c.ports.length);
    assert.ok(c.faceValue);
    assert.equal(c.arrow, undefined);
  }
  assert.equal(CARDS.find((c) => c.id === '08').bias.dir, 'right');
  assert.equal(CARDS.find((c) => c.id === '14').bias.dir, 'up');
  assert.equal(validateDeck(RECOMMENDED_DECK).ok, true);
  assert.equal(validateDeck(AI_RECOMMENDED_DECK).ok, true);
  assert.equal(validateDeck(RECOMMENDED_DECK.slice(0, 7)).ok, false);
});

test('开局：双方从 8 张卡组抽 5，红方先手，蓝方持一次微调夹', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(7) });
  assert.equal(s.hands.red.length, 5);
  assert.equal(s.hands.blue.length, 5);
  assert.equal(s.decks.red.length, 3);
  assert.equal(s.decks.blue.length, 3);
  assert.equal(new Set([...s.hands.red, ...s.decks.red]).size, 8);
  assert.equal(s.turn, 'red');
  assert.equal(s.phase, 'playing');
  assert.equal(s.clamp.owner, 'blue');
  assert.equal(s.clamp.available, true);
  assert.equal(s.status, 'playing');
  for (const lid of LINE_IDS) {
    const d = computeLineData(s, lid);
    assert.equal(d.total, 0);
    assert.equal(d.threshold, BASE_THRESHOLD);
    assert.equal(d.overloaded, false);
  }
});

test('端口方向随 90° 旋转：有铜嘴的方向转，没铜嘴的方向保持平滑', () => {
  assert.equal(rotateDirection('up', 1), 'right');
  assert.equal(rotateDirection('right', 1), 'down');
  const inst = { cardId: '04', rotation: 1 };
  assert.deepEqual(cardPorts(inst).sort(), ['down', 'right'].sort());
  const inst2 = { cardId: '08', rotation: 0 };
  assert.deepEqual(cardPorts(inst2), ['right']);
  inst2.rotation = 2;
  assert.deepEqual(cardPorts(inst2), ['left']);
});

test('08 偏压：右侧端口朝横时 8/4，旋转后切换为 4/8', () => {
  const s = fresh([], []);
  put(s, 1, '08', 'blue', { rotation: 0 });
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 8);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'c1'), 4);
  s.board[1].rotation = 1;
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 4);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'c1'), 8);
});

test('02 增压光环：只给端口相邻的己方牌 +2；旋转后方向也跟着转', () => {
  const s = fresh([], []);
  put(s, 1, '02', 'red');
  put(s, 0, '04', 'red'); // 左侧 → +2
  put(s, 2, '04', 'red'); // 右侧 → +2
  put(s, 4, '04', 'red'); // 下方空向 → 不+
  put(s, 5, '04', 'blue'); // 敌方 → 不+
  assert.equal(cardValueInLine(s, 0, s.board[0], 'r0'), 3);
  assert.equal(cardValueInLine(s, 2, s.board[2], 'r0'), 3);
  assert.equal(cardValueInLine(s, 4, s.board[4], 'r1'), 1);
  assert.equal(cardValueInLine(s, 5, s.board[5], 'c2'), 1);
  s.board[1].rotation = 1; // 左右 → 上下
  assert.equal(cardValueInLine(s, 4, s.board[4], 'c1'), 3);
  assert.equal(cardValueInLine(s, 0, s.board[0], 'r0'), 1);
});

test('03 增压喷气：上下端口相邻的牌不分敌我各 +2', () => {
  const s = fresh(['03'], []);
  put(s, 1, '04', 'blue');
  put(s, 7, '04', 'red');
  const res = playCard(s, { cardId: '03', cell: 4 });
  const after = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(after.board[1].bonus, 2);
  assert.equal(after.board[7].bonus, 2);
  assert.equal(cardValueInLine(after, 1, after.board[1], 'r0'), 3);
  assert.equal(cardValueInLine(after, 7, after.board[7], 'r2'), 3);
  const injects = res.steps.find((st) => st.kind === 'onPlay').events.filter((e) => e.type === 'inject');
  assert.equal(injects.length, 2);
  assert.deepEqual(injects.map((e) => e.direction).sort(), ['down', 'up']);
  assert.equal(computeLineData(res.state, 'c1').total, 10); // 1+4+1+2+2
  assert.equal(res.steps.some((st) => st.kind === 'burst'), false);
});

test('04 固封：只给上方与右方的己方邻居扣防爆栓', () => {
  const s = fresh(['04'], []);
  for (const cell of [1, 3, 5, 7]) put(s, cell, '04', cell === 5 ? 'blue' : 'red');
  const res = playCard(s, { cardId: '04', cell: 4 });
  const after = res.state;
  assert.equal(after.board[1].shield, 1); // 上方己方
  assert.equal(after.board[5].shield, 0); // 右方但敌方
  assert.equal(after.board[3].shield, 0); // 左方
  assert.equal(after.board[7].shield, 0); // 下方
  const shields = res.steps.find((st) => st.kind === 'onPlay').events.filter((e) => e.type === 'shield');
  assert.equal(shields.length, 1);
  assert.equal(shields[0].direction, 'up');
});

test('05 限阀：左右横标只降本横行红线；满 12 即爆', () => {
  const s = fresh(['05'], []);
  const res = playCard(s, { cardId: '05', cell: 1 });
  assert.equal(res.state.lines.r0.alarm, 2);
  assert.equal(computeLineData(res.state, 'r0').threshold, 12);
  assert.equal(computeLineData(res.state, 'r1').threshold, 14);
  assert.equal(computeLineData(res.state, 'c1').threshold, 14);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'alarm' && ev.line === 'r0')), true);
});

test('06 抽压：只吸上方的敌方 2 点；下方、己方、无邻牌都不偷', () => {
  let s = fresh(['06'], []);
  put(s, 1, '04', 'blue'); // 上方敌方 1 → 3
  let res = playCard(s, { cardId: '06', cell: 4 });
  let after = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(after.board[1].drain, 2);
  assert.equal(after.board[4].bonus, 2);
  assert.equal(cardValueInLine(after, 1, after.board[1], 'c1'), 0); // 1-2 钳到 0
  assert.equal(cardValueInLine(after, 4, after.board[4], 'r1'), 5);

  s = fresh(['06'], []);
  put(s, 7, '04', 'blue'); // 下方敌方：不理
  put(s, 1, '04', 'red'); // 上方己方：不偷
  res = playCard(s, { cardId: '06', cell: 4 });
  after = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(after.board[7].drain, 0);
  assert.equal(after.board[1].drain, 0);
  assert.equal(after.board[4].bonus, 0);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'steal')), false);
});

test('07 拨向：只拧右侧邻居 90° 并永久 +1；不需要选目标', () => {
  const s = fresh(['07'], []);
  put(s, 5, '08', 'blue', { rotation: 0 }); // 右侧相邻
  put(s, 3, '08', 'blue', { rotation: 0 }); // 左侧，不应被拧
  const actions = legalPlayActions(s);
  assert.equal(actions.every((a) => a.cardId !== '07' || (a.cell >= 0 && !('target' in a))), true);
  assert.equal(actions.some((a) => a.target != null || a.skipTarget), false);
  const res = playCard(s, { cardId: '07', cell: 4 });
  const after = res.state;
  assert.equal(after.board[5].rotation, 1);
  assert.equal(after.board[5].bonus, 1);
  assert.equal(after.board[3].rotation, 0);
  // 08 的偏压也被拧到竖轴；基础 +1 让它纵列 9、横行 5
  assert.equal(cardValueInLine(after, 5, after.board[5], 'r1'), 5);
  assert.equal(cardValueInLine(after, 5, after.board[5], 'c2'), 9);
});

test('09 抽压：只数四个端口相邻的空白废纸，每张 +3', () => {
  const s = fresh(['09'], []);
  makeBlank(s, 1, '04', 'red');
  makeBlank(s, 5, '04', 'blue');
  makeBlank(s, 7, '04', 'red');
  makeBlank(s, 0, '04', 'blue'); // 远，不算
  const res = playCard(s, { cardId: '09', cell: 4 });
  const after = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(after.board[4].bonus, 9);
  assert.equal(cardValueInLine(after, 4, after.board[4], 'r1'), 11);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'reclaim' && ev.blanks === 3 && ev.gain === 9)), true);
});

test('10 固封锁：本横行总气压恰好 8 或 12 才焊死（仅横行）', () => {
  let s = fresh(['10'], []);
  put(s, 4, '04', 'blue'); // 1
  put(s, 5, '06', 'red'); // 3
  let res = playCard(s, { cardId: '10', cell: 3 }); // 4 + 1 + 3 = 8
  assert.equal(computeLineData(res.state, 'r1').total, 8);
  assert.equal(res.state.lines.r1.weld, true);
  assert.equal(res.state.lines.c1.weld, false);
  assert.equal(res.state.lines.c0.weld, false);
  assert.deepEqual(res.steps.find((st) => st.kind === 'weld').events[0].lines, ['r1']);
  assert.equal(res.state.board[4].blank, false);

  s = fresh(['10'], []);
  put(s, 4, '08', 'red'); // 朝右：横行 8
  res = playCard(s, { cardId: '10', cell: 3 }); // 4+8=12
  assert.equal(computeLineData(res.state, 'r1').total, 12);
  assert.equal(res.state.lines.r1.weld, true);

  s = fresh(['10'], []);
  res = playCard(s, { cardId: '10', cell: 3 }); // 只有 4 点 → 不锁
  assert.equal(computeLineData(res.state, 'r1').total, 4);
  assert.equal(res.state.lines.r1.weld, false);
  assert.equal(res.steps.some((st) => st.kind === 'weld'), false);
});

test('11 边界感应：顶行朝上的端口 +2；只发一枚防爆栓，用掉不补', () => {
  let s = fresh(['06', '01'], ['04', '03']);
  put(s, 1, '11', 'red');
  put(s, 2, '05', 'blue', { bonus: 0 });
  let res = playCard(s, { cardId: '06', cell: 6 }); // 06 在 R3C1，不碰 R1；顶行 13 安全
  let after = res.state;
  assert.equal(cardValueInLine(after, 1, after.board[1], 'r0'), 7);
  assert.equal(after.board[1].shield, 1);
  assert.equal(after.board[1].boundaryAwarded, true);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'boundary')), true);

  // 这一枚防爆栓挡下一次裁剪后，本轮挂起；下一手重检不再补发，11 被裁
  after.lines.r0.clamp = 2; // 7 + 6 + 2 = 15
  res = playCard(after, { cardId: '04', cell: 8 });
  assert.equal(res.state.board[1].shield, 0);
  assert.equal(res.state.board[1].blank, false);
  res = playCard(res.state, { cardId: '01', cell: 7 });
  assert.equal(res.state.board[1].blank, true);

  s = fresh([], []);
  put(s, 1, '11', 'red', { rotation: 1 }); // 端口转右，不再顶到上边框
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 5);
});

test('12 扩阀：十字端口使行与列红线同时 +4；被裁后失效', () => {
  const s = fresh([], []);
  put(s, 0, '12', 'blue');
  assert.equal(computeLineData(s, 'r0').threshold, 18);
  assert.equal(computeLineData(s, 'c0').threshold, 18);
  assert.equal(computeLineData(s, 'r1').threshold, 14);
  assert.equal(computeLineData(s, 'c1').threshold, 14);
  s.board[0].blank = true;
  assert.equal(computeLineData(s, 'r0').threshold, 14);
  assert.equal(computeLineData(s, 'c0').threshold, 14);
});

test('13 增压虚火：竖向端口只塞本纵列 +3，进压力表不进得分', () => {
  const s = fresh(['13'], []);
  const res = playCard(s, { cardId: '13', cell: 1 });
  assert.equal(res.state.lines.c1.spark, 3);
  assert.equal(computeLineData(res.state, 'r0').spark, 0);
  const d = computeLineData(res.state, 'c1');
  assert.equal(d.spark, 3);
  assert.equal(d.red, 5);
  assert.equal(d.total, 8);
  assert.equal(res.state.lines.c1.weld, false);
});

test('14 拨向：上、左、右三个端口相邻的牌都转 90°；下方不转', () => {
  const s = fresh([], ['14']);
  s.turn = 'blue';
  for (const cell of [1, 3, 5, 7]) put(s, cell, '04', 'red');
  const res = playCard(s, { cardId: '14', cell: 4 });
  const after = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(after.board[1].rotation, 1);
  assert.equal(after.board[3].rotation, 1);
  assert.equal(after.board[5].rotation, 1);
  assert.equal(after.board[7].rotation, 0);
  assert.equal(cardValueInLine(after, 4, after.board[4], 'c1'), 8); // 朝上偏压 4 + 基础 4
  assert.equal(cardValueInLine(after, 4, after.board[4], 'r1'), 4);
  assert.equal(after.board[4].rotation, 0);
});

test('15 铁链：只给端口相邻己方牌 +1；唯一铁链所在线优先裁敌', () => {
  let s = fresh([], []);
  put(s, 0, '15', 'red');
  put(s, 1, '04', 'red');
  put(s, 2, '04', 'blue');
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 2);

  // 有 15 的唯一一方（红）时：先裁敌方的 1 点 04，而不是点数最高的己方牌
  s.lines.r0.clamp = 3; // 15(3) + 红 04(1+6+1) + 蓝 04(1) + 3 = 15 → 超线
  put(s, 0, '15', 'red');
  s.board[1].bonus = 6; // 把红方 04 抬成 7 点（受 15 光环 +1 后 8）
  s.hands = { red: ['06'], blue: ['03'] };
  s.turn = 'red';
  s.clamp.available = false;
  s.clamp.owner = 'blue';
  const res = playCard(s, { cardId: '06', cell: 8 }); // 在 R3C3 落子，触发 R1 重检
  const bursts = res.steps.filter((st) => st.kind === 'burst').map((st) => st.events[0]);
  assert.ok(bursts.length > 0);
  assert.equal(bursts[0].cutCells.includes(2), true); // 先裁敌方 04
  assert.equal(res.state.board[2].blank, true);
  assert.equal(res.state.board[1].blank, false);
});

test('01 余压：只有与端口相邻的牌被裁才永久 +3', () => {
  const s = fresh(['06'], []);
  put(s, 0, '01', 'blue');
  put(s, 1, '08', 'blue'); // 朝右：横行 8
  put(s, 2, '05', 'red'); // 6
  assert.equal(computeLineData(s, 'r0').total, 16);
  const res = playCard(s, { cardId: '06', cell: 8 }); // 另起动作触发 R1 重检
  const s2 = res.state;
  assert.equal(s2.board[1].blank, true); // 8 点最高被裁
  assert.equal(s2.board[0].blank, false);
  assert.equal(s2.board[0].bonus, 3);
  assert.equal(cardValueInLine(s2, 0, s2.board[0], 'r0'), 5);
  const burst = res.steps.find((st) => st.kind === 'burst').events[0];
  assert.deepEqual(burst.buffed.map((b) => b.cell), [0]);
  assert.equal(burst.buffed[0].amount, 3);

  // 远处（不相邻）的牌被裁不会给它加
  const remote = fresh(['06'], []);
  put(remote, 0, '01', 'blue');
  put(remote, 2, '08', 'blue');
  put(remote, 1, '05', 'red');
  const rr = playCard(remote, { cardId: '06', cell: 8 });
  assert.equal(rr.state.board[2].blank, true);
  assert.equal(rr.state.board[0].bonus, 0); // 01 与 08 相隔一格
});

test('04 防爆栓挡下裁剪后同一股超压挂起，下一动作再重检', () => {
  let s = fresh(['04'], []);
  put(s, 1, '08', 'red', { rotation: 0 }); // 顶行 8（有偏压）
  put(s, 2, '05', 'blue'); // 6
  s.lines.r0.clamp = 2; // 8 + 6 + 2 = 16 → 会爆
  const res = playCard(s, { cardId: '04', cell: 4 }); // 04 的上端口 → 给 08 扣栓
  s = res.state;
  const bursts = res.steps.filter((st) => st.kind === 'burst').map((st) => st.events[0]);
  assert.equal(bursts.length, 1);
  assert.deepEqual(bursts[0].shieldCells, [1]);
  assert.deepEqual(bursts[0].cutCells, []);
  assert.equal(s.board[1].shield, 0);
  assert.equal(s.board[1].blank, false);
  assert.equal(computeLineData(s, 'r0').overloaded, true);
  assert.equal(s.turn, 'blue');

  const next = playCard(s, { cardId: '03', cell: 8 });
  const nextBursts = next.steps.filter((st) => st.kind === 'burst').map((st) => st.events[0]);
  assert.equal(nextBursts.length, 1);
  assert.equal(nextBursts[0].cutCells.includes(1), true);
  assert.equal(next.state.board[1].blank, true);
});

test('蓝方前三次落子后自动换手，不再停 postPlay', () => {
  let s = fresh([], ['04']);
  s.turn = 'blue';
  s.clamp.available = true;
  s.clamp.owner = 'blue';
  put(s, 0, '05', 'blue');
  put(s, 1, '11', 'blue');
  const res = playCard(s, { cardId: '04', cell: 8 });
  assert.equal(res.state.phase, 'playing');
  assert.equal(res.state.turn, 'red');
  assert.equal(res.state.clamp.available, true);
  assert.equal(res.state.turnNo, 2);
});

test('终局前最后拨夹窗口：第 8 手且夹未用时才停 postPlay', () => {
  let s = fresh([], ['04']);
  s.turn = 'blue';
  s.clamp.available = true;
  s.clamp.owner = 'blue';
  for (let cell = 0; cell < 7; cell++) makeBlank(s, cell, '04', 'red');
  const res = playCard(s, { cardId: '04', cell: 7 });
  assert.equal(res.state.phase, 'postPlay');
  assert.equal(res.state.turn, 'blue');
  assert.equal(res.state.turnNo, 1);
  assert.equal(res.state.board[7].cardId, '04');
  assert.equal(res.state.board.filter(Boolean).length, 8);
  assert.throws(() => playCard(res.state, { cardId: '03', cell: 8 }), /落子后窗口/);

  const res2 = applyClamp(res.state, 'r0', 2);
  assert.equal(res2.state.phase, 'postPlay');
  assert.equal(res2.state.clamp.available, false);
  const after = passTurn(res2.state);
  assert.equal(after.turn, 'red');
  assert.equal(after.phase, 'playing');
  assert.equal(after.turnNo, 2);
});

test('第 8 手时微调夹已用：不进入 postPlay，直接换手', () => {
  let s = fresh([], ['04']);
  s.turn = 'blue';
  s.clamp.available = false;
  for (let cell = 0; cell < 7; cell++) makeBlank(s, cell, '04', 'red');
  const res = playCard(s, { cardId: '04', cell: 7 });
  assert.equal(res.state.phase, 'playing');
  assert.equal(res.state.turn, 'red');
});

test('终局：只比存活牌点数总和，战线只作展示', () => {
  const s = fresh([], []);
  put(s, 0, '08', 'red'); // R1 横行 8
  put(s, 1, '04', 'red');
  put(s, 2, '03', 'blue');
  put(s, 3, '05', 'red');
  put(s, 4, '13', 'blue');
  put(s, 6, '09', 'blue');
  put(s, 7, '14', 'red'); // 朝上：纵列 8
  put(s, 8, '10', 'blue');
  const result = computeFinalScores(s);
  assert.equal(result.lines.r0.winner, 'red');
  assert.equal(result.lines.r1.winner, 'red');
  assert.equal(result.lines.r2.winner, 'blue');
  assert.equal(result.lines.c0.winner, 'red');
  assert.equal(result.lines.c1.winner, 'red');
  assert.equal(result.lines.c2.winner, 'blue');
  assert.equal(result.redTotal, 23);
  assert.equal(result.blueTotal, 15);
  assert.equal(result.winner, 'red');
  assert.equal(result.decidedBy, 'points');
  // 战线数据仍然保留，但不再参与胜负
  assert.equal(result.redLines, 4);
  assert.equal(result.blueLines, 2);
});

test('随机整局回归：30 局全部正常终局，九格填满', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rng = makeRng(seed * 97);
    let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng });
    let steps = 0;
    while (s.status === 'playing') {
      if (++steps > 50) throw new Error('对局无法终止');
      if (s.phase === 'postPlay') {
        if (s.clamp.available && s.clamp.owner === s.turn && rng() < 0.5) {
          const line = LINE_IDS[Math.floor(rng() * LINE_IDS.length)];
          const sign = rng() < 0.5 ? 2 : -2;
          s = applyClamp(s, line, sign).state;
          if (s.status !== 'playing') break;
        }
        s = passTurn(s);
        continue;
      }
      if (s.clamp.available && s.clamp.owner === s.turn && rng() < 0.25) {
        const line = LINE_IDS[Math.floor(rng() * LINE_IDS.length)];
        const sign = rng() < 0.5 ? 2 : -2;
        s = applyClamp(s, line, sign).state;
        if (s.status !== 'playing') break;
        continue;
      }
      const actions = legalPlayActions(s);
      assert.ok(actions.length > 0, `seed ${seed} 无合法动作但未终局`);
      const action = actions[Math.floor(rng() * actions.length)];
      s = playCard(s, action).state;
    }
    assert.equal(s.status, 'finished');
    assert.equal(s.board.every(Boolean), true);
    assert.ok(['red', 'blue', 'draw'].includes(s.result.winner));
    assert.equal(s.phase, 'finished');
  }
});


test('白牌试验：无铜夹、纯数字入账，终局按存活牌点数和统计', () => {
  const s = createGame(WHITE_DECK, WHITE_DECK, { rng: makeRng(31), variant: 'white' });
  assert.equal(s.variant, 'white');
  assert.equal(s.clamp.available, false);
  s.board = Array(9).fill(null);
  const put = (cell, id, owner) => {
    s.board[cell] = {
      uid: `${owner}-${id}-${cell}`,
      cardId: id,
      owner,
      rotation: 0,
      bonus: 0,
      drain: 0,
      shield: 0,
      blank: false,
      boundaryAwarded: false,
    };
  };
  const redIds = ['w1', 'w2', 'w3', 'w4', 'w5'];
  const blueIds = ['w6', 'w7', 'w8', 'w1'];
  put(0, redIds[0], 'red');
  put(1, redIds[1], 'red');
  put(2, blueIds[0], 'blue');
  put(3, blueIds[1], 'blue');
  put(4, redIds[2], 'red');
  put(5, blueIds[2], 'blue');
  put(6, redIds[3], 'red');
  put(7, blueIds[3], 'blue');
  put(8, redIds[4], 'red', { rotation: 1 });
  s.board[8].cardId = 'w6'; // 用 6/2 的纵放面验证旋转取值
  s.board[8].rotation = 1;
  const r = computeFinalScores(s);
  assert.equal(r.variant, 'white');
  const expectedRed = redIds.reduce((sum, id) => sum + getCard(id).base, 0) - getCard('w5').base + getCard('w6').alt;
  const expectedBlue = blueIds.reduce((sum, id) => sum + getCard(id).base, 0);
  assert.equal(r.redTotal, expectedRed);
  assert.equal(r.blueTotal, expectedBlue);
});
