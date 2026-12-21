/**
 * 浏览器冒烟测试：起一个临时 Vite 开发服务，走完「封面 → 构筑 → 开局 →
 * 落第一子 → 对手应手 → 规则书 / 图鉴 → 关闭」的真实 UI 路径。
 * 运行：npm run qa
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = await createServer({
  server: { host: '127.0.0.1', port: 4319, strictPort: false },
  logLevel: 'error',
});
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 4319;
const url = `http://127.0.0.1:${port}/`;

let browser = null;
let code = 0;
try {
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    browser = await chromium.launch({ headless: true });
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__sichen), null, { timeout: 30000 });
  await page.waitForSelector('#screen-title:not([hidden])');
  assert.equal(await page.locator('.title-logo').getAttribute('aria-label'), '司辰方寸');

  // 构筑：默认推荐八张已经选满
  await page.click('#btn-start');
  await page.waitForSelector('#screen-setup:not([hidden])');
  assert.equal(await page.locator('.deck-choice.is-selected').count(), 8);
  assert.equal(await page.locator('.deck-choice.is-selected').count(), Number(await page.locator('#selected-count').innerText()));
  assert.equal(await page.locator('#btn-begin-match').isDisabled(), false);
  assert.equal(await page.locator('.opponent-option').count(), 3);
  assert.deepEqual(
    await page.locator('.opponent-option').evaluateAll((els) => els.map((e) => e.dataset.persona)),
    ['barton', 'qibo', 'watchman'],
  );

  // 开局：玩家固定执蓝，第一手
  await page.click('#btn-begin-match');
  await page.waitForFunction(
    () => {
      const f = window.__sichen.getFlags();
      const s = window.__sichen.getState();
      return Boolean(s) && !f.busy && s.status === 'playing' && s.turn === f.humanColor && f.humanColor === 'blue';
    },
    null,
    { timeout: 30000 },
  );
  assert.equal(await page.locator('.hand-card').count(), 5);
  assert.equal(await page.locator('.cell-hit.empty').count(), 9);

  // v1.3：宽屏下右手牌栏在左、牌桌在右，牌桌吃掉剩余空间
  const layout = await page.evaluate(() => {
    const dock = document.querySelector('#hand-dock').getBoundingClientRect();
    const scene = document.querySelector('#scene-shell').getBoundingClientRect();
    return { dockRight: dock.right, dockHeight: dock.height, sceneLeft: scene.left, sceneWidth: scene.width, vw: innerWidth };
  });
  assert.ok(layout.dockRight <= layout.sceneLeft + 1, `手牌栏应在牌桌左侧：${JSON.stringify(layout)}`);
  assert.ok(layout.sceneWidth > layout.vw * 0.65, '牌桌应占据大部分宽度');
  assert.ok(Math.abs(layout.dockHeight - 900) < 2, '手牌栏应铺满整屏高度');

  // 选中第一张手牌，在中心空槽落子
  await page.locator('.hand-card').first().click();
  await page.waitForFunction(() => Boolean(window.__sichen.getFlags().selectedCardId));
  const selectedId = await page.locator('.hand-card.is-selected').getAttribute('data-card-id');
  assert.ok(selectedId);
  await page.locator('.cell-hit[data-cell="4"]').click();

  // 对手会自动完成它的回合，并把回合交回玩家（或直接终局，第一手不会）
  await page.waitForFunction(
    () => {
      const f = window.__sichen.getFlags();
      const s = window.__sichen.getState();
      return !f.busy && (s.status === 'finished' || (s.turn === f.humanColor && s.turnNo >= 2));
    },
    null,
    { timeout: 60000 },
  );
  const after = await page.evaluate(() => {
    const s = window.__sichen.getState();
    return { occupied: s.board.filter(Boolean).length, turnNo: s.turnNo, status: s.status, turn: s.turn };
  });
  assert.ok(after.occupied >= 2, `棋盘上应有先后至少两子，实际 ${after.occupied}`);
  assert.equal(after.turnNo >= 2, true);

  // 规则书 + 图鉴
  await page.click('#btn-rules');
  await page.waitForSelector('#screen-rules:not([hidden])');
  assert.equal(await page.locator('#rules-pane .rule-step').count(), 3);
  assert.match(await page.locator('#rules-pane').innerText(), /核心规则书 v4\.2\.1/);
  assert.equal(await page.locator('#rules-pane .rule-step').count(), 3);
  assert.equal(await page.locator('#rules-pane .rule-action').count(), 3);
  assert.equal(await page.locator('#rules-pane .rule-notes').count(), 1);
  await page.click('.rule-tab[data-tab="codex"]');
  await page.waitForSelector('#codex-pane:not([hidden])');
  assert.equal(await page.locator('.codex-card').count(), 15);
  await page.click('#btn-rules-close');
  await page.waitForSelector('#screen-rules', { state: 'hidden' });

  await page.waitForTimeout(350);
  assert.deepEqual(errors, [], `浏览器控制台出现错误：\n${errors.join('\n')}`);
  console.log(`QA smoke passed · ${url} · 棋盘 ${after.occupied} 子 · 第 ${after.turnNo} 手`);
} catch (err) {
  code = 1;
  console.error(err);
} finally {
  if (browser) await browser.close();
  await server.close();
  process.exit(code);
}
