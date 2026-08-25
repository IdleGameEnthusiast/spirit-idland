/* Defense checks - docs/spec/10-power-cards.md#defense
 *
 * Defense is the first thing in the game that stops invader damage rather than answering it,
 * so it is tested as a rule about the fight rather than as a thing a card does. Only the two
 * casts at the bottom go through a card at all.
 *
 * Six properties, each deliberate and each asserted here: total denial measured against
 * Defense alone, denial beating BLIGHT_FLOOR_FRACTION, a plain reduction below the threshold,
 * expiry one wave after first use rather than at a wave boundary, any use spending the whole
 * layer, and each cast being its own layer with its own clock, drawn on oldest first.
 *
 * The fifth of those is the one rule in the game Fear can buy its way out of, and the last
 * block here is about that: The Shore Holds, which docks a lapsing layer only the attack it
 * actually stood against. Everything above that block runs without the row and must keep
 * answering exactly as it did before it existed. */

(function () {
  const {
    engine,
    test,
    assert,
    assertEqual,
    assertClose,
    assertDeepEqual,
    newGame,
    advance,
    clearBoard,
    setLand,
    handCards,
    grantUpgrade
  } = typeof require === "function" ? require("./harness.js") : window.SpiritTests;

  // The round reads the Fear shop through its own snapshot, not through what is owned, so
  // every Shore Holds test starts here: grantUpgrade writes both, which is the state a round
  // started under the row is in. See shoreHoldsActive for why the snapshot is what counts.
  const shoreHolds = (ctx) => {
    grantUpgrade(ctx.state, "shore_holds");
    return ctx;
  };

  // The layers standing on a land, oldest first, and the deadline each one carries. Read off
  // the state rather than through an export, because the shape is half of what this file is
  // about: one entry per cast, each with its own clock, is what stops a second cast from dying
  // on the first one's deadline.
  const layersIn = (state, landId) => state.round.defense[landId];
  const deadlinesIn = (state, landId) => layersIn(state, landId).map((layer) => layer.expiresAt);
  const amountsIn = (state, landId) => layersIn(state, landId).map((layer) => layer.amount);

  /* ------------------------------------------------------------------ *
   * What Defense does to the fight                                       *
   * ------------------------------------------------------------------ */

  test("defense: at or above a land's gross, nothing gets through at all", () => {
    const { state } = newGame();
    clearBoard(state);
    // One Explorer, one Town and one City: 1 + 2 + 3 = 6 gross.
    setLand(state, "5", { explorers: 1, towns: 1, cities: 1 }, 0);
    assertEqual(engine.landPressure(state, "5").gross, 6, "the saturated-land example, 6 gross");

    engine.addDefense(state, "5", 6);
    const p = engine.landPressure(state, "5");

    assert(p.denied, "Defend 6 covers a 6-attack land");
    assertEqual(p.effective, 0);
    assertEqual(p.blightPerSecond, 0, "no Blight");
    assertEqual(p.dahanPerSecond, 0, "and no Dahan lost");
  });

  test("defense: denial is measured against Defense alone, not Defense plus the Dahan", () => {
    const { state } = newGame();
    clearBoard(state);
    setLand(state, "5", { cities: 2 }, 3);
    // 6 gross against 3 Dahan cancelling 3. One point of Defense must not flip this land from
    // seeping to immune - or the number printed on the card would stop meaning anything.
    engine.addDefense(state, "5", 1);

    const p = engine.landPressure(state, "5");
    assert(!p.denied, "1 Defense against 6 gross denies nothing");
    assert(p.blightPerSecond > 0, "the land still seeps");
    assertEqual(p.effective, 5, "it is simply a 5-attack land now");
  });

  test("defense: denial beats the Blight floor, which no stack of Dahan can", () => {
    const { state } = newGame();
    clearBoard(state);
    setLand(state, "5", { towns: 1 }, 20);

    // Twenty Dahan cancel far more than the 2 gross, and the land still seeps a quarter of it.
    const held = engine.landPressure(state, "5");
    assert(held.held, "the Dahan are cancelling everything they can");
    assertClose(
      held.net,
      2 * engine.BLIGHT_FLOOR_FRACTION,
      0.0001,
      "and a quarter of gross still gets through"
    );

    engine.addDefense(state, "5", 2);
    const defended = engine.landPressure(state, "5");
    assertEqual(defended.net, 0, "Defense stops the seep outright");
    assertEqual(defended.blightPerSecond, 0);
  });

  test("defense: below the threshold it is a plain reduction, in every formula", () => {
    const { state } = newGame();
    clearBoard(state);
    setLand(state, "5", { cities: 2 }, 1);

    const bare = engine.landPressure(state, "5");
    engine.addDefense(state, "5", 2);
    const defended = engine.landPressure(state, "5");

    assertEqual(bare.gross, 6);
    assertEqual(defended.gross, 6, "gross is what the invaders deal and does not move");
    assertEqual(defended.effective, 4, "what lands is 4");

    // Blight reads max(effective - dahanDefence, effective * floor): max(4 - 2, 1) = 2.
    assertEqual(defended.net, 2, "the Blight formula reads the reduced attack");
    // And so does the Dahan loss: 4 rather than 6 concentrated on them.
    assertClose(
      defended.dahanPerSecond,
      4 * engine.DAHAN_LOSS_PER_DAMAGE_SECOND,
      0.0001,
      "so Defense protects Dahan, which their own defence does not"
    );
    assert(defended.dahanPerSecond < bare.dahanPerSecond, "measurably fewer than without the Defense");
  });

  test("defense: stacking is additive and uncapped, and each cast is its own layer", () => {
    const { state } = newGame();
    engine.addDefense(state, "4", 2);
    engine.addDefense(state, "4", 2);
    engine.addDefense(state, "4", 6);
    assertEqual(engine.defenseInLand(state, "4"), 10, "three casts, one number");
    assertDeepEqual(amountsIn(state, "4"), [2, 2, 6], "but three layers, in the order they were laid");
    assertDeepEqual(deadlinesIn(state, "4"), [null, null, null], "none of them on the clock yet");
  });

  /* ------------------------------------------------------------------ *
   * When it lapses                                                      *
   * ------------------------------------------------------------------ */

  test("defense: a quiet land holds its Defense indefinitely", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "7", 6);

    // Three whole wave intervals with nothing standing in the land.
    advance(ctx, engine.WAVE_INTERVAL_SECONDS * 3);

    assertEqual(engine.defenseInLand(ctx.state, "7"), 6, "unused, so unspent");
    assertDeepEqual(deadlinesIn(ctx.state, "7"), [null], "and its clock has not started");
  });

  test("defense: the clock starts on the first tick it did anything, not on the cast", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    advance(ctx, engine.WAVE_INTERVAL_SECONDS * 2);
    assertDeepEqual(deadlinesIn(ctx.state, "5"), [null], "two waves of quiet cost it nothing");

    setLand(ctx.state, "5", { towns: 1 }, 0);
    // Called straight rather than through tick(), so `elapsedSeconds` is exactly the reading
    // the layer stamps itself against - which is the whole point of storing a deadline off that
    // clock rather than a countdown of its own.
    const startedAt = ctx.state.round.elapsedSeconds;
    engine.resolveContinuousCombat(ctx.state, 0.1);

    assertClose(
      deadlinesIn(ctx.state, "5")[0],
      startedAt + engine.WAVE_INTERVAL_SECONDS,
      0.0001,
      "one full wave interval from the tick the attack arrived"
    );
  });

  test("defense: it lapses exactly one wave interval after that, and not before", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    setLand(ctx.state, "5", { towns: 1 }, 0);
    engine.addDefense(ctx.state, "5", 6);

    // First contact starts the clock.
    advance(ctx, 1);
    assert(deadlinesIn(ctx.state, "5")[0] !== null, "the clock is running");

    advance(ctx, engine.WAVE_INTERVAL_SECONDS - 2);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 6, "still standing just short of the interval");
    assertEqual(engine.landPressure(ctx.state, "5").blightPerSecond, 0, "and still denying");

    advance(ctx, 3);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "and gone just past it");
    assertDeepEqual(layersIn(ctx.state, "5"), [], "with the layer dropped, deadline and all");
    assert(engine.landPressure(ctx.state, "5").blightPerSecond > 0, "so the land seeps again");
  });

  test("defense: any use spends the whole layer - Defend 6 that cancelled 2 is gone with the 4", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    setLand(ctx.state, "5", { towns: 1 }, 0);
    engine.addDefense(ctx.state, "5", 6);

    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);

    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "the unused 4 went with the used 2");
  });

  /* The bug this shape exists for.
   *
   * Defense used to be one pool with one deadline per land, so a cast landing on a land that
   * was already lapsing was destroyed by the older cast's clock. An Explorer under Defend 2,
   * then Defend 6 from a card on top of it, and one wave later the player watched all 8 vanish
   * for a Defend 2 they had spent. Only the 2 should go. */
  test("defense: a later cast does not lapse on an earlier one's clock", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    // One Explorer: 1 gross, which Defend 2 covers on its own with room to spare.
    setLand(ctx.state, "5", { explorers: 1 }, 0);

    engine.addDefense(ctx.state, "5", 2);
    advance(ctx, 1);
    assert(deadlinesIn(ctx.state, "5")[0] !== null, "the 2 met the attack and is on the clock");

    // The card lands a wave's worth of seconds into the first cast's life.
    advance(ctx, engine.WAVE_INTERVAL_SECONDS / 2);
    engine.addDefense(ctx.state, "5", 6);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 8, "Defend 8 in total");

    advance(ctx, 1);
    assertDeepEqual(deadlinesIn(ctx.state, "5").map(Boolean), [true, false],
      "the 6 is never touched: the standing 2 covers the whole attack by itself");

    // Past the first cast's deadline, and well short of anything the second could have.
    advance(ctx, engine.WAVE_INTERVAL_SECONDS);
    assertDeepEqual(amountsIn(ctx.state, "5"), [6], "the 2 is spent and the 6 is still standing");
    assertEqual(engine.defenseInLand(ctx.state, "5"), 6, "6 of the 8, not none of it");
    // And now that it is the only layer left, it is the one meeting the attack.
    assert(deadlinesIn(ctx.state, "5")[0] !== null, "so the 6's own wave starts here, not earlier");
  });

  test("defense: an attack bigger than the oldest layer draws on the next, and no further", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    // 2 Cities: 6 gross, against layers of 2, 2 and 6 - the first two cover 4, so the third is
    // drawn on as well, and a fourth would not have been.
    setLand(ctx.state, "5", { cities: 2 }, 0);
    engine.addDefense(ctx.state, "5", 2);
    engine.addDefense(ctx.state, "5", 2);
    engine.addDefense(ctx.state, "5", 6);
    engine.addDefense(ctx.state, "5", 4);

    advance(ctx, 1);
    assertDeepEqual(deadlinesIn(ctx.state, "5").map(Boolean), [true, true, true, false],
      "three layers to cover 6, and the fourth keeps waiting");

    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    assertDeepEqual(amountsIn(ctx.state, "5"), [4], "the three spend together, the 4 survives");
  });

  test("defense: the expiry rides elapsedSeconds, so the speed dial needs no special case", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    setLand(ctx.state, "5", { towns: 1 }, 0);
    engine.addDefense(ctx.state, "5", 6);
    advance(ctx, 1);

    const deadline = deadlinesIn(ctx.state, "5")[0];
    engine.setGameSpeed(ctx.state, 2);
    advance(ctx, 1);

    assertEqual(deadlinesIn(ctx.state, "5")[0], deadline, "the deadline is a game-clock reading");
    // At double speed the same wall-clock second moves twice the game time, so the Defense
    // lapses in half the real seconds - which is the point of storing the deadline.
    advance(ctx, engine.WAVE_INTERVAL_SECONDS / 2);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "and the Defense is spent at it either way");
  });

  test("defense: Defense stays with the land when the fight is pushed away", () => {
    const { state } = newGame();
    clearBoard(state);
    setLand(state, "5", { towns: 1 }, 0);
    engine.addDefense(state, "5", 6);

    engine.applyPushFrom(state, "5", 3);

    assertEqual(engine.invaderCountInLand(state.invaders["5"]), 0, "the Town has moved on");
    assertEqual(engine.defenseInLand(state, "5"), 6, "and the Defense is still on the land it was laid on");
  });

  test("defense: Defense dies with the round", () => {
    const { state } = newGame();
    engine.addDefense(state, "5", 6);
    engine.endRound(state);
    engine.startNextRound(state);

    for (const land of engine.LAND_IDS) {
      assertEqual(engine.defenseInLand(state, land), 0, `land ${land} starts clean`);
      assertDeepEqual(state.round.defense[land], [], `land ${land} carries no layers either`);
    }
  });

  test("defense: Dahan strikes and Builds are untouched by Defense", () => {
    const { state } = newGame();
    clearBoard(state);
    setLand(state, "5", { towns: 1 }, 2);
    engine.addDefense(state, "5", 20);

    // Defense stops what the invaders deal, not what the Dahan deal.
    engine.resolveDahanAttack(state);
    assertEqual(engine.invaderCountInLand(state.invaders["5"]), 0, "the Dahan still take the Town");

    // And it stops damage, never reinforcement.
    setLand(state, "5", { towns: 1 }, 0);
    state.invader.build = [engine.landTerrain("5")];
    engine.resolveBuildPhase(state);
    assert(engine.invaderCountInLand(state.invaders["5"]) > 1, "the Build lands regardless");
  });

  /* ------------------------------------------------------------------ *
   * Where the water pushes now                                          *
   * ------------------------------------------------------------------ */

  test("defense: a push prefers Dahan and Defense together, then Dahan, then Defense", () => {
    const { state } = newGame();
    clearBoard(state);

    // Land 5 is the six-neighbour hub, so this is the land with the most destinations to rank.
    const neighbours = engine.adjacentLands("5");
    const [a, b, c] = neighbours;

    setLand(state, "5", { towns: 1 }, 0);
    state.dahan[c] = 1;
    engine.addDefense(state, b, 4);
    assertEqual(engine.pushDestination(state, "5"), c, "Dahan alone beat Defense alone");

    engine.addDefense(state, c, 4);
    assertEqual(engine.pushDestination(state, "5"), c, "and both together beat either");

    state.dahan[c] = 0;
    state.round.defense[c] = 0;
    assertEqual(engine.pushDestination(state, "5"), b, "a defended land beats bare open ground");

    state.round.defense[b] = 0;
    assertEqual(
      engine.pushDestination(state, "5"),
      neighbours.slice().sort((x, y) => Number(x) - Number(y))[0],
      "and with neither, the lowest id as ever"
    );
    assert(a, "the board still has the neighbours this test assumed");
  });

  /* ------------------------------------------------------------------ *
   * What the player reads                                               *
   * ------------------------------------------------------------------ */

  test("defense: the chip and the detail say which of the three stories is true", () => {
    const { state } = newGame({ language: "en" });
    clearBoard(state);
    setLand(state, "5", { cities: 2 }, 0);

    const bare = engine.pressureDetailText(state, "5");
    assert(bare.indexOf("Defend") < 0, "with no Defense the reading is unchanged");

    engine.addDefense(state, "5", 2);
    assert(engine.pressureDetailText(state, "5").indexOf("Defend 2") >= 0, "a partial cover is spelled out");
    assert(engine.pressureChipText(state, "5").indexOf("/ s") >= 0, "and the chip still counts a rate");

    engine.addDefense(state, "5", 10);
    assert(engine.pressureChipText(state, "5").indexOf("defended") >= 0, "total denial says so instead");
    assert(
      engine.pressureDetailText(state, "5").indexOf("nothing gets through") >= 0,
      "rather than quoting a rate of nothing"
    );
  });

  /* ------------------------------------------------------------------ *
   * The two cards that lay one                                          *
   * ------------------------------------------------------------------ */

  test("defense: natures_resilience defends one land, encompassing_defense defends all eight", () => {
    const { state } = newGame();
    handCards(state, ["natures_resilience", "encompassing_defense"]);

    engine.triggerAbility(state, "natures_resilience");
    engine.resolveAbilityTarget(state, "4");
    assertEqual(engine.defenseInLand(state, "4"), 6, "Defend 6 on the clicked land");
    assertEqual(engine.defenseInLand(state, "5"), 0, "and nowhere else");

    engine.triggerAbility(state, "encompassing_defense");
    assertEqual(engine.defenseInLand(state, "4"), 8, "which stacks with the Defense already there");
    for (const land of engine.LAND_IDS) {
      assert(engine.defenseInLand(state, land) >= 2, `land ${land} carries at least Defend 2`);
    }
  });

  /* ------------------------------------------------------------------ *
   * The Shore Holds: what a lapsing layer gives back                     *
   *                                                                      *
   * docs/spec/05-progression.md#the-shore-holds. One Fear row, and the only one in the game
   * that rewrites a rule rather than moving a number: a layer whose wave is up is docked the
   * attack it stood against and keeps the rest, unstarted.
   *
   * Every test below runs the land through `holdLand`, because what is being measured is the
   * refund and not the invader deck: waves go on resolving while these clocks run, and a wave
   * that explored into the land under test would change the attack the layer is docked by.
   * Pinning the board every second makes the gross exact on every tick that reads it.
   * ------------------------------------------------------------------ */

  // The land, held at exactly these invaders for this many seconds of game time - and the rest
  // of the island held empty with it. Both halves matter: the wave that would have explored
  // into the land under test is what makes the dock unpredictable, and the waves landing on the
  // other seven are what would end the round on Blight before a three-wave clock has run out.
  const holdLand = (ctx, landId, units, seconds) => {
    for (let i = 0; i < seconds; i += 1) {
      clearBoard(ctx.state);
      setLand(ctx.state, landId, units, 0);
      advance(ctx, 1);
    }
    return ctx;
  };

  const EXPLORER = { explorers: 1 };
  const TOWN = { towns: 1 };
  const CITY = { cities: 1 };
  // One Explorer, one Town and one City: 1 + 2 + 3 = 6 gross, exactly a Nature's Resilience.
  const SATURATED = { explorers: 1, towns: 1, cities: 1 };
  // One second past the interval is one tick past it, since holdLand steps by the second.
  const WAVE = engine.WAVE_INTERVAL_SECONDS;

  test("shore: an unused point is docked nothing - Defend 6 that stood against 1 keeps 5", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", EXPLORER, 1);
    assertEqual(engine.landPressure(ctx.state, "5").blightPerSecond, 0, "denied while it stands");

    holdLand(ctx, "5", EXPLORER, WAVE);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 5, "the wave took the 1 it met, not the 6");
    // The land is still under attack, so the 5 does not go back to waiting - it starts its own
    // wave in the same tick it was handed back. Waiting is what a *quiet* land buys it.
    assertEqual(
      deadlinesIn(ctx.state, "5")[0],
      ctx.state.round.elapsedSeconds + WAVE,
      "and its next wave starts here rather than on the clock it just came off"
    );
  });

  test("shore: the same layer pays out over as many waves as the attack takes to eat it", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    // 2 gross against Defend 6: three waves of total denial rather than one.
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", TOWN, WAVE + 1);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 4, "6 less the 2 it stood against");

    holdLand(ctx, "5", TOWN, WAVE);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 2, "and again");
    assertEqual(engine.landPressure(ctx.state, "5").blightPerSecond, 0, "still denying on the last of it");

    holdLand(ctx, "5", TOWN, WAVE);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "the third wave takes the rest");
    assert(engine.landPressure(ctx.state, "5").blightPerSecond > 0, "and the land seeps again");
  });

  /* The cap the row cannot be argued past, and the reason it needs none.
   *
   * A point of Defend buys one wave interval of absorption at whatever rate the land is under,
   * so the row is worth a multiple of the number printed on the card and never more: x6 on a
   * land under 1 attack, and x1 - nothing at all - on a land under 6. */
  test("shore: a layer meeting an attack as big as itself is still spent whole", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", SATURATED, WAVE + 1);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "nothing was unused, so nothing comes back");
    assertDeepEqual(layersIn(ctx.state, "5"), [], "the layer is gone, not standing at zero");
  });

  /* Banking Defend through the quiet early waves is the strategy this row is supposed to
   * reward, and it is worth exactly what it would have been worth cast late: the dock reads
   * the attack the layer actually meets, so the bank cannot outrun the invaders' own growth. */
  test("shore: banking early buys no more than casting late, because the dock reads the attack", () => {
    const early = shoreHolds(newGame());
    clearBoard(early.state);
    engine.addDefense(early.state, "5", 6);
    holdLand(early, "5", {}, WAVE * 3);
    assertEqual(engine.defenseInLand(early.state, "5"), 6, "three quiet waves cost the bank nothing");
    holdLand(early, "5", TOWN, WAVE + 1);

    const late = shoreHolds(newGame());
    clearBoard(late.state);
    engine.addDefense(late.state, "5", 6);
    holdLand(late, "5", TOWN, WAVE + 1);

    assertEqual(engine.defenseInLand(early.state, "5"), 4, "the banked layer is docked the 2 it met");
    assertEqual(
      engine.defenseInLand(late.state, "5"),
      engine.defenseInLand(early.state, "5"),
      "which is exactly what casting it there would have bought"
    );
  });

  /* The misreading this rule has to be written against.
   *
   * A layer covering its land entirely lets nothing through by construction, so a refund
   * measured on what leaked would charge a fully denying layer nothing at all and Defense
   * bought once would hold forever. Docked by what it stood against, it drains on schedule. */
  test("shore: a fully denying layer is still docked, because the dock reads gross and not the leak", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", TOWN, 1);
    assertEqual(engine.landPressure(ctx.state, "5").net, 0, "not a point of damage is getting through");
    assertEqual(ctx.state.round.blightByLand["5"] || 0, 0, "and no Blight has landed here");

    holdLand(ctx, "5", TOWN, WAVE);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 4, "the layer is charged all the same");
  });

  test("shore: an attack that grows during the wave charges the layer what it grew to", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    // Ten seconds against one Explorer, then the land fills up for the rest of the layer's wave.
    holdLand(ctx, "5", EXPLORER, 10);
    holdLand(ctx, "5", SATURATED, WAVE - 9);

    assertEqual(engine.defenseInLand(ctx.state, "5"), 0,
      "the largest reading over the layer's life is what it pays, not the one it started on");
  });

  test("shore: a stack is docked oldest first, and only the last layer drawn has anything left", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    // 3 gross against layers of 2 and 6: the 2 goes whole, the 6 is docked the 1 left over.
    engine.addDefense(ctx.state, "5", 2);
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", CITY, 1);
    assertDeepEqual(deadlinesIn(ctx.state, "5").map(Boolean), [true, true], "both are covering the 3");

    holdLand(ctx, "5", CITY, WAVE);
    assertDeepEqual(amountsIn(ctx.state, "5"), [5], "the 2 is spent whole and the 6 keeps 5");
  });

  test("shore: a layer the attack never reached is untouched, exactly as it is without the row", () => {
    const ctx = shoreHolds(newGame());
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 2);
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", EXPLORER, WAVE + 1);
    assertDeepEqual(amountsIn(ctx.state, "5"), [1, 6],
      "the 2 kept 1 of itself, and the 6 behind it was never drawn on at all");
    assertDeepEqual(deadlinesIn(ctx.state, "5").map(Boolean), [true, false],
      "and the untouched layer is still waiting, as it would be without the row");
  });

  test("shore: without the row nothing changes - the unused points still go", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    holdLand(ctx, "5", EXPLORER, WAVE + 1);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "Defend 6 that cancelled 1 is gone with the 5");
  });

  /* A round cannot buy its way out of itself - the rule every mid-round reading of the Fear
   * shop obeys (see activeUpgradeTier). Bought at 9/10 Blight this would otherwise hand back
   * every layer standing on the island in the tick it was paid for. */
  test("shore: bought mid-round, it holds nothing until the next round starts", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    engine.addDefense(ctx.state, "5", 6);

    ctx.state.meta.fear = 1e9;
    ctx.state.presenceUpgrades.purchased.presence_shore_holds = 1;
    assert(engine.purchaseUpgrade(ctx.state, "shore_holds"), "bought while the round runs");
    assert(engine.upgradeTier(ctx.state, "shore_holds") > 0, "and owned");
    assert(!engine.shoreHoldsActive(ctx.state), "but the round is not running under it");

    holdLand(ctx, "5", EXPLORER, WAVE + 1);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 0, "so this round's Defense spends as it always did");

    engine.endRound(ctx.state);
    engine.startNextRound(ctx.state);
    assert(engine.shoreHoldsActive(ctx.state), "and the next round is the one that holds");
  });

  test("shore: the detail line says which of the two rules is in force", () => {
    const plain = newGame({ language: "en" });
    clearBoard(plain.state);
    setLand(plain.state, "5", EXPLORER, 0);
    engine.addDefense(plain.state, "5", 6);
    assert(
      engine.pressureDetailText(plain.state, "5").indexOf("gives back") < 0,
      "without the row the denied line promises nothing back"
    );

    const held = shoreHolds(newGame({ language: "en" }));
    clearBoard(held.state);
    setLand(held.state, "5", EXPLORER, 0);
    engine.addDefense(held.state, "5", 6);
    assert(
      engine.pressureDetailText(held.state, "5").indexOf("gives back") >= 0,
      "and with it the line says what happens to the surplus"
    );
  });

  test("defense: eight casts on a quiet land bank Defense, and a small attack spends it one layer at a time", () => {
    const ctx = newGame();
    clearBoard(ctx.state);
    for (let i = 0; i < 8; i += 1) engine.addDefense(ctx.state, "5", 2);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 16, "Defend 16 banked");

    // 2 Cities: 6 gross, which takes three of the eight layers to cover.
    setLand(ctx.state, "5", { cities: 2 }, 0);
    advance(ctx, 1);
    assertEqual(engine.landPressure(ctx.state, "5").blightPerSecond, 0, "and it denies while it lasts");

    // One wave later those three are spent, and only those three. The stockpile pays out over
    // as many waves as the attack takes to eat through it rather than all at once - which is
    // the whole reason a bank of casts is worth making and still needs no cap.
    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 10, "the three that met the attack, and no more");
    assertEqual(engine.landPressure(ctx.state, "5").blightPerSecond, 0, "the next three take over");

    advance(ctx, engine.WAVE_INTERVAL_SECONDS + 1);
    assertEqual(engine.defenseInLand(ctx.state, "5"), 4, "and again");
  });
})();
