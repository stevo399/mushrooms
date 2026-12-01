# Worker and balance review, November 30, 2026

I ran the engine without the UI for long sessions (1 to 2 hours of game time each). I used different farm upgrades, worker counts, skill levels, and settings. I also wrote small tests to confirm or reject each suspected bug. The test scripts are in this folder:
C:\Users\steve\AppData\Local\Temp\claude\b07b3467f1749a0f\3c0b6b3e-371d-4eb7-833f-07ff83ce2141\scratchpad\sim

The existing tests (`npm test`) all pass.

## Short version

A self-sustaining farm is possible today, but only with a Greenhouse or Climate control farm, a big food stock to start, and auto-sell set with a reserve. Three bugs make it fragile. One balance rule (the watering mushroom price) makes a full farm lose money on a Standard farm.

## Stuck points (confirmed by tests)

### 1. A hungry worker never feeds itself (hard deadlock)

When a worker runs out of fuel and the planet has no harvested mushrooms, the worker stops all work. It does not harvest, even when a ripe mushroom is next to it. Nothing restarts it except the player.

- A new worker gets 60 seconds of fuel. The first Exceptional mushroom is ready at 7.2 minutes (Standard), 10.4 (Humidity dome), 16.9 (Greenhouse), or 29.9 minutes (Climate control).
- So a new worker on an empty farm plants about 7 mushrooms, starves, and then those mushrooms die of thirst. In my run, the farm stayed dead for the full hour.
- The design doc says workers "can harvest their own fuel." The code does not do that.

Where: `bots()` in engine.js. This is the line that stops the worker:

```js
if(b.fuel<=0){let q=p.quality.findIndex(n=>n>0);if(q<0){b.job=null;b.status='Out of fuel...';continue} ...
```

Think of it as a cook who faints from hunger in a kitchen full of food. A fix: if the worker has harvest turned on, let it harvest the ripest mushroom on its farm (any quality, Common or better) and eat it at once.

### 2. Auto-sell sells the workers' food

Auto-sell runs every 5 seconds and sells everything above the reserve. Workers eat only when their fuel hits 0, so auto-sell almost always gets to the stock first. With a reserve of 0, the worker starves, and then bug 1 locks it out for good.

Even with a reserve of 10, workers starved 38% to 48% of the time on Greenhouse and Climate control farms. Harvests come in waves there (every 17 to 30 minutes), and 10 mushrooms is only 10 minutes of food. The farm then fell apart from thirst and rot.

A fix: auto-sell keeps a food reserve for the planet's active workers on top of the player's reserve. For example, workers times the minutes until the next harvest wave, or a simple "keep 30 minutes of worker food" rule.

### 3. Workers harvest watering mushrooms they cannot afford to replant

Before a worker harvests a watering mushroom that regular mushrooms depend on, `goodTime()` checks if the replant will be fast enough. It does not check if the planet has enough spores, or if the price is under the worker's cost limit. So the worker harvests it, cannot replant, and the neighbors need hand watering from then on. That extra watering work is what pushes Standard farms into thirst deaths.

A fix: in `goodTime()`, also require `p.spores >= this.price(f) - (the harvested one lowers the price)` and `price <= this.waterLimit(b)`. In practice: "do not pull out a sprinkler you cannot buy back."

### 4. Mushrooms that dry out together die together

When a watering mushroom is harvested or dies, all of its neighbors have the same "last watered" time. They all dry out at the same moment. A worker only starts watering a mushroom when it has been dry for `H - duration - 2` seconds. On a Standard farm, a skilled worker (1 second per watering) waits until 12 seconds, which leaves 3 seconds to water everything before it dies at 15.

In my test, 8 regular mushrooms were watered at the same time. A skilled worker with nothing else to do let 6 of them die. The total work was only 8 seconds out of every 15.

There is an odd side effect: a more skilled worker waits longer before it starts, so its window is smaller. A novice (4 seconds per watering) starts at 9 seconds.

A fix: schedule by deadline. Sort the mushrooms that will need water soon by when they die. Start watering when the total time to water all of them that die before mushroom X is close to X's time left. This is like doing homework: if 5 assignments are due Friday, you start on Tuesday, not Friday morning.

This is the main cause of thirst deaths on Standard and Humidity dome farms. On Greenhouse and Climate control farms (45 and 90 seconds), I saw 0 thirst deaths when the workers were fed.

## Balance problem: replacing watering mushrooms costs too much

The price of a watering mushroom goes up with the number of living watering mushrooms on the farm. That is fine for growth. The problem is replanting: when 1 of 15 watering mushrooms is harvested, the replant costs the 15th price (231 spores), even though the player already paid for that spot. So every watering mushroom on the farm costs the top price every life cycle.

Numbers from my runs (skilled worker, auto-sell on, Standard farm, 1 hour):

| Worker cost limit | Watering mushrooms | Living mushrooms | Spores gained per minute |
|---|---|---|---|
| 250 (the default) | 13 to 15 | 43 | -78 (losing money) |
| 60 | 7 | 22 | +97 |
| 20 | 4 | 16 | +91 |

A perfect manual player had the same result. With a limit of 60, they reached 1,000 spores in 14 minutes. With a limit of 250, they never reached 500 spores in 2 hours.

So on a Standard farm, the default setting loses money, and filling the farm makes you poorer. On Greenhouse and Climate control farms, the longer life covers the cost, and the default works (see the next section).

Options for you to choose from:

- Price a replant at the price the spot first cost. For example, store the price paid in the blueprint and charge that again. Answer: I like this one. 
- Price by the number of watering spots in the blueprint, and charge a flat replant fee.
- Keep the rule, and set the default cost limit per farm upgrade (for example 60 on Standard, 250 on Greenhouse and up).

## What works today

These setups ran for 2 hours with 0 deaths, with the workers fed and auto-sell for Exceptional set to a reserve of 10:

| Farm | Workers | Skill | Living mushrooms | Spores gained per minute |
|---|---|---|---|---|
| Greenhouse | 1 | level 50 | 59 | +140 |
| Climate control | 1 | level 1 | 50 | +151 |
| Climate control | 1 | level 50 | 76 | +277 |
| Climate control | 2 | level 50 | 82 | +307 |

But each of these needed 200 or more mushrooms of starting food to get through the first 17 to 30 minutes. Without that, bugs 1 and 2 break them.

Note that 2 workers only did a little better than 1. The 15 watering mushroom cap (from the 250 limit) leaves about 20 plots that always need hand watering, so the extra worker hits the load limit.

## Workers: are they doing their jobs as advertised?

Mostly yes. I checked each claim in the design doc:

- Waters wilted mushrooms before other jobs, and drops a job if a mushroom would die first: yes. But see bug 4 for why that is not enough.
- Plants only what the team can handle: yes. Workers sit idle 53% to 62% of the time, which matches the 40% share in the design.
- Plants regular mushrooms only next to a watering mushroom: yes, I could not make it plant on a dry plot.
- Starts a watering mushroom only when it can pay for the pair: yes.
- Harvests a depended-on watering mushroom only when the replant is fast enough: yes for timing, no for money (bug 3).
- Workers can harvest their own fuel: no (bug 1).
- Workers eat before auto-sell: only within one tick. In practice auto-sell wins (bug 2).

Two more things that are not bugs, but players will trip on them:

- A new worker has harvest and plant turned off. It only waters and clears, eats from the stock, and starves when the stock runs out. Think about turning harvest on by default. Answer: yes do this. 
- A worker at the Exceptional harvest policy only ever has Exceptional mushrooms to eat, so its upkeep is 30 spores a minute in lost sales. A novice worker gains about 60 to 70 a minute, so half of its value goes to food. Answer: this seems like a strategic problem. Perhaps make them gain 10 xp in their highest priority tasks each time they eat an exceptional, 7 for superior, 4 for fine, and 1 for common.

## Death times and other tuning

- Hydration on Standard (15 seconds): fine for manual play. Fix bug 4 before you change it. If you still want more slack after that, 20 seconds is a small change. Answer: change it to 20.
- Starting fuel (60 seconds): too short for any farm. Give a new worker enough fuel to reach the first harvest, for example 8 minutes, or have it arrive with food. Answer: I think we can start them with 8 mins of fuel. Common gives 1.5 minutes, fine 3, superior 5, exceptional 8.
- Time to first Exceptional on Climate control (30 minutes): long for workers to go without food. Bug 1's fix (eat any quality when hungry) covers this. Answer: agreed. 
- Rot (every 20 to 25 seconds): fine. It only caused trouble after workers starved.
- Lifespans: fine. I saw 0 deaths from old age in healthy runs.
- Early pacing: a perfect player reaches the second farm in 10 minutes and the first worker in 14 minutes, ahead of the doc's targets (15 to 30 and 30 to 60). A real player with a screen reader will be slower, so this is probably OK.

## Suggested order of work

1. Bug 1, hungry workers harvest food. This removes the only hard deadlock.
2. Bug 2, auto-sell keeps worker food.
3. Bug 3, affordability check before harvesting a watering mushroom.
4. Bug 4, deadline-based watering.
5. Decide on the watering mushroom replant price.
6. Change starting fuel and the default worker tasks.

Each fix can start with a failing test from the scratchpad scripts (`hyp.js` has one for each bug), then a long run with `sell.js` to check the money results.

## Results after the changes (November 30)

What changed in the engine:

- Bugs 1 to 4 are fixed. Hungry workers harvest food (regular mushrooms first, ripest first), and they start this between jobs when fuel is under 30 seconds. Auto-sell keeps 30 minutes of worker food. Workers check spores before they harvest a watering mushroom. Watering is planned by deadline.
- Two more bugs found in the new runs, also fixed: a worker that ran out of fuel dropped its current watering job, and a worker kept watering mushrooms it could not reach in time, so a whole row died one by one.
- Watering plots keep the price they first cost. An empty plot holds its place in the price list. Planting a regular mushroom on it gives it up, and your most expensive plot takes over its lower price. So moving plots around never makes watering mushrooms cheaper or more expensive overall.
- Standard hydration is 20 seconds. New workers have 8 minutes of fuel and harvest on. Meals give 1.5, 3, 5 or 8 minutes of fuel and 1, 4, 7 or 10 XP.
- Worker price: 1,000 × 1.33 for each worker already bought on that planet. The 2nd costs 1,330, the 5th 3,130, the 10th 13,022, the 15th 54,191.
- Saves are version 10. Older saves migrate.

Simulation results, 90 minutes, starting with 5,000 spores and no food:

| Farm | Skill | Living mushrooms | Spores gained per minute | Deaths | Time hungry |
|---|---|---|---|---|---|
| Standard | level 1 | 21 | +117 | 0 | 0% |
| Standard | level 50 | 48 | +178 | 0 | 0% |
| Greenhouse | level 1 | 47 | +172 | 0 | 0% |
| Climate control | level 1 | 51 | +199 | 0 | 0% |
| Climate control | level 50 | 76 | +324 | 0 | 0% |

Before the changes, the same Standard runs lost money, and the upgraded farms starved and fell apart.

Full playthrough (perfect manual play until the first worker, then the player only buys things, aiming for 3 workers per farm):

| Milestone | Time |
|---|---|
| First worker | 12 minutes |
| Farm 2 | 50 minutes |
| Farm 3 | 86 minutes |
| Farm 4 | 133 minutes |
| Farm 5, Climate control | 205 minutes |
| 15th worker (home planet complete) | 281 minutes (4.7 hours) |

A real player will be slower than this perfect one. The next gate is 1,000 dead mushrooms for a new planet. Healthy farms make almost none (about 25 in 6 hours), so the player has to let mushrooms die on purpose, or later content has to give another source.
