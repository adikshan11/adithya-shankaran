import { existsSync, readFileSync } from 'node:fs';
import { expect, open, pages, reach, states, test } from './fixtures.mjs';

const file = (path) => {
  const clean = path.replace(/\/$/, '');
  return [`dist${clean}/index.html`, `dist${clean}`].find((f) => existsSync(f) && !f.endsWith('dist') && /\.\w+$/.test(f));
};

test('every link inside the site leads somewhere', async ({ page }) => {
  const dead = [];
  for (const path of Object.values(pages)) {
    await open(page, path);
    const links = await page.$$eval('a[href]', (all) => all.map((a) => a.getAttribute('href')));
    for (const href of links) {
      if (/^(https?:|mailto:)/.test(href)) continue;
      const [target, anchor] = href.split('#');
      const found = file((target || path).split('?')[0]);
      // #top is every browser's own way to the start of a page
      if (!found || (anchor && anchor !== 'top' && !readFileSync(found, 'utf8').includes(`id="${anchor}"`))) dead.push(`${path} -> ${href}`);
    }
  }
  expect(dead).toEqual([]);
});

test('anchor links land below the header', async ({ page }) => {
  await open(page, pages.home);
  for (const [link, id] of [['How I build', 'principles'], ['Let’s connect', 'contact']]) {
    await page.locator('header').getByRole('link', { name: link }).click();
    const header = await page.locator('header .glass').boundingBox();
    await expect.poll(async () => (await page.locator(`#${id} h2`).first().boundingBox()).y).toBeGreaterThan(header.y + header.height);
  }
});

test('the activity chart is drawn with reduced motion on', async ({ page }) => {
  await open(page, pages.activity);
  // a day with no tokens has a bar of no height, so count the ones that show
  await expect.poll(() => page.locator('.usage-chart rect:not(.hit)').evaluateAll((bars) => bars.filter((bar) => bar.getBoundingClientRect().height > 1).length)).toBeGreaterThan(5);
});

test('ripples stay in the water', async ({ page }) => {
  await open(page, pages.floodgate);
  // the wave's lowest point is at 385; a ring grows to 1.25 times its size
  const tops = await page.locator('.pipeline .ripple').evaluateAll((rings) => rings.map((ring) => ring.cy.baseVal.value - ring.ry.baseVal.value * 1.25));
  for (const top of tops) expect(top).toBeGreaterThan(385);
});

// what the pipeline shows must be what happened
for (const state of states.filter((s) => s.result)) {
  test(`${state.name} tells the truth`, async ({ page }) => {
    await open(page, pages.floodgate);
    await reach(page, state);
    await expect(page.locator('.gate-result')).toContainText(state.result);
    if (!state.stages) return;
    const told = await page.getByRole('list', { name: 'Run' }).locator('li').allTextContents();
    expect(told.map((line) => line.split(', ')[1].split(':')[0])).toEqual(state.stages);
    // a box is drawn as warned or failed exactly when its stage was
    const bad = state.stages.filter((s) => s === 'warning' || s === 'failed').length;
    await expect(page.locator('.pipeline .badge.is-warning, .pipeline .badge.is-failed')).toHaveCount(bad);
  });
}

test('the batch claims follow from the table', async ({ page }) => {
  await open(page, pages.floodgate);
  const cells = async (row) => (await page.getByRole('row', { name: row }).locator('td').allTextContents()).map((c) => c.replace(/,/g, ''));
  const orders = await cells(/^Orders/), unique = await cells(/^Unique/), latest = await cells(/^Latest/);
  expect(orders[2] - unique[2]).toBe(212);
  expect([unique[1], unique[3]]).toEqual([orders[1], orders[3]]);
  expect(Math.round((23 * 60 + 59 - latest[1].split(':').reduce((h, m) => h * 60 + +m)) / 60)).toBe(6);
});

test('keyboard alone can choose, and reset returns to the start', async ({ page }) => {
  await open(page, pages.floodgate);
  await page.getByRole('button', { name: 'Load B' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.gate-result')).toContainText('212 repeated rows');
  await page.getByRole('button', { name: 'Reset' }).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.gate-result')).toBeEmpty();
  await expect(page.locator('.pipeline .badge')).toHaveCount(0);
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('a tap chooses and brings the run into view', async ({ page }) => {
    await open(page, pages.floodgate, { width: 390, height: 844 });
    await page.getByRole('button', { name: 'Load C' }).tap();
    await expect(page.locator('.gate-picture')).toBeInViewport({ ratio: 0.9 });
  });
});

test('quick changes leave no old run behind', async ({ page }) => {
  await open(page, pages.floodgate);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const name of ['Load C', 'Load B', 'The 3 a.m. job', 'Give it till 5', 'Monday’s batches']) await page.getByRole('button', { name, exact: true }).click();
  await page.clock.runFor(10000);
  await page.waitForTimeout(5000);
  await expect(page.locator('.gate-result')).toBeEmpty();
});

test('a failed or missing track leaves no broken card', async ({ page }) => {
  await page.route('**/api/now-playing', (route) => route.fulfill({ json: null }));
  await open(page, pages.home);
  await expect(page.getByRole('heading', { name: 'Off the clock' })).toBeVisible();
  await expect(page.locator('.spotify-note a, .note-card')).toHaveCount(0);
});
