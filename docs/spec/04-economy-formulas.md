# 04 Economy and Formulas

## Intent

Document the numeric rules and constants for the round-based redesign.

## Rules

- Every number in this file maps to a named constant or formula in `engine/`, most of them in `engine/constants.js`.
- Numbers marked placeholder are a first pass for internal consistency, not a balancing
  decision. The loop is now playable, so they are due — see
  [index.md](./index.md#known-balance-problems).

## Implemented Constants

```txt
VERSION = 4.0.0
TIME_SCALE = 2                         (real seconds per beat)
WAVE_INTERVAL_SECONDS = 10 * TIME_SCALE  = 20
BLIGHT_THRESHOLD_BASE = 10             (placeholder)
BLIGHT_PER_DAMAGE_SECOND = 0.02 / TIME_SCALE  = 0.01
DAHAN_LOSS_PER_DAMAGE_SECOND = 0.05 / TIME_SCALE  = 0.025  (under playtest)
BLIGHT_FLOOR_FRACTION = 0.25             (anti-stacking, under playtest)
DAHAN_CONCENTRATION_CAP = 2              (anti-stacking, under playtest)
DAHAN_ATTACK_INTERVAL_SECONDS = 10 * TIME_SCALE  = 20  (placeholder)
DAHAN_ATTACK_DAMAGE = 1                (placeholder; 2 once the strength is claimed)
DAHAN_PER_ROUND_START_BASE = 6
DAHAN_MAX_SPREAD = 2
DEFEAT_FX_MS = 1200
CARD_FX_MS = 2600                      (the card reveal, on its own longer clock)
MAX_TICK_SECONDS = 5 * TIME_SCALE  = 10
ASCENSION_UNLOCK_PRESENCE = 5          (what a Reclaim must pay before it is offered)
PRESENCE_FEAR_DIVISOR = 100            (placeholder, and the least measured number here)
```

Power cards add the block below. Every figure in it is a first pass and none has been played
against — see [10-power-cards.md](./10-power-cards.md) for what each one buys and the
arithmetic behind it.

```txt
POWER_CARD_DRAW_BASE_COST     = 10       Presence, first draw
POWER_CARD_DRAW_GROWTH        = 1.6      the shop's own curve, reused
POWER_CARD_REROLL_DIVISOR     = 4        a re-roll is a quarter of the draw it re-rolls
POWER_CARD_DRAW_FIRST_WAVE    = 25       the round's first card
POWER_CARD_DRAW_INTERVAL_BASE = 20       waves between draws at tier 0, 10 at tier 10
POWER_CARD_REDRAW_BASE_ENERGY = 10       x the round's draw number: 10, 20, 30
DEFENSE_DURATION_SECONDS      = WAVE_INTERVAL_SECONDS   (per layer, from its first use, not from cast)
```

## Beats and TIME_SCALE

Every duration in the game is authored in **beats** and rendered in seconds by one dial. A
beat is the design's own unit of time; `TIME_SCALE` says how many real seconds one costs.
Durations are `beats * TIME_SCALE`, per-second rates are `beatRate / TIME_SCALE`, and the
cooldown of every ability in [07](./07-content-registry.md) is written the same way.

Turning the dial changes how much real time the player has to read a board and answer it, and
changes nothing else. A wave still costs one wave interval; an ability still fires the same
number of times inside one; a land under the same damage still takes the same number of waves
to Blight. The guarantee is not empirical but arithmetic: the fight only ever spends
damage-seconds, and a doubled clock against a halved rate is the same product at every instant
of the round, not merely at its end. `TIME_SCALE` was raised from 1 to 2 for reaction time
alone, and no balance figure was touched with it.

The player has a dial of their own (`ui.gameSpeed`, see
[02-core-loop.md](./02-core-loop.md#pacing)), and it is deliberately *not* a second copy of
these constants: the engine keeps thinking in the seconds it was authored in, and the setting
becomes one multiplier on `dt` — game seconds per real second, `0` while paused. Nothing
downstream of `tick` knows the difference, which is what makes the guarantee above hold for
the player's dial exactly as it holds for this one. Only the display converts back: a
countdown is drawn in real seconds, or two clocks that run together would stop reading as
one.

Verified rather than assumed: an unattended round traced at scale 1 and at scale 2, sampled
every beat, is identical at every mark — same waves, same Blight, same board, same Fear, same
ending beat — as long as both are stepped the same number of times per beat.

The one real difference is **resolution**, and it is not a rate. `ui.js` ticks on a fixed
100 ms interval, so at scale 2 a beat is integrated in twenty steps instead of ten. That is
strictly closer to the continuous fight this document specifies, but the round is knife-edged
in places — a casualty landing just before rather than just after a Dahan strike changes what
that strike can kill — so an individual round can still come out a wave longer or shorter than
the same seed did at scale 1. Stepping scale 1 twice as often reproduces the scale 2 round
exactly, which is what identifies the effect as the tick rate rather than the dial. It sits
well inside the spread the terrain draw already produces.

Two consequences worth stating, because both are easy to break:

- **Every constant above is real seconds.** Nothing may scale a duration a second time on its
  way to the screen — the HUD prints `waveTimerRemaining` as it stands.
- **Retune against the beat, not the second.** `BLIGHT_PER_DAMAGE_SECOND` reads 0.01 today
  but the tuned figure is 0.02 a beat; a rebalance moves the numerator and leaves the divisor
  alone. The prose in this document counts in beats for that reason.

`DEFEAT_FX_MS` is deliberately outside the dial. It is measured against how fast an eye
catches a highlight, which no change of game pace moves.

`CARD_FX_MS` is outside it for the same reason and is more than twice as long, because it is
measured against something else: the defeat and Blight marks flag a number that moved, while the
card reveal carries a name, an effect and a cooldown the player is meant to *read* before
deciding whether to keep the card. It is a separate constant rather than a stretched
`DEFEAT_FX_MS` — sharing one would have lengthened every defeat chip to suit a card.

`DAHAN_ATTACK_INTERVAL_SECONDS` equals `WAVE_INTERVAL_SECONDS` today by choice, not by
derivation, so that round one reads as a single rhythm. They are separate constants and the
shop is expected to move one of them; nothing may re-couple them.

`MAX_TICK_SECONDS` caps how much elapsed time a single tick may credit toward wave and
ability cooldown timers: it
has to stay above the roughly one-second throttle browsers apply to background tabs, while
preventing a large jump after the machine sleeps.

## Unit Stats

```txt
Explorer: health 1, damage 1
Town: health 2, damage 2
City: health 3, damage 3
Dahan: health 2, damage 2
```

The numbers are unchanged from the turn-based build, but `damage` now means **damage per
second**, not damage per Ravage. `health` still governs invaders only; Dahan die to the
casualty bar below, so their 2 health appears in no formula.

A unit's `damage` is a rate and is *not* scaled by `TIME_SCALE`. It is also the unit's power,
which is what a defeat pays in Fear and Energy, so scaling it would move the economy. The two
damage-second constants carry the whole of the scaling instead — see below.

Those are the numbers a unit *ships* with. What it fights with is read through `unitStats`,
which adds the two repeating rungs of the difficulty ladder — invader damage from wave 100,
invader health from wave 110, each +1 again every 20 waves after. The rungs are keyed to
`round.wavesResolved`, so they are per round like the rest of the ladder, and Dahan never ride
them. Because power is read off `damage`, a damage rung raises what an invader is worth in the
same stroke as what it threatens; a health rung does not, which is why removal outprices damage
in the shop. The full rung table lives above `EXPLORE_UNRESTRICTED_FROM_WAVE` in `engine/constants.js`,
and the track panel prints it — see [06-ui-contract.md](./06-ui-contract.md).

## The Damage-Second

The whole fight runs on one currency. One point of damage sustained for one second is a
**damage-second**. 50 damage-*beats* buy one Blight; 20 buy one Dahan casualty. At
`TIME_SCALE = 2` that is 100 and 40 damage-seconds, which is the same purchase read on a
slower stopwatch.

The two rates were equal at 0.02 a beat in the first cut — one clock, read two ways — but
Dahan outlasted the pressure that was supposed to grind them down, so the casualty rate is
raised to 0.05 a beat and under playtest. Blight stays at 0.02 a beat. If the casualty clock
settles somewhere else, only this constant moves; nothing is derived from the two being equal.

## Wave Timing

```txt
step = min(MAX_TICK_SECONDS, dt * effectiveGameSpeed)          (0 while paused)

waveTimerRemaining -= step, each tick
when waveTimerRemaining <= 0:
    when the wave proceeds unattended:
        resolve one wave (Build, Discover, track shift)
        waveTimerRemaining += WAVE_INTERVAL_SECONDS     (the overshoot is carried)
    otherwise:
        waveTimerRemaining = 0                          (the overshoot is dropped)
        awaitingWave = true, and no clock advances until the player calls the wave
```

The interval itself is not a player control: nothing shortens it and nothing pulls a wave
forward. What the player sets is how fast its seconds are handed out, and whether the round
carries on past the end of one — see [02-core-loop.md](./02-core-loop.md#pacing). The timer
runs whenever the round is `running` and no gate is held, and it deals no damage.

### The speed applied, and the waves that proceed unattended

Two of the three pacing controls reach this loop, and both do it through one function each so
that nothing downstream of the tick knows either exists.

```txt
fastForwardWaves   = floor(meta.bestWaveReached * FAST_FORWARD_SHARE_PER_TIER[tier - 1])
                     0 when tier(presence_deep_water_comes) is 0

FAST_FORWARD_SHARE_PER_TIER = [0.10, 0.15, 0.20]        -> 3 / 4 / 5 Presence a rung
FAST_FORWARD_SPEED          = 50

fastForwardActive  = round.status == "running" and round.wavesResolved < fastForwardWaves

effectiveGameSpeed = 0                                  when ui.gameSpeed is 0
                     max(ui.gameSpeed, FAST_FORWARD_SPEED)   when fastForwardActive
                     ui.gameSpeed                       otherwise

waveProceedsUnattended = ui.autoProceed or fastForwardActive
```

Every rounding here is **down**, and only `fastForwardWaves` rounds at all: an all-time record
of 87 fast-forwards 8 waves at the first rung, 13 at the second and 17 at the third. A record
under 10 fast-forwards nothing at any rung, which is every game before its first round ends.

`<` and not `<=` in `fastForwardActive`: the count is waves *resolved*, so at a cap of 8 it is
true while waves 1 through 8 resolve and false the instant the eighth is behind. `meta.
bestWaveReached` only moves in `endRound`, so the cap cannot change under a round that is
running and the figure is read live rather than frozen into the round snapshot.

The `max` in `effectiveGameSpeed` rather than a bare assignment is for the playtest dial alone:
8x is already below 50x, but a playtest speed raised past it later must not be quietly slowed
down by a comfort purchase. `0x` is checked first and unconditionally — the player saying that
nothing moves outranks the purchase.

`waveProceedsUnattended` is what the gate reads, and `ui.autoProceed` is deliberately left as a
pure record of the player's toggle: a fast-forward releases the gate without the switch on
screen ever claiming to have been flipped. See
[02-core-loop.md](./02-core-loop.md#pacing).

## Blight Formula

Continuous, per land, every tick. No terrain is selected and no phase is involved.

Power cards add one term in front of this: a land carrying **Defense** has its
`gross` reduced by the Defense before any of the below runs, and Defense covering the whole of
`gross` zeroes the land outright — the one exception to `BLIGHT_FLOOR_FRACTION` there is.
See [10-power-cards.md](./10-power-cards.md#defense).

```txt
gross           = explorers*1 + towns*2 + cities*3
defence         = dahanCount * 2
held            = gross > 0 and defence >= gross
net             = max(gross - defence, gross * BLIGHT_FLOOR_FRACTION)

blightProgress[land] += net * BLIGHT_PER_DAMAGE_SECOND * dt

while blightProgress[land] >= 1:
    blightProgress[land] -= 1              # carries the remainder, never resets to 0
    round.blight += 1
    round.blightByLand[land] += 1

round.blight = min(round.blight, round.blightThreshold)
if round.blight >= round.blightThreshold:
    round ends
```

Worked examples, per beat, so they hold at any `TIME_SCALE`. Seconds are the beat column
times the dial; at 2 an undefended land of one of each blights every 16.7s.

```txt
1 explorer + 1 town + 1 city, 0 Dahan   6.0 net   12.0% / beat   1 Blight every  8.3 beats
1 explorer + 1 town + 1 city, 2 Dahan   2.0 net    4.0% / beat   1 Blight every 25.0 beats
1 explorer + 1 town + 1 city, 4 Dahan   1.5 net    3.0% / beat   held, 1 every 33.3 beats
1 city, 2 Dahan                         0.75 net   1.5% / beat   held, 1 every 66.7 beats
```

Blight never decreases in this slice, and it never stops. `BLIGHT_FLOOR_FRACTION` is the
share of gross damage no amount of defence can cancel: a land whose Dahan out-defend its
invaders is `held`, which means it seeps rather than sits at zero. Defence buys time, never
immunity — a stack parked on a land is a delaying tactic that has to be paid for again.

The floor scales with gross, not with a flat number, so a bigger stack parked on a bigger
threat does not make the threat go away. `held` is its own flag rather than a `net == 0`
test, because `net` is never 0 while invaders stand there.

## Dahan Casualty Formula

Also continuous, also per land, on the same clock.

```txt
concentration = min(dahanCount, DAHAN_CONCENTRATION_CAP)
dahanProgress[land] += (gross / concentration) * DAHAN_LOSS_PER_DAMAGE_SECOND * dt

while dahanProgress[land] >= 1 and dahanCount > 0:
    dahanProgress[land] -= 1
    dahanCount -= 1

if dahanCount == 0: dahanProgress[land] = 0
```

Three things to notice, all deliberate:

- The numerator is **gross**, not net. Dahan absorbing damage on the island's behalf are
  still being hit, so a land can be perfectly held for Blight and still be losing defenders.
- Dividing by the count **concentrates** the damage on the survivors. Two Dahan against 6
  damage take 3 each, so the first falls at 6.7s; the survivor then eats all 6 and falls at
  3.3s. Losing a defender both accelerates the Blight and shortens the next defender's life.
- The divisor is **capped**, so that spiral only runs downward. Past
  `DAHAN_CONCENTRATION_CAP` a stack's people fall at a fixed rate no matter how deep it is.

The cap is what keeps a stack's total lifetime linear in its size. Uncapped it was
`10 * D * (D+1) / gross` — quadratic, because every Dahan added slowed attrition for every
Dahan behind it. Stacked with the zero-Blight cliff the floor now removes, that made one
fortified land beat six defended ones outright, and made `rivers_bounty` the only ability
worth casting. At `gross = 6`:

```txt
              uncapped lifetime    capped (DAHAN_CONCENTRATION_CAP = 2)
2 Dahan            10.0s                      10.0s
4 Dahan            33.3s                      23.3s
6 Dahan            70.0s                      36.7s
```

## Dahan Strike Formula

```txt
dahanAttackRemaining -= dt, each tick
when dahanAttackRemaining <= 0:
    for each land holding both Dahan and invaders:
        pool = dahanCount * dahanAttackDamage(state)
        spend the pool 1 damage at a time on the highest tier present
        (cities, then towns, then explorers) until the pool or the invaders run out
    dahanAttackRemaining = roundDahanAttackInterval(state)
```

Defeated invaders award Fear through the normal defeat path. Partial damage carries per land
and per type, exactly as it did for the old counterattack.

### The interval, and the one thing that shortens it

```txt
haste            = min(DAHAN_HASTE_MAX, investedFear / DAHAN_HASTE_FEAR_FOR_FULL)
strikeInterval   = DAHAN_ATTACK_INTERVAL_SECONDS / (1 + haste)
```

`investedFear` is the tier of `dahan_remember` — *The Dahan Remember*, the shop's one pool
(see [The Fear pool](#the-fear-pool)). 10000 Fear fills it, 100 Fear buys 1%, and the cap is
100%: `20s → 10s` at the 1x speed dial, twice as many strikes in the same round.

`poolCeiling` is `DAHAN_HASTE_FEAR_FOR_FULL` until *The Dahan Find Their Strength* is claimed
and `DAHAN_STRENGTH_FEAR_FOR_FULL` after — see [The claim](#the-claim-the-dahan-find-their-strength)
below. The percentage divides by the ceiling **in play**, so a full second pool reads 100% and
not 200%, and `DAHAN_HASTE_MAX` keeps meaning what it says. This is the one row in the
catalogue whose `maxTier` moves, which is why `upgradeMaxTier` takes a state.

Haste **divides** rather than subtracting, for two reasons that are not arithmetic taste. The
percentage then means what it says — 100% haste is 100% more strikes, not "100% off" a
cooldown that would then be zero — and division composes. A second cooldown source multiplies
its divisor in beside this one without either knowing the other exists, and no combination of
them can reach zero. A subtractive rule would need a floor bolted on the moment a second
source arrived, and the floor would be the real rule while the percentages were decoration.

### The claim: The Dahan Find Their Strength

A full pool is the end of what Fear can buy on the strike clock. This is the one thing on the
other side of it, gated by the Presence row `presence_dahan_endure`, and claimable **once per
cycle**.

> **The gate is currently shut.** `presence_dahan_endure` carries `locked: true` and cannot be
> bought, so nothing below is reachable in normal play — see
> [05-progression.md](./05-progression.md#the-row-is-currently-locked). Every rule here is
> built, wired and tested; the row simply does not sell yet. The formulas stay in this document
> unchanged because re-opening the row is deleting one flag, not rebuilding a mechanic.

```txt
canClaim         = presenceOwned(presence_dahan_endure)
                   and not claimed
                   and round.status == "ended"
                   and tier(dahan_remember) >= DAHAN_HASTE_FEAR_FOR_FULL

on claim:        upgrades.dahanStrength = true
                 tier(dahan_remember)   = 0
                 poolCeiling            = DAHAN_STRENGTH_FEAR_FOR_FULL   (20000)
                 dahanAttackDamage      = DAHAN_STRENGTH_DAMAGE          (2)
```

**The arithmetic is the design.** Throughput per Dahan is

```txt
damagePerSecond = damage * (1 + haste) / DAHAN_ATTACK_INTERVAL_SECONDS
```

because haste divides the interval and damage multiplies what each strike spends. So the claim
trades a full pool's `1 × (1 + 1) = 2` for an empty pool's `2 × (1 + 0) = 2`: **the moment of
the claim is free**, and every Fear poured into the second pool is profit the first pool had no
room left to sell. `tests/haste.test.js` asserts that identity directly.

**That identity holds at one claim and nowhere else.** A second would trade `2 × 2 = 4` for
`3 × 1 = 3` — twenty thousand Fear spent to lose a quarter of the strike — because `+1` damage
is a doubling only while damage is 1. A third loses a third. If a follow-up is ever wanted, the
claim has to start **doubling** damage (2, 4, 8) rather than incrementing it, and the two
changes must land together. The one-claim cap is what stops the question being asked by
accident.

Three further consequences worth writing down:

- **Between rounds only.** The claim empties a row the running round has already snapshotted
  into `round.upgradeTiers` and doubles a divisor that round is still dividing by, so claiming
  mid-round would hand over double damage and take back half the haste in the same instant.
  `round.status == "ended"` removes the question rather than answering it — the same rule
  `canAscend` follows. The claim clears the finished round's snapshot entry with the pool.
- **The second pool is 20000 units at 1 Fear**, not 10000 at 2. A Fear stays a unit and the row
  stays the flat 1:1 sink its design rests on; what pays for that is the moving `maxTier`.
- **It is board power, so it is wiped by Reclaim.** `ascend` clears `upgrades.dahanStrength`
  beside `upgrades.purchased`. What survives is the Presence row that permits the claim. See
  [05-progression.md](./05-progression.md#what-presence-grants-and-what-it-gates).

The interval is read through `roundDahanAttackInterval`, which takes the tier from the round's
**upgrade snapshot** rather than from what is owned. Fear poured into the pool at 9/10 Blight
buys the *next* round a faster strike, never the one being lost — the same rule, by the same
mechanism, as every other row in the shop (see [Round Reset Formula](#round-reset-formula)).

## Fear Formula

Fear has two sources. Killing pays for what you clear; the wave pays for what you outlast.
Without the second, a round that holds its line perfectly and kills little would earn almost
nothing.

```txt
killFear = defeatedPower * FEAR_PER_POWER * (1 + tier(rising_dread) * 0.10) * presenceMult
waveFear = FEAR_PER_WAVE * (1 + tier(mounting_terror) * 0.10) * presenceMult

FEAR_PER_POWER = 1        defeatedPower = the unit's damage value, which rides
FEAR_PER_WAVE  = 1        the difficulty ladder: see Unit Stats
```

Every tenth wave pays a third source on top, if `high_water_mark` is owned:

```txt
milestone = wave * tier(high_water_mark) * 0.10 * (1 + tier(mounting_terror) * 0.10) * presenceMult
            ... on waves where wave % 10 == 0, and 0 otherwise
```

`mounting_terror` multiplies the milestone because the milestone *is* wave income. That is
what makes the two worth owning together: alone, `mounting_terror` multiplies a flat 1 per
wave and falls further behind kill income at every damage rung of the ladder; with the Mark it
multiplies the one number in the game that grows faster than the invaders do.

A run reaching wave `10m` collects `tier * m(m+1)/2` in milestones against `10m` in flat wave
Fear — **quadratic in depth against linear**. At tier 5 a run to wave 100 collects 275 from
milestones and 100 from waves.

### The endowment, and what it is worth against holding

```txt
ascensionStartFear = tier(presence_fear_remains) * ASCENSION_START_FEAR_PER_TIER

ASCENSION_START_FEAR_PER_TIER = 50
ASCENSION_START_FEAR_MAX_TIER = 10      -> 500 Fear at the top of the ladder
```

`ascend()` writes that figure into **both** `meta.fear` and `meta.cycleFearGranted`, and leaves
`meta.cycleFearGenerated` at 0. The playtest tally's identity therefore still holds on the first
tick of a new cycle: `generated + granted - spent = bank`, at `0 + 500 - 0 = 500`. See
[07-content-registry.md](./07-content-registry.md#the-row-that-endows-a-cycle) for the row
itself and for why the grant mints no Presence directly but does raise the payout indirectly.

**The break-even against simply holding the Presence.** This is the same test that deleted the
seven discount rows ([below](#these-rows-do-not-out-earn-holding-presence-and-are-not-meant-to)),
and the row is priced knowing it fails the test late:

```txt
buying a rung  = ASCENSION_START_FEAR_PER_TIER            = 50 Fear, once per cycle
holding a rung = 0.01 * cost * G                          = 1% of the cycle's generated Fear

buy wins  <=>  50 > 0.01 * 1 * G  <=>  G < 5000
```

Because the cost is **flat**, every rung shares that one break-even. Under a 5,000-Fear cycle
all ten rungs beat holding; well above it none of them do. There is no dominated tail and no
competitive tail either — the row is one threshold rather than a curve, and past that threshold
it is an accepted late-game sink.

That is a known consequence of the flat 50, not an oversight. The grant does not scale with
cycle size while `presenceMult` does, so the row's worth decays with every ascension. The
alternative considered and set aside was a grant reading a percentage of the cycle just
finished: with a grant of `p` percent, `G` cancels out of both sides and a rung costing `C`
beats holding exactly when `p > C` percent — which holds at any depth, giving a row that never
ages. **The lever if this is ever revisited is the 50**, or that change of shape; it is not the
price, which flat-1 already puts as low as a price can go.

### Presence multiplies too, and does not cap

```txt
presenceMult = 1 + meta.presence * PRESENCE_FEAR_BONUS_PER_POINT

PRESENCE_FEAR_BONUS_PER_POINT = 0.01   (1% Fear per unspent Presence)
```

Unlike the three ladders above, `presenceMult` is read live off `state.meta.presence`, not off
a round snapshot, and has no `FEAR_LADDER_MAX_TIER` to stop it. It applies to all three Fear
sources identically, which is why it is a separate factor rather than folded into the two
per-source ladder multipliers.

The three ladders were deliberately capped at tier 10 after an earlier, uncapped version of
this same shop stopped terminating (see [05-progression.md](./05-progression.md) on the Fear
ladder cap). Presence reopens that door on purpose: holding Presence instead of spending it is
meant to be a live trade-off, which requires the number sitting in the purse to actually be
worth something, growing without limit as long as it goes unspent. What keeps this from being
the same runaway problem the ladder cap fixed is not a ceiling on the bonus but a floor on the
spending side — the Presence shop needs enough to spend it on that leaving a stack unspent is a
real cost and not just a free multiplier no one has a reason to touch. At the two flat, one-off
unlocks the catalogue holds today, that floor does not exist yet: see [Presence prices, and why
they are not on this curve](#presence-prices-and-why-they-are-not-on-this-curve).

Because the ascension payout ([below](#the-ascension-payout)) is itself a function of generated
Fear, a larger `presenceMult` also means a larger Presence payout next cycle — Presence earned
compounds into Presence earned faster. The payout's square root keeps that compounding
sub-linear (doubling generated Fear only ever pays 1.41× the Presence), the same way it already
tempers the three ladders' own compounding; it does not undo it. A repeatable Presence sink is
what turns "unspent Presence" back into a choice instead of a number that only ever grows.
`presence_fear_remains` is the first of those — ten rungs at a flat 1 Presence — though the
next section is about how little of that floor a *flat* grant can actually build.

### Where the rounding happens

`round.fearEarned` accumulates as a **float** for the whole round. `meta.fear` — the only pool
the shop can spend — is a whole number, and `endRound` floors the round's total exactly once
on the way in. Down, never up: a part-earned Fear is not a Fear.

Flooring each award instead would round the ladders away to nothing. An explorer pays 1, and
`floor(1 * 1.1)` is 1, so the first four tiers of `rising_dread` would buy a number the player
watched not move. The bank is where fractions stop mattering, so it is where they are dropped.

Every readout goes through `formatFear`, which floors, so nothing ever displays a fraction —
including `round.fearEarned`, which is shown as the whole Fear it would bank.

### The two pools

Fear accumulates in `meta.fear`, which persists across rounds. One thing resets it, and only
one: ascension. `round.fearEarned` tracks the current round only and banks at round end.

All three ladders are read through `activeUpgradeTier`, not `upgradeTier` — they are read
every time Fear is earned, which makes them exactly the class the round snapshot exists for.
A tier bought mid-round is owned immediately and pays nothing until the next round starts.
See [02-core-loop.md](./02-core-loop.md#between-rounds).

## The Ascension Payout

```txt
presence = floor( sqrt( meta.cycleFearGenerated / PRESENCE_FEAR_DIVISOR ) )

PRESENCE_FEAR_DIVISOR = 100
```

| cycle Fear generated | 2,500 | 10,000 | 40,000 | 250,000 | 1,000,000 |
| --- | --- | --- | --- | --- | --- |
| Presence paid | 5 | 10 | 20 | 50 | 100 |

### The gap to the next Presence

```txt
gap = (presence + 1)^2 * PRESENCE_FEAR_DIVISOR - meta.cycleFearGenerated
```

`fearToNextPresence` inverts the payout exactly: the division comes before the root and the
floor only ever rounds down, so `(presence + 1)^2 * PRESENCE_FEAR_DIVISOR` is the smallest
generated total that pays one more. Generating the gap raises the payout by one; one Fear less
does not.

It exists because the payout figure alone cannot say how close the next rung is, and under the
root the rungs get further apart the whole way up: the first Presence wants 100 Fear, the
sixth 1,100, the twenty-first 4,100. That is the number the "should I Reclaim now?" decision
actually turns on, so the ascension panel prints it under the payout
([06-ui-contract.md](./06-ui-contract.md#required-screen-sections)). Like the payout it reads
`cycleFearGenerated`, so a round still in progress counts for neither.

### Why a square root

The root is the whole mechanism, and a linear payout would break the layer outright. At
`fear / 100` a cycle twice as long pays exactly twice as much, so waiting is never worse than
Reclaiming and the answer to "should I ascend now?" is *no, later*, forever — which is a
decision the player is asked to make and can only get wrong.

Under the root, doubling a cycle's Fear pays 1.41×. **Two short cycles beat one long one**,
which is what makes ascending early a real strategy rather than a mistake, and what stops the
optimal line from being a single cycle that never ends.

It also absorbs the compounding. The payout reads *banked* Fear, which the three Fear ladders
multiply — a maxed `rising_dread` and `mounting_terror` are +100% each on their half of the
income, and `high_water_mark` is quadratic in depth on top. A linear payout on top of that
would be quadratic-on-quadratic. The root pulls the whole thing back to something a fixed
Presence price list can stand in front of.

### What the input is, exactly

`meta.cycleFearGenerated` — the ledger described in
[03-state-contract.md](./03-state-contract.md), incremented in `endRound` by the same floored
figure that lands in `meta.fear`. Three things follow, all of them properties the
implementation must not lose:

- **Spending does not reduce it.** It counts income, not balance, so a player who spent
  everything and one who spent nothing get the same payout. There is no hoarding incentive,
  and the shop and the ascension panel never want opposite things from the player.
- **Granted Fear is not in it.** The playtest grant increments `cycleFearGranted` instead. The
  tools must not be a way of progressing, and keeping the two apart is what guarantees it —
  see [06-ui-contract.md](./06-ui-contract.md#playtest-tools).
- **A round in progress is not in it.** Fear enters the ledger at the bank, and ascension is
  offered only between rounds, so the question of a part-finished round never arises.

### No depth term, and the measurement that would change that

There is no wave term in the payout. Depth is already priced in: kill Fear rides the invader
damage ladder, and `high_water_mark` pays `tier * m(m+1)/2` over a run to wave `10m`, so a
deep cycle generates far more Fear than a shallow one without anyone having to say so twice.
Depth does not enter the design a second time: the unlock is priced in Presence, not waves, so
the only thing the layer ever asks of the player is the payout itself.

The risk that argument carries: if Fear *per real minute* is higher at wave 5 than at wave 50,
a player with `auto_start_round` maximises Presence by farming short rounds and never pushing.
Nobody has measured it. If it turns out that way the fix is to count only Fear banked past
some wave floor — not to add a depth multiplier back, which would pay for depth twice.

### One constant is a placeholder, and the other is derived from it

`ASCENSION_UNLOCK_PRESENCE = 5` is the figure `PRESENCE_FEAR_DIVISOR` was anchored to, used as
the gate: Reclaiming is offered from the moment it would pay what a first Reclaim was always
meant to pay. In generated Fear that is `5^2 * 100 = 2500`, but the constant is written in
Presence on purpose — retuning the divisor moves the Fear cost of the gate and leaves what the
player is promised alone.

`PRESENCE_FEAR_DIVISOR = 100` is a **guess**, anchored only to "a first Reclaim should pay
about 5". The pacing of the entire layer rides on it and no cycle has been played to read the
real figure. The measurement is one line in the playtest tally: play a cycle to the point where
a Reclaim feels earned, read `cycleFearGenerated`, and the divisor is that number over 25.

## Energy Formula

```txt
energyGain = defeatedPower * ENERGY_PER_POWER   ENERGY_PER_POWER = 1
defeatedPower = the unit's damage value: explorer 1, town 2, city 3
```

The same defeat pays both currencies, off the same power value: an explorer pays 1 Energy, a
town 2, a city 3. One scale rather than two, so a player who has learned what a city is worth
has learned it once.

Energy is whole-numbered where Fear is fractional — it is spent on flat integer prices, and a
purse reading `7.35` would be three decimal places of noise on a number nothing can use them
for. Only an invader defeat pays it: a Dahan casualty is a loss, not an income.

Energy accumulates in `resources.energy` and **dies with the round**. `startRound` resets the
purse, empties `round.purchasedAbilityIds`, and clears `round.abilityTiers`: everything bought
during a round is given back when the next one starts.

The purse resets to `upgrades.startingEnergy` rather than to zero — 0 until `headwaters` is
bought, and whatever its tier pays after that. Nothing else about the line moves: the Energy a
round *earned* is still gone, and every unlock it bought is still given back. What carries is
a figure the shop set before the round began, which is the same thing `dahan_reinforcement`
carries.

That is the sharp line between the two currencies. Fear carries and buys permanent upgrades,
only between rounds. Energy is earned inside a round, spent inside that round, and gone when
it ends. `headwaters` is the one place a Fear purchase pays out in Energy, and it pays only
into the opening — it can never top a round up once the round is running. See
[02-core-loop.md](./02-core-loop.md#energy).

## Ability Unlock Cost

Per ability, not one flat price:

```txt
innate_power    0 Energy    (opening hand)
boon_of_vigor   0 Energy    (opening hand)
rivers_bounty   5 Energy
flash_floods   10 Energy
wash_away      20 Energy
```

The three prices total 35, which is more than one early round's whole income — so which of
them a round can afford is its first real decision, and buying all three means a round that
lasted. `wash_away` is twice the Floods because what it buys outlives them: 2 damage
buys fewer bodies at every rung of the invader health ladder, and a drowning always buys one.
The active spirit opens with `startingAbilityIds` unlocked and the rest at these prices; see
[07-content-registry.md](./07-content-registry.md#spirits).

### Innate tiers

`innate_power` is the one ability that grows rather than being bought once. Its tiers are
whole records — cooldown, effect and text each — so a tier is a different ability standing in
the same slot rather than the previous one with a modifier:

```txt
tier 1   free       cooldown  8 beats   push 1 explorer/town
tier 2    40 Energy cooldown 15 beats   2 damage, then push up to 3 explorers/towns
tier 3   150 Energy cooldown 22 beats   2 damage to each invader in the land
```

Cooldowns rise with the tier deliberately. Throughput still improves at every step — tier 2 is
three pushes and 2 damage per 15 beats against tier 1's one push per 8 — so the longer wait buys a
bigger swing rather than taxing the upgrade. The gaps are even, 7 beats a rung: tier 3 pays for
the strongest effect in the kit with the longest wait, but not so long that owning it feels like
casting less often than the tier below. The tier is held in `round.abilityTiers` and, like
every other purchase, resets when the round does.

150 sits above a single round's baseline income (roughly 20-40 Energy), so it still leans on
round *length*, which is what `blight_resilience` buys — the third tier stays a late-progression
sight rather than a mid-round one, just no longer an effectively unreachable one.

## Ability Formulas

```txt
innate_power    see the tier table above     needs a land click
boon_of_vigor   cooldown 12 beats   +1 Energy
rivers_bounty   cooldown 15 beats   +1 Dahan to the land with the fewest Dahan and invaders if
                                    possible - the thinnest land outright when nothing is contested
flash_floods    cooldown 25 beats   1 damage in a clicked land, +1 more if that land is coastal
wash_away       cooldown 30 beats   push up to 3 explorers/towns out of a clicked land - or,
                                    from a coastal land, carry up to 2 of them out to sea,
                                    removing them from the island outright
```

`boon_of_vigor` and `rivers_bounty` resolve on the trigger itself. The other three take a land
click (`pendingAbilityTarget`).

### Applying damage

One rule, shared by every ability and by the Dahan strike: **damage kills if it can, and only
wounds when it cannot.**

```txt
while damage remains:
  if any unit can be killed outright by what is left:
      kill the toughest of them
        ties -> the higher tier (a wounded city at 2 HP before a fresh town at 2 HP)
        ties -> the lowest index
      subtract its remaining health and continue with the rest
  else:
      spend everything left on the strongest thing standing
        highest tier first, and within a tier the one already closest to falling
      stop
```

So 2 damage into a land of 4 explorers, 2 towns and 2 cities takes a town — not two explorers,
and not a scratch on a city. If one of those cities were already down to 2 health, the same 2
damage would take the city instead. 1 damage into that land takes an explorer.

The predecessor rule always spent on the biggest thing standing, which let a Dahan strike
scratch a city for a whole round while four explorers stood beside it. Killing is what pays
Fear and Energy, so damage that could have bought a kill and did not was damage the round
threw away. The change makes the Dahan meaningfully stronger, which is intended.

`innate_power` at tier 3 is the exception: it deals its damage to each invader *individually*,
with no pooling and no carry, so a unit that survives is wounded by exactly 2 whatever its
neighbours did.

### Pushing

`wash_away` and `innate_power`'s first two tiers push. Cities are never pushed — they are built
into the land, and a spirit of rivers moves what water can carry.

```txt
which land?         the player's click
which units?        towns before explorers, up to the ability's push count. A town is worth
                    two of an explorer everywhere else in the engine, so a push with a budget
                    smaller than the land spends it on the heavier thing
pushed where?       every neighbour is a candidate, narrowed by one term at a time:
                      1. cover - a land holding Dahan wins outright, so the push throws the
                         unit at a defender instead of leaving it free to seep Blight
                      2. how much cover - more Dahan wins. The Dahan loss rate is flat
                         regardless of stack size, so the big stack both kills what arrives
                         and can afford the losses it causes
                      3. the Build track - among landings the cover terms could not separate,
                         do not feed the next Build
                      4. open ground - a land holding no invaders, before one that does
                      5. the coast, and among equals the lowest land id
```

Power cards extend that ranking without changing its shape: a land holding
**Dahan and Defense** outranks one holding Dahan, which outranks one
holding Defense alone, which outranks a bare coastal land. Shoving a unit onto a defended land is
strictly good for the player, so the water prefers it — and it stays under the Dahan preference,
because Dahan kill what arrives where Defense only absorbs it. See
[10-power-cards.md](./10-power-cards.md#defense).

The destination is deterministic, like every other tie on this board: the water always runs the
same way, so a push can be planned rather than gambled on. An earlier draft picked randomly
among the equals to stop a player farming one land into a permanent sink; predictability turned
out to be worth more than that. The Dahan preference is why "lowest land id" is no longer the
whole story: the three coastal lands are `1`, `2` and `3`, the lowest ids on the board, but a
Dahan-held land with a higher id now outranks them - defence matters more than geography.

The Build term ranks **below** cover for the same reason. Above it, where the water runs would
depend on the invader track rather than on the board, and the promise in the paragraph above
would be a half-truth. Below it, it only ever separates landings that were already equally good
- which is enough to close the case it exists for. Build skips a land holding no invaders, so a
push into an empty Build-terrain land *creates* a target that did not exist, and open ground is
exactly what an undefended push used to reach for first.

The occupied fallback is what the board game has always allowed and what an earlier draft of
this engine refused. Refusing it made the push the one effect that stopped working as the round
went on: a full island is exactly when the pressure most needs moving and exactly when every
neighbour was disqualified.

It is not free, but the cost is narrower than "occupied". Build reads a land's own counts, so
another Explorer on a pile of Explorers still raises a Town there — while a **Town** landing
beside one makes towns outnumber cities and raises a **City**. So the Innate's positional rungs
now stack onto a land holding Explorers alone, and refuse a land holding a Town or City, or any
landing that would upgrade what the next Build raises. Requiring genuinely open ground was what
left tier 1 silent on a full island, which is the exact moment the pressure most needs moving.

`wash_away` keeps the stricter rule and still requires open ground: it moves a whole land at
once, so a stack it concentrates is a much bigger one than the Innate's single unit. Emptying a
land is different again — anywhere off it will do, so the break-build rungs take the occupied
fallback happily.

The cover-before-coastal order in that table is also why the Innate's tier-1 list ranks routing
*above* the seaward rung rather than below it. A land with both a defended neighbour and a
coastal one pushes into the defended one whatever the priority list says, so a seaward rung
placed above routing would be a claim the destination rule immediately overrides. The list
follows this table instead of arguing with it — one rule for where the water runs, and the
rungs describe what that rule would achieve.

### The sea

`wash_away` is the one ability that can take a unit off the island without hurting it. From a
**coastal** land the water does not stop at the next land over:

```txt
which units?        towns before explorers, up to `seaCount` (2) — the same order the push
                    uses, on a smaller budget, because a shove is cheap and a one-way trip
                    is not
which unit of its   the healthiest one. Removal ignores health, so spending it on the unit
type?               that would have been hardest to kill is what makes it worth more than
                    the damage it replaces — and it leaves the wounded standing for the rest
                    of the kit to finish
cities?             never. A city is built into the land, the same rule that keeps one from
                    being pushed
pays?               Fear and Energy exactly as a defeat does, on the same power scale — it
                    goes through the same `creditDefeat` the damage path calls
```

Three of the eight lands are coastal, so which half of the ability a cast gets is a question
about position rather than luck — and the rest of the kit already answers it, since the
Innate's push and the push destination ranking both walk stacks toward the water.

This is the only removal in the kit that is not damage, which is what keeps the ability worth
casting late: 2 damage buys fewer bodies at every rung of the invader health ladder, and a
drowning buys the same thing on the fortieth wave as it did on the first.

A unit carries its own damage with it, exactly — which is what per-unit health bought. Under
the old per-type model the destination kept the worse of the two wounds and the rest was lost.

### Failure to find a target

```txt
boon_of_vigor    never fails: it needs nothing on the board
rivers_bounty    never fails: there is always a thinnest land to reinforce
flash_floods     fails when no land holds invaders
wash_away        fails when no land holds a pushable unit. Where it goes is never in doubt -
                 open ground, an occupied neighbour, or the sea - so this reads one land
innate_power     tier 1 as wash_away; tiers 2 and 3 need only invaders present
```

Tier 2 is deliberately looser than tier 1: its damage stands on its own, so a land holding
nothing but Cities is still a legal target and the cast still counts. Refusing at that point
would rewind damage already dealt and already paid Fear for.

A failure logs "no valid target" and leaves the cooldown unspent, per
[09-island-board.md](./09-island-board.md#failure-to-find-a-target).

### Cooldown scaling

```txt
abilityCooldownSeconds(id) = max(1, abilityFocusedCooldownSeconds(id)
                                     * round.abilityCooldownMult)
```

`ABILITIES[id].cooldownSeconds` is already `beats * TIME_SCALE`, so this returns real seconds
and the multiplier is a pure percentage on top of it. Nothing here scales again.

`abilityFocusedCooldownSeconds` is the ability's own clock after the beats Focus has taken off
it — whole beats, so it needs no rounding of its own. `round.abilityCooldownMult` is left
unrounded on top of it so a permanent cut composes exactly. The ability bar rounds up for
display.

`round.abilityCooldownMult` is the permanent, shop-bought half — frozen at round setup, see
[Round Reset Formula](#round-reset-formula) below. `abilityFocusedCooldownSeconds` carries the
live, mid-round half, bought with Energy while the round is running — see
[Focus](#focus-spending-energy-mid-round-to-shorten-a-cooldown) just below. Nothing today buys
the first one (`cooldownReductionPct` is a stub read as `0`); the second is fully wired.

### Focus: spending Energy mid-round to shorten a cooldown

```txt
invested             = round.abilityFocusEnergy[id] or 0
stepBeats(id)         = record(id).focusStepBeats, if the record carries one
                       = FOCUS_STEP_BEATS_DEFAULT (1), otherwise
floorBeats(id)        = record(id).focusFloorBeats, if the record carries one
                       = ceil(cooldownBeats(id) / 3), otherwise
maxPurchases(id)      = floor((cooldownBeats(id) - floorBeats(id)) / stepBeats(id))

focusBaseCost(id)     = record(id).focusBaseCost, if the record carries one
                       = ABILITIES[id].unlockCost, if nonzero
                       = FOCUS_BASE_COST_FALLBACK (3), otherwise (only boon_of_vigor)
costGrowth(id)        = record(id).focusCostGrowth, if the record carries one
                       = FOCUS_COST_GROWTH_DEFAULT (1.5), otherwise

ladderTotal(id, n)    = sum over k in [0, n) of round(focusBaseCost(id) * costGrowth(id)^k)

purchases(id)         = the largest n <= maxPurchases(id) with ladderTotal(id, n) <= invested
abilityFocusCost(id)  = ladderTotal(id, purchases(id) + 1) - invested
                       = Infinity once purchases(id) has reached maxPurchases(id)

abilityFocusedCooldownSeconds(id) =
    max(floorBeats(id),
        cooldownBeats(id) - purchases(id) * stepBeats(id)) * TIME_SCALE
```

`record(id)` throughout is `abilityRecord(state, id)` — the *tier* standing in the slot, not the
raw catalogue entry — so a tiered ability answers for what it is right now, anchor and growth
included. See [The Innate's three ladders](#the-innates-three-ladders) below, the only place
that matters today.

A purchase is a live, mid-round spend against the ability's own cooldown — not the same
mechanism as `round.abilityCooldownMult` above, which is a shop purchase frozen at round setup.
Focus is closer in shape to buying an Innate tier: it spends the round's own Energy, while the
round is running, and the result is visible immediately.

**A purchase buys whole beats, not a percentage.** Every rung takes `stepBeats` beats off the
clock, and the ladder ends at `floorBeats`. That is a deliberate reversal: Focus used to cut a
flat 5% (softening to 3% and 2%) against a price growing 1.5× a rung, which made value per
Energy fall roughly fortyfold from the first rung to the last, so the ladder died of its price
tag long before it reached its floor — on `boon_of_vigor` the first rung took 396 beats to pay
for itself and the eighth took 13 819. Subtracting a beat inverts that: each rung buys **more**
throughput than the one before it, because a beat off 5 is worth far more than a beat off 12,
and the price is left free to grow without leaving dead rungs behind it. What ends the ladder
is the floor.

**What the round stores is Energy invested, not rungs bought.** `purchases(id)` is a *reading*
of that investment against the ladder in front of it, the same "replay it, never cache it" rule
`difficultyLadder` follows — and `ladderTotal` sums the **rounded** rung prices, the ones the bar
actually quoted, so paying each in turn lands the running total exactly on each rung. On a ladder
climbed rung by rung that makes `abilityFocusCost` identical to the old sticker price
`round(base * growth^purchases)`; the two part company only when the investment is re-read
against a *different* ladder, which is exactly the case it exists to handle. See
[What an upgrade does to the investment](#what-an-upgrade-does-to-the-investment).

The unlock price is only the **default** anchor — what an ability costs to have is a fair
reading of what it is worth hastening — and the growth is only the default rate. Both are
overridable per ability, because ladder length varies fourfold across the kit: 1.5 a rung is
right for the Boon's eight rungs and would put Flash Floods' sixteenth rung at 2 189 Energy and
Wash Away's twentieth past 9 000, a tail no round reaches, which is the exact failure the
subtractive rework exists to end. Every ladder in the game is tuned now: the four kit abilities
below, `innate_power`'s three tiers, and the seven cards.

The floor defaults to a third of the ability's own cooldown, so any ability tops out at three
times the cast rate the round started it at, however long its ladder is. It is read off the
ability's *current* record, so a tiered ability answers for the tier standing in the slot —
`innate_power` floors at 3 beats at tier 1 and at 5 beats once tier 2 is bought. Investment is
never spent back by a tier change: Energy beyond the new ladder's whole price simply rests on
the floor, still owed the rungs of whatever tier the ability lands on next.

That cap is deliberately **tighter** than `dahan_remember`'s own 50% haste ceiling (the only
other cooldown-shortening mechanic in the game,
[above](#the-interval-and-the-one-thing-that-shortens-it)): Focus is a per-ability, per-round
toy the player can lean on hard, not a second permanent haste source, and the floor is what
keeps it from becoming one.

#### The tuned ladders

All four kit abilities are tuned. Every rung is one beat; what differs is where the ladder
starts, how fast the price climbs, and how many rungs there are.

`boon_of_vigor` — anchored on `FOCUS_BASE_COST_FALLBACK` (3), growth 1.5, 12 beats down to 4:

```txt
rung   1    2    3    4    5    6    7    8
price  3    5    7   10   15   23   34   51     (cumulative 148)
beats 11   10    9    8    7    6    5    4
```

`rivers_bounty` — anchored on its own 5 Energy unlock price, growth 1.5, 15 beats down to 5:

```txt
rung   1    2    3    4    5    6    7    8    9   10
price  5    8   11   17   25   38   57   85  128  192     (cumulative 566)
beats 14   13   12   11   10    9    8    7    6    5
```

The Boon's ladder is the cheaper of the two at every rung because it is the one ability that
pays Focus back in the currency Focus is bought with; the Bounty pays in Dahan, so each of its
rungs competes with unlocking Wash Away (20) or an Innate tier (40) rather than funding itself.
Neither ladder is bought out inside an early round — 20–40 Energy is a round's baseline income —
which is what keeps the deep rungs a thing round *length* buys, the same way `blight_resilience`
is.

`flash_floods` — anchored at 5, **under** its own 10 Energy unlock, growth **1.3**, 25 beats
down to 9:

```txt
rung   1    2    3    4    5    6    7    8
price  5    7    8   11   14   19   24   31
beats 24   23   22   21   20   19   18   17

rung   9   10   11   12   13   14   15   16
price 41   53   69   90  116  151  197  256     (cumulative 1092)
beats 16   15   14   13   12   11   10    9
```

`wash_away` — anchored at 6, growth **1.25**, 30 beats down to 10, twenty rungs:

```txt
rung   1    2    3    4    5    6    7    8    9   10
price  6    8    9   12   15   18   23   29   36   45
beats 29   28   27   26   25   24   23   22   21   20

rung  11   12   13   14   15   16   17   18   19   20
price 56   70   87  109  136  171  213  266  333  416     (cumulative 2058)
beats 19   18   17   16   15   14   13   12   11   10
```

Both long ladders open **below** their own unlock price, which neither short one does. A beat
off 25 is a 4.2% gain and a beat off 30 is 3.4%, against 8.3% for a beat off the Boon's 12 —
charging the unlock price for that would make each ability's opening rung the worst purchase in
the game. 5 and 6 are what parity with the Boon's opening rung costs once a Floods cast is
counted at more than an Energy and a Wash cast at about twice a Floods cast, which is what their
unlock prices (10 and 20) already say.

The two ladders are checked against each other cumulatively rather than rung by rung, since
they are different lengths: the Floods reaches 1.11 casts a wave for 1 092 Energy, Wash Away
reaches 1.00 for 2 058 — about twice the price for a slightly slower clock, on a cast worth
about twice as much. Wash Away's last rungs are the strongest purchase in the game and priced
to say so: a 10-beat Wash removes two units from the island every wave, indefinitely, and
removal is the one effect that does not decay against the invader health ladder.

#### What an anchor is, stated

The four ladders above encode a rule the prose never wrote down. Divide each anchor by the
percentage of clock its first rung buys, and the same number falls out of all six tuned
ladders — what a **cast** is worth:

```txt
                anchor   1 beat is   Energy per 1% of clock
boon_of_vigor      3        8.3%              0.36
rivers_bounty      5        6.7%              0.75
innate tier 2      8        6.7%              1.20
flash_floods       5        4.0%              1.25
wash_away          6        3.3%              1.80
innate tier 3     25        4.5%              5.50

anchor = worth * 100 / cooldownBeats
```

The cooldown enters **only as a divisor**. That is why Wash Away, the strongest cast in the kit,
opens at 6 while the Innate's tier 3 opens at 25: the ladder prices a *beat*, and a beat off 30
is worth less than a beat off 22. The rule reads the same way the two long ladders' own note
above puts it — it is that note generalised.

#### What a Focus rung is worth

The anchor rule above runs in one direction: given what a cast is worth, price its ladder. The
auto-buy resolver ([05-progression.md](./05-progression.md#which-rung-it-buys-next)) needs it in
the other — given a board of ladders, which rung is the better buy. `abilityFocusValuePerEnergy`
is that reading, and it is three factors multiplied:

```txt
value = worth * (1/nextBeats - 1/nowBeats) / cost

worth = anchor * cooldownBeats / 100      <- the anchor rule, inverted
```

**The middle term is casts per beat gained, not seconds removed.** Seconds removed is flat by
construction — every rung takes `focusStepBeats` off — so ranking by it would rank by price
alone and call the result a rate. Nor is it percent of cooldown, which is the framing the
subtractive rework threw out: under that reading the tail of every ladder looks worthless, when
the tail is where a rung buys the most.

**`worth` is recovered from the catalogue, not tabled again.** Inverting `anchor = worth * 100 /
cooldownBeats` gives back the number the balance pass was working from. That matters more than
the arithmetic: a separate table of per-ability weights would be a second balance surface, and
it would drift from the ladders the first time either was retuned. There is one statement of
what a cast is worth in the game, and both readers of it agree by construction.

The `100` is a scale factor and cancels out of any comparison; it is kept so a value read while
debugging is in the same units the anchor table above quotes.

A tiered ability answers for the tier it is standing on, since every figure comes through
`abilityRecord` — so the Innate's worth jumps the moment tier 2 is bought and the bot re-ranks
it against the rest of the kit on the spot.

**Which ability this puts first is a reading of the tuned ladders, not a designed outcome**, and
it moves whenever they are retuned. `tests/autobuy.test.js` asserts the property — the pick is
the argmax over everything affordable — rather than naming a winner, so a balance pass does not
land as a failing test in a file that is not about balance.

#### The seven card ladders

The cards used to anchor on their **own cooldown in beats** (Tsunami 50, Pull Beneath 10), which
inverts the rule: it charged the most for the beat worth the least. Tsunami's opening rung was
50 Energy for a 2% gain — the worst purchase in the game — and its thirty-third rung was 21 571 994,
with Accelerated Rot's twentieth at 66 505. Two-thirds of both ladders were decoration, which is
the exact failure the subtractive rework exists to end.

Every card now names its whole ladder. Step stays 1 beat and the floor stays a third of the
cooldown, so ladder lengths are fixed by the cooldowns; growth follows the length rule already
set by the kit (up to ten rungs 1.5, thirteen to sixteen 1.3, twenty 1.25), extrapolated one
notch for Tsunami's thirty-three.

| card | cd | floor | rungs | worth | anchor | growth | last rung | total | casts/wave |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `pull_beneath` | 10 | 4 | 6 | 2.5 | 25 | 1.5 | 190 | 520 | 1.00 → 2.50 |
| `song_of_sanctity` | 10 | 4 | 6 | 1.6 | 16 | 1.5 | 122 | 333 | 1.00 → 2.50 |
| `uncanny_melting` | 12 | 4 | 8 | 2.9 | 24 | 1.5 | 410 | 1 182 | 0.83 → 2.50 |
| `natures_resilience` | 12 | 4 | 8 | 2.4 | 20 | 1.5 | 342 | 986 | 0.83 → 2.50 |
| `encompassing_defense` | 20 | 7 | 13 | 3.4 | 17 | 1.3 | 396 | 1 660 | 0.50 → 1.43 |
| `accelerated_rot` | 30 | 10 | 20 | 5.4 | 18 | 1.25 | 1 249 | 6 173 | 0.33 → 1.00 |
| `tsunami` | 50 | 17 | 33 | 8.5 | 20 | 1.12 | 752 | 6 847 | 0.20 → 0.59 |

```txt
pull_beneath        25   38   56   84  127  190                                    (520)
song_of_sanctity    16   24   36   54   81  122                                    (333)
uncanny_melting     24   36   54   81  122  182  273  410                          (1 182)
natures_resilience  20   30   45   68  101  152  228  342                          (986)
encompassing_defense   17   22   29   37   49   63   82  107  139  180  234  305  396 (1 660)
accelerated_rot     18   23   28   35   44   55   69   86  107  134  168  210
                   262  327  409  512  639  799  999 1249                          (6 173)
tsunami             20   22   25   28   31   35   39   44   50   55   62   70
                    78   87   98  109  123  137  154  172  193  216  242  271
                   304  340  381  426  478  535  599  671  752                     (6 847)
```

The anchors collapse into a **16–25 band**, which is the honest result rather than a target: a
card is a strong cast on a clock scaled to its strength, so every card prices a beat at about the
same rate. The visible consequence is that Tsunami — by some way the biggest cast in the game —
opens **below** Pull Beneath, one of the smallest. That is the same statement the kit already
makes between Wash Away (6) and the Innate's tier 3 (25).

The worths, per card:

- `pull_beneath` **2.5** — roughly twice a Flash Floods cast on damage alone, plus 3 Fear.
- `song_of_sanctity` **1.6**, the cheapest of the seven — Explorer removal is narrow, and it
  narrows further through the round as Builds turn the Explorers into Towns.
- `uncanny_melting` **2.9** — Fear *per invader* scales with the stack; a heavy land pays 15–30.
- `natures_resilience` **2.4** — Defend 6 is prevention and the Blight removal is durable, but
  neither scales with the land the way melting's Fear does.
- `encompassing_defense` **3.4** — island-wide and needs no target, and unused Defense banks on quiet
  lands. On a 20-beat clock that still anchors under the short cards.
- `accelerated_rot` **5.4**, level with the Innate's tier 3 — it pays in all three currencies the
  round cares about. Twenty rungs at 1.25, the same shape as Wash Away's ladder and three times
  its price at every rung, which is what a cast worth about three Wash casts should cost.
- `tsunami` **8.5** — the biggest cast in the game, discounted about 15% for being dead whenever
  the pressure has gone inland.

Two things about Tsunami's ladder are deliberate and worth stating, since both are the first of
their kind:

- **Thirty-three rungs**, half again the longest ladder the kit has. It follows from holding the
  floor at a third of a 50-beat clock rather than from any choice about the ladder. Raising its
  floor to 20 beats would shorten it to thirty, and would break the guarantee every other ability
  keeps — three times the cast rate the round started it at. The guarantee won.
- **Growth 1.12**, one notch past Wash Away's 1.25 on the long-ladder rule. At 1.25 the last rung
  would be 34 000 and thirty of the thirty-three would be decoration; at 1.12 it is 752, and
  6 847 end to end puts the ladder a shade over Accelerated Rot's — the two dearest in the game,
  on the two strongest casts, exactly as Wash Away and the Innate's tier 3 sit at the top of the
  kit.

Both card ladders past 6 000 are round-*length* purchases, the way `blight_resilience` is: a card
cannot be in hand before wave 25, and nothing about the seven is reachable in a shallow round.

#### The Innate's three ladders

`innate_power` names no anchor for the ability as a whole. It is the one ability whose record
changes under it mid-round, and a single anchor cannot be right for all three: the same beat
off the clock is 12.5% of tier 1's throughput and 4.5% of tier 3's. So each tier names its own
`focusBaseCost`, `focusCostGrowth` and `focusFloorBeats`, and `abilityFocusBaseCost` reads them
through `abilityRecord`.

**Tier 1** — anchor 3, growth 1.5, 8 beats down to 3:

```txt
rung   1    2    3    4    5
price  3    5    7   10   15     (cumulative 40)
beats  7    6    5    4    3
```

The Boon's ladder truncated, and priced there on purpose: one push is the cheapest cast in the
kit, so it gets the cheapest rung the game has. **The whole ladder costs 40, which is exactly
tier 2's `upgradeCost`** — so the round's first real question about the Innate is *run this one
faster, or make it something bigger*, asked at one price.

**Tier 2** — anchor 8, growth 1.5, 15 beats down to 5:

```txt
rung   1    2    3    4    5    6    7    8    9   10
price  8   12   18   27   41   61   91  137  205  308     (cumulative 908)
beats 14   13   12   11   10    9    8    7    6    5
```

The same length and the same 15-beat clock as `rivers_bounty`, priced at 1.6× it rung for rung.
Two damage and three pushes is worth a good deal more than one Dahan, and unlike the Boon it
pays back in nothing Focus can be bought with — so it sits above the Bounty for the same reason
the Bounty sits above the Boon.

**Tier 3** — anchor 25, growth **1.25**, 22 beats down to 8:

```txt
rung   1    2    3    4    5    6    7
price 25   31   39   49   61   76   95
beats 21   20   19   18   17   16   15

rung   8    9   10   11   12   13   14
price 119  149  186  233  291  364  455     (cumulative 2173)
beats  14   13   12   11   10    9    8
```

The gentler 1.25 is the long-ladder rule again (`flash_floods`, `wash_away`): 1.5 over fourteen
rungs would end at 8 400 and the tail would be decoration. 2 173 all told is a shade over Wash
Away's 2 058, on a cast that hits *every* invader in the land rather than one — the two most
expensive ladders in the game, and the two strongest casts.

Tier 3's opening rung is the one in the game priced **above** an unlock, which the tuned kit
ladders make a point of not doing. It is deliberate, and it is the carry below that makes it
safe: the natural way to arrive at tier 3 is with tier 2's investment coming with you, which
pays for the first several rungs outright. 25 is what the ladder costs the player who banked
everything into tiers instead — who has the Energy, and has bought nothing with it yet.

#### What an upgrade does to the investment

Nothing, which is the point. `upgradeAbility` does not touch `round.abilityFocusEnergy`; the new
tier simply re-reads the same number against its own ladder:

```txt
tier 1, five rungs bought          invested 40      8 beats -> 3
buy tier 2 (40 Energy)             invested 40     15 beats -> 12

  tier 2 cumulative:  8   20   38   65  106 ...
  40 covers three rungs (38), so three are granted outright,
  and the fourth is quoted at 65 - 40 = 25 rather than its sticker 27.
```

No Energy is lost and none is refunded — it was never spent on a *rung*, it was spent on the
*ability*, and the ability still has it. The 2 Energy left over is not change handed back; it is
credit against the next rung, and it comes out in the price the bar quotes.

The reverse cannot happen either: an upgrade never grants **more** rungs than the investment
already stood on, because each tier's ladder is dearer than the last at every cumulative point.
Across the tier 2 → 3 seam the rung count can hold or fall — tier 3 is a longer, slower clock —
but it can never climb for free.

What the player gives up across a seam is beats, not Energy: 3 beats at tier 1 becomes 12 at
tier 2. That is the tier design, not the Focus design — cooldowns rise with the tier because
each tier buys a bigger swing (see `ABILITIES.innate_power`) — and Focus is what buys them back
down, now without charging twice for the descent.

## Round Reset Formula

```txt
roundStart.dahanTotal        = DAHAN_PER_ROUND_START_BASE + upgrades.dahanBonus
roundStart.blightThreshold   = BLIGHT_THRESHOLD_BASE + upgrades.blightThresholdBonus
roundStart.abilityCooldownMult = 1 - upgrades.cooldownReductionPct
roundStart.energy            = upgrades.startingEnergy
```

Applied at [Round Sequence](./02-core-loop.md#round-sequence) step 1. `upgrades.*` values
come from `upgrades.purchased`; see [05-progression.md](./05-progression.md) for the shop
catalogue those totals are drawn from.

The base Dahan placement is the spirit's fixed `roundStartDahan` map, not a random spread —
six Dahan across lands 1, 2, 4, 5, 6 and 7. Purchased reinforcement is then added one at a
time to the **emptiest land**, ties on the lowest id, with no per-land cap: every purchased
tier is placed however deep the shop is pushed. Deterministic on purpose: a round setup that
can be asserted in a test is worth more than one that surprises.

What the placement guarantees is the **spread**, not a per-land ceiling:

```txt
max(dahan[land]) - min(dahan[land]) <= DAHAN_MAX_SPREAD
```

No land may stand more than two Dahan above another — nothing reaches 3 while a land is
still empty. Filling the emptiest land is what enforces this: a land can only rise to `n+1`
once every land has reached `n`, so the spread the baseline starts with (1, from the two
lands `roundStartDahan` skips) never widens. The earlier `DAHAN_MAX_ADD_PER_LAND` cap is
gone; it silently discarded every tier past the sixteenth, which the current shop can reach.

## Upgrade Cost Curve

```txt
cost(nextTier) = round(baseCost * growth ^ tiersAlreadyOwned)     growth = 1.6 unless the row names its own

dahan_reinforcement  baseCost 10   10, 16, 26, 41, 66, ...    (max tier 8)
blight_resilience    baseCost 3     3,  5,  8, 12, 20         (max tier 5)
headwaters           baseCost 8     8, 13, 20, 33, 52, ...    (max tier 9)
rising_dread         baseCost 6     6, 10, 15, 25, 39, ...    (max tier 10, 1089 total)
mounting_terror      baseCost 6     6, 10, 15, 25, 39, ...    (max tier 10, 1089 total)
high_water_mark      baseCost 12   12, 19, 31, 49, 79, ...    (max tier 10, 2179 total)
dahan_remember       baseCost 1     1,  1,  1,  1,  1, ...    (growth 1, max tier 10000,
                                                             20000 once the strength is claimed)
auto_boon            baseCost 25   one-off
auto_innate          baseCost 100  one-off
auto_bounty          baseCost 200  one-off
auto_flash_floods    baseCost 300  one-off
auto_wash_away       baseCost 400  one-off
auto_buy_abilities   baseCost 200  one-off
auto_start_round     baseCost 500  one-off
```

A cycle's whole catalogue, pool aside, is **7,031 Fear**: 699 + 47 + 903 for the three capped
ladders, 1089 + 1089 + 2179 for the Fear ladders, and 1,025 + 700 for the seven automations
(all seven still buyable with Fear alone; Presence grants them rather than unlocking them).
That figure is worth knowing because it is what a cycle is measured against — and because
every Fear purchase in it is given back at the next ascension.

Buying more than one rung at a time goes through `upgradeCostFor(state, id, count)`, which
sums the individual rounded prices rather than rounding a sum: what a bulk button spends must
equal what the same number of clicks would have spent, or it is a discount or a tax nobody
asked for. `upgradeTiersAffordable` is the same walk against the purse, and is what the pool's
**Max** button buys.

Both are one function: `upgradeCostFromTier(id, from, count)` is the sum itself, and
`upgradeCostFor` is it with `from` filled in from what the player owns. The other end of it —
rungs `0..n-1`, what a set of owned tiers has *already* cost — is read on load to rebuild the
Fear ledger of a save written before it existed, which is the one caller that has no state to
ask (see [03-state-contract.md](./03-state-contract.md#fields-added-during-implementation)).

### The Fear pool

`dahan_remember` is the one row that is not a ladder. `costGrowth: 1` makes every unit cost
the same 1 Fear forever, which is the whole of what makes it a pool: the 1.6 curve everywhere
else exists to keep a ladder a decision, and a sink is the opposite of a decision. Its tier
*is* the Fear invested, which is why it could be a catalogue row at all — saving, capping,
ordering and the sold-out half all work on it unchanged.

10000 Fear for the full 100% is several times the price of the rest of the catalogue put
together (`headwaters` alone, the dearest ladder, is 903). That is deliberate: it is the sink
that outlives the shop, priced against income the shop can no longer absorb rather than
against the shop. Its value is front-loaded in the way that matters — the first 1000 Fear buys
+10% strike rate, the last 1000 buys +2.6% off the interval — so the early clicks are felt and
the tail is where the money goes.

The pool is also mildly self-reinforcing: more strikes are more defeats, and a defeat pays
Fear. The flat price is what holds that in check.

### headwaters and the shape of a gain

Every other ladder here pays a flat gain against a rising price, which is what makes its top
rungs deliberately bad buys. `headwaters` inverts that, and the curve is why: over nine tiers
the last one costs 43× the first, so a flat gain would leave most of the ladder dead. Its gain
is a table rather than a step, and it climbs with the price:

| tier | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Energy at round start | 1 | 2 | 3 | 5 | 8 | 13 | 19 | 26 | 35 |
| cost | 8 | 13 | 20 | 33 | 52 | 84 | 134 | 215 | 344 |
| Fear per Energy | 8 | 13 | 20 | 16.5 | 17.3 | 16.8 | 22.3 | 30.7 | 38.2 |

The price still pulls away from the payoff, from 8 per Energy to 38 — just gently enough that
no rung is dead weight. Tiers 1–3 are weak by design and not an oversight: 3 Energy crosses
none of the unlock prices, so it is worth about three Boon ticks off the opening. They are the
entry fee on a ladder whose top is very strong.

The ceiling is exactly `5 + 10 + 20`, the whole unlock kit. A tier 9 round paired with
`auto_buy_abilities` opens with the entire kit bought and no Energy spare. Every other capped
ladder stops at a round number; this one stops where what it buys runs out, and past 35 it
would only be pre-banking toward the Innate's 40.

Cumulative cost is **903 Fear**, the dearest single row in the catalogue — above
`auto_start_round` (500). It is also the only upgrade whose worth *shrinks* with depth, the
exact inverse of `high_water_mark`: a run to wave 100 barely notices its first thirty seconds.
This one pays for playing; the Mark pays for pushing.

### The ladders are capped at ten

`rising_dread`, `mounting_terror` and `high_water_mark` each stop at `maxTier: 10` — ten tiers,
+10% a tier, +100% at the top. One matched set, one number, three rows.

They were **soft-capped** before: no `maxTier` at all, so `upgradeMaxTier` reported `Infinity`
and they were never "maxed". The reason was structural rather than numeric — the Fear shop was
the game's only progression axis, so it had to keep absorbing income forever or the game ran
out of progression (see
[05-progression.md](./05-progression.md#the-shop-no-longer-terminates)). Ascension is that
axis now, and a Fear catalogue whose size Presence grows does not need a row with no top.

What capping buys is that a cycle's shop is a **readable, finite thing**. The curve alone was
already the real limit — each tier costs 60% more while paying the same flat +10%, so the
price pulls away from the payoff on its own:

| tier | 1 | 5 | 10 | 12 |
| --- | --- | --- | --- | --- |
| `rising_dread` cost | 6 | 39 | 412 | 1056 |
| payback, at ~30 Fear/round | ~2 rounds | ~13 | ~137 | ~350 |

Tier 12 alone costs more than the whole ten-tier ladder (1089). So the cap removes rungs
nobody was going to buy and turns "this ladder has no end" into "this ladder ends at +100%",
which is a sentence a player can plan against.

`upgradeIsSoftCapped` is gone with them. Every row in the catalogue now has a `maxTier` —
including the pool, whose top is 10000 — so the predicate had no callers left, and a predicate
that can only answer `false` is a rule that no longer exists.

### There is no gate

`GATED_UPGRADE_IDS`, `gatedUpgradesUnlocked`, `upgradeIsLocked` and the `requiredForGate` field
are all **deleted**. `auto_buy_abilities` and `auto_start_round` used to be refused until every
other row in the catalogue was finished; they are now refused until the matching Presence row
is bought, which is a different question asked of a different currency.

The old gate was the answer to "what does finishing the shop pay for", and the shop is not
finished any more — that is the point of
[05-progression.md](./05-progression.md#the-shop-no-longer-terminates). A test for a state
that never arrives is not a gate, it is a wall, and the two rows behind it would have been
unreachable rather than merely late.

**Nothing replaces it.** A `presenceUnlock` predicate did for a while — a row was refused until
its Presence row was bought, and the shop did not draw it — and it failed the same way one step
further out: it asked for an ascension to reach the row and then asked for the Fear again every
cycle after. Both are gone, along with `upgradeNeedsPresence`, `upgradePresenceUnlock` and the
field itself. Every row in the Fear catalogue is buyable at its listed price from the first
round of the first cycle. What Presence sells is not permission to pay but the end of the bill
— see [What a grant is worth against holding Presence](#what-a-grant-is-worth-against-holding-presence).

The growth rate is what keeps the shop from being a flat checklist, and it has not been
checked against how much Fear a round actually earns at depth.

### Presence prices, and why they are not on this curve

```txt
presence_tide_returns      2 Presence   grants auto_start_round     (500 Fear a cycle, retired)
presence_river_knows       3 Presence   grants auto_buy_abilities   (200 Fear a cycle, retired)
presence_all_unbidden      5 Presence   grants the five auto-casts (1025 Fear a cycle, retired)
presence_current_quickens  5 Presence   unlocks Focus directly - no Fear row behind it
                          --
                          15 Presence   for the whole catalogue; 10 of it for every automation
```

Flat prices, no curve, because no row is repeatable and there is nothing to shape. There used
to be seven repeatable discount ladders here priced by a table of their own; they are deleted,
and [What a grant is worth against holding Presence](#what-a-grant-is-worth-against-holding-presence)
is the arithmetic that killed them.

`presence_current_quickens` breaks the pattern the first two set: it does not open a row in the
Fear shop, it flips `abilityFocusUnlocked` directly (see
[Focus](#focus-spending-energy-mid-round-to-shorten-a-cooldown) above). There is no second price
still owed after buying it — the Energy Focus spends afterward is priced per purchase, not as a
lump the Presence row unlocked. This is also the first Presence row to touch the board rather
than gate a Fear row; see [05-progression.md](./05-progression.md#the-two-layers) for how that
sits against "Presence never touches the board."

### What a grant is worth against holding Presence

A Presence row hands an automation over permanently. What it is worth is that automation's Fear
price, **every cycle for the rest of the run** — against which the alternative is not another
row but *not spending at all*, since Presence held pays
[1% more Fear generated per point](#presence-multiplies-too-and-does-not-cap), uncapped.

Spending `P` Presence to retire `S` Fear a cycle beats holding while

```txt
cycleFearGenerated  <  100 * S / P
```

```txt
row                        P    S       break-even cycleFearGenerated
presence_tide_returns      2    500     25,000
presence_river_knows       3    200      6,667
presence_all_unbidden      5   1025     20,500
                          --   ----
all three                 10   1725     17,250
```

Ten Presence retires 1,725 Fear a cycle, and holding that same 10 only catches up once a cycle
generates 17,250. Even past that point the comparison is academic: 10 Presence is a rounding
error against any purse that has seen a few Reclaims, so the grants are bought once, early, and
never thought about again. That is what a cheap permanent purchase should feel like.

**This is the comparison the deleted discount ladders failed.** They charged 515 Presence to
save 975 Fear a cycle, which breaks even at a cycle generating **189** Fear — and
`ASCENSION_UNLOCK_PRESENCE` forbids a Reclaim until the cycle has generated 2,500. They were
behind holding by 13× at the earliest moment they could be bought, and further every cycle
after. The old text in this section admitted as much and argued the rows were "an endgame sink"
worth having anyway; a sink nobody should ever buy is not a sink, it is seven dead rows.

It also settles the question the old section closed on. It said a row that beats holding must
pay in something that *scales* — "a multiplier, or a permanence — because a fixed Fear amount
provably cannot." A grant is the permanence. The discount was the fixed amount.

**What it costs the Fear catalogue.** Once all three are bought, 1,725 Fear a cycle stops being
spent on automations and goes to the three Fear ladders instead. That is intended — it is the
whole reward — but it means every cycle after the second opens meaningfully richer than the
first, and the ladders are where that surplus lands. Worth watching in a played cycle; nothing
in the formulas compensates for it today.

**If a differently shaped repeatable Presence row is added**, the thing to get right is that
**Presence income is root-shaped and therefore grows slowly.** The Fear catalogue's 1.6 growth
would outrun it inside three tiers and every rung past the third would be dead. A new repeatable
row wants a hand-written table or something nearer 1.3–1.5 growth, and — per the rule above —
it has to pay in a multiplier or a permanence if it is meant to be worth buying at all.

`presence_deep_water_comes` is the row that took the hand-written table: three rungs written
out as 3 / 4 / 5 rather than computed. Growth of 1.33 then 1.25 sits inside the band above, and
the reason it can be *near*-linear at all is that what the row grants is near-linear too — 10,
15, 20% of the same record. A quadratic price against a linear benefit is the shape that killed
the discount ladders, and the three prices are written out so a reader can check that this is
not it. See [The fast-forwarded opening](#the-speed-applied-and-the-waves-that-proceed-unattended)
for what a rung is worth, and note what the row deliberately does **not** pay in: it grants no
multiplier and no permanence, because it grants no *power* — a hurried wave pays exactly what
an unhurried one pays, which is why it is priced against the player's real seconds instead.

`presence_fear_remains` is the first repeatable row since, and it took neither branch: a
**flat** 1 Presence a rung, ten rungs. Even 1.35 growth would put its tenth rung at 15 Presence,
which is three whole rows of this catalogue for one rung of one row — so a flat price is what
lets a ten-rung Presence ladder exist at all. The cost of that choice is paid on the other side
of the record, in a grant that does not scale: see
[The endowment, and what it is worth against holding](#the-endowment-and-what-it-is-worth-against-holding).

## Offline Handling

- No offline catch-up exists for round time, wave resolution, or ability cooldowns: a save
  resumes exactly as it was written, crediting no elapsed wall-clock time for the gap.
- Fear and purchased upgrades are unaffected by this, since they only change on explicit
  in-round or in-shop actions, never from elapsed time.
- Whether this should change later (a round ticking down while the tab is closed) is an open
  question — see [index.md](./index.md).

## Placeholder Fields

- The unlock ladder (5 / 10 / 20) and the Innate's tier prices (40 / 150) were shaped against a
  rough, unplayed guess at a round's income — one that played runs have since shown undershoots
  actual income by a wide margin. `ENERGY_PER_POWER` is a placeholder on the same footing.

## Acceptance

- All constants here match the live implementation. ✓
- No undocumented balance rule affects the round loop. ✓
- Placeholder systems and placeholder numbers are both called out explicitly, and are
  distinguished from each other. ✓

## Measured Behaviour

> **Stale.** These numbers predate three changes that all move them: the opening Discover
> (invaders are ashore from second zero, so the first ~10 seconds are no longer free),
> `BLIGHT_FLOOR_FRACTION` (held lands seep, so rounds should shorten), and
> `DAHAN_CONCENTRATION_CAP` (stacks die faster, so Dahan lost should rise). Re-measure before
> quoting any of it. They were also taken at `TIME_SCALE = 1`, so every figure below is beats;
> the wall-clock length of a round has since doubled while the beats did not move.

Five unattended rounds at the constants above, on an injected clock:

```txt
round length       87 - 120 beats     (was 64 under the per-wave Ravage model)
waves to lose      8 - 11
first Blight       33 - 74 beats      (was wave 3, about 24 beats)
Fear earned        1.05 - 1.75        (was 0.00)
Dahan lost         2 - 4 of 6
```

All three of the old findings are gone. The round is about half again as long, so the shop no
longer arrives before the board is readable. Fear is no longer structurally zero — the Dahan
strike fires on its own timer whether or not a land is under attack, so a defended land earns
unattended, enough for a first `dahan_reinforcement` (4 Fear) in three rounds or so.

### Why the casualty rate is 0.05 and not 0.02

The first cut set both rates equal, for the symmetry. It measured **zero Dahan lost across
every run**: one Dahan cancels 2 damage, which is more than a freshly-discovered explorer
deals, and the strike cleared explorers about as fast as Discover seeded them. Every land that
started with a Dahan sat at zero Blight and full strength for the whole round, and the round
was lost entirely in lands `3` and `8` — the two `roundStartDahan` skips. The casualty bar,
the concentration rule, and the death spiral they exist for were all dead code in practice.

Raising the casualty clock to 0.05 (20 damage-beats per casualty rather than 50) costs the
player 2-4 of their 6 Dahan per round without shortening the round much, which is what puts
the spiral on screen. Fear came down slightly with it — dead Dahan stop striking — but not
enough to matter against the shop's curve.

The remaining oddity is the spread on first Blight: 33 to 74 beats across five runs, driven by
whether the early Discover draws land on the two undefended lands. Worth watching, but the
variance is the terrain draw, not the rates. See
[index.md](./index.md#known-balance-problems).
