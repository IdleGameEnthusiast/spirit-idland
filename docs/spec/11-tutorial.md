# 11 Tutorial

## Intent

Teach the first round. Not the whole game — the **loop**: that damage is continuous and waits
for no phase, that Blight is the only clock, that the wooden pieces are the player's, that the
invader track slides, and that losing the round is how progress is made.

This document is the design, and it is **built** — the machine, the eighteen script steps, the
waiting card, the three deferred beats, the gate, Skip, Replay and the spotlight, in
`engine/tutorial.js` and the tutorial section of `ui.js`. The legend (`legendRows`,
[06-ui-contract.md](./06-ui-contract.md#the-legend)) is the reference half of the job and is
deliberately not part of the sequence described here.

## Rules

- The tutorial runs on the **real first round**, not a sandbox. No second board, no fabricated
  state, no code path the rest of the game does not already take.
- It stops the clock by the same seam the fast-forward speeds it up: `effectiveGameSpeed`.
  It never adds a pause of its own, and never writes `ui.gameSpeed`.
- A step that is about doing something advances on the player **actually doing it**, read off
  real state. A step that is about noticing something advances on a click.
- The tutorial is a **registry of steps with triggers**, not a linear script — but it only ever
  runs **forwards**. A step whose moment has not come is skipped, and it is spent the moment a
  later step in its own phase is pinned.
- While a script step is on screen the page **belongs to it**: the card takes clicks, whatever
  the step listed in `allows` takes clicks, and nothing else does. The page does not scroll
  either — the step has already scrolled to what it is about.
- **There is always a card, or the tutorial is over.** A step waiting for a board it has not
  been given yet is still the tutorial talking, and it says so — see
  [the waiting card](#the-waiting-card). A blank screen is not a state the script has.
- Every string is in `i18n.js`, German and English, like everything else the player reads.
- Nothing in `engine/` touches the DOM. A step names a **semantic anchor**, never a selector.

## Why a tutorial at all

Three of this game's rules are invisible on the board and cannot be deduced from watching it.
A player can stare at the island for ten minutes and infer none of them:

1. **There is no attack phase.** Every land holding invaders is under attack every moment
   ([02-core-loop.md](./02-core-loop.md#the-fight)). Anyone arriving from the printed game is
   waiting for a Ravage that never comes; anyone arriving fresh sees numbers move with no
   visible cause. Worse, both consequences accrue as *fractions* — the board looks calm, and
   then a whole Blight lands at once.
2. **A land the Dahan fully hold still seeps.** `BLIGHT_FLOOR_FRACTION` means defence buys
   time and never immunity. Stacking Dahan into a land and walking away is the most natural
   first strategy a player will invent, and it is wrong.
3. **The invader track slides.** Build resolves, then Discover, and *then* what was discovered
   becomes the next wave's Build terrain (`resolveWave`, `shiftInvaderTrack`). A player reading
   only the Build slot cannot see where the next Build lands.

The legend states all three as reference. The tutorial's job is different: it makes the player
*watch each one happen* on the board in front of them, once, in the right order.

## The clock hold

`effectiveGameSpeed(state)` ([engine/round.js](../../engine/round.js)) is already the single
line every clock in the game runs through — the tick, the wave meter, every cooldown, the Dahan
strike. The fast-forward row proves the pattern the tutorial needs: the *effective* speed may
differ from the dial while the dial keeps drawing the player's own choice.

The tutorial hold is that with the sign flipped, and it goes **ahead of the fast-forward
maximum**, so a Presence-hurried opening cannot run out from under a step:

```txt
tutorialHoldsClock(state) ? 0
  : fastForwardActive(state) ? Math.max(dial, FAST_FORWARD_SPEED)
  : dial
```

This is the whole of the engine change. It is also why the tutorial does not violate
[02-core-loop.md](./02-core-loop.md#pacing)'s rule that nothing inside a round waits for player
input: the pacing controls are already the player's, `0x` is already legal, and the round is
not being asked to wait for a decision — it is being read.

### It must say why it stopped

[06-ui-contract.md](./06-ui-contract.md) requires that a stopped clock always names its reason,
and today has three answers: the dial at `0x`, a held wave gate, and the fast-forward. **The
tutorial hold is a fourth**, and it needs no new wave-tile reading: the coach card is on screen,
over the board, saying so in words. But the tile must not claim a countdown is running. It takes
the same treatment `0x` gets.

## What the opening actually looks like

Worth stating, because it is not what one would assume and it shapes the first three steps.

A fresh save is built by `createFreshGameState()`, which calls `startRound()` immediately — so
there is no title screen and `round.status` is already `running` on the first frame. But
`ui.autoProceed` ships **off**, so `startRound` sets `awaitingWave = true`, and `tick()` returns
before resolving anything while `waveGateHeld(state)` is true.

The consequences:

- The board opens **populated** — the opening Discover has already put explorers ashore.
- The board opens **frozen**, and not by the tutorial's doing. Nothing moves, including the
  continuous fight, until the player calls the first wave.
- So the tutorial's opening steps need no hold at all. The game hands them a free pause, and
  the first thing the player must be told is what the button they have not found yet does.

This also means `continuous` — "damage is continuous" — cannot come before the gate is opened,
because until then it demonstrably is not.

## The step machine

### State

```js
state.tutorial = {
  // Every step already retired, by id. A map rather than a list: steps are added between
  // versions, and a save must never re-teach one it has seen because a later one was inserted.
  seenStepIds: {},
  // The step on screen, or null. Held in state rather than in ui.js so a reload mid-step
  // resumes on it - the round it is explaining resumed too.
  currentStepId: null,
  // One number a step took a reading of when it was pinned, for the two steps whose subject is
  // a thing that *changed* rather than a thing that is true - see `strike` and `ability` below.
  // Null for every other step, and cleared whenever a step is retired.
  stepMark: null,
  // The player has handed the clock back to the step in front of them, by pressing a running
  // speed on the dial. Only `strike_ready` reads it, and like stepMark it belongs to the
  // pinned step: taken fresh on a pin, cleared on a retire.
  stepReleased: false,
  // The player pressed Skip. Distinct from having seen everything: it also silences every
  // deferred beat that has not fired yet.
  dismissed: false
};
```

It lives at the top level beside `ui` rather than inside it. `ui.*` is preferences — things the
player set and that survive a wipe. This is progress through content, which is closer to
`meta.*`, but it is not earned and not spent, so it gets its own key rather than diluting either.

### A step

```js
{
  id: "continuous",
  when: (state) => state.round.wavesResolved >= 1,   // may this step appear yet
  holdsClock: true,
  anchor: (state) => ({ kind: "land", id: worstPressureLand(state) }),
  vars: (state) => ({ land: landName(state, worstPressureLand(state)) })
}
```

- `when` gates appearance. Steps fire in registry order among those whose `when` is true.
- `phase` is which half of the loop the step belongs to: `round` while the waves run, `shop`
  between rounds. It scopes forwards-only, waiting, and how long a pin survives.
- `waits` marks a step whose subject is a board that has not arrived yet. It holds the queue
  behind it rather than being passed. See [below](#forwards-only-and-waiting).
- `allows` names the controls that stay clickable while the card is up, as semantic names
  read through the same table the anchors are. Default: none of them.
- `until` is the completion predicate, and a step that has one **has no Next button**. Absent
  means the step advances on a click; present means the doing is what advances it, and nothing
  stands in for the thing itself.
- `mark` is read once, at the instant the step is pinned, into `tutorial.stepMark`. Two steps
  need it, and both for the same reason: their subject is a thing that changed, and a
  predicate over the current state alone cannot see a change.
- `releasedByPlayer` marks the one step that stops the clock and then offers it back. Under it
  `ui.js` may call `releaseTutorialHold`, which sets `tutorial.stepReleased`; every other step
  refuses the call. A flag rather than a reading of `ui.gameSpeed`, because the dial ships at
  `1x` and the press the card asks for is `1x` — there is no value to compare against, only an
  act. See [`strike_ready`](#the-script).
- `anchor` returns `{ kind, id }` where `kind` is `board`, `hud`, `panel`, `bar`, `control`,
  `land`, or `ability`. **`id` is a semantic name — `blightTile`, `abilityBar`, `trackPanel` — or a land
  id, or an ability id.** `ui.js` owns the map from those names to elements, and one name may
  answer with more than one: `waveGate` is the countdown tile and the button that ends it,
  which are one thought in two tiles. Nothing in `engine/` knows a selector.
- `vars` are the substitutions for the step's two strings, so a card can name the land it is
  pointing at or the button it is asking for without a second copy of either.

### The pin

`currentStepId` outranks the registry scan, and that is the point of storing it: a step's
`when` can go false while the card explaining it is still on screen — the defence step's land
can lose its Dahan mid-sentence — and yanking the card away mid-read is the worst possible
answer.

What a pin does **not** survive is its own **phase** ending. A card explaining the fight has
no business standing over a shop, and worse, the steps whose only exit is the thing happening
(`call_wave`, `strike`) could never be retired there at all — the machine would deadlock on a
card with no button. Two exemptions, both narrow:

- A step whose `until` has **just come true** stays pinned until `resolveTutorial` can retire
  it. `next_round` needs this: the thing it waits for is the very thing that ends its phase,
  and without the exemption it would be dropped unseen and offered again at the next round's
  end.
- A deferred beat is exempt outright: it is advisory and outlives the moment it arrived in.

### Forwards only, and waiting

Two rules, and they are the answer to the same failure in opposite directions: a step whose
moment had not come was skipped and left standing, and it was still standing after the
**last** step too.

**Behind** (`tutorialStepIsBehind`). Once anything later in a step's own phase has been
retired, that step is over — offered no more, whether it ever got to speak or not. A card
about one land in the middle of the fight arriving after the tutorial has visibly finished is
worse than the lesson it carries. It is a **pure read** over `seenStepIds` rather than a sweep
that writes it, for the same reason `activeTutorialStep` is one: the renderer asks this.

**Waits** (`step.waits`). The other direction, and the one the board forces. Several steps of
the fight have a subject the board may not be carrying yet — a land under attack, a land with
Dahan under attack, a land the Dahan can strike in, a bar with something castable in it — and
the opening board genuinely does not co-operate: the Dahan clear the landing party during the
first countdown, and wave 1's Discover can find every one of its lands unreachable
(`landAcceptsExplorer`). Under "behind" alone, running the rest of the fight past them would
spend the lot. So a `waits` step holds the queue instead: nothing behind it is offered, no
clock is held, and the round runs on until the wave that gives it something to say. The wait
costs a wave or two and cannot deadlock — waves keep coming, and the phase ending releases it
either way.

### The waiting card

What a wait shows while it waits, and the fix for the one thing it used to show, which was
nothing at all.

The old answer was an empty screen: no card, no gate, and the round left to run. On the
shipped save it does not run — `ui.autoProceed` is **off**, so the island is standing still
behind a wave gate the player was told about once, five cards ago, and told nothing about
since. The tutorial had visibly stopped talking, the board had visibly stopped moving, and the
way out was to guess. It was also the hole the cast step deadlocked through: with the page
ungated, a player casting into the silence arrived at the card asking for a cast with every
cooldown already spent, under a hold that stops cooldowns running out.

So the wait has a card. It is **not a step** — never pinned, never retired, carrying no id a
save could hold — and there is one of it rather than one per waiting step, because what the
player has to do about it is the same either way:

| | |
| --- | --- |
| Says | keep the waves coming; the next card needs a board the island has not produced yet |
| Anchor | `hud:startNextWaveBtn` — the one control that moves a still island |
| Holds the clock | **no.** The clock is what it is waiting on |
| Gates the page | **yes**, like a script step |
| Allows | `startNextWaveBtn`, `lands`, `landDetail` — and deliberately **not** `abilityBar` |
| Advances on | the board arriving. No Next, and no number in the step count |

`tutorialWaitingOn(state)` is the reader: the same scan `activeTutorialStep` runs, stopped one
line earlier, answering with the step that is holding the queue. `tutorialCard` falls through
to the waiting card when it finds one.

Both are scoped to the phase, and that is load-bearing: a round lost on wave two retires the
shop's steps, and the fight's remaining steps have to survive that to be taught on the next
round rather than be spent by a shop opening.

The two together are why **every** step of the round phase carries `wavesResolved >= 1`,
including the ones that would read fine on a still board. One that could pin before the wave
was called would leave `call_wave` behind it — and the wave gate and the tutorial hold would
then be stopping the same clock with nothing left on screen able to start it again.

### Functions

`activeTutorialStep(state)`, `tutorialWaitingOn(state)`, `resolveTutorial(state)`,
`advanceTutorial(state)`, `releaseTutorialHold(state)`, `dismissTutorial(state)`,
`restartTutorial(state)`, `tutorialHoldsClock(state)`, `tutorialCard(state)`. All in `engine/tutorial.js`, loaded after `engine/round.js` and before
`engine/save.js`; it is in the load list of **both** `index.html` and `tests.html`, and its
names are in `engine/exports.js`.

The split between the two that matter is worth stating. **`activeTutorialStep` is a pure
read** — every countdown in the game reaches it through `tutorialHoldsClock`, and a getter the
renderer calls ten times a second must not be moving state underneath itself.
**`resolveTutorial` does the writing**, and it is called first thing in `tick()`, ahead of
every early return that function has: the opening steps run behind a held wave gate and most
of the rest run on a clock they have themselves stopped, so a tutorial that only advanced on
credited seconds would never advance at all.

## The script

Eighteen steps in two phases: fifteen while the first round runs, three in the shop it ends
in. The `holds` column is whether that step stops the clock while it is on screen; the
`allows` column is what stays clickable underneath it.

| # | id | holds | anchor | allows | What it says | Advances on |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `language` | gate | `control:languageToggleBtn` | `languageToggleBtn` | The game opens in English. This is the button that changes it, and this card changes with it | click |
| 2 | `welcome` | gate | board | — | The island, and eight lands. The invaders are already ashore — the round opened by landing them | click |
| 3 | `pieces` | gate | `panel:landDetail` | `landDetail` | Points at the legend already standing there. Explorer, Town, City — and the wooden pieces are **yours** | click |
| 4 | `call_wave` | gate | `hud:waveGate` | `startNextWaveBtn` | Nothing has moved yet, because the wave is waiting for you. Press it | `wavesResolved >= 1` |
| 5 | `continuous` | yes | `land:` worst pressure | — | **There is no attack phase.** This land is under attack right now, and has been since the wave landed. Watch the bar | click |
| 6 | `bars` | yes | `land:` same land | — | The bar fills, and only a full bar costs a piece. That is why the board looks calm and then suddenly is not | click |
| 7 | `blight` | yes | `hud:blightTile` | — | This is the only way the round ends. It will end. That is the game | click |
| 8 | `dahan` | yes | `land:` `defendedPressureLand` | — | Your Dahan cancel what they can here — and it **still** seeps. Defence buys time, never immunity | click |
| 9 | `strike_ready` | yes | `control:speedGroup` | `speedGroup` | The next thing is a clock, and a clock has to be watched from the top. Time is stopped — start it yourself | `stepReleased` |
| 10 | `strike` | released | `hud:dahanTile` | `speedGroup` | Their other job, on their own clock. Watch the axe bar fill, and the Dahan in *this* land swing when it wraps | the strike lands |
| 11 | `track` | yes | `panel:trackPanel` | — | Build resolves, then Discover, then the track **slides** — the Discover slot is where the next Build lands | click |
| 12 | `ability` | yes | `bar:abilityBar` | `abilityBar`, `lands` | Cast one. It costs nothing but its cooldown | any ability's `cooldownRemaining > 0` |
| 13 | `kit` | yes | `bar:abilityBar` | — | How to read a card: the whole kit is here from the start, locked entries carry their Energy price, the sweep is the cooldown | click |
| 14 | `energy` | yes | `panel:abilitiesPanel` | — | Where Energy comes from, and the three things it is spent on. None of it survives the round | click |
| 15 | `push` | yes | `ability:` `pushAbilityId` | — | A push kills nothing. It moves the damage somewhere else, and where is the whole decision | click |
| 16 | `round_lost` | no | `panel:shopPanel` | — | The Fear survived the loss. That is the progression | click |
| 17 | `fear_shop` | no | `panel:upgradeList` | `upgradeList` | Everything on this shelf is permanent, and it is the whole of the progress | click |
| 18 | `next_round` | no | `panel:roundControls` | `startNextRoundBtn` | Press it. That is the loop: play until Blight calls it, spend, repeat | `round.status === "running"` |

Notes on the ones that are not obvious:

- **The language step is first because everything after it is read in whatever it decides.**
  The game ships in English (`createFreshGameState`), and a player who wanted German used to
  get the whole script in a language they had not chosen before ever finding the toggle. It
  allows that one control and nothing else, and pressing it rewrites the card in place —
  `patchTutorial` keys its render on the language as well as on the step id — which is the
  whole demonstration. It holds no clock: like the two steps after it, it does not have to.
- **Step 5 must not be reachable before a wave has resolved.** Its `when` is the same predicate
  `call_wave` advances on. Before that the board really is still, and the step would be a lie.
- **Step 8 wants a land that is actually held, and settles for a defended one.**
  `heldPressureLand` needs the Dahan's damage to match the whole attack, which the opening
  board produces on some waves and not others. `defendedPressureLand` falls back to any land
  with Dahan standing under attack: the floor under a half-covered land makes the point at
  least as well as the floor under a fully covered one, and every wave it waits for is a wave
  the player spends staring at a card that is not there.
- **Steps 9 and 10 wait for a board the strike will land on.** `strikeableLand` is Dahan
  sharing a land with invaders, read off the same shape `resolveDahanAttack` skips on — a wrap
  over an island where nothing can be struck teaches the wrong thing about the right clock.
  Step 8's predicate implies it and the clock is held between them, so in practice they fire
  together or not at all.
- **Step 10 lets the clock run rather than holding it.** It is the one step whose subject is a
  countdown, and a frozen countdown teaches nothing. It is safe to release: the strike interval
  is 20 game seconds and Blight cannot end a round from wave 1 in that time.
- **Step 9 exists because the countdown cannot be watched from halfway.** Everything before it
  holds time still, so step 10 was released onto whatever was left of the axe bar at the moment
  the fight was frozen — which for a player who reached it the long way round is two seconds of
  a swing, read as a glitch rather than as a clock. So the hand-over is deliberate: step 9
  stops the clock, says so, leaves the **speed dial** live, and is retired by
  `releaseTutorialHold` when the player presses a running speed. The dial rather than a Next
  button, because what the step is handing over *is* the clock and the dial is the control that
  owns it — and because `2x` is in the same press for anyone who does not want the full twenty
  seconds. It does **not** wind the bar back: nothing about the round is fabricated, and with
  every step from `continuous` on holding the clock, the bar the player is handed is very
  nearly the full one anyway.

  `0x` is not a hand-over, and `ui.js` is where that is decided: it calls
  `releaseTutorialHold` only for a chosen speed above zero. The engine cannot tell the
  difference and should not try — `0x` is a legal dial position and the step keeps the dial
  live through step 10 for exactly that reason.

  "The axe bar wrapped" has no flag to read, so the step's `mark` is the round-time the next
  strike falls due at — `elapsedSeconds + dahanAttackRemaining` — and `until` is
  `elapsedSeconds` reaching it. Comparing the countdown against its own opening value was the
  first answer and it was wrong: a step pinned on a bar that had just refilled would be
  comparing against the interval itself, which nothing after a wrap ever exceeds, and the
  machine would sit on that card forever.
- **`continuous`, `bars` and `dahan` gate their `when` on there being a land to point at.** `worstPressureLand`
  answers `null` on a board whose invaders have all been cleared, and a card anchored on
  nothing is a card pointing off the edge of the island. `continuous` and `bars` share one
  picker rather than storing the land between them: the first of them holds the clock, so the
  board has not moved.
- **Step 12 reads a count rather than an event.** Its `mark` is how many abilities were cooling
  when the card appeared. The step holds the clock, so no cooldown ticks down while it is up
  and the count can only rise — which makes "more than were cooling then" exactly "the player
  cast one".
- **Step 12 also waits for a bar it can be answered from.** That same held clock is a trap the
  other way round: pinned over a kit where every entry is cooling, the card asks for a cast
  that cannot be made and then stops the only clock that could make it possible. It was a real
  deadlock, reached by casting an ability before the step that asks for one. So its `when`
  carries `castableAbilityId` — unlocked, off cooldown, and with a legal land where it needs
  one, the same three conditions `triggerAbility` refuses on — and it waits, clock running,
  until the bar can answer it. The other half of the fix is that there is nowhere left to cast
  from early: [the waiting card](#the-waiting-card) gates the ability bar shut.
- **Step 12 waits for a real cast.** A Next button here would let the player finish the tutorial
  without ever having found the bar. The card points directly at it, and the board's own dimming
  of illegal targets does the targeting half — which is why it is the one step of the fight
  that allows the island as well as the bar: a targeted cast is two clicks and the second is on
  a land.
- **Steps 13 to 15 are the three questions a first cast leaves behind** — what the other cards
  are, what the purse above them is for, and why the thing that just happened killed nothing.
  Three cards rather than one: a player reading all three at once reads none of them.
  `pushAbilityId` finds the push in the player's own hand by reading `pushCount` off the record
  rather than by naming an ability, so the kit stays content.

### The shop phase

Between step 15 and step 16 the tutorial says **nothing at all**, and that silence is the point:
the round it has just taught is the player's to lose, and losing it is what the last three steps
are about. They wait for `round.status === "ended"`, however long that takes.

None of the three holds the clock. The shop has to stay able to start the next round on its own
— `resolveAutoStartRound` runs on credited seconds — so a hold here would look like a bought
automation being broken.

`round_lost` used to be a deferred beat, and it is in the script now for the same reason it was
always the most important card in it: it is what the product intent leans on hardest
([01-product-intent.md](./01-product-intent.md#current-session-promise)) and the thing a player
is least likely to work out unaided, because every other game has trained them to read a loss as
a failure rather than as the payout. `next_round` then closes the loop `call_wave` opened — that
step asked for a wave, this one asks for a round.

## The deferred beats

Same registry, `when` predicates that may not come true for an hour. These are the layers the
script cannot reach and that are more confusing than the fight is:

| id | fires when | teaches |
| --- | --- | --- |
| `energy_dies` | `round.number >= 2` and running | Energy and everything it bought are gone. Fear is not. That is the whole difference |
| `first_card` | `cardsInHand(state).length > 0` | A card is an ability that had to be survived to |
| `reclaim` | `canAscend(state)` first true | What Reclaim takes and what it pays |

They sit **after** the eighteen in the registry, so an unseen script step always outranks a
beat, and they are the only steps in the registry that are not gated on one phase or the other.

None of them holds the clock, and none of them **gates the page** either. That is the whole
difference between a beat and a script step: a beat arrives in the middle of a round the player
is already playing, and taking that round hostage to a card they did not ask for is the one
thing it must not do. `card.gated` is `false` for all three, and `ui.js` reads it.

## Division of labour with the legend

Two surfaces, and the split is strict:

| | Legend | Tutorial |
| --- | --- | --- |
| Answers | "what is this symbol, what is this number" | "what just happened, and in what order" |
| Lives | land panel, resting face, always reachable | over the board, once |
| Lifetime | forever | until seen |
| Owns | the arithmetic | the sequence |

A step may **point at** the legend — `pieces` does — but must not restate it. The moment a
tutorial card quotes a figure the legend also quotes, there are two copies of one number and
one of them will be wrong later.

## Skip, replay, and the veteran save

- **Skip** is on every card, and it skips the **whole tutorial** rather than the card in front
  of it: it sets `dismissed`, which silences the rest of the script and the deferred beats
  alike. Its label says so — "Skip tutorial", not "Skip" — because a one-word Skip beside a
  Next reads as skipping this card.
- **Replay** sits in the footer beside the save controls — the row that already holds the
  things that are about the save rather than about the round. It clears `seenStepIds` and
  `dismissed`. It does **not** start a new round: the deferred beats will find their own
  triggers again, and the script waits for the next round honestly.
- **A veteran save is not taught.** `normalizeState` merges the base over the input, so a save
  written before `state.tutorial` existed would otherwise load with the fresh default and teach
  the game to someone who has been playing it for a week. See [Decisions](#decisions).

## Text

A `tutorial` group in `i18n.js`, keyed by step id, German and English. Two strings per step
(`title`, `body`) plus the three controls (`next`, `skip`, `replay`).

House rules apply unchanged: real umlauts, UTF-8 without a BOM, and **no number written into a
string that the engine also knows**. A tutorial step that hardcodes "25%" is the same bug the
legend was built to avoid — if a step needs a figure, it is substituted through `template()`
from the same helper the board reads.

## Acceptance tests

A new `tests/tutorial.test.js`. The machine is pure state, so all of this runs headless:

- A fresh game opens in English on `language`, and `tutorialHoldsClock` is false while the wave
  gate already holds it (the tutorial must not claim credit for a stop it did not cause).
- Advancing through the eighteen script steps in order retires each id exactly once, the shop
  phase included — which means the walk has to lose a round to reach the end of it.
- `strike_ready` holds the clock, spends no part of the axe bar while it is up, and is retired
  only by `releaseTutorialHold` — which every other step refuses.
- The cast step does not pin over a bar where everything is cooling, and holds no clock while
  it waits for one that can answer it.
- A held queue shows the waiting card rather than an empty screen: gated, no clock, no Next,
  no step number, the wave button and the lands allowed and the ability bar not.
- `tick()` credits **zero** game seconds while a holding step is on screen, at every dial
  position including a fast-forwarded opening.
- Releasing the hold resumes the round with the same board it froze — no wave resolved, no
  Blight gained, no cooldown ticked.
- A step whose `when` is false is skipped, and is **spent** the moment a later step in its own
  phase is pinned — a card from the middle of the fight never arrives after the last one.
- The sweep is phase-scoped: a round that ends on wave two pins `round_lost` and leaves every
  unseen step of the fight standing for the next round.
- A script card names what it leaves clickable and a deferred beat names nothing, because a
  beat gates nothing at all.
- `next_round` is retired by the round actually starting, not by the card being dropped when
  its phase ends underneath it.
- `dismissTutorial` silences the deferred beats as well as the script.
- Every step id has non-empty `title` and `body` in **both** languages — the check that catches
  a step added in German only.
- A save round-trips `tutorial` intact, and a save without the key loads to the agreed default.

## Decisions

Three were open before the first line of code, and all three went the way this document
recommended. Three more were settled by the first playthrough, and they are below them.

1. **Do existing saves get taught?** No, and not by `dismissed` either. A save with no
   `tutorial` key at all and `meta.bestWaveReached > 0` loads with the whole script already
   in `seenStepIds`, which retires exactly what a veteran does not need while leaving
   the deferred beats live — someone who has never seen Reclaim explained still benefits from
   that one. A keyless save that has never finished a round is taught from step one. See
   [03-state-contract.md](./03-state-contract.md#normalization-requirements).
2. **Hard hold, or advisory?** Hard for the script, advisory for the deferred beats. The round
   the script is teaching is real and would be lost while the player reads it; the beats
   arrive in the middle of a round already being played. The shop phase is the one part of the
   script that holds nothing, because the shop has to stay able to start the next round.
3. **Does the cast step wait for a real cast?** It waits. No timeout, and no fallback Next button:
   the card is anchored on the bar itself, the layer takes no pointer events, and the board's
   own dimming of illegal targets does the targeting half. A player who cannot find the bar
   with a spotlight drawn around it has Skip.

The three the first playthrough settled:

4. **Does a skipped step come back?** No. It was left standing so it could wait for a board
   with something to teach on, and what it actually did was arrive after the tutorial had
   visibly finished — `dahan` turning up behind `push`, about a land nobody was looking at any
   more. The script runs forwards, and the steps that genuinely need a particular board wait
   in place for it instead of being run past. See
   [Forwards only, and waiting](#forwards-only-and-waiting).
5. **Does the tutorial take the page while it is talking?** Yes, for the script. It was
   already dimming everything but the step's subject and then letting all of it be pressed
   anyway, which is how a player calls the first wave out from under the card explaining that
   the island is standing still. A step now lists what it wants live and the rest is inert,
   scrolling included. A beat still takes nothing.
6. **Where does the script stop?** At the end of the loop, not at the end of the fight. The
   ten steps taught a round and then went quiet, leaving the shop — the thing the whole round
   is played for — to a single deferred beat. The shop phase is three steps of the script now,
   and the player reaches it the only way there is: by losing the round they were just taught.

The three the second playthrough settled:

7. **What language does the game open in?** English, with the toggle as the script's first
   card. The alternative was to keep German as the default and leave the toggle to be found;
   what that produced was a player reading seventeen cards in a language they had not picked.
   The card costs one click and it demonstrates the control it is about.
8. **Does the tutorial ever show nothing?** No. A `waits` step used to hold the queue with an
   empty screen, which on the shipped manual gate is a still island and no instruction — and
   it was the hole the cast step deadlocked through, because an ungated page is a page whose
   ability bar can be spent before the card that asks for it. The wait has a card now, and that
   card gates the bar. See [The waiting card](#the-waiting-card).
9. **Who starts the clock for the countdown?** The player, on the speed dial. Releasing it
   automatically meant releasing it onto whatever was left of the axe bar, which is sometimes
   two seconds. Winding the bar back was the other candidate and was refused: the tutorial
   teaches the real round and does not fabricate its state. Stopping and offering the clock
   back costs one press and fabricates nothing.
## Milestones

All four are built.

- **M0** — the machine and `tests/tutorial.test.js`. The hold, the predicates and persistence,
  proved headless.
- **M1** — the first round's steps.
- **M2** — the deferred beats.
- **M3** — the spotlight cutout, Skip, and the footer's Replay.
- **M4** — the rework the first playthrough asked for: forwards-only and waiting, the gate
  and its auto-scroll, the three steps about the kit, and the shop phase.
- **M5** — the rework the second playthrough asked for: English by default with the toggle as
  step one, a ring that stops at the board's vitals strip instead of ringing it, the countdown
  handed over on the speed dial, the waiting card in place of a blank screen, and the cast step
  taken out of the deadlock it could reach.

The legend was M1's other half and was built ahead of all of them.

## What the view adds

`ui.js` owns everything below, and the rules it holds itself to are in
[06-ui-contract.md](./06-ui-contract.md#the-tutorials-coach-card).

- `TUTORIAL_ANCHORS` is the map from a step's semantic name to an element, and the only place
  the two are joined — for what a step points at and for what it leaves clickable alike. A
  `land` or `ability` anchor is not in it: neither is a fixed node, each is one of a set named
  by id. One entry may answer with **several** nodes, and the spotlight then rings the group:
  `waveGate` is the countdown tile and the button that ends it.
- **The gate.** While a script step is up, capture-phase listeners on the document drop every
  pointer and key event that did not land on the card or on something the step allowed. Done
  that way rather than by disabling controls or covering the page: nothing in the game has to
  know the tutorial exists, no button changes its own state, and the moment the gate lifts
  every handler underneath is exactly as it was. Tab still walks; nothing it lands on outside
  the gate can be pressed.
- **The page does not scroll under a gated card, and scrolls itself when one arrives.** A new
  step brings its anchor into view once — the legend is under the map and the wave gate is over
  it, and asking the player to find either while a card explains it is asking them to scroll
  away from the card. After that, wheel, touch and the scrolling keys are refused: the
  spotlight is a fixed rectangle measured against the page, so a page moving underneath it is
  a ring visibly chasing the thing it is drawn around.
- The spotlight is a ring of shadow around a hole — one element, `box-shadow` spread in `vmax`
  — rather than four panels or an SVG mask. The layer takes no pointer events and only the card
  takes them back, so the control a step points at stays clickable through the dim.
- The anchor rect is **clamped to the viewport**. Two of the anchors are panels taller than the
  screen, and an unclamped hole loses the ring that makes it read as a hole.
- The card places itself below its anchor, above it, or beside it — and beside is tried *first*
  for an anchor taller than half the screen, because for those two steps every vertical
  placement lands the card on the panel it is asking the player to look at.
- The spotlight slides between anchors, but not on the frame it first appears on: with nothing
  to slide from it would travel in from the corner of the page. It does not slide while the
  auto-scroll is running either — a transition on a value changing every frame is a ring
  permanently a few frames behind its anchor.
