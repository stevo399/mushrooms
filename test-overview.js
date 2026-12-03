// Tests for the Overview screen and the harvest forecast. Run with: node test-overview.js
const assert = require('node:assert/strict'), fc = require('fast-check');
const { Engine, E, Q, T } = require('./engine').MU;

// A planet with `bots` workers on farm 1 and nothing growing.
function planet(bots = 0) {
  let g = new Engine(), p = g.p, f = g.f;
  p.spores = 1e6; p.free = 0;
  for (let k = 0; k < bots; k++) g.buyBot();
  return { g, p, f };
}
// Sets the age of cell i so it is at fraction x of its quality life (x < 0 means a baby).
const setLife = (g, f, i, x) => { const L = E[f.env][2]; f.cells[i].born = g.s.time - (120 + x * (L - 120)); f.cells[i].water = g.s.time + 1e6 };
const section = (g, name) => g.overview(g.p).find(s => s.heading === name).items;

// --- harvestWhen: the forecast matches what the worker really does ---
// Property: if the forecast says "in dt seconds at quality q", then at dt the worker can harvest at quality q,
// and a moment before dt it cannot. If the forecast says never, the worker cannot harvest at any time before death.
fc.assert(fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 4 }), fc.double({ min: -0.4, max: 0.999, noNaN: true }),
  fc.integer({ min: 0, max: 6000 }), fc.boolean(), (env, thr, x, xp, fert) => {
  let { g, p, f } = planet(1), b = p.bots[0];
  f.env = env; b.threshold = thr; b.xp.harvest = xp;
  g.perform(p, f, 0, 'plant', 'r'); setLife(g, f, 0, x);
  if (fert) f.fert[0] = { speed: 1.5, left: 3 };
  const L = E[env][2], born = f.cells[0].born, c = f.cells[0];
  const at = dt => { c.born = born - dt; c.boost = 0; if (fert) c.boost = Math.min(dt * 0.5, Math.max(0, g.exStart(f) - g.age(c))); return g.age(c) < L && g.eligible(p, f, b, 0, 'harvest', new Set()) };
  c.boost = 0;
  let w = g.harvestWhen(p, f, b, 0);
  if (w) {
    assert(at(w.dt + 0.01), `eligible at forecast dt=${w.dt}`);
    assert.equal(g.quality(f, c), w.q, 'harvest quality');
    if (w.dt > 0.3) assert(!at(w.dt - 0.3), 'not eligible just before');
  } else {
    for (let dt = 0; dt < L; dt += 0.5) assert(!at(dt), `forecast said never, but eligible at ${dt}`);
  }
}), { numRuns: 400 });
console.log('Property passed: harvest forecast matches worker eligibility');

// --- Planet inventory ---
{
  let { g, p } = planet();
  p.spores = 1234; p.quality = [2, 0, 5, 1]; p.dead = 7;
  assert.deepEqual(section(g, 'Planet inventory'), ['1234 spores', '2 Common mushrooms harvested', '0 Fine mushrooms harvested',
    '5 Superior mushrooms harvested', '1 Exceptional mushroom harvested', '7 dead mushrooms']);
  p.fertilizer = 3;
  assert.equal(section(g, 'Planet inventory').at(-1), '3 fertilizer');
  console.log('Planet inventory assertions passed');
}

// --- Production: farms without workers show the next Exceptional ---
{
  let { g, p, f } = planet();
  g.perform(p, f, 0, 'plant', 'r'); g.perform(p, f, 1, 'plant', 'r');
  const L = E[f.env][2]; f.cells[0].born = g.s.time - (g.exStart(f) - 80); f.cells[1].born = g.s.time - 10;
  let items = section(g, 'Production');
  assert.match(items[0], /^Gross production: [0-9.]+ spores per minute$/);
  assert.deepEqual(items.slice(1, 2), ['Next Exceptional on farms without workers: in 1m 20s']);
  assert.equal(items[2].text, 'Next mushroom to die on this planet: Farm 1, A1, in 20s, from thirst', 'the third item; both dry out at once, so the first plot');
  f.cells[0].born -= 100;
  assert.equal(section(g, 'Production')[1], 'Next Exceptional on farms without workers: now');
  console.log('Production without workers assertions passed');
}

// --- Production: farms with workers show the next harvest at each quality, or that it will not happen ---
{
  let { g, p, f } = planet(1), b = p.bots[0];
  b.enabled.harvest = true; b.threshold = 3;
  assert.deepEqual(section(g, 'Production').slice(1), ['Next mushroom to die on this planet: none growing', 'Farms with workers have no mushrooms growing']);
  g.perform(p, f, 0, 'plant', 'r'); setLife(g, f, 0, 0.5); // Superior, reaches Exceptional at 0.65
  let items = section(g, 'Production').slice(2);
  assert.equal(items.length, 4);
  assert.equal(items[0], 'Common: workers will not harvest any with current settings');
  assert.equal(items[1], 'Fine: workers will not harvest any with current settings');
  assert.equal(items[2], 'Superior: workers will not harvest any with current settings');
  assert.match(items[3], /^Exceptional: next worker harvest in /);
  b.threshold = 0;
  assert.equal(section(g, 'Production')[4], 'Superior: next worker harvest now');
  console.log('Production with workers assertions passed');
}

// --- Next mushroom to die: the soonest death on any farm, from old age or thirst, with a way to go there ---
{
  let { g, p, f } = planet();
  g.buyFarm(); let f2 = p.farms[1];
  g.perform(p, f, 0, 'plant', 'r'); f.cells[0].born = g.s.time - (E[f.env][2] - 30); f.cells[0].water = g.s.time + 1e6; // old age in 30 s
  g.perform(p, f2, 5, 'plant', 'r'); f2.cells[5].water = g.s.time - E[f2.env][1] + 10;                                   // thirst in 10 s
  assert.deepEqual(g.nextDeath(p), { farm: 1, cell: 5, dt: 10, cause: 'thirst' });
  let item = g.overview(p).find(x => x.heading === 'Production').items.find(x => x.text);
  assert.deepEqual(item, { text: 'Next mushroom to die on this planet: Farm 2, F1, in 10s, from thirst', farm: 1, cell: 5, label: 'Take me to Farm 2, plot F1' });
  f2.cells[5].water = g.s.time + 1e6; // watered for good
  assert.deepEqual(g.nextDeath(p), { farm: 0, cell: 0, dt: 30, cause: 'old age' });
  f.cells[0] = null; f2.cells[5] = null;
  assert.equal(g.nextDeath(p), null);
  console.log('Next death assertions passed');
}

// --- Next mushroom to die: skip deaths that a worker on that farm prevents ---
{
  let { g, p, f } = planet(1), b = p.bots[0];
  g.buyFarm(); let f2 = p.farms[1];
  T.forEach(t => b.enabled[t] = false); b.enabled.water = true; b.fuel = 1e6; // worker on farm 1 waters only
  g.perform(p, f, 0, 'plant', 'r'); f.cells[0].water = g.s.time - E[f.env][1] + 5;     // thirst in 5 s, but the worker waters it
  g.perform(p, f2, 3, 'plant', 'r'); f2.cells[3].water = g.s.time - E[f2.env][1] + 15; // thirst in 15 s, no worker
  assert.deepEqual(g.nextDeath(p), { farm: 1, cell: 3, dt: 15, cause: 'thirst' });
  f2.cells[3] = null;
  f.cells[0].born = g.s.time - (E[f.env][2] - 40);                                      // old age in 40 s, no harvester
  assert.deepEqual(g.nextDeath(p), { farm: 0, cell: 0, dt: 40, cause: 'old age' });
  b.enabled.harvest = true;                                                             // the worker harvests it first
  assert.equal(g.nextDeath(p), null);
  b.enabled.water = false; b.enabled.harvest = false;                                   // worker turned off: it is at risk again
  assert.equal(g.nextDeath(p).cell, 0);
  console.log('Next death with workers assertions passed');
}

// --- Worker overview ---
{
  let { g, p, f } = planet();
  assert.deepEqual(section(g, 'Worker overview'), ['No workers on this planet']);
  g.buyBot(); g.buyBot(); p.bots.forEach(b => b.enabled.plant = true);
  p.quality = [10, 0, 0, 0]; // 10 Common = 900 seconds of fuel, 2 eaters = 7.5 minutes
  for (let i of [0, 2, 4]) g.perform(p, f, i, 'plant', 'r');
  let items = section(g, 'Worker overview'), load = Math.round(g.load(p, f) * 100);
  assert.equal(items[0], 'Workers eat about 1.3 mushrooms per minute');
  assert.equal(items[1], 'Workers harvested 0 mushrooms in the last minute');
  assert.equal(items[2], 'Food lasts about 7 minutes at this rate');
  assert.equal(items[3], `All workers: using ${load}% of what they can handle`);
  assert.equal(items[4], `Farm 1, 2 workers: using ${load}% of what they can handle`);
  // Overall capacity adds up the work on every farm and divides by every worker.
  p.spores = 1e6; g.buyFarm(); p.bots[1].farm = 1; g.perform(p, p.farms[1], 0, 'plant', 'r');
  let d0 = g.loadDetail(p, p.farms[0]), d1 = g.loadDetail(p, p.farms[1]);
  items = section(g, 'Worker overview');
  assert.equal(items[3], `All workers: using ${Math.round((d0.total + d1.total) / (0.4 * (d0.team + d1.team)) * 100)}% of what they can handle`);
  assert.equal(items.length, 6, 'one line for each farm with workers');
  console.log('Worker overview assertions passed');
}

// --- Needs attention ---
{
  let { g, p, f } = planet();
  assert.deepEqual(section(g, 'Needs attention'), ['Nothing needs attention']);
  g.perform(p, f, 0, 'plant', 'r'); g.perform(p, f, 1, 'plant', 'r'); g.perform(p, f, 2, 'plant', 'r');
  f.cells[0].water = f.cells[1].water = g.s.time - E[f.env][1] + 3; // both wilted
  g.kill(f, 2);
  g.s.paused = true;
  assert.deepEqual(section(g, 'Needs attention'), ['The game is paused', 'Farm 1: 2 wilted mushrooms', 'Farm 1: 1 dead mushroom to clear']);
  g.s.paused = false;
  g.buyBot(); let b = p.bots[0]; b.enabled.clear = true;
  b.fuel = 0; b.status = 'Out of fuel. Nothing on its farm is ready to harvest';
  p.quality = [1, 0, 0, 0];
  let items = section(g, 'Needs attention');
  assert(!items.some(t => /dead mushroom/.test(t)), 'a worker clears the dead mushroom');
  assert(items.includes('Worker ' + b.id + ': Out of fuel. Nothing on its farm is ready to harvest'));
  assert(items.includes('Food runs out in about 1 minute'));
  console.log('Needs attention assertions passed');
}

// --- Farms and prices ---
{
  let { g, p, f } = planet();
  g.perform(p, f, 0, 'plant', 'w'); g.perform(p, f, 1, 'plant', 'r'); g.perform(p, f, 5, 'plant', 'r'); g.kill(f, 5);
  assert.deepEqual(section(g, 'Farms'), ['Farm 1, Standard: 2 living, 1 dead, 0 wilted, 1 automatically watered']);
  assert.deepEqual(section(g, 'Prices'), ['Next farm: 500 spores', 'Next worker: 1000 spores', 'Next new watering mushroom plot on Farm 1: 8 spores']);
  g.buyFarm();
  assert.deepEqual(section(g, 'Prices'), ['Next farm: 2000 spores', 'Next worker: 1000 spores', 'Next fertilizer producer: 100 spores',
    'Next new watering mushroom plot on Farm 1: 8 spores', 'Next new watering mushroom plot on Farm 2: 5 spores']);
  console.log('Farms and prices assertions passed');
}

// --- The sections are always the same six, in this order, so the screen never rebuilds ---
{
  let { g } = planet();
  assert.deepEqual(g.overview(g.p).map(s => s.heading), ['Needs attention', 'Planet inventory', 'Production', 'Worker overview', 'Farms', 'Prices']);
}
console.log('All overview tests passed');
