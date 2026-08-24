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
 * where `id` is a name like `blightTile` or a land id. ui.js owns the   *
 * map from those names to elements, so nothing in engine/ knows what    *
 * the page is made of.                                                  *
 * ------------------------------------------------------------------ */

function tutorialAnchor(kind, id) {
  return { kind, id };
}

/* The land the fight is hurting worst right now, by the rate Blight is actually accruing at.
 *
 * Ties go to the lowest land id, which is what makes the pick the same on two consecutive
 * reads of a frozen board - steps 4 and 5 are about one land and share this picker rather
 * than storing the answer. `null` when nothing is accruing at all, which is a real state on
 * a board whose invaders have all been cleared, and which is why the two steps that read it
 * gate their own `when` on it.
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

// A land the Dahan are cancelling everything they can in - which is the land step 7 is about,
// and which the opening board may simply not have. Lowest id first, for the same reason.
function heldPressureLand(state) {
  for (const landId of LAND_IDS) {
    if (landPressure(state, landId).held) return landId;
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

// Every first-round step is about a round that is running. Without this the ten would still be
// eligible in the shop, where the first of them would hold a clock the shop needs moving -
// `resolveAutoStartRound` runs on credited seconds, so a hold there would strand a player who
// bought the automation.
function tutorialRoundRunning(state) {
  return state.round.status === "running";
}

/* ------------------------------------------------------------------ *
 * The registry (11-tutorial.md#the-first-round-script)                 *
 *                                                                      *
 * Not a script. Steps fire in the order below among those whose `when`  *
 * is true, and a step whose `when` is false is skipped and stays        *
 * available - which is how step 7 waits for a wave that produces a land *
 * the Dahan actually hold, rather than lying about wave 1.              *
 *                                                                      *
 * `until` is the completion predicate, and a step that has one has no   *
 * Next button: where the step is about doing something, the doing is    *
 * what advances it. A step with no `until` advances on a click.         *
 *                                                                      *
 * `mark` is read once, when the step is pinned, into `tutorial.stepMark`.*
 * Two steps need it, and both for the same reason: their subject is a   *
 * thing that changed rather than a thing that is true.                  *
 * ------------------------------------------------------------------ */

const TUTORIAL_STEPS = [
  /* 1-3 hold nothing. They do not have to: a fresh save ships with auto-proceed off, so
   * startRound closes the wave gate and the island stands still until the player calls the
   * first wave. The game hands these three a free pause, and the tutorial must not claim
   * credit for a stop it did not cause. */
  {
    id: "welcome",
    when: tutorialRoundRunning,
    holdsClock: false,
    anchor: () => tutorialAnchor("board", "island")
  },
  {
    id: "pieces",
    when: tutorialRoundRunning,
    holdsClock: false,
    anchor: () => tutorialAnchor("panel", "landDetail")
  },
  {
    id: "call_wave",
    when: tutorialRoundRunning,
    holdsClock: false,
    // The one thing on screen the player has not found yet, and the reason nothing is moving.
    until: (state) => state.round.wavesResolved >= 1,
    anchor: () => tutorialAnchor("hud", "waveTile"),
    // The button's own label, never a second copy of it: a card telling the player to press a
    // word the button does not wear is the same bug a hardcoded number would be.
    vars: (state) => ({ button: locale(state).startNextWaveBtn })
  },

  /* 4 onwards is the fight, and the fight has to have started. `wavesResolved >= 1` is the
   * same predicate step 3 advances on: before it the board really is still, and a step saying
   * "this land is under attack right now" would be a lie. */
  {
    id: "continuous",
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
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && worstPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", worstPressureLand(state)),
    vars: (state) => ({ land: landName(state, worstPressureLand(state)) })
  },
  {
    id: "blight",
    when: (state) => tutorialRoundRunning(state) && state.round.wavesResolved >= 1,
    holdsClock: true,
    anchor: () => tutorialAnchor("hud", "blightTile")
  },
  {
    // Needs a land the Dahan are actually holding, which wave 1 may not produce. It waits for
    // a wave that does - this is exactly what the registry-with-triggers shape buys.
    id: "dahan",
    when: (state) => tutorialRoundRunning(state) && heldPressureLand(state) !== null,
    holdsClock: true,
    anchor: (state) => tutorialAnchor("land", heldPressureLand(state)),
    vars: (state) => ({ land: landName(state, heldPressureLand(state)) })
  },
  {
    /* The one step that releases the clock rather than holding it. Its subject is a countdown,
     * and a frozen countdown teaches nothing. Safe to release: the strike interval is twenty
     * game seconds and Blight cannot end a round from wave 1 in that time.
     *
     * "The axe bar wrapped" has no flag to read, so the mark is the round-time the next strike
     * falls due at - the elapsed clock plus whatever is left on the countdown. `elapsedSeconds`
     * only ever rises, so reaching that figure is the strike landing, and unlike a comparison
     * against the countdown itself it cannot be defeated by a step pinned on a bar that was
     * already full. */
    id: "strike",
    when: (state) => tutorialRoundRunning(state) && state.round.wavesResolved >= 1,
    holdsClock: false,
    mark: (state) => state.round.elapsedSeconds + state.round.dahanAttackRemaining,
    until: (state) => tutorialRoundRunning(state)
      && Number.isFinite(state.tutorial.stepMark)
      && state.round.elapsedSeconds >= state.tutorial.stepMark,
    anchor: () => tutorialAnchor("hud", "dahanTile")
  },
  {
    id: "track",
    when: (state) => tutorialRoundRunning(state) && state.round.wavesResolved >= 1,
    holdsClock: true,
    anchor: () => tutorialAnchor("panel", "trackPanel")
  },
  {
    /* Waits for a real cast. A Next button here would let the player finish the tutorial
     * without ever having found the bar, and the bar is the whole of what a round is played
     * through. The card points at it and the board's own dimming of illegal targets does the
     * targeting half.
     *
     * The step holds the clock, so no cooldown ticks down while it is up and the count of
     * abilities cooling can only rise - which makes "more than were cooling when this card
     * appeared" exactly "the player cast one". */
    id: "ability",
    when: (state) => tutorialRoundRunning(state)
      && state.round.wavesResolved >= 1
      && unlockedAbilityIds(state).length > 0,
    holdsClock: true,
    mark: coolingAbilityCount,
    until: (state) => Number.isFinite(state.tutorial.stepMark)
      && coolingAbilityCount(state) > state.tutorial.stepMark,
    anchor: () => tutorialAnchor("bar", "abilityBar")
  },

  /* ---------- The deferred beats (11-tutorial.md#the-deferred-beats) ----------
   *
   * Same registry, `when` predicates that may not come true for an hour. These are the layers
   * a first round cannot reach and that are more confusing than the fight is.
   *
   * None of them holds the clock. They arrive in the middle of a round the player is already
   * playing - or in a shop that has to stay able to start the next round - so they are
   * advisory: a card, a Next, and the game running on underneath.
   */
  {
    id: "round_lost",
    deferred: true,
    when: (state) => state.round.status === "ended",
    holdsClock: false,
    anchor: () => tutorialAnchor("panel", "shopPanel")
  },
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

// The ten, in order. Read by the card for its "step n of ten" line, and by normalizeState to
// seed a save that predates the tutorial - see the note there.
const TUTORIAL_FIRST_ROUND_STEP_IDS = TUTORIAL_STEPS
  .filter((step) => !step.deferred)
  .map((step) => step.id);

function tutorialStepById(stepId) {
  return TUTORIAL_STEPS.find((step) => step.id === stepId) || null;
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
    // The player pressed Skip. Distinct from having seen everything: it also silences every
    // deferred beat that has not fired yet.
    dismissed: false
  };
}

/* Loading one back.
 *
 * `hadKey` is the whole of the veteran-save answer (11-tutorial.md#open-decisions). A save
 * written before `state.tutorial` existed carries no key at all, and `normalizeState` would
 * otherwise merge the fresh default over it and teach the game to a player who has been
 * playing it for a week. So a keyless save with a finished round behind it starts with the ten
 * first-round steps already retired - and with the deferred beats still live, because a
 * veteran who has never seen Reclaim explained still benefits from that one.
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
    for (const stepId of TUTORIAL_FIRST_ROUND_STEP_IDS) seen[stepId] = true;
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

/* The step on screen, as a pure read: nothing here writes, because every countdown in the
 * game asks this question through tutorialHoldsClock and a getter the renderer calls sixty
 * times a minute must not be moving state underneath it. resolveTutorial does the writing.
 *
 * `currentStepId` outranks the registry scan, and that is the point of storing it: a step's
 * `when` may go false while the card explaining it is still on screen - step 7's held land can
 * lose its Dahan mid-sentence - and yanking the card away mid-read would be the worst possible
 * answer. Once pinned, a step stays until it is retired.
 */
function activeTutorialStep(state) {
  const progress = tutorialProgress(state);
  if (progress.dismissed) return null;

  const pinned = tutorialStepById(progress.currentStepId);
  if (pinned && !tutorialSeen(state, pinned.id) && tutorialPinHolds(state, pinned)) return pinned;

  for (const step of TUTORIAL_STEPS) {
    if (tutorialSeen(state, step.id)) continue;
    if (!step.when(state)) continue;
    return step;
  }
  return null;
}

/* Whether a pinned step keeps the screen once its own `when` has gone false underneath it.
 *
 * Taking a card away mid-sentence because the board moved is the worst possible answer, so the
 * default is that it stays. The one thing the pin does not survive is the round's own end -
 * see below.
 */
function tutorialPinHolds(state, step) {
  if (step.when(state)) return true;
  // A beat is advisory and outlives the moment it arrived in: `round_lost` must not vanish
  // unread because the next round started underneath it.
  if (step.deferred) return true;
  // A first-round step is about a round that is running. It rides out a board that moved under
  // it - step 7's held land can lose its Dahan mid-sentence - but not the round's own end: a
  // card explaining the fight has no business standing over a shop, and the two steps whose
  // only exit is the thing happening could never be retired there at all.
  return state.round.status === "running";
}

function retireTutorialStep(state, stepId) {
  const progress = tutorialProgress(state);
  progress.seenStepIds[stepId] = true;
  progress.currentStepId = null;
  progress.stepMark = null;
}

/* Called first thing in tick(), ahead of every early return that tick has: three of the ten
 * steps run behind a held wave gate, and all the holding ones run on a clock they have
 * themselves stopped, so a tutorial that only advanced on credited seconds would never
 * advance at all.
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

// Skip, which is on every card. It silences the deferred beats too: a player who does not want
// to be taught the first round does not want to be taught Reclaim either.
function dismissTutorial(state) {
  const progress = tutorialProgress(state);
  progress.dismissed = true;
  progress.currentStepId = null;
  progress.stepMark = null;
  return progress;
}

/* Replay, from the footer. It clears what has been seen and un-skips, and deliberately does
 * not start a round: the deferred beats will find their own triggers again, and the
 * first-round steps wait for the next round honestly rather than being handed one.
 */
function restartTutorial(state) {
  const progress = tutorialProgress(state);
  progress.seenStepIds = {};
  progress.currentStepId = null;
  progress.stepMark = null;
  progress.dismissed = false;
  return resolveTutorial(state);
}

/* The clock hold, and the whole of the engine change (11-tutorial.md#the-clock-hold).
 *
 * It goes ahead of the fast-forward maximum in effectiveGameSpeed, so a Presence-hurried
 * opening cannot run out from under a step. Gated on the round running for the same reason the
 * ten steps are: a hold in the shop would stop the seconds resolveAutoStartRound is credited
 * on, and a bought automation would look broken.
 */
function tutorialHoldsClock(state) {
  const step = activeTutorialStep(state);
  return Boolean(step && step.holdsClock) && state.round.status === "running";
}

/* ------------------------------------------------------------------ *
 * The card (11-tutorial.md#text)                                       *
 *                                                                      *
 * State to the words on screen, the same job engine/text.js does for    *
 * the legend - it lives here because a step's substitutions belong       *
 * beside the step that needs them. Every string is in i18n.js.           *
 * ------------------------------------------------------------------ */

function tutorialCard(state) {
  const step = activeTutorialStep(state);
  if (!step) return null;

  const t = locale(state);
  const strings = (t.tutorial && t.tutorial[step.id]) || {};
  const vars = step.vars ? step.vars(state) : null;
  const index = TUTORIAL_FIRST_ROUND_STEP_IDS.indexOf(step.id);

  return {
    id: step.id,
    title: template(strings.title, vars),
    body: template(strings.body, vars),
    anchor: step.anchor(state),
    holdsClock: tutorialHoldsClock(state),
    // A step whose completion predicate is the thing itself gets no Next button: the card
    // points at the control and waits for it. Anything else would let the player finish the
    // tutorial without ever having done the thing it is teaching.
    advancesOnClick: typeof step.until !== "function",
    // Where in the ten this is, for the card's own counter. Null for a deferred beat, which
    // arrives on its own and is not part of any sequence.
    stepNumber: index >= 0 ? index + 1 : null,
    stepTotal: index >= 0 ? TUTORIAL_FIRST_ROUND_STEP_IDS.length : null
  };
}
