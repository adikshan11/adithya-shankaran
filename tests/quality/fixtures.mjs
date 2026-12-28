import { test as base, expect } from '@playwright/test';

export { expect };
// vite preview needs the trailing slash to serve a page's own file
export const pages = { home: '/', floodgate: '/floodgate/', activity: '/activity/', case: '/case/stuck-jobs/' };
export const widths = [320, 390, 768, 1440];

// a fixed answer in place of the live Spotify account
const track = { playing: false, title: 'Trains', artist: 'Porcupine Tree', url: 'https://open.spotify.com/track/4EHZ571PqEo5hH4HSegSA3', preview: 'https://example.invalid/preview.m4a' };

/* Deliberate faults for the self-test (QUALITY_DEFECT=name): each one must make some check fail. */
const defects = {
  overflow: () => document.body.insertAdjacentHTML('beforeend', '<div style="width:120vw;height:4px"></div>'),
  unequal: () => document.querySelector('.gate-tabs button')?.style.setProperty('margin-bottom', '12px'),
  offcentre: () => document.querySelector('.gate-foot button svg')?.style.setProperty('transform', 'translateY(6px)'),
  overlap: () => document.querySelector('.gate-choices button:nth-child(2)')?.style.setProperty('margin-left', '-60px'),
  clipped: () => document.querySelector('h1')?.setAttribute('style', 'width:60px;overflow:hidden;white-space:nowrap'),
  fakebutton: () => document.querySelector('h1')?.style.setProperty('cursor', 'pointer'),
  deadlink: () => document.querySelector('a[href^="/"]')?.setAttribute('href', '/no-such-page'),
  noname: () => document.querySelector('.gate-choices button')?.replaceChildren(),
  lie: () => document.querySelector('.gate-fact')?.replaceChildren('Safe load'),
  nochart: () => document.querySelectorAll('.usage-chart rect').forEach((bar) => bar.style.setProperty('display', 'none')),
  markover: () => document.querySelector('.pipeline .badge')?.setAttribute('transform', 'translate(200 189)'),
  colour: () => document.querySelector('h1')?.style.setProperty('color', 'rgb(128, 40, 200)'),
};

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.route('**/api/now-playing', (route) => route.fulfill({ json: track }));
    await page.clock.setFixedTime(new Date('2026-12-28T06:30:00Z'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await use(page);
    expect(errors, 'console and page errors').toEqual([]);
  },
});

export async function open(page, path, { width = 1440, height = 900, scheme = 'light' } = {}) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await inject(page);
}

export async function inject(page) {
  const fault = defects[process.env.QUALITY_DEFECT];
  if (fault) await page.evaluate(fault);
}

/* Every state of the Floodgate page: the two cases before a choice, then each choice. */
export const states = [
  { name: 'batches', clicks: [] },
  { name: 'load-a', clicks: ['Load A'], result: '6 hours of sales missing', stages: ['done', 'done', 'done', 'done', 'warning'] },
  { name: 'load-b', clicks: ['Load B'], result: '212 repeated rows', stages: ['done', 'done', 'failed', 'waiting', 'waiting'] },
  { name: 'load-c', clicks: ['Load C'], result: 'Safe load', stages: ['done', 'done', 'done', 'done', 'done'] },
  { name: 'job', clicks: ['The 3 a.m. job'] },
  { name: 'wait', clicks: ['The 3 a.m. job', 'Give it till 5'], result: 'marked success', stages: ['done', 'warning', 'done', 'done', 'warning'] },
  { name: 'rerun', clicks: ['The 3 a.m. job', 'Stop and re-run'], result: 'Reports ready before 6', stages: ['done', 'done', 'done', 'done', 'done'] },
  { name: 'second', clicks: ['The 3 a.m. job', 'Start a second run'], result: 'twice', stages: ['done', 'done', 'failed', 'waiting', 'waiting'] },
];

export async function reach(page, state) {
  for (const name of state.clicks) await page.getByRole('button', { name, exact: true }).click();
  await inject(page);
}
