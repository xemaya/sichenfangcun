import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, RECOMMENDED_DECK, AI_RECOMMENDED_DECK, validateDeck } from '../src/game/cards.js';
import {
  BASE_THRESHOLD,
  LINE_IDS,
  applyClamp,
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
  targetOptions,
  createEmptyLines,
} from '../src/game/engine.js';

const RED_DECK = ['01', '02', '03', '04', '05', '06', '07', '08'];
const BLUE_DECK = ['09', '10', '11', '12', '13', '14', '15', '02'];

function fresh(redHand = [], blueHand = []) {
  const filler = (deck, hand) => {
    const base = [...new Set([...hand, ...deck])].slice(0, 8);
    for (const id of deck) if (base.length < 8 && !base.includes(id)) base.push(id);
    return base;
  };
  const s = createGame(filler(RED_DECK, redHand), filler(BLUE_DECK, blueHand), {
    redHand: (() => {
      // createGame 要求 5 张，测试里随后会直接覆盖 hands。
      return undefined;
    })(),
    rng: makeRng(100),
  });
  s.hands = { red: [...redHand], blue: [...blueHand] };
  // 测试中常只放零到几张手牌；补一张不会影响盘面的牌，避免“双方均无牌”提前终局。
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
  inst.arrowBonus = 0;
  return s;
}

test('15 张原型卡齐全，编号、稀有度、基础点与箭头初始方向符合规则书', () => {
  assert.equal(CARDS.length, 15);
  assert.deepEqual(CARDS.map((c) => c.id), Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0')));
  assert.equal(new Set(CARDS.map((c) => c.name)).size, 15);
  assert.equal(CARDS.filter((c) => c.rarity === '普通').length, 7);
  assert.equal(CARDS.filter((c) => c.rarity === '稀有').length, 4);
  assert.equal(CARDS.filter((c) => c.rarity === '神兽').length, 4);
  assert.equal(CARDS.find((c) => c.id === '08').arrow.initialDir, 1);
  assert.equal(CARDS.find((c) => c.id === '14').arrow.initialDir, 0);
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

test('08 箭头：朝右时横行 8、竖列 4；07 顺时针拧转后转为朝下并额外 +1', () => {
  let s = fresh(['07'], []);
  put(s, 1, '08', 'blue'); // R1C2，初始朝右
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 8);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'c1'), 4);

  const res = playCard(s, { cardId: '07', cell: 0, target: 1 });
  s = res.state;
  assert.equal(s.board[1].rotation, 2); // 朝右 → 朝下（顺时针 90°）
  assert.equal(s.board[1].arrowBonus, 5);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 4);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'c1'), 9);
  assert.equal(computeLineData(s, 'r0').total, 7); // 07=3 + 08=4
  assert.equal(computeLineData(s, 'c1').total, 9);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'rotate' && ev.arrowGain)), true);
});

test('14 零号肥鸟：自身朝上为竖列 +4，并同时拧转所有相邻带箭头卡牌', () => {
  let s = fresh([], ['14']);
  put(s, 1, '08', 'blue'); // R1C2，朝右
  put(s, 0, '13', 'red'); // 无箭头邻牌不应被拧
  put(s, 2, '02', 'blue');
  s.turn = 'blue';
  const res = playCard(s, { cardId: '14', cell: 4 }); // 中心，邻接 1
  s = res.state;
  const afterWhirl = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(afterWhirl.board[1].rotation, 2); // 08 被顺时针拧到朝下
  assert.equal(afterWhirl.board[1].arrowBonus, 4); // 双旋不增加箭头加成
  assert.equal(afterWhirl.board[4].rotation, 0);
  assert.equal(afterWhirl.board[0].rotation, 0); // 无箭头卡不转
  assert.equal(cardValueInLine(afterWhirl, 4, afterWhirl.board[4], 'c1'), 8);
  assert.equal(cardValueInLine(afterWhirl, 4, afterWhirl.board[4], 'r1'), 4);
  assert.equal(cardValueInLine(afterWhirl, 1, afterWhirl.board[1], 'c1'), 8);
  // c1: 14=8 + 08（拧后朝下）=8 = 16 → 触发爆表，并列最高的 08 与 14 一起被裁。
  // 这也验证了旋转结果在爆表检定前就已生效。
  assert.equal(s.board[4].blank, true);
  assert.equal(s.board[1].blank, true);
  assert.equal(s.board[2].blank, false);
});

test('11 守宫：顶行 7 点；中心 3 点且免裁', () => {
  let s = fresh(['05'], []);
  put(s, 4, '11', 'red');
  assert.equal(cardValueInLine(s, 4, s.board[4], 'r1'), 3);
  assert.equal(cardValueInLine(s, 4, s.board[4], 'c1'), 3);
  assert.equal(isProtected(s, 4, s.board[4]), true);

  s = fresh([], []);
  put(s, 1, '11', 'red');
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 7);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'c1'), 7);
  assert.equal(isProtected(s, 1, s.board[1]), false);
});

test('02 黄油卷 + 03 炸鱼摊：同行/同列互相 +2；落子时不在场则给右侧邻牌 +1', () => {
  let s = fresh(['03'], []);
  put(s, 0, '02', 'blue');
  let res = playCard(s, { cardId: '03', cell: 3 }); // R2C1：与 02 同 C1
  s = res.state;
  assert.equal(cardValueInLine(s, 0, s.board[0], 'c0'), 7); // 5 + 2
  assert.equal(cardValueInLine(s, 3, s.board[3], 'c0'), 6); // 4 + 2
  // 规则书说“两张牌各自获得 +2 点”：所以 03 在另一条横行上也按加值后的 6 点计入
  assert.equal(cardValueInLine(s, 3, s.board[3], 'r1'), 6);
  assert.equal(s.board[0].bonus, 0);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'pepperRight')), false);

  // 没有巴顿叔时：右侧邻牌 +1（包含敌牌）
  s = fresh(['03'], []);
  put(s, 1, '05', 'blue');
  res = playCard(s, { cardId: '03', cell: 0 });
  s = res.state;
  assert.equal(s.board[1].bonus, 1);
  assert.equal(s.board[1].cardId, '05');
  assert.equal(s.lines.r0.alarm, 0); // 05 是测试摆上的，未经过它的 On-Play
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'pepperRight')), true);
  assert.equal(computeLineData(s, 'r0').total, 11); // 03=4 + 05=7
});

test('05 闹钟虫：所在横行红线永久 -2，满 12 即过载', () => {
  let s = fresh(['05'], []);
  const res = playCard(s, { cardId: '05', cell: 1 });
  s = res.state;
  assert.equal(s.lines.r0.alarm, 2);
  assert.equal(computeLineData(s, 'r0').threshold, 12);
  assert.equal(computeLineData(s, 'r1').threshold, 14);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'alarm')), true);
});

test('06 偷秒谷鸟：优先吸取上下敌方卡牌 2 点，自身 +2', () => {
  let s = fresh(['06'], []);
  put(s, 1, '11', 'blue'); // 顶行 7 点
  put(s, 7, '02', 'red'); // 下方是己方
  assert.deepEqual(targetOptions(s, '06', 4, 'red'), [1]); // 只列敌方（优先）
  let res = playCard(s, { cardId: '06', cell: 4 }); // 未指定 target，自动选优先目标
  s = res.state;
  const afterEffect = res.steps.find((st) => st.kind === 'onPlay').state;
  assert.equal(afterEffect.board[1].drain, 2);
  assert.equal(cardValueInLine(afterEffect, 1, afterEffect.board[1], 'c1'), 5);
  assert.equal(afterEffect.board[4].bonus, 2);
  assert.equal(cardValueInLine(afterEffect, 4, afterEffect.board[4], 'r1'), 5);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'steal')), true);
  // c1: 5 + 5 + 5 = 15 > 14 → 三张 5 点并列最高，全部被裁
  assert.equal(s.board[1].blank, true);
  assert.equal(s.board[4].blank, true);
  assert.equal(s.board[7].blank, true);
});

test('06 偷秒谷鸟：没有敌方邻牌时不吸自己人，静默发动', () => {
  let s = fresh(['06'], []);
  put(s, 1, '02', 'red');
  assert.deepEqual(targetOptions(s, '06', 4, 'red'), []);
  const res = playCard(s, { cardId: '06', cell: 4 });
  assert.equal(res.state.board[1].drain, 0);
  assert.equal(res.state.board[4].bonus, 0);
  assert.equal(res.state.board[4].blank, false);
});

test('04 露水护盾：挡下裁剪后本轮挂起，下一次动作再重新检定', () => {
  let s = fresh(['04'], []);
  put(s, 0, '11', 'red'); // 顶行 7
  put(s, 2, '05', 'blue'); // 6（摆牌不触发闹钟）
  s.lines.r0.clamp = 2; // 测试预设：让 R1 总量 7+1+6+2=16
  const res = playCard(s, { cardId: '04', cell: 1, target: 0 });
  s = res.state;
  const bursts = res.steps.filter((st) => st.kind === 'burst').map((st) => st.events[0]);
  assert.equal(bursts.length, 1);
  assert.deepEqual(bursts[0].shieldCells, [0]);
  assert.deepEqual(bursts[0].cutCells, []);
  assert.equal(bursts[0].shieldedUids[0], 'red-11');
  assert.equal(s.board[0].shield, 0);
  assert.equal(s.board[0].blank, false); // 同一股超压不会追斩
  assert.equal(s.board[1].blank, false); // 04 自己 1 点不是最大
  assert.equal(computeLineData(s, 'r0').overloaded, true);
  assert.equal(s.turn, 'blue');

  // 新动作开启新的一轮结算：护盾已经碎了，这次 11 被裁
  const next = playCard(s, { cardId: '03', cell: 8 });
  const nextBursts = next.steps.filter((st) => st.kind === 'burst').map((st) => st.events[0]);
  assert.equal(nextBursts.length, 1);
  assert.equal(nextBursts[0].cutCells.includes(0), true);
  assert.equal(next.state.board[0].blank, true);
});

test('01 空白晒纸：免疫裁剪；行/列每次爆表各永久 +4', () => {
  let s = fresh(['02'], []);
  put(s, 0, '01', 'blue');
  put(s, 1, '05', 'blue');
  put(s, 2, '11', 'blue'); // 顶行 7
  s.lines.r0.alarm = 2; // 05 曾经落子留下的永久乱鸣
  assert.equal(computeLineData(s, 'r0').threshold, 12);
  assert.equal(computeLineData(s, 'r0').total, 15);

  const res = playCard(s, { cardId: '02', cell: 6 }); // 在别处落子，仍会重检所有战线
  s = res.state;
  assert.equal(s.board[2].blank, true); // 11 以 7 点最高被裁
  assert.equal(s.board[0].blank, false);
  assert.equal(s.board[0].bonus, 4);
  assert.equal(cardValueInLine(s, 0, s.board[0], 'r0'), 6);
  assert.equal(computeLineData(s, 'r0').total, 12); // 6 + 05 的 6 = 12 安全
  assert.equal(computeLineData(s, 'r0').overloaded, false);
});

test('09 黄铜备忘匣：只数落子前已存在的空白废纸，每张 +3', () => {
  let s = fresh(['09'], []);
  makeBlank(s, 0, '04', 'red');
  makeBlank(s, 1, '03', 'blue');
  const res = playCard(s, { cardId: '09', cell: 5 });
  s = res.state;
  assert.equal(s.board[5].bonus, 6);
  assert.equal(cardValueInLine(s, 5, s.board[5], 'r1'), 8);
  assert.equal(cardValueInLine(s, 5, s.board[5], 'c2'), 8);
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'reclaim' && ev.blanks === 2 && ev.gain === 6)), true);
});

test('10 四四街钟：落子后行/列恰好两张 4 点牌便焊死；焊死后 >红线也不裁剪', () => {
  let s = fresh(['10'], []);
  makeBlank(s, 0, '04', 'red');
  makeBlank(s, 1, '03', 'blue');
  put(s, 2, '04', 'blue');
  put(s, 3, '08', 'red', { rotation: 0 }); // 箭头朝上：横行 4、竖列 8
  put(s, 5, '09', 'blue', { bonus: 6 }); // 2 + 6 = 8
  assert.equal(computeLineData(s, 'r1').total, 12); // 4 + 8，未落 10 前安全
  const res = playCard(s, { cardId: '10', cell: 4 });
  s = res.state;
  assert.equal(s.lines.r1.weld, true);
  assert.equal(s.lines.c1.weld, false);
  assert.equal(computeLineData(s, 'r1').total, 16);
  assert.equal(computeLineData(s, 'r1').weld, true);
  assert.equal(computeLineData(s, 'r1').overloaded, false);
  assert.equal(res.steps.some((st) => st.kind === 'burst'), false);
  assert.equal(s.board[5].blank, false); // 8 点盒子没有被裁
  const weldStep = res.steps.find((st) => st.kind === 'weld');
  assert.deepEqual(weldStep.events[0].lines, ['r1']);
});

test('10 四四街钟：三张 4 点牌不算“恰好两张”，不焊死', () => {
  let s = fresh(['10'], []);
  put(s, 3, '08', 'red', { rotation: 0 }); // 横行 4
  put(s, 5, '03', 'blue'); // 基础 4（同行无 02 巴顿叔，保持 4）
  // 放入 10 后，R2 有三张 4 点牌 → 不焊死；总量 12 仍安全
  const res = playCard(s, { cardId: '10', cell: 4 });
  s = res.state;
  assert.equal(computeLineData(s, 'r1').total, 12);
  assert.equal(s.lines.r1.weld, false);
  assert.equal(res.steps.some((st) => st.kind === 'weld'), false);
});

test('12 茶壶河狸：存活时所在行/列红线 +4；被裁后扩容失效并重新检爆', () => {
  let s = fresh([], []);
  s.turn = 'blue';
  put(s, 0, '12', 'blue'); // R1C1
  put(s, 1, '15', 'red');
  put(s, 2, '11', 'red'); // 顶行 7，另受 15 同行 +2 → 9
  s.lines.r0.alarm = 2; // 旧闹钟留下的 -2
  // 现在 R1：12(4) + 15(3) + 11(9) = 16；红线 14-2+4 = 16，恰好安全。
  assert.equal(computeLineData(s, 'r0').total, 16);
  assert.equal(computeLineData(s, 'r0').threshold, 16);
  assert.equal(computeLineData(s, 'r0').overloaded, false);

  // 蓝方用 +2 微调夹把 R1 推到 18 > 16。
  // 15 的横行优先裁剪先裁敌方：即使 11 有 9 点，也先裁蓝方 12。
  // 12 被裁后红线掉回 12，此时 15+11+夹 = 14 > 12，再触发第二次裁剪，裁 11。
  const res = applyClamp(s, 'r0', 2);
  s = res.state;
  const bursts = res.steps.filter((st) => st.kind === 'burst').map((st) => st.events[0]);
  assert.equal(bursts.length, 2);
  assert.deepEqual(bursts[0].cutCells, [0]); // 12
  assert.deepEqual(bursts[1].cutCells, [2]); // 11
  assert.equal(s.board[0].blank, true);
  assert.equal(s.board[2].blank, true);
  assert.equal(s.board[1].blank, false); // 15 作为己方最后才可能被裁
  assert.equal(computeLineData(s, 'r0').threshold, 12); // 14 - alarm 2
  assert.equal(computeLineData(s, 'r0').overloaded, false);
});

test('15 铁链连船：同行其余己方卡牌各 +2（含箭头牌），不惠及敌方也不惠及自己', () => {
  let s = fresh([], []);
  put(s, 0, '15', 'red');
  put(s, 1, '08', 'red'); // 朝右，横行 8 + 2 = 10
  put(s, 2, '02', 'blue');
  assert.equal(cardValueInLine(s, 0, s.board[0], 'r0'), 3);
  assert.equal(cardValueInLine(s, 1, s.board[1], 'r0'), 10);
  assert.equal(cardValueInLine(s, 2, s.board[2], 'r0'), 5);
  assert.equal(cardValueInLine(s, 2, s.board[2], 'c2'), 5);

  // 15 给的是“牌面点数 +2”，08 的竖列身价也随加值变为 6；
  // 但它自己的箭头加成仍只在横行生效（竖列没有 +4 箭头）。
  assert.equal(cardValueInLine(s, 1, s.board[1], 'c1'), 6);
  assert.equal(computeLineData(s, 'r0').total, 18); // 3+10+5
});

test('15 铁链连船：横行爆表时优先裁敌方（无视谁更大），除非敌方已不可裁', () => {
  let s = fresh([], []);
  put(s, 0, '15', 'red'); // 3
  put(s, 1, '11', 'red'); // 顶行 7 + 2 = 9
  put(s, 2, '08', 'blue'); // 朝右，8（全部 8 点里最大）
  // R1 = 3 + 9 + 8 = 20 > 14；若没有铁链会裁 9 点的 11？不，是 8 点 08 大于 9? 8 < 9，所以裁 11。
  // 有铁链：优先裁敌方 08（8），即便己方 11 有 9 点。
  s.turn = 'blue';
  s.hands.blue = ['02'];
  s.clamp.available = false;
  const res = playCard(s, { cardId: '02', cell: 5 }); // 在 R2C3 落子，触发 R1 重检
  s = res.state;
  assert.equal(s.board[2].blank, true);
  assert.equal(s.board[1].blank, false);
  assert.equal(s.board[0].blank, false);
  const burst = res.steps.find((st) => st.kind === 'burst');
  assert.ok(burst);
  assert.deepEqual(burst.events[0].cutCells, [2]);
});

test('真实过载：>14 立即裁剪最高者，并列最高者全裁；废纸仍占格', () => {
  let s = fresh(['04'], []);
  put(s, 0, '05', 'blue'); // R1C1 6
  put(s, 1, '11', 'blue'); // R1C2 顶行 7
  put(s, 2, '08', 'blue'); // R1C3 朝右 8
  assert.equal(computeLineData(s, 'r0').total, 21);
  const res = playCard(s, { cardId: '04', cell: 8 }); // R3C3，04 无己方邻牌
  s = res.state;
  assert.equal(s.board[2].blank, true); // 8 点最大
  assert.equal(s.board[1].blank, false);
  assert.equal(s.board[0].blank, false);
  assert.ok(s.board[2]); // 废纸仍占格
  assert.equal(s.board[2].blank, true);
  assert.equal(cellLabel(2), 'R1C3');
  assert.equal(computeLineData(s, 'r0').total, 13);
});

test('并列最高：同线两张 7 点一起被裁', () => {
  let s = fresh([], []);
  put(s, 0, '11', 'blue'); // 顶行 7
  put(s, 1, '11', 'red'); // 这里为了造并列，测试可重复摆放同一张（仅测试）
  put(s, 2, '05', 'blue'); // 6
  s.lines.r0.alarm = 0;
  // R1 = 7 + 7 + 6 = 20 > 14
  s.turn = 'red';
  s.clamp.available = false;
  s.hands.red = ['02'];
  const res = playCard(s, { cardId: '02', cell: 8 });
  s = res.state;
  assert.equal(s.board[0].blank, true);
  assert.equal(s.board[1].blank, true);
  assert.equal(s.board[2].blank, false);
});

test('微调夹：+2 可以即时引爆；-2 可以即时保命；整局仅一次且属于后手', () => {
  let s = fresh([], []);
  s.turn = 'blue';
  put(s, 0, '05', 'blue');
  put(s, 1, '11', 'blue'); // R1: 6+7=13
  s.clamp.available = true;
  s.clamp.owner = 'blue';
  // 先手（红）不能使用
  const redTry = fresh([], []); redTry.turn = 'red';
  assert.throws(() => applyClamp(redTry, 'r0', 2), /不是微调夹持有者/);

  // +2 → 15 > 14；最高 11 被裁
  let res = applyClamp(s, 'r0', 2);
  s = res.state;
  assert.equal(s.board[1].blank, true);
  assert.equal(s.clamp.available, false);
  assert.equal(s.lines.r0.clamp, 2);
  assert.equal(s.turn, 'blue');
  assert.equal(s.phase, 'playing');
  assert.throws(() => applyClamp(s, 'r1', 2), /已经用过/);

  // -2 保命：13 - 2 = 11，无人被裁
  let safe = fresh([], []);
  safe.turn = 'blue';
  put(safe, 0, '05', 'blue');
  put(safe, 1, '11', 'blue'); // 13
  res = applyClamp(safe, 'r0', -2);
  assert.equal(res.state.lines.r0.clamp, -2);
  assert.equal(computeLineData(res.state, 'r0').total, 11);
  assert.equal(res.state.board[1].blank, false);
  assert.equal(res.state.board[0].blank, false);
  assert.equal(res.steps.filter((st) => st.kind === 'burst').length, 0);
});

test('蓝方前三次落子后自动换手，不再停 postPlay', () => {
  let s = fresh([], ['04']);
  s.turn = 'blue';
  s.clamp.available = true;
  s.clamp.owner = 'blue';
  put(s, 0, '05', 'blue');
  put(s, 1, '11', 'blue'); // 13，待爆
  const res = playCard(s, { cardId: '04', cell: 8 });
  assert.equal(res.state.phase, 'playing');
  assert.equal(res.state.turn, 'red');
  assert.equal(res.state.clamp.available, true); // 夹还在，但落子后直接换手
  assert.equal(res.state.turnNo, 2);
});

test('终局前最后拨夹窗口：第 8 手且夹未用时才停 postPlay', () => {
  let s = fresh([], ['04']); // red 无牌也先让蓝方回合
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
  // 仍在 postPlay 时禁止继续落子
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

test('07 拨齿：选目标阶段可跳过，纯落子不转动任何邻牌', () => {
  let s = fresh(['07'], []);
  put(s, 1, '08', 'red');
  const beforeRotation = s.board[1].rotation;
  const beforeBonuses = s.board[1].arrowBonus;
  assert.deepEqual(targetOptions(s, '07', 4, 'red'), [1]);
  assert.equal(
    legalPlayActions(s).some((a) => a.cardId === '07' && a.cell === 4 && a.skipTarget === true),
    true,
  );
  const res = playCard(s, { cardId: '07', cell: 4, skipTarget: true });
  assert.equal(res.state.board[1].rotation, beforeRotation);
  assert.equal(res.state.board[1].arrowBonus, beforeBonuses);
  assert.equal(res.state.board[4].cardId, '07');
  assert.equal(res.steps.some((st) => st.events.some((ev) => ev.type === 'rotate')), false);
});

test('终局：战线先比、战线打平比存活卡牌身价总和，再平则平局', () => {
  let s = fresh([], []);
  // R1：红 11(7) + 03(4) vs 蓝 02(5+2=7) → 11 : 7，红胜
  put(s, 0, '11', 'red');
  put(s, 1, '03', 'red');
  put(s, 2, '02', 'blue');
  // R2：红 05(6) vs 蓝 13(6) → 平局，不计战线
  put(s, 3, '05', 'red');
  put(s, 4, '13', 'blue');
  // R3：蓝 09(2) + 红 04(1) vs …… 让蓝略胜
  put(s, 6, '04', 'blue');
  put(s, 7, '09', 'red');
  put(s, 8, '10', 'blue');
  const result = computeFinalScores(s);
  // 逐线核对红蓝得分与胜者
  // 03 与敌方的 02 同在 R1，会各自 +2 → 红 11(7) + 03(6) = 13
  assert.equal(result.lines.r0.red, 13);
  assert.equal(result.lines.r0.blue, 7);
  assert.equal(result.lines.r0.winner, 'red');
  assert.equal(result.lines.r1.winner, null);
  const expectedRedLines = ['r0', 'r1', 'r2', 'c0', 'c1', 'c2'].filter((l) => result.lines[l].red > result.lines[l].blue).length;
  const expectedBlueLines = ['r0', 'r1', 'r2', 'c0', 'c1', 'c2'].filter((l) => result.lines[l].blue > result.lines[l].red).length;
  assert.equal(result.redLines, expectedRedLines);
  assert.equal(result.blueLines, expectedBlueLines);
  assert.equal(result.winner, result.redLines > result.blueLines ? 'red' : result.blueLines > result.redLines ? 'blue' : result.redTotal > result.blueTotal ? 'red' : result.blueTotal > result.redTotal ? 'blue' : 'draw');
  assert.equal(result.decidedBy, result.redLines === result.blueLines && result.redTotal !== result.blueTotal ? 'total' : result.redLines === result.blueLines ? 'draw' : 'lines');
});

test('随机整局回归：合法动作 + 随机用夹，30 局全部能正常终局，九格填满', () => {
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
