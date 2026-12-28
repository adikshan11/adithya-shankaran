import { existsSync } from 'node:fs';
import { expect, open, pages, reach, states, test } from './fixtures.mjs';

// fonts draw differently on each system, so each needs its own baselines
test.skip(!existsSync(`tests/quality/baselines/${process.platform}`) && !process.env.UPDATING, `no ${process.platform} baselines yet`);

const sizes = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1000 }, phone: { width: 390, height: 844 } };
const options = { fullPage: true, animations: 'disabled', scale: 'css', maxDiffPixelRatio: 0.001 };

// pictures further down load late: visit them all first
const settle = async (page) => {
  await page.evaluate(async () => {
    for (const img of document.images) img.loading = 'eager';
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    window.scrollTo(0, 0);
  });
};

for (const [size, viewport] of Object.entries(sizes)) {
  for (const scheme of ['light', 'dark']) {
    test(`pages, ${size}, ${scheme}`, async ({ page }) => {
      for (const [label, path] of Object.entries(pages)) {
        await open(page, path, { ...viewport, scheme });
        await settle(page);
        await expect.soft(page).toHaveScreenshot(`${label}-${size}-${scheme}.png`, options);
      }
    });
  }
}

for (const scheme of ['light', 'dark']) {
  test(`floodgate states, ${scheme}`, async ({ page }) => {
    for (const state of states.slice(1)) {
      await open(page, pages.floodgate, { scheme });
      await reach(page, state);
      await page.mouse.move(0, 0);
      await expect.soft(page.locator('.gate')).toHaveScreenshot(`gate-${state.name}-${scheme}.png`, options);
    }
  });
}
