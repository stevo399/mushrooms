# Fertilizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add fertilizer producers, a fertilizer stock, fertilized plots, planet-wide fertilizer upgrades, and a faster quality clock for fertilized mushrooms.

**Architecture:** All rules go in the `Engine` class in `engine.js`, which is one minified line. Add methods in the same style, and keep the existing method names. `ui.js` adds the keys, buttons, and text. Tests go in `test.js` (plain `node:assert`). Property tests go in a new `test-props.js`, which uses fast-check.

**Tech Stack:** Plain JavaScript, Node 22, node:assert, and fast-check 3.22.0 (a new dev dependency). jsdom is in the scratchpad for UI smoke tests.

**Spec:** `docs/specs/2026-11-29-fertilizer-design.md`

## Global Constraints

- There is no git repository. Where a plan would commit, run the full suite: `node test.js && node test-props.js`.
- Never post anything to GitHub.
- Every failed action sets `this.reason` through `this.no(text)` and returns false. The text gives the exact cause and the numbers.
- Producer price: `100 + 20 * (producers on this planet, on all farms)`.
- Unlock: the planet has 2 or more farms. This applies to producers and to fertilizer upgrades. The upgrade gate is my call.
- Strength levels: `FSTR=[25,35,50,65,75,100,150]` percent. Upgrade prices: `[250,500,1000,2000,4000,8000]`.
- Uses levels: `FUSE=[3,4,5,6,8,10]` mushrooms. Upgrade prices: `[200,400,800,1600,3200]`.
- A producer turns 1 dead mushroom into 1 fertilizer each 60 seconds.
- Save version 9. The localStorage key stays `mu7`.
- Messages follow ASD-STE100. Square text: `"E4, fertilizer producer, next fertilizer in 23 seconds"` or `"E4, fertilizer producer, waiting for dead mushrooms"`. A fertilized plot starts with `"fertilized"` after the coordinate and ends with `"N mushrooms left"` (`"1 mushroom left"` for 1).

## Review Focus

1. **Spreading on a producer plot or on a dead mushroom.** Expect a refusal with a reason. Test in Task 3.
2. **A mushroom that dies on a fertilized plot.** Expect the count to go down by 1 at death. Clearing the corpse does not count again. Test in Task 3.
3. **A rot chain kills a fertilized neighbor.** Expect the same single decrement, because rot also calls `kill`. Test in Task 3.
4. **Fertilizer spread on a plot with an old mushroom past Exceptional.** Expect no change in quality and no regress, and no earlier death. This is a fast-check property in Task 4.
5. **Removing a producer while it holds a dead mushroom mid-minute.** Expect the dead mushroom to go back to the stock. Test in Task 2.

---

### Task 1: Save version 9 and new data

**Files:**
- Modify: `engine.js` (the `farm`, `planet`, `Engine` constructor, `migrate`)
- Test: `test.js`

**Interfaces:**
- Produces: `farm()` gets `producers: []` and `fert: Array(100).fill(null)`. `planet()` gets `fertilizer: 0` and `fertLevel: {strength: 0, uses: 0}`. Producer shape: `{at: plotIndex, busy: false, next: 0}`. Fertilized plot shape: `f.fert[i] = {speed: number, left: number}`. Cell field `boost` (seconds, default 0).

- [ ] **Step 1: Write the failing tests.** `new Engine().s.version === 9`. A version 8 save migrates to 9: each farm gets `producers` `[]` and `fert` with 100 nulls, and each planet gets `fertilizer` 0 and `fertLevel` `{strength:0,uses:0}`. `migrate({version:10})` throws `'Unsupported save'`. Change the existing version check from 8 to 9.
- [ ] **Step 2:** Run `node test.js`. Expected: FAIL on the version assertion.
- [ ] **Step 3:** Implement. `migrate` accepts `[3..9]` and adds a final `if(s.version===8)` step.
- [ ] **Step 4:** Run `node test.js`. Expected: PASS.

### Task 2: Producers

**Files:** Modify `engine.js`. Test `test.js`.

**Interfaces:**
- Consumes: Task 1 shapes.
- Produces:
  - `producerCount(p): number`
  - `producerPrice(p): number`
  - `producerAt(f, i): producer|undefined` (any of the 4 plots `at, at+1, at+10, at+11`)
  - `buildProducer(p, f, i): boolean`
  - `removeProducer(p, f, i): boolean`
  - `producerStatus(r): string`, which returns `'next fertilizer in N seconds'` (N is `Math.ceil`) or `'waiting for dead mushrooms'`
  - `produce(p, f)`, called from `tick` once for each farm

- [ ] **Step 1: Write the failing tests.**
  - With 1 farm, `buildProducer` fails with the reason `'Fertilizer producers unlock when this planet has 2 farms. It has 1.'`
  - With 2 farms: the price is 100, then 120 after one build, and the second farm's producers count too. After `removeProducer`, the price is 100 again, with no refund.
  - Edge reasons: plot J4 gives `'J4 is on the right edge. A producer needs 2 columns.'` Plot D10 gives `'D10 is on the bottom edge. A producer needs 2 rows.'`
  - Blocked plots: a mushroom on E5 gives `'E5 has a mushroom.'` A dead one gives `'E5 has a dead mushroom.'` Another producer gives `'E5 has a fertilizer producer.'`
  - A short bank uses the `spend` message: `'A fertilizer producer costs 100 spores. You have 10, so you need 90 more.'`
  - Planting on any of the 4 plots fails with `'E5 has a fertilizer producer.'`
  - Production: with `p.dead=2`, a build at time T takes 1 dead mushroom at once. At T+60 the planet has 1 fertilizer, and the next dead mushroom is taken. With `p.dead=0`, the status is `'waiting for dead mushrooms'`. Clearing a corpse starts a minute on the next tick.
  - Removing a busy producer gives its dead mushroom back (Review Focus 5).
- [ ] **Step 2:** Run `node test.js`. Expected: FAIL, because `buildProducer` is not a function.
- [ ] **Step 3: Implement.**
  - Check order in `buildProducer`: paused, unlock, edges, the 4 plots in reading order, then `spend(p, price, 'A fertilizer producer')`.
  - `perform` plant: check `producerAt` first.
  - `plantKind` returns null on producer plots, so workers and the fill layout skip them.
  - `produce`: if `r.busy` and `time >= r.next`, add 1 to `fertilizer` and set `busy=false`. Then, if `!r.busy` and `p.dead > 0`, take 1 from `p.dead`, set `busy=true`, and set `next = time + 60`.
- [ ] **Step 4:** Run `node test.js`. Expected: PASS.

### Task 3: Spreading, counting, and upgrades

**Files:** Modify `engine.js`. Test `test.js`.

**Interfaces:**
- Consumes: `producerAt`.
- Produces:
  - `fertilize(p, f, i): boolean`
  - `fertUpgrade(p, line: 'strength'|'uses'): boolean`
  - `fertNext(p, line): {level, value, price}|null` (null at the top)
  - `kill(c)` becomes `kill(f, i)`. Update all 3 callers.
  - `used(f, i)`: lowers `left` by 1 and sets `f.fert[i]=null` at 0. It is called from `kill` and from a harvest in `perform`.
  - Export `FSTR` and `FUSE` on `MU`.

- [ ] **Step 1: Write the failing tests.**
  - `fertilize` with 0 stock gives `'You have no fertilizer. Each producer makes 1 each minute from a dead mushroom.'`
  - On an empty plot with 1 stock: `f.fert[i]` deep-equals `{speed:1.25, left:3}`, and the stock is 0.
  - A second spread gives `'C3 is already fertilized, 3 mushrooms left.'`
  - A dead plot gives `'C3 has a dead mushroom. Clear it first.'` A producer plot gives `'C3 has a fertilizer producer.'` (Review Focus 1)
  - Harvests count: harvest 3 mushrooms on the plot, and then `f.fert[i] === null`.
  - Death counts once. A mushroom dies of thirst, so `left` goes from 3 to 2. Clearing it leaves 2 (Review Focus 2).
  - A rot kill of a fertilized neighbor also counts once (Review Focus 3).
  - Upgrades: `fertNext(p,'strength')` is `{level:1, value:35, price:250}`. After the upgrade, the next spread gives `speed` 1.35, and a plot spread earlier keeps 1.25.
  - At the top, `fertUpgrade` gives `'Fertilizer strength is already at the maximum, 150%.'`, or `'Fertilizer already lasts the maximum, 10 mushrooms.'` With 1 farm, it gives the unlock reason from Task 2.
- [ ] **Step 2:** Run `node test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Check order in `fertilize`: paused, producer, dead, already fertilized, stock. The spend names for upgrades are `'Fertilizer strength'` and `'Longer-lasting fertilizer'`.
- [ ] **Step 4:** Run `node test.js`. Expected: PASS.

### Task 4: The faster quality clock

**Files:**
- Modify: `engine.js` (`quality`, `tick`, harvest message, threshold-4 rule)
- Create: `package.json` (with `npm init -y`, then `npm install --save-dev fast-check@3.22.0`) and `test-props.js`
- Test: `test.js` and `test-props.js`

**Interfaces:**
- Produces: `exStart(f) = 120 + .65*(E[f.env][2]-120)` and `qage(f, c): number = Math.max(age, Math.min(age + (c.boost||0), exStart(f)))`. `quality` uses `qage` in place of `age`. Death still uses the real `age`.

- [ ] **Step 1: Write the failing tests.**
  - In `test.js`: on Standard with speed 1.25 spread at birth, the plot is Common (harvestable) at 96 s and baby at 95.75 s. It is Exceptional at 345.75 s and Superior at 345.25 s. It is still Exceptional at 527.75 s and Superior at 528.25 s. It dies at 600 s.
  - The baby harvest message gives `ceil((120 - qage)/speed)` seconds.
  - In `test-props.js`, with fast-check and `numRuns: 200`, for any env 0–3, any speed in `FSTR`, and any spread time from 0 to the lifespan:
    - (a) After the spread, the quality index never goes down while the real age is under the Exceptional end.
    - (b) The death time equals the unfertilized death time.
    - (c) When spread at birth, Exceptional starts within one tick (0.25 s) of `exStart/speed`.
    - (d) An unfertilized mushroom's quality at every tick equals the old formula (Review Focus 4 is (a) with a late spread).
- [ ] **Step 2:** Run `node test.js` and `node test-props.js`. Expected: both FAIL.
- [ ] **Step 3: Implement.** In `tick`, for each living cell where `f.fert[i]` exists and `age + boost < exStart`, add `dt*(speed-1)` to `boost`, clamped so that `age + boost` stays at or under `exStart`.
  - The threshold-4 rule (Superior after Exceptional) keeps the real age.
  - The baby message uses `qage` and the plot's speed.
- [ ] **Step 4:** Run both. Expected: PASS.

### Task 5: Workers plan for faster harvests

**Files:** Modify `engine.js` (`loadBase`, `load`, `fits`). Test `test.js`.

**Interfaces:**
- Produces: `loadBase(f)` returns `{n, dry, speeds}`, where `speeds` lists the plot speed of each living mushroom on a fertilized plot. The new signature is `load(p, f, n, dry, speeds = [])`, and the existing calls stay valid.
  - The harvest and plant need is `(n - speeds.length)/A + Σ 1/cyc(A, s)`.
  - `cyc(A, s) = A <= exStart(f) ? A/s : A`.
  - `fits` adds the target plot's speed when `f.fert[i]` exists.

- [ ] **Step 1: Write the failing test.** A farm with 10 regular mushrooms, all on 150%-fertilized plots, has a higher `load` than the same farm with no fertilizer. Also, `load(p,f,10,0)` equals `load(p,f,10,0,[])`.
- [ ] **Step 2:** Run `node test.js`. Expected: FAIL on the first assertion.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `node test.js`. Expected: PASS. All the existing workload tests also pass.

### Task 6: UI and design doc

**Files:** Modify `ui.js`, `Mushroom-Universe-Game-Design.md`. Smoke test: a scratchpad `smoke5.js` with jsdom.

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Write the failing smoke test.** Load `index.html` in jsdom with a planet that has 2 farms, 500 spores, and 3 dead mushrooms. Then:
  - Press K on D4. The message is `'Done.'`, and E5's label is `'E5, fertilizer producer, next fertilizer in 60 seconds'`.
  - Press Shift+K on E5, and the producer is gone.
  - With 1 fertilizer, press N on C3. The label is `'C3, fertilized, empty, 3 mushrooms left'`.
  - T on a fertilized plot with a mushroom ends with `', 3 mushrooms left'`, after the age and life text.
  - The Upgrades page shows `'Fertilizer strength 35%, 250 spores'` and `'Fertilizer lasts 4 mushrooms, 200 spores'`.
  - The stock line includes `'fertilizer 1'` and `'next producer 100 spores'` once the planet has 2 farms.
- [ ] **Step 2:** Run `node <scratchpad>/smoke5.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Keys K, Shift+K, and N go in the existing `switch`.
  - Add the buttons `'Build fertilizer producer, N spores'` and `'Spread fertilizer'` next to "Clear all dead".
  - `desc(f, i, extra='')` puts `extra` before the `mushrooms left` suffix, and `inspect` passes its age text as `extra`.
  - Add `'K build producer, Shift+K remove producer, N spread fertilizer'` to the help text.
  - The design doc gets a fertilizer bullet in the farming rules and the new keys.
- [ ] **Step 4:** Run the smoke test, `node test.js`, and `node test-props.js`. Expected: all PASS.
