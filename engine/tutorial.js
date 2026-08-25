/* ------------------------------------------------------------------ *
 * The tutorial: a registry of steps with triggers                      *
 * ------------------------------------------------------------------ *
 *
 * Teaches the first round on the real first round - no sandbox, no
 * fabricated board, no code path the rest of the game does not already
 * take. What it adds to the engine is one line in effectiveGameSpeed
 * and one call at the top of tick.
 * Spec: docs/spec/11-tutorial.md
 */

/* ------------------------------------------------------------------ *
 * The anchors a step can point at (11-tutorial.md#a-step)              *
 *                                                                      *
 * A step names a semantic anchor and never a selector: `{ kind, id }`,  *
 * where `id` is a name like `blightTile`, a land id, or an ability id.  *
 * ui.js owns the map from those names to elements, so nothing in        *
 * engine/ knows what the page is made of.                              *
 * ------------------------------------------------------------------ */

function tutorialAnchor(kind, id) {
  return { kind, id };
}

/* A step may ring more than one thing at once, and three of them do: the card about the dial
 * rings the wave countdown beside it, the card about the Dahan's clock rings the axe bar and
 * the land it will land in, and the card about the shop rings the button without shutting the
 * shelf. So `anchor` may answer with a list as readily as with one anchor, and everything
 * downstream reads it through here.
 *
 * Nulls fall out rather than being checked for at every point of use: an anchor built from a
 * picker that has just gone empty - a land whose invaders were cleared mid-step - is simply
 * one fewer ring, not a broken card.
 */
function tutorialAnchorList(value) {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).filter((anchor) => anchor && anchor.id !== null && anchor.id !== undefined);
}

// One land as an anchor, or nothing at all where the picker has come back empty. The steps
// that ring a land alongside something else go through this so a board that moved underneath
// them loses a ring rather than drawing one round a land that is not there.
function tutorialLandAnchor(landId) {
  return landId === null || landId === undefined ? null : tutorialAnchor("land", landId);
}

/* ------------------------------------------------------------------ *
 * The two figures the script paces itself by                           *
 *                                                                      *
 * Both are game seconds, the unit every countdown in `state.round` is   *
 * counted in - at the shipped 1x dial that is also what the screen      *
 * reads. Neither is a balance number: they are how long a lesson is     *
 * allowed to run before the card in front of it takes the clock back,   *
 * which is why they live beside the steps that read them rather than    *
 * in engine/constants.js.                                              *
 * ------------------------------------------------------------------ */

// How much of the wave is left when the `pause` step stops the clock on the player's behalf.
// The card asks them to press 0x; this is the promise that not pressing it costs them nothing.
const TUTORIAL_PAUSE_GRACE_SECONDS = 5;

// How long the `cooldown` step lets the sweep actually move before freezing it again. Long
// enough to see the bar travel, short enough that a wave cannot resolve underneath it.
const TUTORIAL_COOLDOWN_PEEK_SECONDS = 2;

/* The land the fight is hurting worst right now, by the rate Blight is actually accruing at.
 *
 * Ties go to the lowest land id, which is what makes the pick the same on two consecutive
 * reads of a frozen board - the two steps about one land share this picker rather than storing
 * the answer. `null` when nothing is accruing at all, which is a real state on a board whose
 * invaders have all been cleared, and which is why the steps that read it gate their own
 * `when` on it.
 */
function worstPressureLand(state) {
  let worst = null;
  let worstRate = 0;
  for (const landId of LAND_IDS) {
    const rate = landPressure(state, landId).blightPerSecond;
    if (rate > worstRate) {
      worstRate = rate;
      worst = landId;
    }
  }
  return worst;
}

// A land the Dahan are cancelling everything they can in - the best possible subject for the
// step about defence. Lowest id first, for the same reason worstPressureLand sorts that way.
function heldPressureLand(state) {
  for (const landId of LAND_IDS) {
    if (landPressure(state, landId).held) return landId;
  }
  return null;
}

/* The land the defence step actually points at: a fully held one where the board has one, and
 * otherwise any land where Dahan are standing under attack.
 *
 * The fallback is what stops the lesson being a coin flip. `held` needs the Dahan's damage to
 * match the whole attack, which the opening board produces most waves and not all of them, and
 * the step is about the floor under a defended land - a land the Dahan are only half covering
 * makes that point at least as well as one they cover entirely.
 */
function defendedPressureLand(state) {
  const held = heldPressureLand(state);
  if (held !== null) return held;
  for (const landId of LAND_IDS) {
    const pressure = landPressure(state, landId);
    if (pressure.dahan > 0 && pressure.blightPerSecond > 0) return landId;
  }
  return null;
}

/* A land where the next Dahan strike will actually hit something: Dahan standing on invaders.
 *
 * The strike step is the one step that lets the clock run so the axe bar can be watched
 * wrapping, and a wrap that lands on an empty island teaches the opposite of what the card
 * says. resolveDahanAttack skips exactly this condition, so it is read off the same shape the
 * combat is - Dahan present, invaders present.
 */
function strikeableLand(state) {
  for (const landId of LAND_IDS) {
    const dahan = Math.max(0, state.dahan[landId] || 0);
    if (dahan > 0 && invaderCountInLand(state.invaders[landId]) > 0) return landId;
  }
  return null;
}

/* The ability in the player's hand that moves invaders rather than killing them, for the step
 * that explains what pushing is. Read out of the record rather than named here: the spirit's
 * kit is content, and a step registry that hardcoded `innate_power` would be a second copy of
 * the catalogue.
 */
function pushAbilityId(state) {
  for (const abilityId of unlockedAbilityIds(state)) {
    const record = abilityRecord(state, abilityId) || {};
    if (Number(record.pushCount) > 0 || Number(record.seaCount) > 0) return abilityId;
  }
  return null;
}

/* The push, but only where it could be cast this very instant: off cooldown, and - it always
 * needs one - standing over a land the game would accept it in.
 *
 * The three conditions castableAbilityId reads, narrowed to the one ability the `push` step is
 * about, and read for the same reason that one reads them. That step asks for a cast while
 * holding the clock, and a held clock is a board that cannot produce what the cast needs: no
 * cooldown runs down under it and no wave comes ashore. Asked for a push over an island with
 * nothing pushable on it, the card would be asking for something it had itself made
 * impossible.
 *
 * The answer has to be this question read twice, because there are two moments it can go
 * wrong in. Before the card is pinned, `when` reads it and the step waits instead - see
 * `waits`. After it is pinned the card stays, so the *hold* reads it as well and hands the
 * clock back for as long as the answer is null. A pin is never taken away mid-sentence
 * (tutorialPinHolds), so releasing the clock is the only way out that does not lie to the
 * player about which card they are on.
 */
function castablePushAbilityId(state) {
  const abilityId = pushAbilityId(state);
  if (abilityId === null || !abilityIsReady(state, abilityId)) return null;
  const record = abilityRecord(state, abilityId) || {};
  if (record.needsTarget && abilityLegalLands(state, abilityId).length === 0) return null;
  return abilityId;
}

/* Whether the push the `push` step asked for has been made.
 *
 * Read off the ability's own cooldown rather than off a count of what is cooling, which is
 * what the cast step uses: that one takes any cast at all, and this one is about one entry in
 * the bar. The step only pins over a push that is ready - castablePushAbilityId says so - so
 * that same entry cooling is that entry having been cast, and nothing else in the kit can
 * answer for it.
 */
function tutorialPushWasCast(state) {
  const abilityId = pushAbilityId(state);
  return abilityId !== null && !abilityIsReady(state, abilityId);
}

/* The ability in the bar that pays Energy for being cast, and how much of it. Read off the
 * record's own effect for the same reason pushAbilityId is: the card about Energy names one of
 * the two places Energy comes from, and naming it by hand would be a second copy of the kit.
 *
 * `amount` comes back with it because the card that asks for the cast quotes the figure, and
 * the two readings must be of the same record - a card promising Energy and a cast paying a
 * different amount of it is worse than a card that promised nothing.
 */
function energyGainAbility(state) {
  for (const abilityId of unlockedAbilityIds(state)) {
    const record = abilityRecord(state, abilityId) || {};
    if (record.effect !== "gain_energy") continue;
    const amount = Math.max(0, Number(record.amount) || 0);
    if (amount > 0) return { abilityId, amount };
  }
  return null;
}

// The ability in the bar that is bought upwards rather than bought once - the other half of
// the same card. `abilityIsTiered` reads the catalogue, so a spirit whose kit has no tiered
// ability simply answers null and the card drops that clause.
function tieredAbilityId(state) {
  for (const abilityId of unlockedAbilityIds(state)) {
    if (abilityIsTiered(abilityId)) return abilityId;
  }
  return null;
}

/* An ability the player could actually cast this instant: unlocked, off cooldown, and - where
 * it needs a target - with a land it is legal in. The cast step waits for one, and names the
 * one it finds.
 *
 * It is the answer to the deadlock that step found: a card that only retires on a fresh cast,
 * standing over a bar where every entry is cooling and a held clock under which no cooldown
 * ticks down, is a tutorial with no way out of it. Read off the same three conditions
 * triggerAbility refuses on, so the step cannot want a cast the game would turn down.
 *
 * A targetless ability wins over a targeted one wherever the bar holds both, which on the
 * opening kit means the Boon rather than the Innate. The step is about the verb: one press and
 * something happened is the whole lesson, where a targeted cast spends half the card on *where*
 * before the player has been told that casting is a thing they do at all. The card that
 * explains targeting is the next one but two.
 */
function castableAbilityId(state) {
  let targeted = null;
  for (const abilityId of unlockedAbilityIds(state)) {
    if (!abilityIsReady(state, abilityId)) continue;
    const record = abilityRecord(state, abilityId) || {};
    if (!record.needsTarget) return abilityId;
    if (abilityLegalLands(state, abilityId).length === 0) continue;
    if (targeted === null) targeted = abilityId;
  }
  return targeted;
}

/* The entry in the bar whose cooldown is running, for the step that watches one run. Read in
 * kit order rather than off `state.abilities`, because what the card is ringing is a position
 * in the bar and the bar is drawn from unlockedAbilityIds.
 */
function coolingAbilityId(state) {
  for (const abilityId of unlockedAbilityIds(state)) {
    const record = (state.abilities || {})[abilityId];
    if (record && record.cooldownRemaining > 0) return abilityId;
  }
  return null;
}

// How many abilities are cooling right now. Read as a mark rather than as a figure: while a
// holding step is on screen no cooldown ticks down, so this count can only rise, and it rises
// exactly when the player casts something. See the `ability` step.
function coolingAbilityCount(state) {
  let count = 0;
  for (const record of Object.values(state.abilities || {})) {
    if (record && record.cooldownRemaining > 0) count += 1;
  }
  return count;
}

// Every step in the round phase is about a round that is running. Without this they would
// still be eligible in the shop, where the first of them would hold a clock the shop needs
// moving - `resolveAutoStartRound` runs on credited seconds, so a hold there would strand a
// player who bought the automation.
function tutorialRoundRunning(state) {
  return state.round.status === "running";
}

function tutorialRoundEnded(state) {
  return state.round.status === "ended";
}

/* Whether this round's clock has ever moved, which is what every step of the fight is gated on.
 *
 * `elapsedSeconds` rather than `wavesResolved`, and the difference is the whole of what the
 * paused opening changed. The board arrives populated - `seedRoundExplore` has already put
 * explorers ashore - so the fight starts the instant the wave gate is opened, a full interval
 * before the first wave *resolves*. Gating the fight's cards on a resolved wave used to mean
 * the player pressed the wave button, watched nothing happen for twenty seconds, and pressed
 * it again before being told anything.
 *
 * It only ever rises inside a round and `startRound` puts it back to zero, so it is the same
 * forwards-only reading `wavesResolved` was, on the earlier of the two moments.
 */
function tutorialClockHasRun(state) {
  return state.round.elapsedSeconds > 0;
}

// The `pause` step's deadline: the wave is nearly due and the player has not stopped the clock
// themselves. Reading the wave timer rather than a stopwatch of its own keeps the promise the
// card makes - the countdown on screen is the thing being counted.
function tutorialPauseGraceSpent(state) {
  return state.round.waveTimerRemaining <= TUTORIAL_PAUSE_GRACE_SECONDS;
}

// The `cooldown` step's, and the one place `stepMark` is a round-time rather than a count: the
// elapsed clock at the instant the card was pinned, plus the seconds the sweep is allowed.
function tutorialCooldownPeekSpent(state) {
  const mark = tutorialProgress(state).stepMark;
  return Number.isFinite(mark) && state.round.elapsedSeconds >= mark + TUTORIAL_COOLDOWN_PEEK_SECONDS;
}

/* ------------------------------------------------------------------ *
 * The registry (11-tutorial.md#the-script)                             *
 *                                                                      *
 * Not a script in the sense of a cutscene, but it does run forwards.    *
 * Steps fire in the order below among those whose `when` is true, and   *
 * the sequence never goes backwards: once anything later in a step's    *
 * own phase has been retired, that step is over, whether it ever got    *
 * to speak or not. A card from the middle of the fight arriving after   *
 * the last one is worse than the lesson it was carrying.                *
 *                                                                      *
 * `waits` is the other half of that. A step whose subject is a board    *
 * that has not arrived yet holds the queue behind it rather than being  *
 * passed: the board will arrive, and the alternative - handing the      *
 * fight's remaining cards to a player who was never shown the first     *
 * one - is how a lesson goes missing altogether.                        *
 *                                                                      *
 * `phase` is which half of the loop a step belongs to: `round` while    *
 * the waves run, `shop` between rounds. It scopes both of those rules   *
 * and how long a pin survives, so a round that ends early does not      *
 * burn the fight's remaining steps on its way to the shop.              *
 *                                                                      *
 * `until` is the completion predicate, and a step that has one has no   *
 * Next button: where the step is about doing something, the doing is    *
 * what advances it. A step with no `until` advances on a click.         *
 *                                                                      *
 * `allows` names the controls that stay clickable while the card is up. *
 * The default is none of them: a step is explaining one thing, and the  *
 * player pressing something else mid-sentence is how an explanation     *
 * ends up describing a board that has moved on.  Semantic names,        *
 * exactly like an anchor - ui.js owns the map to elements.              *
 *                                                                      *
 * `mark` is read once, when the step is pinned, into `tutorial.stepMark`*
 * Three steps need it, and all for the same reason: their subject is a  *
 * thing that changed rather than a thing that is true.                  *
 * ------------------------------------------------------------------ */

const TUTORIAL_STEPS = [
  /* Before anything about the island, the one setting the rest of the tutorial is read in.
   *
   * The game ships in English (see `createFreshGameState`), and a player who wanted German got
   * the whole script in a language they did not choose before ever finding the toggle. So the
   * toggle is the first thing the script points at, and it is the only control this card
   * leaves live: pressing it rewrites this card in place - `patchTutorial` keys its render on
   * the language as well as on the step id - which is the whole demonstration.
   *
   * It is the only card that *points* at the toggle. It is not the only one that leaves it
   * pressable: the decision this card asks for can be changed under every card after it, and
   * TUTORIAL_ALWAYS_ALLOWED is where that is written.
   *
   * It holds no clock. Like the four steps after it, it does not have to: the wave gate is
   * already holding the opening. */
  {
    id: "language",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    allows: ["languageToggleBtn"],
    anchor: () => tutorialAnchor("control", "languageToggleBtn"),
    // The toggle's own label, never a second copy of it - the same rule the two steps that
    // name a button follow.
    vars: (state) => ({ button: locale(state).langToggle })
  },

  /* 2-6 hold nothing. They do not have to: a fresh save ships with auto-proceed off, so
   * startRound closes the wave gate and the island stands still until the player calls the
   * first wave. The game hands these five a free pause, and the tutorial must not claim
   * credit for a stop it did not cause. What it does have to do is stop the wave being called
   * early - only the last of them allows the wave button, so the way past the rest is to read
   * them. */
  {
    id: "welcome",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    anchor: () => tutorialAnchor("board", "island"),
    // The board's own count, not the number eight written into two strings. Same rule the
    // steps that name a button follow, and the same one the legend is built on.
    vars: () => ({ lands: LAND_IDS.length })
  },
  {
    id: "pieces",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    // The legend's own fold, and nothing else: the step points at a panel the player may have
    // shut, and a card asking them to read something they cannot open is a dead end.
    allows: ["landDetail"],
    anchor: () => tutorialAnchor("panel", "landDetail")
  },
  {
    /* Who the white pieces answer to, read before the first wave rather than after it.
     *
     * It sat after the strike step for a long time, and that was the wrong side of the wave:
     * the track is a promise about what the *next* wave does, and a player who has already
     * watched one land has spent the lesson. Read here it is a forecast instead.
     *
     * Discover is named first and Build second, which is the reverse of the strip's own
     * left-to-right order and is the point: Discover is the half whose result is already on
     * the board - those explorers arrived that way - so it is the half that can be pointed at,
     * and Build is a promise about pieces that do not exist yet. Said in that order the second
     * one has something to attach to.
     *
     * `seedRoundExplore` is what makes any of it legal: startRound runs the opening Discover
     * and shifts the track before the round is handed over, so both slots are already filled at
     * wave zero. Hence no `tutorialClockHasRun` in the `when` - unlike every step below, this
     * one and the one after it read correctly on a board nothing has happened on yet.
     */
    id: "track",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    // The two slots and nothing else. The panel below them is the escalation ladder, which is
    // a different subject on a different timescale - ringing the whole panel asked the player
    // to read a page of wave numbers to find the one line the card was talking about.
    anchor: () => tutorialAnchor("panel", "trackStrip"),
    /* But the page is scrolled to the whole panel, heading and all.
     *
     * The ring and the scroll are answering two different questions, which is why the step is
     * allowed two anchors. The ring says *which two words*; the scroll has to leave the strip
     * somewhere it can be read, and a scroll that brings only the strip into view stops the
     * moment its bottom edge clears the fold - which puts the thing the card is about on the
     * very last line of the screen, with the panel it belongs to still cut off underneath. */
    scrollAnchor: () => tutorialAnchor("panel", "trackPanel")
  },
  {
    /* The same forecast, read off the board instead of off the strip.
     *
     * Two slots naming two terrains is a sentence about a rule; a ring drawn round four lands
     * is where the rule actually lands, and the map is already drawing it - red for the wave's
     * Build lands, yellow for where Discover puts the next explorers. The player had no reason
     * to connect the two, because the strip is under the map and the outlines are on it.
     *
     * So the step scrolls back up and says which colour is which. It is the second half of the
     * card above and deliberately not folded into it: one card holding a rule and its two
     * colours is a card nobody reads twice.
     */
    id: "track_map",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    anchor: () => tutorialAnchor("board", "island")
  },
  {
    id: "call_wave",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    /* The one thing on screen the player has not found yet, and the reason nothing is moving.
     *
     * The gate opening, not the wave resolving. On the shipped manual gate the first press
     * costs no wave at all - it merely lets time begin (see startNextWave) - so waiting for
     * `wavesResolved` here meant the card stayed up through a whole interval of a round the
     * player was watching run, and then asked for a second press it had never mentioned. What
     * the card promises is that pressing this starts the clock, and the clock beginning to run
     * is the honest reading of it - `awaitingWave` going false is the press, and this is the
     * press having worked. It is also what makes the card correct on a save whose auto-proceed
     * is on: there is no gate to open there, and the step retires on the round moving instead. */
    until: tutorialClockHasRun,
    allows: ["startNextWaveBtn"],
    // Both tiles, because the countdown and the button that ends it are one thought and the
    // step is about that thought. A ring around the countdown alone pointed at the symptom and
    // left the player to find the cure.
    anchor: () => tutorialAnchor("hud", "waveGate"),
    // The button's own label, never a second copy of it: a card telling the player to press a
    // word the button does not wear is the same bug a hardcoded number would be.
    vars: (state) => ({ button: locale(state).startNextWaveBtn })
  },
  {
    /* The clock is running now, and this is the card that stops it again - by asking the
     * player to, on the dial they will need for the rest of the game.
     *
     * It is the only step that hands the player a moving board and then takes it back. That is
     * the point: everything after it is read on a frozen island, and a player who has never
     * seen the island move has nothing to compare the freeze against. Fifteen seconds of a
     * wave running is also the clearest possible statement of the lesson two cards below -
     * that the bars fill on their own, with no phase and no cue.
     *
     * `holdsClock` is a function here rather than a flag, and it is the whole of why: the card
     * asks for a press it cannot insist on. A player who ignores it must not lose the wave to
     * a lesson, so with `TUTORIAL_PAUSE_GRACE_SECONDS` left on the countdown the step stops the
     * clock itself - and `syncTutorialDial` puts the dial on 0x with it, so the island stopping
     * and the control that stops it say the same thing.
     *
     * `canAdvance` rather than `until`, which is the difference between this card and every
     * other one that asks for a press. The press is not the end of the lesson: the card goes
     * on to say what the still board is *for*, and a step retired the instant 0x is pressed
     * took that sentence off the screen at the exact moment the player looked away to press
     * the button. So the card keeps its Next, and Next simply does not work until time has
     * actually stopped - however it stopped.
     *
     * Which is why it has a second body. Once the clock is down - pressed by the player, or
     * stopped by the grace above on their behalf - a card still reading "press 0x now" is
     * asking for a press that has already been made, and the button it points at is the one
     * control that would undo the freeze the rest of the script is read under. The stopped
     * body names Next instead, which is what the card is actually waiting for by then.
     */
    id: "pause",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && tutorialClockHasRun(state),
    holdsClock: tutorialPauseGraceSpent,
    canAdvance: (state) => gameSpeed(state) === 0 || tutorialPauseGraceSpent(state),
    allows: ["speedGroup"],
    /* Two rings, and the second one is what the first is *for*. The dial on its own is a
     * control with no stakes attached; the countdown beside it is the thing that was moving,
     * and a player who has just watched fifteen seconds of it drain has to be shown that the
     * press being asked for is the press that stops that. The scroll still goes to the dial -
     * see scrollAnchor - because the dial is the half they have to find. */
    anchor: () => [tutorialAnchor("control", "speedGroup"), tutorialAnchor("hud", "waveTile")],
    scrollAnchor: () => tutorialAnchor("control", "speedGroup"),
    // The same condition `canAdvance` reads, said in words: the island has stopped, whoever
    // stopped it. The grace path sets the dial to 0x itself (see syncTutorialDial), so the
    // two ways in are one reading here.
    bodyKey: (state) => (gameSpeed(state) === 0 ? "bodyStopped" : "body"),
    // The Next button's own label, never a second copy of it - the same rule the steps that
    // name a button follow.
    vars: (state) => ({ next: locale(state).tutorialNext })
  },

  /* From here on is the fight, and the fight has to have started - `tutorialClockHasRun`, the
   * same thing `call_wave` advances on. Before it the board really is still, and a step saying
   * "this land is under attack right now" would be a lie.
   *
   * Every one of them carries it, including the ones that would read fine on a still board.
   * "Forwards only" is why: a step of the fight that could pin before the wave was called
   * would leave the step asking for it behind, and the wave gate and the tutorial hold would
   * then be stopping the same clock with nothing left on screen able to start it again. */
  {
    id: "continuous",
    phase: "round",
    // Its subject is a land under attack, and a wave that seeded nothing reachable leaves the
    // board without one. The next wave brings it, so this holds the queue rather than handing
    // the rest of the fight to a player who was never shown the first card of it.
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && worstPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", worstPressureLand(state)),
    vars: (state) => ({ land: landName(state, worstPressureLand(state)) })
  },
  {
    id: "bars",
    // The same land as the step before it, and the same picker rather than a stored id: the
    // step above holds the clock, so nothing on the board has moved between the two reads.
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && worstPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", worstPressureLand(state)),
    vars: (state) => ({ land: landName(state, worstPressureLand(state)) })
  },
  {
    id: "blight",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && tutorialClockHasRun(state),
    holdsClock: true,
    anchor: () => tutorialAnchor("hud", "blightTile")
  },
  {
    // Needs a land where Dahan are standing under attack, which the opening board produces on
    // nearly every wave - see defendedPressureLand for why it is not the stricter `held` test.
    id: "dahan",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && defendedPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", defendedPressureLand(state)),
    vars: (state) => ({ land: landName(state, defendedPressureLand(state)) })
  },
  {
    /* The countdown lesson, and the one step that is read in two halves of one card: it says
     * what the Dahan's own clock is, asks for the clock back, and then watches it run.
     *
     * It was two steps for a while - one to hand the clock over, one to watch - and the split
     * cost more than it bought. Both said the same sentence about the same axe bar, the first
     * one had nothing to point at but the dial, and the player pressed Next on a card whose
     * subject had not started yet. One card says it once and then waits for the thing it
     * described.
     *
     * The hand-over is still deliberate, and it is why `holdsClock` is a predicate. Everything
     * before this holds time still, so a step that simply let the clock go would be watching
     * whatever was left of the axe bar at the moment the fight was frozen - on a board the
     * player reached the long way round, two seconds of a swing, read as a glitch rather than
     * as a clock. So the card stops the island, says so, and leaves the speed dial as the one
     * live control. Pressing a running speed starts the watch, and the player starts it while
     * they are looking at the bar. The dial rather than a Next button because what the step
     * hands over *is* the clock - and because 2x is in the same press for anyone who does not
     * want the full twenty seconds.
     *
     * The anchor follows the sentence: the dial while the clock is still stopped, the axe bar
     * once it is running. `releasedByPlayer` is what makes either half readable - see
     * releaseTutorialHold.
     *
     * It waits for a board the strike will actually land on. A wrap over an island where no
     * Dahan share a land with an invader is resolveDahanAttack's empty case, and a card saying
     * "watch them swing" over one teaches the wrong thing about the right clock.
     *
     * "The axe bar wrapped" has no flag to read, so the mark is the round-time the next strike
     * falls due at - the elapsed clock plus whatever is left on the countdown. Taken at the pin
     * rather than at the release, and the two are the same figure: nothing moves under the hold
     * that separates them. `elapsedSeconds` only ever rises, so reaching that figure is the
     * strike landing, and unlike a comparison against the countdown itself it cannot be
     * defeated by a step pinned on a bar that was already full. Safe to release: the strike
     * interval is twenty game seconds and Blight cannot end a round from wave 1 in that time. */
    id: "strike",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && strikeableLand(state) !== null,
    holdsClock: (state) => !tutorialStepReleased(state),
    releasedByPlayer: true,
    mark: (state) => state.round.elapsedSeconds + state.round.dahanAttackRemaining,
    until: (state) => tutorialRoundRunning(state)
      && tutorialStepReleased(state)
      && Number.isFinite(state.tutorial.stepMark)
      && state.round.elapsedSeconds >= state.tutorial.stepMark,
    // The dial stays live through both halves: the player who picked 1x to start the watch may
    // want the rest of it at 2x, and a card that hands the clock over and then takes the dial
    // away is handing over nothing.
    allows: ["speedGroup"],
    /* The axe bar and the land it will land in are rung through both halves, and in the first
     * half the dial joins them rather than replacing them.
     *
     * It rang the dial alone until the clock was handed back, and that put the two halves of
     * one sentence on two different parts of the screen a press apart: the card named a bar
     * and a land the player had never been shown, asked for a press, and only then pointed at
     * either. Rung together, the press is made by a player already looking at the thing that
     * is about to move. */
    anchor: (state) => {
      const rings = [tutorialAnchor("hud", "dahanTile"), tutorialLandAnchor(strikeableLand(state))];
      return tutorialStepReleased(state) ? rings : [tutorialAnchor("control", "speedGroup")].concat(rings);
    },
    // The dial while it is still the thing to press, the axe bar once it is not: the scroll
    // has one job, and it is to put whatever the player must act on next in front of them.
    scrollAnchor: (state) => tutorialStepReleased(state)
      ? tutorialAnchor("hud", "dahanTile")
      : tutorialAnchor("control", "speedGroup"),
    vars: (state) => ({ land: landName(state, strikeableLand(state)) })
  },
  {
    /* Waits for a real cast. A Next button here would let the player finish the tutorial
     * without ever having found the bar, and the bar is the whole of what a round is played
     * through. The card points at it and the board's own dimming of illegal targets does the
     * targeting half - which is why the island is allowed alongside the bar: a targeted
     * ability is two clicks, and the second one is on a land.
     *
     * The step holds the clock, so no cooldown ticks down while it is up and the count of
     * abilities cooling can only rise - which makes "more than were cooling when this card
     * appeared" exactly "the player cast one".
     *
     * Which is also why it waits for a bar with something castable in it. That same held clock
     * is a trap the other way round: pinned over a kit where every entry is cooling, the card
     * asks for a cast that cannot be made and then stops the only clock that could make it
     * possible. The player who found the bar early - the tutorial is not the only thing on
     * screen - deadlocked the tutorial by doing exactly what it was about to ask for. So the
     * step waits instead, with the clock running, until the bar can answer it.
     *
     * It names the entry it is asking for rather than saying "one of these", and
     * castableAbilityId is what picks it: the first thing in the bar that can be cast, and a
     * targetless one wherever the bar has one. Any cast still retires the step - the count is
     * what it reads - so naming one is a suggestion the player is free to ignore. */
    id: "ability",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && castableAbilityId(state) !== null,
    holdsClock: true,
    mark: coolingAbilityCount,
    until: (state) => Number.isFinite(state.tutorial.stepMark)
      && coolingAbilityCount(state) > state.tutorial.stepMark,
    allows: ["abilityBar", "lands"],
    anchor: () => tutorialAnchor("bar", "abilityBar"),
    /* `reward` is a whole sentence rather than a figure, and it is empty wherever the cast the
     * card is asking for does not pay one. The Boon is what the picker above lands on for the
     * shipped kit and it hands back Energy, which is worth saying here - it is the player's
     * first sight of the currency two cards on. But the promise has to be read off the same
     * record the cast will run, so a kit whose one-click ability gives nothing back says
     * nothing instead of quoting a zero. */
    vars: (state) => {
      const abilityId = castableAbilityId(state);
      const gain = energyGainAbility(state);
      const pays = gain && gain.abilityId === abilityId;
      return {
        ability: abilityName(state, abilityId),
        reward: pays ? template(locale(state).tutorialCastReward, { energy: gain.amount }) : ""
      };
    }
  },
  {
    /* What the cast bought and what it cost, watched rather than described.
     *
     * The step above ends the instant something is cast, and every card after it holds the
     * clock - so the sweep the whole kit is paced by was frozen at the moment it started, and
     * the one thing on screen that moves by itself never moved. This card hands the clock back
     * for `TUTORIAL_COOLDOWN_PEEK_SECONDS` and then takes it again, which is long enough for
     * the bar to visibly travel and short enough that no wave can resolve underneath it.
     *
     * `holdsClock` reads the mark rather than a flag, so the freeze arrives on the round's own
     * clock: two game seconds is two game seconds at 1x and at 2x alike. There is no `until` -
     * once the sweep has stopped the card is a card like any other, and the player reads it and
     * presses Next in their own time. The dial stays live for the same reason it does under the
     * strike step: a player who braked to 0x has to be able to let go again. */
    id: "cooldown",
    phase: "round",
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && coolingAbilityId(state) !== null,
    holdsClock: tutorialCooldownPeekSpent,
    mark: (state) => state.round.elapsedSeconds,
    /* The wave button, and it is not a nicety: on the shipped manual gate this card arrives
     * with the wave already due.
     *
     * The arithmetic is exact rather than unlucky. Both of round one's clocks start at
     * WAVE_INTERVAL_SECONDS and are decremented by the same tick, so the wrap the `strike`
     * step waits for falls on the very second the wave comes due - and `awaitingWave` is set
     * on that same tick. Every card between that one and this one holds the clock, so the
     * gate is still shut when this one hands the clock back, and handed back onto a shut gate
     * it buys nothing: `tick` returns before `elapsedSeconds` moves, the peek below never
     * runs out, and the player reads a card about a sweep that has not travelled a pixel -
     * over a dial the parked speed has just been paid back into, so the control reads 1x above
     * an island that is not moving.
     *
     * So the card says which of the two it is waiting on - see its `bodyKey` - and leaves the
     * button live. The peek is still counted in round seconds, because round seconds are what
     * the sweep is spent in. */
    allows: ["speedGroup", "startNextWaveBtn"],
    /* Three bodies, in the order the step actually passes through them: the wave is due and
     * nothing moves until it is called, the clock is running and the sweep is travelling, the
     * peek is spent and the island is still again. `bodyStopped` is asked first, because a
     * wave coming due *again* during the peek must not put the card back to asking for a press
     * whose answer it already has. */
    bodyKey: (state) => {
      if (tutorialCooldownPeekSpent(state)) return "bodyStopped";
      return waveGateHeld(state) ? "bodyWave" : "body";
    },
    anchor: (state) => tutorialAnchor("ability", coolingAbilityId(state)),
    vars: (state) => ({
      ability: abilityName(state, coolingAbilityId(state)),
      button: locale(state).startNextWaveBtn
    })
  },
  {
    // Having cast one, what the rest of the bar is. Separate from the step above on purpose:
    // that one is about the verb and this one is about the card, and a player reading both at
    // once reads neither.
    id: "kit",
    phase: "round",
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && unlockedAbilityIds(state).length > 0,
    holdsClock: true,
    anchor: () => tutorialAnchor("bar", "abilityBar")
  },
  {
    /* The purse above the bar, where it comes from and what it is spent on. It follows the bar
     * rather than leading it because every one of those things is a card in the bar the player
     * has now looked at - including the cast they made three steps ago, which is the half of
     * "where Energy comes from" that they have already done themselves. Both abilities are
     * named off the kit rather than written down, the same rule the push card follows. */
    id: "energy",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && tutorialClockHasRun(state),
    holdsClock: true,
    anchor: () => tutorialAnchor("panel", "abilitiesPanel"),
    vars: (state) => {
      const gain = energyGainAbility(state);
      return {
        boon: gain ? abilityName(state, gain.abilityId) : "",
        innate: abilityName(state, tieredAbilityId(state))
      };
    }
  },
  {
    /* The kit's own idea, and the one effect a new player reads as a miss: nothing dies. It
     * points at the card that does it rather than at the whole bar, because by now the bar has
     * been explained and what is left to name is one entry in it.
     *
     * And it is pushed rather than described. It was a card to read for a long while, and read
     * is the one way this particular lesson does not land: "it moves them instead of killing
     * them" is a sentence a player agrees with and does not believe until they have watched a
     * unit leave the land it was standing in. So the card waits for the cast, the way the step
     * about casting does - with the difference that a push needs somewhere to go, which is the
     * whole of the complication below.
     *
     * There may be nothing to push. The board is dealt by the waves, and a land holding only
     * Cities holds nothing the water can carry (see abilityLegalLand); the card can also be
     * reached with the push itself still cooling from a cast the player made early. Both are
     * answered the same way, in the two places they can happen:
     *
     *   - before the card is up, `waits` holds the queue and the wait's own card stands there
     *     with the clock running, exactly as it does for the cast step;
     *   - once it is up, `holdsClock` reads the same question every frame and hands the clock
     *     back the moment the answer is null. Waves resolve, explorers come ashore, the
     *     cooldown runs down, and the hold takes hold again the instant a push is possible.
     *
     * So the card cannot ask for something it has itself made impossible, and it says which of
     * the two boards it is looking at rather than repeating the ask over an island that cannot
     * answer it - see `bodyKey`, whose three waiting bodies are the three the wait card
     * chooses between, for the same reasons.
     *
     * The wave button and the dial are live for that reason too: while the clock is back, the
     * two controls that move the board are the two things the card is waiting on, and a player
     * who braked to 0x has to be able to let go again.
     */
    id: "push",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && tutorialClockHasRun(state)
      && castablePushAbilityId(state) !== null,
    holdsClock: (state) => castablePushAbilityId(state) !== null,
    until: tutorialPushWasCast,
    // The bar and the island: a push is two clicks and the second one is on a land, the same
    // pair the cast step allows. The other two are what the board is moved with while the card
    // is waiting for something pushable - see the note above.
    allows: ["abilityBar", "lands", "startNextWaveBtn", "speedGroup"],
    /* Four bodies: the ask, and the three answers to "then why is nothing happening". The ask
     * is asked first - wherever a push can be made, that is the whole of what the card wants,
     * whatever else the board is doing. */
    bodyKey: (state) => {
      if (castablePushAbilityId(state) !== null) return "body";
      if (waveGateHeld(state)) return "bodyWave";
      if (gameSpeed(state) === 0) return "bodyPaused";
      return "bodyEmpty";
    },
    // The ring follows the body: the card that asks for a press rings the thing to press, and
    // where there is nothing to press it rings the island it is waiting on. The same rule
    // tutorialWaitingAnchor follows.
    anchor: (state) => {
      const abilityId = castablePushAbilityId(state);
      if (abilityId !== null) return tutorialAnchor("ability", abilityId);
      if (waveGateHeld(state)) return tutorialAnchor("hud", "startNextWaveBtn");
      if (gameSpeed(state) === 0) return tutorialAnchor("control", "speedGroup");
      return tutorialAnchor("board", "island");
    },
    /* The tier is named because the push is only the whole of what this ability does on the
     * one it is standing on - the card above has just said the tiers are what Energy buys.
     * Through the same string the ability's own card wears, so the two read alike.
     *
     * Named off pushAbilityId rather than off the castable reading: the ability is the card's
     * subject whether or not it can be cast this second, and a waiting body that stopped
     * naming it would be a card that had changed the subject. */
    vars: (state) => {
      const abilityId = pushAbilityId(state);
      return {
        ability: abilityName(state, abilityId),
        tier: template(locale(state).abilityTierLabel, { tier: abilityTier(state, abilityId) + 1 }),
        button: locale(state).startNextWaveBtn
      };
    }
  },

  {
    /* The last card of the fight, and the only one whose subject is the tutorial itself.
     *
     * Between here and the shop the script says nothing, and the silence is deliberate - the
     * round the player has just been taught is theirs to lose, and losing it is what the shop
     * steps are about. Unsaid, it read as the tutorial breaking: the card about the Innate
     * retired, every ring came off, the island stood still behind a wave gate nothing had
     * mentioned since step six, and nothing on screen said whose turn it was. A player cannot
     * tell a deliberate silence from a broken one, so the silence gets a card.
     *
     * `gated: false` is the whole of what it is: the page comes back, every control with it,
     * and the card sits over a round the player is already playing. The same shape the
     * deferred beats have and for the same reason - what it announces is that the game is
     * theirs again, which a sheet over the page would contradict in the act of saying it.
     *
     * It rings the wave gate rather than the island, because on the shipped manual gate the
     * very next thing the round needs is that press - see the `cooldown` step for why the
     * wave is invariably due by the time the fight's cards are done.
     */
    id: "play_on",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && tutorialClockHasRun(state),
    holdsClock: false,
    gated: false,
    anchor: () => tutorialAnchor("hud", "waveGate"),
    vars: (state) => ({ button: locale(state).startNextWaveBtn })
  },

  /* ---------- The shop phase (11-tutorial.md#the-shop-phase) ----------
   *
   * The three below wait for `round.status` to be `ended`, however long that takes. The card
   * above is what says so while they wait.
   *
   * None of them holds the clock. The shop has to stay able to start the next round on its
   * own - `resolveAutoStartRound` runs on credited seconds - so a hold here would look like a
   * bought automation being broken.
   */
  {
    id: "round_lost",
    phase: "shop",
    when: tutorialRoundEnded,
    holdsClock: false,
    anchor: () => tutorialAnchor("panel", "shopPanel")
  },
  {
    id: "fear_shop",
    phase: "shop",
    when: tutorialRoundEnded,
    holdsClock: false,
    // The shelf itself, so the card can be read with a purchase being made underneath it.
    // Nothing here is lost by being bought early, and the shop is the one screen where reading
    // and doing are the same act.
    allows: ["upgradeList"],
    anchor: () => tutorialAnchor("panel", "upgradeList")
  },
  {
    // The last one, and it closes the loop `call_wave` opened: that step asked for a wave,
    // this asks for a round. It advances on the round actually starting rather than on a
    // click, for the same reason that one does - the button is the lesson.
    id: "next_round",
    phase: "shop",
    when: tutorialRoundEnded,
    holdsClock: false,
    until: tutorialRoundRunning,
    /* The shelf stays open under it. The card is the last thing the tutorial says and the
     * button is what it points at, but a player who has just been told what Fear buys and is
     * then locked out of buying any is being taught the lesson and denied it in one breath.
     * The Fear itself keeps - it is the one thing that does - but the shelf does not: the shop
     * is hidden for the whole of the round the button starts, so a purchase not made here is a
     * purchase deferred to the far side of it. So the ring goes on the button alone and the
     * shop keeps working underneath it. */
    allows: ["startNextRoundBtn", "upgradeList"],
    // The button itself rather than the strip it sits in: it is the one control the card
    // names, and a ring round the whole row pointed at three things to say one.
    anchor: () => tutorialAnchor("control", "startNextRoundBtn"),
    vars: (state) => ({ button: locale(state).startNextRoundBtn })
  },

  /* ---------- The deferred beats (11-tutorial.md#the-deferred-beats) ----------
   *
   * Same registry, `when` predicates that may not come true for an hour. These are the layers
   * the script cannot reach and that are more confusing than the fight is.
   *
   * None of them holds the clock, and none of them gates the page either: they arrive in the
   * middle of a round already being played, so they are advisory - a card, a Next, and the
   * game running on underneath with everything still clickable.
   */
  {
    /* The one beat that is not really deferred, and the card the tutorial ends on.
     *
     * Its moment is the second round starting, which is the very thing the step before it
     * asked for - so it arrives immediately after `next_round` every time, where the other two
     * below may be an hour away or never come at all. That is why it is counted: it carries
     * the last number in the sequence and closes it, and a card arriving right after "21 of
     * 21" with no number on it and a Next that leads nowhere reads as the tutorial having lost
     * its place rather than having finished.
     *
     * `closes` is both halves of that - see TUTORIAL_COUNTED_STEP_IDS for the counter and
     * `tutorialStepNextKey` for the button, which says Finish rather than Next. It stays a
     * beat in every other respect: it gates nothing, holds no clock, and sits over a round
     * that is already being played.
     */
    id: "energy_dies",
    deferred: true,
    closes: true,
    when: (state) => tutorialRoundRunning(state) && state.round.number >= 2,
    holdsClock: false,
    anchor: () => tutorialAnchor("panel", "abilitiesPanel")
  },
  {
    id: "first_card",
    deferred: true,
    when: (state) => cardsInHand(state).length > 0,
    holdsClock: false,
    anchor: () => tutorialAnchor("bar", "abilityBar")
  },
  {
    id: "reclaim",
    deferred: true,
    when: (state) => canAscend(state),
    holdsClock: false,
    anchor: () => tutorialAnchor("panel", "ascensionPanel")
  }
];

const TUTORIAL_STEP_IDS = TUTORIAL_STEPS.map((step) => step.id);

// The script, in order - the round phase and the shop phase together. Read by the card for its
// "step n of m" line, and by normalizeState to seed a save that predates the tutorial - see the
// note there.
const TUTORIAL_SCRIPT_STEP_IDS = TUTORIAL_STEPS
  .filter((step) => !step.deferred)
  .map((step) => step.id);

/* And the sequence the card's counter is drawn from, which is the script plus the one beat
 * that closes it - see `energy_dies`.
 *
 * The two lists are deliberately not the same list. The script is the run of cards that is
 * taught inside one round and its shop, and that is what `waits`, `tutorialStepIsBehind` and
 * the seeded veteran save all reason about. The count is what the player is reading, and to
 * them the closing beat is simply the last card: it always arrives, it arrives next, and it is
 * where the tutorial stops speaking. The other two beats stay out of it - a number on a card
 * that may never be dealt would be a count that never reaches its total.
 */
const TUTORIAL_COUNTED_STEP_IDS = TUTORIAL_STEPS
  .filter((step) => !step.deferred || step.closes === true)
  .map((step) => step.id);

function tutorialStepById(stepId) {
  return TUTORIAL_STEPS.find((step) => step.id === stepId) || null;
}

/* Whether the page belongs to the card while it is up.
 *
 * The default is that a script step takes it and a deferred beat does not, and one script
 * step opts out: `play_on`, whose whole subject is that the round has been handed back. See
 * the note on it.
 */
function tutorialStepGates(step) {
  if (!step || step.deferred) return false;
  return step.gated !== false;
}

/* The one control no card ever takes away, whatever it is teaching.
 *
 * Step one is about the language toggle and for a long time it was the only card that left it
 * live, which read as the setting being offered for one sentence and locked away for the
 * twenty after it. A player who takes that card at its word, reads three more in German and
 * then decides they wanted English after all had no way back until the tutorial was over.
 *
 * Nothing is spent by letting them: every card is written from `i18n.js` at render time and
 * the renderer already keys itself on the language for exactly this reason, so a press
 * rewrites the card in place and leaves the step, the board and the held clock where they
 * were. The lesson carries on in the other language.
 *
 * Appended here rather than written into every step's `allows`, so a step names only the
 * control it is actually teaching and this stays one rule in one place.
 */
const TUTORIAL_ALWAYS_ALLOWED = ["languageToggleBtn"];

// A step's own allowances plus the standing one, its own first and without a duplicate - a
// step that names the toggle itself must not make ui.js resolve the same node twice.
function tutorialAllows(names) {
  return names.filter((name) => !TUTORIAL_ALWAYS_ALLOWED.includes(name)).concat(TUTORIAL_ALWAYS_ALLOWED);
}

/* Which word is on the card's own button, as an i18n key.
 *
 * Next on every card but the last, and on that one Finish: pressing it is the end of the
 * tutorial's sequence, and a button that says Next over nothing following it is the one place
 * the script can promise something it has nothing left to give. See `energy_dies`.
 *
 * The two beats that are not counted keep Next, and they are right to: each is a footnote that
 * arrives when its layer of the game does, with more of the game still ahead of it.
 */
function tutorialStepNextKey(step) {
  return step && step.closes === true ? "tutorialFinish" : "tutorialNext";
}

// Which controls a step leaves clickable, as semantic names. A card that gates nothing has no
// use for the list - everything is already live, the toggle with it.
function tutorialStepAllows(step) {
  if (!tutorialStepGates(step)) return [];
  return tutorialAllows(Array.isArray(step.allows) ? step.allows : []);
}

/* ------------------------------------------------------------------ *
 * State (11-tutorial.md#state)                                         *
 *                                                                      *
 * `state.tutorial` sits at the top level beside `ui` rather than inside *
 * it. `ui.*` is preferences - things the player set, and that survive a *
 * wipe. This is progress through content, which is closer to `meta.*`,  *
 * but it is not earned and not spent, so it gets its own key rather     *
 * than diluting either.                                                 *
 * ------------------------------------------------------------------ */

function createTutorialState() {
  return {
    /* Whether this save is one the tutorial is allowed to speak on at all - the single gate
     * in front of every reader below (11-tutorial.md#when-the-tutorial-is-allowed-to-run).
     *
     * False here on purpose, so that the answer is no unless something says otherwise, and
     * exactly two things do: `createFreshGameState`, which is a game that started from
     * nothing, and `restartTutorial`, which is the player asking for it from the footer.
     * Every other way a state comes into being - a save off disk, a hand-built state in a
     * test, a migration reading an old one - leaves it false and the tutorial silent.
     *
     * The alternative was inferring it, and inference is what this replaces: "has no Fear and
     * no waves behind it" is true of a fresh game and also true four seconds into a round the
     * player is mid-way through, so a reader written that way would go quiet in the middle of
     * the script the first time the board went the player's way. A flag written once at the
     * moment the game began cannot say the wrong thing later.
     */
    armed: false,
    // Every step already retired, by id. A map rather than a list: steps are added between
    // versions, and a save must never re-teach one it has seen because a later one was
    // inserted ahead of it.
    seenStepIds: {},
    // The step on screen, or null. Held in state rather than in ui.js so a reload mid-step
    // resumes on it - the round it is explaining resumed too.
    currentStepId: null,
    // One number a step took a reading of when it was pinned, for the three steps whose
    // subject is a thing that changed rather than a thing that is true - see the `strike`,
    // `ability` and `cooldown` steps. Null for every other step, and cleared on a retire.
    stepMark: null,
    // The player has handed the clock back to the step in front of them. Only `strike` reads
    // it, and like stepMark it belongs to the pinned step rather than to the save: it is taken
    // fresh when a step is pinned and cleared when one is retired.
    stepReleased: false,
    // The dial position the tutorial borrowed, or null when it has not borrowed one. See
    // syncTutorialDial: a holding step puts the speed dial on 0x for as long as it holds, and
    // this is what it owes the player back afterwards.
    dialParked: null,
    // The player pressed Skip. Distinct from having seen everything: it also silences every
    // deferred beat that has not fired yet.
    dismissed: false
  };
}

/* Loading one back.
 *
 * `armed` carries or it does not, and that one line is the whole of the veteran-save answer
 * (11-tutorial.md#when-the-tutorial-is-allowed-to-run). A save written before the flag existed
 * - which includes every save written before `state.tutorial` did - has no `armed` in it, so it
 * loads un-armed and is never taught. Only a save that began as a fresh game, or one whose
 * player pressed Replay, carries the flag forward, and only those two are spoken to.
 *
 * That replaces the reading of `meta.bestWaveReached` this used to do. Guessing at a save's
 * history got the common cases right and the awkward one wrong - a player who had wiped and
 * started again read as a beginner, a player who had never finished a round read as one
 * forever - and there is no need to guess about something the game knows outright.
 *
 * An unknown step id is dropped, the same rule every other registry here follows: a save
 * cannot hold progress through a step the build no longer has.
 */
function normalizeTutorial(raw) {
  const base = createTutorialState();
  const input = raw && typeof raw === "object" ? raw : {};
  base.armed = input.armed === true;

  const seen = {};
  for (const [stepId, value] of Object.entries(input.seenStepIds || {})) {
    if (tutorialStepById(stepId) && value === true) seen[stepId] = true;
  }
  base.seenStepIds = seen;

  // A pinned step that is already retired, or that the build no longer has, is simply not
  // pinned: the next resolveTutorial picks the first one still standing.
  const pinned = tutorialStepById(input.currentStepId);
  base.currentStepId = pinned && seen[pinned.id] !== true ? pinned.id : null;
  const mark = Number(input.stepMark);
  base.stepMark = base.currentStepId && Number.isFinite(mark) ? mark : null;
  // Carried for the same reason the mark is: a reload mid-step resumes on that step, and a
  // player who had already started the clock must not be asked to start it again.
  base.stepReleased = Boolean(base.currentStepId) && input.stepReleased === true;
  // Carried across a reload for the same reason the mark is: the save was written mid-hold,
  // with the dial sitting on a 0x the tutorial put there, and a debt dropped on the way through
  // disk is a player left on 0x with nothing left that owes them a speed.
  const parked = Number(input.dialParked);
  base.dialParked = Number.isFinite(parked) && parked >= 0 ? parked : null;
  base.dismissed = input.dismissed === true;

  return base;
}

/* ------------------------------------------------------------------ *
 * The step machine (11-tutorial.md#the-step-machine)                   *
 * ------------------------------------------------------------------ */

// Never throws on a state built by hand in a test, which is why every reader goes through it.
function tutorialProgress(state) {
  if (!state.tutorial || typeof state.tutorial !== "object") state.tutorial = createTutorialState();
  return state.tutorial;
}

function tutorialSeen(state, stepId) {
  return tutorialProgress(state).seenStepIds[stepId] === true;
}

function tutorialDismissed(state) {
  return tutorialProgress(state).dismissed === true;
}

/* Whether this save may be taught at all. See `armed` in createTutorialState.
 *
 * Read together with `dismissed` at the top of every entry point below, and the two are not
 * the same question: `dismissed` is a player who was offered the tutorial and said no, and
 * this is a save that was never offered it. Skip has to stay a distinct answer because Replay
 * clears it, and clearing something that was never set would be the wrong shape.
 */
function tutorialArmed(state) {
  return tutorialProgress(state).armed === true;
}

// The one predicate everything user-facing goes through: nothing is on screen, nothing is
// pinned and no clock is held unless this is true.
function tutorialRuns(state) {
  const progress = tutorialProgress(state);
  return progress.armed === true && progress.dismissed !== true;
}

function tutorialStepReleased(state) {
  return tutorialProgress(state).stepReleased === true;
}

/* The step on screen, as a pure read: nothing here writes, because every countdown in the
 * game asks this question through tutorialHoldsClock and a getter the renderer calls sixty
 * times a minute must not be moving state underneath it. resolveTutorial does the writing.
 *
 * `currentStepId` outranks the registry scan, and that is the point of storing it: a step's
 * `when` may go false while the card explaining it is still on screen - the defence step's
 * land can lose its Dahan mid-sentence - and yanking the card away mid-read would be the worst
 * possible answer. Once pinned, a step stays until it is retired.
 */
function activeTutorialStep(state) {
  const progress = tutorialProgress(state);
  if (!tutorialRuns(state)) return null;

  const pinned = tutorialStepById(progress.currentStepId);
  if (pinned && !tutorialSeen(state, pinned.id) && tutorialPinHolds(state, pinned)) return pinned;

  for (const step of TUTORIAL_STEPS) {
    if (tutorialSeen(state, step.id)) continue;
    // The script never goes backwards: a step the sequence has already moved past is over,
    // whether it ever got to speak or not.
    if (tutorialStepIsBehind(state, step)) continue;
    if (step.when(state)) return step;
    // And it never runs ahead of a step that is only waiting for the board. See `waits`.
    if (step.waits && tutorialPhaseIsCurrent(state, step)) return null;
  }
  return null;
}

/* The step that is holding the queue right now, or null - the same scan activeTutorialStep
 * runs, stopped one line earlier.
 *
 * It exists so the wait can be *said*. A `waits` step used to hold the queue by showing
 * nothing at all: no card, no gate, and a round that on the shipped manual gate is not even
 * running, because the wave it needs is sitting behind a button nobody has been told about
 * yet. The player was handed a still island, an empty screen and no instruction, and the way
 * out was to guess. Now the wait has a card of its own - see tutorialCard.
 */
function tutorialWaitingOn(state) {
  if (!tutorialRuns(state)) return null;
  // Asked through activeTutorialStep rather than off `currentStepId`, so a pin the phase has
  // ended under - one that reader drops and the next resolveTutorial clears - cannot leave the
  // screen blank for the frames in between.
  if (activeTutorialStep(state)) return null;

  for (const step of TUTORIAL_STEPS) {
    if (tutorialSeen(state, step.id)) continue;
    if (tutorialStepIsBehind(state, step)) continue;
    if (step.when(state)) return null;
    if (step.waits && tutorialPhaseIsCurrent(state, step)) return step;
  }
  return null;
}

// Which half of the loop is on screen right now, against the half a step belongs to.
function tutorialPhaseIsCurrent(state, step) {
  return step.phase === "shop"
    ? state.round.status === "ended"
    : state.round.status === "running";
}

/* Whether the sequence has already moved past this step, which is the whole of "the script
 * only runs forwards".
 *
 * A step whose moment had not come was skipped and left standing, and left at that it was
 * still standing after the *last* step too - so a card about one land in the middle of the
 * fight arrived after the tutorial had visibly finished, which is exactly what it did. Once
 * anything later in its own phase has been retired, it is over.
 *
 * A pure read rather than a sweep that writes `seenStepIds`, for the same reason
 * activeTutorialStep is one: this question is asked from the renderer.
 *
 * Scoped to the phase, and that is load-bearing: a round lost on wave two retires the shop's
 * steps, and the fight's remaining steps have to survive that to be taught on the next round.
 */
function tutorialStepIsBehind(state, step) {
  if (step.deferred) return false;
  let after = false;
  for (const other of TUTORIAL_STEPS) {
    if (other === step) {
      after = true;
      continue;
    }
    if (!after || other.deferred || other.phase !== step.phase) continue;
    if (tutorialSeen(state, other.id)) return true;
  }
  return false;
}

/* Whether a pinned step keeps the screen once its own `when` has gone false underneath it.
 *
 * Taking a card away mid-sentence because the board moved is the worst possible answer, so the
 * default is that it stays. What a pin does not survive is its own phase ending.
 */
function tutorialPinHolds(state, step) {
  // A step whose completion predicate has just come true stays put until resolveTutorial can
  // retire it. `next_round` is the case that needs this: what it waits for is the very thing
  // that ends its phase, and without this line it would be dropped unseen and offered again at
  // the next round's end.
  if (step.until && step.until(state)) return true;
  if (step.when(state)) return true;
  // A beat is advisory and outlives the moment it arrived in.
  if (step.deferred) return true;
  // A script step belongs to one half of the loop. It rides out a board that moved under it -
  // the defence step's land can lose its Dahan mid-sentence - but not its phase's own end: a
  // card explaining the fight has no business standing over a shop, and the steps whose only
  // exit is the thing happening could never be retired there at all.
  return tutorialPhaseIsCurrent(state, step);
}

function retireTutorialStep(state, stepId) {
  const progress = tutorialProgress(state);
  progress.seenStepIds[stepId] = true;
  progress.currentStepId = null;
  progress.stepMark = null;
  progress.stepReleased = false;
}

/* Called first thing in tick(), ahead of every early return that tick has: three of the script
 * steps run behind a held wave gate, and the holding ones run on a clock they have themselves
 * stopped, so a tutorial that only advanced on credited seconds would never advance at all.
 *
 * Two jobs, in this order. It pins whatever activeTutorialStep computes, taking that step's
 * mark at the instant it is pinned; then it retires the step if its own completion predicate
 * is already true, and repeats. Pinning before asking is load-bearing - `until` for the two
 * steps that have a mark is written against the mark, and an unpinned step has not taken one.
 */
function resolveTutorial(state) {
  const progress = tutorialProgress(state);
  if (!tutorialRuns(state)) {
    progress.currentStepId = null;
    progress.stepMark = null;
    progress.stepReleased = false;
    // Before the flag is cleared, so a Skip pressed mid-hold hands the dial back rather than
    // leaving the player on a 0x nothing is going to explain.
    syncTutorialDial(state, null);
    return null;
  }

  let step = activeTutorialStep(state);
  // Two passes per step at most: one to pin it, one to find it already complete.
  let guard = 0;
  while (step && guard < TUTORIAL_STEPS.length * 2 + 2) {
    guard += 1;
    if (progress.currentStepId !== step.id) {
      progress.currentStepId = step.id;
      progress.stepMark = step.mark ? step.mark(state) : null;
      progress.stepReleased = false;
    }
    if (!step.until || !step.until(state)) break;
    retireTutorialStep(state, step.id);
    step = activeTutorialStep(state);
  }

  progress.currentStepId = step ? step.id : null;
  // Last, on the step that is actually going to be on screen: the two above may retire several
  // in a row, and a dial written for a step that is already behind us is a dial written twice.
  syncTutorialDial(state, step);
  return step;
}

/* Whether the Next button on this step's card does anything.
 *
 * Two different noes, and they are not the same shape. A step with an `until` has no Next at
 * all - the doing is what retires it. A step with a `canAdvance` has one, drawn and dead until
 * its condition is met: the card is still saying something worth reading, and the button is
 * there so the player can see what will end it. Only `pause` uses it.
 */
function tutorialStepCanAdvance(state, step) {
  if (!step) return false;
  if (typeof step.until === "function") return false;
  return typeof step.canAdvance === "function" ? step.canAdvance(state) === true : true;
}

// The Next button, and the only thing it does. A step with an `until` has no Next button on
// its card, so this is never how one of those is retired - and a step whose `canAdvance` is
// not yet true has one that is drawn but refuses, so neither is that.
function advanceTutorial(state) {
  const step = activeTutorialStep(state);
  if (!step) return null;
  if (!tutorialStepCanAdvance(state, step)) return step;
  retireTutorialStep(state, step.id);
  return resolveTutorial(state);
}

/* The speed dial, on the one step that stops the clock and then offers it back.
 *
 * `strike_ready` is the only step with `releasedByPlayer`, and the flag rather than a reading
 * of `ui.gameSpeed` is what makes the press legible: the dial ships at 1x, so a player pressing
 * 1x - the obvious press, and the one the card asks for - changes nothing about the dial at
 * all. There is no value to compare against. What there is, is the act.
 *
 * Refused on every other step, so a player fiddling with the speed under a card that allows
 * the dial for its own reasons cannot retire something by pressing 2x. ui.js calls it for a
 * chosen speed above zero only: 0x is the clock staying stopped, which is not a release.
 */
function releaseTutorialHold(state) {
  // Pinned first. resolveTutorial clears the release along with the mark whenever it pins
  // something new, so a press that arrived a frame ahead of the pin would be swallowed by the
  // pin itself - which on a page that only ticks between frames is a press that did nothing.
  resolveTutorial(state);
  const step = activeTutorialStep(state);
  if (!step || step.releasedByPlayer !== true) return false;
  tutorialProgress(state).stepReleased = true;
  resolveTutorial(state);
  return true;
}

// Skip, which is on every card, and which skips the whole tutorial rather than the card in
// front of it: the script, and the deferred beats with it. A player who does not want to be
// taught the first round does not want to be taught Reclaim either.
function dismissTutorial(state) {
  const progress = tutorialProgress(state);
  progress.dismissed = true;
  progress.currentStepId = null;
  progress.stepMark = null;
  progress.stepReleased = false;
  // The dial goes back before the tutorial does. Skip pressed under a holding card is the one
  // way out of the script that nothing else is going to tidy up after.
  syncTutorialDial(state, null);
  return progress;
}

/* Replay, from the footer. It clears what has been seen, un-skips, and sets the round back to
 * its opening (11-tutorial.md#skip-replay-and-the-veteran-save).
 *
 * The round restart is the part that took a bug to find. Clearing `seenStepIds` alone put the
 * whole script back on the board, and then the board itself retired half of it before the
 * player could read a word: the script is written against a round that has not started yet,
 * and `resolveTutorial` retires any step whose completion predicate is *already* true. Pressed
 * four minutes into a round, `call_wave` waits for `tutorialClockHasRun` - true - and was gone
 * on the same frame it was pinned; a player sitting on 0x got a `pause` card whose press had
 * already been made; and a save mid-hold had a dial the tutorial itself had parked. What the
 * player asked for is the tutorial from the start, and the tutorial's start is a round's.
 *
 * So three things are put back, and they are exactly the three the opening steps read:
 *
 * - `startRound` - `elapsedSeconds` to zero, the wave gate closed where the player plays with
 *   it closed, the board re-seeded, and every cooldown clear. Steps 6 and 7 are real presses
 *   again rather than questions already answered.
 * - The speed dial, to the shipped speed. A replay from 0x is not merely a skipped lesson: the
 *   card asking for the first wave waits for a clock that a 0x dial will never start, and the
 *   script deadlocks on its sixth step.
 * - The parked dial, dropped rather than paid: the round it was borrowed under is gone.
 *
 * It costs the round in progress, which is the honest price - see `tutorialReplayTitle`, which
 * says so on the button. That price is why the button itself is behind the playtest code: it is
 * fair on the save the tutorial is normally read on, minutes old, and not on a progressed one.
 * The gate is entirely `ui.js`'s - this function is the same call it always was, and nothing in
 * here reads `ui.playtest`.
 *
 * It also arms the save, and that is the second of the only two ways a save is ever armed.
 * The button is the whole of the answer for a player the flag says no to - a veteran, or
 * anyone whose save predates it - so it has to be able to overrule the flag rather than being
 * gated behind it.
 */
function restartTutorial(state) {
  const progress = tutorialProgress(state);
  progress.armed = true;
  progress.seenStepIds = {};
  progress.currentStepId = null;
  progress.stepMark = null;
  progress.stepReleased = false;
  progress.dialParked = null;
  progress.dismissed = false;

  state.ui.gameSpeed = DEFAULT_GAME_SPEED;
  startRound(state);

  return resolveTutorial(state);
}

/* The clock hold, and the whole of the engine change (11-tutorial.md#the-clock-hold).
 *
 * It goes ahead of the fast-forward maximum in effectiveGameSpeed, so a Presence-hurried
 * opening cannot run out from under a step. Gated on the round running for the same reason the
 * script's round phase is: a hold in the shop would stop the seconds resolveAutoStartRound is
 * credited on, and a bought automation would look broken.
 *
 * `holdsClock` may be a predicate rather than a flag, for the two steps that let the board run
 * and then stop it: `pause`, which brakes for a player who did not, and `cooldown`, which
 * freezes the sweep once it has been seen moving. A pure read like everything else here - it is
 * asked through effectiveGameSpeed by every countdown on screen, so it may not write.
 */
function tutorialHoldsClock(state) {
  return tutorialStepHoldsClock(state, activeTutorialStep(state));
}

// The same question about a step the caller already has. Split out because resolveTutorial
// asks it about the step it has just pinned, and asking it through activeTutorialStep there
// would be running the whole registry scan a second time for an answer it is holding.
function tutorialStepHoldsClock(state, step) {
  if (!step || state.round.status !== "running") return false;
  return typeof step.holdsClock === "function"
    ? step.holdsClock(state) === true
    : Boolean(step.holdsClock);
}

/* ------------------------------------------------------------------ *
 * The dial, while the tutorial has the clock (11-tutorial.md#the-dial) *
 *                                                                      *
 * The hold above is what actually stops the island, and it stops it     *
 * whatever the dial says. That was the whole design for a while, and    *
 * the reasoning was sound - the dial draws the player's own choice, and *
 * the tutorial has no business writing a setting it did not set. What   *
 * it produced was a speed dial reading 1x over an island that had not   *
 * moved in four cards, and then a card two steps later asking the       *
 * player to "start time again" on a control already lit at 1x.          *
 *                                                                      *
 * So the tutorial borrows the dial instead of overruling it: a holding  *
 * step parks whatever was there and puts 0x in its place, and the debt  *
 * is paid the moment the holding stops. Everything on screen then       *
 * agrees - the island is still, the dial says 0x, and pressing a speed  *
 * is what starts it, which is exactly what the cards say.               *
 *                                                                      *
 * Two rules keep it from fighting the player:                           *
 *                                                                      *
 * - A press of the dial cancels the debt (see setGameSpeed). The player *
 *   has just said what they want; handing them something else back a    *
 *   card later would be the tutorial overruling them after all.         *
 * - The debt is only paid into a dial still sitting on the 0x the       *
 *   tutorial put there. A player who braked under a card that lets them *
 *   keeps their brake.                                                  *
 *                                                                      *
 * It writes `ui.gameSpeed` directly rather than through setGameSpeed,   *
 * because that function is the *player's* door and clears the debt on   *
 * the way through. Values are always ones gameSpeed already accepts.    *
 * ------------------------------------------------------------------ */

function syncTutorialDial(state, step) {
  const progress = tutorialProgress(state);
  const holds = tutorialRuns(state) && tutorialStepHoldsClock(state, step);

  if (holds) {
    if (progress.dialParked === null) progress.dialParked = gameSpeed(state);
    state.ui.gameSpeed = 0;
    return;
  }
  if (progress.dialParked === null) return;
  const parked = progress.dialParked;
  progress.dialParked = null;
  if (gameSpeed(state) === 0) state.ui.gameSpeed = parked;
}

// The player's own press, from setGameSpeed. Their choice outranks anything the tutorial was
// holding for them, so the debt is simply written off rather than paid.
function clearTutorialDialPark(state) {
  tutorialProgress(state).dialParked = null;
}

/* ------------------------------------------------------------------ *
 * The card (11-tutorial.md#text)                                       *
 *                                                                      *
 * State to the words on screen, the same job engine/text.js does for    *
 * the legend - it lives here because a step's substitutions belong      *
 * beside the step that needs them. Every string is in i18n.js.          *
 * ------------------------------------------------------------------ */

/* What the wait says while it is waiting, and what stays live under it.
 *
 * Not a step: it is never pinned, never retired, and carries no id a save could hold. It is
 * the card the machine shows when `tutorialWaitingOn` finds the queue held - one card, not
 * one per waiting step, because what the player has to do about it is the same either way.
 *
 * It gates the page like a script step does, and allows exactly what the round needs to move:
 * the wave button, the speed dial, the lands, the legend. Not the ability bar - the cast step
 * is still ahead, and a cooldown spent here is a cooldown the card that teaches casting cannot
 * get back (see the `ability` step).
 *
 * Both controls, and the dial is not optional. The card asks for a board the clock has to move
 * to produce, and there are two different reasons the clock is not moving: a wave gate holding
 * a round that has not been let go of, and a dial the player put on 0x. The wait used to name
 * only the first and allow only the first, which deadlocked the tutorial outright on the step
 * after `pause` - the card told them to press 0x, they did, `clearTutorialDialPark` wrote the
 * borrowed dial off as their own choice, and the wait that followed pointed at a wave button
 * that a stopped clock will never arm. Nothing on screen could start time again.
 *
 * So the card reads which of the two is in the way and says that one - see
 * `tutorialWaitingBodyKey` - and leaves both live regardless, because a wait is not teaching a
 * control. It is asking for the round to carry on.
 */
const TUTORIAL_WAITING_CARD_ID = "waiting";
const TUTORIAL_WAITING_ALLOWS = ["startNextWaveBtn", "speedGroup", "lands", "landDetail"];

/* Which of the wait's three bodies is on the card, and it is the same question its anchor
 * asks: what, if anything, is the player being asked to press.
 *
 * The gate outranks the dial. Both can be true at once - a player at 0x when the bar ran out -
 * and of the two the button is the one that resolves the wave the card is waiting for, so it
 * is the one named. Neither being true is the ordinary case, and the honest card there asks
 * for nothing at all: the waves are running and the board is on its way.
 */
function tutorialWaitingBodyKey(state) {
  if (waveGateHeld(state)) return "bodyWave";
  if (gameSpeed(state) === 0) return "bodyPaused";
  return "body";
}

function tutorialWaitingAnchor(state) {
  const key = tutorialWaitingBodyKey(state);
  if (key === "bodyWave") return tutorialAnchor("hud", "startNextWaveBtn");
  if (key === "bodyPaused") return tutorialAnchor("control", "speedGroup");
  // Nothing to press: the ring goes round the thing the card is asking them to watch.
  return tutorialAnchor("board", "island");
}

function tutorialWaitingCard(state) {
  const t = locale(state);
  const strings = (t.tutorial && t.tutorial[TUTORIAL_WAITING_CARD_ID]) || {};
  const body = strings[tutorialWaitingBodyKey(state)] || strings.body;
  // The wave button's own label, never a second copy of it - the same rule `call_wave` follows.
  const vars = { button: t.startNextWaveBtn };
  const anchor = tutorialWaitingAnchor(state);
  return {
    id: TUTORIAL_WAITING_CARD_ID,
    title: template(strings.title, vars),
    body: template(body, vars),
    anchor: anchor,
    // One ring, said in the shape every card answers in - see tutorialAnchorList.
    anchors: [anchor],
    scrollAnchor: anchor,
    // It cannot hold one. What it is waiting for is a board the clock has to move to produce.
    holdsClock: false,
    gated: true,
    allows: tutorialAllows(TUTORIAL_WAITING_ALLOWS),
    // The thing it waits for is the board, not a click, so it has no Next - the same rule
    // every step whose exit is an event follows. The label is carried anyway, because every
    // card answers in the same shape and the button it names is simply not drawn.
    nextLabel: t.tutorialNext,
    advancesOnClick: false,
    canAdvance: false,
    // It is not a step, so it has no place in the count. The counter simply goes quiet and
    // resumes on the number the held step will carry.
    stepNumber: null,
    stepTotal: null
  };
}

/* Which of a step's bodies is on the card right now.
 *
 * Keyed rather than computed, so the choosing stays in the registry beside the step and the
 * wording stays whole in i18n.js - the alternative, a body stitched together from fragments,
 * is the one thing the text house rules are written against.
 */
function tutorialStepBody(state, step, strings) {
  const key = step.bodyKey ? step.bodyKey(state) : "body";
  return strings[key] || strings.body;
}

function tutorialCard(state) {
  const step = activeTutorialStep(state);
  if (!step) {
    return tutorialWaitingOn(state) ? tutorialWaitingCard(state) : null;
  }

  const t = locale(state);
  const strings = (t.tutorial && t.tutorial[step.id]) || {};
  const vars = step.vars ? step.vars(state) : null;
  const anchors = tutorialAnchorList(step.anchor(state));
  const index = TUTORIAL_COUNTED_STEP_IDS.indexOf(step.id);

  return {
    id: step.id,
    title: template(strings.title, vars),
    // A step is one card and one title, and usually one body - but a card that asks for a
    // press has something else to say once the press has been made, and saying the same
    // sentence either way is how a card ends up describing a board that has moved on. So a
    // step may name which of its strings to read - `pause` and `cooldown` both do - and the
    // fallback is what every other step gets.
    body: template(tutorialStepBody(state, step, strings), vars),
    // The first ring, kept because most of what reads a card wants one thing to point at -
    // the card's own placement among them.
    anchor: anchors[0] || null,
    // And all of them. A step may ring several things at once; see tutorialAnchorList.
    anchors: anchors,
    // Where the page is scrolled to bring the step's subject into view, which is usually the
    // same thing the ring is drawn round and occasionally is not - see `track`, whose ring is
    // two words inside a panel the scroll has to show whole.
    scrollAnchor: step.scrollAnchor ? step.scrollAnchor(state) : anchors[0] || null,
    holdsClock: tutorialHoldsClock(state),
    // Whether the page belongs to the card while it is up - see tutorialStepGates. ui.js
    // reads this together with `allows` below.
    gated: tutorialStepGates(step),
    // The controls that stay live under a gated card, by semantic name.
    allows: tutorialStepAllows(step),
    // A step whose completion predicate is the thing itself gets no Next button: the card
    // points at the control and waits for it. Anything else would let the player finish the
    // tutorial without ever having done the thing it is teaching.
    advancesOnClick: typeof step.until !== "function",
    // And whether pressing it would do anything yet. Drawn-but-dead rather than absent, on the
    // one step that has a condition on its own button - see tutorialStepCanAdvance.
    canAdvance: tutorialStepCanAdvance(state, step),
    // The word on the card's own button - Next, or Finish on the card the sequence ends with.
    nextLabel: t[tutorialStepNextKey(step)],
    // Where in the sequence this is, for the card's own counter. Null for a beat that is not
    // part of one - it arrives on its own, when its layer of the game does.
    stepNumber: index >= 0 ? index + 1 : null,
    stepTotal: index >= 0 ? TUTORIAL_COUNTED_STEP_IDS.length : null
  };
}
