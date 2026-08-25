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

  /* The setting the first card asks the player to choose, and the twenty-one cards after it
   * that used to take the choice away again. A player who takes step 1 at its word, reads three
   * cards in German and decides they wanted English after all had no way back until the
   * tutorial was over. */
  test("tutorial: the language toggle is live under every card", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);

    for (const step of engine.TUTORIAL_STEPS) {
      const allows = engine.tutorialStepAllows(step);
      // A card that gates nothing names nothing: everything is live under it, the toggle with it.
      if (!engine.tutorialStepGates(step)) {
        assertEqual(allows.length, 0, `${step.id} gates nothing and so allows nothing`);
        continue;
      }
      assert(allows.includes("languageToggleBtn"), `${step.id} leaves the toggle live`);
      assertEqual(
        allows.filter((name) => name === "languageToggleBtn").length,
        1,
        `${step.id} names it once`
      );
    }

    // The wait is not a step and would go untested with the registry alone.
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "dahan");
    const card = engine.tutorialCard(state);
    assertEqual(card.id, "waiting", "the card the machine shows while a step waits");
    assert(card.allows.includes("languageToggleBtn"), "leaves the toggle live too");

    // And pressing it under a card that is not about it rewrites that card where it stands.
    seedTeachableBoard(state);
    const before = engine.tutorialCard(state);
    state.ui.language = "de";
    const after = engine.tutorialCard(state);
    assertEqual(after.id, before.id, "the step is unmoved by the press");
    assertEqual(after.title, engine.I18N.de.tutorial[after.id].title, "and is read in German from here");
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
        if (state.round.awaitingWave) engine.startNextWave(state);
        advance(ctx, 1);
      } else if (step.id === "pause") {
        // The card asks for 0x and then keeps talking, so the press only arms its Next - the
        // player who presses it is the case worth walking, and the grace pause is the other
        // exit, proved on its own below.
        engine.setGameSpeed(state, 0);
        engine.advanceTutorial(state);
      } else if (step.id === "strike") {
        // One card in two halves: the dial hands the clock back, and then the wrap retires it.
        engine.setGameSpeed(state, 1);
        engine.releaseTutorialHold(state);
        advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS + 1);
      } else if (step.id === "ability") {
        // The one the card names, not simply the first in the bar - see castableAbilityId.
        const abilityId = engine.castableAbilityId(state);
        engine.triggerAbility(state, abilityId);
        if (state.pendingAbilityTarget) {
          engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        }
        engine.resolveTutorial(state);
      } else if (step.id === "push") {
        // The card asks for the push itself, and nothing else in the bar answers for it.
        const abilityId = engine.castablePushAbilityId(state);
        engine.triggerAbility(state, abilityId);
        engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        engine.resolveTutorial(state);
      } else if (step.id === "play_on") {
        // The last of the round phase, and the card that says so. What follows it is the
        // shop's three, and the only way to them is the way the player takes: losing.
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

  /* The countdown card, in the two halves it is read in: everything before it holds time still,
   * so without a deliberate hand-over the swing would be watched on whatever was left of the
   * axe bar - which can be two seconds of it. So the card stops the clock, asks for it back on
   * the dial, and only then watches the bar it has been describing. */
  test("tutorial: the countdown is handed back to the player before it runs", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    // Dahan standing on invaders, which is what the step waits for: a wrap over an island
    // where nothing can be struck is the case it is written to skip.
    seedTeachableBoard(state);
    skipTo(state, "strike");

    assertEqual(stepId(state), "strike", "the strike step");
    assertEqual(engine.tutorialHoldsClock(state), true, "which opens with the clock stopped");
    assertEqual(engine.gameSpeed(state), 0, "and the dial saying so");
    assertEqual(engine.tutorialCard(state).allows.join(","), "speedGroup,languageToggleBtn", "the dial is what it offers");
    assertEqual(engine.tutorialCard(state).advancesOnClick, false, "no Next stands in for the press");
    assertEqual(engine.tutorialCard(state).anchor.id, "speedGroup", "and it points at the dial first");

    const before = state.round.dahanAttackRemaining;
    advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS);
    assertEqual(state.round.dahanAttackRemaining, before, "no part of the countdown is spent");

    // 0x is the clock staying stopped, so ui.js never offers it as a release - the engine
    // would not know the difference, which is why that refusal lives in the caller.
    engine.setGameSpeed(state, 1);
    assertEqual(engine.releaseTutorialHold(state), true, "a running speed hands it over");
    assertEqual(stepId(state), "strike", "the same card, its second half");
    assertEqual(engine.tutorialHoldsClock(state), false, "with time running again");
    assertEqual(engine.gameSpeed(state), 1, "on the speed the player just chose");
    assertEqual(engine.tutorialCard(state).anchor.id, "dahanTile", "and it points at the axe bar now");
    assertEqual(state.round.dahanAttackRemaining, before, "on a bar that was never spent");

    advance(ctx, engine.DAHAN_ATTACK_INTERVAL_SECONDS + 1);
    assert(engine.tutorialSeen(state, "strike"), "and the wrap is what retires it");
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

  /* The deadlock the wait's three bodies were written for, played rather than seeded.
   *
   * `pause` asks for 0x and the player gives it. That press is theirs, so `clearTutorialDialPark`
   * writes off the dial the tutorial had borrowed - and the wait that follows on a board with
   * nothing to teach on used to point at a wave button that a stopped clock never arms. Card,
   * gate and island all standing still, with nothing live on screen able to start any of them.
   */
  test("tutorial: a wait under a stopped clock points at the dial, not at the wave", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    engine.startNextWave(state);
    advance(ctx, 3);
    // The player's own press, exactly as the pause card asks for it - and setGameSpeed is the
    // player's door, so it writes off the dial the tutorial had borrowed on the way through.
    engine.setGameSpeed(state, 0);
    // A board with invaders and no Dahan: nothing for the defence card to point at.
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "dahan");

    assertEqual(engine.gameSpeed(state), 0, "the clock is down where the player left it");
    assertEqual(engine.waveGateHeld(state), false, "and no gate is holding, so no button is armed");
    const before = state.round.elapsedSeconds;

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "waiting", "the wait is what is on screen");
    assertEqual(card.body, engine.I18N.en.tutorial.waiting.bodyPaused, "and it says which thing is in the way");
    assert(card.allows.includes("speedGroup"), "the dial is live, or nothing on screen moves the board");
    assertEqual(card.anchor.id, "speedGroup", "and the ring is round the control that does");

    // And the control the card used to point at is the dead end it was: with no gate holding,
    // the wave button refuses, and at 0x no clock will ever arm it.
    assertEqual(engine.startNextWave(state), false, "the wave button does nothing here");
    assertEqual(state.round.elapsedSeconds, before, "and time does not move on its own at 0x");

    // The dial does, which is the whole point: it is enough on its own to reach the board the
    // card is waiting for.
    engine.setGameSpeed(state, 1);
    advance(ctx, 2);
    assert(state.round.elapsedSeconds > before, "the clock ran again");
    setLand(state, "5", { cities: 1 }, 4);
    advance(ctx, 1);
    assertEqual(stepId(state), "dahan", "and the card the wait was holding for finally speaks");
  });

  /* The other two, on the same wait: a gate holding, and a round already running. */
  test("tutorial: a wait names the wave only while the gate is holding", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    engine.startNextWave(state);
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "dahan");

    assertEqual(engine.waveGateHeld(state), true, "the wave came due and nothing resolved it");
    let card = engine.tutorialCard(state);
    assert(card.body.startsWith(engine.I18N.en.tutorial.waiting.bodyWave.split("{")[0]), "so the card asks for the press");
    assert(card.body.includes(engine.I18N.en.startNextWaveBtn), "by the button's own label");
    assertEqual(card.body.includes("{button}"), false, "with the label substituted, not written out");
    assertEqual(card.anchor.id, "startNextWaveBtn", "and rings it");

    // Pressed, and the board is running again with nothing left to press.
    engine.startNextWave(state);
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    card = engine.tutorialCard(state);
    assertEqual(engine.waveGateHeld(state), false, "no gate now");
    assertEqual(card.body, engine.I18N.en.tutorial.waiting.body, "so the card asks for nothing but patience");
    assertEqual(card.anchor.id, "island", "and points at what it is asking them to watch");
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
    assertEqual(engine.tutorialSeen(state, "ability"), false, "and the step behind it did not run ahead");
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
    // `play_on` rather than a card of the fight proper, because every card between the two
    // waits for something done on the board, and none of them is what this is about.
    skipTo(state, "play_on");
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

  /* The card the tutorial ends on. It used to arrive right after "21 of 21" with no number at
   * all and a Next that led nowhere, which reads as the script having lost its place rather
   * than having finished. */
  test("tutorial: the closing beat carries the last number and says Finish", () => {
    const ctx = newGame();
    const { state } = ctx;
    for (const id of engine.TUTORIAL_SCRIPT_STEP_IDS) state.tutorial.seenStepIds[id] = true;
    state.tutorial.currentStepId = null;
    state.round.number = 2;
    engine.resolveTutorial(state);

    const ids = engine.TUTORIAL_COUNTED_STEP_IDS;
    assertEqual(ids[ids.length - 1], "energy_dies", "the counted sequence ends on it");
    assertEqual(ids.length, engine.TUTORIAL_SCRIPT_STEP_IDS.length + 1, "the script plus the one beat");

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "energy_dies", "and it is what the second round opens with");
    assertEqual(card.stepNumber, ids.length, "carrying the last number");
    assertEqual(card.stepTotal, ids.length, "of the count it closes");
    assertEqual(card.advancesOnClick, true, "it is read and dismissed");
    assertEqual(card.nextLabel, engine.I18N.en.tutorialFinish, "on a button that says so");

    // The other two are footnotes with more of the game still ahead of them.
    engine.advanceTutorial(state);
    handCards(state, [engine.POWER_CARD_IDS[0]]);
    const beat = engine.tutorialCard(state);
    assertEqual(beat.id, "first_card", "a beat that may never be dealt");
    assertEqual(beat.stepNumber, null, "takes no number");
    assertEqual(beat.nextLabel, engine.I18N.en.tutorialNext, "and keeps its Next");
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
      if (step && step.id === "play_on") break;

      // The one card whose first half is answered on the speed dial rather than on the board.
      // Its second half is the board again, so this only ever fires once.
      if (step && step.id === "strike" && !state.tutorial.stepReleased) {
        engine.setGameSpeed(state, 1);
        engine.releaseTutorialHold(state);
        continue;
      }
      if (step && step.id === "ability") {
        const abilityId = engine.castableAbilityId(state);
        engine.triggerAbility(state, abilityId);
        if (state.pendingAbilityTarget) {
          engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        }
        continue;
      }
      // The push, where there is one to make. Where there is not, the card has handed the
      // clock back and the answer is the same as any other card's: play the round on until
      // the board has something the water can carry.
      if (step && step.id === "push" && engine.castablePushAbilityId(state) !== null) {
        const abilityId = engine.castablePushAbilityId(state);
        engine.triggerAbility(state, abilityId);
        engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        continue;
      }
      // A card with a Next button is read and dismissed; anything else - a card waiting on the
      // player, a Next not armed yet, or no card at all - is the round being played. `pause` is
      // the armed-later case, and playing on is exactly how it is answered: with the grace left
      // on the countdown it stops the island itself.
      const live = engine.tutorialCard(state);
      if (step && typeof step.until !== "function" && live.canAdvance) {
        engine.advanceTutorial(state);
        continue;
      }
      // The wave button only where the card in front of the player leaves it live. Pressed
      // unconditionally, the walk proves something no player could have done - and this is the
      // exact line that hid the cooldown card handing the clock back onto a shut gate.
      if (state.round.awaitingWave && (!live || live.allows.includes("startNextWaveBtn"))) {
        engine.startNextWave(state);
      }
      advance(ctx, 1);
    }

    assertEqual(
      seen.join(","),
      engine.TUTORIAL_SCRIPT_STEP_IDS.slice(0, engine.TUTORIAL_SCRIPT_STEP_IDS.indexOf("play_on") + 1).join(","),
      "every card of the fight, in order and none missing"
    );
    assert(state.round.status === "running", "and the round is still the first one");
  });

  /* The same round, played by the player the pause card actually asks for: the one who presses
   * 0x rather than letting the grace do it for them.
   *
   * That press is the difference between the two walks. The grace path parks the dial and hands
   * it back the moment nothing is holding; a press of the player's own is written off instead
   * (see `clearTutorialDialPark`), so the island is still standing at 0x when the fight's first
   * card finds nothing to point at. Every card of the fight has to be reachable from there, and
   * for a while none of them was: the wait pointed at a wave button a stopped clock never arms.
   *
   * The walk answers whatever card is on screen the way the card asks to be answered, and never
   * touches a control the card has not left live - which is what makes it a proof that the way
   * out is on screen rather than a proof that the engine can be driven from a test. */
  test("tutorial: a player who presses 0x themselves still reaches the end of the fight", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    state.round.blightThreshold = 500;
    const seen = [];

    /* A deadlock is not a wrong card, it is no card ever changing again - so the walk watches
     * for one directly rather than falling out of its own guard and failing on the tally.
     * Anything the player could have done is a change to one of these three. */
    let stall = 0;
    let mark = "";

    let guard = 0;
    while (guard < 600) {
      guard += 1;
      const step = engine.resolveTutorial(state);
      if (step && seen[seen.length - 1] !== step.id) seen.push(step.id);
      if (step && step.id === "play_on") break;

      const card = engine.tutorialCard(state);
      const now = `${card ? card.id : ""}|${card ? card.body : ""}|${state.round.elapsedSeconds}|${state.round.wavesResolved}`;
      stall = now === mark ? stall + 1 : 0;
      mark = now;
      assert(stall < 40, `the board is stuck with nothing on screen able to move it: ${card ? card.id : "no card"}`);
      // No card at all is the round being played between beats.
      if (!card) {
        if (state.round.awaitingWave) engine.startNextWave(state);
        advance(ctx, 1);
        continue;
      }

      // The wait, answered off the card itself: whichever control it rings is the one pressed,
      // and it must be one the card left live or the player could not have pressed it either.
      if (card.id === "waiting") {
        assert(card.allows.includes(card.anchor.id) || card.anchor.id === "island", "it rings something it allows");
        if (card.anchor.id === "startNextWaveBtn") engine.startNextWave(state);
        else if (card.anchor.id === "speedGroup") engine.setGameSpeed(state, 1);
        advance(ctx, 1);
        continue;
      }

      if (step.id === "pause" && engine.gameSpeed(state) !== 0) {
        // The press the card asks for, made by hand rather than waited out. Afterwards the card
        // is still up and asking for Next, which the branch below is what answers.
        assertEqual(card.body, engine.I18N.en.tutorial.pause.body, "the card asks for the dial first");
        engine.setGameSpeed(state, 0);
        assert(engine.tutorialCard(state).body !== card.body, "and stops asking once the press is made");
        continue;
      }
      if (step.id === "strike" && !state.tutorial.stepReleased) {
        engine.setGameSpeed(state, 1);
        engine.releaseTutorialHold(state);
        continue;
      }
      if (step.id === "ability") {
        const abilityId = engine.castableAbilityId(state);
        engine.triggerAbility(state, abilityId);
        if (state.pendingAbilityTarget) {
          engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        }
        continue;
      }
      if (step.id === "push" && engine.castablePushAbilityId(state) !== null) {
        const abilityId = engine.castablePushAbilityId(state);
        engine.triggerAbility(state, abilityId);
        engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
        continue;
      }
      if (card.advancesOnClick && card.canAdvance) {
        engine.advanceTutorial(state);
        continue;
      }
      // Only where the card leaves it live - see the same line in the walk above.
      if (state.round.awaitingWave && card.allows.includes("startNextWaveBtn")) engine.startNextWave(state);
      advance(ctx, 1);
    }

    assertEqual(
      seen.join(","),
      engine.TUTORIAL_SCRIPT_STEP_IDS.slice(0, engine.TUTORIAL_SCRIPT_STEP_IDS.indexOf("play_on") + 1).join(","),
      "every card of the fight, in order and none missing"
    );
    assert(state.round.status === "running", "and the round is still the first one");
  });

  /* --- The opening, after the gate ------------------------------------ */

  /* What the first press actually buys. On the shipped manual gate it costs no wave at all -
   * it merely lets the clock begin (see startNextWave) - so a card waiting for `wavesResolved`
   * stood over a round the player was already watching run, and then asked for a second press
   * it had never mentioned. */
  test("tutorial: the wave card is answered by one press, not by a wave passing", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    skipTo(state, "call_wave");
    assertEqual(stepId(state), "call_wave", "the card that names the button");
    assertEqual(engine.waveGateHeld(state), true, "and the gate is what is holding the island");

    // Two ticks, not one: resolveTutorial runs at the *top* of tick, so the second is what
    // sees the second the first credited.
    engine.startNextWave(state);
    advance(ctx, 2);
    assertEqual(state.round.wavesResolved, 0, "the press cost no wave");
    assert(state.round.elapsedSeconds > 0, "it started the clock");
    assert(engine.tutorialSeen(state, "call_wave"), "which is what retires the card");
    assertEqual(stepId(state), "pause", "and the dial is the next thing to find");
  });

  /* The one card that hands the player a moving board and then takes it back. Everything after
   * it is read on a frozen island, and a freeze means nothing to someone who never saw the
   * island move. */
  test("tutorial: the pause card is answered by 0x", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    skipTo(state, "call_wave");
    engine.startNextWave(state);
    advance(ctx, 2);

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "pause", "the card about the dial");
    assertEqual(card.allows.join(","), "speedGroup,languageToggleBtn", "which is what it leaves live");
    assertEqual(card.holdsClock, false, "the board is deliberately still running under it");
    assertEqual(card.advancesOnClick, true, "it keeps its Next");
    assertEqual(card.canAdvance, false, "which does nothing until time is actually stopped");

    const before = state.round.waveTimerRemaining;
    advance(ctx, 3);
    assert(state.round.waveTimerRemaining < before, "the wave really is counting down");

    // The button is there all along and refuses; the press on the dial is what arms it.
    engine.advanceTutorial(state);
    assertEqual(stepId(state), "pause", "Next alone does not get past it");

    assertEqual(card.body, engine.I18N.en.tutorial.pause.body, "and while time runs it asks for the dial");

    engine.setGameSpeed(state, 0);
    engine.resolveTutorial(state);
    const stopped = engine.tutorialCard(state);
    assertEqual(stopped.canAdvance, true, "0x is what arms the button");
    assert(!engine.tutorialSeen(state, "pause"), "and the card stays up to be finished");

    // The press has been made, so the card stops asking for it: what it wants now is Next, and
    // the dial it points at is the one control that would undo the freeze it just got.
    assertEqual(stopped.id, "pause", "the same card");
    assert(stopped.body !== card.body, "reading differently now that time has stopped");
    assert(stopped.body.includes(engine.I18N.en.tutorialNext), "and naming the button that does end it");
    assertEqual(stopped.body.includes("{next}"), false, "by its own label, substituted");

    engine.advanceTutorial(state);
    assert(engine.tutorialSeen(state, "pause"), "the press on Next is what retires it");
  });

  /* And the promise the card makes to a player who ignores it: the lesson does not cost them
   * the wave. With TUTORIAL_PAUSE_GRACE_SECONDS left on the countdown the step stops the clock
   * itself, and the script carries on from the same still board either way. */
  test("tutorial: a player who never presses 0x has the island paused for them", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    state.round.blightThreshold = 500;
    skipTo(state, "call_wave");
    engine.startNextWave(state);
    seedTeachableBoard(state);

    advance(ctx, engine.WAVE_INTERVAL_SECONDS);
    assertEqual(state.round.wavesResolved, 0, "the wave never landed");
    assert(state.round.waveTimerRemaining > 0, "the countdown was stopped rather than run out");
    assert(
      state.round.waveTimerRemaining <= engine.TUTORIAL_PAUSE_GRACE_SECONDS,
      "and it was stopped with the grace still on the clock"
    );
    assertEqual(stepId(state), "pause", "the card is still up, and now says what the stillness is for");
    assertEqual(engine.tutorialCard(state).canAdvance, true, "with its Next armed by the stop it made itself");
    assertEqual(
      engine.tutorialCard(state).body.includes(engine.I18N.en.tutorialNext),
      true,
      "and the words follow the stop however it was made - no press is asked for twice"
    );
    assertEqual(engine.effectiveGameSpeed(state), 0, "the island is standing still");
    assertEqual(engine.gameSpeed(state), 0, "and the dial says so rather than claiming a speed nothing runs at");
    assertEqual(state.tutorial.dialParked, 1, "the player's own choice is what the tutorial owes back");

    // And it is handed back the moment nothing is holding the clock any more.
    engine.dismissTutorial(state);
    assertEqual(engine.gameSpeed(state), 1, "which is where the dial goes when the cards stop");
    assertEqual(state.tutorial.dialParked, null, "with nothing left outstanding");
  });

  /* The dial through the whole of the fight, which is what the cards about the clock lean on.
   * A card that stops the island and a dial reading 1x are two answers to one question, and the
   * card two steps later asking the player to "start time again" on a control already lit at
   * 1x is the second bill for the same mistake. */
  test("tutorial: a holding card parks the dial and hands it back", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    seedTeachableBoard(state);
    engine.setGameSpeed(state, 2);
    skipTo(state, "continuous");

    assertEqual(engine.tutorialHoldsClock(state), true, "a card that stops the island");
    assertEqual(engine.gameSpeed(state), 0, "puts the dial where the island is");
    assertEqual(state.tutorial.dialParked, 2, "and remembers what it borrowed");

    // A press of the dial is the player overruling the loan, and cancels it outright.
    engine.setGameSpeed(state, 1);
    assertEqual(state.tutorial.dialParked, null, "the player's press writes the debt off");
    engine.resolveTutorial(state);
    assertEqual(engine.gameSpeed(state), 0, "and the hold takes the dial again");
    assertEqual(state.tutorial.dialParked, 1, "on the speed they last asked for");

    // A player who brakes under a card that lets them keeps the brake.
    state.abilities[engine.unlockedAbilityIds(state)[0]].cooldownRemaining = 30;
    skipTo(state, "cooldown");
    assertEqual(engine.gameSpeed(state), 1, "the sweep is watched on the dial that was parked");
    engine.setGameSpeed(state, 0);
    engine.resolveTutorial(state);
    assertEqual(engine.gameSpeed(state), 0, "and a brake pressed under it is not undone");
  });

  /* The two halves of the track lesson: the rule, on the strip that states it, and then where
   * the rule lands, on the map that was already drawing it. */
  test("tutorial: the track is explained on its strip and then on the board", () => {
    const ids = engine.TUTORIAL_SCRIPT_STEP_IDS;
    assertEqual(ids[ids.indexOf("track") + 1], "track_map", "the map card follows the strip card");
    assert(ids.indexOf("track_map") < ids.indexOf("call_wave"), "and both are read before the wave");

    const { state } = newGame({ manualWaves: true });
    skipTo(state, "track");
    assertEqual(
      engine.tutorialCard(state).anchor.id,
      "trackStrip",
      "the two slots alone, not the escalation ladder sharing their panel"
    );

    engine.advanceTutorial(state);
    const card = engine.tutorialCard(state);
    assertEqual(card.id, "track_map", "and then the outlines those slots are describing");
    assertEqual(card.anchor.kind, "board", "which are drawn on the map");
    assertEqual(card.holdsClock, false, "the wave gate is still what holds the opening");
  });

  /* The cast card names one entry rather than gesturing at the bar, and picks a targetless one
   * where the kit has it: the lesson is that casting is a thing you do, and a targeted cast
   * spends half the card on *where* before that has landed. */
  test("tutorial: the cast card names a one-click ability", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, 2);
    seedTeachableBoard(state);
    skipTo(state, "ability");

    const abilityId = engine.castableAbilityId(state);
    assertEqual(stepId(state), "ability", "the cast card");
    assertEqual(engine.abilityRecord(state, abilityId).needsTarget, false, "and it wants no land picked");
    assert(
      engine.tutorialCard(state).body.includes(engine.abilityName(state, abilityId)),
      "the card names that ability by its own name"
    );
  });

  /* The push card asks for the push, because "it moves them instead of killing them" is a
   * sentence a player agrees with and does not believe until they have watched a unit leave the
   * land it was standing in. */
  test("tutorial: the push card waits for a push of the player's own", () => {
    const ctx = newGame();
    const { state } = ctx;
    state.round.blightThreshold = 500;
    advance(ctx, 2);
    seedTeachableBoard(state);
    skipTo(state, "push");

    const abilityId = engine.pushAbilityId(state);
    const card = engine.tutorialCard(state);
    assertEqual(card.id, "push", "the card about the push");
    assertEqual(card.anchor.kind, "ability", "anchored on the entry that does it");
    assertEqual(card.anchor.id, abilityId, "the push itself");
    assertEqual(card.holdsClock, true, "the island is held still while there is one to make");
    assertEqual(card.advancesOnClick, false, "and no Next stands in for the cast");
    assertEqual(card.allows.join(","), "abilityBar,lands,startNextWaveBtn,speedGroup,languageToggleBtn", "the bar, a land, and the two controls that move the board");

    // Another cast is not the cast it asked for: the card reads its own entry's cooldown.
    const other = engine.unlockedAbilityIds(state).find((id) => id !== abilityId);
    if (other) {
      engine.triggerAbility(state, other);
      if (state.pendingAbilityTarget) {
        engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, other)[0]);
      }
      engine.resolveTutorial(state);
      assertEqual(stepId(state), "push", "the card is still asking");
    }

    engine.triggerAbility(state, abilityId);
    engine.resolveAbilityTarget(state, engine.abilityLegalLands(state, abilityId)[0]);
    engine.resolveTutorial(state);
    assert(engine.tutorialSeen(state, "push"), "and the push itself is what retires it");
  });

  /* The trap the card would otherwise set for itself: it asks for a push while holding the
   * clock, and a held clock is a board that can never grow something to push. */
  test("tutorial: the push card hands the clock back when there is nothing to push", () => {
    const ctx = newGame();
    const { state } = ctx;
    state.round.blightThreshold = 500;
    advance(ctx, 2);
    // Cities only: there is something in the land, and nothing the water can carry.
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    skipTo(state, "push");

    assertEqual(stepId(state), null, "the card does not pin over a board that cannot answer it");
    assertEqual(engine.tutorialWaitingOn(state).id, "push", "it holds the queue instead");
    assertEqual(engine.tutorialHoldsClock(state), false, "with the clock running, or nothing would ever change");

    // The board it was waiting for.
    setLand(state, "6", { explorers: 1 }, 0);
    engine.resolveTutorial(state);
    assertEqual(stepId(state), "push", "the card pins the moment a push is possible");
    assertEqual(engine.tutorialHoldsClock(state), true, "and takes the clock while it asks");

    // And the same question again, on the far side of the pin: the last pushable unit dies
    // under the card, which no longer has a way to retire itself.
    clearBoard(state);
    setLand(state, "5", { cities: 1 }, 0);
    assertEqual(stepId(state), "push", "the card is not yanked mid-sentence");
    assertEqual(engine.tutorialHoldsClock(state), false, "but it stops holding the clock it needs");
    // And the dial it borrowed for the hold goes back with it, which is what the next
    // resolveTutorial is for - a card reading `bodyPaused` over a 0x nobody chose would be
    // blaming the player for the tutorial's own brake.
    engine.resolveTutorial(state);
    assertEqual(engine.gameSpeed(state), engine.DEFAULT_GAME_SPEED, "the borrowed dial is paid back");
    assertEqual(
      engine.tutorialCard(state).body,
      engine.I18N.en.tutorial.push.bodyEmpty.replace("{ability}", engine.abilityName(state, engine.pushAbilityId(state))),
      "and the card says what it is waiting for rather than repeating the ask"
    );
  });

  /* The sweep is the one thing on the bar that moves by itself, and every card around this one
   * holds the clock - so without this the player was shown a cooldown that had never run. */
  test("tutorial: the cooldown card lets the sweep run and then stops it again", () => {
    const ctx = newGame();
    const { state } = ctx;
    state.round.blightThreshold = 500;
    advance(ctx, 2);
    seedTeachableBoard(state);
    const abilityId = engine.unlockedAbilityIds(state)[0];
    state.abilities[abilityId].cooldownRemaining = 30;
    skipTo(state, "cooldown");

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "cooldown", "the card about the sweep");
    assertEqual(card.anchor.kind, "ability", "anchored on one entry of the bar");
    assertEqual(card.anchor.id, abilityId, "the one that is cooling");
    assertEqual(card.holdsClock, false, "handing the clock back, because a frozen sweep teaches nothing");
    assertEqual(card.advancesOnClick, true, "and read at leisure once it has been seen");

    const before = state.abilities[abilityId].cooldownRemaining;
    advance(ctx, engine.TUTORIAL_COOLDOWN_PEEK_SECONDS + 3);
    const spent = before - state.abilities[abilityId].cooldownRemaining;
    assert(spent > 0, "the sweep actually moved");
    assertClose(spent, engine.TUTORIAL_COOLDOWN_PEEK_SECONDS, 1.001, "by the peek and no more");
    assertEqual(engine.tutorialHoldsClock(state), true, "then the card takes the clock back");
    assertEqual(stepId(state), "cooldown", "and stays up to be read");
  });

  /* The bug this is written against, and the reason the card has a body about the wave at all.
   *
   * Both of round one's clocks start at WAVE_INTERVAL_SECONDS and are spent by the same tick,
   * so the wrap the strike step waits for falls on the very second the wave comes due - and
   * every card between that and this one holds the clock, so the gate is still shut when this
   * one hands it back. Handed back onto a shut gate it bought nothing: the peek never ran, the
   * parked dial was paid back so the speed read 1x, and the island did not move. */
  test("tutorial: the cooldown card gets its peek even with the wave standing due", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    state.round.blightThreshold = 500;
    engine.startNextWave(state);
    advance(ctx, 2);
    seedTeachableBoard(state);
    const abilityId = engine.unlockedAbilityIds(state)[0];
    state.abilities[abilityId].cooldownRemaining = 30;
    // Where the fight's own arithmetic leaves it by the time this card is reached.
    state.round.awaitingWave = true;
    skipTo(state, "cooldown");

    assertEqual(engine.waveGateHeld(state), true, "the gate is what is holding the island");
    const card = engine.tutorialCard(state);
    assertEqual(card.id, "cooldown", "the card about the sweep");
    assertEqual(card.holdsClock, false, "which is not claiming the stillness");
    assert(card.allows.includes("startNextWaveBtn"), "and leaves the button that ends it live");
    assert(card.body.includes(engine.I18N.en.startNextWaveBtn), "having named it rather than left the player guessing");

    // Nothing runs until the press - which is exactly the card the player was left reading.
    const before = state.abilities[abilityId].cooldownRemaining;
    advance(ctx, 5);
    assertEqual(state.abilities[abilityId].cooldownRemaining, before, "the sweep has not moved");
    assertEqual(engine.tutorialCard(state).body, card.body, "and the card still asks for the wave");

    engine.startNextWave(state);
    advance(ctx, engine.TUTORIAL_COOLDOWN_PEEK_SECONDS + 3);
    const spent = before - state.abilities[abilityId].cooldownRemaining;
    assertClose(spent, engine.TUTORIAL_COOLDOWN_PEEK_SECONDS, 1.001, "then the sweep runs the peek and no more");
    assertEqual(engine.tutorialHoldsClock(state), true, "before the card takes the clock back");
    assertEqual(stepId(state), "cooldown", "and stays up to be read");
    assertEqual(
      engine.tutorialCard(state).body,
      engine.I18N.en.tutorial.cooldown.bodyStopped.replace("{ability}", engine.abilityName(state, abilityId)),
      "reading, by then, as a card about a sweep that has been seen"
    );
  });

  /* Two rings rather than one, on the two steps whose sentence is about two things at once. */
  test("tutorial: the pause card rings the dial and the countdown it stops", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    skipTo(state, "call_wave");
    engine.startNextWave(state);
    advance(ctx, 2);

    assertEqual(stepId(state), "pause", "the card about the dial");
    const card = engine.tutorialCard(state);
    assertEqual(card.anchors.map((anchor) => anchor.id).join(","), "speedGroup,waveTile", "both of them");
    assertEqual(card.anchor.id, "speedGroup", "the dial is the one the card is placed against");
    assertEqual(card.scrollAnchor.id, "speedGroup", "and the scroll goes to the half they have to find");
  });

  test("tutorial: the strike card rings the axe bar and its land from the first word", () => {
    const ctx = newGame();
    const { state } = ctx;
    state.round.blightThreshold = 500;
    advance(ctx, 2);
    seedTeachableBoard(state);
    skipTo(state, "strike");
    const land = engine.strikeableLand(state);

    const asked = engine.tutorialCard(state);
    assertEqual(
      asked.anchors.map((anchor) => anchor.id).join(","),
      `speedGroup,dahanTile,${land}`,
      "the dial being asked for, and the two things about to move"
    );
    assertEqual(asked.scrollAnchor.id, "speedGroup", "with the scroll on the press");
    assert(asked.body.includes(engine.landName(state, land)), "the land the rings name is the land the card does");

    engine.setGameSpeed(state, 1);
    engine.releaseTutorialHold(state);
    const watching = engine.tutorialCard(state);
    assertEqual(
      watching.anchors.map((anchor) => anchor.id).join(","),
      `dahanTile,${land}`,
      "and the dial drops out once it has been pressed"
    );
    assertEqual(watching.scrollAnchor.id, "dahanTile", "the scroll following the sentence to the bar");
  });

  /* The silence after the fight used to be unannounced, and a player cannot tell a deliberate
   * silence from a broken one: every ring came off, the island stood behind a wave gate nothing
   * had mentioned in ten cards, and nothing said whose turn it was. */
  test("tutorial: the fight ends on a card that hands the round back", () => {
    const ctx = newGame();
    const { state } = ctx;
    advance(ctx, 2);
    skipTo(state, "play_on");

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "play_on", "the last card of the fight");
    assertEqual(card.gated, false, "and it takes nothing hostage");
    assertEqual(card.allows.length, 0, "a card that gates nothing has no allowances to name");
    assertEqual(card.holdsClock, false, "nor does it stop the clock");
    assertEqual(card.advancesOnClick, true, "it is read and dismissed");
    assert(card.body.includes(engine.I18N.en.startNextWaveBtn), "and names the press the round needs next");

    const before = state.round.elapsedSeconds;
    advance(ctx, 3);
    assert(state.round.elapsedSeconds > before, "the clock really is the player's again");
  });

  /* The last card names the button and rings it - and leaves the shelf underneath working. A
   * player told what Fear buys and then locked out of buying any has been taught the lesson and
   * denied it in one breath. */
  test("tutorial: the last card rings the button and leaves the shop open", () => {
    const ctx = newGame();
    const { state } = ctx;
    state.round.blight = state.round.blightThreshold;
    engine.endRound(state);
    skipTo(state, "next_round");

    const card = engine.tutorialCard(state);
    assertEqual(card.id, "next_round", "the last card of the script");
    assertEqual(card.anchors.length, 1, "one ring");
    assertEqual(card.anchor.id, "startNextRoundBtn", "on the button itself, not the row around it");
    assert(card.allows.includes("startNextRoundBtn"), "the button it rings stays live");
    assert(card.allows.includes("upgradeList"), "and so does the shelf the card before it explained");
  });

  /* The track card is a forecast, so it is read before the first wave rather than after it: a
   * player who has already watched a wave land has spent the lesson. `seedRoundExplore` is what
   * makes that legal - startRound runs the opening Discover and shifts the track, so both slots
   * are filled at wave zero. */
  test("tutorial: the invader track is explained before the wave is called", () => {
    const ids = engine.TUTORIAL_SCRIPT_STEP_IDS;
    assert(ids.indexOf("track") > ids.indexOf("pieces"), "after the pieces");
    assert(ids.indexOf("track") < ids.indexOf("call_wave"), "and before the wave it forecasts");

    const { state } = newGame({ manualWaves: true });
    skipTo(state, "track");
    const card = engine.tutorialCard(state);
    assertEqual(card.id, "track", "the card pins");
    assertEqual(state.round.wavesResolved, 0, "on a board no wave has run on");
    assertEqual(card.holdsClock, false, "the wave gate is holding, so the card does not claim to");
    assert(state.invader.build.length > 0, "and the Build slot it points at is already filled");
    assert(state.invader.explore.length > 0, "as is Discover");
  });

  /* --- The gate ------------------------------------------------------ */

  test("tutorial: a script card names what stays clickable, and a beat gates nothing", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;

    skipTo(state, "welcome");
    let card = engine.tutorialCard(state);
    assertEqual(card.id, "welcome", "the step about the island");
    assertEqual(card.gated, true, "the page belongs to the card");
    assertEqual(card.allows.join(","), "languageToggleBtn", "and the wave cannot be called out from under it");

    skipTo(state, "call_wave");
    card = engine.tutorialCard(state);
    assertEqual(card.allows.join(","), "startNextWaveBtn,languageToggleBtn", "the one control the step is about");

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
    assertEqual(card.allows.join(","), "abilityBar,lands,languageToggleBtn", "a cast is the bar and then a land");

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

  /* Replay puts the round back to its opening, and it has to: the script is written against a
   * round that has not started yet, and `resolveTutorial` retires any step whose completion
   * predicate is already true. Clearing `seenStepIds` alone handed the whole script back to a
   * board that then burned half of it on the frame it arrived. */
  test("tutorial: Replay sets the round back to the opening the script is written against", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;
    engine.dismissTutorial(state);

    // A round well under way, on a dial that would deadlock the script where it stands: the
    // card asking for the first wave waits for a clock 0x will never start.
    for (let i = 0; i < 3; i += 1) {
      if (state.round.awaitingWave) engine.startNextWave(state);
      advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    }
    engine.setGameSpeed(state, 0);
    assert(state.round.wavesResolved > 0, "waves behind the player");
    assert(state.round.elapsedSeconds > 0, "and a clock that has run");

    engine.restartTutorial(state);
    assertEqual(engine.tutorialDismissed(state), false, "un-skipped");
    assertEqual(stepId(state), "language", "back at the first step");
    assertEqual(state.round.elapsedSeconds, 0, "on a round whose clock has not run");
    assertEqual(state.round.wavesResolved, 0, "nor resolved a wave");
    assertEqual(engine.waveGateHeld(state), true, "with the wave still waiting to be called");
    assertEqual(engine.gameSpeed(state), engine.DEFAULT_GAME_SPEED, "and a dial that can start it");
    assertEqual(state.tutorial.dialParked, null, "nothing owed from the round that was given up");

    // The point of all of it: every step is still ahead of the player, none retired unseen.
    for (const id of engine.TUTORIAL_SCRIPT_STEP_IDS) {
      assert(!engine.tutorialSeen(state, id), `${id} is still to come`);
    }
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
      // Three bodies, one per reason the island might not be moving.
      const waiting = strings.waiting;
      assert(waiting && String(waiting.title || "").trim().length > 0, `${language}.waiting.title`);
      for (const key of ["body", "bodyWave", "bodyPaused"]) {
        assert(waiting && String(waiting[key] || "").trim().length > 0, `${language}.waiting.${key}`);
      }
      // And the extra bodies of the two steps that have them: the card the pause step shows
      // once the clock is already down, and the three the cooldown card passes through.
      assert(String(strings.pause.bodyStopped || "").trim().length > 0, `${language}.pause.bodyStopped`);
      for (const key of ["body", "bodyWave", "bodyStopped"]) {
        assert(String(strings.cooldown[key] || "").trim().length > 0, `${language}.cooldown.${key}`);
      }
      // And the push card's three waiting bodies - one per reason there is nothing to push.
      for (const key of ["bodyWave", "bodyPaused", "bodyEmpty"]) {
        assert(String(strings.push[key] || "").trim().length > 0, `${language}.push.${key}`);
      }
      for (const key of ["tutorialNext", "tutorialFinish", "tutorialSkip", "tutorialReplay"]) {
        assert(String(engine.I18N[language][key] || "").trim().length > 0, `${language}.${key}`);
      }
    }
  });

  test("tutorial: the card names its land and its button rather than repeating them", () => {
    const ctx = newGame({ manualWaves: true });
    const { state } = ctx;

    // The island card counts the lands off the board rather than writing the figure down -
    // the same house rule the button labels follow.
    skipTo(state, "welcome");
    assert(
      engine.tutorialCard(state).body.includes(String(engine.LAND_IDS.length)),
      "the island card names the board's own land count"
    );

    skipTo(state, "call_wave");
    let card = engine.tutorialCard(state);
    assertEqual(card.id, "call_wave", "the call step");
    assert(card.body.includes(engine.I18N.en.startNextWaveBtn), "the button's own label");
    assertEqual(card.advancesOnClick, false, "and no Next button standing in for the press");
    assertEqual(card.stepNumber, engine.TUTORIAL_COUNTED_STEP_IDS.indexOf("call_wave") + 1, "its place in the script");
    assertEqual(card.stepTotal, engine.TUTORIAL_COUNTED_STEP_IDS.length, "of however many it holds");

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
    // A board that satisfies every step's `when`, so every anchor can be asked for - including
    // a cooldown running, which is what the step about the sweep rings.
    clearBoard(state);
    setLand(state, "5", { explorers: 1 }, 4);
    setLand(state, "6", { cities: 1 }, 0);
    state.abilities[engine.unlockedAbilityIds(state)[0]].cooldownRemaining = 5;

    for (const step of engine.TUTORIAL_STEPS) {
      // A step may ring one thing or several, and every one of them answers to the same rule.
      const anchors = engine.tutorialAnchorList(step.anchor(state));
      assert(anchors.length > 0, `${step.id} points at something`);
      for (const anchor of anchors) {
        assert(anchor && typeof anchor.kind === "string", `${step.id} has an anchor kind`);
        assert(["board", "hud", "panel", "bar", "control", "land", "ability"].includes(anchor.kind), `${step.id} kind is known`);
        assert(anchor.id !== null && anchor.id !== undefined, `${step.id} names something`);
        assert(!/[.#\[]/.test(String(anchor.id)), `${step.id} names no selector`);
      }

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

  /* The whole of who gets taught: a game that started from nothing, and nobody else. Every
   * other save loads silent whatever is or is not in it - a veteran's, a beginner's who never
   * finished a round, one written before the tutorial existed at all. */
  test("tutorial: only a fresh game and the Replay button arm the tutorial", () => {
    assertEqual(engine.tutorialArmed(engine.createFreshGameState()), true, "a new game is armed");

    // Every shape a save off disk can be in, and none of them is taught.
    for (const raw of [
      { meta: { bestWaveReached: 0 } },
      { meta: { bestWaveReached: 40 } },
      { tutorial: { seenStepIds: {} } },
      { tutorial: { armed: false } },
      { meta: { fear: 0 }, tutorial: { currentStepId: "language" } }
    ]) {
      const loaded = engine.normalizeState(raw);
      assertEqual(engine.tutorialArmed(loaded), false, `un-armed: ${JSON.stringify(raw)}`);
      assertEqual(stepId(loaded), null, "so no step speaks");
      assertEqual(engine.tutorialCard(loaded), null, "and no wait is being held either");
      assertEqual(engine.tutorialHoldsClock(loaded), false, "nor is any clock stopped");

      // Including the deferred beats, which used to reach a veteran and now do not.
      handCards(loaded, [engine.POWER_CARD_IDS[0]]);
      assertEqual(stepId(loaded), null, "and no beat arrives either");
    }

    // The button is the way back in, and it has to overrule the flag rather than obey it.
    const veteran = engine.normalizeState({ meta: { bestWaveReached: 40 } });
    engine.restartTutorial(veteran);
    assertEqual(engine.tutorialArmed(veteran), true, "Replay arms a save the flag said no to");
    assertEqual(stepId(veteran), "language", "and the script starts from the top");
  });

  test("tutorial: an armed save round-trips through normalizeState", () => {
    const carried = engine.normalizeState({ tutorial: { armed: true, seenStepIds: { language: true, welcome: true } } });
    assertEqual(engine.tutorialArmed(carried), true, "the flag carries");
    assertEqual(stepId(carried), "pieces", "and the script resumes where it was");
  });

  test("tutorial: an unknown step id in a save is dropped", () => {
    const state = engine.normalizeState({
      tutorial: {
        armed: true,
        seenStepIds: { language: true, welcome: true, no_such_step: true },
        currentStepId: "no_such_step"
      }
    });
    assertEqual(state.tutorial.seenStepIds.no_such_step, undefined, "the id is gone");
    assertEqual(state.tutorial.currentStepId, null, "and nothing is pinned to it");
    assertEqual(stepId(state), "pieces", "the next real step is what stands");
  });
})();
