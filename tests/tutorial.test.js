/* The tutorial - docs/spec/11-tutorial.md#acceptance-tests
 *
 * The machine is pure state, so all of it runs headless. What is being defended here is
 * mostly one property: the tutorial teaches the *real* first round, so it must be able to
 * stop that round dead and hand it back untouched - no wave resolved, no Blight gained, no
 * cooldown ticked - at every dial position including a fast-forwarded opening. */

(function () {
  const { engine, test, assert, assertEqual, assertClose, newGame, advance, clearBoard, setLand, grantPresence, handCards, memoryStorage } = typeof require === "function" ? require("./harness.js") : window.SpiritTests;

  const stepId = (state) => {
    const step = engine.activeTutorialStep(state);
    return step ? step.id : null;
  };

  // Every step up to and including `stopBefore`'s predecessor retired by hand, so a check
  // about one step does not have to play the nine in front of it. It writes the same field
  // the Next button writes, so a seeded step and a reached one are the same state.
  function skipTo(state, wantedId) {
    for (const id of engine.TUTORIAL_STEP_IDS) {
      if (id === wantedId) break;
      state.tutorial.seenStepIds[id] = true;
    }
    state.tutorial.currentStepId = null;
    state.tutorial.stepMark = null;
    return engine.resolveTutorial(state);
  }

  /* A board with something to teach on: a land the fight is clearly winning, and one the
   * Dahan are holding. Re-seeded rather than set once, because the steps that release the
   * clock let the Dahan strike clear the board out from under the steps that follow. */
  function seedTeachableBoard(state) {
    clearBoard(state);
    setLand(state, "5", { cities: 2 }, 3);
    setLand(state, "6", { explorers: 1 }, 4);
    return state;
  }

  /* --- The opening --------------------------------------------------- */

  test("tutorial: a fresh game opens on welcome, and claims no credit for the wave gate", () => {
    const { state } = newGame({ manualWaves: true });
    assertEqual(stepId(state), "welcome", "the first step");
    assert(engine.waveGateHeld(state), "the wave gate is what is holding the opening");
    assertEqual(engine.tutorialHoldsClock(state), false, "and the tutorial does not claim it");
    assertEqual(engine.effectiveGameSpeed(state), 1, "so the dial still reads its own speed");
  });

  test("tutorial: advancing the ten in order retires each id exactly once", () => {
    const ctx = newGame();
    const { state } = ctx;
    // Deep enough that the twenty released game seconds of the strike step cannot end it.
    state.round.blightThreshold = 500;
    const seen = [];

    let guard = 0;
    while (guard < 40) {
      guard += 1;
      seedTeachableBoard(state);
      const step = engine.resolveTutorial(state);
      if (!step || step.deferred) break;
      seen.push(step.id);

      // A step with a completion predicate is never retired by the button, so the board is
      // moved instead: a wave for `call_wave`, released time for `strike`, a cast for
      // `ability`.
      if (step.id === "call_wave") {
        advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
      } else if (step.id === "strike") {
        advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS + 1);
      } else if (step.id === "ability") {
        const abilityId = engine.unlockedAbilityIds(state)[0];
        engine.triggerAbility(state, abilityId);
        if (state.pendingAbilityTarget) {
          engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        }
        engine.resolveTutorial(state);
      } else {
        engine.advanceTutorial(state);
      }
    }

    assertEqual(seen.join(","), engine.TUTORIAL_FIRST_ROUND_STEP_IDS.join(","), "the ten, in order");
    assertEqual(new Set(seen).size, seen.length, "and none of them twice");
    for (const id of engine.TUTORIAL_FIRST_ROUND_STEP_IDS) {
      assert(engine.tutorialSeen(state, id), `${id} is retired`);
    }
  });

  /* --- The clock hold ------------------------------------------------ */

  test("tutorial: a holding step credits zero game seconds, at every dial position", () => {
    for (const speed of engine.availableGameSpeeds(newGame().state)) {
      const ctx = newGame();
      const { state } = ctx;
      advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
      seedTeachableBoard(state);
      skipTo(state, "continuous");
      engine.setGameSpeed(state, speed);

      const step = engine.activeTutorialStep(state);
      assertEqual(step.id, "continuous", `step at ${speed}x`);
      assertEqual(engine.tutorialHoldsClock(state), true, `the hold is on at ${speed}x`);
      assertEqual(engine.effectiveGameSpeed(state), 0, `and nothing runs at ${speed}x`);

      const before = state.round.elapsedSeconds;
      advance(ctx, engine.WAVE_INTERVAL_SECONDS * 3);
      assertEqual(state.round.elapsedSeconds, before, `no seconds credited at ${speed}x`);
    }
  });

  test("tutorial: the hold outranks a fast-forwarded opening", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    // Granted after the first wave rather than before it: at FAST_FORWARD_SPEED the twenty-one
    // real seconds above would buy fifty waves and the hurry would already be over.
    state.meta.bestWaveReached = 80;
    grantPresence(state, "presence_deep_water_comes", 1);
    seedTeachableBoard(state);
    skipTo(state, "continuous");

    assert(engine.fastForwardActive(state), "the opening is being hurried");
    assertEqual(engine.effectiveGameSpeed(state), 0, "and the hold wins anyway");

    const waves = state.round.wavesResolved;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS);
    assertEqual(state.round.wavesResolved, waves, "no hurried wave slips past the card");
  });

  test("tutorial: releasing the hold hands back the same board it froze", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 1);
    skipTo(state, "continuous");

    const before = {
      waves: state.round.wavesResolved,
      blight: state.round.blight,
      progress: state.round.blightProgress["5"],
      wave: state.round.waveTimerRemaining,
      dahan: state.round.dahanAttackRemaining,
      elapsed: state.round.elapsedSeconds
    };

    advance(ctx, engine.WAVE_INTERVAL_SECONDS * 2);

    assertEqual(state.round.wavesResolved, before.waves, "no wave resolved");
    assertEqual(state.round.blight, before.blight, "no Blight gained");
    assertEqual(state.round.blightProgress["5"], before.progress, "no fraction accrued");
    assertEqual(state.round.waveTimerRemaining, before.wave, "the wave timer is where it was");
    assertEqual(state.round.dahanAttackRemaining, before.dahan, "and so is the strike clock");
    assertEqual(state.round.elapsedSeconds, before.elapsed, "the round did not age");

    // And the moment it is released, the same round runs on from exactly there.
    engine.dismissTutorial(state);
    advance(ctx, 2);
    assert(state.round.blightProgress["5"] > before.progress, "the fight resumes where it stopped");
  });

  test("tutorial: the step that watches a countdown does not stop it", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    skipTo(state, "strike");

    assertEqual(stepId(state), "strike", "the strike step");
    assertEqual(engine.tutorialHoldsClock(state), false, "a frozen countdown teaches nothing");

    advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS + 1);
    assert(engine.tutorialSeen(state, "strike"), "and the wrap is what retires it");
  });

  /* --- Triggers rather than a script --------------------------------- */

  test("tutorial: a step whose when is false is skipped and stays available", () => {
    const ctx = newGame();
    const { state } = ctx;
    clearBoard(state);
    // Invaders with no Dahan anywhere: nothing is held, so step 7 has nothing to point at.
    setLand(state, "5", { cities: 1 }, 0);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "dahan");

    assert(engine.heldPressureLand(state) === null, "no land is held");
    assertEqual(stepId(state), "strike", "so the step after it is what appears");
    assertEqual(engine.tutorialSeen(state, "dahan"), false, "and the held-land step is not spent");

    // A land the Dahan can actually hold, and the step is waiting for exactly that.
    setLand(state, "5", { explorers: 1 }, 4);
    state.tutorial.seenStepIds.strike = true;
    state.tutorial.currentStepId = null;
    assertEqual(stepId(state), "dahan", "it fires on the first board that produces one");
  });

  test("tutorial: the first-round steps stand aside for the shop", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);
    skipTo(state, "continuous");
    assertEqual(stepId(state), "continuous", "a holding step is up while the round runs");
    state.round.blight = state.round.blightThreshold;
    engine.endRound(state);
    engine.resolveTutorial(state);

    assertEqual(stepId(state), "round_lost", "the beat that is about a lost round");
    assertEqual(engine.tutorialHoldsClock(state), false, "and nothing holds a shop's clock");
    assertEqual(engine.tutorialSeen(state, "continuous"), false, "the held step waits for a round");
  });

  test("tutorial: the deferred beats fire on their own triggers", () => {
    const ctx = newGame();
    const { state } = ctx;
    for (const id of engine.TUTORIAL_FIRST_ROUND_STEP_IDS) state.tutorial.seenStepIds[id] = true;
    state.tutorial.seenStepIds.round_lost = true;
    state.tutorial.seenStepIds.energy_dies = true;
    state.tutorial.currentStepId = null;

    assertEqual(stepId(state), null, "nothing is waiting on an empty hand");
    handCards(state, [engine.POWER_CARD_IDS[0]]);
    assertEqual(stepId(state), "first_card", "a card in hand is the trigger");
  });

  test("tutorial: Skip silences the deferred beats as well as the script", () => {
    const ctx = newGame();
    const { state } = ctx;
    engine.dismissTutorial(state);
    assertEqual(stepId(state), null, "nothing on screen");
    assertEqual(engine.tutorialHoldsClock(state), false, "and no hold");

    state.round.blight = state.round.blightThreshold;
    engine.endRound(state);
    engine.resolveTutorial(state);
    assertEqual(stepId(state), null, "a lost round teaches a dismissed player nothing");

    handCards(state, [engine.POWER_CARD_IDS[0]]);
    assertEqual(stepId(state), null, "and neither does a first card");
  });

  test("tutorial: Replay clears what was seen without starting a round", () => {
    const ctx = newGame();
    const { state } = ctx;
    engine.dismissTutorial(state);
    const waves = state.round.wavesResolved;

    engine.restartTutorial(state);
    assertEqual(engine.tutorialDismissed(state), false, "un-skipped");
    assertEqual(stepId(state), "welcome", "back at the first step");
    assertEqual(state.round.wavesResolved, waves, "and no round was started for it");
  });

  test("tutorial: a step stays pinned when its own when goes false underneath it", () => {
    const ctx = newGame();
    const { state } = ctx;
    clearBoard(state);
    setLand(state, "5", { explorers: 1 }, 4);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    clearBoard(state);
    setLand(state, "5", { explorers: 1 }, 4);
    skipTo(state, "dahan");
    assertEqual(stepId(state), "dahan", "the held-land step is up");

    // The Dahan it is about are killed while the card is still on screen.
    clearBoard(state);
    assertEqual(engine.heldPressureLand(state), null, "its when is false now");
    assertEqual(stepId(state), "dahan", "and the card is not yanked mid-sentence");
  });

  /* --- Text ---------------------------------------------------------- */

  test("tutorial: every step has a title and a body in both languages", () => {
    for (const language of ["de", "en"]) {
      const strings = engine.I18N[language].tutorial;
      assert(strings, `${language} has a tutorial group`);
      for (const id of engine.TUTORIAL_STEP_IDS) {
        const entry = strings[id];
        assert(entry && String(entry.title || "").trim().length > 0, `${language}.${id}.title`);
        assert(entry && String(entry.body || "").trim().length > 0, `${language}.${id}.body`);
      }
      for (const key of ["tutorialNext", "tutorialSkip", "tutorialReplay"]) {
        assert(String(engine.I18N[language][key] || "").trim().length > 0, `${language}.${key}`);
      }
    }
  });

  test("tutorial: the card names its land and its button rather than repeating them", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    skipTo(state, "call_wave");
    let card = engine.tutorialCard(state);
    assertEqual(card.id, "call_wave", "the call step");
    assert(card.body.includes(engine.I18N.de.startNextWaveBtn), "the button's own label");
    assertEqual(card.advancesOnClick, false, "and no Next button standing in for the press");
    assertEqual(card.stepNumber, 3, "third of the ten");
    assertEqual(card.stepTotal, engine.TUTORIAL_FIRST_ROUND_STEP_IDS.length, "of ten");

    engine.startNextWave(state);
    engine.resolveTutorial(state);
    skipTo(state, "continuous");
    card = engine.tutorialCard(state);
    assertEqual(card.anchor.kind, "land", "anchored on a land");
    assert(card.body.includes(engine.landName(state, card.anchor.id)), "and it names that land");
  });

  test("tutorial: every anchor names something, and never a selector", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    // A board that satisfies every step's `when`, so every anchor can be asked for.
    clearBoard(state);
    setLand(state, "5", { explorers: 1 }, 4);
    setLand(state, "6", { cities: 1 }, 0);

    for (const step of engine.TUTORIAL_STEPS) {
      const anchor = step.anchor(state);
      assert(anchor && typeof anchor.kind === "string", `${step.id} has an anchor kind`);
      assert(["board", "hud", "panel", "bar", "land"].includes(anchor.kind), `${step.id} kind is known`);
      assert(anchor.id !== null && anchor.id !== undefined, `${step.id} names something`);
      assert(!/[.#\[]/.test(String(anchor.id)), `${step.id} names no selector`);
    }
  });

  /* --- Persistence --------------------------------------------------- */

  test("tutorial: a save round-trips its progress intact", () => {
    const ctx = newGame();
    const { state } = ctx;
    engine.advanceTutorial(state);
    assertEqual(stepId(state), "pieces", "the second step");

    const storage = memoryStorage();
    engine.saveState(state, storage);
    const loaded = engine.loadState(storage);

    assertEqual(loaded.tutorial.seenStepIds.welcome, true, "the retired step");
    assertEqual(loaded.tutorial.currentStepId, "pieces", "and a reload resumes on the same card");
    assertEqual(stepId(loaded), "pieces", "which is what the machine answers too");
  });

  test("tutorial: a save with no tutorial key gets the agreed default", () => {
    const fresh = engine.normalizeState({ meta: { bestWaveReached: 0 } });
    assertEqual(stepId(fresh), "welcome", "a save that never finished a round is taught");

    const veteran = engine.normalizeState({ meta: { bestWaveReached: 40 } });
    for (const id of engine.TUTORIAL_FIRST_ROUND_STEP_IDS) {
      assert(engine.tutorialSeen(veteran, id), `${id} is already behind a veteran`);
    }
    assertEqual(engine.tutorialDismissed(veteran), false, "but the deferred beats still fire");
    veteran.round.status = "ended";
    assertEqual(stepId(veteran), "round_lost", "and one of them is waiting");
  });

  test("tutorial: an unknown step id in a save is dropped", () => {
    const state = engine.normalizeState({
      tutorial: { seenStepIds: { welcome: true, no_such_step: true }, currentStepId: "no_such_step" }
    });
    assertEqual(state.tutorial.seenStepIds.no_such_step, undefined, "the id is gone");
    assertEqual(state.tutorial.currentStepId, null, "and nothing is pinned to it");
    assertEqual(stepId(state), "pieces", "the next real step is what stands");
  });
})();
