// Isolated browser smoke test. Never sends form submissions or requests to production APIs.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
const require = createRequire(process.env.RUNNER_TEMP + '/we-browser/package.json');
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:4173';
const routes = ['/', '/auth', '/decouvrir', '/demande-demo', '/market-analysis', '/mot-de-passe-oublie', '/ressources', '/annuaire', '/publier-opportunite'];
const browser = await chromium.launch({ headless: true });
const failures = [];
await mkdir('redesign-screenshots', { recursive: true });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === base || ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    let errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const path of routes) {
      errors = [];
      try {
        await page.goto(base + path, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => {
          const root = document.querySelector('#root');
          return root && root.innerText.trim().length > 20 && !root.querySelector('.we-loading');
        }, undefined, { timeout: 15000 });
        await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 4000))]));
        const result = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          bodyFont: getComputedStyle(document.body).fontFamily,
          headingFont: document.querySelector('h1,h2') ? getComputedStyle(document.querySelector('h1,h2')).fontFamily : null,
          loadedFonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family),
          title: document.title,
          overflowingElements: [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 3 && r.width < innerWidth * 2 && !el.closest('.animate-marquee'); }).map(el => ({ tag: el.tagName, class: typeof el.className === 'string' ? el.className.slice(0, 130) : '', right: Math.round(el.getBoundingClientRect().right) })).slice(0, 10),
        }));
        console.log(JSON.stringify({ path, width, ...result, errors }));
        await page.screenshot({path: 'redesign-screenshots/' + width + '-' + (path.slice(1).replaceAll('/', '-') || 'home') + '.png', animations: 'disabled'});
        if (result.overflow > 3) failures.push(width + ' ' + path + ' horizontal overflow: ' + result.overflow + 'px');
        if (!result.bodyFont.includes('Inter')) failures.push(width + ' ' + path + ' missing Inter body declaration');
        if (!result.loadedFonts.includes('Inter') || !result.loadedFonts.includes('Bricolage Grotesque')) failures.push(width + ' ' + path + ' fonts not loaded');
        if (errors.length) failures.push(width + ' ' + path + ' JS errors: ' + errors.join('; '));
      } catch (e) {
        failures.push(width + ' ' + path + ' ' + e.message);
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
