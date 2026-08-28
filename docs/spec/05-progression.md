# 05 Progression

## Intent

Document the two meta-progression loops: Fear as a per-cycle currency and the upgrade shop it
funds, and Presence as the permanent layer above it that ascension pays out in. What carries
across rounds, what carries across ascensions, and what resets at each boundary.

## Rules

- Progression happens between rounds. Nothing purchased mid-round takes effect mid-round —
  the shop is open all the time, but what a round runs on is frozen at its start.
- A Fear upgrade, once purchased, applies to every round in that **cycle**. There is no
  respec; the one thing that takes it away is ascension, which takes all of them at once.
- **There are two currencies and they are not interchangeable.** Fear buys. Presence decides
  what Fear is allowed to buy. See [The two layers](#the-two-layers).

## The two layers

> **Fear buys. Presence decides what Fear is allowed to buy.**

That single line was the whole of the two-currency design, and everything below is a consequence
of it. It is no longer literally true and has a successor — see
[The line that replaced it](#the-line-that-replaced-it) at the end of this section — but read it
first, because every row in the catalogue except the last two was built against it.

Presence never touches the board directly. It buys no Dahan, shortens no clock, and adds no
damage. What its *shop* purchases buy is **an automation, permanently** — a row the Fear
catalogue already has, handed over for the rest of the run instead of rented for a cycle. So
the two currencies are still not the same kind of thing: Fear buys power for one cycle, and
Presence buys the right to stop paying for it.

**A grant does not change what a row does, only who owes for it.** A granted automation is the
same automation at the same strength — Presence still buys nothing the board can see that Fear
could not have bought. What it introduces is an exchange rate of a kind, since a grant is
measurable in Fear saved per cycle, and that rate is priced out honestly in
[04-economy-formulas.md](./04-economy-formulas.md#what-a-grant-is-worth-against-holding-presence).

It also means the Fear shop is the only place power is bought *through spending*, which keeps
one catalogue to balance rather than two. A Presence purchase changes who pays a row's price,
never the numbers inside it.

**Holding Presence is the one exception.** Presence still sitting unspent multiplies every Fear
source by 1% a point — see [Presence multiplies Fear generation, and does not
cap](./04-economy-formulas.md#presence-multiplies-too-and-does-not-cap). That bonus comes from
*not* spending, which is the opposite of everything else Presence does: every Presence
purchase both removes a row's lock and removes that Presence from the multiplier. Spending is
still never a Fear-catalogue interaction — the two currencies still cannot buy each other's
rows — but it is no longer true that Presence "touches nothing but permission." What a player
holds now costs something to keep holding, on purpose, so that spending it is a real trade-off
and not a pure unlock with no downside to delaying.

**Focus is the second exception, and it is a bigger one.** `presence_current_quickens` (5
Presence) does not open a Fear row at all — it flips `abilityFocusUnlocked` straight on, and
once it is bought the player spends **Energy**, mid-round, to shorten an ability's own cooldown
(see [Focus](./04-economy-formulas.md#focus-spending-energy-mid-round-to-shorten-a-cooldown)).
That is Presence buying a *capability* rather than permission to spend Fear, and once bought it
is the board a click away from being touched by a currency that was never supposed to touch it
directly. The two-currency separation still holds in the sense that matters — Presence itself
never buys a stat, a purchase always costs Energy, not Presence, at the point it actually
shortens something — but "Presence touches the board never" is no longer literally true of the
whole catalogue, only of the two rows that came before this one.

### The line that replaced it

**Power cards end the old rule outright.** A card is bought with Presence and it deals damage,
pays Fear and removes Blight — no Fear row stands between the purchase and the board. Two
exceptions were survivable; a third that sells the board directly is a different rule, so the
rule is rewritten rather than defended:

> **Presence buys possibility. The round buys the moment.**

A card sitting in `powerCards.owned` does nothing at all. It reaches a land only through the
drip, which is paid for in waves survived — first at wave 25, then one every twenty. So Presence
still never puts a number on a land directly: what it buys is something a round has to earn the
right to hold, and a round that dies at wave 20 holds none of it however much Presence paid.

That is what keeps the currencies from collapsing into one. There is still no exchange rate —
Presence cannot be spent to make a round deeper, and Fear cannot be spent to own a card. Each
buys the other's precondition and neither buys the other's effect. See
[10-power-cards.md](./10-power-cards.md).

| | Fear | Presence |
| --- | --- | --- |
| earned by | rounds, continuously | ascending, once per cycle |
| spent on | the upgrade catalogue | which rows the catalogue has, and power cards |
| survives a round | yes | yes |
| survives an ascension | **no** | yes (cards included) |
| touches the board | yes | via Focus, and via a card a deep round draws |
| held (not spent) does something | no | yes — +1% Fear a point, uncapped |

## Meta State

### Fear

- `meta.fear` accumulates from every invader defeat and every wave survived, in every round,
  and is never reset by a round ending — win or lose, the Fear earned stays.
- It is spendable only in the between-round shop.
- It is **wiped by ascension**, along with every upgrade it bought. Fear is a cycle's
  currency, not the run's.
- **`meta.fear` is always a whole number.** `round.fearEarned` accumulates as a float — the
  three Fear ladders multiply it — and `endRound` floors the total once on the way into the
  bank, always downward. See
  [04-economy-formulas.md](./04-economy-formulas.md#where-the-rounding-happens) for why the
  rounding lives at the bank and not at each award.

### Presence

- `meta.presence` is the ascension currency. It is paid out once per ascension, on a curve
  read off the cycle's Fear income — see [Ascension](#ascension).
- It is spent in the **Presence shop**, whose rows unlock Fear-catalogue rows. Nothing else
  spends it and nothing else pays it.
- Whatever is not spent multiplies Fear generation, 1% per point, read live off
  `meta.presence` rather than off a round snapshot and uncapped — see
  [04-economy-formulas.md](./04-economy-formulas.md#presence-multiplies-too-and-does-not-cap).
- `presenceUpgrades.purchased` holds what it bought, in its own object rather than beside
  `upgrades.purchased`. That separation is what makes the wipe one line instead of a filter
  with exceptions in it: ascension clears `upgrades.purchased` whole and never looks at this.
- `meta.ascensionCount` counts ascensions. Unlike the round tally below it, this one is read —
  the ascension panel shows it, and it is the only number saying how deep a *run* is rather
  than how deep a cycle got.

### Round Tracking, and the two high scores

- Rounds are not tallied. Nothing in the rules or the UI reads a count of attempts, so a save
  that carries a `meta.totalRoundsPlayed` from an older build drops it on load.
- **`meta.bestWaveReached` is the run's headline score and is never cleared** — not by a round
  ending, not by ascending. It is what the whole save has ever reached. It is also the one high
  score a *mechanic* reads: `presence_deep_water_comes` fast-forwards a share of it at the start
  of every round, so the never-cleared rule is load-bearing rather than cosmetic.
- **`meta.cycleBestWave` is the same measure since the last ascension**, and ascension clears
  it.

Two scores rather than one, because after an ascension they answer different questions. The
all-time figure says how far this player has ever got; the cycle figure says how the current
climb is going, which is the only one that moves in the first rounds after a Reclaim. One
number cannot do both: cleared, it forgets the run; kept, it says nothing about the cycle.

The naming follows the one rule the state has: **a `cycle*` field is wiped by ascension and
everything else is not.** `meta.cycleFearGenerated`, `cycleFearGranted` and `cycleFearSpent`
were named first and set the convention; `cycleBestWave` joins them.

### Permanent Upgrades

- `upgrades.purchased` holds every upgrade bought, keyed by upgrade id, with whatever count
  or tier that upgrade tracks (a flat unlock is `true`; a repeatable upgrade tracks its
  purchased tier as a number).
- Applied at round setup — see [Round Reset Formula](./04-economy-formulas.md#round-reset-formula).
- "Permanent" means *for the cycle*. Ascension clears the object; nothing else does.

### Placeholder Upgrade Catalogue

First-draft shop entries, for internal consistency while the loop is being built. Costs and
magnitudes are not balanced yet.

In shelf order, which is also the order the shop draws them in — the `Group` column is the
heading each row lands under, and the groups run `waves`, `fear`, `dahan`, `automation`. See
[07-content-registry.md](./07-content-registry.md#the-four-groups).

| Upgrade id | Group | Effect | Repeatable | Base cost |
| --- | --- | --- | --- | --- |
| `headwaters` | `waves` | Every round opens with Energy in hand, 1 up to 35 by tier | Yes, max tier 9 | 8 |
| `blight_resilience` | `waves` | +1 Blight threshold | Yes, max tier 5 | 3 |
| `power_card_interval` | `waves` | -1 wave between power-card draws, 20 down to 10 | Yes, max tier 10 | 30 |
| `shore_holds` | `waves` | Unused Defend is no longer consumed — see [The Shore Holds](#the-shore-holds) | No, one-time | 1000 |
| `rising_dread` | `fear` | +10% Fear from defeated invaders | Yes, max tier 10 | 6 |
| `mounting_terror` | `fear` | +10% Fear from surviving waves | Yes, max tier 10 | 6 |
| `high_water_mark` | `fear` | Every 10th wave pays 10% of its own number as Fear | Yes, max tier 10 | 12 |
| `dahan_reinforcement` | `dahan` | +1 starting Dahan | Yes, max tier 8 | 10 |
| `dahan_remember` | `dahan` | Fear invested shortens the Dahan strike clock, to half at the pool's ceiling | Yes, a pool: max tier 10000, or 20000 once the strength is claimed | 1 (flat) |
| `unlock_<ability_id>` | — | Unlocks a new ability for the ability bar | No, one-time | — |
| `auto_buy_abilities` | `automation` | Energy spends itself on the bar | No, one-time | 200 |
| `auto_start_round` | `automation` | An ended round starts the next one | No, one-time | 500 |

**No automation here is locked.** The last two shed a completion gate and then a Presence
unlock, and both are gone: a first cycle that saves 700 Fear can buy them and idle itself
without ever ascending. What a Presence row does to these seven automations is hand them over
permanently, so the price above stops being owed at all — see
[The Presence catalogue](#the-presence-catalogue).

`shore_holds` is the one row that is gated, and it is gated because it is board power rather
than an automation — the line is [What Presence grants, and what it
gates](#what-presence-grants-and-what-it-gates), and the row is
[below](#the-shore-holds). It is also the second row with a **reveal**: like
`power_card_interval` it stays off the shelf until it has something to talk about, in its case
until a card that lays Defense is owned.

### headwaters

The only row that spends Fear and pays out in Energy. Every round opens with the tier's figure
already in the purse — 1 at tier 1, 5 at tier 4, 35 at tier 9 — and nothing else about the
round reset changes: what a round *earned* still dies with it, and every unlock it bought is
still given back.

It is the exception to the shop's usual shape in two ways, both deliberate:

- **Its gain is a table, not a step.** 1 / 2 / 3 / 5 / 8 / 13 / 19 / 26 / 35 by tier, climbing
  with the price rather than staying flat. Over nine tiers the 1.6 curve makes the last rung
  cost 43× the first, so a flat gain would leave most of the ladder dead. The first three tiers
  are weak by design — 3 Energy crosses none of the unlock prices — and are the entry fee on a
  ladder whose top is very strong. Table, per-tier costs and the Fear-per-Energy curve are in
  [04-economy-formulas.md](./04-economy-formulas.md#headwaters-and-the-shape-of-a-gain).
- **Its cap is the thing it buys, not the curve.** 35 is exactly the unlock kit (5 + 10 + 20),
  so tier 9 with `auto_buy_abilities` opens a round with the whole kit bought and nothing
  spare. Every other capped ladder stops at a round number; this one stops where what it buys
  runs out.

At 903 Fear cumulative it is the dearest single row in the catalogue, above `auto_start_round`
(500). It is also the only upgrade whose worth *shrinks* with depth: a run to wave 100
barely notices its first thirty seconds. It is the exact inverse of `high_water_mark`, and the
two are the shop's clearest pair of opposites — this pays for playing, the Mark pays for
pushing.

### The three Fear ladders

One shape read three times: ten tiers, +10% a tier on the 1.6 curve, +100% at the top,
differing only in which half of the income they multiply.

They were soft-capped — no `maxTier` at all — for as long as the Fear shop was the game's only
progression axis and had to absorb income forever. Ascension is that axis now, so they are
finishable: ten tiers each, and a cycle that maxes all three is a cycle that has bought
everything the multiplier ladders have. See
[04-economy-formulas.md](./04-economy-formulas.md#the-ladders-are-capped-at-ten).

- **`rising_dread`** multiplies kill Fear. The cheapest ladder in the shop and deliberately the
  strongest early buy, at a payback of about two rounds. It is priced under
  `dahan_reinforcement` without being strictly better: the Dahan tier buys survival as well as
  income, this buys only income, so the opening move is a choice rather than a script.
- **`mounting_terror`** multiplies wave Fear. Same price as `rising_dread` even though wave
  Fear is the smaller half and falls further behind at every damage rung — because
  `high_water_mark` is what squares the two.
- **`high_water_mark`** pays a bonus on every tenth wave worth `tier * 10%` of the wave number,
  and `mounting_terror` multiplies it. Twice the base cost of the other two, because each tier
  is worth 3–5× as much at depth — and near-worthless to a player dying at wave 30, which is
  the point. This is the ladder that pays for pushing rather than for playing.

Their totals are quadratic in depth where every other income in the game is linear. Formulas
are in [04-economy-formulas.md](./04-economy-formulas.md#fear-formula).

All three feed the ascension payout, because the payout reads banked Fear rather than base
Fear. That compounding is deliberate and is what the square root exists to tame — see
[The payout](#the-payout).

### The Dahan Remember

The one row that is a **pool** rather than a ladder, and the first thing in the shop to touch
a clock. Fear goes in at 1 Fear a unit, flat and forever; 100 Fear is 1% of haste on the Dahan
strike; 10000 Fear is the cap, at which the Dahan strike twice as often. It is bought in
denominations — 1, 10, 100, 1000, or everything the purse holds — because a pool this deep
cannot be filled a click at a time.

Three things about it are deliberate and worth keeping straight:

- **It asks nothing.** Every other row is a decision about whether the next tier is worth its
  price. This one has no next tier, only more of the same at the same rate, which is what a
  sink is for. Its row shows a percentage where the others show `Tier n`.
- **It is nothing but a sink.** Every other row eventually runs out of rungs worth buying; this
  one takes whatever is left over at whatever rate the player is earning.
- **Its price now outlives its cycle rather than the catalogue.** 10000 Fear was set when the
  Fear shop was the only progression axis and the pool had to absorb income forever. Ascension
  is that axis now, so the pool is just a deep row that gets wiped like every other — deep
  enough that early cycles will not fill it, which makes it scenery for a while rather than a
  trap. The figure is deliberately left where it is until a played cycle says what a cycle
  actually generates. See [Known Gap](#known-gap).

Spending here costs nothing at ascension time, because the payout reads what the cycle
**generated** rather than what is left in the bank. There is no reason to hoard before a
Reclaim and no reason to hold back from the pool — see [The payout](#the-payout).

Costs scale with the tier already purchased so the shop stays a real choice instead of a
flat checklist; the curve is `baseCost * 1.6 ^ tier`, rounded to whole Fear. It is a
placeholder — see
[04-economy-formulas.md](./04-economy-formulas.md#upgrade-cost-curve).

`unlock_<ability_id>` has no row in the shop today, because all four abilities ship in the
starter kit and there is nothing to unlock. The path that reads these keys is implemented
and normalization accepts them, so adding a fifth ability is content work.

### The Shore Holds

`shore_holds` — **1000 Fear, one-off, re-bought every cycle**, gated behind
`presence_shore_holds` (15 Presence) and revealed by owning a power card that lays Defense.

What it does is one sentence: **unused Defend is no longer consumed.** A Defense layer whose
wave is up is docked the attack it stood against and keeps the rest, going back to waiting with
its clock unstarted. Defend 6 that stood against 1 comes out of its wave as Defend 5. The rule,
the four things it has to get right, and why banking it needs no cap are in
[10-power-cards.md](./10-power-cards.md#the-shore-holds); this section is the price.

**Why 1000, double the dearest one-off in the catalogue.** A point of Defend buys one wave
interval of absorption at whatever rate the land is under, so the row is worth a multiple of the
number printed on the card and never more — ×6 on a land under 1 attack, and nothing at all on
a land under 6. The surplus it refunds is therefore a surplus the player has to *create*, by
keeping lands empty. A run that lets stacks sit never sees a refund; a hand-pushed run chasing a
best wave is making the row pay on every land it clears. It buys a playstyle rather than a
number, which is what a milestone price is for.

**Why 15 Presence.** It is the dearest row in the Presence catalogue, nearly twice
`presence_dahan_endure`, and the two prices are one decision: a player who cannot yet field
1000 Fear in a cycle has bought a row that sells them nothing. It is not out of scale with what
Presence is actually spent on either — the card ladder runs 10 / 16 / 26 / 41 / 66 / 105 / 168,
and one of those cards is what reveals the Fear row in the first place.

**Both figures come from a played cycle** rather than from a curve, which makes them the two
best-anchored numbers in this document and still not balanced ones.

## Ascension

The spirit withdraws from the island and returns greater. Everything Fear bought is given
back; what the cycle *generated* is paid out in Presence, which buys rows the Fear catalogue
did not have.

### When it is available

```txt
unlocked when   ascensionPayout(state) >= ASCENSION_UNLOCK_PRESENCE   (5)
offered when    round.status === "ended"
```

Two separate conditions, and both are deliberate.

The unlock reads **what Reclaiming would pay**, so the gate and the reward are the same number.
There is no cycle in which Reclaiming is legal and worthless, and none in which it is worth
taking and refused. In generated Fear the gate is `5^2 * 100 = 2500`, but it is written in
Presence: the threshold belongs in the unit the panel shows the player.

It is therefore **re-earned by every cycle**, which the all-time wave gate it replaces was not.
That is not the wall a per-cycle *depth* gate would have been. What it forbids is a Reclaim that
hands back a whole catalogue for four Presence or fewer — the trade the panel should never
offer — and what it costs is the free Reclaim at the top of a fresh cycle, which paid nothing
anyway. The decision the layer exists to pose is still untouched: everything above 5 is the
player's call.

It is offered **only between rounds**, the same rule the whole of progression follows. That
also removes the question of whether the running round's Fear counts: it has not been banked,
so there is nothing to ask.

Beyond those two, nothing forces it and nothing recommends it. The Fear catalogue is never
finished — see [The shop no longer terminates](#the-shop-no-longer-terminates) — so the player
never runs out of things to buy and is never pushed into ascending by an empty shop. **When to
Reclaim is the decision the layer exists to pose**, and the payout curve is the only thing
that argues either way.

### The payout

```txt
presence = floor( sqrt( meta.cycleFearGenerated / PRESENCE_FEAR_DIVISOR ) )
```

`PRESENCE_FEAR_DIVISOR` is 100. See
[04-economy-formulas.md](./04-economy-formulas.md#the-ascension-payout) for the curve and why
the root is the shape.

Three properties of that one line, each load-bearing:

- **It reads `cycleFearGenerated`, not `meta.fear`.** Spending Fear never costs Presence.
  There is no incentive to hoard before Reclaiming, no reason to leave the pool unfed, and no
  moment where the shop and the ascension panel want opposite things from the player.
- **Granted Fear never counts.** `meta.cycleFearGranted` is a separate field precisely so the
  playtest grant cannot mint Presence. A tool for looking at the game must not be a way of
  progressing through it.
- **It reads banked Fear, which the three ladders multiply.** Deeper ladders make a bigger
  payout, so the Fear layer compounds into the Presence layer. The square root is what keeps
  that from running away.

The panel prints one more figure beside it, `fearToNextPresence`: how much further this cycle
has to run before the payout reads one higher. The root is why it is worth printing — the
payout alone cannot say whether the next Presence is a round away or six, and the rungs grow
apart the whole way up. See
[04-economy-formulas.md](./04-economy-formulas.md#the-gap-to-the-next-presence).

### What Reclaiming does

```txt
cleared:  meta.fear
          meta.cycleFearGenerated, cycleFearGranted, cycleFearSpent
          meta.cycleBestWave
          upgrades.purchased
          round.number  -> 1

kept:     meta.bestWaveReached
          meta.presence (plus the payout), meta.ascensionCount (plus one)
          presenceUpgrades.purchased
          powerCards.owned                (once built - a card is a Presence purchase)
          ui.*      every preference and every toggle
          spirit.*

then:     startRound()
```

`ui.*` surviving is the same rule that carries the language across a save migration: a
preference is not something the player earned, so taking it away is not part of the price. The
auto-cast switches in particular stay where they were set, even though the automations they
switch have just been un-bought — a player who re-buys `auto_wash_away` next cycle gets it back
in the state they last chose, not reset.

`round.number` going back to 1 is flavour rather than mechanics: nothing in the rules reads it
(the difficulty ladder is keyed to the wave, per
[04-economy-formulas.md](./04-economy-formulas.md#unit-stats)), and a new age counting from one
reads better than a run that remembers every attempt.

### Auto-buy

`auto_buy_abilities` spends the round's Energy on the ability bar every tick. **How far it goes
is one cumulative dial**, stored at `ui.autoBuy.mode`, and each rung includes the ones above it.
The order of the rungs is the order the resolver spends in, which is what lets the sheet that
draws them be read top to bottom as a description of what will happen.

| Rung | What it buys | Gate |
| --- | --- | --- |
| `off` | nothing at all | — |
| `unlocks` | the locked kit, cheapest first, then the Innate's tiers to the top of its ladder | — |
| `focus` | the above, with the tiers held to the cap, then Focus with everything left | `presence_river_deepens` |

**The Innate's tiers are not a rung of their own.** They were one, between the unlocks and
Focus, until the [Energy split](#where-the-energy-goes) moved that decision into the Energy
purse: *Energy to: Focus | Innate Tier 2 | Innate Tier 3* answers the same question with the
price of the next tier in view, and a rung as well would be one decision wearing two controls —
which is the thing this dial exists not to be. So the tiers ride the `unlocks` rung with the
rest of the ability bar, and the split says how far only where there is something to divide
against. A save carrying the retired `tiers` is not a mode any more and falls back to the
default, which is the top rung.

It is one dial rather than a master switch plus a scope switch plus a preset picker, because
those would be three controls describing one decision — and three controls can disagree with
each other where a dial cannot. "Spend nothing" and "spend on unlocks only" are rungs of this
same ladder, not settings of their own.

**Unlocks before tiers**, which is neither kit order nor price order across the bar. An unlock
is the cheaper claim on the Energy (5 / 10 / 20 against 40 / 150), and it is what the three cast
automations are waiting on — each of them idles all round on an ability that was never bought.

**Focus last**, and for a harder reason than taste: it is the only one of the three that can
never finish. Unlocks run out and tiers run out, so putting either behind an unbounded sink
would starve it for the whole round.

**The tiers ride the `unlocks` rung rather than the top one**, and that is the whole of what the
Presence gate costs a player who has not paid it. `presence_river_deepens` sells Focus — an
unbounded sink, and the thing the split exists to divide — not the ability bar's own finite
prices. A round that bought the kit and then stopped one rung short of an Innate already in
hand would be a bot that quits half way, not a feature held back; the rung's caption reads
*and Innate tiers* so the sheet says where they are bought. Until the row is owned, then, a
round with auto-buy owned buys the whole ability bar and no Focus, and the Innate climbs to the
top of its ladder unasked.

**Tiers step; Focus drains — down to the reserve.** The tier loop buys at most one rung per
ability per tick, so a dear purchase never empties a purse a cheaper claim wants next tick. The
Focus loop buys until nothing is affordable, because what is unspent when a round ends is
destroyed: leaving Energy in the purse is not prudence, it is waste.

#### The reserve

Running last in the tick is **not** on its own enough to stop Focus starving the two rungs above
it, and the reason is where Energy comes from. A round is fed a few Energy at a time over
minutes, not in lumps. Focus has no ceiling and a floor price of 3, so a resolver that spent
everything each tick would hold the purse between 0 and 2 for the whole round — and the 5 the
cheapest unlock wants, or the 150 the Innate's last tier wants, would never once be on the
table. Ordering fixes what happens *inside* a tick; only a reserve fixes what happens *across*
them.

So Focus may spend the purse down to **the cheapest thing auto-buy still intends to buy that is
not Focus**, and no further. Cheapest-outstanding rather than the whole remaining bill, because
that is what the loops above actually take next: the purse climbs to 5, spends it, reserves 10,
and so on up through 20, 40, 150 — each banked only while it is the next thing wanted, with
everything above it still pouring into the clock.

**This is what makes the Innate cap a decision rather than a label.** The cap is how much the
player is willing to have banked before Focus gets anything. At 3 the round saves toward 150 and
the clock waits for it; at 1 nothing is ever saved toward and the first spare 3 Energy buys a
beat. The risk on the high side is a round that ends with 150 banked and unspent — which is
exactly the trade the cap exists to hand over.

The cap acts **here** rather than in the tier loop, which is what makes "leave the Innate alone"
mean something: a tier the cap refuses is not banked toward, so the Energy falls through to Focus
of its own accord. Both the reserve and the tier loop ask through one predicate
(`autoBuyTierWanted`), so the purse can never be saved for a purchase the loop then declines.

#### Where the Energy goes

`ui.autoBuy.innateCap` counts the way the card does — `3` is Tier 3, the top of the ladder, and
the default, so a save that has never touched it behaves exactly as auto-buy always did. `1`
means "never upgrade it", which is the same statement as "put the Energy into Focus instead".

**It is a split, not a ceiling**, and the two readings only differ where there is something for
the Energy to go to instead. Only the dial's **top rung** has both claims: the tiers are bought
one rung down as well, but Focus is not, so that is the only rung at which the setting is read
and the only one at which its control is drawn. One rung down the tiers are the sole claim on
the Energy and take it to the top of the ladder whatever the cap says — which is the same answer
the hidden control would have given, since there is nothing there to divide against.

The rung rather than the Presence row is what this reads, so a player who owns
`presence_river_deepens` and dials down to `unlocks` gets exactly what a player who has never
seen the split gets. Both have put the same amount of Focus on the table: none.

**The player sets it in the Energy purse**, not in the auto-buy sheet — a segmented row reading
*Energy to: Focus | Innate Tier 2 | Innate Tier 3*, in the middle of the purse between the label
and the total. It divides that total, and the purse is the one line on the page that is about
nothing else; the sheet beside it holds the settings that are about the bot. See
[06-ui-contract.md](./06-ui-contract.md#the-innates-energy-split).

The options are the tiers still **above** the current one, so the control shrinks as the Innate
climbs and is gone once nothing is left to buy. Reaching the target reads as *Focus* again of its
own accord, which is the whole of "buy up to here, then go back to Focus" — no second rule.

**Why the player and not a formula.** An earlier cut of this had the bot decide, comparing what a
tier buys against what the same Energy buys in Focus. It measured correctly and still chose
wrongly, because the input it measures against is wrong: `worth` for a tier is recovered by
inverting its Focus anchor, and the Innate's tier 1 anchor was never derived from what a push is
worth — it was picked so its ladder totals exactly tier 2's price (see `ABILITIES.innate_power`).
Inverting it credits one push at 0.24, two-thirds of a Boon cast, for relocating a single unit
that pays no Fear and no Energy. A tier-1 ladder bought to its floor then reads as almost as good
as tier 2, and the bot declines the upgrade forever. Killing outweighs moving by more than the
anchors say, and until the anchors say so this is the player's call.

**It binds the automation and nothing else.** The tier button on the card ignores it completely:
capping the bot must never take a purchase away from the player's own hand.

One cap covers every tiered ability, because there is exactly one tiered ability. A second one
wants a map keyed by ability rather than a second meaning loaded onto this number.

#### Which rung it buys next

Two orders, at `ui.autoBuy.focusOrder`. Both choose over the same eligible set — unlocked,
allowed, still on its ladder, and affordable *right now*.

- **`value`** (default) — the highest
  [value per Energy](./04-economy-formulas.md#what-a-focus-rung-is-worth).
- **`cheap`** — the lowest price on the board.

Affordability is measured against what [the reserve](#the-reserve) leaves, and is part of the
choice rather than a check after it. The alternative is a bot that stalls all round saving for
the finest rung it has ever seen while cheap ones go unbought, and then hands the round's end a
full purse to burn.

`ui.autoBuy.focusAbilities` is the per-ability opt-out, stored as a list of **refusals only**:
absent means allowed, so a power card drawn for the first time is focusable without the player
having to say so. It is the same `!== false` reading `ui.autoCast` takes, for the same reason.

### The Presence catalogue

Four shapes of row. Three of them **grant** Fear rows outright and forever; two unlock a
capability directly, with no Fear row behind them; one **endows** the next cycle with the Fear
it opens its bank on; and one changes the **pace** of a round without changing anything in it.

| Presence id | Grants | Fear price it retires | Presence cost |
| --- | --- | --- | --- |
| `presence_tide_returns` | `auto_start_round` | 500 a cycle | 2 |
| `presence_river_knows` | `auto_buy_abilities` | 200 a cycle | 3 |
| `presence_all_unbidden` | all five ability auto-casts | 1,025 a cycle | 5 |
| `presence_current_quickens` | Focus, directly — see [04-economy-formulas.md](./04-economy-formulas.md#focus-spending-energy-mid-round-to-shorten-a-cooldown) | — | 5 |
| `presence_river_deepens` | auto-buy's top rung, directly — see [Auto-buy](#auto-buy) | — | 5 |
| `presence_fear_remains` | 50 Fear in the next cycle's bank, per rung — **ten rungs**, see [04-economy-formulas.md](./04-economy-formulas.md#the-endowment-and-what-it-is-worth-against-holding) | — | 1 a rung |
| `presence_deep_water_comes` | the opening of every round at 50x, as far as 10 / 15 / 20% of `meta.bestWaveReached` — **three rungs**, see [02-core-loop.md](./02-core-loop.md#pacing) | — | 3 / 4 / 5 |
| `presence_dahan_endure` | the right to restart a full `dahan_remember` for +1 Dahan damage, once a cycle — see [04-economy-formulas.md](./04-economy-formulas.md#the-claim-the-dahan-find-their-strength) | — | 8 — **locked, see below** |
| `presence_shore_holds` | the right to buy `shore_holds` for 1000 Fear a cycle — see [The Shore Holds](#the-shore-holds) | 1000 a cycle, when bought | 15 |

### What Presence grants, and what it gates

`presence_dahan_endure` brings back something this catalogue deleted, so the rule it comes with
matters more than the row does.

`presenceUnlock` was removed because a Presence row that gated an **automation** asked for the
Fear again every cycle, and an outright grant beat it by more than an order of magnitude (see
[the discount-ladder note](#what-a-presence-row-does-to-the-fear-catalogue) and the long comment
above `PRESENCE_UPGRADES`). That argument does not reach a row that changes what the Dahan do:
re-earning power every cycle is the Fear shop's entire job, and there is no row here to hand
over — only a claim to be permitted.

So the line the two cases sit either side of, written down once:

> **Presence grants automations and gates board power.**

A row that saves clicks is handed over for good and never priced again. A row that changes a
number the invaders are measured against is unlocked once, then paid for in Fear every cycle
like everything else on the board. `presence_dahan_endure` is the first row on the second side
of that line, and `ascend` wiping `upgrades.dahanStrength` is what enforces it.

`presence_shore_holds` is the second, and it takes the same rule through the shop rather than
through a claim: it opens a real Fear row, `shore_holds`, which is bought for 1000 Fear and
wiped by `ascend` like every other purchase. That is the `needsPresence` field, and it is the
fourth gate this catalogue has carried — the three before it died because they gated
automations, which is precisely what this one may never do. **Exactly one row carries it**, and
the question to ask of any candidate for a second is the line above: does it save clicks, or
does it change the board? Only the second answer is allowed through.

A gate implies a reveal, and `shore_holds` carries both. `upgradeGateOpen` refuses a purchase
*and* keeps the row off the shelf — `upgradeRevealed` reads it first — while a `revealedBy` on
its own hides and can refuse nothing. The implication runs one way on purpose: a row the Fear
purse cannot buy at any price, standing on the Fear shelf with a dead button, was the shop
apologising for printing it. So the row waits for both halves — a Defense card owned, and
`presence_shore_holds` bought — and until then the Fear shop says nothing about it. The Presence
shop is where it is advertised, and that is where it is bought. `purchaseUpgrade` still asks
`upgradeGateOpen` directly: the refusal is the rule, and hiding the row is only the shop's
telling of it.

Its 8 Presence puts it above the two 5-Presence rows it sits with, because it is the only row
in the catalogue that makes the player stronger *in the fight* rather than opening somewhere to
spend — and 8 lands it past the first three Reclaims, which is where a 30,000-Fear sink wants to
arrive anyway. Unplayed, like every figure here.

### The row is currently locked

`presence_dahan_endure` carries `locked: true` in `PRESENCE_UPGRADES` and **cannot be bought**.
It is the only row in either catalogue that does, and the flag means one thing and nothing more:
the row is drawn in the Presence shop, and it does not sell.

The reason is the paragraph above — 8 Presence for the one row that changes a number the
invaders are measured against is a first pass at a price nobody has played. The row stays
visible rather than being deleted, because a deleted row takes its wiring with it and this one's
wiring is fine: the claim, the doubled pool, the doubled damage and the wipe on Reclaim are all
built and all tested. Re-opening the row is deleting the flag.

What the lock does **not** do, and must not grow into:

- It is not a tier gate and takes no `state`. `presenceUpgradeLocked(presenceId)` answers from
  the catalogue alone — a locked row is locked for every save at every Presence total. The
  moment it reads state it becomes `presenceUnlock` again, which is the shape this catalogue
  deleted.
- It does not take anything back. A save that already owns the row keeps it, keeps the claim,
  and keeps the damage; `presenceUpgradeOwned` answers off the tier as it always did. Locking
  closes the till, it does not repossess.
- It is not a second way to say "maxed". `purchasePresenceUpgrade` refuses on the lock **before**
  it asks about tiers or price, because a locked row has neither.

`presence_fear_remains` is the catalogue's **only repeatable row**, and the only one whose
worth *falls* as the run goes on. Its 50 a rung is flat while cycles grow, so all ten rungs beat
holding the Presence under a ~5,000-Fear cycle and none of them do above it. That is an accepted
late-game sink rather than an oversight — the row exists to compress the shopping prologue of a
cycle, which is a job that stops mattering once cycles are long. It skips no waves: rounds
always start at wave 0, and so they do under `presence_deep_water_comes` below, which hurries
the opening rather than removing it. The lever if it is ever revisited is the 50, not the 1.

`presence_deep_water_comes` is the catalogue's **second repeatable row** and its only one
priced per rung. It is comfort, unambiguously, and it is the one row here that can be *proved*
to be: a fast-forwarded wave pays exactly the Fear an unhurried one pays, blights exactly as
much, and draws exactly the same card, because speed is one multiplication on `dt` and reaches
no rule. No rung of it makes a round worth more than the round before it. What it buys back is
the player's real seconds — at a record of 87 the top rung hands back about three minutes of a
fourteen-minute round.

Two things keep it honest, and both are worth defending if it is ever retuned:

- **The cap is keyed to the record, and floors.** `meta.bestWaveReached` only ratchets up, so
  what the row grants widens on its own between purchases — which is what lets three rungs
  cover the whole game rather than needing a rung per depth. The share stays deliberately small:
  the waves worth handing back are the ones before the round becomes a question, and a row that
  hurried through the part of a round that can be *lost* would be playing it.
- **Its gate is its depth, like `presence_river_deepens` below it.** Nothing can be hand-cast at
  50x — cooldowns tick in game seconds, so the whole kit fires fifty times faster than a hand
  can answer. The row is only free to a player who already owns `presence_river_knows` and
  `presence_all_unbidden`, which is 8 Presence before its own 3 is asked for. The price is not
  asked to be a second gate.

**If it is ever made stronger, the lever is the share and never the speed.** A larger share
hands back more of an opening the player has already proven; a faster speed only coarsens the
tick that is already resolving those waves, and buys less real time per step past 50x than the
step before it.

`presence_river_deepens` is **not** the comfort layer the row it extends is, and the two must
not be read as the same kind of purchase. `auto_buy_abilities` is defended on the grounds that
it spends Energy the round was going to spend anyway; that defence is exactly what fails here.
Energy does not survive a round, so once the unlocks and the tiers are bought, everything the
round earns afterwards is burned at its end. This row is the first thing that turns that
residue into throughput, and the Focus ladders are deep enough to absorb any purse. **It buys
power, not clicks.**

Its gate is its depth rather than its price: it needs `presence_river_knows` for the resolver
and `presence_current_quickens` for the ladders it spends into, which puts it 13 Presence deep
and makes it a third-Reclaim row. It matches `presence_current_quickens` at 5 rather than
undercutting it — a player who has bought the row that opens Focus has already said what they
think of the row that spends it. If a played cycle shows the pair arriving too easily together,
the lever is this row and not the one under it: Focus by hand has to stay reachable before
Focus by itself.

**Ten Presence buys every automation in the game, for the rest of the run.** A granted row is
owned on the far side of a Reclaim: `ascend` empties `upgrades.purchased`, and `upgradeTier`
reads the grant out of the Presence catalogue instead, so the new cycle's first round already
runs itself.

A first Reclaim pays about 5, so it buys the first two with nothing left over — deliberate, and
the reason the other two rows are priced at exactly that payout rather than inside it: the
first ascension should read as an unambiguous win, and the second is where the catalogue starts
asking questions.

**A note on the ordering, which is the one figure here most worth retuning after a played
cycle.** The two dearest automations in the Fear shop are the two cheapest in Presence, so the
first Reclaim ends the hand-played round loop outright and `presence_all_unbidden` — five rows
worth 1,025 Fear a cycle for 5 Presence — waits for the second. Staging it the other way round,
so the first ascension smooths the round and the second stops needing a hand on it, wants
roughly **5 / 8 / 15** in place of 2 / 3 / 5.

**No automation in the Fear catalogue is locked.** Before the grants, `auto_start_round` and
`auto_buy_abilities` sat behind a Presence row and owed their Fear price again every cycle
after it. Both halves are gone: every automation is buyable at its listed price from the first
round of the first cycle, and what Presence sells there is not permission but the end of the
bill. A first cycle that saves 500 Fear can idle itself without ever ascending; what ascending
buys is not having to do it again.

The single exception is `shore_holds`, and it is the exception the rule above predicts: it is
not an automation, it is not handed over, and its Fear price is owed every cycle. Nothing else
in the catalogue carries `needsPresence`, and an automation that ever did would be the mistake
`presenceUnlock` died of.

### Why the discount ladders were deleted

Seven repeatable rows used to sit here, one per automation, each walking its automation's Fear
price down a shared ladder at 5 · 10 · 25 · 50 · 100 · 250 Presence a rung. They are gone, and
the reason is arithmetic rather than taste.

Walking all seven to the bottom cost **515 Presence** and saved **975 Fear a cycle**. Holding
those same 515 Presence instead is **+515% Fear generated**, uncapped, for the rest of the run
(see [Presence](#presence)). Those two break even at about **190 Fear generated in a cycle** —
and the ascension gate will not let a player Reclaim at all until they have generated 2,500. So
the rows lost to *doing nothing with the Presence* by a factor of thirteen at the earliest
moment they could be bought, and by more every cycle after. They were not a weak rung on a good
ladder; they were seven rows that were never correct to buy, which is a worse thing for a
prestige catalogue to contain than no rows at all.

The old design defended a property that went with them: the ladders bottomed out at **10 Fear
rather than 0**, so that an automation stayed "a purchase a cycle makes rather than a switch a
save carries." That is now false by design. What the property was really protecting was a
per-cycle chore, and a prestige layer whose reward is *do the shopping again, slightly cheaper*
is the thing the grants exist to remove.

**Saves are paid back.** `normalizeState` drops the seven dead ids like any other unknown row,
then prices the rungs a save had bought and returns the Presence to the purse — up to 515 of
it, against a replacement catalogue that costs 10. See
[08-acceptance-tests.md](./08-acceptance-tests.md#ascension-and-presence).

## What Is Not Yet Progression

- No additional spirit unlocks.
- No Presence rows beyond the five now implemented. The fifth is the **power card draw**
  in [10-power-cards.md](./10-power-cards.md#buying-the-draw), a repeatable row on the same 1.6
  curve, three cards offered and one kept, 432 Presence for all seven.
- That row is also an answer to the gap this list has been carrying, and the grants are the
  other. A fixed Fear *discount* could not beat the passive +1%-a-point bonus unspent Presence
  returns (see [Presence](#presence)) — which is why the seven that tried are deleted. A grant
  can, because it is worth its rows' price every cycle for the rest of the run rather than once.
  A card does too: 432 Presence
  held is worth about +1.5 Fear/s at a typical income, the four Fear-paying cards produce
  roughly the same **and** lengthen the round earning it. Spending wins by a factor of two or
  three — enough to be the obvious buy, not enough to make holding foolish. See
  [04-economy-formulas.md](./04-economy-formulas.md#these-rows-do-not-out-earn-holding-presence-and-are-not-meant-to)
  for the arithmetic that row was measured against.
- No cap extension, and no row that pays in a *scaling* quantity. The card ladder ends when
  every card is owned; its designed successor — a repeat draw that upgrades a card already held
  — is named in [10](./10-power-cards.md#what-is-deliberately-not-designed) and is not designed.
- No content unlocks beyond the placeholder ability-unlock row above.
- Focus (`round.abilityFocusEnergy`, gated by `presence_current_quickens`) is the one exception to
  "everything in-round resets at round setup" — see
  [04-economy-formulas.md](./04-economy-formulas.md#focus-spending-energy-mid-round-to-shorten-a-cooldown).
  It is still round-scoped, though: what it buys is gone at the next `startRound` exactly like
  every unlock and tier Energy pays for, it is the *unlock* of the capability that is
  permanent, not any purchase made with it.

## Current Design Constraint

Every progression field is meant to be forward-compatible: `upgrades.purchased` can grow new
keys without a schema change, and `meta` can grow new tracked totals the same way the
turn-based build's `progression` object did. What "forward-compatible" obliges an implementer
to do — and the suite that checks it against a save captured from an earlier build — is in
[03-state-contract.md](./03-state-contract.md#older-save-files-keep-working). The short of it:
a schema change is a wipe, so an additive field must not be one.

## Acceptance

- A reader can tell which progression systems are functional today versus placeholder
  content, per [Implementation Microtasks](../tasks/implementation-microtasks.md). ✓
- Fear earned in a round survives that round ending, regardless of outcome. ✓
- A purchased upgrade is still in effect after any number of further rounds, without being
  re-purchased — and stops being in effect the moment the player Reclaims. ✓
- `meta.bestWaveReached` never decreases, not even across an ascension.
  `meta.cycleBestWave` decreases exactly once per ascension, to 0. ✓
- Presence is never earned except by ascending, and never spent except in the Presence
  shop. ✓
- Exactly one Fear row is refused for want of Presence, and it is board power rather than an
  automation. The Fear price is owed again every cycle; the Presence row that opens it is not.

The first four are asserted in `tests/shop.test.js`, including the case that matters most for
a meta loop: a tier bought after round 1 still applies in round 5. The ascension half lives in
`tests/ascension.test.js`.

## The shop no longer terminates

The structural problem this design carried for a long time, and what finally answers it.

The catalogue *ended*: every ladder maxed, every one-off bought, nothing left to buy ever
again. Because the difficulty ladder is keyed to the wave rather than the round (see
[04](./04-economy-formulas.md), and note that nothing reads `round.number`), every round after
that point was identical to the last. The shop was the game's only progression axis, so an
empty shop meant no axis at all. Soft-capping the three Fear ladders postponed it without
fixing the shape, and `dahan_remember` bought time rather than an answer.

Ascension is the answer, and it works by making the catalogue's *size* something the player
buys rather than something the design fixes. A cycle's shop is bounded — every ladder has a
top, and 7,031 Fear finishes the lot — but the bound moves every time Presence buys a row into
it. So the shop is always readable to the end and never actually ends.

Two consequences, both intended:

- **The three ladders could be capped at ten.** They were uncapped for exactly the reason this
  section describes, and the reason is gone. See
  [04](./04-economy-formulas.md#the-ladders-are-capped-at-ten).
- **Nothing tests whether the shop is finished, and nothing should.** The old
  `gatedUpgradesUnlocked` asked that question in order to release the last two rows, and it is
  deleted. A shop that is never finished has no such moment to detect, and a design that
  pushed the player to ascend by running out of things to sell would be taking back the
  decision the layer exists to pose.

Today the Presence catalogue has two rows and neither grows the Fear catalogue by much. The
claim above is about the mechanism, not about the amount of content behind it.

## Known Gap

Progression only turns over if a round produces Fear. It now does unattended: the Dahan
strike fires on its own timer whether or not a land is under attack, so a defended land earns
Fear without the player acting. What is untested is whether it earns *enough*, and whether
`dahan_reinforcement` is priced correctly now that the Blight floor and the concentration cap
have taken the superlinear returns out of a Dahan. See
[index.md](./index.md#known-balance-problems).

Ascension adds a second unmeasured number on top of that one, and it is the more important of
the two: **nobody has played a cycle and read what it generates.** `PRESENCE_FEAR_DIVISOR`
(100) is a guess anchored to "a first Reclaim should pay about 5", and the whole pacing of the
layer rides on it — the unlock included, since `ASCENSION_UNLOCK_PRESENCE` is priced in the
same 5. The playtest tally in the redeem bar
([06-ui-contract.md](./06-ui-contract.md#playtest-tools)) reports `cycleFearGenerated`
directly, which is exactly the measurement needed: play a cycle to the point where a Reclaim
feels earned, read the figure, and the divisor is that figure over 25.

Two related unknowns that the same measurement would settle:

- **Whether shallow rounds out-earn deep ones per real minute.** The payout has no depth term,
  on the argument that Fear income already grows steeply with depth. If it turns out a player
  with `auto_start_round` earns faster by farming wave 1–10 loops than by pushing, the fix is
  to bank only Fear from past some wave floor, not to add a depth term back.
- **Whether `dahan_remember`'s 10000 is now wrong.** It gets wiped like everything else, and
  10000 inside one cycle may be unreachable for a long time. Left alone deliberately until a
  played cycle says what a cycle is worth.
