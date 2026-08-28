# 06 UI Contract

## Intent

Keep the round loop legible on one screen: the live Blight countdown, the ability bar, the
island board, and the between-round shop.

## Rules

- The page must keep all critical round information visible without navigation.
- The island is drawn as one board of eight lands; terrain is an attribute of a land, not a
  panel.
- A round in progress must communicate, at a glance and without opening any panel, how close
  Blight is to ending it.
- The shop is always in the side rail, running round or not; the board stays visible beside
  it, and when the round has ended it is the frozen result of the round just lost. The shop
  no longer hides itself: Fear is banked at the round boundary rather than spendable the
  moment it is earned, so shutting the panel is not what keeps a round from buying its own
  way out — and once rounds can start themselves there would be no moment left to open it.
  What `round.status` changes is the summary line the panel opens with and which purchases
  are already in effect, not whether the panel is there.
- A stopped clock must always say why it stopped. There are three reasons — the speed dial at
  `0x`, a wave gate waiting to be called, and a tutorial step holding the clock
  ([11-tutorial.md](./11-tutorial.md#the-clock-hold)) — and the wave tile names whichever
  holds, with the gate named first because it is the one with a button waiting to be pressed.
  The tutorial hold needs no reading of its own on the tile: it takes the same treatment `0x`
  gets, because the tile reads `effectiveGameSpeed` rather than the dial, and the coach card
  standing over the board is what names the reason in words. **The dial agrees with it**: a
  holding step parks the player's speed and puts the button on `0x` while it holds
  ([11-tutorial.md](./11-tutorial.md#the-dial)), so a still island is never drawn under a
  control claiming `1x`.
- **A clock running at a speed the dial does not show must say so too.** The fast-forwarded
  opening (`presence_deep_water_comes`) is a third answer for the wave tile: the countdown is
  running, just fifty times too fast to read, so the tile says `waveFastForwardValue` instead
  of a blur. Ordered after the pause and the gate, both of which are the more specific answer to
  "why is nothing moving" — and `0x` beats it in the engine too, so the tile must not claim
  motion the tick is not producing. `body.is-fast-forward` carries it to the stylesheet, which
  drops the wave meter's easing (two readings a frame apart would smear) and tints the tile in
  the **Presence** accent, because a Presence row is what is doing this and nothing else on the
  strip is.
- **The speed dial keeps drawing the player's own choice throughout a fast-forward.** 50x is on
  no button and `ui.gameSpeed` never holds it, so lighting one — or lighting none — would turn a
  readout of a *setting* into a readout of an instant. The group takes `is-fast-forward` instead
  and stays fully interactive: `0x` is the brake on a running fast-forward and has to remain
  pressable, and the button the player presses has to be the one that looks pressed after.

- **The German strings use Spirit Island's published German vocabulary, not a fresh
  translation.** Where the board game has a printed word, `i18n.js` uses that word: Blight is
  **Ödnis** (never "Verderbnis"), Explorer/Town/City are **Entdecker/Dorf/Stadt**, Push is
  **verschieben**, Defend is **verteidigen**, a unit's health is its **Abwehrkraft**, a power
  card is a **Fähigkeitenkarte**, and an Innate Power is a **Permanente Fähigkeit**. The
  spirit and its kit carry their printed card names — Sonnengenährter Fluss, and Energieschub
  / Fruchtbarkeit des Flusses / Überschwemmung / Fortreißende Wasser for the four starting
  cards. The reason is not pedantry: a player who knows the board game should be able to read
  a log line here without translating it back through English first. The seven power cards are
  real Spirit Island cards too, but only *Beschleunigte Fäulnis* has a confirmed German name;
  the other six carry placeholders and say so in a comment above them.

## Required Screen Sections

1. Round HUD — laid over the island's top edge, not in a panel of its own
- Every vital is read against the board, so it sits on the board. A panel above the map put
  the two halves of one judgement — how fast a land is losing, and how close Blight is to
  ending the round — on separate screens, and made the player scroll between them
- The strip must not take pointer events: the lands beneath it stay clickable
- The current wave, and **two best-wave figures beneath it**: this cycle's, and the run's
  all-time. Before the first ascension they are always equal, so only the all-time figure is
  drawn — a second identical number would be noise. From the first Reclaim on, both are shown,
  because that is exactly when they part company and when the cycle figure is the only one
  that moves. See [05-progression.md](./05-progression.md#round-tracking-and-the-two-high-scores)
- Blight meter: current value against `round.blightThreshold`, always visible, not hidden
  in a panel
- Wave timer: seconds remaining until the next wave, in **real** seconds rather than game
  seconds. At `2x` a twenty-second interval really is ten seconds away, and a tile still
  reading twenty would be counting down twice a second in front of the player. Every other
  countdown on the page — the Dahan strike, every ability cooldown — converts the same way,
  or two clocks that run together stop reading as one
- Wave controls, in the wave tile because they answer the question the bar above them asks:
  the **auto-proceed toggle** — the same sliding switch the ability cards carry, labelled
  "Auto" whichever way it is set — and the **call button** that opens a held gate. They are the
  only part of the strip that takes pointer events; the row around them stays inert, so the
  island keeps every pixel it is not actually covering. The call button stays on the strip
  while it is dead rather than being hidden — it is the one control the manual mode is played
  through, and a button that came and went would move the two beside it every wave
- Dahan strike timer: seconds remaining until the next Dahan attack, shown separately from
  the wave timer because the two are separate clocks and will drift apart
- Fear, as **three readings of one purse**, each answering a different question:

  ```txt
  FEAR
  157 (+8 this round)
  +7 base (+1 from upgrades)
  ```

  - the **value** is `meta.fear`, the banked pool and the only one the shop can spend
  - **beside it on the same line**, what the round has added so far and will bank at round end.
    They share a line because they are one sentence — what you have, and what is coming — and
    the size difference is what says which of the two is spendable
  - **below**, how that round total splits between what the round earned on its own and what
    the Fear ladders added. The two figures always sum to exactly the number on the line above

  The third line is drawn **only when a ladder is actually contributing**. With none owned it
  would read `+8 base` under a line already saying `(+8 this round)` — the same number twice,
  and a standing reminder of an upgrade the player has not bought. See
  [03-state-contract.md](./03-state-contract.md) on `round.fearEarnedBase` for why the split is
  tracked rather than derived, and why the two halves are floored the way they are.
- The `high_water_mark` payout flashes over the Fear total on the wave that pays it, on the
  same `DEFEAT_FX_MS` clock as the defeat and Blight chips (`ui.fearFx`). It is the only Fear
  income that arrives as an event rather than as a rate, and a lump that showed up only as a
  slightly larger running total would be an event the player never saw happen. It is
  absolutely positioned so it cannot reflow a HUD that is patched ten times a second, and
  `prefers-reduced-motion` holds it visible instead of animating it

1a. Pacing controls — in the top bar, beside the language toggle
- Three buttons, `0x / 1x / 2x`, drawn as one segmented control with the chosen speed lit.
  Three equal buttons in a row would read as three separate commands rather than one dial.
  `1x` is the game as it ships, `2x` is double speed, `0x` stops it
- They belong beside the language toggle because they are the same kind of thing: settings
  for how the game is read, not moves inside it
- `0x` is a state the whole board is in rather than a preference like the other two, so the
  button holding it there wears the page's warning colour

1b. Invader track — in the side rail
- The Build and Discover terrains. There is no Ravage slot
- **The escalation ladder**, one row per rung: the wave it lands on and what it does, in
  climbing order, from `difficultyLadder`. The panel holds no wave numbers of its own — a rung
  that moves in `engine/` moves here in the same edit
- The whole climb is shown at once, never scrolled or collapsed. It is a plan the player reads
  ahead on, and a rung hidden behind a toggle is a rung they meet by surprise
- Three readings, and they are deliberately not "done / not done". A rung the round has
  **passed is in force** — a rule the island is playing by right now — so it is drawn
  brightest. The **next** rung is boxed. Everything above it is dim, because it is not the
  player's problem yet
- The two repeating rungs print their **next firing**, not their first, with what they are
  worth so far in the text. A round at wave 150 reads `170 Invaders hit harder (now +3)`
- A line under the heading says the rungs are counted **per round**. Without it the ladder
  reads as run progress, which is the one thing it is not
- Active spirit name and trait text

2. Ability bar
- The **Energy purse** at the head of the panel: `resources.energy`, in its own colour. It
  lives here rather than in the round HUD because it is only ever read next to what it buys,
  and everything it buys is in this panel. It is patched per tick like the rest of the live
  readouts — Energy arrives mid-fight, on a kill, not on a round boundary
- One control per ability in the active spirit's **whole kit**, locked entries included
- An unlocked ability shows: name, ready/cooldown state, and — while on cooldown — a visible
  countdown or sweep, not just a disabled button with no indication of when it'll be ready
- A locked ability shows the same card, dimmed, with its price where its state would be. It
  is listed rather than hidden: what the spirit could still be doing is half of what makes
  Energy worth banking, and a bar that grows by surprise teaches nothing. Its border warms to
  the Energy colour the moment it becomes affordable, so "can I buy anything yet" is answered
  without reading a number twice
- The locked card itself is inert; only the price is pressable. Kit order is fixed and a
  purchase never reshuffles the bar — the player would lose the position they had learned
- An ability awaiting a land click (`pendingAbilityTarget` set) reads as active/armed, and
  the board shows which lands are valid targets for it

3. Island board panel
- The board itself: eight lands drawn as one island, ocean along the coast edge, cliffs on
  the others
- Per land, on the board: land number, terrain, invader glyphs with counts (nonzero only),
  Dahan pips, and two **head badges** — the Defense standing over the land and the Blight already
  taken in it — each drawn only when its value is nonzero
- The head badges share one shape, a **glyph and its number in a dark pill**, so the eye learns
  the form once and afterwards reads only the colour. Both take a glyph rather than a bare
  integer: they are the only two things on a chip that are not a count of pieces standing on the
  land, and a number alone beside the terrain name has no way to say what it counts.
  - **Defense** — a shield, in the calm teal. Until now Defense was drawn on the board only in the
    pressure line, and only when it covered the attack outright; a *partial* cover, which is most
    of them, was invisible on the chip the player picks their next target from. Teal by the same
    rule that governs the strike bar: red on a chip means Blight and wounds, and this is the one
    thing on the board that stops both
  - **Blight** — a black splotch on a pale grey face, **not** the pressure red the rest of the
    chip's bad news is drawn in: three different bad things in one hue on a 90px chip is one too
    many. It is the **one badge on the board that inverts**, and deliberately. That is how the
    component is printed, a dark blot on a light token, so the badge is the piece the player has
    held rather than an icon of it; it is the only way grey gets to be threatening, because
    threat is mass and mass is dark, while a pale splat on black is a hole of light that reads as
    a snowflake however ragged its edge; and being the only element on a chip lighter than its
    surroundings buys it the loudest voice on a board of dark pills **without taking any hue from
    the two threats still in progress**. That is proportionate — this is the count of what has
    already been lost for good, and at three of them the round is over. The Blight *bar* below
    stays red: it is the rate climbing toward the next one of these, and pressure is what red
    means here. The chip's Blight-gain flash is a pale grey — it and the tally are the same event
    a second apart, and it has only that second to be caught in
- On every land holding invaders: a **Blight bar** showing `round.blightProgress` for that
  land, and a line naming the rate and the seconds to the next Blight. This is the primary
  read on the board — the fight is continuous, so a land's danger is a speed, not an event
- On **every wounded unit count**, Dahan and invader alike: a **health ring** around that
  count's **existing glyph** — not a second bar, and not a second token. It is red, and it
  drains: a full ring is full health, and the gap opens clockwise from twelve as health goes,
  so a unit down a third shows red from four o'clock round to twelve. An empty ring is the
  moment the count beside it drops.

  It reads as health rather than as damage on purpose. A filling damage bar says "something is
  accumulating"; a draining health ring says "this thing is nearly dead", which is the sentence
  the player needs at a glance. The behaviour is identical either way — this is a presentation
  decision, not a rules one.

  One *threat* bar and rings, rather than a second threat bar: two bars of equal weight read as
  two equal threats, and only Blight ends the round. The rule is kept by **weight, not by
  count** — the Dahan strike bar below is a second bar and is deliberately not a threat.
- On a land holding **both Dahan and invaders**: a **Dahan strike bar**, sitting in the allies
  row immediately **right of the Dahan count**, with a small axe past its right-hand end. It
  **fills** as the strike clock runs down and is full at the instant the Dahan swing. Health
  drains and an attack gathers, which puts it in the opposite direction from the wave bar in the
  HUD strip:
  that one is the invaders' and answers *how long do I still have*, this one is the player's
  and answers *how much have my people gathered*. On the chip itself the convention is
  consistent — the Blight bar beside it also fills.

  It is subordinate to the Blight bar by every means available: thinner (3px against 5px),
  shorter (a fixed track against the chip's full width), and in `--dahan-ink` rather than
  pressure red. It is the only thing on a chip that is good news and must not be mistaken at a
  glance for a fourth way to lose. It is **not** in the Blight bar's row, which is a flex row of
  equal-weight meters: a second meter dropped in there would split the width with Blight and
  produce exactly the two equal bars the rule above forbids.

  Where it *is* — tucked against the Dahan count — is doing work no label could. It is that
  count's clock and no other land reading, and standing beside the count says so with no ink
  spent. The axe goes past the far end of the track rather than in front of it, so a filling bar
  runs toward the blade and reaches it as the Dahan swing.
- **The last fifth of the swing lights the whole group up** — fill, track and axe together, in
  pale gold, with the axe breathing. The threshold is `STRIKE_IMMINENT_AT` in `ui.js` and is a
  **share of the clock, not a count of seconds**: `dahan_remember` halves the interval, so a
  fixed two seconds would be a quarter of the cycle unbought and half of it bought — the more
  Fear sunk into the strike, the longer the board would sit shouting. A fifth is a fifth at any
  haste.

  Pale gold rather than red, by the same rule that governs the bar's weight. Red on a chip means
  Blight and wounds; the strike landing is the good news, and flashing it in the threat colour
  would make it read as a fourth way to lose. The cue exists because a 3px bar in a mid-warm
  brown states its fraction honestly and announces nothing — a player watching the invaders
  never catches the one instant worth catching.

  One clock drives every lit bar, so they all light at the same instant. That is the point: the
  moment belongs to the island, not to a land.

  It is normalized against `roundDahanAttackInterval(state)`, never the base
  `DAHAN_ATTACK_INTERVAL_SECONDS`. `dahan_remember` halves the interval, and a bar divided by
  the base constant would top out near half-mast exactly for the player who paid to make the
  strike matter. That function reads the round's frozen upgrade snapshot, which is the number
  `tick` itself divides by, so the bar can never disagree with the clock it draws and a
  mid-round purchase does not re-scale a bar already in motion. A round that is not running
  reads 0%.
- **Two conditions, both required, for drawing the strike bar**: Dahan present *and* invaders
  present — exactly the land `resolveDahanAttack` would skip. So a bar means *these Dahan hit
  here when it fills*, never *somewhere on the island someone swings*. A land with Dahan and no
  invaders gets no bar, because the strike passes it by and would leave a gauge sitting full
  having done nothing, which is the one thing a gauge must never do.

  Note the deliberate contrast with the stopped Dahan ring below: the ring remembers when a
  land empties and the strike bar does not. They are different kinds of number — the ring's
  value is that land's own history, and the bar's is a global clock that says nothing whatever
  about a land the strike will skip.
- **There is one strike clock for the whole island**, so every strike bar on the board shows
  the same fraction and they are all full at the same instant. `resolveDahanAttack` walks every
  land on a single `round.dahanAttackRemaining`; there is no per-land timer and none is to be
  built. The repetition is the point: the clock goes where the eye already is, rather than
  telling eight lands eight different things.
- **Nothing at full health wears a ring.** The rings on screen are exactly the units worth
  looking at. The Dahan ring is fed by `round.dahanProgress`, which is continuous; an invader
  ring is fed by whole points already taken.
- There is **one ring per type per land**, and it belongs to that type's worst-off unit. The
  chip has room for one number per type, not one per unit, and the unit about to die is the one
  worth watching. Exact per-unit health lives in the land detail panel, which is what per-unit
  damage tracking exists to make possible.
- A land with no invaders shows its Dahan ring **stopped, not cleared**. `dahanPerSecond` is 0
  there and `resolveLandCombat` leaves `dahanProgress` alone, so the ring holds whatever it
  reached: a land that nearly lost a defender still says how close it came, and says what the
  next wave resumes from. Rings are drawn while an ability is armed too — a ring is part of the
  count, and hiding it would resize the glyph and shift the row on every target selection
- The ring element is always in the markup and revealed by opacity, never inserted when the
  first damage lands: the board only rebuilds when its signature changes, and a ring that had
  to be added to the DOM to appear would lag the damage that caused it
- On a land the next wave will Build: a colour-coded banner naming the unit it will add. A
  land on the wave's list with nothing to build on wears a **quiet** variant of the same
  banner — neutral, not pressure-red. The loud frame means "this land gets worse"; wearing it
  to announce that nothing happens pulls the eye to the one land needing no attention
- On the land a pending ability target applies to: highlight it as a legal click
- A land detail panel for one selected land: the same fight readout in long form (gross
  damage, Dahan defence, net, rate, ETA), invader counts with partial-HP hints, Dahan,
  Blight taken here, and its neighbours. Rows that hide themselves — the Defense row, present only
  while there is Defense to report — must hide in **CSS as well as in the attribute**: a
  `display: flex` row beats the browser's own rule for `[hidden]`, which is what had the panel
  printing "Defense here: 0" on all eight lands
- **With no land selected the same panel shows the legend** — see
  [The Legend](#the-legend) below. The panel has no empty state any more

4. The round controls — a bare row in the rail, above the shop panel
- The two controls that answer *when does the next round begin*: **a clear "Start Next Round"
  control, always available regardless of remaining Fear**, and the **auto-round toggle**
  beside it
- **The toggle is drawn on ownership and is absent before it** (`autoStartRoundOwned`), unlike
  the auto-wave toggle beside the wave countdown, which is free and always on the strip. Hidden
  rather than disabled: an unowned upgrade is not a control the player is failing to use, and a
  dead button beside a live one reads as one. Hiding it means `display: none` and not only the
  `hidden` attribute — the button's own `display` rule outranks the browser's, so a toggle left
  to the attribute alone stays on the rail from the first round, switching an automation nobody
  has bought.
- **Above the shop panel, and a sibling of it rather than its first child.** The upgrade
  catalogue is the tallest thing in the rail — repeatable ladders, one-offs, a sold-out block
  and a pool row with its strip of denominations — and it only ever grows. The control that
  ends the shopping must not sit behind everything the player has already decided not to buy,
  and nothing added inside the panel may push it back down there. A section whose primary
  action sat above its own heading would also have a heading that no longer headed anything
- **No panel chrome.** It is a row of two buttons, not a section of the page: both buttons
  carry their own border and fill, and the rail's own gap is the separation
- **Disabled while a round runs, never hidden**, the same choice the wave call button makes
  one level down. A row that vanished at every round boundary would jump the shop panel and
  the log up and down the rail
- The toggle sits beside the button it automates and travels with it, the same rule that puts
  the auto-wave toggle beside the wave countdown. It is drawn on ownership, so the row is a
  single centred button until the automation is bought
- It is the same switch the ability cards carry (see
  [Ability Status Rules](#ability-status-rules)), drawn at the larger of its two sizes with its
  label stacked onto two lines. It keeps its own height rather than stretching to the primary
  button's — a slider stretched to twice its height is a slider lost in a field of its own
  background — but at that size the two controls stand level anyway

5. The shop (always in the rail; its summary is what changes with `round.status`)
- The round just lost: its number and the Fear it earned
- The upgrade catalogue: each entry's effect, its current tier if repeatable, and its cost
- **Everything sold out sinks below everything still for sale, under its own heading, and that
  half is folded shut.** A maxed ladder or a bought one-off is a record, not an offer, and the
  panel's job is the part still being shopped. The heading is the handle and carries the count,
  so shut it still answers "how much have I bought" in one line; clicking it unfolds. It starts
  shut on every load: the fold is a view preference, not game state, and never enters the save.
  Within each half the catalogue order stands
- **The buyable half is drawn in four groups, each under its own heading**: *Wave progression*,
  *Fear generators*, *The Dahan*, *Automation* (`UPGRADE_GROUP_IDS`, headed from
  `shopGroupLabels`). The shop knows no more than that: it walks the rows in catalogue order and
  heads each run of rows that share a `group`, so the grouping lives entirely in the catalogue —
  see [07-content-registry.md](./07-content-registry.md#the-four-groups) for the two rules that
  keep it honest. This replaced a single "One-off" divider, which split the shelf by *how* a row
  was bought rather than by what it buys; the one-off half is the last group and every row in it
  is an automation, so the heading says the same thing in the player's terms
- **The sold-out fold is not grouped.** It is a record of what has been bought rather than a
  thing being shopped, and four headings over a closed list would be four headings answering a
  question nobody is asking there. The rows inside it keep catalogue order like everything else
- **A row whose per-tier gain is not constant describes its next rung, not its whole shape.**
  That is `headwaters`, `high_water_mark` and `dahan_remember`: everywhere else "+1 Dahan, per
  tier" already answers what the next price buys, while a table of nine numbers and a percentage
  of a wave number do not. So those rows read as the next purchase — the Energy the next
  tier adds and what a round would then open with, the Fear the next tier adds to the milestone
  the player is heading for — with the tier chip beside the text saying which rung they are on.
  A ladder at its top tier states what it ends up paying instead, which both `headwaters` and
  `high_water_mark` now need. `dahan_remember` has no next rung at
  all, so it describes where it stands: Fear invested against the full pool, and the strike
  interval that buys — quoted in the same real seconds every countdown on the page uses, so it
  moves with the speed dial
- **A full pool with a claim pending shows the claim, not "Maxed".** Once
  `presence_dahan_endure` is owned and `dahan_remember` is full, its button strip is replaced by
  a single **Start over, +1 damage**. The row stays in the *buyable* half while that is pending —
  `upgradeIsSoldOut` answers the sort's question ("anything left here?") rather than the buy
  button's ("a rung to buy?"), so the one moment the row has something new to say is not the
  moment it drops to the bottom of the shop. Its text says so too: a third state beside filling
  and finished, which must state that the trade costs nothing, because giving up a full pool of
  haste looks like a loss and the reason it is not one does not fit on a button
- **The claim is drawn disabled mid-round, not hidden.** It is legal only between rounds (see
  [04-economy-formulas.md](./04-economy-formulas.md#the-claim-the-dahan-find-their-strength)),
  and hiding it would make a button appear out of nowhere at the end of a round nobody was
  watching the shop during. Disabled with the reason in its tooltip is how a row explains a rule
  it cannot bend
- **The pool row is bought in denominations, not one rung at a time.** `dahan_remember` ends in
  a strip of buttons — one per `bulkAmounts` entry, then a **Max** that takes everything the
  purse can pay for — instead of a single Buy. Each button's tooltip names the Fear it will
  actually spend, which near the cap is less than the button says: a `+1000` with 400 units of
  pool left buys the 400 and charges for 400. A denomination the purse cannot cover is disabled
  rather than dropped, so the strip never reshuffles under the cursor. A bulk buy the purse
  cannot cover is refused whole and never part-paid — Max is how the player says "as much as I
  can afford"
- **A pool shows its effect where a ladder shows its tier.** `Tier 4271` is true and useless;
  the row reads `42.71% faster`, to two decimals, because one Fear is a hundredth of a percent
  and a readout that printed the same number for `+1` and `+10` would say a purchase did
  nothing (`upgradeStatusText`)
- **Every revealed row in the Fear catalogue is drawn, and every one of them is buyable.**
  Two automations used to be hidden until a Presence purchase opened them, and before that a
  dead row sat on the list wearing a note naming the Presence row it was waiting on. Neither is
  coming back — not for an automation, and no longer for board power either
- **The one gated row is not on the shelf until its Presence row is bought.** `shore_holds`
  carries `needsPresence` and is both refused and hidden until `presence_shore_holds` is bought
  (see [05-progression.md](./05-progression.md#the-shore-holds)). A row a Fear purse cannot buy
  at any price is not a row the Fear shop has anything to say about; the Presence shop is where
  it is advertised, and that is where it is bought. The hiding is the shop's telling of the
  rule and not the rule: `purchaseUpgrade` refuses the same buy through `upgradeGateOpen`, so
  no path that skips this render can buy it either
- **A row the player has not revealed is in neither half.** `upgradeRevealed` is the one filter,
  and it answers both halves: it reads `upgradeGateOpen` first, then the row's own `revealedBy`.
  `power_card_interval` waits on the first power card; `shore_holds` waits on both the first
  card that lays Defense and the Presence row. The implication runs one way only — a shut gate
  hides, a reveal refuses nothing
- **An automation granted by Presence appears sold out and stays there** across a Reclaim. It
  reads as owned through `upgradeTier` like any other bought row, so it sinks into the sold-out
  fold by the ordinary rule and needs no separate treatment — the one visible difference from a
  Fear purchase is that the wipe does not bring it back
- Because a Presence purchase decides which rows are *sold out*, what the Presence catalogue
  owns is part of the shop's render signature. Nothing else in the Fear list moves when one is
  bought, so without it the newly granted rows would keep offering a Buy until the next purchase

5a. The ascension panel — in the rail, below the shop
- Drawn **once ascension is unlocked** (`ascensionPayout >= ASCENSION_UNLOCK_PRESENCE`) **or
  once the player has Reclaimed at least once** (`meta.ascensionCount > 0`). Before the first
  of those it is absent rather than dimmed: every other locked thing on the page is something
  the player can work toward buying, and this one is not for sale at any price. A panel that sat
  there dead through a whole first cycle would be teaching the wrong lesson about what locks
  mean here
- **It does not disappear again** when a fresh cycle's payout is back under the threshold. The
  unlock is per cycle, but the panel is where Presence held and the Presence catalogue are
  drawn, and those do not go away. In that state the Reclaim button is disabled and the hint
  under it reads `ascensionLockedHint`, which names the 5 Presence the payout has to reach.
  A short payout outranks a running round in that hint: the round ends on its own, and a player
  told to wait for the round who then finds the button still dead has been misled
- Below the shop, not above it. The shop is what the player does every round; this is what
  they do once per cycle, and the rarer control goes further down
- It shows, in this order: **Presence held**, **what Reclaiming would pay right now**, **how
  much further this cycle has to go before that pays one more**, and **the Presence catalogue**
- The payout figure is the panel's centre of gravity — it is the whole of the decision. It
  moves as the cycle earns, so it is patched per frame rather than left to the panel's rebuild
- **The gap to the next Presence rides directly under the payout**, small and in the Presence
  hue, because it is the same figure read forward rather than a second reading of the purse.
  The payout is a square root: the number alone cannot say whether one more Presence is a round
  away or six, and the rungs grow further apart with every one taken. It counts
  `cycleFearGenerated` for the same reason the payout does, which is also what keeps the two
  from ever disagreeing about a round in progress
- **What will be lost is stated before the button, not after it.** Fear banked, and the number
  of upgrade tiers about to be given back. Reclaiming is the one irreversible action in the
  game, and the only one that can undo hours
- **The Reclaim button confirms.** One click arms it, a second commits, and anything else on
  the page disarms it. Not a modal — the numbers it is asking about are on the panel behind it,
  and a dialog would cover the one thing worth reading
- **Disabled while a round runs**, like the round controls, and for the same reason ascension
  is a between-rounds action. It stays visible rather than hidden, so the panel does not change
  height at every round boundary
- A Presence row reads like a shop row and deliberately so — name, what it grants, price,
  buy — but in the Presence colour rather than the Fear one. The two catalogues must not be
  mistakable for each other at a glance, because the currencies are not interchangeable
- **Every Presence row is a one-off except `presence_fear_remains` and
  `presence_deep_water_comes`.** A one-off carries `is-one-off`, reads *Unlocked* rather than
  *Maxed* when bought, and shows no tier chip — `presenceUpgradeStatusText` returns `""` for it,
  which is the same answer `upgradeStatusText` gives a non-repeatable Fear row. The two ladder
  rows take the other branch of all three: no `is-one-off`, *Maxed* at the top rung, and a tier
  chip. `presence_fear_remains` draws a plain `Tier n/10` from the Fear shop's own
  `shopTierLabelMax` — a Presence ladder is not different enough from a Fear ladder to be worth
  a second phrasing the player has to learn. `presence_deep_water_comes` draws
  `presenceTierFastForward` once a rung is owned, which counts the same rungs and then says what
  the rungs owned are granting right now — `Tier n/3 — fast-forwards w waves (s%)`. It is the
  one row whose grant moves for a reason the player did not click (`meta.bestWaveReached`), so
  the chip is the only place the shop states it. At `0/3` it falls back to the plain label: a
  tail reading *0 waves (0%)* is the row's own sentence told backwards. It is also the only
  row whose **price moves as it is bought** (3 → 4 → 5, from `costs` rather than `cost`),
  which the buy button reads live off `presenceUpgradeCost` like every other row
- **A locked Presence row is drawn dead, not hidden.** `presence_dahan_endure` carries
  `locked: true` in the catalogue and cannot be bought (see
  [05-progression.md](./05-progression.md#the-row-is-currently-locked)). It keeps its place in
  the buyable half — it is not maxed and must not sink into the sold-out fold, which would say
  the player owns it — and it keeps its name and its text, because the row is being shown
  early on purpose. What changes is the button: **disabled, and reading *Noch nicht* / *Not
  yet* instead of a price**, because a locked row has no price to quote and an 8-Presence label
  above a dead button reads as "you cannot afford it" rather than "this is not selling". The
  row carries `is-locked`, which dims it a little less than a sold-out row and gives it no
  accent border: it is neither a reward nor an offer. The disabled button is the *shop's*
  telling of the rule and not the rule — `purchasePresenceUpgrade` refuses the same buy on the
  same flag, so no path that skips this render can buy the row either
- **A Presence row's text quotes no price.** Not the row's own — that is on the buy button —
  and not the Fear price of what it grants either: a grant is bought once, its worth is "this,
  forever", and a player reading the Presence shop is not shopping in the Fear one. A grant row
  names what it hands over in plain words and stops
- **A row's text says what the next click buys, not what is already owned.** The ladder rows
  are what makes that a rule worth stating: `presence_fear_remains` promises its Fear *per
  rank* and `presence_deep_water_comes` quotes the share of the rung *above* the one owned, at
  the top rung falling back to the rung owned, which is exactly true there. Where a ladder's
  standing grant needs saying at all, the **tier chip** says it, not the sentence — one live
  figure in one place, and the sentence stays the same length at every rung
- **Every row's text is short enough to read at a glance.** A Presence row is bought once or a
  handful of times and read every time the shop opens, so the sentence names the mechanic and
  stops. What a mechanic costs, how far it stacks, and what caps it are the pills', the chip's
  and the spec's business
- A bought Presence row sinks into its own sold-out block, folded shut behind a count, exactly
  as a bought one-off does in the Fear shop

6. Log and utility controls
- Event log
- Manual save button
- Export and import buttons, and the status line they answer on
- Wipe save button
- Language toggle

**Export and import move a run between machines, and both are one click.** Export downloads the
state as a file named for the wave it holds, so a folder of them can be read without opening
any. Import opens a file picker, never a box to paste into: a save is carried between a desktop
and a laptop, and what carries it is a file.

Two rules protect the run already in progress:
- **An import always asks first.** It replaces the run on screen, which makes it the second
  control on the page — after the wipe — that can end a round the player is in the middle of.
  A file from an older version says so in stronger terms, because loading it starts a fresh
  game rather than the run in the file
- **A file that fails is refused, not partially loaded.** The reasons are distinct and both are
  shown on the status line: a file that is not a save at all, and a save whose contents no
  longer match its checksum. Neither touches the current run

The file is base64 with a checksum rather than plain JSON, so a save is not editable by accident
or by curiosity. It is not a security measure and is not documented as one: the engine sources are served
to the browser, so anyone who reads it can recompute both. It raises the cost of nudging a Fear
count from "open the file" to "read the engine" — the localStorage entry was always reachable
from the dev tools, and still is.

## Ability Status Rules

- An ability control shows one of: locked (with its price), ready, on cooldown (with
  remaining time), or armed (waiting for a land click).
- An armed ability can be cancelled by clicking it again, returning
  `pendingAbilityTarget` to `null` without spending the cooldown.
- A locked ability's price is disabled while `resources.energy` is under it. The card is
  never hidden and never reorders.
- Buying is allowed during a running round, not only between rounds — see
  [02-core-loop.md](./02-core-loop.md#energy). A bought ability appears in the bar ready, not
  cooling: the purchase was the cost. So does a bought tier.
- **The Focus pill names what the rung buys as well as what it costs** —
  `25 Energy - Cooldown -2 Sec`, the price first and then the effect, the reading order every
  other price on the bar uses. A price on its own left the ladder's one rule to be inferred from
  a countdown, and a player reading only the price reads the ladder backwards: the rungs get
  dearer and the seconds never do. The pill sits immediately left of the countdown because that
  is the number it buys down, and it disappears at the floor rather than quoting an infinite
  price. The label has no room for the word *Focus*; its tooltip carries that, plus the part one
  rung cannot show — that every purchase takes the same amount off — and where the ladder stops.
- **The seconds on it are the seconds the countdown will lose**, which is not a fixed number.
  Two corrections stand between the beat the ladder buys and the figure on the pill, and both
  have to be applied or the pill promises a drop the player never watches:
  - `round.abilityCooldownMult`, the round's permanent haste. A rung buys one whole beat off the
    ability's *own* clock, and the bar draws that clock after the multiplier.
    `abilityFocusSecondsPerStep` takes the same two clamped readings the bar takes and subtracts
    them, rather than returning `focusStepBeats * TIME_SCALE`.
  - **the speed dial.** One beat reads `2 Sec` at 1x, `1 Sec` at 2x and a quarter of one at the
    playtest speed. The pill goes through `dialSecondsText` and the countdown beside it through
    `displaySeconds`, so the two numbers sitting side by side on the card always agree. This is
    why no string may hardcode `2s`.
    The two divisors are deliberately **not** the same during a fast-forwarded opening.
    `displaySeconds` divides by `effectiveGameSpeed` — the speed actually being applied — because
    a countdown the player is watching move must say how long it really has. `dialSecondsText`
    keeps dividing by the **dial**, because it prices a *purchase* against the round the player
    chose to play, and a pill flickering to a fiftieth of its figure and back would be
    describing an instant rather than the round. This is the one place the two readings are
    allowed to disagree, and the fast-forward is the only thing that makes them.
    Because that division is applied when the pill is **written** and the per-frame patch only
    touches its price and whether it is dead, `gameSpeed` is part of the ability bar's rebuild
    signature - the same reason both shop panels carry it. Without it a turn of the dial leaves
    every pill quoting the seconds of the speed before it, beside a countdown already redrawn at
    the new one.
- **The log line is written through the dial the purchase was made at**, matching the pill rather
  than the engine's authored clock. A line is a record of a moment and the dial can be turned
  afterwards, so an old line can disagree with the current bar — accepted, because the
  alternative is a pill reading `-1 Sec` and a log reading `-2 Sec` about the same click.
- A **tiered** ability's card carries its current tier and the price of the next one. It is
  castable and buyable at once, so it cannot be the single button the others are — a button
  inside a button is not markup. The card becomes a container holding two: the cast surface,
  and the tier row beneath it. It keeps the same card styling either way, so the bar still
  reads as one column of equal things.
- **The tier chip is a fold, and the whole ladder is behind it** — see
  [the tier list](#the-tier-list) below.
- **An ability whose automation is owned carries a switch in its card**, which is what says
  whether that automation still casts. It sits inside the card, beside the cast button it
  automates — the same rule that puts the auto-wave toggle beside the wave countdown and the
  auto-round toggle beside the round button. Not in the shop row where the upgrade was bought,
  and not collected into a settings panel. It is drawn on ownership (`autoCastOwned`), so it
  appears the instant the upgrade is bought — already on, because a player who just paid
  for an automation should not have to click a second time to get it — and never disappears
  again. All five ability automations get one, including the two whose abilities need no
  target: a control that appears on three cards and not the other two is a rule with an
  exception the player has to discover.
- **It is drawn as a sliding switch, not a tick box.** What it governs is a setting that stays
  where it is put until it is put back, which is the shape a phone's settings screen uses and
  not the shape of a choice being confirmed. Underneath it is still a checkbox input — hidden
  behind the track it paints, so the keyboard, the label's click forwarding, and everything
  that reads or writes `checked` keep working on a plain checkbox. Hiding it must leave its
  box in the layout (not `display: none`), or the focus ring goes with it.
- **One switch, worn by all three automations the player can switch**: the wave, the round, and
  each ability's auto-cast. Same track, same colours, same shape, sized in `rem` rather than off
  whichever line it landed on — the wave toggle and the auto-cast toggle are the same object
  and must not be two objects that merely rhyme. What drives it differs by home and the shape
  does not: on a card it is the hidden checkbox behind the track, in the HUD it is the button
  around it wearing `.is-on`.
- **Two sizes, and the second one is a scale rather than a redraw.** The switch takes its size
  from its neighbours: the small one on the HUD strip and in the card's foot, where it shares a
  line with footnote text, and a half-again larger one beside the round button, which is the
  biggest control in the rail and next to which the small one reads as a speck. Track, knob and
  inset are three custom properties on `.auto-switch` and the knob's travel is derived from
  them, so a home that needs another size sets the numbers and never redraws the switch.
- **The round toggle's label stacks onto two lines**, which is what lets the pill grow with the
  switch instead of sprawling sideways, and lands it at the round button's own height. Where
  the label breaks is the **locale's** business, not the layout's: `Auto-Runde` and `Auto round`
  do not break in the same place, so the break lives in the string and the CSS only agrees to
  honour it (`white-space: pre-line`).
- **The label says what is switched, never whether it is on.** That reading belongs to the
  slider; a word repeating it is a second answer to look at. So the two HUD toggles read "Auto"
  and "Auto round" at all times, and being on takes nothing but the switch and brighter ink —
  the teal fill that used to flood the whole button is gone, or the button would be shouting
  the same thing the slider already says.
- **Three card shapes, not four.** A checkbox cannot live inside a button any more than a
  price button can, so the switch forces the same container shape the tiered card already uses.

  | Ability state | Shape |
  | --- | --- |
  | Locked | card container, dimmed, with its price button |
  | Unlocked, automation unowned | a single button |
  | Unlocked, automation owned | container + cast button + a foot holding the switch |
  | Tiered (`innate_power`) | as above; the switch joins the foot the tier and its price share |

- **Under the Energy purse: where Energy comes from.** It is the one currency the player earns
  by fighting rather than by surviving, and the purse only ever shows a total. The note names
  the income (1/2/3 per Explorer/Town/City, plus Boon of Vigor) and — the part nothing else on
  the page says — that it and everything bought with it reset when a round starts. It names
  `headwaters` as the one thing that reset does not take to zero, since the shop row is
  otherwise the only place a player could learn that a round can open with Energy at all.

## The auto-buy sheet

A drawer under the Energy purse holding every setting the auto-buy resolver reads
([05-progression.md](./05-progression.md#auto-buy)). It is closed by default and unfolds in
place, above the ability bar.

- **The button lives in the purse**, beside the playtest grant and at the same footnote weight:
  it is only ever read next to the number whose spending it decides. It appears the instant
  `auto_buy_abilities` is **owned** (`autoBuyOwned`, off `upgradeTier`, not the round snapshot)
  and never disappears again — the same reading the auto-cast switch takes.
- **It is the same button pressed, not a second one that says close.** `aria-pressed` and
  `aria-expanded` both follow the open state, so the control that opened the drawer is the
  control that shuts it, and there is never a pair to tell apart.
- **The spend ladder is drawn cumulative.** Every rung at or below the chosen one lights its
  marker, so "everything down to here" is visible rather than carried by the wording alone.
  `off` is never marked as covered — it is the absence of the ladder, not its first rung.
- **The top rung is drawn even before `presence_river_deepens` is owned**, greyed, with a
  caption naming the row that would open it. A control that appears from nowhere later is a
  control the player never learns is coming.
- **Every visual reads the effective rank, not the stored preference.** They differ on exactly
  one save — one that chose the top rung before owning the row — and drawing the stored choice
  there would describe something the game is not doing. The preference is not lost by going
  undrawn; it is still what turns Focus on, with no second click, when the row is bought.
- **Groups the dial has not reached are dimmed and inert, never removed.** The sheet must not
  change height as the ladder is walked: a panel that reflows under the pointer is a panel that
  gets misclicked.
- **The Innate cap is not in the sheet.** It lives in the Energy purse, beside the button that
  opens the sheet — see [The Innate's Energy split](#the-innates-energy-split) below. The sheet
  holds what is about the bot; where this round's Energy goes is about the purse.
- **The Innate's tiers are not a rung.** The ladder is `off` / `unlocks` / `+ Focus`, and the
  tiers ride the `unlocks` rung with the rest of the ability bar — its caption reads *and Innate
  tiers*, because nothing else on the sheet says where they are bought and the split above only
  says how far. Saying so on the rung is what keeps the removed rung from reading as a lost
  feature.
- **The per-ability opt-outs use the auto-cast switch verbatim.** Both answer "may the
  automation touch this ability", one wave of the hand apart, and giving the second question a
  different shape would make them look like different kinds of decision. An ability with no
  Focus ladder is left out of the list rather than shown dead.
- **Prices in the captions are built from the catalogue**, never written into `i18n.js`. A price
  in a translation is a price that goes stale silently in one language and not the other.

### The Innate's Energy split

A segmented row in the Energy purse, between the label and the total, reading *Energy to:
Focus | Innate Tier 2 | Innate Tier 3*. It sets `ui.autoBuy.innateCap` — see
[05-progression.md](./05-progression.md#where-the-energy-goes) for what it means.

- **In the purse, not on the card and not in the sheet.** It divides this round's Energy between
  two claims, and the purse is the line that *is* this round's Energy — the number it splits is
  the number beside it. It is held in the middle by its own auto margins rather than by an order
  in the markup, so it stays between the label and the total whether or not the playtest grant
  is showing. There is exactly one control for it — no mirror in the sheet, because two editable
  copies of one setting can disagree.
- **The option names carry "Innate"** — *Innate Tier 2*, not *Tier 2*. On the card the ability
  was the heading above it; in the purse nothing else names it, and a bare tier number beside an
  Energy total says nothing about what it is a tier of.
- **Drawn only at the dial's top rung**, and that is the whole of the visibility rule. It is a
  split rather than a cap, and a split needs two claims: one rung down the tiers are still
  bought but Focus is not, so the row would be offering this round's Energy to something that
  is not being bought — and the tiers take it all, which is what the hidden row would have said
  anyway. It is gone entirely once the last tier is bought: with nothing above the current tier
  there is no split left to make.
- **The options are the tiers still above the current one**, read off the catalogue rather than
  written out, so the row shrinks as the Innate climbs and is gone once nothing is left to buy.
  A fourth tier would appear here without the file being touched.
- **Reaching the target reads as *Focus* again.** A cap at or below the tier already standing is
  not a target, it is "leave it alone" — so the row answers Focus of its own accord rather than
  pointing at a tier that has already been bought. That is "buy up to here, then back to Focus"
  drawn, with no second rule behind it.
- **A segmented pill, the same shape as the speed dial**, for the same reason: these are settings
  of one control, so the chosen one is lit and the rest recede. A row of equal buttons would read
  as three commands rather than one choice.
- **The chosen option is patched, the option list is rebuilt.** Which one is lit moves on every
  click and must not rebuild the row under the pointer; how many there are moves only with the
  dial and with the tier, and its own signature carries both (`energySplitSignature`) — the row
  is not in the ability bar any more, so it renders and patches on its own.

### Folding it away

Five ways, all writing through one setter so the button's pressed state, the sheet's `hidden`
and the saved flag can never disagree:

1. the purse button again, 2. **Done** at the foot — because after a scroll the purse button is
behind the player rather than in front of them, and it returns focus to that button so the
keyboard is not stranded on a node that just vanished, 3. **Esc**, 4. a click outside, and
5. **the round's own start**, which is in the engine (`startRound`) rather than here because a
round can begin with nobody clicking anything.

That fifth one is what earns the whole design. The sheet pushes the ability bar down the page,
which is harmless while it is being read and a misclick waiting to happen once waves are
running — so rather than refusing to open during a round, it simply cannot survive into one.
Reading it and playing are not things anyone does at once.

**Clicking away is bound to `click`, not `pointerdown`.** Closing the sheet pulls the ability
bar up the page; on `pointerdown` that happens *between* press and release, and the click is
then dispatched to the common ancestor of what was pressed and what was released — so a press
aimed at a card lands on whatever slid into its place. That is the misclick the round's collapse
exists to prevent, reintroduced by the control meant to be harmless. On `click` the shift
happens after the event has been delivered. The click is not swallowed either: this is an inline
drawer, not a modal, and a click on the board is a click on the board.

## The automated fold

A strip above the ability bar carrying the two controls that act on every **automated** card at
once: the **fold**, which folds those cards down to a single line and unfolds them again, and
the **master switch**, which throws every Auto switch in the bar at the same time. The fold is
backed by `ui.automatedCollapsed`; the master switch writes the same `ui.autoCast` map the
switch on each card writes.

### Why

An automated ability is one the player has stopped pressing. Its card goes on saying what it
does, at full height, in the part of the rail where height is scarcest — five kit cards plus a
hand of power cards — and every reading on it has already been used up. The description, the
countdown, the Focus price, the Innate's tier and the price of the next one all answer the same
question, *what should I do with this card*, and throwing the Auto switch was the player
answering it. Once four or five automations are owned, most of the bar is answers to a question
nobody is still asking, in front of the two cards that do want a click.

Folding the cards one at a time would be a second control on every card and a second thing to
maintain per card. There is one decision here — *am I reading the automated cards or playing
past them* — so there is one control.

The master switch is the same argument one level up from the card. Handing the round back to
the hand — or handing it all to the automation again — is one decision, and paying five clicks
for it, in five different places on a rail that scrolls, is the decision being charged by the
card. The strip already exists and already counts what it would act on, so the switch that acts
on all of them belongs on it, wearing the same shape it wears on every card it moves.

### Rules

- **The strip shows as soon as one card is drawing an Auto switch** — an unlocked kit ability
  whose automation is owned (`autoCastSwitchIds`), whatever the switch is set to. Not "as soon
  as one is on": the master switch is what turns them back on after they have all been turned
  off, and a strip that left with the last switch would take that control with it.
- **The fold goes dead rather than away when nothing is on Auto.** There is nothing to fold, so
  it dims and refuses the click, and its title says why. Hiding it instead would drag the
  master switch sideways out from under the pointer reaching for it.
- **The master switch prints the count it acts on** — `AUTO (3)` — in the place the fold's
  `3 on auto` tag used to sit. It is on whenever anything is on, so a click from any mixed
  state means *all off*, and only a click from a strip with nothing running means *all on*.
- **It flicks switches and nothing else.** Nothing is refunded, no automation is un-bought, and
  no cooldown moves — the same promise the switch on a card makes (`setAutoCastAll` writes
  through `setAutoCast`, one writer for both). It moves exactly the switches that are on
  screen, so no automation the player cannot see changes under them.
- **It is wired outside the ability bar's click delegate**, like the fold beside it: a control
  that acts on every card must not be reachable through the path that casts one. It listens on
  `change` rather than `click`, because its label forwards a click on its text to the checkbox
  — a click handler would arrive twice — and because `change` is what the keyboard sends.
- **The fold follows the Auto switch, not the purchase.** A card whose switch is off is a card
  still being cast by hand, and it stays open however the fold is set. This is what makes the
  fold safe to leave on: switching one ability back to manual brings its card straight back
  without touching the fold. It reads the switch as the player sees it — ownership plus
  `ui.autoCast`, not the round snapshot — so an automation bought mid-round folds at once
  rather than at the next round.
- **A folded card is one line, and the line carries three things**: the ability's **name**, the
  **cooldown sweep** washing across the card behind it, and the **Auto switch**. That is the
  whole face. Everything else goes:
  - the description,
  - the cooldown seconds and the ready/armed label,
  - the Focus pill and its price,
  - the Innate's tier chip, so its ladder cannot be folded out,
  - the Innate's next-tier price.

  Name and switch come from the card's head and foot respectively, so the folded card is those
  two containers laid side by side rather than a third markup shape. The sweep is absolutely
  positioned and stays out of that flow, which is what lets it keep washing across the whole
  card — the one moving thing left on a folded card, and the reason "is it still running" needs
  no words.
- **The fold hides readings, never rules.** Focus and the Innate's tiers go on being bought
  exactly as they were: by auto-buy, which never reads this bar at all, and by the player the
  moment the card is unfolded. No price moves, no ladder resets, no cooldown changes. Whatever
  the fold stops **showing**, it does not stop **doing**.
- **A folded card still casts.** The bar's click handler takes the whole card, so a folded card
  is a one-line cast surface rather than a dead one. The keyboard is the exception: the cast
  button carried the focus ring and is one of the things folded away, so a folded card is cast
  by pointer or not at all. Unfolding gives it back.
- **The Innate's own tier fold is left alone.** Its chip is hidden, not switched: unfold the
  card and the ladder is open or shut exactly as the player last left it.
- No engine path writes `ui.automatedCollapsed` — like `ui.legendCollapsed`, only the player
  folds it, and it survives rounds and reloads.

### Where it is applied

Per frame, in the ability bar's patch pass, on the same loop that ticks the Auto checkboxes —
never at render time and **not in `abilityBarSignature`**. The switch states are deliberately
outside that signature: folding them in would rebuild the bar under the pointer on every click
of a switch. Writing the fold class on the frame the box is read means a click on one switch
folds or unfolds its own card with nothing rebuilt.

## The tier list

The ladder behind the tiered card's tier chip: every tier the ability has, the one it stands
at marked. Shut by default, and folded out by clicking the chip.

### Why

The chip named the tier and stopped there, which answers *where am I* and not *where does this
go* — and the Innate is the one ability in the kit whose whole shape is the second question.
The foot's price says what the next tier costs but not what it **is**, so a player weighing
40 Energy against a Focus rung was pricing something they had never seen. Three tiers that
replace each other wholesale is the most interesting decision the round has, and it was being
made blind.

### Rules

- **The chip is the handle.** It keeps the class it wore as a label, so the foot's layout is
  untouched, and gains a caret and `aria-expanded` on top — the same fold the legend head and
  the shop's sold-out divider are, at chip size. It is drawn as a fold rather than as a
  control: no fill and no border, because the foot beside it already carries a real price bar
  and two filled buttons on one row read as two things to buy.
- **The chip must not cost the price its line.** The foot is the narrowest row on the card,
  and the caret is width the bare span did not take. `Tier 3: 150 Energy` broken over two lines
  doubles the foot's height and shoves every card below it down the rail, so the price never
  wraps and never shrinks — the chip is the shorter label and is the one that gives. The chip
  carries no padding of its own for the same reason.
- **It stays live when the round is not running.** Every other pressable thing in the bar goes
  dead between rounds because it spends something. This spends nothing — it is reading matter,
  and the shop between rounds is exactly where the next round's tier is being decided.
- **The list is not a cast surface.** The bar casts on anything that falls through its click
  handler, so the list claims its own clicks. Without that, scanning what tier 3 does would
  arm tier 2 at the next land clicked.
- **Every row is written from `ABILITIES`, through `abilityTierRows`.** Same rule `abilityText`
  follows, and for the same reason: a tier retuned in `content.js` must not leave a preview
  promising damage it no longer does. A tier read ahead of time says exactly what it will say
  once bought — that is the claim the list makes, and
  [08-acceptance-tests.md](./08-acceptance-tests.md#ability-checks) holds it.
- **Only the rung actually for sale carries a price**, and it is the same figure
  `abilityUpgradeCost` charges — read off the tier below it, which is the field the purchase
  spends. The tiers past it are priced through it, and quoting a total the shop will never
  charge in one go would invent a price the game does not have.
- **Cooldowns go through `dialSecondsText`**, like every other watched duration, and take the
  round's permanent haste. The list sits inches from a running countdown and must not quote a
  different clock.
- **Three states, readable from the corner of the eye.** The tier in the slot is lit and marked
  down its side; the ones behind it are faded to the record they are; the ones ahead sit at
  full legibility. The Energy accent picks out the price, because Energy is what buys a tier.

| `status` | Means | Tag |
| --- | --- | --- |
| `held` | the tier in the slot right now | Current |
| `spent` | behind it, no longer castable | Passed |
| `ahead` | still for sale | its price, or Later |

### Where the open state lives

In `ui.js`, not in the save — a view preference, the same reasoning as the shop's sold-out
fold. It is **not** in the ability bar's rebuild signature, so folding is done in place; the
flag is still set, so the next real rebuild — a tier bought, a language switch — draws it the
way it was left. Buying the tier is exactly the moment the list is open, which is why the flag
cannot live inside the render.

`.tier-list` needs `display: none` under `[hidden]` for the fold to take — the same trap the
legend body and the sold-out half both fell into.

## Power Cards

The feature is [10-power-cards.md](./10-power-cards.md). Four surfaces, each reusing a shape the
page already had rather than inventing one:

- **A card in hand is a card in the ability bar**, drawn with the same styling and the same four
  states as a kit ability, and taking Focus the same way. It carries no unlock price (a card has
  no unlock cost) and no auto-cast switch (no automation bought it). Cards sit after the kit and
  in draw order, so the bar still reads top to bottom as the order the round was built in, and a
  card arriving at wave 45 does not shove the five abilities sideways. The one mark separating
  the two is hue: a card wears a Presence-coloured left edge and a `Card` tag where a tiered
  ability wears its tier, because that is the currency that bought it.
- **The re-draw** is a button inside the freshly drawn card, priced in Energy, disabled while the
  purse is under it — the same treatment a locked ability's price gets. It disappears the moment
  the card is first cast, because casting is accepting. It never blocks the round: no modal, no
  pause, no timer.
- **Tsunami's optional half** is a sliding switch inside its card, exactly the auto-cast control:
  a setting that stays where it is put, drawn from the moment the card is in hand. Its ticked
  state is patched per frame rather than rebuilt, like every other switch on the bar.
- **The draw shop** sits at the top of the Presence panel, in a frame of its own rather than as
  another catalogue row — three cards side by side is a different shape from a price and a tier.
  The three are stacked, not columned: the panel is a narrow sidebar and three cards across
  would be four words wide each. A re-roll button sits under them, dead rather than dear once
  three or fewer cards are unowned. Its price **names the currency** — `Re-roll: 3 Presence`, the
  buy button's own phrasing — because a bare number in brackets next to the word re-roll reads
  as a tally of re-rolls remaining rather than as what one of them costs. The offer is state,
  not a render — it survives a reload unchanged, and the boot path rolls and **saves** the first
  one, since an offer that existed only in the DOM would make the re-roll price decoration.
- **Each offer prints its cooldown**, in real seconds like every other countdown on the page —
  so the speed dial divides it, and the Presence panel's signature reads `gameSpeed` for the same
  reason the Fear panel's does. It is the number the purchase turns on: the three on offer differ
  far more in how often they may be cast than in what one cast does, and effect text alone cannot
  say that Tsunami waits five times as long as Pull Beneath. A tooltip carries the rest — that
  Focus comes off it, and that no card casts itself, which is what makes the number matter.
- The figure is the **authored** cooldown, not `abilityCooldownSeconds`: that one reads Focus,
  which nobody has bought on a card they do not own yet, and `round.abilityCooldownMult`, which
  is 1 in every round today but is frozen per round — so an offer read between rounds would be
  quoting a fight that is already over.
- It sits on **a line of its own** between the name and the effect text, rather than as a mark on
  the right of the name line where an ability card carries its state. Card names here run to four
  words, so a right-aligned mark wrapped under the long ones and sat inline on the short ones, and
  a number that lands somewhere different on every row cannot be compared down the column. The
  label carries the word as well as the number: a bare `24s` beside a price does not say which of
  the round's several clocks it is.

### The card arrival

A card reaching the hand is the one thing a round *gives* rather than sells, and for a while it
was the quietest event in the game: the entry appeared in the ability bar, a log line was
written, and nothing else happened. The bar lives in the rail and the player is watching the
island, so a card could arrive at wave 45 and simply be found there twenty waves later.

Five surfaces now carry it, and four of them are deliberately staged as one movement — a
countdown, a moment, a landing, and a mark that waits. The fifth is the appointment those four
count toward:

- **The countdown**, on the wave HUD tile. The drip is the only reward in the game whose arrival
  is known in advance to the exact wave, and the wave tile is where waves are counted, so it goes
  there rather than beside an Energy it will never cost. It reads `Card in 4 waves`, then
  `Card: next wave` on the last reading, which is the only one that brightens and pulses. **A
  reward nobody saw coming reads as noise**; the same reward with four waves of anticipation in
  front of it reads as an arrival, which is what the drip is for. Three states hide the line
  outright rather than printing a dash: no round running, no card owned, and — the one worth
  naming — every owned card already in hand, because a countdown toward a draw that will pass
  silently is a lie with a number on it.
- **The appointment**, beside the Abilities headline: the wave number the next card is due on,
  in the headline's own serif and clearly under its size, in Presence violet. It is not a
  duplicate of the countdown above — that one says *how many waves are left*, against the wave
  clock it sits on, and this one says *which wave*, over the bar the card will appear in. It
  hides on the same three conditions. **It does not belong at the foot of the card shop**, where
  it used to sit: that panel is reachable only between rounds, so the line was on screen at the
  one moment its number could not be acted on and gone for the whole of the round it described.
- **The reveal**, laid over the island for `CARD_FX_MS`. It prints the wave that earned it as a
  kicker, then the name, the effect, and the cooldown — the same three the shop's offer rows
  carry, in the same order, so a player deciding whether to keep the card is reading the layout
  they bought it in. It goes over the **board**, not in the rail, because the board is where the
  player is looking. **It takes no pointer events at any depth**: the lands underneath stay
  clickable through it and an armed ability can still be aimed. There is no button on it and no
  timer to beat — it expires. That is what keeps it inside
  [02-core-loop](./02-core-loop.md)'s rule that nothing in a round waits for input.
- **The entrance**, on the card as it lands in the bar — a drop, a Presence-coloured flare, and
  done inside a second, so it is over by the time the eye leaves the fading reveal. It is keyed
  off the fx rather than off "is this new to the bar", so a rebuild for an unrelated reason (a
  Focus purchase, a language switch) never replays an arrival that already happened.
- **The mark that waits**, and the only one of the four not on a clock. A card is lit — a steady
  Presence glow, no motion — from the moment it lands until the moment it is **first cast**. The
  reveal expires and the entrance finishes, and a player who was reading a land through both has
  still been given a card; this is what greets them when they finally look. It is keyed off
  `pendingRedrawId`, so "lit" means exactly "handed to you and not yet used" — and not by
  accident, that is the same window in which the re-draw is still on offer. It outlasts the
  re-draw *button*, which also needs a non-empty swap pool, so a round's last card is still lit
  with no button on it. Affordability still wins on the border, as it does on every other card in
  the bar: a warm edge means "you can pay for this" everywhere else and must not stop meaning it
  here.

Two mechanics hold the four together:

- **One fx, `ui.cardFx`**, the fourth sibling of the defeat, Blight and round-end marks, carrying
  `{ cardId, wave, at }`. It runs on **`CARD_FX_MS`, not `DEFEAT_FX_MS`**: the other three mark a
  number that moved, which an eye catches or misses in a moment, while this one carries text the
  player is meant to actually read before deciding whether to keep the card. Stretching the
  shared constant would have lengthened every defeat chip with it. Both draw paths write it —
  the drip and the re-draw — because a swap is a card arriving by every measure that matters, and
  it is precisely what the Energy was spent to see.
- **The scroll waits for the reveal to finish.** The card is brought into view only once the
  reveal has expired, and only if it is not already on screen. The two would otherwise fight: the
  reveal is drawn over the board and the bar is elsewhere on the page, so scrolling at the moment
  of the draw would carry the player away from the very thing announcing it. `block: "nearest"`
  keeps the movement to the minimum that works, which makes the desktop layout — where the bar
  sits beside the board the whole time — a no-op.

Under `prefers-reduced-motion` the countdown's pulse and the card's entrance drop to the state
underneath them (brightened text, the card itself). The reveal is the exception that cannot
simply drop its animation, since the animation is what makes it visible at all: it holds at full
opacity for as long as the fx is fresh, and the patch that empties the layer is what takes it
away — appearing and disappearing with no scale and no fade between.

On the board a land carrying **Defense** reads it three ways. The **shield badge** in the chip's
head carries the Defense points, on any land carrying Defense at all — it is the only one of the
three that shows a partial cover at a glance, and the only one visible while the eye is on the
board rather than on one chip's text. The pressure chip and the detail line say which of three
stories is true — no Defense, a partial cover (spelled out as a reduction), or total denial, which
replaces the rate line rather than decorating it. A denied land must not report "0% / s, next in
never": there is no rate to quote, and that is the whole of what the Defense bought. The land panel
carries the remaining Defense points in its own forces block, present only while there is Defense
to report.

Two sentences change when [The Shore Holds](./10-power-cards.md#the-shore-holds) is owned,
because they state the rule the row rewrites: the **denied detail line** and the legend's
**Defend** note. Both have a second version in `i18n` (`pressureDetailDeniedHeld`,
`legendDefendNoteHeld`) and both are chosen through `shoreHoldsActive`, which reads the round's
upgrade snapshot rather than what is owned — so a row bought mid-round starts saying so from the
round it takes effect in, not from the tick it was paid for. Nothing else about Defense reads
differently: the badge, the chip, and the forces block all carry points, and points are points.
The **cards' own text never mentions it**. A card prints what it lays; what happens to what it
laid is the rule's business, and putting the row's wording on two cards would make an upgrade
read as a card change.

Because the badge is chip markup rather than per-frame patched text, **the Defense is part of the
board's rebuild signature**. Nothing else in that signature moves when a cast lays Defense on a
quiet land, so without it the shield would appear a wave late.

## Interaction Rules

- The board is otherwise read-only during a running round: there is no click that pauses,
  skips, or manually triggers a wave.
- Clicking a land always selects it into the detail panel.
- If an ability is armed and the clicked land is a legal target, the click also resolves
  that ability's effect.
- Lands are focusable and activate on Enter and Space. No drag, no hover-only affordance.
- Everything pressable in the ability bar goes dead while the round is not running — the
  Energy, the unlocks, the tiers and the casts are all bought and spent inside a round. The
  **auto-cast switch is the one exception and stays live**: it spends nothing, and the shop
  between rounds is exactly where a player decides how the next round should play.
- **The whole card casts, not only the cast button.** On a card with a foot — a tier row, a
  price, a switch — the strip beneath the cast button looked exactly as pressable as the rest
  of the tile and did nothing, so a click anywhere on the card that nothing else claimed casts
  the ability. It goes through the card's own cast button rather than the id alone, so a cast
  that button would refuse — cooling down, or a round that is not running — is refused here
  too, and a locked card, which has no cast button at all, casts nothing.
- The switch wins the bar's delegated click outright, ahead of the cast surface, the same way
  the two price buttons do. The **whole label** is claimed, not just the hidden box inside it:
  a click on the label's text or track arrives once as itself and once as the click the label
  forwards to the box, and only the second carries `data-auto-cast` — without the label in the
  way the first would fall through and cast the ability. The new value is read off the box
  itself rather than derived from `autoCastOn`, which is `false` for an automation bought this
  round — deriving it would make the first click of a fresh purchase a no-op that appeared to
  switch itself back off.

## Land State Rules

A land renders in at most one state, listed by precedence:

| State | Meaning |
| --- | --- |
| `legal` | A valid click for the currently armed ability. |
| `wave-active` | A land the next wave's Build will act on. |
| `selected` | Open in the detail panel. |
| `out` | Dimmed. Not a legal target for the armed ability. |
| `idle` | Nothing pending here. |

Dimming what isn't a legal target is what makes an ability's targeting rule teachable without
a rulebook.

Two clarifications the implementation forced:

- **`wave-active` means the *next* wave, not one mid-resolution.** A wave resolves
  atomically inside a single tick, so there is no interval during which the player could see
  a Build "in progress". What is worth showing is the wave being counted down to, which is
  also the only one the player can still act against.
- **`wave-active` is no longer where the damage is.** Under the old design it marked the two
  lands about to be hit; now every land with invaders is being hit, continuously, and the
  per-land bars carry that. The wave outline marks where the island is about to get *worse*,
  which is a different and lesser urgency — the bars are the primary read.
- **Chip text needs its own backing.** The chips float over terrain fills that run from slate
  to bright desert, so every line on a chip carries either a dark pill behind it or a
  `text-shadow`, and none sit below weight 700. The wave banner was the exception and read at
  roughly 3:1 over desert; its warning colour now rides on a dark base rather than washing
  straight over the land. Anything new on a chip inherits this rule — at 9px there is no
  terrain fill that near-white survives unaided.
- **Arming an ability is exclusive.** While `pendingAbilityTarget` is set, every land reads
  as either `legal` or `out` — a wave target that is not a legal click still dims. Legality
  is the only question on screen at that moment, and a second highlight competing with it
  would blunt exactly the teaching that dimming is for. The selection ring is drawn
  independently of the state, so the selected land never disappears.

## The Legend

The land panel's resting face, shown whenever no land is selected — which on a fresh save is
from the first frame, because nothing is selected until the player clicks. It is the one thing
on the page that explains a **rule** rather than reporting a number, and the only place the
board's symbols are named.

It exists because three of the game's rules are invisible on the board and undeducible from
it: that damage is **continuous and has no phase**, that a land the Dahan fully hold **still
seeps** (`BLIGHT_FLOOR_FRACTION`), and that the invader track **slides**, so the Discover slot
is a preview of the next wave's Build. A player can watch the island for ten minutes and infer
none of the three.

### Rules

- **Every figure in it is read out of state**, through the same helpers the chips read
  (`unitStats`, `roundDahanAttackInterval`, `dahanAttackDamage`, `round.blightThreshold`).
  The legend explains the thing beside it, so it must not be able to disagree with it: an
  Invader's damage climbs here on exactly the wave it climbs on the chip. Nothing in the
  legend is a written-down constant.
- **It does not restate a rule another panel owns.** The escalation ladder is two inches away
  and says *when* the numbers grow, so the legend only says what they are now.
- **`legendRows()` is data, not markup.** It returns blocks of `{ glyph, term, note }`, where
  `glyph` names a *token* — `blight`, `shield`, `axe`, or an invader/Dahan type — and never a
  sprite id. `ui.js` owns the map from token to sprite, which is what keeps the engine free of
  the DOM. A `null` glyph is a row about a rule rather than about a piece.
- **A symbol in the legend wears the colour it wears on the board.** The Defense shield is
  `--accent-calm`, the strike axe `--dahan-ink`, the Blight splotch the same grey as the chip
  badge. The whole claim of a legend is that the two are one symbol; a recoloured copy breaks
  it silently.
- **It is cached on its own signature, not on the map's.** The land panel rebuilds whenever
  anything on the board moves, many times a second; the legend is prose the player is in the
  middle of reading and its figures move about once a round. The signature is built from the
  rendered notes themselves, so a change that alters no printed word triggers no rebuild.
- **It is checked every frame, not only when the board changes.** Two of its inputs are in no
  map signature: the **speed dial**, which rewrites the strike interval through
  `dialSecondsText` exactly as every other watched duration on the page is rewritten, and the
  fold. At `0x` nothing in the map signature will ever move again, so a legend drawn only on
  board changes would sit quoting a dial position the player has since left. Reading the
  finished strings for the signature is what catches this without the check having to know that
  `dialSecondsText` is involved.
- **It folds.** The head bar is the handle — `aria-expanded`, the same caret the shop's
  sold-out divider uses — and shut, the panel is that bar and nothing else. It keeps naming
  itself: a folded panel and a vanished one must not look the same. The state is
  `ui.legendCollapsed`, it persists, and **no engine path writes it**: unlike the auto-buy
  sheet, which `startRound` folds away, this one is folded only by the player. `.detail-body`
  needs `display: none` under `[hidden]` for the fold to take, the same trap the Defense row fell
  into.

### Contents

Three blocks, in the order a round teaches them:

| Block | Rows |
| --- | --- |
| Invaders | Explorer, Town, City — damage and health, live |
| The fight | Blight (no attack phase, the floor, the threshold), Dahan, the strike clock, Defend, the two bars |
| The wave | Build, Discover, and the track sliding — in the order `resolveWave` runs them |

## The Tutorial's Coach Card

The other half of the legend's job, and the split between them is strict — see
[11-tutorial.md](./11-tutorial.md#division-of-labour-with-the-legend). The legend answers
"what is this symbol, what is this number" and lives in the land panel forever; the card
answers "what just happened, and in what order", lives over the board, and is gone once seen.

### Rules

- **A step names a semantic anchor, never a selector.** The engine hands over
  `{ kind, id }` where `kind` is `board`, `hud`, `panel`, `bar`, `control`, `land` or `ability`
  and `id` is a name like `blightTile`, a land id, or an ability id. `ui.js` owns the map from
  those names to elements (`TUTORIAL_ANCHORS`), which is what keeps the engine free of the DOM
  — the same rule `legendRows`' glyphs follow. One name may answer with several nodes, and the
  spotlight then rings the group.
- **A step may point at more than one thing, and each gets its own ring.** The card carries
  `anchors` as well as `anchor`; three steps use it — the dial and the countdown it stops, the
  axe bar and the land it lands in, and the shop button on its own while the shelf beside it
  stays open. The card is placed clear of **all** of them, not just the first, because a card
  clear of one ring and over another covers half of what it is talking about.
- **The dim sheet and the rings are separate elements.** The sheet was a rectangle with a
  `100vmax` spread shadow for a long time, where the hole was simply where the element was —
  the cheapest possible single hole, and one that cannot be a second one, because two such
  elements dim each other's cutout. So `#tutorialDim` carries every hole as a `clip-path:
  path(evenodd, …)` and `#tutorialSpotlight` hosts one `.tutorial-ring` per anchor. Every
  hole is written from the same path commands in the same order, which is what lets the sheet
  transition between steps instead of snapping.
- **A card that gates nothing dims accordingly.** The deferred beats and `play_on` all arrive
  over a game the player is still playing, and a sheet dark enough to read as modal says the
  opposite of what those cards say (`.tutorial-dim.is-advisory`).
- **A ring is drawn around what the step is about, and never around a dead surface.** The
  board's vitals strip is laid *over* the top edge of the board frame and five of its six tiles
  take no pointer events at all, so a ring round the frame rings six numbers along with the
  map — and a ring round something that cannot be pressed reads as an instruction to press it.
  The `island` anchor's hole therefore starts under the strip (`TUTORIAL_ANCHORS_BELOW_HUD`).
  The two header controls the script does ring — the language toggle and the speed dial — are
  both genuinely pressed under the card that names them.
- **The layer takes no pointer events; only the card does.** The steps that advance on the
  player pressing the very control the spotlight is drawn around need everything under the dim
  sheet to stay live. The spotlight is a ring of shadow around a hole, not a lid.
- **But a script step gates the page.** What may be pressed under a card is the step's own
  `allows` list — plus the **language toggle**, which no card ever takes away
  ([11-tutorial.md](./11-tutorial.md#a-step)) — and nothing else, enforced by capture-phase
  listeners in `ui.js` rather than by disabling controls — no button changes its own state, and no handler in the file has to
  know a tutorial exists. The page does not scroll under one either: the step scrolls its
  anchor into view once when it arrives — its `scrollAnchor`, which is usually the same thing
  the ring is drawn round and occasionally is a wider one — or, on a step with several rings,
  whichever one the player has to act on next — because a ring round two words inside
  a panel still wants the panel brought into view whole — and after that refuses wheel, touch and the scrolling
  keys **wherever they land, the card's own surface included**, and puts the offset back if the
  browser's scrollbar is dragged — that one has no event to cancel
  ([11-tutorial.md](./11-tutorial.md#holding-the-page-still)). A spotlight measured in viewport
  coordinates cannot chase a moving page. A deferred beat gates nothing and locks nothing: it
  arrives over a round already being played.
- **A step that advances on doing something has no Next button.** The card shows a waiting
  mark instead. A Next button standing in for the thing itself would let a player finish the
  tutorial without ever having found the ability bar.

  The button's **word** comes off the card as `nextLabel`, not out of `ui.js`: the last card of
  the sequence says **Finish tutorial** where every other one says Next, because a Next with
  nothing behind it promises a card that is not coming
  ([11-tutorial.md](./11-tutorial.md#the-deferred-beats)).

  One card sits between the two: `pause` asks for a press and then keeps talking, so it keeps
  its Next and the button is drawn `disabled` until the press has been made
  ([11-tutorial.md](./11-tutorial.md#a-step)). Drawn-and-dead rather than absent, because a
  button that appears only once the player has done the thing is a button nobody sees arrive.
  Once the press *has* been made the card swaps to a second body and asks for Next instead: a
  card still asking for `0x` on a board that is already stopped is asking twice for one press,
  and pointing at the one control that would undo it.
- **A wait is a card too, never a blank screen.** When a step is holding the queue for a board
  that has not arrived, the engine answers with the waiting card
  ([11-tutorial.md](./11-tutorial.md#forwards-only-and-waiting)) rather than with nothing. It
  gates the page like a script step, allows the wave button, **the speed dial** and the lands,
  and holds no clock — the clock is the thing it is waiting on. Showing nothing was the bug it
  replaced: with the shipped manual gate, an empty screen over a still island left the only way
  forward to a button the player had not been told to press again.

  It also names, and rings, whichever of the two controls is actually in the way — the wave
  button while the gate holds, the dial while the clock is on `0x`, neither while the waves are
  running ([11-tutorial.md](./11-tutorial.md#the-waiting-card)). Naming only the wave button
  deadlocked the tutorial on the step after `pause`: a stopped clock never arms it.
- **The card is rewritten when the step changes, and only then.** Its position is patched every
  frame — the board moves under a step pointing at a land, and the rail scrolls under one
  pointing at a panel — but rewriting the markup would restart the entrance animation ten
  times a second. The spotlight is measured in viewport coordinates, so `resize` and `scroll`
  redraw too: most of the tutorial runs at a held clock, where there is no tick to catch up.

  The render signature is the step id, the language, whether the card has a Next button,
  whether that button is armed, **whether it is holding the clock**, and **the body text
  itself** — that last one because a card may have more than one body and swap between them
  without changing anything else about itself, which is exactly what the waiting card does. So a
  step that starts
  the board running and then stops it (`pause`, `cooldown`) is redrawn at the moment it stops
  it, and one whose Next arms itself mid-card is redrawn then. That is the point rather than
  a cost: the "time is standing still" line is part of the card, and a card that acquired one
  silently would be claiming a stop it had not announced.
- **The card never restates a figure the legend owns.** A step may point at the legend —
  `pieces` does — but the moment a card quotes a number the legend also quotes, there are two copies of
  it and one of them will be wrong later.
- **Skip is on every card; Replay is in the footer** with the save controls, because it is
  about the save's record of what has been taught rather than about the round. Replay is one of
  the playtest tools and is hidden until the code is redeemed — see
  [Playtest Tools](#playtest-tools).

## Live Update Rules

- Values that change every second (wave timer, Dahan strike timer, ability cooldowns, Blight)
  must be patched in place rather than triggering a map rebuild.
- The per-land bars change every *tick*, not every second, so they are patched hardest of
  all: the board's rebuild signature deliberately excludes `blightProgress` and
  `dahanProgress`, or the board would rebuild ten times a second and no bar could animate.
  Their fills and the countdown text beside them are written every frame by a patch pass that
  creates no nodes.
- The island's shapes are drawn once at startup. Only fills, outlines, and the overlay chips
  are repainted.
- Rebuilding the board on a per-second cadence would destroy in-progress hover/focus state
  and any cooldown sweep animation.
- The two halves of the auto-cast switch split across that line, and must stay split.
  Whether an automation is **owned** changes a card's *shape*, so it belongs in the ability
  bar's rebuild signature or a purchase leaves the bar without its switch. Whether the switch is
  **on** is patched per frame like every other value: folding it into the signature would
  rebuild the whole bar on every click of the box and destroy the running cooldown sweep, which
  is the exact failure the render/patch split exists to prevent.
- The auto-buy sheet splits the same way. Its rebuild signature carries only what changes its
  *shape* — the language, whether it is open, whether either Presence row is owned, and which
  abilities are in the bar to be listed. Everything the player can move (the chosen rung, the
  cap, the order, the switches) and everything that moves on its own (the cooldown figures, which
  the bot is still buying down while the sheet is open) is patched. Folding the chosen rung into
  the signature would rebuild the sheet on every click of a radio, which is how a `<select>`
  loses focus mid-choice.
- The Dahan strike bar's **fill** is patched per frame like the two bars above it, and the
  fraction is computed **once per frame rather than once per bar** — there is one clock for the
  whole island, so eight bars asking for it separately would be seven wasted answers. Its
  **presence** needs no signature work: whether a chip carries it depends on that land's Dahan
  count and its invader counts, and the board's signature already pushes both per land. The
  bar therefore appears and disappears as a land gains or loses its last invader without a
  click, which is the claim worth watching when this is changed.
- The strike bar carries `data-meter-land` only so the existing per-land patch selector picks
  it up. Nothing reads the id off it, because there is no per-land strike value to read.
- The round controls are patched every frame with the rest of the pacing controls, and the
  shop's rebuild signature does not carry them. It is not the panel they live in, and the
  catalogue reads nothing about them: whether the toggle is owned or on has no bearing on a
  single row of it. Ownership still reaches the signature through the upgrade tiers, which is
  the only part of that purchase the shop actually draws.

## Terrain Colour Rules

- Terrain hues live once in `TERRAIN_RGB` in `app.js`, mirrored in `app.css`, and are
  published per element as a `--terrain-rgb` custom property.
- A land's fill, its chip, and its detail panel all read that one property, so a terrain
  never carries two competing hues.
- Land fills sit at or above `0.42` opacity. Below roughly `0.4`, slate mountains and blue
  wetlands converge into the same blue-grey against a dark ocean and stop being tellable
  apart.
- Unit type is carried by **shape**, not hue, so Dahan can be told apart from invaders at a
  glance regardless of terrain.
- Terrain hues: mountains slate `171, 184, 196`, desert sand `242, 196, 90`, jungle leaf
  green `124, 198, 116`, wetlands blue `118, 179, 222`.

## Playtest Tools

A row at the foot of the page — below the save controls, below everything that is played
through — takes a redeem code. Typing `playtester` into it switches on a small set of tools
for looking at the game rather than playing it. They ship with the page and cost nothing to
carry: `ui.playtest` is the one flag in the state no rule reads.

- **The redeem bar** is a form, so Enter submits it: the code is typed, and a typist reaches
  for Enter rather than for the button beside the field. One line under it says what the last
  attempt did, and says it in three different ways — redeemed, already redeemed, unknown.
  "Already redeemed" is worth its own message: silence would look like a rejection
- A code that was accepted clears the field. A rejected one is left where it is, to be
  corrected — which is the only reason the message beside it is worth reading
- **`8x` on the speed dial**, appended after `2x` rather than mixed into the shipped speeds. A
  whole wave arrives in two and a half real seconds, which is far past what the round is
  balanced to be read at, and is exactly the point: it is for reaching wave twenty to look at
  something, not for playing there
- **A grant button inside each currency readout**: `+100` in the Energy purse and `+100` in the
  between-round shop's Fear purse. Each sits inside the number it moves rather than in a tray of
  its own — a playtest panel elsewhere on the page would be one more place to look, and these
  exist to be one click from the thing they change. The Fear grant lands in the **banked** pool,
  not in what the round has earned: its purpose is to buy something in the shop right now, which
  is also why it sits in the shop's purse rather than in the HUD's Fear tile. That tile shows
  what the running round has earned, a number the grant never touches, so pressing it there read
  as doing nothing
- **The cycle's Fear ledger**, one quiet line in the redeem bar: what the whole cycle has
  generated and what has been spent out of it. The bank in the shop's purse is a *balance* and
  answers a different question — a player who earned ten thousand and spent ten thousand reads
  there exactly like one who earned nothing. It sits in the bar rather than inside a purse
  because, unlike the grants, it changes no number: it spans two of them, the rounds' income
  and the shop's outgoings, and belongs in neither. A *cycle* is the span between ascensions,
  so today it is the whole save — nothing resets it, because nothing ascends yet.
  - Fear from the **grant button is counted apart**, and shown as a third figure only once some
    has been granted. It is not income, and folding it into "generated" would spoil the one
    number a balance pass reads. It is still counted, because it is still spendable:
    `generated + granted - spent` is the bank, and a reader can check the line against the
    purse
- **The tutorial's Replay button**, in the footer beside the save controls where it already
  sat, now shown only while the tools are on. It gives up the round in progress and re-seeds the
  board — the script is written against a round that has not started, so it cannot be replayed
  without one — which is a fair price on a save that is minutes old and a bad one on a save that
  is not. That makes it a tool for looking at the script rather than a control a player of a
  progressed save has any use for, so it is behind the same code the rest of them are
- **A "hide playtest tools" button** beside the redeem input, and only while the tools are on.
  It puts the page back the way it plays; typing the code again brings them back. It lives in
  the redeem bar rather than travelling to whichever panel it hides, because that bar is where
  they were switched on
- Hiding them takes the extra speed with it. A player sitting at `8x` when the tools go away
  would otherwise be left at a speed with no button to leave it by — so the dial snaps back to
  `1x`, while a normal speed they chose themselves is left alone
- Every one of these controls is in the markup at all times and revealed by `hidden`, never
  inserted. Which speeds the dial shows comes from the engine's `availableGameSpeeds`, so the
  rule about what `8x` needs is not written down twice

## Visual Feedback Rules

- Dahan must be visually separated from invader counts.
- Damaged invaders show remaining HP text in the land detail panel, one figure per wounded
  unit. Healthy units are not listed — a "3/3" beside every whole city would bury the one
  number that matters.
- Defeats should briefly animate with a pop-style hint.
- Blight gain should be visible at the moment it happens, not only reflected in the meter's
  end value — the player should see *which* land just cost them Blight.

## Layout

Implemented as a twelve-column grid over three regions:

- **Top bar**, full width: the spirit line, the speed dial, the language toggle.
- **HUD**, laid over the board: five tiles (Blight, next wave with its controls, Dahan
  strike, Fear, round).
- **Board**, eight columns: map hint, island, land detail panel.
- **Rail**, four columns: ability bar, then the round controls, then the shop, then the
  ascension panel once it is unlocked, then the log. A single flex column, so a panel appearing
  pushes the log down rather than displacing the board — and so the round controls keep their
  place whatever the catalogue below them grows to.
- **Footer**, full width: the save controls, and under them the redeem bar. Nothing in the
  round is played through either, which is what puts them below everything that is.

Below 1180px the board and rail each take the full width; below 720px the HUD drops from
four tiles to two, because a Blight meter narrower than its own label stops being a meter.

## Acceptance

- A player can tell how close the round is to ending without opening any panel. ✓
- Every ability's state (ready, on cooldown, armed) is visible without hovering. ✓
- A player can tell what the next wave will do, and where, without it needing to be
  explained. ✓
- The board is legible at a glance: which lands are under pressure, where Dahan still
  stand, which lands have already cost Blight. ✓
- The shop is reachable the instant a round ends, with no extra click to "acknowledge" the
  loss first. ✓
- A player can slow the game down, speed it up, or stop it, without leaving the board or
  losing a second of the round. ✓
- A player who wants to think between waves can have the game wait for them, and can see at
  a glance that it is waiting rather than broken. ✓
- A player whose kit is mostly automated can fold those cards down to one line each and still
  see, at a glance, which abilities are running and where each one is in its cooldown. ✓

## Implementation Notes

- `ui.js` holds every DOM call and no rules; `engine/` holds every rule and no DOM. The
  land-state precedence above lives in `engine/combat.js` precisely because it is a rule, which is
  what lets the suite assert it.
- Three render caches gate the expensive work: the board rebuilds only when its own
  signature changes, the ability bar only when the unlocked set or language changes, the shop
  only when Fear, a tier, or a Presence unlock changes. The HUD, the map hint, the Energy purse, the ability
  countdowns and each locked card's affordability are patched in place on every tick instead
  — no node is created ten times a second. Affordability is deliberately *not* in the ability
  bar's signature: Energy moves on every kill, and putting it there would rebuild the bar
  mid-cooldown and kill the sweep it is meant to preserve.
- The dev fixture `index.html?vis` paints a mid-round board for layout work without playing
  to it; `index.html?vis&ended` does the same for the shop. It is a **mode of the real page**,
  not a page of its own: the fixture used to be a second HTML file carrying its own copy of
  this markup, and that copy silently stopped matching the layout the first time the HUD
  moved onto the board. One page means the drift cannot happen again.
- Fixture mode switches off the clock and every write to storage. A frozen board is what
  makes it a fixture — the state `vis.js` authored is the state on screen, not the state a
  second later — and a fixture that autosaved would overwrite a real save with a board nobody
  played. Every save in `ui.js` goes through one `persist()` helper for that reason, so a
  call site added later cannot leak around the guard.
