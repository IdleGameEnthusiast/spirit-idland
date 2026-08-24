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

  test("tutorial: a fresh game opens in English on the language step", () => {
    const { state } = newGame({ manualWaves: true });
    assertEqual(state.ui.language, "en", "the game ships in English");
    assertEqual(stepId(state), "language", "and the first card is the toggle that changes it");
    assert(engine.waveGateHeld(state), "the wave gate is what is holding the opening");
    assertEqual(engine.tutorialHoldsClock(state), false, "and the tutorial does not claim it");
    assertEqual(engine.effectiveGameSpeed(state), 1, "so the dial still reads its own speed");

    const card = engine.tutorialCard(state);
    assertEqual(card.allows.join(","), "languageToggleBtn", "the one control it leaves live");
    assert(card.body.includes(engine.I18N.en.langToggle), "and it names that button");

    // Pressing it is what the card is for, and the card is rewritten by it rather than lost.
    state.ui.language = "de";
    assertEqual(stepId(state), "language", "the step is unmoved");
    assertEqual(engine.tutorialCard(state).title, engine.I18N.de.tutorial.language.title, "in German now");
  });

  test("tutorial: advancing the script in order retires each id exactly once", () => {
    const ctx = newGame();
    const { state } = ctx;
    // Deep enough that the twenty released game seconds of the strike step cannot end it.
    state.round.blightThreshold = 500;
    const seen = [];

    let guard = 0;
    while (guard < 60) {
      guard += 1;
      if (state.round.status === "running") seedTeachableBoard(state);
      const step = engine.resolveTutorial(state);
      if (!step || step.deferred) break;
      seen.push(step.id);

      // A step with a completion predicate is never retired by the button, so the board is
      // moved instead: a wave for `call_wave`, released time for `strike`, a cast for
      // `ability`, a round start for `next_round`.
      if (step.id === "call_wave") {
        advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
      } else if (step.id === "strike_ready") {
        engine.releaseTutorialHold(state);
      } else if (step.id === "strike") {
        advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS + 1);
      } else if (step.id === "ability") {
        const abilityId = engine.unlockedAbilityIds(state)[0];
        engine.triggerAbility(state, abilityId);
        if (state.pendingAbilityTarget) {
          engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        }
        engine.resolveTutorial(state);
      } else if (step.id === "push") {
        // The last of the round phase. What follows it is the shop's three, and the only way
        // to them is the way the player takes: losing the round.
        engine.advanceTutorial(state);
        state.round.blight = state.round.blightThreshold;
        engine.endRound(state);
        engine.resolveTutorial(state);
      } else if (step.id === "next_round") {
        engine.startNextRound(state);
        engine.resolveTutorial(state);
      } else {
        engine.advanceTutorial(state);
      }
    }

    assertEqual(seen.join(","), engine.TUTORIAL_SCRIPT_STEP_IDS.join(","), "the script, in order");
    assertEqual(new Set(seen).size, seen.length, "and none of them twice");
    for (const id of engine.TUTORIAL_SCRIPT_STEP_IDS) {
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
    // Dahan standing on invaders, which is what the step waits for: a wrap over an island
    // where nothing can be struck is the case it is written to skip.
    seedTeachableBoard(state);
    skipTo(state, "strike");

    assertEqual(stepId(state), "strike", "the strike step");
    assertEqual(engine.tutorialHoldsClock(state), false, "a frozen countdown teaches nothing");

    advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS + 1);
    assert(engine.tutorialSeen(state, "strike"), "and the wrap is what retires it");
  });

  /* The card in front of it, and the reason it exists: everything before the countdown holds
   * time still, so without a deliberate hand-over the swing is released onto whatever was left
   * of the axe bar - which can be two seconds of it. */
  test("tutorial: the countdown is handed back to the player before it runs", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);
    skipTo(state, "strike_ready");

    assertEqual(stepId(state), "strike_ready", "the card before the countdown");
    assertEqual(engine.tutorialHoldsClock(state), true, "and it stops the clock");
    assertEqual(engine.tutorialCard(state).allows.join(","), "speedGroup", "the dial is what it offers");
    assertEqual(engine.tutorialCard(state).advancesOnClick, false, "no Next stands in for the press");

    const before = state.round.dahanAttackRemaining;
    advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS);
    assertEqual(state.round.dahanAttackRemaining, before, "no part of the countdown is spent");

    // 0x is the clock staying stopped, so ui.js never offers it as a release - the engine
    // would not know the difference, which is why that refusal lives in the caller.
    engine.setGameSpeed(state, 1);
    assertEqual(engine.releaseTutorialHold(state), true, "a running speed hands it over");
    assertEqual(stepId(state), "strike", "and the countdown card takes over");
    assertEqual(engine.tutorialHoldsClock(state), false, "with time running again");
    assertEqual(state.tutorial.stepReleased, false, "the flag went with the step it belonged to");
    assertEqual(state.round.dahanAttackRemaining, before, "on a bar that was never spent");

    assertEqual(engine.releaseTutorialHold(state), false, "no other step can be pressed away");
  });

  /* The deadlock the cast step could reach: a bar where everything is cooling, under a card
   * that only retires on a fresh cast and a hold that stops the cooldowns running out. */
  test("tutorial: the cast step waits for a bar it can actually be answered from", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);

    // Every unlocked ability spent, which is the state a player who found the bar early is in.
    for (const abilityId of engine.unlockedAbilityIds(state)) {
      state.abilities[abilityId].cooldownRemaining = engine.abilityCooldownSeconds(state, abilityId);
    }
    skipTo(state, "ability");

    assertEqual(engine.castableAbilityId(state), null, "nothing in the bar can be cast");
    assertEqual(stepId(state), null, "so the card does not pin");
    assertEqual(engine.tutorialHoldsClock(state), false, "and nothing stops the cooldowns running out");
    assertEqual(engine.tutorialSeen(state, "kit"), false, "the steps behind it wait too");

    advance(ctx, 60);
    seedTeachableBoard(state);
    assertEqual(stepId(state), "ability", "and it speaks once the bar can answer it");
    assertEqual(engine.tutorialHoldsClock(state), true, "holding the clock again");
  });

  /* What a wait looks like from the player's side. It used to look like nothing at all: no
   * card, no gate, and - with the shipped manual gate - an island standing still behind a
   * button they had not been told to press again. */
  test("tutorial: a held queue says so, and names the one thing that moves the board", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    engine.startNextWave(state);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    engine.startNextWave(state);
    // Invaders with no Dahan anywhere: nothing to defend, so the defence card has nothing to
    // point at and the queue stops behind it.
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "dahan");

    assertEqual(stepId(state), null, "no step is pinned");
    assertEqual(engine.tutorialWaitingOn(state).id, "dahan", "but one is holding the queue");

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "waiting", "and the wait has a card of its own");
    assertEqual(card.title, engine.I18N.en.tutorial.waiting.title, "with its own words");
    assertEqual(card.gated, true, "the page still belongs to the tutorial");
    assert(card.allows.includes("startNextWaveBtn"), "the wave is what moves the board on");
    assertEqual(card.allows.includes("abilityBar"), false, "and the bar stays shut until its own step");
    assertEqual(card.holdsClock, false, "a wait cannot hold the clock it is waiting on");
    assertEqual(card.advancesOnClick, false, "nor be clicked past");
    assertEqual(card.stepNumber, null, "it is not a step and takes no number in the count");

    // The board it was waiting for, and the card is gone the moment it arrives.
    setLand(state, "5", { explorers: 1 }, 4);
    assertEqual(engine.tutorialCard(state).id, "dahan", "the step it was holding for");
    assertEqual(engine.tutorialWaitingOn(state), null, "and nothing is waiting any more");
  });

  /* --- Triggers, and a script that only runs forwards ---------------- */

  /* A wave that seeds nothing reachable is a real opening, and it leaves the fight's first
   * cards with nothing to point at. They wait for the board rather than being passed: the
   * alternative is a player being handed step 9 having never been shown step 4. */
  test("tutorial: a step whose subject has not arrived holds the queue behind it", () => {
    const ctx = newGame();
    const { state } = ctx;
    clearBoard(state);
    // Invaders with no Dahan anywhere: nothing to defend, and nothing for a strike to land on.
    setLand(state, "5", { cities: 1 }, 0);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "dahan");

    assert(engine.defendedPressureLand(state) === null, "no land has Dahan under attack");
    assertEqual(stepId(state), null, "so no step is pinned");
    assertEqual(engine.tutorialWaitingOn(state).id, "dahan", "the step itself is what holds the queue");
    assertEqual(engine.tutorialSeen(state, "track"), false, "and the step behind it did not run ahead");
    assertEqual(engine.tutorialHoldsClock(state), false, "a waiting step holds no clock");

    // The board the card was waiting for.
    setLand(state, "5", { explorers: 1 }, 4);
    assertEqual(stepId(state), "dahan", "and it speaks the moment the board can carry it");
  });

  /* The bug this rule was written for: a card from the middle of the fight arriving after the
   * tutorial had visibly finished, because its own moment never came. */
  test("tutorial: a step the script has moved past never comes back", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);

    // The defence step never got to speak, and the script ran on to the end of the fight.
    skipTo(state, "track");
    state.tutorial.seenStepIds.dahan = false;
    assertEqual(engine.tutorialSeen(state, "dahan"), false, "it was never retired");
    for (let i = 0; i < 8 && engine.activeTutorialStep(state); i += 1) engine.advanceTutorial(state);

    // And now a board that would have satisfied it all along.
    seedTeachableBoard(state);
    assert(engine.defendedPressureLand(state) !== null, "its when is true again");
    assertEqual(engine.resolveTutorial(state), null, "the fight is behind the player");
    assertEqual(stepId(state), null, "and nothing from the middle of it comes back");
  });

  test("tutorial: a round ending early does not spend the fight's remaining steps", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);
    skipTo(state, "continuous");
    assertEqual(stepId(state), "continuous", "a holding step is up while the round runs");
    state.round.blight = state.round.blightThreshold;
    engine.endRound(state);
    engine.resolveTutorial(state);

    assertEqual(stepId(state), "round_lost", "the shop phase takes over");
    assertEqual(engine.tutorialHoldsClock(state), false, "and nothing holds a shop's clock");
    assertEqual(engine.tutorialSeen(state, "continuous"), false, "the held step waits for a round");
    assertEqual(engine.tutorialSeen(state, "ability"), false, "and so does every step behind it");
  });

  test("tutorial: the shop phase closes the loop on the round starting", () => {
    const ctx = newGame();
    const { state } = ctx;
    skipTo(state, "next_round");
    assertEqual(stepId(state), null, "nothing from the shop speaks while the round runs");
    assertEqual(engine.tutorialCard(state), null, "and no wait is being held either");

    state.round.blight = state.round.blightThreshold;
    engine.endRound(state);
    engine.resolveTutorial(state);
    const card = engine.tutorialCard(state);
    assertEqual(card.id, "next_round", "the last step of the script");
    assertEqual(card.advancesOnClick, false, "and the button is the lesson, not a Next");
    assert(card.body.includes(engine.I18N.en.startNextRoundBtn), "it names that button");

    engine.startNextRound(state);
    engine.resolveTutorial(state);
    assert(engine.tutorialSeen(state, "next_round"), "starting the round is what retires it");
  });

  test("tutorial: the deferred beats fire on their own triggers", () => {
    const ctx = newGame();
    const { state } = ctx;
    for (const id of engine.TUTORIAL_SCRIPT_STEP_IDS) state.tutorial.seenStepIds[id] = true;
    state.tutorial.seenStepIds.energy_dies = true;
    state.tutorial.currentStepId = null;

    assertEqual(stepId(state), null, "nothing is waiting on an empty hand");
    handCards(state, [engine.POWER_CARD_IDS[0]]);
    assertEqual(stepId(state), "first_card", "a card in hand is the trigger");
  });

  /* The one end-to-end check: the shipped first round, played the way it ships - the wave gate
   * on manual, a click on every card that has a Next and the game played on every card that
   * does not. What it is defending is that no card of the fight goes missing on a real board.
   *
   * It matters because the opening board does not co-operate. The Dahan clear the landing
   * party during the first countdown, and wave 1's Discover can find every one of its lands
   * unreachable - so the fight's first card genuinely has nothing to point at for a while.
   * `waits` is what turns that into a pause rather than into four skipped lessons. */
  test("tutorial: the shipped first round reaches the end of the fight with every card shown", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    // Deep enough that the round cannot end before the fight's cards have all been read.
    state.round.blightThreshold = 500;
    const seen = [];

    let guard = 0;
    while (guard < 600) {
      guard += 1;
      const step = engine.resolveTutorial(state);
      if (step && seen[seen.length - 1] !== step.id) seen.push(step.id);
      if (step && step.id === "push") break;

      // The one card whose exit is a press on the speed dial rather than on the board.
      if (step && step.id === "strike_ready") {
        engine.releaseTutorialHold(state);
        continue;
      }
      if (step && step.id === "ability") {
        const abilityId = engine.unlockedAbilityIds(state)[0];
        engine.triggerAbility(state, abilityId);
        if (state.pendingAbilityTarget) {
          engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        }
        continue;
      }
      // A card with a Next button is read and dismissed; anything else - a card waiting on the
      // player, or no card at all - is the round being played.
      if (step && typeof step.until !== "function") {
        engine.advanceTutorial(state);
        continue;
      }
      if (state.round.awaitingWave) engine.startNextWave(state);
      advance(ctx, 1);
    }

    assertEqual(
      seen.join(","),
      engine.TUTORIAL_SCRIPT_STEP_IDS.slice(0, engine.TUTORIAL_SCRIPT_STEP_IDS.indexOf("push") + 1).join(","),
      "every card of the fight, in order and none missing"
    );
    assert(state.round.status === "running", "and the round is still the first one");
  });

  /* --- The gate ------------------------------------------------------ */

  test("tutorial: a script card names what stays clickable, and a beat gates nothing", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;

    skipTo(state, "welcome");
    let card = engine.tutorialCard(state);
    assertEqual(card.id, "welcome", "the step about the island");
    assertEqual(card.gated, true, "the page belongs to the card");
    assertEqual(card.allows.length, 0, "and the wave cannot be called out from under it");

    skipTo(state, "call_wave");
    card = engine.tutorialCard(state);
    assertEqual(card.allows.join(","), "startNextWaveBtn", "the one control the step is about");

    // The cast step needs a wave behind it, which is the one thing the gate above forbids -
    // so it is reached the way the player reaches it, by calling that wave.
    // With the gate on manual that is two presses: the first starts the countdown, the
    // second resolves the wave it has run out.
    engine.startNextWave(state);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    engine.startNextWave(state);
    seedTeachableBoard(state);
    skipTo(state, "ability");
    card = engine.tutorialCard(state);
    assertEqual(card.id, "ability", "the cast step");
    assertEqual(card.allows.join(","), "abilityBar,lands", "a cast is the bar and then a land");

    // A beat arrives over a round already being played and takes none of it hostage.
    for (const id of engine.TUTORIAL_SCRIPT_STEP_IDS) state.tutorial.seenStepIds[id] = true;
    state.tutorial.currentStepId = null;
    handCards(state, [engine.POWER_CARD_IDS[0]]);
    card = engine.tutorialCard(state);
    assertEqual(card.id, "first_card", "a beat");
    assertEqual(card.gated, false, "which gates nothing");
    assertEqual(card.allows.length, 0, "and so needs no allowances");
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
    assertEqual(stepId(state), "language", "back at the first step");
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
    assertEqual(stepId(state), "dahan", "the defence step is up");

    // The Dahan it is about are killed while the card is still on screen.
    clearBoard(state);
    assertEqual(engine.defendedPressureLand(state), null, "its when is false now");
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
      // Not a step and not in the registry, so it has to be named here or it goes untested:
      // the card the machine shows while a step is waiting for the board. See tutorialCard.
      const waiting = strings.waiting;
      assert(waiting && String(waiting.title || "").trim().length > 0, `${language}.waiting.title`);
      assert(waiting && String(waiting.body || "").trim().length > 0, `${language}.waiting.body`);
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
    assert(card.body.includes(engine.I18N.en.startNextWaveBtn), "the button's own label");
    assertEqual(card.advancesOnClick, false, "and no Next button standing in for the press");
    assertEqual(card.stepNumber, engine.TUTORIAL_SCRIPT_STEP_IDS.indexOf("call_wave") + 1, "its place in the script");
    assertEqual(card.stepTotal, engine.TUTORIAL_SCRIPT_STEP_IDS.length, "of however many it holds");

    // Two presses, because the gate is on manual: the first starts the countdown and the
    // second resolves the wave it has run out.
    engine.startNextWave(state);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    engine.startNextWave(state);
    seedTeachableBoard(state);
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
      assert(["board", "hud", "panel", "bar", "control", "land", "ability"].includes(anchor.kind), `${step.id} kind is known`);
      assert(anchor.id !== null && anchor.id !== undefined, `${step.id} names something`);
      assert(!/[.#\[]/.test(String(anchor.id)), `${step.id} names no selector`);

      // The allowances go through the same table the anchors do, so they answer to the same
      // rule: a name, never a selector.
      for (const name of engine.tutorialStepAllows(step)) {
        assert(!/[.#\[]/.test(String(name)), `${step.id} allows no selector`);
      }
    }
  });

  /* --- Persistence --------------------------------------------------- */

  test("tutorial: a save round-trips its progress intact", () => {
    const ctx = newGame();
    const { state } = ctx;
    engine.advanceTutorial(state);
    engine.advanceTutorial(state);
    assertEqual(stepId(state), "pieces", "the third step");

    const storage = memoryStorage();
    engine.saveState(state, storage);
    const loaded = engine.loadState(storage);

    assertEqual(loaded.tutorial.seenStepIds.welcome, true, "the retired step");
    assertEqual(loaded.tutorial.currentStepId, "pieces", "and a reload resumes on the same card");
    assertEqual(stepId(loaded), "pieces", "which is what the machine answers too");
  });

  test("tutorial: a save with no tutorial key gets the agreed default", () => {
    const fresh = engine.normalizeState({ meta: { bestWaveReached: 0 } });
    assertEqual(stepId(fresh), "language", "a save that never finished a round is taught");

    const veteran = engine.normalizeState({ meta: { bestWaveReached: 40 } });
    for (const id of engine.TUTORIAL_SCRIPT_STEP_IDS) {
      assert(engine.tutorialSeen(veteran, id), `${id} is already behind a veteran`);
    }
    assertEqual(engine.tutorialDismissed(veteran), false, "but the deferred beats still fire");
    handCards(veteran, [engine.POWER_CARD_IDS[0]]);
    assertEqual(stepId(veteran), "first_card", "and one of them is waiting");
  });

  test("tutorial: an unknown step id in a save is dropped", () => {
    const state = engine.normalizeState({
      tutorial: { seenStepIds: { language: true, welcome: true, no_such_step: true }, currentStepId: "no_such_step" }
    });
    assertEqual(state.tutorial.seenStepIds.no_such_step, undefined, "the id is gone");
    assertEqual(state.tutorial.currentStepId, null, "and nothing is pinned to it");
    assertEqual(stepId(state), "pieces", "the next real step is what stands");
  });
})();
