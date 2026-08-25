# 11 Tutorial

## Intent

Teach the first round. Not the whole game — the **loop**: that damage is continuous and waits
for no phase, that Blight is the only clock, that the wooden pieces are the player's, that the
invader track slides, and that losing the round is how progress is made.

This document is the design, and it is **built** — the machine, the twenty script steps, the
waiting card, the three deferred beats, the gate, Skip, Replay and the spotlight, in
`engine/tutorial.js` and the tutorial section of `ui.js`. The legend (`legendRows`,
[06-ui-contract.md](./06-ui-contract.md#the-legend)) is the reference half of the job and is
deliberately not part of the sequence described here.

## Rules

- The tutorial runs on the **real first round**, not a sandbox. No second board, no fabricated
  state, no code path the rest of the game does not already take.
- It stops the clock by the same seam the fast-forward speeds it up: `effectiveGameSpeed`.
  It never adds a pause of its own. It does put the **dial** on `0x` while it holds, and
  hands back what it borrowed the moment it stops — see [The dial](#the-dial).
- A step that is about doing something advances on the player **actually doing it**, read off
  real state. A step that is about noticing something advances on a click.
- The tutorial is a **registry of steps with triggers**, not a linear script — but it only ever
  runs **forwards**. A step whose moment has not come is skipped, and it is spent the moment a
  later step in its own phase is pinned.
- While a script step is on screen the page **belongs to it**: the card takes clicks, whatever
  the step listed in `allows` takes clicks, and nothing else does. The **language toggle** is
  the one exception, and it is never locked: the tutorial's own first card asks the player to
  choose a language, and a choice that can only be made once, in the first ten seconds, is not
  a choice. See [`allows`](#a-step). The page does not scroll
  either — the step has already scrolled to what it is about, and that has to hold for **every**
  way a page scrolls, the card's own surface and the browser's scrollbar included. See
  [Holding the page still](#holding-the-page-still).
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
2. **A land the Dahan fully hold still seeps, and the stack is spent paying for it.**
   `BLIGHT_FLOOR_FRACTION` means defence buys time and never immunity, and `landPressure` takes
   Dahan at a flat rate whatever the stack's depth — so a stack buys time exactly in proportion
   to its size. Stacking Dahan into a land and walking away is the most natural first strategy
   a player will invent, and what it actually is is a clock, not a wall. The card used to call
   it wrong outright, which was itself wrong: it works, at a price nothing on the board states.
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

### The dial

The hold above stops the island whatever the dial says, and for a long time that was the whole
design: the tutorial writes no setting it did not set, and the dial keeps drawing the player's
own choice. What it produced on screen was a **speed dial reading `1x` over an island that had
not moved in four cards**, and then, two cards later, `strike` asking the player to start time
again on a control already lit at `1x`. The `cooldown` peek was worse than misleading: a player
sitting at `0x` — which is where step 7 asks them to be — had the hold lifted onto a dial that
was still zero, so the card said "the clock was let run for a second or two" over a sweep that
had not moved.

So the tutorial **borrows the dial** rather than overruling it. `syncTutorialDial` runs at the
end of `resolveTutorial`, on the step that is actually going to be on screen:

- A step that holds the clock parks whatever the dial reads into `tutorial.dialParked` and puts
  `0x` in its place.
- The debt is paid the instant nothing is holding — a retire, a phase change, Skip — and paid
  **only into a dial still sitting on the `0x` the tutorial put there**. A player who braked
  under a card that lets them keeps their brake.
- **A press of the dial cancels the debt.** `setGameSpeed` is the player's door and clears
  `dialParked` on the way through; `syncTutorialDial` writes `ui.gameSpeed` directly, so its own
  writes do not cancel themselves. The player has just said what they want, and handing them
  something else back a card later would be the tutorial overruling them after all.

Everything on screen then agrees: the island is still, the dial says `0x`, and pressing a speed
is what starts it — which is exactly what the cards say. It also means `cooldown` is handed back
a running speed, because the step before it parked one.

The wave gate is deliberately **not** covered by this. The opening steps stand over an island
the gate is holding, and a dial forced to `0x` there would leave `call_wave` asking for a press
that cannot start anything. The gate names its own stop on the wave tile.

### It must say why it stopped

[06-ui-contract.md](./06-ui-contract.md) requires that a stopped clock always names its reason,
and today has three answers: the dial at `0x`, a held wave gate, and the fast-forward. **The
tutorial hold is a fourth**, and it needs no new wave-tile reading: the coach card is on screen,
over the board, saying so in words. But the tile must not claim a countdown is running. It takes
the same treatment `0x` gets.

## What the opening actually looks like

Worth stating, because it is not what one would assume and it shapes the opening steps.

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
  // Whether this save may be taught at all. False by default, and set by exactly two things:
  // createFreshGameState and restartTutorial. See "When the tutorial is allowed to run".
  armed: false,
  // Every step already retired, by id. A map rather than a list: steps are added between
  // versions, and a save must never re-teach one it has seen because a later one was inserted.
  seenStepIds: {},
  // The step on screen, or null. Held in state rather than in ui.js so a reload mid-step
  // resumes on it - the round it is explaining resumed too.
  currentStepId: null,
  // One number a step took a reading of when it was pinned, for the three steps whose subject
  // is a thing that *changed* rather than a thing that is true - see `strike`, `ability` and
  // `cooldown` below. Null for every other step, and cleared whenever a step is retired.
  stepMark: null,
  // The player has handed the clock back to the step in front of them, by pressing a running
  // speed on the dial. Only `strike` reads it, and like stepMark it belongs to the pinned
  // step: taken fresh on a pin, cleared on a retire.
  stepReleased: false,
  // The dial position the tutorial borrowed while a step holds the clock, or null when it has
  // borrowed none. See "The dial" below.
  dialParked: null,
  // The player pressed Skip. Distinct from having seen everything: it also silences every
  // deferred beat that has not fired yet.
  dismissed: false
};
```

It lives at the top level beside `ui` rather than inside it. `ui.*` is preferences — things the
player set and that survive a wipe. This is progress through content, which is closer to
`meta.*`, but it is not earned and not spent, so it gets its own key rather than diluting either.

### When the tutorial is allowed to run

**No part of the tutorial — no card, no waiting card, no deferred beat, no clock hold — appears
unless `tutorial.armed` is true.** Two things set it, and nothing else does:

| Armed by | Which is |
| --- | --- |
| `createFreshGameState` | The player started a new game: first-ever load, a wiped save, or a migration that could not carry the old one |
| `restartTutorial` | The player pressed **Replay the tutorial** in the footer |

Every other route into a state leaves it false: a save off disk, a hand-built state in a test,
an imported save someone else wrote. A save written before the flag existed — which is every
save written before the tutorial did — has no `armed` in it and so loads silent.

`activeTutorialStep`, `tutorialWaitingOn` and `resolveTutorial` each open with the same guard,
so there is one place the answer is decided and no reader can forget to ask.

`armed` and `dismissed` are different questions and both are kept. `dismissed` is a player who
was offered the tutorial and pressed Skip; `armed` is a save that was never offered it. Replay
clears the first and sets the second, and it has to be able to overrule `armed` rather than
being gated behind it — the button is the whole of the answer for a veteran who wants the
tutorial after all.

This replaces reading `meta.bestWaveReached` to guess at a save's history. The guess was right
about the common cases and wrong about the awkward ones — a player who had wiped and started
again read as a beginner, a player who had never survived a round read as one forever — and a
flag written at the moment the game began cannot say the wrong thing later. Inferring it from
the board instead ("no Fear, no waves behind it") is worse still: that is true of a fresh game
and equally true four seconds into a round the player is halfway through, so a reader written
that way would go quiet in the middle of the script the first time the board went well.

### A step

```js
{
  id: "continuous",
  when: (state) => tutorialClockHasRun(state),       // may this step appear yet
  holdsClock: true,
  anchor: (state) => ({ kind: "land", id: worstPressureLand(state) }),
  vars: (state) => ({ land: landName(state, worstPressureLand(state)) })
}
```

- `when` gates appearance. Steps fire in registry order among those whose `when` is true.
- `holdsClock` is whether the card stops the round while it is up. Usually a flag; for the two
  steps that let the board run and then take it back — `pause` and `cooldown` — it is a
  **predicate over the state**, read through `tutorialHoldsClock` like every other. It is a
  pure read: every countdown on screen reaches it through `effectiveGameSpeed`.
- `phase` is which half of the loop the step belongs to: `round` while the waves run, `shop`
  between rounds. It scopes forwards-only, waiting, and how long a pin survives.
- `waits` marks a step whose subject is a board that has not arrived yet. It holds the queue
  behind it rather than being passed. See [below](#forwards-only-and-waiting).
- `allows` names the controls that stay clickable while the card is up, as semantic names
  read through the same table the anchors are. Default: none of them — plus
  `TUTORIAL_ALWAYS_ALLOWED`, which every gated card gets whether it names it or not and which
  holds exactly one control: the **language toggle**.

  Step 1 is about that toggle and used to be the only card that left it live, which offered the
  setting for one sentence and locked it away for the twenty-one after. Nothing is spent by
  leaving it: every card is written from `i18n.js` at render time and `ui.js` keys the card's
  markup on the language for exactly this reason, so a press rewrites the card in place and
  leaves the step, the board and the held clock where they were.
- `gated` is whether the card takes the page at all. It defaults to **true for a script step
  and false for a deferred beat**, and one script step opts out: `play_on`, whose whole subject
  is that the round has been handed back. A card that gates nothing has no use for `allows` —
  everything is already live — and `tutorialStepAllows` answers with nothing for one.
- `until` is the completion predicate, and a step that has one **has no Next button**. Absent
  means the step advances on a click; present means the doing is what advances it, and nothing
  stands in for the thing itself.
- `canAdvance` is the other shape of that, and only `pause` uses it: the card **has** a Next,
  drawn and dead until its condition is met. It is for a step that asks for a press and then
  keeps talking — an `until` there would retire the card at the exact moment the player looked
  away to press the button, taking the rest of the sentence with it. `ui.js` draws the button
  `disabled`; `advanceTutorial` refuses it as well, so the state is not the only thing stopping
  it.
- `closes` marks the one card the sequence ends on, and does two things with it: the card
  carries a **number** (`TUTORIAL_COUNTED_STEP_IDS`, which is the script plus this one) and its
  button says **Finish** instead of Next (`tutorialStepNextKey`). Only `energy_dies` has it —
  see [the deferred beats](#the-deferred-beats).
- `mark` is read once, at the instant the step is pinned, into `tutorial.stepMark`. Two steps
  need it, and both for the same reason: their subject is a thing that changed, and a
  predicate over the current state alone cannot see a change.
- `releasedByPlayer` marks the one step that stops the clock and then offers it back. Under it
  `ui.js` may call `releaseTutorialHold`, which sets `tutorial.stepReleased`; every other step
  refuses the call. A flag rather than a reading of `ui.gameSpeed`, because the dial ships at
  `1x` and the press the card asks for is `1x` — there is no value to compare against, only an
  act. See [`strike`](#the-script).
- `anchor` returns `{ kind, id }` where `kind` is `board`, `hud`, `panel`, `bar`, `control`,
  `land`, or `ability`. **`id` is a semantic name — `blightTile`, `abilityBar`, `trackPanel` — or a land
  id, or an ability id.** `ui.js` owns the map from those names to elements, and one name may
  answer with more than one: `waveGate` is the countdown tile and the button that ends it,
  which are one thought in two tiles. Nothing in `engine/` knows a selector.

  It may also return **a list**, for a step whose sentence is about more than one thing at
  once — the dial and the countdown it stops, the axe bar and the land it lands in, and each
  gets a ring of its own. Everything downstream reads it through `tutorialAnchorList`, which
  also drops a `null` on the way: an anchor built from a picker that has just gone empty is
  one fewer ring, not a broken card. The card carries `anchors` for all of them and `anchor`
  for the first, which is the one the card is *placed* against.
- `scrollAnchor` is the same shape, and answers a different question: `anchor` is what the ring
  is drawn round, this is what the page is scrolled to bring into view. It defaults to `anchor`
  and only `track` sets it — a ring round two words inside a panel still wants the **panel**
  brought into view whole, and a scroll that stops the moment the two words clear the fold
  leaves them on the last line of the screen with their own panel cut off underneath.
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
costs a wave or two and cannot deadlock — provided the waves really do keep coming, which is
the whole job of [the waiting card](#the-waiting-card) below; the phase ending releases it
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
| Says | keep the round moving; the next card needs a board the island has not produced yet |
| Anchor | whatever is in the way — see the three bodies below |
| Holds the clock | **no.** The clock is what it is waiting on |
| Gates the page | **yes**, like a script step |
| Allows | `startNextWaveBtn`, `speedGroup`, `lands`, `landDetail` (and the language toggle, like every gated card) — and deliberately **not** `abilityBar` |
| Advances on | the board arriving. No Next, and no number in the step count |

**Three bodies, because there are three reasons the island might not be producing it.**
`tutorialWaitingBodyKey` picks one, and the anchor follows the same answer:

| When | Body | Anchor | What it asks for |
| --- | --- | --- | --- |
| `waveGateHeld` | `bodyWave` | `hud:startNextWaveBtn` | the press that resolves the wave, by the button's own label |
| dial on `0x` | `bodyPaused` | `control:speedGroup` | the dial back on |
| otherwise | `body` | board | nothing. The waves are running and the board is on its way |

The gate outranks the dial where both are true: of the two it is the one that resolves the wave
the card is waiting for.

**Both controls stay live in all three cases**, and that is the fix rather than the wording.
The wait allowed only the wave button for a while, and that **deadlocked the tutorial outright
on the step after `pause`**: the pause card asks for `0x`, the player presses it,
`setGameSpeed` writes the borrowed dial off as their own choice — and the wait that follows
pointed at a wave button that a stopped clock never arms. Card, gate and island all standing
still, with nothing on the page able to start any of them. It is the same shape as the Replay
deadlock in [Skip, replay, and the veteran save](#skip-replay-and-the-veteran-save), and it has the same cause: a card that assumes
the clock is the one it left running. A wait is not teaching a control — it is asking for the
round to carry on — so it leaves open every way of doing that.

`tutorialWaitingOn(state)` is the reader: the same scan `activeTutorialStep` runs, stopped one
line earlier, answering with the step that is holding the queue. `tutorialCard` falls through
to the waiting card when it finds one.

Both are scoped to the phase, and that is load-bearing: a round lost on wave two retires the
shop's steps, and the fight's remaining steps have to survive that to be taught on the next
round rather than be spent by a shop opening.

The two together are why **every** step of the round phase carries `tutorialClockHasRun`,
including the ones that would read fine on a still board. One that could pin before the clock
was started would leave `call_wave` behind it — and the wave gate and the tutorial hold would
then be stopping the same clock with nothing left on screen able to start it again.

`tutorialClockHasRun` is `round.elapsedSeconds > 0`, and it replaced `wavesResolved >= 1`. The
difference is one press wide and it mattered. On the shipped manual gate the first press costs
**no wave** — the timer is still full, so `startNextWave` merely lets time begin (see
[What the opening actually looks like](#what-the-opening-actually-looks-like)) — and the board
is already populated, so the fight starts at that press and not a full interval later. Gating
the fight's cards on a *resolved* wave meant the player pressed the button the card asked for,
watched a round run for twenty seconds with the tutorial silent, and was then asked for a
second press nothing had mentioned. `elapsedSeconds` is the same forwards-only reading on the
earlier of the two moments: it only ever rises inside a round, and `startRound` zeroes it.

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

Twenty-one steps in two phases: eighteen while the first round runs, three in the shop it ends
in. The `holds` column is whether that step stops the clock while it is on screen — `gate`
means the wave gate is already holding it and the card does not claim the credit; the `allows`
column is what stays clickable underneath it. Wherever `holds` is anything but `gate` or `no`,
the speed dial reads `0x` with it ([The dial](#the-dial)).

| # | id | holds | anchor | allows | What it says | Advances on |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `language` | gate | `control:languageToggleBtn` | `languageToggleBtn` | The game opens in English. This is the button that changes it, and this card changes with it | click |
| 2 | `welcome` | gate | board | — | This is the island, divided into `LAND_IDS.length` lands. You are an ancient spirit defending it, and the invaders are already ashore — the round opened by landing them | click |
| 3 | `pieces` | gate | `panel:landDetail` | `landDetail` | Points at the legend already standing there. Explorer, Town, City — and the wooden pieces are **yours** | click |
| 4 | `track` | gate | `panel:trackStrip`, scrolled to `panel:trackPanel` | — | How the invaders spread: **Discover** lands fresh Explorers in its terrain — which is how the ones out there arrived — **Build** then adds a new, stronger invader wherever something already stands, and then the strip **slides** | click |
| 5 | `track_map` | gate | board | — | The same forecast, drawn on the map: yellow outlines are Discover, red are Build — and red is the louder of the two, because where invaders stand, stronger ones are about to | click |
| 6 | `call_wave` | gate | `hud:waveGate` | `startNextWaveBtn` | Nothing has moved yet, because the wave is waiting for you. Press it — it costs no wave, it starts the clock | `tutorialClockHasRun` |
| 7 | `pause` | **on the deadline** | `control:speedGroup` + `hud:waveTile`, scrolled to the dial | `speedGroup` | That is the game running, and this dial is how fast. `0x` stops it — press it, so the next cards can be read on a still board. **Once time is stopped it says so instead**, and names Next | Next, armed by `0x` or by the grace running out |
| 8 | `continuous` | yes | `land:` worst pressure | — | **There is no attack phase.** This land was under attack the whole time the clock ran. The bar is standing where the pause caught it | click |
| 9 | `bars` | yes | `land:` same land | — | The bar fills, and only a full bar costs a piece. That is why the board looks calm and then suddenly is not | click |
| 10 | `blight` | yes | `hud:blightTile` | — | This is the only way the round ends. It will end. That is the game | click |
| 11 | `dahan` | yes | `land:` `defendedPressureLand` | — | Your Dahan cancel what they can here — and it **still** seeps. And they fall at the same rate however deep the stack, so a stack buys time in proportion to its size and no more | click |
| 12 | `strike` | **until released** | `control:speedGroup` + `hud:dahanTile` + the land, then the last two | `speedGroup` | Their other job, on their own clock. Start time again on the dial, then watch the axe bar fill — the Dahan in *this* land swing when it wraps | the strike lands |
| 13 | `ability` | yes | `bar:abilityBar` | `abilityBar`, `lands` | Cast `castableAbilityId` by name — one click, and no land to pick. It costs nothing but its cooldown, and pays Energy back | any ability's `cooldownRemaining > 0` |
| 14 | `cooldown` | **after the peek** | `ability:` `coolingAbilityId` | `speedGroup`, `startNextWaveBtn` | That sweep is the wait before it can be cast again. **Three bodies**: the wave is due and holding the clock, the clock is running and the sweep is travelling, the peek is spent and the island is still again | click |
| 15 | `kit` | yes | `bar:abilityBar` | — | How to read a card: the whole kit is here from the start, and locked entries carry their Energy price | click |
| 16 | `energy` | yes | `panel:abilitiesPanel` | — | Where Energy comes from — defeated invaders and the ability just cast — and what it is spent on. None of it survives the round | click |
| 17 | `push` | **while a push is possible** | `ability:` `castablePushAbilityId`, else whatever the board is waiting on | `abilityBar`, `lands`, `startNextWaveBtn`, `speedGroup` | On its first tier the Innate kills nothing — it shoves a unit next door, and the damage starts happening where you can defend better. **Cast it once.** Four bodies: the ask, and the three answers to why there is nothing to push yet | the push cooling |
| 18 | `play_on` | no, **and gates nothing** | `hud:waveGate` | everything | That is all the fight needed said. From here you play it — call waves, cast what is ready, watch the Blight. The tutorial is quiet until the round ends | click |
| 19 | `round_lost` | no | `panel:shopPanel` | — | The Fear survived the loss. That is the progression | click |
| 20 | `fear_shop` | no | `panel:upgradeList` | `upgradeList` | Everything on this shelf is permanent, and it is the whole of the progress | click |
| 21 | `next_round` | no | `control:startNextRoundBtn` | `startNextRoundBtn`, `upgradeList` | Buy anything else first — the shelf stays open. Then press it. That is the loop: play until Blight calls it, spend, repeat | `round.status === "running"` |

Notes on the ones that are not obvious:

- **The language step is first because everything after it is read in whatever it decides.**
  The game ships in English (`createFreshGameState`), and a player who wanted German used to
  get the whole script in a language they had not chosen before ever finding the toggle. It
  allows that one control and nothing else, and pressing it rewrites the card in place —
  `patchTutorial` keys its render on the language as well as on the step id — which is the
  whole demonstration. It holds no clock: like the two steps after it, it does not have to.
- **Steps 4 and 5 are read before the first wave, not after it.** The pair sat after the strike
  step for a long time, and that was the wrong side of the wave: the track is a forecast — what
  the *next* wave does — and a player who has already watched one land has spent the lesson.
  Read at the opening it is concrete instead: Discover names where the next explorers come
  ashore, and Build names the terrain the ones already standing there will grow in. It is the
  only part of the script with no `tutorialClockHasRun` in its `when`, and that is legal
  because `seedRoundExplore` runs the opening Discover and shifts the track before `startRound`
  hands the round over — so both slots are already filled at wave zero.

  **Discover first, then Build**, which is the reverse of the strip's own left-to-right order
  and is deliberate. Discover is the mechanic the player can already see the result of — the
  explorers in front of them arrived that way — so it is the half that can be pointed at.
  Build is a promise about pieces that do not exist yet, and it reads as one once Discover has
  established where pieces come from.
- **Step 4 rings the strip, and step 5 the map.** `panel:trackStrip` is the two slots alone.
  Ringing the whole `trackPanel` took in the escalation ladder below them, which is a different
  subject on a different timescale, and asked the player to find one line in a page of wave
  numbers. Step 5 then scrolls back up and names the colours: the board is already outlining
  the lands those two terrains mean — yellow for Discover, red for Build — and nothing had ever
  connected the outlines to the strip, which sits under the map while they are drawn on it. Two
  cards rather than one, for the same reason steps 16 to 18 are three: a card carrying a rule
  and its two colours at once is a card nobody reads twice.
- **Step 6 costs one press, and step 7 is what that press leads to.** On the shipped manual
  gate the first press costs no wave at all — the timer is still full, so `startNextWave`
  merely lets the clock begin — so `call_wave` is retired by `tutorialClockHasRun` and not by a
  resolved wave. It used to wait for the wave, which meant the player pressed the button the
  card asked for, watched a round run in silence for a full interval, and was then asked for a
  second press nothing had mentioned.
- **Step 7 is the only card that hands the player a moving board and then takes it back.**
  Everything after it is read on a frozen island, and a freeze means nothing to someone who has
  never seen the island move; fifteen seconds of a wave running is also the plainest possible
  statement of the lesson step 8 makes in words. So the card points at the speed dial, asks for
  `0x`, and leaves the dial as the only live control.

  It cannot insist, and it must not cost the player the wave — so `holdsClock` is a predicate
  rather than a flag: with `TUTORIAL_PAUSE_GRACE_SECONDS` left on the countdown the step stops
  the clock itself, and parks the player's dial position on the way ([The dial](#the-dial)).

  Its Next is a `canAdvance` rather than an `until`, and that is the difference between this
  card and every other one that asks for a press. The press is not the end of the lesson — the
  card goes on to say what the still board is *for* — and a step retired the instant `0x` is
  pressed took that sentence off the screen at the exact moment the player looked away to press
  the button. So the button is drawn all along and refuses until time has actually stopped,
  however it stopped.
- **Step 12 is shorter than it used to be, because step 7 already taught the dial.** It says
  start time again, on the control the player has already pressed once and which is now sitting
  visibly at `0x`, and nothing about what `1x` and `2x` mean.
- **Step 11 wants a land that is actually held, and settles for a defended one.**
  `heldPressureLand` needs the Dahan's damage to match the whole attack, which the opening
  board produces on some waves and not others. `defendedPressureLand` falls back to any land
  with Dahan standing under attack: the floor under a half-covered land makes the point at
  least as well as the floor under a fully covered one, and every wave it waits for is a wave
  the player spends staring at a card that is not there.
- **Step 12 waits for a board the strike will land on.** `strikeableLand` is Dahan sharing a
  land with invaders, read off the same shape `resolveDahanAttack` skips on — a wrap over an
  island where nothing can be struck teaches the wrong thing about the right clock. Step 9's
  predicate implies it and the clock is held up to it, so in practice it fires or the fight has
  nothing to teach at all.
- **Step 12 is one card read in two halves, and it used to be two cards.** The split cost more
  than it bought: both said the same sentence about the same axe bar, the first had nothing to
  point at but the dial, and the player pressed Next on a card whose subject had not started
  yet. One card says it once and then waits for the thing it described.

  The hand-over inside it is still deliberate, and it is why `holdsClock` is a predicate.
  Everything before this holds time still, so a step that simply let the clock go would be
  watching whatever was left of the axe bar at the moment the fight was frozen — for a player
  who reached it the long way round, two seconds of a swing, read as a glitch rather than as a
  clock. So the card stops the island, says so, leaves the **speed dial** live, and is released
  by `releaseTutorialHold` when the player presses a running speed. The dial rather than a Next
  button, because what the step is handing over *is* the clock and the dial is the control that
  owns it — and because `2x` is in the same press for anyone who does not want the full twenty
  seconds. The **anchor follows the sentence**: the dial while the clock is still stopped, the
  axe bar once it is running. It is safe to release: the strike interval is 20 game seconds and
  Blight cannot end a round from wave 1 in that time. It does **not** wind the bar back:
  nothing about the round is fabricated, and with
  every step from `continuous` on holding the clock, the bar the player is handed is very
  nearly the full one anyway.

  `0x` is not a hand-over, and `ui.js` is where that is decided: it calls
  `releaseTutorialHold` only for a chosen speed above zero. The engine cannot tell the
  difference and should not try — `0x` is a legal dial position and the step keeps the dial
  live through its second half for exactly that reason.

  "The axe bar wrapped" has no flag to read, so the step's `mark` is the round-time the next
  strike falls due at — `elapsedSeconds + dahanAttackRemaining` — and `until` is
  `elapsedSeconds` reaching it, once the clock has been handed back. The mark is taken at the
  **pin** rather than at the release, and the two are the same figure: nothing moves under the
  hold that separates them. Comparing the countdown against its own opening value was the
  first answer and it was wrong: a step pinned on a bar that had just refilled would be
  comparing against the interval itself, which nothing after a wrap ever exceeds, and the
  machine would sit on that card forever.
- **`continuous`, `bars` and `dahan` gate their `when` on there being a land to point at.** `worstPressureLand`
  answers `null` on a board whose invaders have all been cleared, and a card anchored on
  nothing is a card pointing off the edge of the island. `continuous` and `bars` share one
  picker rather than storing the land between them: the first of them holds the clock, so the
  board has not moved.
- **Step 13 reads a count rather than an event.** Its `mark` is how many abilities were cooling
  when the card appeared. The step holds the clock, so no cooldown ticks down while it is up
  and the count can only rise — which makes "more than were cooling then" exactly "the player
  cast one".
- **Step 13 also waits for a bar it can be answered from.** That same held clock is a trap the
  other way round: pinned over a kit where every entry is cooling, the card asks for a cast
  that cannot be made and then stops the only clock that could make it possible. It was a real
  deadlock, reached by casting an ability before the step that asks for one. So its `when`
  carries `castableAbilityId` — unlocked, off cooldown, and with a legal land where it needs
  one, the same three conditions `triggerAbility` refuses on — and it waits, clock running,
  until the bar can answer it. The other half of the fix is that there is nowhere left to cast
  from early: [the waiting card](#the-waiting-card) gates the ability bar shut.
- **Step 13 names the ability rather than gesturing at the bar**, and `castableAbilityId`
  prefers a **targetless** one where the kit has it — on the opening kit, the Boon rather than
  the Innate. The step is about the verb: one press and something happened is the whole lesson,
  where a targeted cast spends half the card on *where* before the player has been told that
  casting is a thing they do at all. Targeting is step 17's subject. Naming one is a suggestion
  and not a requirement — the step still reads a count, so any cast retires it.
- **Step 13 waits for a real cast.** A Next button here would let the player finish the tutorial
  without ever having found the bar. The card points directly at it, and the board's own dimming
  of illegal targets does the targeting half — which is why it is the one step of the fight
  that allows the island as well as the bar: a targeted cast is two clicks and the second is on
  a land.
- **Step 17 is pushed, not read.** "It moves them instead of killing them" is a sentence a
  player agrees with and does not believe until they have watched a unit leave the land it was
  standing in, so the card waits for the cast the way step 13 does. It reads the **push's own
  cooldown** rather than a count of what is cooling: step 13 takes any cast at all, and this
  one is about one entry in the bar.
- **Step 17 answers "there is nothing to push" twice, because it can be asked twice.** A push
  needs an Explorer or a Town to carry (`abilityLegalLand`), and the board may hold neither —
  or the push itself may still be cooling from a cast the player made early. Both readings go
  through `castablePushAbilityId`:

  - **before the card is up**, `waits` holds the queue and the waiting card stands there with
    the clock running, exactly as it does for step 13;
  - **once it is up**, `holdsClock` is a predicate rather than a flag and hands the clock back
    for as long as there is nothing to push. Waves resolve, explorers come ashore, the cooldown
    runs down, and the hold takes hold again the instant a push is possible.

  A pin is never taken away mid-sentence ([the pin](#the-pin)), so releasing the clock is the
  only answer that does not lie to the player about which card they are on. The card says which
  board it is looking at — its `bodyKey` chooses between the same three the waiting card does,
  and its ring follows the body — and the wave button and the dial are live because while the
  clock is back, those are the two controls that move the board.
- **Step 7 rings the countdown as well as the dial.** The dial on its own is a control with no
  stakes attached; the countdown beside it is the thing that has been moving for fifteen
  seconds, and the press being asked for is the press that stops *that*. The scroll still goes
  to the dial, because the dial is the half the player has to find.
- **Step 12 rings the axe bar and its land from the first word**, with the dial joining them
  rather than replacing them while the press is still outstanding. It rang the dial alone until
  the clock was handed back, which put the two halves of one sentence on two parts of the
  screen a press apart: the card named a bar and a land the player had never been shown, asked
  for a press, and only then pointed at either. `scrollAnchor` still follows the sentence — the
  dial while that is what must be pressed, the axe bar once it is not.
- **Step 14 exists because the sweep had never been seen moving.** The step above ends the
  instant something is cast, and every card after it holds the clock — so the one thing on the
  bar that moves by itself was frozen at the moment it started. This card hands the clock back
  for `TUTORIAL_COOLDOWN_PEEK_SECONDS` and then takes it again, which is long enough for the
  bar to visibly travel and short enough that no wave can resolve underneath it. Like step 7 it
  does that with a predicate `holdsClock`, read against a `mark` that is the round-time the card
  was pinned at. It has no `until`: once the sweep has stopped, the card is a card like any
  other and is read at leisure. The dial stays live for the same reason it does under step 12 —
  a player who braked to `0x` has to be able to let go again.

  **And it leaves the wave button live, because on the shipped manual gate the wave is always
  due by the time this card is reached.** The arithmetic is exact rather than unlucky: both of
  round one's clocks start at `WAVE_INTERVAL_SECONDS` and are spent by the same tick, so the
  wrap step 12 waits for falls on the very second the wave comes due, and `awaitingWave` is set
  on that same tick. Every card between there and here holds the clock, so the gate is still
  shut when this one hands it back — and handed back onto a shut gate it buys nothing. `tick`
  returns before `elapsedSeconds` moves, the peek never runs out, and the player reads a card
  about a sweep that has not travelled a pixel, over a dial the parked speed has just been paid
  back into: `1x` above an island that is not moving. So the card reads which of the two is in
  the way and says that one, the same way [the waiting card](#the-waiting-card) does.
- **Step 18 says the quiet part.** Between the fight and the shop the script says nothing, and
  the silence is deliberate — but unsaid it read as the tutorial breaking: every ring came off,
  the island stood behind a wave gate nothing had mentioned since step 6, and nothing on screen
  said whose turn it was. A player cannot tell a deliberate silence from a broken one. So the
  silence gets a card, and the card **gates nothing**: the page comes back, every control with
  it, and it sits over a round already being played. It rings the wave gate, because that press
  is the very next thing the round needs.
- **Step 21 rings the button and leaves the shelf open.** A player who has just been told what
  Fear buys and is then locked out of buying any has been taught the lesson and denied it in
  one breath. The Fear itself keeps — it is the one thing that does — but the shelf does not:
  the shop is hidden for the whole of the round the button starts, so a purchase not made here
  is a purchase deferred to the far side of it.

  What the card claims only became true with [the dial](#the-dial). The step in front of it
  holds the clock, and the release is a *hold* lifting, not a dial moving — so a player sitting
  at `0x`, which is exactly where step 7 asks them to be, watched a sweep that never travelled
  under a card telling them it had. The clock the step hands back is now the parked one.
- **Steps 15 to 17 are the three questions a first cast leaves behind** — what the other cards
  are, what the purse above them is for, and why the thing that just happened killed nothing.
  Three cards rather than one: a player reading all three at once reads none of them.

  All three name the kit rather than repeating it. `pushAbilityId` finds the push by reading
  `pushCount` off the record; `energyGainAbility` finds the ability that *pays* Energy by
  reading its effect, which is what lets step 16 name where Energy comes from as something the
  player did four cards ago rather than as a rule; and `tieredAbilityId` finds the one ability
  that is bought upwards, which is the other half of what Energy is spent on. Step 17 quotes the
  tier through the same `abilityTierLabel` the ability's own card wears, because the push is
  only the whole of what that ability does on the tier it is standing on.

### The shop phase

Between step 18 and step 19 the tutorial says **nothing at all**, and that silence is the point:
the round it has just taught is the player's to lose, and losing it is what the last three steps
are about. They wait for `round.status === "ended"`, however long that takes — and step 18 is
the card that says so while they wait.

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

They sit **after** the script in the registry, so an unseen script step always outranks a
beat, and they are the only steps in the registry that are not gated on one phase or the other.

**`energy_dies` closes the sequence**, and is the only beat that is counted. Its moment is the
second round starting — which is the very thing step 21 asks for — so it arrives immediately
after it, every time, where the other two may be an hour away or never come at all. So it
carries the last number (`TUTORIAL_COUNTED_STEP_IDS` is the script plus this one, and it reads
"22 of 22") and its button says **Finish tutorial** rather than Next. A card landing right
after "21 of 21" with no number on it and a Next that leads nowhere reads as the tutorial
having lost its place rather than having finished. The other two stay uncounted and keep their
Next: a number on a card that may never be dealt is a count that never reaches its total, and
each of them is a footnote arriving with more of the game still ahead of it. Finish ends the
**sequence**, not the tutorial's right to speak again — `first_card` and `reclaim` still arrive
when their layer of the game does, unnumbered and advisory, the way they always did.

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
  things that are about the save rather than about the round — and is **shown only once the
  playtest code is redeemed**. It clears `seenStepIds` and `dismissed`, and **sets the round back
  to its opening**.

  The round restart is not tidiness, it is the whole of whether Replay works. The script is
  written against a round that has not started yet, and `resolveTutorial` retires any step whose
  completion predicate is *already* true — so clearing `seenStepIds` alone handed the whole
  script back to a board that then burned half of it on the frame it arrived. Pressed four
  minutes into a round, `call_wave` waits for `tutorialClockHasRun`, which is true, and was gone
  on the same frame it was pinned; a player sitting at `0x` got a `pause` card whose press had
  already been made. Three things are put back, and they are exactly the three the opening steps
  read:

  - `startRound` — `elapsedSeconds` to zero, the wave gate closed where the player plays with it
    closed, the board re-seeded, every cooldown clear.
  - **The speed dial, to `DEFAULT_GAME_SPEED`.** A replay from `0x` is not merely a skipped
    lesson: `call_wave` waits for a clock that a `0x` dial will never start, and the script
    deadlocks on its sixth step.
  - `dialParked`, dropped rather than paid — the round it was borrowed under is gone.

  It costs the round in progress, which is the honest price, and `tutorialReplayTitle` says so
  on the button. That price is also why the button is gated: it is fair on the save the tutorial
  is normally read on, which is minutes old, and it is not fair on a progressed one, where the
  re-seed throws away a round that took real time to build. Replaying the script is a thing done
  to look at the script, so it lives with the other looking-at-the-game tools
  ([06-ui-contract.md](./06-ui-contract.md#playtest-tools)). Nothing in the engine reads the
  flag: `restartTutorial` is the same call it always was, and `ui.js` decides whether the button
  is on the page.
- **Replay is also the only way back in** — and, being behind the code, that way is a
  playtester's rather than a player's. It sets `armed` as well as clearing `seenStepIds`
  and `dismissed`, so it works on a save the flag says no to — which is every save that is not
  a new game. See
  [When the tutorial is allowed to run](#when-the-tutorial-is-allowed-to-run).
- **No save but a new one is taught**, veteran or not. That is one flag rather than a guess at
  the save's history; the same section has the reasoning.

## Text

A `tutorial` group in `i18n.js`, keyed by step id, German and English. Two strings per step
(`title`, `body`) plus the controls (`next`, `finish`, `skip`, `replay`). `tutorialFinish` is
Next's replacement on the card the sequence ends with, chosen by `tutorialStepNextKey` and
carried to `ui.js` on the card as `nextLabel` — the engine picks the word, the view prints it,
like every other string on the card.

**A step may carry more than one body**, and names which one it is reading through
`step.bodyKey(state)`; `tutorialStepBody` resolves it and falls back to `body`. Two cards use
it — three, with `push` and its four — for one reason: each asks for a press, and once the
press has been made, or while it cannot be made at all, the same sentence would be asking for
it into a board that cannot answer. `pause` reads `bodyStopped` once the clock is down — whoever put
it down — and names Next, which is what it is actually waiting for by then; the waiting card
reads one of [its three](#the-waiting-card). The choosing lives in the registry beside the step
and each body stays whole in `i18n.js`, because a sentence stitched together from fragments is
what the text house rules are written against.

`ui.js` keys the card's markup on the body as well as on the step id: a card that changes which
body it is reading changes nothing else about itself, and the waiting card would otherwise keep
whichever sentence it first appeared with.

House rules apply unchanged: real umlauts, UTF-8 without a BOM, and **no number written into a
string that the engine also knows**. A tutorial step that hardcodes "25%" is the same bug the
legend was built to avoid — if a step needs a figure, it is substituted through `template()`
from the same helper the board reads.

## Acceptance tests

A new `tests/tutorial.test.js`. The machine is pure state, so all of this runs headless:

- A fresh game opens in English on `language`, and `tutorialHoldsClock` is false while the wave
  gate already holds it (the tutorial must not claim credit for a stop it did not cause).
- Advancing through the twenty-one script steps in order retires each id exactly once, the shop
  phase included — which means the walk has to lose a round to reach the end of it.
- `strike` opens holding the clock, spends no part of the axe bar and asks for the **dial**
  while it does; `releaseTutorialHold` — which every other step refuses — hands the clock back
  and the wrap is what retires it. Its rings are the axe bar and the land in **both** halves,
  with the dial joining them only while the press is outstanding, and `scrollAnchor` follows
  the sentence from one to the other.
- **Both round-one walks press only what the card in front of them leaves live.** That is what
  makes them a proof about the screen rather than about the engine — and it is the line that
  used to hide step 14's stopped clock, because pressing the wave button unconditionally moved
  a gate the card had never mentioned.
- `pause` keeps its Next and refuses it until time is stopped, whether the player stopped it or
  the grace did; the card is still up to be finished afterwards — reading `bodyStopped` and
  naming Next by then, rather than asking a second time for the press already made.
- A holding step parks the dial on `0x` and hands back what it borrowed once nothing is holding.
  A press of the dial cancels the debt, and a brake pressed under a card that allows the dial
  survives.
- Replay puts the round back to its opening — clock at zero, no wave resolved, gate held, dial at
  `DEFAULT_GAME_SPEED` — and leaves **every** script step unseen.
- The cast step does not pin over a bar where everything is cooling, and holds no clock while
  it waits for one that can answer it.
- **Step 17 waits for a real push and cannot strand the player waiting for one.** It does not
  pin over a board with nothing pushable on it, and once it is up it hands the clock back for
  as long as there is nothing to push — the wave that then lands one is what it was waiting
  for. The push's own cooldown is what retires it, so another ability cast underneath it does
  not.
- **The language toggle is live under every card of the tutorial**, script step, waiting card
  and deferred beat alike — not only under step 1, which is the only card that points at it.
- The card the sequence ends on is `energy_dies`: it carries the last number of
  `TUTORIAL_COUNTED_STEP_IDS` and its `nextLabel` is `tutorialFinish`, where every other card's
  is `tutorialNext`. The two uncounted beats keep both a null step number and Next.
- A held queue shows the waiting card rather than an empty screen: gated, no clock, no Next,
  no step number, the wave button and the lands allowed and the ability bar not.
- The wait names what is actually in the way: the wave button while the gate holds, **the dial
  while the clock is on `0x`** — the deadlock after `pause`, where a wave button a stopped
  clock never arms was the only thing on offer — and nothing at all while the waves are running.
  The dial is live in every one of the three.
- `tick()` credits **zero** game seconds while a holding step is on screen, at every dial
  position including a fast-forwarded opening.
- Releasing the hold resumes the round with the same board it froze — no wave resolved, no
  Blight gained, no cooldown ticked.
- A step whose `when` is false is skipped, and is **spent** the moment a later step in its own
  phase is pinned — a card from the middle of the fight never arrives after the last one.
- The sweep is phase-scoped: a round that ends on wave two pins `round_lost` and leaves every
  unseen step of the fight standing for the next round.
- A script card names what it leaves clickable and a deferred beat names nothing, because a
  beat gates nothing at all — and so does `play_on`, the one script step that opts out.
- `next_round` is retired by the round actually starting, not by the card being dropped when
  its phase ends underneath it.
- `dismissTutorial` silences the deferred beats as well as the script.
- Every step id has non-empty `title` and `body` in **both** languages — the check that catches
  a step added in German only — plus the extra bodies: `pause.bodyStopped`, all three of
  `cooldown`'s, `push`'s three waiting ones, and the wait's `bodyWave` and `bodyPaused`.
- A save round-trips `tutorial` intact, `armed` included.
- **Only a new game and the Replay button arm the tutorial.** Every shape a save off disk can be
  in loads un-armed — a veteran's, a beginner's who never finished a round, one with a
  `tutorial` key and no `armed` in it — and none of them shows a step, a waiting card, a
  deferred beat or a clock hold. `restartTutorial` on one of them arms it and starts the script
  from the top.
- The track card pins before the first wave, on a board where `wavesResolved` is 0 and both
  slots are already filled by the opening Discover. It rings `trackStrip` and not the whole
  panel, and `track_map` follows it directly.
- **`call_wave` is answered by one press.** The clock starting is what retires it: the press
  costs no wave, `wavesResolved` is still 0, and `pause` takes over from it over a board that
  is genuinely running.
- **`pause` has two exits and the same result either way.** `0x` retires it; a player who never
  touches the dial has the clock stopped for them with `TUTORIAL_PAUSE_GRACE_SECONDS` still on
  the wave countdown — no wave resolved, the dial still reading the player's own choice, and
  `effectiveGameSpeed` at 0 for the cards that follow.
- **The cast card names a targetless ability**, and `cooldown` spends
  `TUTORIAL_COOLDOWN_PEEK_SECONDS` of the sweep and no more before taking the clock back,
  anchored on the entry that is actually cooling and still advancing on a click.
- **`cooldown` gets its peek with the wave standing due**, which is the state it is always
  reached in. With the gate shut the card claims no hold, names the wave button and leaves it
  live, and the sweep does not move; the press is what starts it, and then it runs the peek and
  no more. Its body changes with each of the three.
- **`pause` rings the dial and the countdown it stops**, and is placed against the dial.
- **`play_on` gates nothing**, holds no clock, allows nothing because it has no need to, names
  the wave button, and time really does run underneath it.
- **`next_round` rings the button alone and leaves `upgradeList` live**, so the shelf the card
  before it explained can still be spent from.

## Decisions

Three were open before the first line of code, and all three went the way this document
recommended. Three more were settled by the first playthrough, and they are below them.

1. **Do existing saves get taught?** No — and not only the veteran ones. The first answer
   read `meta.bestWaveReached` off a keyless save and retired the script for anyone who had
   finished a round, which left every other old save being taught and left the answer resting
   on a guess. It is a flag now: `tutorial.armed`, set by a new game and by the Replay button
   and by nothing else, and read as the first line of every entry point. See
   [When the tutorial is allowed to run](#when-the-tutorial-is-allowed-to-run) and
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

The three the third playthrough settled:

10. **When does the fight's half of the script begin?** At the press, not at the wave. The
    opening press costs no wave — it only starts the clock — and the board is already
    populated, so gating on `wavesResolved` bought a twenty-second silence in the middle of
    the script and then a second unexplained press. `tutorialClockHasRun` is the same
    forwards-only reading one moment earlier. See
    [Forwards only, and waiting](#forwards-only-and-waiting).
11. **Does the player ever see the island move before the freeze?** Yes, for one wave's worth
    of countdown. Every card of the fight is read on a still board, and the stillness had never
    been contrasted with anything — the player pressed the wave button and the next thing they
    saw was a frozen island they had no reason to think was frozen. `pause` runs the board and
    then asks for `0x`, which teaches the dial and demonstrates continuous damage in the same
    fifteen seconds. It stops the clock itself on the deadline rather than letting the lesson
    cost a wave, which is what `holdsClock` being a predicate is for.
12. **Is "stacking Dahan and walking away does not work" true?** No, and the card said it for a
    long time. A stack is not immune — `BLIGHT_FLOOR_FRACTION` means a fully held land still
    seeps — but `landPressure` loses Dahan at a flat rate whatever the stack's depth, so depth
    buys time linearly and the strategy works exactly as well as its size. The card says that
    instead: never safe, only slower, and the time bought is proportional to what it cost.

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
- **M6** — the rework the third playthrough asked for: the track split into the strip and the
  map with Discover read first, the opening answered by one press and handed to the `pause`
  card, the fight gated on the clock rather than on a resolved wave, the defence card's claim
  corrected, the cast card naming a one-click ability, and `cooldown` letting the sweep be seen
  moving. Two steps now decide their hold from the state rather than wearing a flag.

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

<a id="holding-the-page-still"></a>

  **Every** way the page scrolls has to be covered, and refusing events only covers some of
  them. Two got through for a while:

  | The hole | Why it was open | What closes it |
  | --- | --- | --- |
  | The wheel over the card itself | Exempted on the theory that the card might have something of its own to scroll. It never does — a fixed four-line grid — so the gesture fell through to the page, at the one spot the pointer is most likely to be resting | The exemption is gone. `blockTutorialScroll` refuses the wheel and touch wherever they land while the gate is up |
  | Dragging the browser's scrollbar | Not a wheel and not a touch. There is no event to cancel at all: the page has already moved by the time anything is told about it | `tutorialScrollLock` — the offset is remembered while a gated card is up and put back on the next `scroll`. A frame of movement rather than none, which is the only answer a scrollbar has |

  The lock is null whenever the page may legitimately move: no gate up, a deferred beat rather
  than a script step, or the step's own auto-scroll still in flight. It is re-taken as soon as
  that scroll settles, so what is held is always the position the step chose.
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
