const assert=require('node:assert/strict'),{MU:{Engine,migrate,LAYOUT}}=require('./engine');let e=new Engine(),p=e.p,f=e.f;p.spores=50000;assert(e.perform(p,f,0,'plant','w'));assert.equal(e.price(f),8);assert(e.buyFarm());assert.equal(e.price(),5);assert.equal(e.price(f),8);assert(e.perform(p,e.f,0,'plant','w'));assert.equal(e.price(),8);assert(e.upgrade());assert.equal(e.f.env,1);assert(e.buyBot());let b=p.bots[0];b.xp.water=100;p.dead=1000;assert(e.create('Second'));assert(e.buyShip('worker'));assert(e.transfer(1,2,0,[b.id]));assert.equal(p.bots.length,0);for(let i=0;i<360;i++)e.tick();assert.equal(e.byId(2).bots[0].xp.water,100);assert(e.buyShip('cargo'));assert(e.dispatch({ship:2,source:1,dest:2,resource:0,qty:100,reserve:0,mode:'once'}));for(let i=0;i<240;i++)e.tick();assert.equal(e.byId(2).spores,110);assert.equal(migrate(JSON.parse(JSON.stringify(e.s))).version,10);let x=new Engine();x.perform(x.p,x.f,0,'plant','r');let c=x.f.cells[0];x.s.time=450;assert.equal(x.interval(x.f,c),6);x.s.time=550;assert.equal(x.interval(x.f,c),12);console.log('All engine assertions passed');

// --- Next farm price ---
{
  let g = new Engine();
  assert.equal(g.farmPrice(), 500);
  g.p.spores = 600; assert(g.buyFarm());
  assert.equal(g.farmPrice(), 2000);
  g.p.farms.push({}, {}, {}); // five farms: no more to buy
  assert.equal(g.farmPrice(), null);
}

// --- Specific failure reasons ---
{
  let g = new Engine(), p = g.p;
  p.spores = 100;
  assert.equal(g.buyFarm(), false);
  assert.equal(g.reason, 'A new farm costs 500 spores. You have 100, so you need 400 more.');
  assert.equal(g.buyBot(), false);
  assert.equal(g.reason, 'A worker costs 1000 spores. You have 100, so you need 900 more.');
  assert.equal(g.create('X'), false);
  assert.equal(g.reason, 'A new planet needs 1000 dead mushrooms (you have 0) and 10000 spores (you have 100).');
  assert.equal(g.sell(p, 0, 1), false);
  assert.equal(g.reason, 'You have no Common mushrooms to sell.');
  p.quality[0] = 2;
  assert.equal(g.sell(p, 0, 5), false);
  assert.equal(g.reason, 'You have only 2 Common mushrooms.');
  g.perform(p, g.f, 0, 'plant', 'r');
  assert.equal(g.perform(p, g.f, 0, 'harvest'), false);
  assert.equal(g.reason, 'A1 is a baby mushroom. You can harvest it in 120 seconds.');
  assert.equal(g.perform(p, g.f, 0, 'plant', 'r'), false);
  assert.equal(g.reason, 'A1 already has a mushroom.');
  assert.equal(g.perform(p, g.f, 5, 'harvest'), false);
  assert.equal(g.reason, 'F1 is empty.');
  g.s.paused = true;
  assert.equal(g.act(1), false);
  assert.equal(g.reason, 'The game is paused. Resume it first.');
  g.s.paused = false;
  g.f.env = 3;
  assert.equal(g.upgrade(), false);
  assert.equal(g.reason, 'This farm already has the best upgrade.');
  g.p.farms.push({}, {}, {}, {});
  assert.equal(g.buyFarm(), false);
  assert.equal(g.reason, 'You already own the maximum of 5 farms on this planet.');
}

// --- Planting workers fill the farm with a layout that keeps every plot watered ---
{
  // Helper: a farm with one worker that only plants, with food so it never runs out of fuel.
  let planter = (spores, xp = 25245, policy = 'fill') => {
    let g = new Engine(), p = g.p;
    p.spores = 1000; g.buyBot(); p.spores = spores;
    p.quality[1] = 1000;
    let b = p.bots[0];
    b.policy = policy;
    b.maxWaterCost = 1e9; // no cost limit in these layout tests
    b.enabled = { water: false, clear: false, harvest: false, plant: true };
    b.xp.plant = xp;
    return g;
  };
  let watered = (g, i) => g.neighbors(i).some(n => g.f.cells[n] && !g.f.cells[n].dead && g.f.cells[n].kind === 'w');

  // The layout: every plot, watering plots too, touches a watering plot.
  assert.equal(LAYOUT.length, 100);
  for (let i = 0; i < 100; i++) assert(new Engine().neighbors(i).some(n => LAYOUT[n] === 'w'), 'plot ' + i + ' has no watering neighbor');

  // New workers use the fill policy.
  { let g = new Engine(); g.p.spores = 1000; g.buyBot(); assert.equal(g.p.bots[0].policy, 'fill'); }

  // With enough spores, the worker plants the full layout.
  let g = planter(20000);
  for (let i = 0; i < 4 * 300; i++) g.tick();
  assert.equal(g.f.cells.map(c => c ? c.kind : '.').join(''), LAYOUT);

  // Many spore amounts and skill levels: no mushroom ever dies, and every living mushroom is watered.
  for (let spores of [0, 3, 12, 13, 20, 60, 200, 1000, 5000])
    for (let xp of [0, 270, 6370, 25245]) {
      let g = planter(spores, xp);
      for (let t = 0; t < 4 * 300; t++) {
        g.tick();
        assert(!g.f.cells.some(c => c && c.dead), `dead mushroom: spores ${spores}, xp ${xp}, time ${g.s.time}`);
      }
      // Let a half-planted pair finish, then stop planting and wait 20 seconds.
      for (let t = 0; t < 4 * 60 && g.f.cells.some((c, i) => g.lonely(g.f, i)); t++) g.tick();
      g.p.bots[0].enabled.plant = false;
      for (let t = 0; t < 4 * 20; t++) g.tick();
      assert(!g.f.cells.some(c => c && c.dead), `dead after stop: spores ${spores}, xp ${xp}`);
      g.f.cells.forEach((c, i) => { if (c) assert(watered(g, i), `unwatered ${g.coord(i)}: spores ${spores}, xp ${xp}`) });
    }

  // Not enough spores for a watering pair (5 + 8 = 13): plant nothing, even with free plantings.
  g = planter(12);
  for (let i = 0; i < 4 * 60; i++) g.tick();
  assert.equal(g.f.cells.filter(c => c).length, 0);

  // Blueprint-only workers plant only blueprint plots, and only where water reaches.
  g = planter(5000, 25245, 'blueprint');
  g.f.blueprint[7] = 'r'; g.f.blueprint[8] = 'w'; g.f.blueprint[9] = 'w'; // regular, then a watering pair
  g.f.blueprint[40] = 'r'; // no watering neighbor: never planted
  for (let i = 0; i < 4 * 60; i++) g.tick();
  assert.deepEqual(g.f.cells.map((c, i) => c ? i : -1).filter(i => i >= 0), [7, 8, 9]);

  // A blueprint watering plot keeps its watering type under fill.
  g = planter(20000);
  g.f.blueprint[50] = 'w'; g.f.blueprint[0] = 'w';
  for (let i = 0; i < 4 * 300; i++) g.tick();
  assert.equal(g.f.cells[50].kind, 'w');
  assert.equal(g.f.cells[0].kind, 'w');
}

// --- Worker harvest and eating rates ---
{
  let g = new Engine(), p = g.p;
  p.spores = 5000; g.buyBot(); g.buyBot();
  assert.equal(g.eatRate(p), 2);
  p.bots[1].enabled = { water: false, clear: false, harvest: false, plant: false };
  assert.equal(g.eatRate(p), 1);
  let b = p.bots[0];
  b.enabled = { water: false, clear: false, harvest: true, plant: false };
  b.threshold = 0;
  b.xp.harvest = 25245;
  for (let i of [0, 1, 2]) g.perform(p, g.f, i, 'plant', 'r');
  p.quality[1] = 10; // food for the workers
  for (let i = 0; i < 4 * 125; i++) { g.f.cells.forEach(c => { if (c) c.water = g.s.time }); g.tick(); }
  assert.equal(g.harvestRate(b), 3);
  assert.equal(g.harvestRate(p), 3);
  for (let i = 0; i < 4 * 61; i++) g.tick();
  assert.equal(g.harvestRate(b), 0);
}

// --- Save migration from version 7 switches blueprint workers to fill ---
{
  let g = new Engine();
  g.p.spores = 5000; g.buyBot(); g.buyBot();
  g.p.bots[0].policy = 'blueprint';
  g.p.bots[1].policy = 'none';
  let s = JSON.parse(JSON.stringify(g.s));
  s.version = 7;
  let m = migrate(s);
  assert.equal(m.version, 10);
  assert.equal(m.planets[0].bots[0].policy, 'fill');
  assert.equal(m.planets[0].bots[1].policy, 'blueprint');
  assert.equal(m.planets[0].bots[1].enabled.plant, false);
}
console.log('All new assertions passed');

// --- Clear all dead mushrooms on a farm ---
{
  let g = new Engine(), p = g.p;
  assert.equal(g.clearDead(), false);
  assert.equal(g.reason, 'This farm has no dead mushrooms.');
  p.spores = 100;
  for (let i of [0, 1, 2]) g.perform(p, g.f, i, 'plant', 'r');
  g.kill(g.f, 0); g.kill(g.f, 2);
  assert.equal(g.clearDead(), 2);
  assert.equal(p.dead, 2);
  assert.equal(g.f.cells[0], null);
  assert(g.f.cells[1] && !g.f.cells[1].dead);
  g.kill(g.f, 1); g.s.paused = true;
  assert.equal(g.clearDead(), false);
  assert.equal(g.reason, 'The game is paused. Resume it first.');
}
console.log('Clear dead assertions passed');

// --- Harvest every mushroom of one quality on a farm ---
{
  const { E } = require('./engine').MU;
  let g = new Engine(), p = g.p, f = g.f; p.spores = 1000;
  const L = E[f.env][2], at = x => g.s.time - (120 + x * (L - 120)); // born time for a point in the quality life
  for (let i of [0, 1, 2, 3, 4, 5]) g.perform(p, f, i, 'plant', i === 5 ? 'w' : 'r');
  f.cells[0].born = at(0.7); f.cells[1].born = at(0.8); f.cells[5].born = at(0.75); // Exceptional, including a watering mushroom
  f.cells[2].born = at(0.5);  // Superior
  f.cells[3].born = at(0.2);  // Fine
  g.kill(f, 4);               // dead, never harvested
  assert.equal(g.harvestQuality(3), 3, 'all three Exceptional mushrooms');
  assert.deepEqual(p.quality, [0, 0, 0, 3]);
  assert.equal(f.cells[0], null); assert.equal(f.cells[5], null);
  assert(f.cells[2] && f.cells[3] && f.cells[4].dead, 'other qualities and the dead one stay');
  assert.equal(g.harvestQuality(3), false);
  assert.equal(g.reason, 'This farm has no exceptional mushrooms.');
  assert.equal(g.harvestQuality(1), 1);
  g.s.paused = true;
  assert.equal(g.harvestQuality(2), false);
  assert.equal(g.reason, 'The game is paused. Resume it first.');
  assert(f.cells[2], 'nothing is harvested while paused');
  g.s.paused = false;
  g.perform(p, f, 6, 'plant', 'r');
  assert.equal(g.harvestQuality(0), false, 'a baby mushroom is not Common');
}
console.log('Harvest by quality assertions passed');

// --- A worker still waters a plot whose watering neighbor will not water it in time ---
{
  let g = new Engine(), p = g.p;
  p.spores = 1000; g.buyBot(); p.spores = 100;
  let b = p.bots[0];
  b.enabled = { water: true, clear: false, harvest: false, plant: false };
  b.xp.water = 6370; // 1 second per watering
  g.perform(p, g.f, 0, 'plant', 'r');
  g.s.time = 1; // A1 was watered at time 0 and dies at time 20
  g.perform(p, g.f, 1, 'plant', 'w'); g.perform(p, g.f, 2, 'plant', 'w');
  g.s.time = 17.25; // next watering pulse is at 20, too late for A1
  g.f.cells[1].water = g.f.cells[2].water = 17.25;
  g.tick();
  assert(b.job && b.job.task === 'water' && b.job.cell === 0, 'worker should water A1');
}
console.log('Pulse timing assertions passed');

// --- After harvesting a watering mushroom, the worker replants it next ---
{
  let g = new Engine(), p = g.p;
  p.spores = 1000; g.buyBot(); p.spores = 1000; p.quality[0] = 100;
  let b = p.bots[0];
  b.enabled = { water: true, clear: true, harvest: true, plant: true };
  b.threshold = 0; b.xp.harvest = b.xp.plant = b.xp.water = 6370;
  for (let i of [1, 2]) g.perform(p, g.f, i, 'plant', 'w');
  g.perform(p, g.f, 0, 'plant', 'r');
  g.f.cells[1].born = g.s.time - 200; // B1 is old enough to harvest
  // Competing work: two old regulars far away, kept watered, that the worker could harvest instead.
  for (let i of [55, 77]) { g.perform(p, g.f, i, 'plant', 'r'); g.f.cells[i].born = g.s.time - 200; }
  g.s.paused = false;
  let saw = false;
  for (let t = 0; t < 40 && !saw; t++) { for (let i of [55, 77]) if (g.f.cells[i]) g.f.cells[i].water = g.s.time; g.tick(); if (!g.f.cells[1]) { saw = !!b.job && b.job.task === 'plant' && b.job.cell === 1; break } }
  assert(saw, 'worker should replant B1 right after harvesting it');
}
console.log('Replant assertions passed');

// --- Cost limit for watering mushrooms ---
{
  let g = new Engine(), p = g.p;
  p.spores = 1000; g.buyBot();
  let b = p.bots[0];
  assert.equal(b.maxWaterCost, 250);
  delete b.maxWaterCost; // a worker from an older save
  assert.equal(g.waterLimit(b), 250);
  // Prices go 5, 8, 13, 20, 29, ... With a limit of 20, only four watering mushrooms.
  b.maxWaterCost = 20;
  b.enabled = { water: false, clear: false, harvest: false, plant: true };
  b.xp.plant = 25245; p.spores = 20000; p.quality[1] = 1000;
  for (let t = 0; t < 4 * 300; t++) g.tick();
  assert.equal(g.f.cells.filter(c => c && c.kind === 'w').length, 4);
  assert(!g.f.cells.some(c => c && c.dead));
}

// --- Emergency watering: a worker drops other jobs to water a wilted mushroom ---
{
  let g = new Engine(), p = g.p;
  p.spores = 1000; g.buyBot(); p.spores = 100; p.quality[0] = 100;
  let b = p.bots[0];
  b.enabled = { water: true, clear: false, harvest: false, plant: true };
  b.priority = 'plant,water,clear,harvest';
  b.xp.water = 6370; // so one hand-watered mushroom stays within what this worker can handle
  g.perform(p, g.f, 99, 'plant', 'r'); // J10, will wilt
  g.f.blueprint[0] = 'r'; g.f.blueprint[1] = 'w'; g.f.blueprint[2] = 'w'; // planting work
  b.policy = 'blueprint';
  g.tick();
  assert.equal(b.job.task, 'plant');
  g.f.cells[99].water = g.s.time - 17.5; // J10 is wilted and dies in 2.5 seconds
  g.tick();
  assert(b.job && b.job.task === 'water' && b.job.cell === 99, 'worker should water J10 first');
}

// --- Workers plant only what the team can handle ---
{
  // A farm with some workers. All tasks on unless `tasks` says otherwise.
  let farmWith = (bots, { xp = 0, env = 0, tasks = ['water', 'clear', 'harvest', 'plant'], limit = 250, spores = 20000 } = {}) => {
    let g = new Engine(), p = g.p;
    p.spores = 1e7; for (let k = 0; k < bots; k++) g.buyBot();
    p.spores = spores; p.quality[0] = 100; g.f.env = env;
    for (let b of p.bots) {
      b.enabled = { water: false, clear: false, harvest: false, plant: false };
      for (let t of tasks) b.enabled[t] = true;
      for (let t in b.xp) b.xp[t] = xp;
      b.maxWaterCost = limit;
    }
    return g;
  };
  // Run a farm; every time a worker plants, the load after planting must fit (load <= 1).
  let grow = (g, seconds = 120) => {
    let p = g.p, pf = g.perform.bind(g);
    g.perform = (...a) => { let ok = pf(...a); if (ok && a[3] === 'plant') assert(g.load(p, g.f) <= 1 + 1e-9, `load ${g.load(p, g.f)} after planting ${g.coord(a[2])}`); return ok };
    for (let t = 0; t < 4 * seconds; t++) g.tick();
    g.perform = pf;
    return g.f.cells.filter(c => c && !c.dead).length;
  };

  // An empty farm has no load. A farm with mushrooms and no team cannot be handled.
  { let g = farmWith(1); assert.equal(g.load(g.p, g.f), 0);
    g.perform(g.p, g.f, 0, 'plant', 'r'); g.p.bots[0].enabled = { water: false, clear: false, harvest: false, plant: false };
    assert.equal(g.load(g.p, g.f), Infinity); }

  // A regular with no watering neighbor is more work than a watered one. load(p, f, mushrooms, dry regulars)
  { let g = farmWith(1); assert(g.load(g.p, g.f, 1, 1) > g.load(g.p, g.f, 1, 0)); assert(g.load(g.p, g.f, 1, 0) > 0); }

  // No watering workers: no unwatered regulars get planted at all.
  { let g = farmWith(2, { tasks: ['plant', 'harvest', 'clear'], limit: 0 }); assert.equal(grow(g), 0); }

  // Who counts: workers on other farms, workers with all tasks off, and starving workers do not.
  { let g = farmWith(2); g.perform(g.p, g.f, 0, 'plant', 'r');
    let both = g.load(g.p, g.f);
    g.p.bots[1].enabled = { water: false, clear: false, harvest: false, plant: false };
    let one = g.load(g.p, g.f); assert(one > both, 'disabled worker should not count');
    g.p.bots[1].enabled = { water: true, clear: true, harvest: true, plant: true };
    g.p.farms.push({ cells: Array(100).fill(null), blueprint: Array(100).fill(null), env: 0, selected: 0 }); g.p.bots[1].farm = 1;
    assert.equal(g.load(g.p, g.f), one, 'worker on another farm should not count');
    g.p.bots[1].farm = 0; g.p.bots[1].fuel = 0; g.p.quality = [0, 0, 0, 0];
    assert.equal(g.load(g.p, g.f), one, 'worker with no fuel and no food should not count'); }

  // More skill, more workers, and better upgrades let the team handle more (hand watering only).
  let only = (bots, opts) => grow(farmWith(bots, { limit: 0, ...opts }));
  let novice = only(1), skilled = only(1, { xp: 6370 }), team = only(3), climate = only(1, { env: 3 });
  assert(skilled > novice, `skilled ${skilled} vs novice ${novice}`);
  assert(team > novice, `team ${team} vs novice ${novice}`);
  assert(climate > novice, `climate control ${climate} vs standard ${novice}`);

  // With watering mushrooms allowed, the load rule still holds, and nothing dies in two minutes.
  for (let [bots, xp] of [[1, 0], [2, 270], [1, 6370]]) {
    let g = farmWith(bots, { xp }); grow(g);
    assert(!g.f.cells.some(c => c && c.dead), `dead: bots ${bots}, xp ${xp}`);
  }
}
console.log('Cost limit, emergency, and capacity assertions passed');

// --- A planting that lowers the load is allowed even when the farm is over the limit ---
{
  let g = new Engine(), p = g.p;
  p.spores = 1000; g.buyBot(); p.spores = 20000; p.quality[0] = 100;
  let b = p.bots[0];
  b.enabled = { water: true, clear: true, harvest: true, plant: true };
  // Hand-watered regulars all around B2 and C2, far more than one novice can water.
  for (let i of [0, 1, 2, 3, 10, 13, 20, 21, 22, 23, 50, 52, 54, 56, 58]) g.perform(p, g.f, i, 'plant', 'r');
  assert(g.load(p, g.f) > 1);
  // Planting a watering mushroom at B2 (next to C2) waters four of them: load goes down, so it fits.
  assert(g.fits(p, g.f, 11, 'w'), 'watering mushroom that lowers the load should fit');
  assert(!g.fits(p, g.f, 99, 'r'), 'regular that raises the load should not fit');
}
console.log('Load-lowering assertions passed');

// --- A worker times a watering mushroom's harvest so its neighbors never dry out ---
{
  for (let start = 0; start < 5; start += 0.25) { // every start time within one 5-second watering cycle
    let g = new Engine(), p = g.p;
    p.spores = 1000; g.buyBot(); p.spores = 1000; p.quality[0] = 100;
    let b = p.bots[0]; // novice: 4 s to harvest, 7 s to plant
    b.enabled = { water: false, clear: false, harvest: true, plant: true };
    b.threshold = 0; b.policy = 'blueprint';
    for (let i of [0, 1, 2, 3]) g.perform(p, g.f, i, 'plant', i === 1 || i === 2 ? 'w' : 'r'); // A1 r, B1 w, C1 w, D1 r
    g.f.cells[0].born = g.f.cells[3].born = 1e9; // keep the regulars babies: not harvestable
    g.f.cells[1].born = -200 + start; // B1 can be harvested
    g.s.time = start;
    let replanted = false;
    for (let t = 0; t < 4 * 40; t++) {
      g.tick();
      if (g.f.cells[1] && g.age(g.f.cells[1]) < 30) replanted = true;
      assert(!g.f.cells.some(c => c && c.dead), `dead mushroom, harvest offered at ${start} s, time ${g.s.time}`);
    }
    assert(replanted, `B1 not replanted, start ${start}`);
  }
}
console.log('Harvest timing assertions passed');

// --- Fertilizer, task 1: save version 9 ---
{
  assert.equal(new Engine().s.version, 10);
  let g = new Engine(); g.p.spores = 5000; g.buyFarm();
  let s = JSON.parse(JSON.stringify(g.s));
  s.version = 8;
  for (let p of s.planets) { delete p.fertilizer; delete p.fertLevel; for (let f of p.farms) { delete f.producers; delete f.fert } }
  let m = migrate(s);
  assert.equal(m.version, 10);
  for (let p of m.planets) {
    assert.equal(p.fertilizer, 0);
    assert.deepEqual(p.fertLevel, { strength: 0, uses: 0 });
    for (let f of p.farms) { assert.deepEqual(f.producers, []); assert.deepEqual(f.fert, Array(100).fill(null)) }
  }
  assert.throws(() => migrate({ version: 11 }), /Unsupported save/);
}
console.log('Fertilizer save assertions passed');

// --- Fertilizer, task 2: producers ---
{
  let two = () => { let g = new Engine(); g.p.spores = 500; g.buyFarm(); g.p.spores = 1000; return g };
  let D4 = 33, E5 = 44;
  { let g = new Engine(); g.p.spores = 1000;
    assert(!g.buildProducer(g.p, g.f, D4));
    assert.equal(g.reason, 'Fertilizer producers unlock when this planet has 2 farms. It has 1.'); }
  { let g = two(), p = g.p;
    assert.equal(g.producerPrice(p), 100);
    assert(g.buildProducer(p, g.f, D4)); assert.equal(p.spores, 900);
    assert.equal(g.producerPrice(p), 120);
    assert(g.buildProducer(p, p.farms[0], D4), 'other farm'); assert.equal(g.producerPrice(p), 140);
    assert.equal(g.producerCount(p), 2);
    for (let i of [33, 34, 43, 44]) assert.equal(g.producerAt(g.f, i), g.f.producers[0]);
    assert.equal(g.producerAt(g.f, 35), undefined);
    let before = p.spores;
    assert(g.removeProducer(p, g.f, E5)); assert.equal(p.spores, before, 'no refund');
    assert.equal(g.producerPrice(p), 120); assert.equal(g.producerAt(g.f, D4), undefined);
    assert(!g.removeProducer(p, g.f, E5)); assert.equal(g.reason, 'E5 has no fertilizer producer.'); }
  { let g = two(), p = g.p, f = g.f, why = i => (g.buildProducer(p, f, i), g.reason);
    assert.equal(why(39), 'J4 is on the right edge. A producer needs 2 columns.');
    assert.equal(why(93), 'D10 is on the bottom edge. A producer needs 2 rows.');
    g.perform(p, f, E5, 'plant', 'r'); assert.equal(why(D4), 'E5 has a mushroom.');
    g.kill(f, E5); assert.equal(why(D4), 'E5 has a dead mushroom.');
    f.cells[E5] = null; assert(g.buildProducer(p, f, 44 - 11));
    assert.equal(why(E5), 'E5 has a fertilizer producer.');
    p.fertilizer = 1; g.fertilize(p, f, 88); assert.equal(why(87), 'I9 is fertilized. Build the producer on plots with no fertilizer.');
    assert(!g.perform(p, f, 34, 'plant', 'r')); assert.equal(g.reason, 'E4 has a fertilizer producer.');
    p.spores = 10; assert.equal(why(66), 'A fertilizer producer costs 120 spores. You have 10, so you need 110 more.');
    g.s.paused = true; p.spores = 1000; assert.equal(why(66), 'The game is paused. Resume it first.'); }
  // Production: 1 dead mushroom in, 1 fertilizer out, each 60 seconds.
  { let g = two(), p = g.p, f = g.f; p.dead = 2;
    g.buildProducer(p, f, D4); let r = f.producers[0];
    assert.equal(p.dead, 1, 'takes a dead mushroom at once');
    assert.equal(g.producerStatus(r), 'next fertilizer in 60 seconds');
    for (let t = 0; t < 4 * 59; t++) g.tick();
    assert.equal(p.fertilizer, 0); assert.equal(g.producerStatus(r), 'next fertilizer in 1 second');
    for (let t = 0; t < 4; t++) g.tick();
    assert.equal(p.fertilizer, 1); assert.equal(p.dead, 0, 'took the next one');
    for (let t = 0; t < 4 * 60; t++) g.tick();
    assert.equal(p.fertilizer, 2); assert.equal(g.producerStatus(r), 'waiting for dead mushrooms');
    for (let t = 0; t < 4 * 60; t++) g.tick();
    assert.equal(p.fertilizer, 2, 'no dead, no fertilizer');
    p.dead = 1; g.tick(); assert.equal(p.dead, 0); assert(r.busy); }
  // Removing a busy producer gives back its dead mushroom.
  { let g = two(), p = g.p; p.dead = 1; g.buildProducer(p, g.f, D4); assert.equal(p.dead, 0);
    g.removeProducer(p, g.f, D4); assert.equal(p.dead, 1); }
  // Workers in fill mode skip producer plots.
  { let g = two(), p = g.p; g.buildProducer(p, g.f, D4); p.spores = 0;
    p.bots.push({ id: 1, farm: p.current, enabled: { water: false, clear: false, harvest: false, plant: true }, policy: 'fill', xp: { water: 0, clear: 0, harvest: 0, plant: 0 } });
    for (let i of [33, 34, 43, 44]) assert.equal(g.plantKind(g.f, p.bots[0], i), null); }
}
console.log('Fertilizer producer assertions passed');

// --- Fertilizer, task 3: spreading, counting, upgrades ---
{
  const { FSTR, FUSE } = require('./engine').MU;
  assert.deepEqual(FSTR, [25, 35, 50, 65, 75, 100, 150]); assert.deepEqual(FUSE, [3, 4, 5, 6, 8, 10]);
  let two = () => { let g = new Engine(); g.p.spores = 500; g.buyFarm(); g.p.spores = 100000; return g };
  let C3 = 22, D3 = 23;
  { let g = two(), p = g.p, f = g.f;
    assert(!g.fertilize(p, f, C3)); assert.equal(g.reason, 'You have no fertilizer. Each producer makes 1 each minute from a dead mushroom.');
    p.fertilizer = 2; assert(g.fertilize(p, f, C3));
    assert.deepEqual(f.fert[C3], { speed: 1.25, left: 3 }); assert.equal(p.fertilizer, 1);
    assert(!g.fertilize(p, f, C3)); assert.equal(g.reason, 'C3 is already fertilized, 3 mushrooms left.');
    f.fert[C3].left = 1; g.fertilize(p, f, C3); assert.equal(g.reason, 'C3 is already fertilized, 1 mushroom left.');
    g.perform(p, f, D3, 'plant', 'r'); g.kill(f, D3);
    assert(!g.fertilize(p, f, D3)); assert.equal(g.reason, 'D3 has a dead mushroom. Clear it first.');
    g.buildProducer(p, f, 55); assert(!g.fertilize(p, f, 66)); assert.equal(g.reason, 'G7 has a fertilizer producer.');
    g.s.paused = true; assert(!g.fertilize(p, f, 0)); assert.equal(g.reason, 'The game is paused. Resume it first.');
    assert.equal(p.fertilizer, 1, 'failed spreads use nothing'); }
  // Three harvests use up the default fertilizer.
  { let g = two(), p = g.p, f = g.f; p.fertilizer = 1; g.fertilize(p, f, C3);
    for (let k = 0; k < 3; k++) {
      assert(f.fert[C3], `still fertilized before harvest ${k + 1}`);
      g.perform(p, f, C3, 'plant', 'r'); f.cells[C3].born = g.s.time - 200;
      assert(g.perform(p, f, C3, 'harvest'));
    }
    assert.equal(f.fert[C3], null); }
  // A death counts once. Clearing the corpse does not count again.
  { let g = two(), p = g.p, f = g.f; p.fertilizer = 1; g.fertilize(p, f, C3);
    g.perform(p, f, C3, 'plant', 'r');
    for (let t = 0; t < 4 * 21; t++) g.tick();
    assert(f.cells[C3].dead); assert.equal(f.fert[C3].left, 2);
    assert(g.perform(p, f, C3, 'clear')); assert.equal(f.fert[C3].left, 2); }
  // A rot kill of a fertilized neighbor also counts once.
  { let g = two(), p = g.p, f = g.f, rnd = Math.random; p.fertilizer = 1; g.fertilize(p, f, C3);
    g.perform(p, f, C3, 'plant', 'r'); g.perform(p, f, D3, 'plant', 'r'); f.cells[D3].dead = true; f.cells[D3].rot = g.s.time;
    Math.random = () => 0; try { g.tick() } finally { Math.random = rnd }
    assert(f.cells[C3].dead, 'rot reached C3'); assert.equal(f.fert[C3].left, 2); }
  // Upgrades apply to the whole planet, to fertilizer spread after the upgrade.
  { let g = two(), p = g.p, f = g.f; p.fertilizer = 3;
    assert.deepEqual(g.fertNext(p, 'strength'), { level: 1, value: 35, price: 250 });
    assert.deepEqual(g.fertNext(p, 'uses'), { level: 1, value: 4, price: 200 });
    g.fertilize(p, f, 0);
    let s0 = p.spores; assert(g.fertUpgrade(p, 'strength')); assert.equal(p.spores, s0 - 250);
    assert(g.fertUpgrade(p, 'uses'));
    g.fertilize(p, f, 1);
    assert.deepEqual(f.fert[0], { speed: 1.25, left: 3 }); assert.deepEqual(f.fert[1], { speed: 1.35, left: 4 });
    assert(g.fertilize(p, p.farms[0], 1), 'other farm, same planet'); assert.deepEqual(p.farms[0].fert[1], { speed: 1.35, left: 4 });
    while (g.fertNext(p, 'strength')) g.fertUpgrade(p, 'strength');
    while (g.fertNext(p, 'uses')) g.fertUpgrade(p, 'uses');
    assert.equal(p.fertLevel.strength, 6); assert.equal(p.fertLevel.uses, 5);
    assert(!g.fertUpgrade(p, 'strength')); assert.equal(g.reason, 'Fertilizer strength is already at the maximum, 150%.');
    assert(!g.fertUpgrade(p, 'uses')); assert.equal(g.reason, 'Fertilizer already lasts the maximum, 10 mushrooms.');
    p.spores = 0; let h = two(); h.p.spores = 10; assert(!h.fertUpgrade(h.p, 'strength'));
    assert.equal(h.reason, 'Fertilizer strength costs 250 spores. You have 10, so you need 240 more.');
    let one = new Engine(); one.p.spores = 1000; assert(!one.fertUpgrade(one.p, 'uses'));
    assert.equal(one.reason, 'Fertilizer producers unlock when this planet has 2 farms. It has 1.'); }
}
console.log('Fertilizer spreading assertions passed');

// --- Fertilizer, task 4: the faster quality clock ---
{
  let g = new Engine(), p = g.p, f = g.f, C3 = 22; p.spores = 100; p.fertilizer = 1;
  g.fertilize(p, f, C3); g.perform(p, f, C3, 'plant', 'r');
  let c = f.cells[C3], at = {};
  while (g.s.time < 600.5) { c.water = g.s.time; at[g.s.time] = c.dead ? 'dead' : g.quality(f, c); if (g.s.time === 50) { assert(!g.perform(p, f, C3, 'harvest')); at.msg = g.reason } g.tick() }
  assert.equal(at[95.75], -1); assert.equal(at[96], 0, 'harvestable at 96 s');
  assert.equal(at[345.25], 2); assert.equal(at[345.75], 3, 'Exceptional at 345.75 s');
  assert.equal(at[527.75], 3); assert.equal(at[528.25], 2, 'Exceptional ends at the normal time');
  assert.equal(at[599.75], 0); assert.equal(at[600], 'dead', 'dies at the normal age');
  assert.equal(at.msg, 'C3 is a baby mushroom. You can harvest it in 46 seconds.');
}
console.log('Fertilizer clock assertions passed');

// --- Fertilizer, task 5: workers plan for faster harvests ---
{
  let farm10 = fert => {
    let g = new Engine(), p = g.p; p.spores = 100000; g.buyBot();
    let b = p.bots[0]; b.enabled = { water: true, clear: true, harvest: true, plant: true };
    p.fertLevel.strength = 6; p.fertilizer = 10;
    for (let k = 0; k < 10; k++) { let i = 20 + k; g.perform(p, g.f, i - 10, 'plant', 'w'); if (fert) g.fertilize(p, g.f, i); g.perform(p, g.f, i, 'plant', 'r') }
    return g;
  };
  let plain = farm10(false), fast = farm10(true);
  assert.equal(fast.loadBase(fast.f).speeds.filter(s => s === 2.5).length, 10);
  assert.deepEqual(plain.loadBase(plain.f).speeds, []);
  assert(fast.load(fast.p, fast.f) > plain.load(plain.p, plain.f), `fertilized ${fast.load(fast.p, fast.f)} vs plain ${plain.load(plain.p, plain.f)}`);
  assert.equal(plain.load(plain.p, plain.f, 10, 0), plain.load(plain.p, plain.f, 10, 0, []));
  // fits counts the target plot's speed: as the farm fills, a moment comes when a plain plot fits and a fertilized one does not.
  { let g = new Engine(), p = g.p; p.spores = 100000; g.buyBot(); p.bots[0].enabled = { water: true, clear: true, harvest: true, plant: true };
    p.fertLevel.strength = 6; p.fertilizer = 1; let f = g.f;
    g.perform(p, f, 90, 'plant', 'w'); g.perform(p, f, 91, 'plant', 'w'); g.fertilize(p, f, 80);
    for (let i = 10; i < 20; i++) g.perform(p, f, i, 'plant', 'w'); // a row of watering mushrooms waters rows 1 and 3
    let seen = false, plots = [...Array(10).keys()].flatMap(k => [k, k + 20]);
    for (let i of plots) { if (!g.fits(p, f, 81, 'r')) break; if (!g.fits(p, f, 80, 'r')) seen = true; g.perform(p, f, i, 'plant', 'r') }
    assert(seen, 'a fertilized plot should stop fitting before a plain one'); }
}
console.log('Fertilizer workload assertions passed');

// --- Time left: seconds until the first of old age or thirst ---
{
  let g = new Engine(), p = g.p, f = g.f; p.spores = 1000; g.s.time = 1000;
  assert.equal(g.timeLeft(f, 0), null, 'empty plot');
  g.perform(p, f, 0, 'plant', 'r'); f.cells[0].born = 1000 - 300; f.cells[0].water = 1000 - 6;
  assert.equal(g.timeLeft(f, 0), 14, 'no water nearby: thirst first');
  f.cells[0].born = 1000 - 595; assert.equal(g.timeLeft(f, 0), 5, 'old age first');
  // Watered by a watering mushroom: old age, unless the next pulse comes too late.
  g.perform(p, f, 1, 'plant', 'w'); g.perform(p, f, 2, 'plant', 'w'); f.cells[0].born = 1000 - 476;
  assert.equal(g.timeLeft(f, 0), 124, 'automatically watered: old age');
  g.s.time = 1001; f.cells[0].water = 984; assert.equal(g.timeLeft(f, 0), 3, 'next pulse at 1005 is too late');
  g.kill(f, 0); assert.equal(g.timeLeft(f, 0), null, 'dead');
}
console.log('Time left assertions passed');
