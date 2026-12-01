// Property tests for the fertilizer quality clock. Run with: node test-props.js
const assert = require('node:assert/strict'), fc = require('fast-check');
const { Engine, E, FSTR } = require('./engine').MU;

// Quality before fertilizer existed: the real age decides it.
const oldQuality = (f, age) => { if (age < 120) return -1; let x = (age - 120) / (E[f.env][2] - 120); return x >= .95 ? 0 : x >= .85 ? 2 : x >= .65 ? 3 : x >= .3 ? 2 : x >= .1 ? 1 : 0 };

// One watered mushroom on C3. Fertilizer is spread at age `spread` (null: never).
// Returns the quality at each tick, and the age when it died.
function life(env, pct, spread) {
  let g = new Engine(), p = g.p, f = g.f, i = 22; f.env = env; p.spores = 100; p.fertilizer = 1;
  g.p.fertLevel.strength = FSTR.indexOf(pct);
  g.perform(p, f, i, 'plant', 'r');
  let c = f.cells[i], q = [], fertilized = false;
  for (;;) {
    if (c.dead) return { q, died: g.age(c), g, f, c };
    if (!fertilized && spread !== null && g.age(c) >= spread) { assert(g.fertilize(p, f, i)); fertilized = true }
    c.water = g.s.time;
    q.push({ age: g.age(c), q: g.quality(f, c), fertilized });
    g.tick();
  }
}

const env = fc.integer({ min: 0, max: 3 }), pct = fc.constantFrom(...FSTR);
const run = (name, prop, numRuns) => { fc.assert(prop, { numRuns }); console.log('Property passed: ' + name) };

// (a) After the spread, quality never goes down until Exceptional normally ends.
// (b) A fertilized mushroom dies at the same age as one with no fertilizer.
run('quality never goes down, and the death age does not change', fc.property(env, pct, fc.double({ min: 0, max: 1, noNaN: true }), (e, s, frac) => {
  let L = E[e][2], r = life(e, s, Math.floor(frac * L * 4) / 4), end = 120 + .85 * (L - 120), prev = -2;
  for (let x of r.q) { if (x.age >= end) break; if (x.fertilized) { assert(x.q >= prev, `quality went from ${prev} to ${x.q} at age ${x.age}`) } prev = x.q }
  assert.equal(r.died, L);
}), 40);

// (c) Spread at birth: Exceptional starts within one tick of exStart / speed.
run('Exceptional starts on time', fc.property(env, pct, (e, s) => {
  let L = E[e][2], want = (120 + .65 * (L - 120)) / (1 + s / 100), r = life(e, s, 0);
  let first = r.q.find(x => x.q === 3).age;
  assert(first >= want - 1e-9 && first < want + .25 + 1e-9, `first Exceptional at ${first}, expected ${want}`);
}), 28);

// (d) With no fertilizer, quality matches the old rule at every tick.
run('no fertilizer, no change', fc.property(env, e => {
  let r = life(e, 25, null);
  for (let x of r.q) assert.equal(x.q, oldQuality(r.f, x.age), `age ${x.age}`);
}), 8);
// (e) Time left: the mushroom dies when timeLeft says, within one tick, with or without a watering pair.
run('time left predicts the death time', fc.property(env, fc.boolean(), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), fc.integer({ min: 0, max: 19 }), (e, pair, ageF, waterF, start) => {
  let g = new Engine(), p = g.p, f = g.f; f.env = e; p.spores = 1e6; g.s.time = 5000 + start / 4;
  let [H, L] = [E[e][1], E[e][2]];
  g.perform(p, f, 0, 'plant', 'r'); let c = f.cells[0];
  c.born = g.s.time - Math.floor(ageF * L * 4) / 4; c.water = g.s.time - Math.floor(waterF * H * 4) / 4;
  if (pair) { g.perform(p, f, 1, 'plant', 'w'); g.perform(p, f, 2, 'plant', 'w') }
  let want = g.s.time + g.timeLeft(f, 0);
  while (!c.dead) g.tick();
  assert(Math.abs(g.s.time - want) < 1e-9, `died at ${g.s.time}, expected ${want}`);
}), 300);
console.log('All property tests passed');
