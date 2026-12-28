import AxeBuilder from '@axe-core/playwright';
import { expect, open, pages, reach, states, test } from './fixtures.mjs';

const scan = async (page) =>
  (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(
    (v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`,
  );

for (const scheme of ['light', 'dark']) {
  for (const [label, path] of Object.entries(pages)) {
    test(`axe: ${label}, ${scheme}`, async ({ page }) => {
      await open(page, path, { scheme });
      expect(await scan(page)).toEqual([]);
    });
  }
  test(`axe: floodgate results, ${scheme}`, async ({ page }) => {
    for (const state of states.slice(1)) {
      await open(page, pages.floodgate, { scheme });
      await reach(page, state);
      expect(await scan(page), state.name).toEqual([]);
    }
  });
}

for (const [label, path] of Object.entries(pages)) {
  test(`focus can be seen: ${label}`, async ({ page }) => {
    await open(page, path);
    const unseen = new Set();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const bad = await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        const look = (x) => [x, x.parentElement, ...x.children].map((n) => { const s = getComputedStyle(n); return [s.outlineStyle !== 'none' && s.outlineWidth, s.boxShadow, s.borderColor, s.backgroundColor, s.stroke, s.fill, s.textDecorationLine].join(); }).join(';');
        const on = look(e);
        e.blur();
        const off = look(e);
        e.focus({ focusVisible: true });
        return on === off ? `${e.tagName} ${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 40)}` : null;
      });
      if (bad) unseen.add(bad);
    }
    expect([...unseen]).toEqual([]);
  });

  test(`reduced motion stops loops: ${label}`, async ({ page }) => {
    await open(page, path);
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 50).map((a) => a.animationName || a.transitionProperty));
    expect(moving).toEqual([]);
  });
}
