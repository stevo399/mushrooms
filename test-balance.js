// Tests for the November 30 worker and balance changes. Run with: node test-balance.js
// See docs/reviews/2026-11-30-worker-and-balance-review.md for the reasons behind each rule.
const assert = require('node:assert/strict'), fc = require('fast-check');
const { Engine, E, migrate, FUEL, MEAL_XP, BOT_GROWTH } = require('./engine').MU;

// A planet with one worker. `spores` is what is left after buying it.
function withWorker(spores = 100, enabled) {
  let g = new Engine(), p = g.p;
  p.spores = 1000; g.buyBot(); p.spores = spores; p.free = 0;
  let b = p.bots[0];
  if (enabled) b.enabled = { ...enabled };
  return { g, p, f: g.f, b };
}
const ALL = { water: true, clear: true, harvest: true, plant: true };

// --- Tuning values ---
{
  assert.equal(E[0][1], 20, 'Standard farms: 20 seconds without water before death');
  assert.deepEqual(FUEL, [90, 180, 300, 480], 'fuel seconds for Common, Fine, Superior, Exceptional');
  assert.deepEqual(MEAL_XP, [1, 4, 7, 10]);
  console.log('Tuning value assertions passed');
}

// --- New workers ---
{
  let { b } = withWorker();
  assert.equal(b.fuel, 480, 'a new worker starts with 8 minutes of fuel');
  assert.deepEqual(b.enabled, { water: true, clear: true, harvest: true, plant: false }, 'harvest is on by default');
  console.log('New worker assertions passed');
}

// --- Eating: fuel and XP depend on quality ---
for (let q = 0; q < 4; q++) {
  let { g, p, b } = withWorker(100, { water: true, clear: true, harvest: false, plant: false });
  b.priority = 'clear,water,harvest,plant';
  b.fuel = 0; p.quality[q] = 1;
  g.tick();
  assert.equal(p.quality[q], 0, 'the worker ate the mushroom');
  assert.equal(b.fuel, FUEL[q] - .25, `quality ${q} gives ${FUEL[q]} seconds of fuel`);
  assert.equal(b.xp.clear, MEAL_XP[q], 'XP goes to the first enabled task in the priority list');
  assert.equal(b.xp.water, 0);
}
{
  // The first task in the list is turned off, so the XP goes to the next one.
  let { g, p, b } = withWorker(100, { water: true, clear: false, harvest: false, plant: false });
  b.priority = 'clear,water,harvest,plant'; b.fuel = 0; p.quality[3] = 1;
  g.tick();
  assert.equal(b.xp.water, 10); assert.equal(b.xp.clear, 0);
  // Lowest quality is still eaten first.
  b.fuel = 0; p.quality = [1, 0, 0, 1]; g.tick();
  assert.deepEqual(p.quality, [0, 0, 0, 1]);
  console.log('Eating assertions passed');
}

// --- A hungry worker harvests its own food ---
{
  let { g, p, f, b } = withWorker(100, { water: true, clear: true, harvest: true, plant: false });
  b.threshold = 3; // would normally wait for Exceptional
  for (let i of [0, 5]) g.perform(p, f, i, 'plant', 'r');
  f.cells[0].born = g.s.time - 130; // Common
  f.cells[5].born = g.s.time - 200; // Fine, the ripest
  b.fuel = 0;
  for (let k = 0; k < 40 && f.cells[5]; k++) { for (let c of f.cells) if (c) c.water = g.s.time; g.tick() }
  assert.equal(f.cells[5], null, 'the worker harvested the ripest mushroom');
  assert(f.cells[0], 'and only one');
  g.tick();
  assert.equal(b.fuel, FUEL[1] - .25, 'then ate it');
  console.log('Hungry harvest assertions passed');
}
{
  // Harvest is off: the status tells the player what to do.
  let { g, p, f, b } = withWorker(100, { water: true, clear: true, harvest: false, plant: false });
  g.perform(p, f, 0, 'plant', 'r'); f.cells[0].born = g.s.time - 200; b.fuel = 0;
  g.tick();
  assert.match(b.status, /Out of fuel/); assert.match(b.status, /harvest/i);
}
{
  // A hungry worker does not take a watering mushroom that other mushrooms depend on while a regular one is ripe.
  let { g, p, f, b } = withWorker(1000, { water: true, clear: true, harvest: true, plant: false });
  for (let [i, k] of [[1, 'w'], [2, 'w'], [0, 'r'], [3, 'r'], [50, 'r']]) g.perform(p, f, i, 'plant', k);
  f.cells[1].born = g.s.time - 300; f.cells[50].born = g.s.time - 130; b.fuel = 0;
  for (let k = 0; k < 40 && f.cells[50]; k++) { f.cells[50].water = g.s.time; g.tick() }
  assert.equal(f.cells[50], null); assert.equal(f.cells[1].kind, 'w');
}

// --- Auto-sell keeps 30 minutes of food for active workers ---
{
  let { g, p, b } = withWorker(100, ALL);
  p.quality = [50, 0, 0, 0]; p.auto[0] = { enabled: true, reserve: 0 };
  for (let k = 0; k < 20; k++) g.tick(); // one 5-second pulse
  assert.equal(p.quality[0], 20, '1800 / 90 = 20 Common mushrooms kept');
  // Exceptional: 1800 / 480 = 3.75, so 4 are kept. The player's reserve is added on top.
  p.quality = [0, 0, 0, 30]; p.auto[3] = { enabled: true, reserve: 5 };
  for (let k = 0; k < 20; k++) g.tick();
  assert.equal(p.quality[3], 9);
  // Lowest quality covers the need first: 10 Common = 900 s, then 2 Superior = 600 s, then 1 more Superior.
  p.quality = [10, 0, 10, 0]; p.auto[0].enabled = false; p.auto[2] = { enabled: true, reserve: 0 };
  for (let k = 0; k < 20; k++) g.tick();
  assert.equal(p.quality[2], 3);
  // A worker with every task off eats nothing, so nothing is kept for it.
  b.enabled = { water: false, clear: false, harvest: false, plant: false };
  p.quality = [0, 0, 10, 0];
  for (let k = 0; k < 20; k++) g.tick();
  assert.equal(p.quality[2], 0);
  console.log('Auto-sell food reserve assertions passed');
}

// --- Watering mushroom replants cost what the plot first cost ---
{
  let g = new Engine(), p = g.p, f = g.f; p.spores = 1e6;
  for (let i = 0; i < 15; i++) assert(g.perform(p, f, i, 'plant', 'w'));
  assert.equal(g.price(f), 262, 'the 16th costs priceAt(15)');
  f.cells[0] = null; // harvested
  assert.equal(g.waterCost(f, 0), 5, 'replanting A1 costs what A1 first cost');
  assert.equal(g.price(f), 262, 'an empty watering plot still holds its place in the price');
  let s = p.spores; assert(g.perform(p, f, 0, 'plant', 'w')); assert.equal(s - p.spores, 5);
  // Planting a regular mushroom on an empty watering plot gives up the plot.
  f.cells[14] = null; assert.equal(g.price(f), 262);
  assert(g.perform(p, f, 14, 'plant', 'r'));
  assert.equal(g.price(f), 231, 'the plot is given up, so the next one costs priceAt(14)');
  console.log('Replant price assertions passed');
}
{
  // Exploit check: removing cheap watering mushrooms and planting new ones must not make extra cheap plots.
  let g = new Engine(), p = g.p, f = g.f; p.spores = 1e6;
  g.perform(p, f, 0, 'plant', 'w'); g.perform(p, f, 1, 'plant', 'w'); // 5 + 8
  f.cells[0] = f.cells[1] = null;
  let s = p.spores; g.perform(p, f, 50, 'plant', 'w'); g.perform(p, f, 51, 'plant', 'w');
  assert.equal(s - p.spores, 13 + 20, 'new plots cost the 3rd and 4th price');
}
// Property: after any mix of planting, harvesting and dying, the prices held by the plots are exactly
// the first K prices, where K is the number of plots held. So no order of actions makes watering mushrooms cheaper.
fc.assert(fc.property(fc.array(fc.record({ op: fc.constantFrom('w', 'r', 'harvest', 'die', 'clear'), i: fc.integer({ min: 0, max: 19 }) }), { maxLength: 80 }), ops => {
  let g = new Engine(), p = g.p, f = g.f; p.spores = 1e9;
  for (let { op, i } of ops) {
    let c = f.cells[i];
    if (op === 'w' || op === 'r') g.perform(p, f, i, 'plant', op);
    else if (op === 'harvest' && c && !c.dead) { c.born = g.s.time - 300; g.perform(p, f, i, 'harvest') }
    else if (op === 'die' && c && !c.dead) g.kill(f, i);
    else if (op === 'clear') g.perform(p, f, i, 'clear');
  }
  let held = f.paid.filter(x => x != null).sort((a, b) => a - b), K = held.length;
  assert.deepEqual(held, [...Array(K).keys()].map(n => g.priceAt(n)));
  // Every living watering mushroom holds a plot.
  f.cells.forEach((c, i) => { if (c && !c.dead && c.kind === 'w') assert.notEqual(f.paid[i], null) });
}), { numRuns: 300 });
console.log('Property passed: replant prices never get cheaper than the price list');

// --- A worker does not harvest a watering mushroom it cannot afford to replant ---
{
  let { g, p, f, b } = withWorker(1000, ALL);
  b.xp = { water: 25245, clear: 25245, harvest: 25245, plant: 25245 }; p.quality[0] = 50;
  for (let [i, k] of [[1, 'w'], [2, 'w'], [0, 'r'], [3, 'r'], [11, 'r'], [12, 'r']]) g.perform(p, f, i, 'plant', k);
  b.policy = 'blueprint'; f.cells[2].born = g.s.time - 450; // C1 is Exceptional, replant costs 8
  p.spores = 4;
  for (let k = 0; k < 4 * 30; k++) { g.tick(); p.spores = Math.min(p.spores, 4) }
  assert.equal(f.cells[2]?.kind, 'w', 'C1 was not harvested');
  p.spores = 100;
  for (let k = 0; k < 4 * 30; k++) g.tick();
  assert.equal(f.cells[2]?.kind, 'w', 'C1 was harvested and replanted once spores were there');
  assert(g.age(f.cells[2]) < 60);
  console.log('Watering mushroom harvest assertions passed');
}

// --- Mushrooms that dry out together: an idle worker keeps them all alive if the work fits ---
fc.assert(fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 1000 }), fc.integer({ min: 1, max: 30 }), (env, xp, want) => {
  let { g, p, f, b } = withWorker(1000, { water: true, clear: true, harvest: false, plant: false });
  f.env = env; p.quality[0] = 100; b.xp.water = xp;
  let H = E[env][1], d = Math.ceil(g.duration(b, 'water') * 4 - 1e-9) / 4, n = Math.min(want, Math.floor((H - 4) / d), 50);
  if (n < 1) return;
  for (let k = 0; k < n; k++) g.perform(p, f, (k * 2) % 100 + Math.floor(k * 2 / 100), 'plant', 'r');
  let deaths = 0, kill = g.kill.bind(g); g.kill = (ff, i) => { deaths++; kill(ff, i) };
  for (let k = 0; k < 4 * H * 3; k++) g.tick();
  assert.equal(deaths, 0, `${n} mushrooms, ${d}s each, ${H}s limit`);
}), { numRuns: 60 });
console.log('Property passed: synchronized mushrooms survive when the work fits');

// --- Mixed deadlines: when one mushroom in the plan needs a start, the worker starts at the front ---
// k-th deadline (in plan order) >= k jobs of work, so earliest-deadline-first saves every mushroom.
fc.assert(fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 1000 }),
  fc.array(fc.double({ min: 0.5, max: 15, noNaN: true }), { minLength: 2, maxLength: 8 }), (env, xp, extra) => {
  let { g, p, f, b } = withWorker(1000, { water: true, clear: false, harvest: false, plant: false });
  f.env = env; p.quality[0] = 100; b.xp.water = xp;
  let H = E[env][1], d = Math.ceil(g.duration(b, 'water') * 4 - 1e-9) / 4;
  let ids = extra.map((_, k) => k * 2 + (Math.floor(k * 2 / 10) % 2)); // spaced out, no neighbors touch
  for (let i of ids) g.perform(p, f, i, 'plant', 'r');
  g.s.time = 1000;
  let ok = true;
  ids.forEach((i, k) => { let due = (k + 1) * d + extra[k]; if (due > H - 1) ok = false; f.cells[i].water = 1000 - H + due; f.cells[i].born = 1000 });
  if (!ok) return;
  let deaths = 0, kill = g.kill.bind(g); g.kill = (ff, i) => { if (!ff.cells[i].dead) deaths++; kill(ff, i) };
  for (let k = 0; k < 4 * H * 2; k++) g.tick();
  assert.equal(deaths, 0, `deadlines ${ids.map((i, k) => ((k + 1) * d + extra[k]).toFixed(2))}, ${d}s each`);
}), { numRuns: 200 });
// The case from the Climate control sim: the first in line triggers last, but all three fit if it goes first.
{
  let { g, p, f, b } = withWorker(1000, { water: true, clear: false, harvest: false, plant: false });
  f.env = 3; p.quality[0] = 100;
  let ids = [0, 4, 8];
  for (let i of ids) g.perform(p, f, i, 'plant', 'r');
  let d = Math.ceil(g.duration(b, 'water') * 4 - 1e-9) / 4;
  g.s.time = 1000; [d + 2.5, 2 * d + .5, 3 * d + .5].forEach((due, k) => { f.cells[ids[k]].water = 1000 - 90 + due; f.cells[ids[k]].born = 1000 });
  for (let k = 0; k < 4 * 20; k++) g.tick();
  assert(ids.every(i => f.cells[i] && !f.cells[i].dead), 'all three are watered in time');
}
console.log('Property passed: mixed deadlines are watered earliest first');

// --- Busy farm: the watering plan is shared by the farm's workers, so they still harvest ---
// Before the fix, 5 workers on a Greenhouse farm watered early all the time and every watering mushroom died of old age at 25 minutes.
{
  let g = new Engine(), p = g.p, f = g.f; f.env = 2; p.spores = 1e6; p.free = 0;
  for (let k = 0; k < 5; k++) { g.buyBot(); Object.assign(p.bots[k].enabled, { water: true, clear: true, harvest: true, plant: true }) }
  p.spores = 2000;
  let deaths = 0, kill = g.kill.bind(g); g.kill = (ff, i) => { if (!ff.cells[i].dead) deaths++; kill(ff, i) };
  for (let k = 0; k < 4 * 28 * 60; k++) g.tick();
  assert.equal(deaths, 0, 'no mushroom dies on a Greenhouse farm with 5 workers');
  console.log('Shared watering plan assertions passed');
}

// --- A worker with no food in stock finds food before its fuel runs out, between jobs ---
{
  let { g, p, f, b } = withWorker(100, { water: true, clear: true, harvest: true, plant: false });
  g.perform(p, f, 0, 'plant', 'r'); f.cells[0].born = g.s.time - 200; // Fine, below the Exceptional policy
  b.fuel = 40; let stalled = [];
  for (let k = 0; k < 4 * 60; k++) { f.cells[0] && (f.cells[0].water = g.s.time); g.tick(); if (/^(Out of fuel|Hungry)/.test(b.status)) stalled.push(b.status) }
  assert.deepEqual(stalled, [], 'the worker never stopped to look for food');
  assert(b.fuel > 100, 'it ate the Fine mushroom');
  assert.equal(f.cells[0], null, 'it harvested the Fine mushroom for food');
  console.log('Early food assertions passed');
}
// --- The worker skips a mushroom it cannot reach in time, and saves the rest ---
{
  let { g, p, f, b } = withWorker(1000, { water: true, clear: false, harvest: false, plant: false });
  b.xp.water = 6370; p.quality[0] = 100; // 1 second per watering
  let ids = [0, 2, 4, 6, 8, 40];
  for (let i of ids) g.perform(p, f, i, 'plant', 'r');
  g.s.time = 100; ids.forEach((i, k) => f.cells[i].water = 100 - 20 + .5 + 1.25 * k); // deadlines 100.5, 101.75, 103, ...
  let deaths = 0, kill = g.kill.bind(g); g.kill = (ff, i) => { if (!ff.cells[i].dead) deaths++; kill(ff, i) };
  for (let k = 0; k < 4 * 10; k++) g.tick();
  assert.equal(deaths, 1, 'only A1, which nobody could reach, dies');
  console.log('Skip hopeless watering assertions passed');
}

// --- Worker price goes up by 33% for each worker bought on the planet ---
{
  let g = new Engine(), p = g.p; p.spores = 1e6;
  assert.equal(BOT_GROWTH, 1.33);
  let paid = [];
  for (let k = 0; k < 4; k++) { let s = p.spores; assert(g.buyBot()); paid.push(s - p.spores) }
  assert.deepEqual(paid, [1000, 1330, 1769, 2353]);
  assert.equal(g.botPrice(p), 3130);
  // Sending workers away does not make the next one cheaper.
  p.dead = 1000; assert(g.create('Second')); assert(g.buyShip('worker'));
  assert(g.transfer(1, 2, 0, [p.bots[0].id, p.bots[1].id]));
  assert.equal(g.botPrice(p), 3130);
  assert.equal(g.botPrice(g.byId(2)), 1000, 'each planet has its own count');
  console.log('Worker price assertions passed');
}

// --- No decline: once Exceptional, a mushroom stays Exceptional until it dies of old age ---
fc.assert(fc.property(fc.integer({ min: 0, max: 3 }), fc.double({ min: 0.65, max: 0.9999, noNaN: true }), (env, x) => {
  let g = new Engine(), f = g.f; f.env = env; g.p.spores = 100;
  g.perform(g.p, f, 0, 'plant', 'r');
  const L = E[env][2]; f.cells[0].born = g.s.time - (120 + x * (L - 120));
  return g.quality(f, f.cells[0]) === 3;
}));
console.log('Property passed: Exceptional lasts until death');

// --- Late-life harvest: a mushroom in the last 15% of its life gets harvested before it dies, whatever the setting ---
{
  // Put one regular mushroom at fraction x of its quality life (after the 2-minute baby stage).
  function aged(x, threshold) {
    let { g, p, f, b } = withWorker(100, { water: true, clear: true, harvest: true, plant: false });
    b.threshold = threshold;
    const L = E[f.env][2];
    g.s.time = 5000;
    f.cells[0] = { kind: 'r', born: 5000 - (120 + x * (L - 120)), water: 5000, production: 0, dead: false };
    return { g, p, f, b };
  }
  // Property: past the peak (85% or later), every harvest setting takes the mushroom.
  fc.assert(fc.property(fc.double({ min: 0.851, max: 0.999, noNaN: true }), fc.integer({ min: 0, max: 4 }), (x, thr) => {
    let { g, p, f, b } = aged(x, thr);
    return g.eligible(p, f, b, 0, 'harvest', new Set()) === true;
  }));
  // Property: before the peak, the Exceptional setting still waits.
  fc.assert(fc.property(fc.double({ min: 0.301, max: 0.649, noNaN: true }), x => {
    let { g, p, f, b } = aged(x, 3);
    return g.eligible(p, f, b, 0, 'harvest', new Set()) === false;
  }));
  // Whole-game check: a worker set to Exceptional or late Exceptional harvests a mushroom near the end of its life.
  for (const thr of [3, 4]) {
    let { g, f } = aged(0.9, thr), done = false;
    for (let k = 0; k < 4 * 120 && !done; k++) {
      g.tick();
      let c = f.cells[0];
      if (!c) done = 'harvested'; else if (c.dead) done = 'died'; else c.water = g.s.time;
    }
    assert.equal(done, 'harvested', 'threshold ' + thr + ': a mushroom near death must be harvested');
  }
  console.log('Past-peak harvest assertions passed');
}

// --- Save migration to version 10 ---
{
  let g = new Engine(), p = g.p, f = g.f; p.spores = 1e6;
  for (let i of [0, 1, 2]) g.perform(p, f, i, 'plant', 'w');
  let old = JSON.parse(JSON.stringify(g.s)); old.version = 9;
  for (let pl of old.planets) for (let ff of pl.farms) delete ff.paid;
  let m = migrate(old);
  assert.equal(m.version, 10);
  assert.deepEqual(m.planets[0].farms[0].paid.slice(0, 4), [5, 8, 13, null]);
  assert.equal(m.planets[0].botsBought, 0);
  assert.equal(new Engine().s.version, 10);
  console.log('Migration assertions passed');
}
console.log('All balance tests passed');
