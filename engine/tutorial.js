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

/* An ability the player could actually cast this instant: unlocked, off cooldown, and - where
 * it needs a target - with a land it is legal in. The cast step waits for one.
 *
 * It is the answer to the deadlock that step found: a card that only retires on a fresh cast,
 * standing over a bar where every entry is cooling and a held clock under which no cooldown
 * ticks down, is a tutorial with no way out of it. Read off the same three conditions
 * triggerAbility refuses on, so the step cannot want a cast the game would turn down.
 */
function castableAbilityId(state) {
  for (const abilityId of unlockedAbilityIds(state)) {
    if (!abilityIsReady(state, abilityId)) continue;
    const record = abilityRecord(state, abilityId) || {};
    if (record.needsTarget && abilityLegalLands(state, abilityId).length === 0) continue;
    return abilityId;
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
 * Two steps need it, and both for the same reason: their subject is a   *
 * thing that changed rather than a thing that is true.                  *
 * ------------------------------------------------------------------ */

const TUTORIAL_STEPS = [
  /* Before anything about the island, the one setting the rest of the tutorial is read in.
   *
   * The game ships in English (see `createFreshGameState`), and a player who wanted German got
   * eighteen cards in a language they did not choose before ever finding the toggle. So the
   * toggle is the first thing the script points at, and it is the only control the card leaves
   * live: pressing it rewrites this card in place - `patchTutorial` keys its render on the
   * language as well as on the step id - which is the whole demonstration.
   *
   * It holds no clock. Like the two steps after it, it does not have to: the wave gate is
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

  /* 2-4 hold nothing. They do not have to: a fresh save ships with auto-proceed off, so
   * startRound closes the wave gate and the island stands still until the player calls the
   * first wave. The game hands these three a free pause, and the tutorial must not claim
   * credit for a stop it did not cause. What it does have to do is stop the wave being called
   * early - `welcome` and `pieces` allow nothing, so the only way past them is to read them. */
  {
    id: "welcome",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    anchor: () => tutorialAnchor("board", "island")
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
    id: "call_wave",
    phase: "round",
    when: tutorialRoundRunning,
    holdsClock: false,
    // The one thing on screen the player has not found yet, and the reason nothing is moving.
    until: (state) => state.round.wavesResolved >= 1,
    allows: ["startNextWaveBtn"],
    // Both tiles, because the countdown and the button that ends it are one thought and the
    // step is about that thought. A ring around the countdown alone pointed at the symptom and
    // left the player to find the cure.
    anchor: () => tutorialAnchor("hud", "waveGate"),
    // The button's own label, never a second copy of it: a card telling the player to press a
    // word the button does not wear is the same bug a hardcoded number would be.
    vars: (state) => ({ button: locale(state).startNextWaveBtn })
  },

  /* 4 onwards is the fight, and the fight has to have started. `wavesResolved >= 1` is the
   * same predicate step 3 advances on: before it the board really is still, and a step saying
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
      && state.round.wavesResolved >= 1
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
      && state.round.wavesResolved >= 1
      && worstPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", worstPressureLand(state)),
    vars: (state) => ({ land: landName(state, worstPressureLand(state)) })
  },
  {
    id: "blight",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && state.round.wavesResolved >= 1,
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
      && state.round.wavesResolved >= 1
      && defendedPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", defendedPressureLand(state)),
    vars: (state) => ({ land: landName(state, defendedPressureLand(state)) })
  },
  {
    /* The countdown lesson is two steps, and the first of them exists because the second one
     * cannot be watched on a clock that is already half spent.
     *
     * Everything before this holds time still, so the card after this one would be released
     * onto whatever was left of the axe bar at the moment the fight was frozen - which on a
     * board the player reached the long way round is a swing they see two seconds of and read
     * as a glitch. So the clock is handed back deliberately instead: this card stops it, says
     * so, and leaves the speed dial live. Pressing a running speed is what starts the watch,
     * and the player starts it when they are looking at the bar.
     *
     * The dial rather than a Next button on purpose: what the step is handing over *is* the
     * clock, and the control that owns the clock is the one to hand it over with. It also
     * means the player who wants the twenty seconds over with has 2x in the same press.
     *
     * `releasedByPlayer` is what makes `until` readable at all - see releaseTutorialHold. */
    id: "strike_ready",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && strikeableLand(state) !== null,
    holdsClock: true,
    releasedByPlayer: true,
    until: tutorialStepReleased,
    allows: ["speedGroup"],
    anchor: () => tutorialAnchor("control", "speedGroup"),
    vars: (state) => ({ land: landName(state, strikeableLand(state)) })
  },
  {
    /* The one step that lets the clock run rather than holding it. Its subject is a countdown,
     * and a frozen countdown teaches nothing. Safe to release: the strike interval is twenty
     * game seconds and Blight cannot end a round from wave 1 in that time - and the step above
     * has just made sure the player is watching before any of them are spent.
     *
     * It waits for a board the strike will actually land on. A wrap over an island where no
     * Dahan share a land with an invader is resolveDahanAttack's empty case, and a card saying
     * "watch them swing" over one teaches the wrong thing about the right clock.
     *
     * "The axe bar wrapped" has no flag to read, so the mark is the round-time the next strike
     * falls due at - the elapsed clock plus whatever is left on the countdown. `elapsedSeconds`
     * only ever rises, so reaching that figure is the strike landing, and unlike a comparison
     * against the countdown itself it cannot be defeated by a step pinned on a bar that was
     * already full. */
    id: "strike",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && strikeableLand(state) !== null,
    holdsClock: false,
    mark: (state) => state.round.elapsedSeconds + state.round.dahanAttackRemaining,
    until: (state) => tutorialRoundRunning(state)
      && Number.isFinite(state.tutorial.stepMark)
      && state.round.elapsedSeconds >= state.tutorial.stepMark,
    // The dial stays live: the player who picked 1x above may want the rest of it at 2x, and
    // a card that hands the clock over and then takes the dial away is handing over nothing.
    allows: ["speedGroup"],
    anchor: () => tutorialAnchor("hud", "dahanTile"),
    vars: (state) => ({ land: landName(state, strikeableLand(state)) })
  },
  {
    id: "track",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && state.round.wavesResolved >= 1,
    holdsClock: true,
    anchor: () => tutorialAnchor("panel", "trackPanel")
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
     * step waits instead, with the clock running, until the bar can answer it. */
    id: "ability",
    phase: "round",
    waits: true,
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && castableAbilityId(state) !== null,
    holdsClock: true,
    mark: coolingAbilityCount,
    until: (state) => Number.isFinite(state.tutorial.stepMark)
      && coolingAbilityCount(state) > state.tutorial.stepMark,
    allows: ["abilityBar", "lands"],
    anchor: () => tutorialAnchor("bar", "abilityBar")
  },
  {
    // Having cast one, what the rest of the bar is. Separate from the step above on purpose:
    // that one is about the verb and this one is about the card, and a player reading both at
    // once reads neither.
    id: "kit",
    phase: "round",
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && unlockedAbilityIds(state).length > 0,
    holdsClock: true,
    anchor: () => tutorialAnchor("bar", "abilityBar")
  },
  {
    // The purse above the bar, and the three things it is spent on. It follows the bar rather
    // than leading it because every one of those things is a card in the bar the player has
    // now looked at.
    id: "energy",
    phase: "round",
    when: (state) => tutorialRoundRunning(state) && state.round.wavesResolved >= 1,
    holdsClock: true,
    anchor: () => tutorialAnchor("panel", "abilitiesPanel")
  },
  {
    // The kit's own idea, and the one effect a new player reads as a miss: nothing dies. It
    // points at the card that does it rather than at the whole bar, because by now the bar has
    // been explained and what is left to name is one entry in it.
    id: "push",
    phase: "round",
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && pushAbilityId(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("ability", pushAbilityId(state)),
    vars: (state) => ({ ability: abilityName(state, pushAbilityId(state)) })
  },

  /* ---------- The shop phase (11-tutorial.md#the-shop-phase) ----------
   *
   * Between the step above and the three below the tutorial says nothing at all, and that
   * silence is the point: the round the player has just been taught is theirs to lose, and
   * losing it is what the last three steps are about. They wait for `round.status` to be
   * `ended`, however long that takes.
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
    // The last one, and it closes the loop the third one opened: that step asked for a wave,
    // this asks for a round. It advances on the round actually starting rather than on a
    // click, for the same reason that one does - the button is the lesson.
    id: "next_round",
    phase: "shop",
    when: tutorialRoundEnded,
    holdsClock: false,
    until: tutorialRoundRunning,
    allows: ["startNextRoundBtn"],
    anchor: () => tutorialAnchor("panel", "roundControls"),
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
    id: "energy_dies",
    deferred: true,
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

function tutorialStepById(stepId) {
  return TUTORIAL_STEPS.find((step) => step.id === stepId) || null;
}

// Which controls a step leaves clickable, as semantic names. A deferred beat gates nothing -
// see the note above the three of them.
function tutorialStepAllows(step) {
  if (!step || step.deferred) return [];
  return Array.isArray(step.allows) ? step.allows : [];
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
    // Every step already retired, by id. A map rather than a list: steps are added between
    // versions, and a save must never re-teach one it has seen because a later one was
    // inserted ahead of it.
    seenStepIds: {},
    // The step on screen, or null. Held in state rather than in ui.js so a reload mid-step
    // resumes on it - the round it is explaining resumed too.
    currentStepId: null,
    // One number a step took a reading of when it was pinned, for the two steps whose subject
    // is a thing that changed rather than a thing that is true - see the `strike` and
    // `ability` steps. Null for every other step, and cleared whenever one is retired.
    stepMark: null,
    // The player has handed the clock back to the step in front of them. Only `strike_ready`
    // reads it, and like stepMark it belongs to the pinned step rather than to the save: it is
    // taken fresh when a step is pinned and cleared when one is retired.
    stepReleased: false,
    // The player pressed Skip. Distinct from having seen everything: it also silences every
    // deferred beat that has not fired yet.
    dismissed: false
  };
}

/* Loading one back.
 *
 * `hadKey` is the whole of the veteran-save answer (11-tutorial.md#decisions). A save written
 * before `state.tutorial` existed carries no key at all, and `normalizeState` would otherwise
 * merge the fresh default over it and teach the game to a player who has been playing it for a
 * week. So a keyless save with a finished round behind it starts with the whole script already
 * retired - and with the deferred beats still live, because a veteran who has never seen
 * Reclaim explained still benefits from that one.
 *
 * An unknown step id is dropped, the same rule every other registry here follows: a save
 * cannot hold progress through a step the build no longer has.
 */
function normalizeTutorial(raw, hadKey, state) {
  const base = createTutorialState();
  const input = raw && typeof raw === "object" ? raw : {};
  const veteran = !hadKey && Math.max(0, Math.floor((state.meta && state.meta.bestWaveReached) || 0)) > 0;

  const seen = {};
  if (veteran) {
    for (const stepId of TUTORIAL_SCRIPT_STEP_IDS) seen[stepId] = true;
  }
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
  if (progress.dismissed) return null;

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
  if (tutorialDismissed(state)) return null;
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
  if (progress.dismissed) {
    progress.currentStepId = null;
    progress.stepMark = null;
    progress.stepReleased = false;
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
  return step;
}

// The Next button, and the only thing it does. A step with an `until` has no Next button on
// its card, so this is never how one of those is retired.
function advanceTutorial(state) {
  const step = activeTutorialStep(state);
  if (!step) return null;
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
  return progress;
}

/* Replay, from the footer. It clears what has been seen and un-skips, and deliberately does
 * not start a round: the deferred beats will find their own triggers again, and the script
 * waits for the next round honestly rather than being handed one.
 */
function restartTutorial(state) {
  const progress = tutorialProgress(state);
  progress.seenStepIds = {};
  progress.currentStepId = null;
  progress.stepMark = null;
  progress.stepReleased = false;
  progress.dismissed = false;
  return resolveTutorial(state);
}

/* The clock hold, and the whole of the engine change (11-tutorial.md#the-clock-hold).
 *
 * It goes ahead of the fast-forward maximum in effectiveGameSpeed, so a Presence-hurried
 * opening cannot run out from under a step. Gated on the round running for the same reason the
 * script's round phase is: a hold in the shop would stop the seconds resolveAutoStartRound is
 * credited on, and a bought automation would look broken.
 */
function tutorialHoldsClock(state) {
  const step = activeTutorialStep(state);
  return Boolean(step && step.holdsClock) && state.round.status === "running";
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
 * the card the machine shows when `tutorialWaitingOn` finds the queue held - one string, not
 * one per waiting step, because what the player has to do about it is the same either way.
 *
 * It gates the page like a script step does, and allows exactly what the round needs to move:
 * the wave button, the lands, the legend. Not the ability bar - the cast step is still ahead,
 * and a cooldown spent here is a cooldown the card that teaches casting cannot get back (see
 * the `ability` step). The wave button is the whole point of the card: with the shipped manual
 * gate the island is standing still and nothing else on screen will start it.
 */
const TUTORIAL_WAITING_CARD_ID = "waiting";
const TUTORIAL_WAITING_ALLOWS = ["startNextWaveBtn", "lands", "landDetail"];

function tutorialWaitingCard(state) {
  const t = locale(state);
  const strings = (t.tutorial && t.tutorial[TUTORIAL_WAITING_CARD_ID]) || {};
  return {
    id: TUTORIAL_WAITING_CARD_ID,
    title: template(strings.title, null),
    body: template(strings.body, null),
    anchor: tutorialAnchor("hud", "startNextWaveBtn"),
    // It cannot hold one. What it is waiting for is a board the clock has to move to produce.
    holdsClock: false,
    gated: true,
    allows: TUTORIAL_WAITING_ALLOWS.slice(),
    // The thing it waits for is the board, not a click, so it has no Next - the same rule
    // every step whose exit is an event follows.
    advancesOnClick: false,
    // It is not a step, so it has no place in the count. The counter simply goes quiet and
    // resumes on the number the held step will carry.
    stepNumber: null,
    stepTotal: null
  };
}

function tutorialCard(state) {
  const step = activeTutorialStep(state);
  if (!step) {
    return tutorialWaitingOn(state) ? tutorialWaitingCard(state) : null;
  }

  const t = locale(state);
  const strings = (t.tutorial && t.tutorial[step.id]) || {};
  const vars = step.vars ? step.vars(state) : null;
  const index = TUTORIAL_SCRIPT_STEP_IDS.indexOf(step.id);

  return {
    id: step.id,
    title: template(strings.title, vars),
    body: template(strings.body, vars),
    anchor: step.anchor(state),
    holdsClock: tutorialHoldsClock(state),
    // Whether the page belongs to the card while it is up. True for the script, false for a
    // deferred beat, which arrives over a round already being played and must not take it
    // hostage. ui.js reads this together with `allows` below.
    gated: !step.deferred,
    // The controls that stay live under a gated card, by semantic name.
    allows: tutorialStepAllows(step),
    // A step whose completion predicate is the thing itself gets no Next button: the card
    // points at the control and waits for it. Anything else would let the player finish the
    // tutorial without ever having done the thing it is teaching.
    advancesOnClick: typeof step.until !== "function",
    // Where in the script this is, for the card's own counter. Null for a deferred beat, which
    // arrives on its own and is not part of any sequence.
    stepNumber: index >= 0 ? index + 1 : null,
    stepTotal: index >= 0 ? TUTORIAL_SCRIPT_STEP_IDS.length : null
  };
}
