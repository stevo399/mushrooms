# Fertilizer design

Date: November 29, 2026. Status: draft for your approval.

## Why

Dead mushrooms get a use on the farm. Mushrooms on fertilized plots reach Exceptional sooner and stay there longer, so you get more spores and better harvests.

## Approach

There is one sensible way to build this. It uses the existing engine and the existing UI. The engine adds producers, a fertilizer stock, and a fertilized-plot record. The UI adds keys, buttons, and text. The other option was upgrades for each producer, and you chose upgrades for the whole planet.

## What you decided

- You can buy a producer after the planet has 2 or more farms.
- A producer costs 100 spores, plus 20 spores for each producer that the planet already has, on any of its farms. For example, the prices are 100, 120, 140, and so on.
- A producer covers 2x2 plots. You can have as many as fit, on any farms.
- Each minute, each producer turns 1 dead mushroom from the planet stock into 1 fertilizer.
- You put fertilizer on a plot. The next 3 mushrooms on that plot reach Exceptional 25% faster. They do not die sooner.
- The square description starts with "fertilized" and ends with "3 mushrooms left".
- The upgrades apply to the whole planet. One upgrade line makes fertilizer last longer. The other makes it stronger: 35%, 50%, 65%, 75%, 100%, and 150% faster.

## My calls (correct any of them)

### Producers

- **Placement:** Press K to build a producer. The selected plot is its top-left corner. All 4 plots must be empty, with no living or dead mushrooms, and they must be inside the grid. If you can't build, you get the exact reason, for example: "D10 is on the bottom edge. A producer needs 2 rows."
- **Removal:** Press Shift+K on any plot of a producer to remove it. You get no refund, and the next producer price goes down by 20.
- **No dead mushrooms:** The producer waits, and its status says "Waiting for dead mushrooms". The minute starts again when it gets one.
- **Square text:** All 4 plots say the same thing after their own name, for example "E4, fertilizer producer, making fertilizer" or "E4, fertilizer producer, waiting for dead mushrooms". T adds the countdown, for example ", next fertilizer in 23 seconds". The label does not count down, because a screen reader speaks a focused label each time it changes.
- **Blocked plots:** You and workers can't plant on producer plots. Watering mushrooms don't water them.

### Fertilizer

- **Stock:** Fertilizer is one number for each planet, like spores. The stock line shows it.
- **Spreading:** Press N to put 1 fertilizer on the selected plot. The plot can be empty or have a living mushroom. A mushroom that is already growing there gets the boost from that time.
- **Already fertilized:** N refuses with the reason, for example: "C3 is already fertilized, 2 mushrooms left."
- **Upgrade timing:** A plot keeps the strength and the number of mushrooms that the planet had when you spread the fertilizer. Upgrades affect the next fertilizer you spread.
- **Counting:** A use ends when a mushroom leaves the plot, either because you harvest it or because it dies. When the count reaches 0, the plot is no longer fertilized.

### How "faster" works

From birth, the quality clock runs at 1.25 times normal speed (2.5 times at 150%) until the mushroom reaches Exceptional. This includes the baby stage. The harvest rule uses the quality clock, so a fertilized mushroom can be harvested when its baby stage ends. The "You can harvest it in N seconds" message uses the faster clock.

Then the mushroom stays Exceptional until the time that it normally stops being Exceptional. After that, it ages at the normal rate, and it dies at the normal age.

Example on the Standard upgrade:

| Fertilizer | Baby stage ends at | Exceptional starts at | Exceptional ends at | Dies at |
|---|---|---|---|---|
| None | 2 min | 7 min 12 s | 8 min 48 s | 10 min |
| 25% | 1 min 36 s | about 5 min 46 s | 8 min 48 s | 10 min |
| 150% | 48 s | about 2 min 53 s | 8 min 48 s | 10 min |

Spore production follows quality, so fertilized mushrooms also make spores faster sooner.

### Upgrades (prices are my guesses, so tune them freely)

| Line | Levels | Prices in spores |
|---|---|---|
| Strength | 25% (start), then 35, 50, 65, 75, 100, 150% | 250, 500, 1,000, 2,000, 4,000, 8,000 |
| Lasts for | 3 mushrooms (start), then 4, 5, 6, 8, 10 | 200, 400, 800, 1,600, 3,200 |

The upgrades go on the Upgrades page, with the price and the next level on each button.

### Workers

- Workers don't spread fertilizer or build producers. That can come later.
- The fill layout skips producer plots.
- The workload model counts the shorter harvest cycle of fertilized plots, so workers won't plant more than they can harvest.

### Save

The save version goes to 9. Old saves get no producers, no fertilizer, and upgrade level 0.

## Goals

- You can do everything with the keyboard and a screen reader, and every failure gives the exact reason.
- A fertilized mushroom never dies sooner than an unfertilized one.

## Non-goals

- Workers using fertilizer.
- Fertilizer as cargo on freighters.

## Tests

- I will write the tests first, in `test.js`, for prices, placement rules, production, spreading, counting, and save migration.
- The quality timing uses decimal math, so I want to check it with property tests from fast-check. To do this, I need to add fast-check to the project, which creates `package.json` and `node_modules`. The properties: quality never goes down while the mushroom is still Exceptional, the death time is the same, and Exceptional starts at the time the formula gives, within one tick.

## Left to the builder

The exact field names, the code layout in the minified files, and the wording of minor messages.
