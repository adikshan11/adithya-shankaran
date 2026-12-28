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

test('the first note on the small keyboard is the piano, without a wait', async ({ page }) => {
  await page.addInitScript(() => {
    window.heard = [];
    // only what sounds a note: a recording longer than a second, or a tone at a note's pitch (not the start-up vibrato)
    const listen = (type, node, isNote) => {
      const start = type.prototype.start;
      type.prototype.start = function (...args) {
        if (isNote(this)) window.heard.push({ node, at: performance.now() });
        return start.apply(this, args);
      };
    };
    listen(AudioBufferSourceNode, 'sample', (source) => source.buffer?.duration > 1);
    listen(OscillatorNode, 'synth', (tone) => tone.frequency.value > 100);
  });
  const asked = [];
  page.on('request', (request) => request.url().endsWith('/C4.mp3') && asked.push(request.url()));
  await open(page, pages.home);
  await page.locator('.kb').scrollIntoViewIfNeeded();
  // the wait came from downloading at the press: the recording has to be here before anyone touches a key
  await expect.poll(() => asked.length).toBe(1);
  // a mouse rests on a key for a moment before it clicks
  await page.locator('.kb [data-midi="60"]').hover();
  await page.waitForTimeout(600);
  await page.evaluate(() => (window.pressed = performance.now()));
  await page.locator('.kb [data-midi="60"]').click();
  await expect.poll(() => page.evaluate(() => window.heard.length)).toBeGreaterThan(0);
  const first = await page.evaluate(() => ({ node: window.heard[0].node, ms: window.heard[0].at - window.pressed }));
  expect(first.node).toBe('sample');
  expect(asked.length, 'nothing left to download at the press').toBe(1);
  // loose on purpose: starting audio takes about 100ms on a laptop and several times that on a shared build machine
  expect(first.ms).toBeLessThan(1000);
  console.log(`first note after ${Math.round(first.ms)} ms`);
});

test('the full piano’s status line names the chosen sound, and one note reads as one note', async ({ page }) => {
  await open(page, '/?piano=1');
  await page.locator('[aria-controls="piano-stage"]').click();
  const line = page.locator('.pa-message').first();
  await expect(line).toContainText('Grand Piano ready.', { timeout: 15000 });
  await page.getByRole('button', { name: 'Strings', exact: true }).first().click();
  await expect(line).toHaveText('String Ensemble ready.', { timeout: 15000 });
  await page.keyboard.press('z');
  await expect(page.locator('.pa-sheet-hint').first()).toHaveText('1 note written');
});

test('keys across the whole large piano sound like the piano as soon as it opens', async ({ page }) => {
  await page.addInitScript(() => {
    window.heard = [];
    const listen = (type, node, isNote) => {
      const start = type.prototype.start;
      type.prototype.start = function (...args) {
        if (isNote(this)) window.heard.push(node);
        return start.apply(this, args);
      };
    };
    listen(AudioBufferSourceNode, 'piano', (source) => source.buffer?.duration > 3); // the grand's recordings
    listen(OscillatorNode, 'synth', (tone) => tone.type === 'triangle' && tone.frequency.value > 30);
  });
  await open(page, '/?piano=1');
  await page.locator('[aria-controls="piano-stage"]').click();
  await page.locator('.pa-tear.pa-go').first().waitFor({ state: 'attached' });
  for (const key of [36, 41, 48, 60, 72, 84, 91, 96]) {
    const note = page.locator(`#piano-stage [data-key="${key}"]`).first();
    const box = await note.boundingBox();
    await page.evaluate(() => (window.heard = []));
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.85);
    await page.mouse.down();
    await expect.poll(() => page.evaluate(() => window.heard[0]), { message: `key ${key}` }).toBe('piano');
    await page.mouse.up();
  }
});

test('the curtain stays shut until the large piano is ready, then parts', async ({ page }) => {
  await open(page, pages.home);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('[aria-controls="piano-stage"]').click();
  const covered = () => page.evaluate(() => [...document.querySelectorAll('.pa-drape')].reduce((sum, drape) => sum + drape.getBoundingClientRect().width, 0) / innerWidth);
  await page.locator('.pa-tuning').waitFor();
  await page.waitForTimeout(900);
  expect(await page.locator('.pa-tear.pa-go').count()).toBe(0);
  expect(await covered()).toBeGreaterThan(0.99);
  await page.locator('.pa-tear.pa-go').waitFor({ state: 'attached' });
  // the parting itself takes 2.4s, and far longer on a machine busy with the other checks
  await expect.poll(covered, { timeout: 20_000 }).toBeLessThan(0.5);
});

test('the rules row fades only on the side with more cards', async ({ page }) => {
  await open(page, pages.home);
  const rail = page.locator('.rail');
  await rail.scrollIntoViewIfNeeded();
  const sides = () => rail.evaluate((row) => [row.hasAttribute('data-before'), row.hasAttribute('data-after')]);
  await expect.poll(sides).toEqual([false, true]);
  await rail.evaluate((row) => row.scrollTo({ left: row.scrollWidth, behavior: 'instant' }));
  await expect.poll(sides).toEqual([true, false]);
});

test('the rules slider rests at the start and follows the drag', async ({ page }) => {
  for (const width of [1440, 390]) {
    await open(page, pages.home, { width });
    const slider = page.locator('.slider');
    await slider.scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('.rail').evaluate((rail) => rail.scrollLeft)).toBe(0);
    const box = await slider.boundingBox();
    const at = (share) => box.x + 28 + (box.width - 56) * share; // the thumb is 56px wide
    await page.mouse.move(at(0), box.y + box.height / 2);
    await page.mouse.down();
    // every few pixels of the thumb moves the cards, not only every hundredth of the way
    await page.mouse.move(at(0.503), box.y + box.height / 2);
    expect(Number(await slider.inputValue()) % 1, 'slider moves in fine steps').not.toBe(0);
    await page.mouse.move(at(0), box.y + box.height / 2);
    for (let step = 1; step <= 10; step++) {
      await page.mouse.move(at(step / 10), box.y + box.height / 2);
      await page.waitForTimeout(80);
      expect(Math.abs((await slider.inputValue()) - step * 10), `thumb at ${step * 10}%, ${width}px`).toBeLessThanOrEqual(3);
    }
    await page.mouse.up();
    const before = await page.locator('.rail').evaluate((rail) => rail.scrollLeft);
    await slider.press('ArrowLeft');
    await expect.poll(() => page.locator('.rail').evaluate((rail) => rail.scrollLeft)).toBeLessThan(before - 50);
  }
});

test('a song with no preview offers no play button, only a link to it', async ({ page }) => {
  const url = 'https://open.spotify.com/track/4EHZ571PqEo5hH4HSegSA3';
  await page.route('**/api/now-playing', (route) => route.fulfill({ json: { playing: true, title: 'Dogs - Early Version', artist: 'Pink Floyd', url, progress: 79000, duration: 1072000 } }));
  await open(page, pages.home);
  await expect(page.locator('a.spotify-note')).toHaveAttribute('href', url);
  await expect(page.locator('button.spotify-note')).toHaveCount(0);
  await expect(page.locator('.spotify-note svg')).toHaveCount(0);
  await expect(page.locator('.spotify-progress')).toBeVisible();
});
