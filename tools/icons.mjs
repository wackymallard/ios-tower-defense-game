// Draws the app icon and launch image from the game's own art. Needs the dev server: node tools/icons.mjs <url>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const root = new URL('../ios/App/App/Assets.xcassets/', import.meta.url).pathname;
const b = await chromium.launch(), p = await b.newPage();
await p.goto(process.argv[2]);
const draw = async (size, kind, files) => {
  await p.setViewportSize({ width: size, height: size });
  await p.evaluate(async ([size, kind]) => {
    const { drawHive, drawBee, ellipse } = await import('/src/render/sprites.ts');
    const v = document.createElement('canvas'); v.width = v.height = size; v.style.cssText = 'position:fixed;inset:0;z-index:99';
    document.querySelector('#art')?.remove(); v.id = 'art'; document.body.append(v);
    const c = v.getContext('2d', { alpha: false });
    c.fillStyle = '#3a2315'; c.fillRect(0, 0, size, size);
    if (kind === 'icon') {
      const g = c.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#ff9f2e'); g.addColorStop(1, '#ffdf94'); c.fillStyle = g; c.fillRect(0, 0, size, size);
      ellipse(c, size * 0.2, size * 1.06, size * 0.9, size * 0.36, '#8fb353'); ellipse(c, size * 0.7, size * 1.12, size * 0.95, size * 0.36, '#74a84c');
      c.save(); c.translate(size * 0.5, size * 0.57); drawHive(c, size * 0.32, 'straw'); c.restore();
      for (const [x, y, r, z] of [[0.17, 0.33, 0.3, 11], [0.84, 0.24, 2.6, 12], [0.87, 0.56, 3.4, 9]]) { c.save(); c.translate(x * size, y * size); c.rotate(r); drawBee(c, 0.02, (z * size) / 1024); c.restore(); }
    } else { c.save(); c.translate(size / 2, size / 2); drawHive(c, size * 0.075, 'straw'); c.restore(); }
  }, [size, kind]);
  for (const f of files) await p.screenshot({ path: root + f });
};
await draw(1024, 'icon', ['AppIcon.appiconset/AppIcon-512@2x.png']);
await draw(2732, 'splash', ['Splash.imageset/splash-2732x2732.png', 'Splash.imageset/splash-2732x2732-1.png', 'Splash.imageset/splash-2732x2732-2.png']);
await b.close();
