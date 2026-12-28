import { expect, open, pages, reach, states, test, widths } from './fixtures.mjs';

/* Measured in the page. Each rule returns the elements that break it, so a failure names them. */
const measure = () => {
  const root = document.documentElement;
  const name = (e) => `${e.tagName.toLowerCase()}.${(e.getAttribute('class') ?? '').split(' ')[0]} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)}"`;
  const shown = (e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && e.getBoundingClientRect().width > 1 && !e.closest('.sr-only, [inert]');
  const clippedByParent = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true;
    return false;
  };
  const all = [...document.querySelectorAll('body *')].filter((e) => !e.ownerSVGElement && shown(e));
  const controls = all.filter((e) => e.matches('a[href], button, input, select, summary'));
  const found = { overflow: [], cut: [], overlap: [], size: [], centre: [], target: [], pointer: [], marks: [] };

  if (root.scrollWidth > root.clientWidth) found.overflow.push(`page is ${root.scrollWidth}px wide in ${root.clientWidth}px`);
  for (const e of all) if (e.getBoundingClientRect().right > root.clientWidth + 1 && !clippedByParent(e) && !e.matches('[aria-hidden="true"]')) found.overflow.push(name(e));
  // words hidden by a box, unless an ellipsis says so
  for (const e of all) {
    const s = getComputedStyle(e);
    const ownText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (ownText && s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 1) found.cut.push(name(e));
  }
  // two controls on top of each other (the piano's black keys are meant to overlap the white ones)
  const inFlow = controls.filter((e) => !e.closest('.kb, header'));
  inFlow.forEach((a, i) => inFlow.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a)) return;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (x > 2 && y > 2) found.overlap.push(`${name(a)} and ${name(b)}`);
  }));
  // buttons that are one set keep one height
  for (const set of ['.gate-choices button', '.gate-tabs button', '.gate-foot .pill', 'header nav a, header a[href="/floodgate"], header a[href$=".pdf"]']) {
    const heights = [...document.querySelectorAll(set)].filter(shown).map((e) => Math.round(e.getBoundingClientRect().height));
    if (heights.length > 1 && Math.max(...heights) - Math.min(...heights) > 1) found.size.push(`${set}: ${heights.join(', ')}`);
  }
  // an icon beside one line of words sits on that line's middle
  for (const e of controls) {
    const icon = e.querySelector(':scope > svg');
    const text = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!icon || !text || !shown(icon)) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    if (range.getClientRects().length !== 1) continue;
    const a = icon.getBoundingClientRect(), b = range.getBoundingClientRect();
    const off = a.y + a.height / 2 - (b.y + b.height / 2);
    if (Math.abs(off) > 2.5) found.centre.push(`${name(e)}: icon ${off.toFixed(1)}px off`);
  }
  // WCAG 2.2 target size; links inside a sentence are excepted
  for (const e of controls) {
    const r = e.getBoundingClientRect();
    if ((r.width < 23.5 || r.height < 23.5) && !(e.tagName === 'A' && e.closest('p, li, dd, td, figcaption'))) found.target.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // a hand cursor only on things that do something
  for (const e of all) if (getComputedStyle(e).cursor === 'pointer' && !e.closest('a[href], button, label, summary, input, select, [role="button"], [tabindex]')) found.pointer.push(name(e));
  // a status mark stands clear of every box of the diagram
  for (const mark of document.querySelectorAll('.pipeline .badge')) {
    const m = mark.getBoundingClientRect();
    for (const box of mark.ownerSVGElement.querySelectorAll('.node')) {
      const b = box.getBoundingClientRect();
      if (Math.min(m.right, b.right) - Math.max(m.left, b.left) > 0 && Math.min(m.bottom, b.bottom) - Math.max(m.top, b.top) > 0) found.marks.push(`${mark.getAttribute('class')} touches ${box.parentElement.textContent}`);
    }
  }
  return found;
};

const clean = { overflow: [], cut: [], overlap: [], size: [], centre: [], target: [], pointer: [], marks: [] };

for (const width of widths) {
  for (const [label, path] of Object.entries(pages)) {
    test(`${label} at ${width}px`, async ({ page }) => {
      await open(page, path, { width });
      expect(await page.evaluate(measure)).toEqual(clean);
    });
  }
  test(`floodgate states at ${width}px`, async ({ page }) => {
    for (const state of states.slice(1)) {
      await open(page, pages.floodgate, { width });
      await reach(page, state);
      expect(await page.evaluate(measure), state.name).toEqual(clean);
    }
  });
}

test('choosing does not move the choices on desktop', async ({ page }) => {
  await open(page, pages.floodgate);
  const buttons = page.locator('.gate-choices');
  const before = await buttons.boundingBox();
  await page.getByRole('button', { name: 'Load A' }).click();
  await expect(page.locator('.gate-fact')).toBeVisible();
  expect(await buttons.boundingBox()).toEqual(before);
});
