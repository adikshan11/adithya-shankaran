// Plants one fault at a time in the running page (no source file is touched) and demands that the named check
// fails on it. A check that stays green with its fault planted is not checking anything.
import { spawnSync } from 'node:child_process';

// [fault, spec, test name, what the failure must mention]
const cases = [
  ['overflow', 'layout', 'floodgate at 320px', 'page is'],
  ['unequal', 'layout', 'floodgate at 1440px', '.gate-tabs button:'],
  ['offcentre', 'layout', 'floodgate states at 1440px', 'px off'],
  ['overlap', 'layout', 'floodgate at 1440px', ' and button'],
  ['clipped', 'layout', 'floodgate at 1440px', 'h1.gate-title'],
  ['fakebutton', 'layout', 'floodgate at 1440px', 'h1.gate-title'],
  ['deadlink', 'function', 'every link', 'no-such-page'],
  ['noname', 'a11y', 'axe: floodgate, light', 'button-name'],
  ['lie', 'function', 'load-a tells the truth', '6 hours of sales missing'],
  ['nochart', 'function', 'activity chart', 'toBeGreaterThan'],
  ['markover', 'layout', 'floodgate states at 1440px', 'touches'],
  ['colour', 'visual', 'pages, desktop, light', 'pixels'],
];

let missed = 0;
for (const [fault, spec, title, evidence] of cases) {
  const run = spawnSync('npx', ['playwright', 'test', spec, '-g', title], { env: { ...process.env, QUALITY_DEFECT: fault }, encoding: 'utf8' });
  const caught = run.status !== 0 && run.stdout.includes(evidence);
  if (!caught) missed += 1;
  console.log(`${caught ? 'caught' : 'MISSED'}  ${fault}  (${spec}: ${title})`);
}
process.exit(missed ? 1 : 0);
