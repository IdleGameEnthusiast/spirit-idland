# 08 Acceptance and Tests

## Intent

Define the regression checks for the round-based redesign, and say how to run them.

## Rules

- Each shipped mechanic must have at least one concrete verification step.
- Save/load and state normalization remain mandatory regression checks.
- This checklist targets the round-based design; the retired turn-based checklist is
  superseded, not merged with this one.

## Running The Suite

The checks below are automated. There is no build step and no package manager, for the same
reason the game has neither: a browser is the one runtime this project is guaranteed to
have.

```txt
open tests.html                                     in any browser
powershell -File tests\headless.ps1                 headless Edge or Chrome, exits 1 on failure
node tests/run.js [name-filter]                     if node happens to be installed
```

`tests/harness.js` injects the engine's clock and RNG, which is why a suite that plays
dozens of whole rounds finishes in milliseconds and produces the same board every run. Test
files are listed by hand in `tests.html`; adding one means adding a `<script>` line.

One suite is browser-only. `tests/ui.test.js` loads `ui.js` and drives real clicks, so it needs
a document; under node it registers nothing rather than failing, and the node column above is
that many checks short. The headless route is therefore the complete run.

## Round Setup Checks

1. A fresh round starts with `round.status = "running"`, `round.blight = 0`,
   `round.elapsedSeconds = 0`, and every *unlocked* ability's `cooldownRemaining` at 0. The
   `abilities` map holds one slot per unlocked ability and no slot for a locked one.
2. Round setup seeds Dahan per `roundStartDahan` plus every purchased `dahan_reinforcement`
   tier — none are dropped, however many are bought.
3. However deep reinforcement is bought, no two lands end round setup more than
   `DAHAN_MAX_SPREAD` Dahan apart: no land reaches 3 while another is still empty.
4. Round setup seeds `round.blightThreshold` from `BLIGHT_THRESHOLD_BASE` plus any purchased
   `blight_resilience` tiers.
5. Round setup clears `invaders` and `invaderDamage` everywhere and resets the invader track,
   then runs the opening Discover: at least one land holds an explorer at second zero, every
   seeded land is of the terrain now in the Build slot, nothing but explorers stands on the
   board, and every one of them arrives at full health.
6. The opening Discover is not a wave: `wavesResolved` is 0, `waveTimerRemaining` is a full
   `WAVE_INTERVAL_SECONDS`, and no Blight has accrued.
7. The opening Discover never draws a terrain it cannot seed — over many rounds it never
   draws mountains, and it never seeds nothing.
8. A second round after purchasing an upgrade starts stronger than the first, without
   re-purchasing anything.

## Wave Timing Checks

1. With no player input, a wave resolves automatically after `WAVE_INTERVAL_SECONDS`.
2. A resolved wave runs Build, then Discover, then shifts the invader track, in that fixed
   order.
3. A wave deals no damage of its own: no Dahan lost, no Blight gained, from the wave itself.
4. The invader track has two slots; `invader.ravage` does not exist.
5. `round.wavesResolved` increments exactly once per wave.
6. The wave timer cannot be skipped or pulled forward: no control resolves a wave before its
   interval has run. It can be stopped — see [Pacing Checks](#pacing-checks) — but only in
   place, never past a wave.

## Pacing Checks

The speed dial and the wave gate, in `tests/pacing.test.js`. Most of these are one assertion:
neither control may change what the round costs. The third pacing control has a section of its
own — see [The Fast-Forwarded Opening](#the-fast-forwarded-opening).

1. A fresh game runs at `1x`, where one real second buys one game second.
2. At `2x` the same wave resolves in half the real seconds, and at `0x` no clock in the round
   moves at all — not the fight, not either timer, not `elapsedSeconds`.
3. A paused round resumes exactly where it stopped when a speed is set back.
4. A speed outside `GAME_SPEEDS` is refused, leaving the previous one standing.
5. The fight costs the same damage-seconds at every speed: the same game time under the same
   invaders accrues the same Blight, however fast those seconds were handed out.
6. A fresh game holds the wave gate: no wave arrives, the wave timer never starts, and the
   round does not age.
7. The opening call starts the clock without spending a wave; the call at an empty bar
   resolves exactly one and refills the timer to a whole interval.
8. While the gate holds, the fight is frozen with it — no Blight accrues.
9. Calling a wave mid-interval does nothing: no wave is pulled forward.
10. Switching auto-proceed on releases a gate already holding, and the waiting wave resolves
    on the next tick rather than at the switch.
11. Switching it off stops the round at the next empty bar rather than immediately.
12. Leaving the shop is itself the opening call: the next round's clock runs without one.
13. Both settings survive a save with the gate they were standing at; a nonsense speed loads
    at `DEFAULT_GAME_SPEED`, and an ended round never loads behind a gate.

## The Fast-Forwarded Opening

`presence_deep_water_comes`, in `tests/fastforward.test.js`. The row is a **speed and nothing
else**, and most of what follows is that identity — it is the whole defence of the row's price.
See [02-core-loop.md](./02-core-loop.md#pacing).

**What a rung grants**

1. Unowned on a fresh game: no waves, nothing running fast, and `effectiveGameSpeed` equal to
   the dial.
2. Each rung is a share of `meta.bestWaveReached`, **always floored**. At a record of 87 the
   three rungs grant 8, 13 and 17 waves — 8.7, 13.05 and 17.4 before the floor, so a rounding
   change breaks all three at once.
3. A record too shallow to floor to a wave grants none: 0 at a record of 9, and the first wave
   arrives at a record of 10.
4. Three rungs at 3 / 4 / 5 Presence, `Infinity` after the third, bought a rung at a time out of
   the purse and refused when the purse is short.

**The speed it applies**

5. The opening runs at `FAST_FORWARD_SPEED` and hands the dial back after it — three hurried
   waves in three real seconds, then 1x.
6. It is off the instant the last hurried wave resolves, not one wave later.
7. `0x` still stops everything: no wave resolves and the round does not age. The dial stays the
   brake, and it is the only way out of a fast-forward the player did not want.
8. It **replaces** the dial rather than multiplying it: 50x on a 2x dial, and 2x comes back
   after — not 40x, and not 1x.

**The identity the price rests on**

9. A hurried wave pays exactly what an unhurried one pays. Same seed, same board, same four
   waves: the same Fear, the same Blight and the same cards drawn, with the only difference
   being how long the player sat through them.
10. No tick may resolve two waves, even at 50x. `MAX_TICK_SECONDS` is half a wave interval, so a
    dropped frame during a fast-forward runs the round *slow* and never skips it forward.

**The wave gate**

11. A manual round opens moving and gets its gate back after: the hurried waves go by unasked,
    the first wave past the cap does not, and `ui.autoProceed` is never touched.
12. The toggle keeps saying what the player set — `autoProceedOn` stays false while
    `waveProceedsUnattended` is true.

**Card reveals**

13. Cards arrive but are not announced while it runs: the drip's `drawsTaken` moves, the hand
    fills, and `ui.cardFx` stays `null`.
14. Reveals come back the moment the opening is behind — the next draw at the dial's own speed
    is announced normally.

**Between rounds**

15. Every round gets the same opening off the same record, and a running round cannot widen its
    own: `meta.bestWaveReached` moves only in `endRound`, so the deeper round is the *next*
    one's cap.
16. A round that has ended is not fast-forwarding anything, and the shop is never run at 50x.

**What the shop says**

17. The row quotes the **next** rung's share and the **current** wave count, and at the top rung
    quotes the one it has. A `Tier n/3` chip is drawn, like the catalogue's other ladder.

## Playtest Checks

The redeem code and the tools it switches on, in `tests/playtest.test.js`. The tools are
outside the game's economy entirely, so what these assert is the boundary: that nothing is
handed out without the code, and that everything the code added can be taken back. The cycle's
Fear ledger is here too, though it is written by the economy rather than by the tools — it
exists to be read by them, and it is the one place a grant is allowed to leave a trace.

1. A fresh game has no playtest tools, and the code switches them on however it is typed —
   the comparison trims and lowercases.
2. Redeeming a code already redeemed says so rather than silently doing nothing again; an
   unknown code, and an empty one, change nothing at all.
3. `8x` is off the dial until the code is redeemed: `setGameSpeed` refuses it and the current
   speed stands. With the code, it is offered, and the round really does resolve a wave in an
   eighth of the interval.
4. Hiding the tools takes `8x` with it — the speed snaps back to `DEFAULT_GAME_SPEED` and is
   refused again — while a normal speed the player chose is left where it is.
5. Both grants refuse while the tools are off, leaving purse and bank untouched. With the
   tools on they hand out `PLAYTEST_GRANT` each and stack; the Fear grant lands in `meta.fear`
   and never in `round.fearEarned`.
6. Through a save: the code and the speed it enabled load together. A save at `8x` **without**
   the code loads at `DEFAULT_GAME_SPEED`, and a migration reset carries the code — and only
   then the speed.
7. The cycle's Fear ledger counts what the bank was credited, not what the round carried in
   fractions, and adds round to round rather than resetting. Spending raises `spent` by the
   shop's own price and leaves `generated` where it is — it is a total, not a balance — while
   a refused purchase spends nothing.
8. A playtest grant lands in `granted` and never in `generated`, but is spendable all the same,
   so `generated + granted - spent` is the bank at every point.
9. The ledger round-trips a save. A save written before it existed reads its bank as generated,
   so the identity above holds across the upgrade; fractional, negative and unreadable values
   load as whole non-negative ones.
10. A save written before the ledger has its spend **rebuilt from what it owns**: every purchased
    tier priced back off the catalogue becomes `spent`, and `bank + spent` becomes `generated`,
    with the identity above still holding. The rebuild fires on the absent key only — a save
    carrying a genuine `0` is left at `0`, which is what keeps a post-ascension load from being
    handed the previous cycle's shopping — and it prices the tiers that survived normalization,
    so a doctored ladder is worth its cap and an unknown id is worth nothing.

## Blight Checks

1. `round.blightByLand` sums to `round.blight` at all times.
2. `round.blight` never decreases within a round.
3. The instant `round.blight` reaches `round.blightThreshold`, the round ends and nothing
   further resolves — no wave, and no more Blight.
4. A round always ends by itself, with no player input, in a plausible span of time.

## Combat Checks

The fight is continuous. Every check here is about a *rate*, because the rates are the design.

1. A land's gross damage is the sum of explorer 1, town 2, city 3, per second.
2. An undefended land holding one of each (6 damage) takes its first Blight after `1 / 0.12`
   seconds, and takes exactly one — not a burst.
3. Each Dahan cancels 2 damage before any Blight accrues; 6 gross against 2 Dahan is 2 net.
4. A land whose Dahan defence meets or exceeds its gross damage is `held`, and still seeps
   `BLIGHT_FLOOR_FRACTION` of its gross: it takes no Blight quickly, but it does take one.
   The seepage scales with gross, so a held land under heavier invaders blights sooner.
5. A land with no invaders never blights and never loses a Dahan.
6. A filled Blight bar carries its remainder rather than resetting to zero.
7. Blight accrues in every land at once, with no terrain selected.
8. Dahan take gross damage, not net: a held land still loses defenders.
9. Damage concentrates on the survivors — the second casualty in a two-Dahan land arrives in
   half the time the first did.
10. Concentration stops at `DAHAN_CONCENTRATION_CAP`: a stack well past the cap loses Dahan
    at the same rate as one at it, so doubling a stack does not quadruple its lifetime.
11. Losing a Dahan raises that land's Blight rate immediately.
12. A land's casualty bar clears when its last Dahan falls.
13. The Dahan strike runs on `DAHAN_ATTACK_INTERVAL_SECONDS`, a constant of its own, and is
    armed at round start.
14. Each Dahan deals `dahanAttackDamage(state)` per strike — `DAHAN_ATTACK_DAMAGE`, or
    `DAHAN_STRENGTH_DAMAGE` once the strength is claimed — spent on the highest-tier invader
    type present first (cities, then towns, then explorers) until it or the invaders run out.
15. A land with no Dahan never strikes; a land with no invaders is skipped.
16. Invaders defeated by a strike award Fear per the defeat formula.
17. Partial damage on an invader persists across waves within a round.

## Ability Checks

1. An ability is usable only when its `cooldownRemaining` is 0.
2. Triggering an ability applies its effect immediately and sets `cooldownRemaining` to its
   full cooldown.
3. Cooldowns tick down continuously and independently of the wave timer.
4. An ability that needs a land sets `pendingAbilityTarget` and applies its effect only once
   a legal land is clicked.
5. Clicking an armed ability's own control again cancels the pending target without spending
   the cooldown.
6. An ability that needs no land applies immediately on trigger with no `pendingAbilityTarget`
   change.
7. An ability that finds nothing to act on returns false and leaves its cooldown unspent.

### Applying Damage

The kill-first rule, shared by every ability and by the Dahan strike.

8. 2 damage into 4 explorers, 2 towns and 2 cities takes a **town** — the biggest kill it can
   afford — not two explorers and not a scratch on a city.
9. With one of those cities already at 2 health, the same 2 damage takes the **city**: a tie
   on health goes to the higher tier.
10. 1 damage into that land takes an explorer.
11. With no kill available, all of it lands on the strongest thing standing — and within a
    tier, on the one already closest to falling.
12. Damage left over after a kill carries to the next target.
13. Damage the land cannot absorb is left unspent, and pays nothing for what it did not kill.
14. Two units of one type carry their wounds independently.
15. `invaderDamage[land][type]` always holds one entry per living unit, each in
    `[0, health-1]`, sorted worst-first — after waves, strikes, pushes and abilities alike.

### Pushing

16. Towns are pushed before explorers; cities are never pushed.
17. The destination is ranked over every neighbour, one term at a time: cover first (a land
    holding Dahan, then Dahan and Defense together), then **how much** cover, then avoiding the
    Build track, then open ground, then the coast, and among equals the **lowest land id** — the
    same destination every time, never random.
18. Openness is a ranking term, not a gate: with no open ground left the push stacks onto an
    adjacent land that already holds invaders, and a defended occupied land can outrank open
    ground even when open ground exists. A push never fails for want of a destination.
19. Each pushed unit carries its own wound with it, exactly.
20. A land with nothing pushable is not a legal push target; nothing else disqualifies one.

### Wash Away

21. Inland it pushes up to 3 by the rules above.
22. From a coastal land it instead carries up to 2 explorers/towns out to sea, removing them
    from the island: they arrive nowhere, and no neighbour is touched.
23. A drowning pays Fear and Energy exactly as a defeat of the same unit does.
24. It takes the **healthiest** unit of its type, leaving the wounded standing.
25. Cities neither move nor drown, so a land holding only cities is not a legal target.
26. A boxed-in coastal land is a legal target — the sea is always open.
26a. Both halves carry a **fixed budget** — 3 pushed, 2 drowned — so a land holding more than
    that is thinned rather than emptied, and the units left behind keep their own wounds. The
    budget is spent in the push order: 4 towns and 5 explorers on a coast lose 2 towns and no
    explorer, and inland the same land sends 3 towns and no explorer. A drowning past the
    budget pays nothing extra: 2 towns is 4 Fear and 4 Energy however deep the stack was.
26b. Because the sea's budget is 2, the auto-cast's "the coast the sea empties hardest" rung
    can only discriminate **below** it. Two coasts each holding 2 or more pushable units tie at
    2 removed, and the tie falls through to the lowest land id — so a coast holding eight
    invaders does not outrank one holding two.

### The Innate Power

27. It opens unlocked at tier 1, free, on an 8-beat cooldown.
28. Tier 2 (15 beats) deals 2 damage and pushes up to 3; the damage still lands when there is
    nothing to push — a land holding only cities — and the cast still counts.
29. Tier 3 (22 beats) deals 2 to **each** invader individually: against 4 explorers, 2 towns and 2
    cities it clears everything but the cities and leaves both of those at 1 health.
30. Buying a tier spends its Energy, swaps the ability wholesale, and hands it back **ready**.
31. The ladder is 40 then 150, and refuses past the top.
31a. `abilityTierRows` lists all three tiers in ladder order, one-based the way the card counts
    them, marking the tier in the slot `held`, the ones behind it `spent`, and the ones above it
    `ahead`. This is what the card's tier chip folds out — see
    [06-ui-contract.md](./06-ui-contract.md#the-tier-list).
31b. Exactly one row carries a price — the rung directly ahead — and it is the same figure
    `abilityUpgradeCost` charges. A ladder is climbed one rung at a time, so a total for tier 3
    from tier 1 would be a price the game never charges.
31c. A tier read ahead of time says what it says once bought: the row for tier 2 read at tier 1
    matches `abilityText` and the clock exactly once tier 2 is standing in the slot. Both come
    out of `ABILITIES`, so a retune moves them together or moves neither.
31d. An ability with no `tiers` array lists nothing rather than listing itself once.
32. Once `auto_innate` is bought, the Innate casts itself on cooldown at whichever tier is
    currently owned - tiering up never needs a second purchase - picking its own land from
    that tier's priority list. A tick where no priority is satisfied spends nothing and leaves
    the cooldown untouched, so automation is never worse than a player who simply waits for a
    good target. Like the Boon's auto-cast, it writes no log line.
33. Every tier opens with the same two rungs, both asked by simulating that tier's own cast:
    **deny a Discover** its last foothold, then **break a Build**. The deny reads
    `landAcceptsExplorer` — below `EXPLORE_UNRESTRICTED_FROM_WAVE` an inland land takes
    Explorers only while a neighbour holds a Town or City — and requires the set of gated lands
    to *shrink*, so a push that closes one Discover land while opening another is declined. From
    wave 10 the rung is permanently quiet for that round. Break-a-Build now also checks the
    clock: the Dahan strike and the wave run on independent timers, so "the Dahan would clear
    this land" excuses the cast only when `dahanAttackRemaining <= waveTimerRemaining`.
34. Tier 1 continues with **route into cover**, **consolidate onto more Dahan**, then **feed the
    sea**. Routing simulates the arrival *and* the destination's next Dahan strike and fires
    only where the Dahan finish what lands; it never sources from a land its own strike is
    about to clear, which is what stops it oscillating. Consolidating requires **strictly** more
    Dahan at the destination than at the source — monotone, so a unit can never be pushed back
    where it came from, which is what replaced the old protect-the-thin-stack rung. The seaward
    rung still fires only from an inland, **undefended** land onto genuinely open coast.
34a. Tier 2 inserts **clear the land outright** above routing, and gates its Blight fallback on
    the cast actually changing the land — a land holding only Cities takes the 2 damage, keeps
    every unit and cannot be pushed, so it is no longer a target. Tier 3 alone puts
    break-a-Build **above** the deny: with no push it pays for a deny with its whole area hit on
    a 22-beat clock, to stop a seeding of the weakest unit on the board. Tier 3 ranks its
    remaining rungs by the Blight its kills actually remove, then by chip progress toward the
    next kill, then by the toughest thing standing — never by bodies present.
34b. Within every rung the tie-break is the land bleeding the most Blight, never the lowest land
    id.
34c. A push for position may stack onto a land holding **Explorers only**, but never onto one
    holding a Town or City, and never where the arrival would upgrade what the next Build
    raises — carrying a Town onto Explorers on a Build-terrain land turns that Build from a Town
    into a City. `pushDestinations` ranks cover first, then Dahan count, then avoiding the Build
    track, then open ground, then the coast: a push stays plannable off the board, and the Build
    term only ever separates landings the cover terms could not.
35. The Innate resolves **last** among the automations each tick — after the Boon, the Bounty,
    Wash Away and Flash Floods. It has the shortest cooldown and the weakest effect, so the
    casts that kill and remove choose their target on a board it has not already stirred.

### Energy and the Ability Lock

36. A fresh round has exactly its `startingAbilityIds` unlocked; the rest of the kit is locked
    and listed in kit order.
37. A locked ability cannot be triggered and holds no cooldown slot.
38. Buying one spends that ability's own `unlockCost` — 5, 10, 20 — and hands it over **ready**.
39. Too little Energy buys nothing, and an ability already owned cannot be bought twice.
40. **A new round takes back the Energy, every unlock bought with it, and every Innate tier.**
    Fear is untouched by the same reset.
41. A defeated invader pays Energy equal to its attack: explorer 1, town 2, city 3.
42. Damage that defeats nothing pays nothing, and a Dahan casualty pays nothing.

### River's Bounty

43. It resolves on the trigger itself, with no `pendingAbilityTarget`, and **creates** a Dahan
    rather than moving one — no other land loses anything.
44. It picks the land with the fewest Dahan among those holding invaders; a contested land
    beats an emptier quiet one, and ties go to the lowest land id.
45. With no invaders anywhere it still resolves, into the land with the fewest Dahan on the
    board. It is, with `boon_of_vigor`, one of the two abilities that never fail.

## Fear and Shop Checks

1. Fear earned during a round is present in `meta.fear` when the round ends, whether the
   round was "won" (it wasn't — see below) or lost.
2. A round only ever ends by Blight reaching its threshold; there is no other end condition
   to test.
3. `meta.fear` is spendable only while `round.status = "ended"`.
4. Purchasing an upgrade increments its tier in `upgrades.purchased` and deducts its cost
   from `meta.fear`; an insufficient-Fear purchase is refused.
5. Starting the next round is available immediately once in the shop, regardless of
   remaining Fear.
5a. **Exactly one row asks for Presence first.** `shore_holds` carries `needsPresence` and is
   refused for any amount of Fear until `presence_shore_holds` is owned; every other row in the
   catalogue sells for Fear alone on a fresh save. Assert the list of gated ids rather than the
   one row — a second row appearing there is a design decision and should fail a test until it
   is made deliberately. Assert too that the refusal takes no Fear.
5b. **The gate hides as well as refuses; the reveal only hides.** `shore_holds` is off the shelf
   until *both* halves are in hand: a card that lays Defense is owned, and `presence_shore_holds`
   is bought. A card that lays none does not count toward the first half, and the Presence row
   alone does not print the row either. Assert both directions — the Defense card on its own
   leaves it out of `orderedUpgradeIds`, and the Presence row is what puts it in — and that a
   `revealedBy` still refuses no purchase.
6. Rounds ended are not counted: no `meta.totalRoundsPlayed` on a fresh game, and a save
   carrying one from an older build loses it on load.
7. `meta.bestWaveReached` updates only when the ended round's `wavesResolved` exceeds it, and
   never decreases. `meta.cycleBestWave` follows the same rule and is additionally cleared by
   an ascension — see [Ascension Checks](#ascension-checks).
8. `auto_innate` is a one-time 100 Fear purchase, priced above `auto_boon`'s 25 because it
   automates a higher-uptime ability with a real target to pick rather than a fixed no-target
   effect; the second buy is refused once owned, same as any one-off.
9. The shop list sinks anything sold out - a maxed repeatable or a bought one-off - below
   everything still purchasable, in both directions preserving the catalogue's own order
   within each half.
10. The three ability automations are priced by what their ability does to the board rather
    than by how much clicking they save: `auto_bounty` 200 (reinforces), `auto_flash_floods`
    300 (kills with damage, which the invader health ladder erodes), `auto_wash_away` 400
    (removes outright, which it does not). All three sit under `auto_start_round`'s 500, and
    the Bounty sits under the last rung of the `dahan_reinforcement` ladder.
11. **No row in the catalogue is locked.** Every row, `auto_buy_abilities` (200) and
    `auto_start_round` (500) included, is buyable at its catalogue price on a fresh save with
    Fear alone and no Presence in hand — so a first cycle that saves 700 Fear can buy both and
    idle itself without ever ascending. Neither the completion gate nor the Presence unlock that
    replaced it exists any more.
11a. **A granted automation is owned outright and cannot be bought again.** With
    `presence_all_unbidden` owned, all five ability auto-casts read tier 1 through
    `upgradeTier`, `upgradeGrantedForever` is true of each, the shop refuses them as maxed, no
    Fear changes hands, and nothing is written to `upgrades.purchased`. Each grant reaches only
    the rows it names: `presence_tide_returns` leaves the other six automations at 0. A Fear
    purchase and a grant of the same row never stack past tier 1.
12. `headwaters` pays its tier's Energy into every round start and nothing else: without it a
    round still opens on an empty purse, and a round that ended holding 40 Energy still opens
    the next one at the ladder's figure rather than at 40. Its gain table climbs strictly
    (1 / 2 / 3 / 5 / 8 / 13 / 19 / 26 / 35), stops at nine tiers, and ends on exactly the sum
    of the three unlock prices. Costs run 8 / 13 / 20 / 33 / 52 / 84 / 134 / 215 / 344 and the
    tenth buy is refused. A tier bought mid-round leaves the running purse where it was and
    pays out only from the next round. A tier past the end of the table clamps to its top
    rather than reading `undefined`.
12a. The three Fear ladders are capped at tier 10 and the eleventh buy is refused, so every row
    in the catalogue has a top and every row can reach the sold-out half. A save carrying a
    tier above 10 from the soft-capped build clamps down to 10 on load rather than being
    stranded above the ladder's end.
13. `dahan_remember` is a pool, not a ladder. Every unit costs a flat 1 Fear at any depth, 100
    units buy 1% of haste, and the haste divides the strike interval by `1 + haste` — so a full
    10000-Fear pool halves it and no amount of haste reaches zero. The percentage divides by
    the ceiling **in play**, so a full second pool reads 100% and not 200%. The cap holds
    against a doctored save and the unit past the ceiling is refused. A bulk buy spends exactly
    what the same number of single clicks would have; one larger than the pool's remaining room
    buys only
    what is left and is charged for only that; one the purse cannot cover is refused whole
    rather than part-paid. The Max count is bounded by the purse and by the room left. The pool
    stands in front of nothing: an empty one and a full one leave `auto_start_round` and
    `auto_buy_abilities` exactly as reachable, and priced the same, as each other. Fear poured in mid-round leaves the
    running round striking at its old rate and speeds up the next one. The row prints its haste
    to two decimals instead of a tier, quotes the strike interval in the speed dial's own
    seconds, and logs a purchase as Fear in and haste out.
13a. **The Dahan Find Their Strength.** With `presence_dahan_endure` owned, a full
    `dahan_remember` offers a claim instead of another rung. It is refused without the Presence
    row, refused below the ceiling, and refused while a round is running. Claiming empties the
    pool, sets Dahan damage to `DAHAN_STRENGTH_DAMAGE`, and raises the ceiling to
    `DAHAN_STRENGTH_FEAR_FOR_FULL`. **Damage per second is identical either side of the claim**
    — `1 × (1 + 1)` before, `2 × (1 + 0)` after. It can be claimed once per cycle and never
    twice; a full second pool offers nothing further. The row does not sink into the sold-out
    half while a claim is pending. `ascend` clears the claim and leaves the Presence row. A
    claimed save reloads with a pool deeper than the first ceiling intact — the clamp in
    `normalizeState` reads the flag before it caps the tiers, or every load would silently
    delete the Fear poured in past 10000.
13b. **The Presence row is locked.** `presence_dahan_endure` carries `locked: true`, so
    `presenceUpgradeLocked` answers true for it and false for every other row in the catalogue,
    and `purchasePresenceUpgrade` refuses it at **any** Presence total — a purse of 999 buys
    nothing, is not charged, and leaves the row at tier 0 with `dahanStrengthUnlocked` false.
    The refusal is the engine's, not the shop's: it is checked ahead of the maxed and price
    tests, because a locked row has neither. Granting the row still works and still opens the
    claim, which is what keeps 13a green and is the point — the lock closes the till without
    touching the wiring, so re-opening the row is deleting the flag. Both locales carry
    `presenceLocked` and `presenceLockedBtn`. See
    [05-progression.md](./05-progression.md#the-row-is-currently-locked).
14. `auto_buy_abilities` spends the round's Energy on the bar each tick: the locked kit first,
    cheapest before dearest, so a purse of 15 takes the 5 and the 10 and leaves the 20; then one
    Innate rung per tick, never two, and never before the kit is bought — with no Presence row
    involved, since `presence_river_deepens` opens Focus rather than the bar. Bought mid-round
    it spends nothing until the next round starts, like every other automation. What it buys
    arrives ready and can be cast by an automation on the same tick.
14b. **The auto-buy dial** (`tests/autobuy.test.js`, [05-progression.md](./05-progression.md#auto-buy)):
    - `off` spends nothing at all; `unlocks` buys the whole ability bar — the kit **and** the
      Innate's tiers — and no Focus, which is what the top rung adds. Without
      `presence_river_deepens` the Innate still climbs to the top of its ladder, one rung a
      tick, and nothing goes into Focus. The retired `tiers` rung is refused by the setter, and
      a save holding it loads as the top rung.
    - The dial defaults to the top rung and is **clamped by ownership, not by the stored value**:
      a fresh game reads `focus` as the preference and behaves at `unlocks`, and buying the
      Presence row turns it on with no second click. An unknown mode is refused by the setter.
    - The Innate cap defaults to the ladder's top, so an untouched save behaves as before. Capped
      at 2 the Innate stops one rung short across repeated ticks and the 150 is never spent;
      capped at 1 it is never upgraded. What the cap refuses goes into Focus instead. It binds the
      resolver only — `upgradeAbility` still works by hand. Out-of-range values are clamped.
    - **The split** ([05-progression.md](./05-progression.md#where-the-energy-goes)). At the dial's
      top rung the cap decides how far the Innate climbs: set to Focus nothing is banked for it and
      the reserve is 0, set to Tier 2 the 40 is banked and the climb is wanted. Reaching the target
      hands the Energy back to Focus — the reserve drops to 0 with no second rule. A target two
      rungs up still climbs one rung per tick. **Below the top rung there is nothing for it to
      divide**: at `unlocks` the tiers are the only claim, so a cap of 1 is ignored — the climb
      is wanted, the next rung is banked for, and the Innate rises with no Focus bought. The
      top of the ladder stops it. It binds the automation only — `upgradeAbility`
      still works by hand — and what it refuses reaches Focus in the same tick.
    - Focus **drains** the purse rather than stepping, stops exactly on each ability's floor, and
      terminates on any purse (every ladder is finite). It runs after the unlocks, never instead
      of them.
    - **The reserve.** Fed a trickle of 2 Energy a tick — under the cheapest Focus rung — a round
      still reaches every unlock (5 / 10 / 20) and the Innate's capped tier (40, then 150).
      Without a reserve Focus holds the purse between 0 and 2 forever and none of those five
      prices is ever on the table, which spending order within a tick does not fix. Once the kit
      is bought and the cap reached the reserve is 0 and Focus takes everything; at a cap of 1 it
      is 0 from the first tick. "Everything" means nothing buyable is left unbought — not that the
      purse is near zero, since Focus prices climb above what is left over.
    - Automated Focus purchases are **silent**; a clicked one still logs. Bounded events log,
      repeating ones do not — the same line auto-cast draws.
    - `value` order picks the argmax of
      [value per Energy](./04-economy-formulas.md#what-a-focus-rung-is-worth) over everything
      affordable *right now*; `cheap` picks the lowest price. Nothing affordable means nothing
      picked, never a saved-for rung.
    - The per-ability opt-out stores **refusals only**: a refused ability is skipped and its
      neighbours are not, a card in hand is focusable with no click, refusing everything spends
      nothing and does not hang, and an unknown ability is not stored.
    - The settings survive a save, a Reclaim, and nonsense in the save file; a save written
      before the dial existed loads at the defaults and behaves exactly as auto-buy did.
    - `ui.autoBuyOpen` is closed by `startRound` — so a round begun by `auto_start_round`, which
      no click touches, folds the sheet away too — and left alone by `endRound`.
15. **The auto-cast toggle.** Each of the five ability automations can be switched off from its
    ability card without being un-bought (`ui.autoCast`, `autoCastOwned`, `autoCastOn`,
    `setAutoCast`):
    - Switched off, the automation does not cast even with the ability unlocked, ready, and a
      legal target on the board: the board is unchanged and the cooldown untouched.
    - Switching off mid-round does not touch a cooldown already running — it drains by exactly
      the time that passed — does not undo the cast that already happened, and refunds nothing.
    - Switching back on resumes on the next ready cooldown, with no cooldown reset in either
      direction.
    - Bought mid-round, the automation is owned and its switch is on, yet nothing casts until
      the next `startRound` takes its snapshot. This is the two predicates meeting, and it is
      the check that breaks first if someone folds them into one.
    - `setAutoCast` on an ability with no automation in `AUTO_CAST_UPGRADES` is a no-op that
      returns `false` and writes nothing into the map.
    - The map holds exactly the five ability automations: not `auto_buy_abilities`, which
      automates a purchase rather than a cast, and not `auto_start_round`, which has its own
      toggle.

## Ascension Checks

1. **The unlock.** `canAscend` is false while `ascensionPayout` is under
   `ASCENSION_UNLOCK_PRESENCE` (5, i.e. 2500 generated) however deep the save is, and false
   during a running round however much the cycle has generated. It turns true once the payout
   reaches 5 **and** the round has ended, and it is re-earned by every cycle: the Reclaim that
   clears `cycleFearGenerated` closes the door behind it, and the next cycle opens it again by
   generating 2500 of its own. Granted Fear never opens it, because the gate reads the payout.
   `ascend()` itself refuses when `canAscend` is false and changes nothing when it does.
2. **The payout.** `ascensionPayout` is `floor(sqrt(cycleFearGenerated / 100))`: 0 at 99
   generated, 1 at 100, 5 at 2500, 10 at 10000. It reads generated rather than the bank, so
   spending every Fear in the shop first pays exactly the same, and it ignores
   `cycleFearGranted` entirely — a save that generated nothing and was granted 10000 pays 0.
2a. **The gap to the next Presence.** `fearToNextPresence` is what the payout still wants:
   100 at 0 generated, 1 at 99, 300 at 100, 1100 at 2500, 2100 at 10000. It agrees with the
   payout at the boundary — generating exactly the gap pays one more Presence, one Fear less
   pays no more — and it reads generated rather than the bank, like the payout beside it.
3. **What is cleared.** After `ascend()`: `meta.fear` is 0, `upgrades.purchased` is empty, all
   four `cycle*` fields are 0, and `round.number` is 1. (`meta.fear` and `cycleFearGranted` open
   at `ascensionStartFear` instead when `presence_fear_remains` has rungs on it — see 14.) The round is running again from
   `startRound`, on the baseline of an empty catalogue — six Dahan, threshold 10, empty purse.
4. **What survives.** `meta.bestWaveReached` is unchanged, `meta.presence` has grown by exactly
   the payout, `meta.ascensionCount` by exactly one, `presenceUpgrades.purchased` is untouched,
   and every `ui` preference — language, speed, auto-proceed, auto-round, all five auto-cast
   switches — reads exactly what it read before.
5. **The Presence catalogue.** A row costs its price in `meta.presence` and is refused when the
   Presence purse is short; a second buy of a one-time row is refused, and an eleventh buy of
   the one ten-rung row is refused. Buying one writes into
   `presenceUpgrades.purchased` and never into `upgrades.purchased`. Fear is not spendable on
   it and Presence is not spendable in the Fear shop.
6. **The two-key rule end to end.** With `presence_tide_returns` bought and 500 Fear banked,
   `auto_start_round` is purchasable and takes effect. Ascending then leaves the Presence row
   owned and the Fear row un-bought, so the automation is off and the row is purchasable again
   at 500 — which is the property the whole layer rests on, and the one that breaks if the wipe
   ever learns about `presenceUpgrades`.
7. **The two high scores.** A round ending at wave 60 writes 60 into both `bestWaveReached` and
   `cycleBestWave`. Ascending clears the second and not the first. A later round ending at wave
   20 raises `cycleBestWave` to 20 and leaves `bestWaveReached` at 60; neither ever decreases
   except `cycleBestWave` at an ascension.
8. **A save owning an automation keeps it and gains nothing else.** A save carrying
   `auto_start_round` or `auto_buy_abilities` in `upgrades.purchased` loads with those rows
   still owned and an *empty* Presence catalogue — no row is invented for it, and
   `upgradeGrantedForever` is false, so the next Reclaim still takes back what Fear bought. (The
   loader used to hand out the matching Presence row; there is no lock left to grandfather
   around.)
9. **Every Presence row grants Fear rows, gates a capability, or endows a cycle — never none
   of them.** Walked over `PRESENCE_UPGRADE_IDS`: a row with `grants` carries a non-empty list,
   and a row without one is named in the test's own gate or endowment table and checked through
   the **reader**, not the id — false/0 on a fresh game, true/positive once the row is owned.
   Three rows are on that side today: `presence_current_quickens` opens `abilityFocusUnlocked`,
   `presence_river_deepens` opens `autoBuyFocusUnlocked`, and `presence_fear_remains` moves
   `ascensionStartFear`. Naming the reader rather than the id is what stops a row that was never
   wired to anything passing for having been added to a list — see
   [Focus Checks](#focus-checks).
10. **A grant hands over every automation it names, for no Fear at all.** 5 Presence buys
    `presence_all_unbidden`, deducting exactly 5, after which all five rows it names read tier 1
    with `upgrades.purchased` still empty and `cycleFearSpent` still 0.
11. **A granted automation survives the Reclaim that wipes the shop.** After an ascension, a row
    bought with Fear is back at tier 0 and its full price, and every granted row is still at
    tier 1 — with the ledger emptied. The new cycle's opening round reads all seven automations
    live through `activeUpgradeTier`, so it runs itself from the first tick.
12. **The grants are structurally sound.** Every id a `grants` list names is a real,
    non-repeatable Fear row with exactly one tier; no automation is granted by two rows;
    `PRESENCE_GRANT_BY_UPGRADE` agrees with the forward map and carries no strays. The three
    grant rows cost 10 Presence between them and cover all seven automations.
13. **A save carrying the seven deleted discount rows loses them and is paid back.** The dead
    ids drop from `presenceUpgrades.purchased` like any unknown row, and the Presence their
    rungs cost — priced 5 / 10 / 25 / 50 / 100 / 250 by rung, up to 515 for the full set —
    is returned to `meta.presence`. The refund is paid on the load that drops the rows and never
    again; a save that never held one is untouched. A save claiming a rung no row has any more
    clamps to 1, the same rule the Fear tiers follow.
14. **The endowment ladder.** `presence_fear_remains` is ten rungs at a flat 1 Presence:
    every rung prices at exactly 1 however many are owned, ten of them cost exactly 10, the
    eleventh is refused and `presenceUpgradeCost` reads `Infinity` at the top. Every other row
    in the catalogue still answers 1 to `presenceUpgradeMaxTier`. `ascensionStartFear` is
    `tier × 50` — 0 unowned, 500 at the top.
15. **The endowment is banked as granted, never as generated.** Reclaiming with four rungs
    owned opens the new cycle with `meta.fear` 200 and `cycleFearGranted` 200 while
    `cycleFearGenerated` stays 0, and `cycleFearTotals` still satisfies
    `generated + granted - spent = banked` on that first tick. With all ten rungs owned, the
    500 in the bank pays a payout of 0 and does not reach the unlock — so a head start can
    never pay for itself, which is the whole reason the ledger splits the two columns.
16. **A save carries the ladder's rung, clamped to its top.** Rung 7 loads as 7; a save
    claiming rung 400 loads clamped to the ten that exist. The clamp reads the row's own
    `presenceUpgradeMaxTier` rather than assuming 1, which is what lets a ladder live in this
    catalogue at all.

## Focus Checks

`tests/focus.test.js`. See
[04-economy-formulas.md](../spec/04-economy-formulas.md#focus-spending-energy-mid-round-to-shorten-a-cooldown)
for the formulas these checks hold.

1. **The ladders.** Each tuned ability is walked rung by rung against the table in
   [04-economy-formulas.md](../spec/04-economy-formulas.md#the-tuned-ladders) — the price quoted
   before each purchase and the whole number of beats left after it. All four kit ladders are walked:
   `boon_of_vigor` eight rungs from 12 beats down to 4, `rivers_bounty` ten from 15 to 5,
   `flash_floods` sixteen from 25 to 9, `wash_away` twenty from 30 to 10. An untouched ability
   sits at its catalogue cooldown.
   **The Innate's three.** One ability, three ladders — one per tier, each walked standing at
   its own tier against the table in
   [04-economy-formulas.md](../spec/04-economy-formulas.md#the-innates-three-ladders): tier 1
   five rungs from 8 beats to 3, tier 2 ten from 15 to 5, tier 3 fourteen from 22 to 8. Tier 1's
   whole ladder costs 40, which is exactly `upgradeCost` for tier 2.
   **The seven cards.** Each walked the same way against the table in
   [04-economy-formulas.md](../spec/04-economy-formulas.md#the-seven-card-ladders), from its own
   cooldown down to a third of it: `pull_beneath` and `song_of_sanctity` six rungs from 10 beats
   to 4, `uncanny_melting` and `natures_resilience` eight from 12 to 4, `encompassing_defense`
   thirteen from 20 to 7, `accelerated_rot` twenty from 30 to 10, `tsunami` thirty-three from 50
   to 17. Every card anchor lands in the 16–25 band, and `tsunami` opens **below**
   `pull_beneath` — the slowest card buys the cheapest beat, the same way round the kit has it
   between `wash_away` and Innate tier 3.
   **The derived defaults.** An ability naming no floor takes one third of its own cooldown,
   rounded up, one beat a rung, growing 1.5. Nothing in the catalogue leans on that today — every
   ladder is tuned — so it is exercised against a record the test adds and removes. A named floor
   wins over the derived one; all three Innate tiers name theirs, and each is that tier's own
   third written out. The figures are read off the tier standing in the slot, so buying Innate
   tier 2 moves its floor from 3 to 5, and Energy past a shortened ladder's end rests on the
   floor rather than driving the cooldown below it.
2. **Cost anchors to what the ability already costs, unless it names its own anchor.** The
   first Focus purchase on `rivers_bounty` — which names none — costs exactly its own
   `abilityUnlockCost`. `boon_of_vigor` (`unlockCost: 0`) falls back to a flat 3. A named
   `focusBaseCost` wins over the unlock price: `flash_floods` 5 and `wash_away` 6 — both
   **under** their own unlock prices, because a beat off a 25- or 30-beat clock is only a 4%
   and a 3% gain. Growth is per ability too: 1.5 by default, 1.3 for the Floods, 1.25 for Wash
   Away, the two ladders long enough that 1.5 would price their tails out of every round —
   and 1.12 for `tsunami`, whose thirty-three rungs are the longest ladder in the game.
   Both are read off `abilityRecord`, so a **tier** may name them: `innate_power` carries no
   anchor of its own and its three tiers name 3, 8 and 25, growing 1.5, 1.5 and 1.25.
3. **Cost grows 1.5x per purchase, compounding, per ability.** Buying Focus for one ability
   never moves the price on any other. At the end of the ladder the cost reads `Infinity` — the
   same refusal shape `abilityUpgradeCost` uses at the top of a tier ladder — and a further
   purchase spends nothing. Spending 1e18 Energy at `boon_of_vigor` buys exactly its eight rungs
   and leaves it resting on 4 beats.
4. **The gate.** A purchase is refused, however much Energy is on hand, until
   `presence_current_quickens` is bought. It is further refused for an ability that is not
   unlocked this round, and between rounds — the same `round.status === "running"` rule every
   other Energy spend follows.
5. **A successful purchase** spends the quoted Energy, adds exactly that Energy to
   `round.abilityFocusEnergy[id]`, and shortens `abilityCooldownSeconds` for that ability by exactly
   one step — `TIME_SCALE` seconds to the beat. Made while the ability is mid-cooldown, it clamps
   `cooldownRemaining` down to the new, shorter maximum rather than leaving it stranded above
   one; made while the ability sits comfortably under the new maximum already, it changes
   nothing. It applies to the tiered Innate exactly as it does to any other ability.
6. **Reset.** `round.abilityFocusEnergy` and the cooldowns it shortened both return to their
   untouched state at the next `startRound`, same as the Energy that paid for them. `abilityFocusUnlocked` itself
   is not round-scoped — the Presence purchase survives every round boundary, only the
   purchases made with Energy die with the round.
7. **Save round-trip.** The invested Energy survives a save. An unknown ability id, or a
   non-positive sum, is dropped on load rather than carried or clamped negative. A save written
   under the old rung-count field is migrated to the Energy those rungs cost on the ladder that
   save's own tier puts in front of them, so it stands exactly where it stood.
8. **A tier upgrade loses no Energy.** `round.abilityFocusEnergy[id]` is untouched by
   `upgradeAbility`; the new tier's rung count and next price are re-read from it. Buying tier 1's
   whole ladder (40) and then tier 2 grants three of tier 2's rungs outright — 15 beats down to
   12 — and quotes its fourth at 25 rather than 27, the 2 Energy left over credited against it.
   Across all three tiers, and at every rung of each: the quoted price is always
   `abilityFocusLadderTotal(id, bought + 1) − abilityFocusEnergy(id)`, always above zero, always
   buys exactly one rung, and the purse only ever moves by what was quoted. An upgrade never
   grants *more* rungs than the investment already stood on, checked at every rung of tier 2 —
   tier 3's ladder is dearer at every cumulative point, so the count can hold or fall across the
   seam but never climb for free. With nothing invested, a new tier opens at its own anchor,
   undiscounted.
9. Both locales name `presence_current_quickens` and carry the Focus button label, its hint, and
   its two log lines.
10. **Every string about the ladder quotes seconds, never a percentage.** `abilityFocusBtn`,
    `abilityFocusHint` and `abilityFocused` all carry `{seconds}`, and none carries `{pct}` — the
    percentage was the last survivor of the multiplicative curve and it hid the one rule the
    ladder runs on. The hint names `{floor}` and the mechanic by name, which the label
    (`25 Energy - Cooldown -2 Sec`) has no room for; the log names the `{cooldown}` it landed on.
    The two blurbs describing Focus in general — the Presence row that sells it and the cooldown
    hint on a card in the offer — take `{seconds}` too, rather than having a figure written into
    six translations.
11. **The seconds quoted are the seconds the bar loses**, past both corrections.
    `abilityFocusSecondsPerStep` returns game seconds after the round's permanent haste —
    `TIME_SCALE` at `abilityCooldownMult` 1, half of it at 0.5 — and buying the rung it just
    priced moves `abilityCooldownSeconds` by exactly that. `abilityFocusPillParts` and
    `focusStepSecondsText` then draw it through the **speed dial**, so the same rung reads `2` at
    `gameSpeed` 1 and `1` at 2, exactly as the countdown beside it does; the Energy price does not
    move with the dial. At the floor the step reads 0 and the price reads `Infinity`, which is
    what takes the pill off the card.
12. **The log is written at the dial the purchase was made at** — `-1 Sec ... 11 Sec` for a
    purchase made at 2x where the same purchase at 1x logs `-2 Sec ... 22 Sec`. The step is read
    **before** the investment is written, so the rung that lands *on* the floor still reports the
    beat it bought rather than pricing a rung that no longer exists.

## Power Card Checks

`tests/cards.test.js` and `tests/defense.test.js`. The checks are the acceptance list in
[10-power-cards.md](./10-power-cards.md#acceptance); the ones worth naming here are the three a
careless implementation passes by accident:

1. **The offer is state.** Roll an offer, save, load, re-render — the same three ids. Only a paid
   re-roll changes them. A test that only reads the offer once cannot catch a render-time roll.
2. **A Defense layer's clock starts on use, not on cast.** Lay Defend 6 on an empty land, run several wave
   intervals, then bring invaders in: the Defense must still be there and must lapse one interval
   after *that* moment. Assert both halves — Defense that never expires passes the first half.
   And a *second* cast landing on a land whose first is already lapsing must not die with it:
   the layers carry their own clocks, and the attack draws on the oldest first.
3. **Removal cannot rescue.** Bring `round.blight` to `threshold - 1`, let a tick take it to the
   threshold, and confirm the round has ended even though a removal was available in the same
   tick.
4. **The Shore Holds docks a lapsing layer by what it stood against, never by what leaked.**
   This is the check that separates a strong row from an infinite one: a layer covering its land
   entirely lets nothing through, so a dock measured on the leak would never charge a fully
   denying layer anything. Assert both halves — Defend 6 against a 1-attack land comes out of
   its wave as Defend 5, *and* Defend 6 against a fully denied 2-attack land is still docked 2.
   A test that only asserts the refund passes with a rule that never charges at all.
5. **The row does not change what safety means.** *No land is ever permanently safe* still
   holds, and holds for the same reason: every layer is still spent, only more slowly. A layer
   meeting an attack as big as itself is gone whole, and a bank is worth what it meets rather
   than what it cost — Defend banked through the quiet waves and spent at depth buys exactly
   what casting it at depth would have. Assert the equality, not just the refund.
6. **It cannot rescue the round that bought it.** Bought mid-round, `shoreHoldsActive` stays
   false until the next round starts, because it reads the round's upgrade snapshot. Assert the
   Defense standing at the moment of purchase still spends under the old rule.

Use `setRng` for every draw assertion; nothing here should be tested against a distribution.

## Save and Migration Checks

1. Save and reload preserve `meta`, `upgrades.purchased`, round state, board state, and any
   pending ability target.
2. Save and reload resume a running round exactly as saved, crediting no elapsed wall-clock
   time toward the wave timer or ability cooldowns.
3. Any save that is not the current `schemaVersion` loads via the hard-reset migration path,
   starts `meta.fear` at 0, and logs a notice explaining the reset.
4. Invalid `round.status` values normalize to `running` instead of corrupting the UI.
5. An unknown `pendingAbilityTarget` id normalizes to `null`.
6. An exported file re-imports as the run that wrote it: board, upgrades, Fear, language and
   log, with German text intact through the encoding.
7. An imported file gets no offline credit for the time it spent on disk, exactly as a stored
   save gets none for a closed tab.
8. A file whose contents no longer match its checksum is refused with reason `checksum`; junk,
   truncation, a missing magic word and a bare JSON save are refused with reason `format`.
   No refusal alters the run in progress.
9. A file from an older `schemaVersion` imports as `reset`, naming the version it came from, so
   the UI can ask before starting a fresh game rather than silently doing so.
10. A save with no `ui.autoCast` at all loads with all five automations **on**. Absent means
    "this save predates the field", never "the player turned it off".
11. `ui.autoCast` is rebuilt from the registry rather than merged over it: a key naming an
    ability the build does not carry is dropped, a `false` for a known id survives, and the
    loaded map holds exactly the registry's five ids.
12. A migration reset leaves the fresh state's five `ui.autoCast` defaults standing. Unlike the
    language beside it, the preference is not carried through — the reset takes every purchase
    with it, so no switch would exist to carry one for.

### Older save files keep working

Checks 1-12 above all run a save the current engine wrote. These run one an *earlier build*
wrote — `tests/fixtures/save-5.0.0-pre-autocast.js`, captured rather than generated, from
before the auto-cast toggle existed. The rule they enforce is in
[03-state-contract.md](./03-state-contract.md#older-save-files-keep-working).

13. A save from an earlier build of the current `schemaVersion` loads with `reset: false`. It
    is not wiped, and it comes back stamped as the current version.
14. It keeps what the player earned: `meta.fear` and `meta.bestWaveReached` both survive.
15. It keeps every purchase, including a laddered tier, and the round's frozen `upgradeTiers`
    snapshot agrees with `upgrades.purchased`.
15b. Its **generated Fear counts what it already spent**. The fixture predates the ledger, so
    the figure is rebuilt on load: its five purchases priced off the catalogue are `spent`, and
    `meta.fear` plus that is `generated`. Read off the bank alone, a save that had been shopping
    would arrive at the Reclaim button short by everything it had bought.
16. It keeps the preferences it carries — language, auto-proceed, auto-start-round.
17. **Every `ui` field added since the file was written loads at its fresh default.** Asserted
    against `createInitialState()`'s own keys rather than a list, so the check covers the next
    field the moment that function writes it and needs no editing to do so.
18. In particular, the five `ui.autoCast` toggles all load **on** for a file that predates them.
19. The loaded save is **playable**, not merely loadable: it starts a round, resolves a wave,
    and stays running. A save that comes back in a shape `tick` throws on is not compatible,
    and check 13 alone would not notice.
20. It survives the disk path the player actually uses: exported and re-imported, it is still
    not reset and the Fear is still there.
21. A save from a **genuinely** older schema still resets, and still names the version it came
    from. Compatibility is not "never reset" but "reset only when the shape really changed",
    and a suite proving only the first half would pass on an engine that had stopped resetting
    anything at all.

## UI Checks

Checks 3, 6 and 7 are asserted by `tests/ui.test.js`, along with the click path that puts a
land under a legal target in the first place — arm, dim, refuse, cast, cancel. The rest of this
list is still read by eye: it is about what a person can see, which is the one thing a headless
assertion is bad at.

1. The Blight meter, wave timer, and Dahan strike timer are visible without opening any panel,
   at all times while a round is running.
2. Every ability's state (locked with its price, ready, on cooldown with remaining time, or
   armed) is visible without hovering.
2b. The Energy purse is visible in the ability panel, and a locked ability reads as
   affordable or not without the player comparing two numbers by hand.
3. A land under a legal ability target renders distinctly from a land that isn't.
4. The shop is on screen throughout, and turns over to the between-round summary the instant
   `round.status` becomes `ended`, with no extra acknowledge-the-loss click required.
5. Defeat feedback appears briefly and then disappears.
6. Values that change every second (wave timer, strike timer, cooldowns, Blight) patch in
   place without rebuilding the board.
7. The per-land bars are excluded from the board's rebuild signature, so they patch in place
   every tick rather than rebuilding the board ten times a second.
8. The board always shows eight lands, three of them coastal, two per terrain (unchanged
   from the turn-based build; see [09-island-board.md](./09-island-board.md)).
9. Every countdown on the page is shown in real seconds at the speed actually being applied, so
   two clocks that run together read as one — including through a fast-forwarded opening, where
   that is `FAST_FORWARD_SPEED` rather than the dial.
10. A stopped clock says which of the two things stopped it, and the call button is live
    exactly when the gate holds.
11. A clock running faster than the dial says so too: the wave tile names the fast-forward
    rather than showing a countdown nobody can read, the dial keeps its own button lit, and both
    fall back to the pause and the gate when either of those holds instead.
12. A tutorial step holding the clock reads on the wave tile exactly as `0x` does, and the
    coach card is what names the reason in words. The spotlight cuts a hole around the step's
    anchor and the control inside it stays clickable.

## Tutorial Checks

`tests/tutorial.test.js` — the machine is pure state, so all of it runs headless.

1. A fresh game opens in **English** on the `language` step: the toggle is the one control the
   card leaves live, the card names that button, and pressing it rewrites the card in place
   rather than dropping it. `tutorialHoldsClock` is **false** there — the wave gate is already
   holding the opening, and the tutorial must not claim credit for a stop it did not cause.
2. Advancing through the twenty-one script steps in order retires each id exactly once — which
   means the walk has to lose a round to reach the shop phase at the end of it.
3. `tick()` credits **zero** game seconds while a holding step is on screen, at every dial
   position, and the hold outranks a fast-forwarded opening.
4. Releasing the hold resumes the round with the board it froze — no wave resolved, no Blight
   gained, no fraction accrued, no cooldown ticked — and the fight picks up from exactly there.
5. The one step whose subject is a countdown (`strike`) is read in two halves off one card. It
   opens **holding** the clock, spends no part of the axe bar, and points at the speed dial;
   `releaseTutorialHold` — which every other step refuses, and which `ui.js` calls for a chosen
   speed above zero, `0x` being the clock staying stopped rather than a hand-over — hands the
   clock back and the strike landing is what retires it. Its rings are the axe bar and the land
   in both halves, the dial joining them only while the press is outstanding, and the scroll
   following the sentence from the one to the other.
5a. `pause` keeps its Next button and refuses it until time is actually stopped, whether the
   player pressed `0x` or the grace stopped it for them; the card stays up to be finished after.
5b. A holding step parks the dial on `0x` and hands back what it borrowed the moment nothing is
   holding. A press of the dial cancels the debt, and a brake the player pressed under a card
   that allows the dial is not undone ([11-tutorial.md](./11-tutorial.md#the-dial)).
5c. Replay sets the round back to its opening — clock at zero, no wave resolved, gate held, dial
   at `DEFAULT_GAME_SPEED`, nothing parked — and leaves **every** script step unseen.
6. A step the script has moved past never comes back: once anything later in its phase has
   been retired it is offered no more, whether it ever got to speak or not.
7. A step whose subject the board is not carrying yet holds the queue behind it and speaks the
   moment the board can carry it. While it waits, `tutorialWaitingOn` names it and
   `tutorialCard` answers with the **waiting card**: gated, holding no clock, no Next and no
   number in the count, allowing the wave button, the dial and the lands but never the ability
   bar.
   **And it names whichever thing is in the way, the dial included.** With the gate holding it
   asks for the wave button by that button's own label; with the dial on `0x` — where the
   player is left by `pause`, having been asked for exactly that press — it asks for the dial
   and rings it; with the waves already running it asks for nothing and points at the board.
   Pointing only at the wave button deadlocked the tutorial outright, because a stopped clock
   never arms it ([11-tutorial.md](./11-tutorial.md#the-waiting-card)).
7a. The card about the sweep gets its peek **with the wave standing due**, which is the state
   it is always reached in: both of round one's clocks are spent by the same tick, so the wrap
   the strike step waits for lands on the very second the wave comes due, and every card
   between there and here holds the clock. With the gate shut the card claims no hold, names
   the wave button and leaves it live, and nothing moves; the press is what starts the peek,
   which then runs `TUTORIAL_COOLDOWN_PEEK_SECONDS` and no more. Handed back onto a shut gate
   it bought nothing at all — a dial reading `1x` above an island standing still
   ([11-tutorial.md](./11-tutorial.md#the-script)).
7b. **Both round-one walks press only what the card in front of them leaves live**, which is
   what makes them a proof about the screen rather than about the engine. Pressing the wave
   button unconditionally is what hid 7a.
8. The cast step waits for a bar it can actually be answered from. With every unlocked ability
   cooling, `castableAbilityId` is `null`, the card does not pin, and nothing holds the clock
   the cooldowns have to run out on — the deadlock it would otherwise sit in forever, since the
   card only retires on a fresh cast and its own hold stops the cooldowns.
9. Both rules are phase-scoped: a round ending early retires the shop's steps and leaves
   every unseen step of the fight standing for the next round.
10. The shipped first round, played end to end the way it ships, shows every card of the
    fight in order and loses none of them — the check that the opening board, which clears
    its own landing party and can seed nothing reachable on wave 1, is survivable by the
    script rather than fatal to four of its cards.
11. A pinned step survives its own `when` going false underneath it — a card is never yanked
    mid-sentence — but not its phase's end: in the shop the fight's steps stand aside for the
    shop phase, none of which holds a clock. `next_round` is the exception the pin makes room
    for: it is retired by the round starting, which is the same event that ends its phase.
12. A script card names what it leaves clickable; a deferred beat gates nothing and names
    nothing — and neither does `play_on`, the one script step that opts out of the gate. That
    card holds no clock, names the wave button, and time really does run underneath it. The
    last card of all, `next_round`, rings the button alone and leaves `upgradeList` live, so
    the shelf the card before it explained can still be spent from.
13. `dismissTutorial` silences the deferred beats as well as the script, and `restartTutorial`
    clears both without starting a round.
14. Every step id has a non-empty `title` and `body` in **both** languages — the waiting card
    included, which is in neither registry and so has to be named by the check itself, and the
    extra bodies with it (`pause.bodyStopped`, all three of `cooldown`'s, and the wait's
    `bodyWave` and `bodyPaused`) — and every anchor a step names, of however many, is a
    semantic name rather than a selector, as is every allowance.
15. A save round-trips `tutorial` intact and resumes on the same card. A save with no
    `tutorial` key loads to the agreed default: taught from step one if it has never finished
    a round, the whole script already retired if it has, and the deferred beats live either
    way.
16. **The opening costs one press, not two.** `call_wave` is retired by the clock actually
    starting — on the shipped manual gate the first press costs no wave, it merely lets time
    begin — and `pause` takes over from it over a board that is genuinely running.
17. **`pause` is answered by `0x`, and answers itself for a player who ignores it.** Pressing
    `0x` retires it; leaving the dial alone stops the clock with `TUTORIAL_PAUSE_GRACE_SECONDS`
    still on the wave countdown, so the lesson never costs the wave. Either way the dial keeps
    reading the player's own choice and the cards after it are read on a still board — and the
    card stops asking for `0x` once time is down, naming Next instead.
18. **The track is taught twice over, once on each surface**: `track` rings the Build/Discover
    strip alone rather than the escalation ladder sharing its panel, and `track_map` follows it
    onto the board where the same forecast is already drawn as outlines.
19. **The cast card names a targetless ability** — one press and no land to pick — and
    `cooldown` then hands the clock back for `TUTORIAL_COOLDOWN_PEEK_SECONDS` so the sweep is
    seen moving, freezes it again, and stays up to be read.

## Current Validation Status

**777 automated checks.** Coverage by file:

| File | Covers |
| --- | --- |
| `tests/modules.test.js` | That `index.html` and `tests.html` load the same engine files in the same order |
| `tests/board.test.js` | Board invariants and adjacency (09) |
| `tests/setup.test.js` | Round setup, upgrade baseline, round reset |
| `tests/wave.test.js` | Wave timing, Build, Discover, track shift, the tick cap |
| `tests/pacing.test.js` | The speed dial and the wave gate (02 Pacing) |
| `tests/fastforward.test.js` | The fast-forwarded opening: the share, the speed, the gate, and that a hurried wave pays the same |
| `tests/playtest.test.js` | The redeem code and the playtest tools (06 Playtest Tools) |
| `tests/ladder.test.js` | The difficulty ladder as the waves climb, and the readout the track prints |
| `tests/automation.test.js` | The bought automations, their target picks, and the auto-cast toggle |
| `tests/combat.test.js` | Blight and casualty rates, concentration, the Dahan strike |
| `tests/blight.test.js` | Blight accrual, the per-land tally, round end |
| `tests/ability.test.js` | Cooldowns, arming, cancelling, each ability's effect |
| `tests/shop.test.js` | Fear persistence, purchases, tiers, next round |
| `tests/fear.test.js` | The three Fear ladders, the locale tables, the gate |
| `tests/haste.test.js` | The Dahan Remember: the Fear pool and the strike clock |
| `tests/focus.test.js` | Focus: the reduction curve, cost anchoring, the gate, save round-trip |
| `tests/ascension.test.js` | The Presence layer, the two-key rule, the Presence catalogue |
| `tests/save.test.js` | Round-trip, no offline credit, migration, normalization, export/import |
| `tests/compat.test.js` | A save from an earlier build still loads, still plays, still imports |
| `tests/cards.test.js` | The power card pool, the drip, the offer, the hand and the cast step machine |
| `tests/autobuy.test.js` | The auto-buy resolver and its Focus rung |
| `tests/defense.test.js` | Defense: what it absorbs, when each layer lapses, in what order, and what The Shore Holds gives back |
| `tests/landstate.test.js` | Land state precedence (06) |
| `tests/tutorial.test.js` | The tutorial: the clock hold and its hand-over, the step triggers and the wait, Skip and Replay, persistence (11) |
| `tests/ui.test.js` | The view's click wiring: arm, dim, illegal click, legal click, cancel, and that the land bars patch in place (06). **Browser only** |

`tests/compat.test.js` is the only suite that reads a fixture rather than building its state
from the engine. `tests/fixtures/` holds that one file; it is not scanned by either runner, so
the browser harness loads it by an explicit `<script>` tag ahead of the suite that reads it.

`tests/ui.test.js` is the only suite that is not engine-only, and the only one that does not
run under node. It is loaded from `tests.html` behind `tests/uistage.js`, which creates the
elements `ui.js` asks the document for, swaps `localStorage` for an in-memory stand-in so no
run of the suite can read or overwrite the player's save, and holds off the view's own 100ms
clock so nothing writes to the board a check is arranging. What it asserts is the wiring —
which handler is on which element and what a click does to state — never the layout, which is
`index.html`'s and is still verified by eye.

The real page cannot be driven here instead: a `file://` document gets an opaque origin, so an
iframe's `contentDocument` reads null and `fetch`/XHR are refused. Copying `index.html`'s
markup into `tests.html` was the other option and is the one this project already learned not
to take — the layout fixture carried a duplicate once and it went stale the first time the
layout moved, which is why `vis.js` paints over the real page instead.

Not automated, and verified by hand instead:

- Rendering itself — that the island draws, that chips sit on their lands, that colours are
  tellable apart. Screenshots via headless Edge, not assertions.
- The targeting wiring **is automated now** — `tests/ui.test.js`, over the stage described
  above: arm, the dim, an illegal click refused, a legal click cast, the cancel, the keyboard
  path, and the selection the cancel gives back. Each of those was checked by breaking the
  handler it names and confirming the check fails; the one guard that survives its own removal
  is ui.js's legality test before `resolveAbilityTarget`, because the engine refuses an illegal
  target as well.
- The rest of the click wiring is still by hand, driven in a headless browser and not kept:
  for the pacing controls, the gate at a fresh game, the call, each speed button, the auto
  toggle, and the labels in both languages; for export/import, the download the button
  produces, that same file fed back through the picker, a declined confirm leaving the run
  untouched, and an edited file and a junk file each refused with their own message. The stage
  could carry these too — nothing about them is harder than targeting was.
- The auto-cast switch on the card, for the same reason. Driven in headless Edge over the
  `?vis` fixture with two automations owned and one of them off: the three card shapes render
  as specified, the switch reads its state from `ui.autoCast` rather than from the markup, a
  click on it writes through to the state, and with `?vis&ended` the cast buttons go disabled
  while the switches stay live.
- The card's own cast surface, for the same reason: a click on the foot of a card with one —
  the tier row, the empty space beside a price — casts the ability, and the same click on a
  cooling card, a card in an ended round, or a locked card casts nothing.
- The three auto switches rendering as one control, for the same reason: the wave and
  auto-cast tracks measure the same, the round one measures half again as much and stands at
  the round button's own height, and all three paint the same in both settings — in both
  languages, since the round label's line break comes out of the locale. Checked by paint
  rather than by computed style — a headless run advances no frame clock, so a transitioned
  property read after a click still reports the value it is transitioning *from*, and both
  colour and knob position on this switch are transitioned.
- The tutorial's coach card and spotlight, for the same reason. Driven in a headless browser
  over a temporary probe page that seeded a fought-over board and pinned a chosen step: the
  spotlight cutting a hole around a land, a HUD tile, the ability bar and the shop panel in
  turn; the card placing itself below, above or beside its anchor without landing on it; the
  wave tile reading `Pause` under a holding step and the card carrying the reason in words; and
  a step that waits for a cast showing its waiting mark in place of a Next button. The engine
  half of all of that is asserted in `tests/tutorial.test.js`.
- The Dahan strike bar on the chip, for the same reason. Driven in headless Edge over `?vis`:
  the bar present exactly on the lands holding Dahan **and** invaders and absent on both
  one-sided cases, the per-frame patch writing the fixture's fraction, and the axe-plus-track
  row fitting land 4 — the narrowest chip — on one line.

## Acceptance

- A contributor can verify every shipped round-loop mechanic from this file. ✓
- The tests reflect the round-based design, not the retired turn-based prototype. ✓
- New mechanic work should extend this checklist before expanding scope.
