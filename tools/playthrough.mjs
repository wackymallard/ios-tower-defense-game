// Plays the real game in a browser with taps, and saves screenshots. Usage: node tools/playthrough.mjs <url> <outDir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const [url, out] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [];
const open = async (w, h, path = '') => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url + path); await p.waitForSelector('nav button'); await p.waitForTimeout(400);
  return p;
};
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
const field = async (p, x, y) => {
  const b = await p.locator('#stage').boundingBox(), s = Math.min(b.width / 360, b.height / 500);
  await p.touchscreen.tap(b.x + (b.width - 360 * s) / 2 + x * s, b.y + y * s);
};
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) process.exitCode = 1; };
const g = (p, f) => p.evaluate(f);

async function firstSteps() {
const p = await open(390, 844);
await shot(p, '1-title');
check(await p.locator('#shop').count() === 0, 'shop is hidden in the normal game');
await p.tap('#play'); await p.waitForTimeout(300); await shot(p, '2-start');
await field(p, 184, 130); await p.waitForTimeout(150); await shot(p, '3-build');
await p.tap('#build-thorn');
await field(p, 180, 240); await p.tap('#build-thorn');
check(await g(p, () => game.debug.sim.towers.length) === 2, 'two defenders planted by tapping');
check(await g(p, () => game.debug.sim.honey) === 50, 'honey went down by the right amount');
await field(p, 252, 334); await p.waitForTimeout(150); await shot(p, '4-brambles');
await field(p, 180, 240); await p.waitForTimeout(150); await shot(p, '5-upgrade');
await p.tap('#up-power');
check(await g(p, () => game.debug.sim.towers[1].levels.power) === 1, 'upgrade bought by tapping');
await p.tap('#go'); await p.waitForTimeout(6500); await shot(p, '6-level1');
await p.tap('#speed'); await p.tap('#speed');
await p.waitForFunction(() => game.debug.sim.phase === 'build', null, { timeout: 60000 });
check(await g(p, () => game.debug.sim.level) === 2, 'level 1 cleared');
await p.waitForTimeout(300); await shot(p, '7-cleared');
await field(p, 252, 234); await p.tap('#build-thorn');
await p.reload(); await p.waitForSelector('#continue'); await shot(p, '8-title-continue');
await p.tap('#continue');
check(await g(p, () => game.debug.sim.level === 2 && game.debug.sim.towers.length === 3), 'run and latest purchases survive closing the app');

}

async function lateGame() {
const p = await open(390, 844);
await p.tap('#play'); await p.tap('#speed'); await p.tap('#speed');
// Jump to a rich late-game moment to look at the art and check speed.
await g(p, () => { const s = game.debug.sim; s.level = 20; s.honey = 60000; s.boosts.hiveHp = 60; s.hp = s.maxHp;
  for (const i of [2, 3, 8]) s.clearBrambles(i);
  ['firefly', 'thorn', 'sap', 'puffball', 'thorn', 'puffball', 'firefly', 'sap', 'thorn', 'puffball'].forEach((t, k) => s.build([0, 1, 2, 3, 4, 5, 6, 7, 8, 11][k], t));
  s.towers.forEach((t, i) => { for (let k = 0; k < 3 + i; k++) s.upgrade(t, 'power'); s.upgrade(t, 'speed'); });
  for (let k = 0; k < 5; k++) s.upgradeHive('walls'); });
await p.tap('#go'); await p.waitForTimeout(5200); await shot(p, '9-boss');
const fps = await g(p, () => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 > 2000 ? r(Math.round(n / 2)) : requestAnimationFrame(f); }; f(); }));
console.log('     frames a second in a busy fight (software rendering):', fps);
await p.tap('#pause'); await p.waitForTimeout(150); await shot(p, '10-pause'); await p.tap('#resume');
await g(p, () => { const s = game.debug.sim; s.level = 12; s.jelly = 70; s.boosts.hiveHp = 1; s.hp = 1; s.towers = []; s.enemies.forEach((e) => (e.dist += 900)); });
await p.waitForSelector('.loss', { timeout: 30000 }); await p.waitForTimeout(200); await shot(p, '11-loss');
await p.tap('#revive');
check(await g(p, () => game.debug.sim.phase !== 'over' && game.debug.sim.revived && !game.debug.save.bests.meadow && game.debug.save.run.revived && game.debug.save.run.hp > 1), 'second chance resumes the run, un-banks it and saves it');
await g(p, () => { const s = game.debug.sim; s.hp = 1; s.level = 12; });
for (let i = 0; i < 4 && !(await p.locator('.loss').count()); i++) { await p.tap('#go').catch(() => {}); await g(p, () => { game.debug.sim.towers = []; game.debug.sim.hive.guards = 0; }); await p.waitForSelector('.loss', { timeout: 20000 }).catch(() => {}); }
check(await p.locator('#revive').count() === 0, 'only one second chance');
check(await p.locator('#to-map').count() === 1, 'losing after level 10 offers the new map'); await shot(p, '17-loss-map');
await p.tap('#to-chamber'); await p.waitForTimeout(150); await shot(p, '12-chamber');
const j = await g(p, () => game.debug.save.jelly);
await p.tap('#meta-stings');
check(await g(p, () => game.debug.save.meta.stings) === 1 && (await g(p, () => game.debug.save.jelly)) === j - 12, 'permanent upgrade bought with jelly');
await p.tap('#chamber-play'); await p.waitForTimeout(150); await shot(p, '16-maps');
check(await p.locator('[id^=map-][aria-disabled=false]').count() === 2, 'the Creek is open and later maps are locked');
await p.tap('#map-rockery', { force: true }); check(await p.locator('.maps').count() === 1, 'a locked map cannot be started');
await p.tap('#map-creek');
check(await g(p, () => game.debug.sim.map.id) === 'creek', 'the new map starts');
check(await g(p, () => game.debug.sim.boosts.damage) > 1.1, 'permanent upgrade applies to the next run');
check(await g(p, () => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off the side');

}

async function shop() {
const s = await open(390, 844, '/?store=test');
await s.waitForSelector('#shop'); await shot(s, '13-title-shop'); await s.tap('#shop'); await s.waitForTimeout(150);
await s.tap('#buy-jelly_small'); await s.tap('#buy-skin_rose'); await s.waitForTimeout(150); await shot(s, '14-shop');
check(await g(s, () => game.debug.save.jelly === 150 && game.debug.save.skin === 'rose'), 'practice shop hands over what was bought');

}

async function maps() {
await Promise.all([['creek', 390, 844], ['pumpkins', 375, 667], ['rockery', 1180, 820], ['moonlit', 820, 1180], ['moonlit', 1180, 820], ['creek', 1180, 820]].map(async ([id, w, h]) => {
  const p = await open(w, h);
  await g(p, () => localStorage.setItem('hivehold.save', JSON.stringify({ v: 1, best: 14, jelly: 30, bests: { meadow: 14, creek: 12, pumpkins: 12, rockery: 11 } })));
  await p.reload(); await p.tap('#play'); await p.waitForTimeout(150); if (h === 667) await shot(p, '18-maps-small');
  await p.tap(`#map-${id}`); await p.waitForTimeout(300);
  const [x, y] = await g(p, () => { const q = game.debug.sim.map.pads[0]; return [q.x, q.y]; });
  await field(p, x, y); await p.tap('#build-thorn'); await p.waitForTimeout(150); await shot(p, `19-${id}-${w}`);
  await p.tap('#go'); await p.waitForTimeout(1500);
  check(await g(p, () => game.debug.sim.towers.length === 1 && game.debug.sim.enemies.length > 0), `${id} plays at ${w}x${h}`);
  // Clear the boss on this map for real: the next one should open and be announced.
  if (id !== 'creek' || w !== 390) return;
  await g(p, () => { const s = game.debug.sim; game.debug.save.bests = { meadow: 14 }; s.level = 10; s.enemies = []; s.queue = []; });
  await p.waitForFunction(() => game.debug.sim.level === 11); await p.waitForTimeout(250); await shot(p, '20-opened');
  await p.reload(); await p.waitForSelector('#continue'); await shot(p, '21-title-map'); await p.tap('#continue');
  check(await g(p, () => game.debug.sim.map.id === 'creek' && game.debug.sim.level === 11), 'a saved run reopens on its own map');
}));
}

async function sizes() {
await Promise.all([['se', 375, 667], ['ipad', 820, 1180], ['pane', 700, 760], ['ipad-wide', 1180, 820]].map(async ([n, w, h]) => {
  const q = await open(w, h); if (n !== 'pane') await shot(q, `15-${n}-title`);
  await q.tap('#play'); await field(q, 184, 130); await q.tap('#build-puffball'); await field(q, 184, 130); await q.waitForTimeout(150); await shot(q, `15-${n}`);
  check(await g(q, () => game.debug.sim.towers.length) === 1, `plays at ${w}x${h}`);
}));
}

await Promise.all([firstSteps(), lateGame(), shop(), sizes().then(maps)]);
console.log(errors.length ? `FAIL page errors: ${errors.join(' | ')}` : 'ok   no page errors');
await browser.close();
