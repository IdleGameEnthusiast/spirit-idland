/* ==================================================================== *
 * The view's click wiring - 06-ui-contract.md                           *
 *                                                                       *
 * Every other suite here is engine-only, which is the split working as   *
 * intended: engine/ decides the rules and needs no page to prove it. But *
 * the rules are only half of a cast. The other half is which handler is  *
 * on which element - arm, dim, refuse, cast, cancel - and that lived in  *
 * ui.js with nothing asserting it, so a refactor could break targeting   *
 * outright and this harness would still say pass.                       *
 *                                                                       *
 * What is asserted here is the wiring and nothing else. Legality itself  *
 * belongs to abilityLegalLand and is tested in ability.test.js; damage   *
 * numbers belong to combat.test.js. These checks ask only whether a      *
 * click reaches the engine call it is supposed to reach, and whether the *
 * board says out loud what the engine already decided.                   *
 *                                                                       *
 * Runs in the browser only. Under node there is no DOM and no ui.js, so  *
 * the file registers nothing rather than failing - see tests/uistage.js  *
 * for why the real page cannot be opened here instead.                   *
 * ==================================================================== */

if (typeof window !== "undefined" && typeof UI_STAGE !== "undefined") {
  // The first script after ui.js, so this is where the game's own clock is handed back.
  UI_STAGE.settle();

  (function () {
    const T = window.SpiritTests;
    const { test, assert, assertEqual, newGame, unlockAllAbilities, setLand, clearBoard } = T;

    /* The ability every targeting check below is armed with: it needs a target, and its rule is
     * the simplest one in the kit - a land is legal exactly when invaders are standing in it.
     * That keeps the arrangement to one line and keeps the assertions about the click. */
    const ARMED = "flash_floods";
    const LEGAL = "1";
    const ILLEGAL = "2";

    /* Puts a state into the view.
     *
     * `state` is ui.js's own top-level binding, and every handler in that file closes over it,
     * so assigning it here is what makes a click land on this board rather than on the fresh
     * game ui.js loaded with. The render cache has to be emptied with it: it remembers the
     * signatures of the *previous* state, and a board that happened to hash the same would
     * otherwise never be drawn at all. */
    function mount(arrange) {
      const ctx = newGame();
      // No tutorial. Its gate is a capture-phase listener on the document that swallows every
      // click not aimed at the step that is up, which would make every check below pass or fail
      // for the wrong reason.
      ctx.state.tutorial.armed = false;
      clearBoard(ctx.state);
      unlockAllAbilities(ctx.state);
      if (arrange) arrange(ctx.state);

      for (const key of Object.keys(renderCache)) renderCache[key] = null;
      state = ctx.state;
      updateUI(state);
      return ctx.state;
    }

    /* A board with invaders in exactly one land, so legal and illegal are one land each. */
    function mountWithOneOccupiedLand() {
      return mount((s) => setLand(s, LEGAL, { explorers: 2 }, 0));
    }

    function click(node) {
      assert(node, "nothing to click");
      node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }

    function abilityButton(abilityId) {
      return dom.abilityBar.querySelector('[data-ability="' + abilityId + '"]');
    }

    function landGroup(landId) {
      return dom.islandSvg.querySelector('[data-land="' + landId + '"]');
    }

    function landFill(landId) {
      const group = landGroup(landId);
      return group && group.querySelector('[data-role="fill"]');
    }

    function blightMeter(landId) {
      return dom.landChips.querySelector(
        '[data-meter-land="' + landId + '"][data-meter-kind="blight"]'
      );
    }

    /* ---------- The stage itself ---------- */

    test("ui: the view loads over the stage with the player's save out of reach", () => {
      mount();
      assert(typeof updateUI === "function", "ui.js did not load");
      assert(UI_STAGE.storageSwapped, "localStorage was not replaced - the suite can see a real save");
      assert(dom.abilityBar instanceof Element, "no ability bar on the stage");
      assert(landGroup(LEGAL), "the board drew no land groups");
    });

    /* ---------- Arm ---------- */

    test("ui: clicking an ability in the bar arms it", () => {
      mountWithOneOccupiedLand();
      assertEqual(state.pendingAbilityTarget, null, "armed before anything was clicked");

      click(abilityButton(ARMED));
      assertEqual(state.pendingAbilityTarget, ARMED, "the bar's click did not reach triggerAbility");
    });

    test("ui: a card whose button is disabled arms nothing", () => {
      // Cooling, which is the state the bar disables. The click still lands on the same
      // element; it is the `button.disabled` guard in the bar's delegate that has to refuse it.
      mountWithOneOccupiedLand();
      state.abilities[ARMED].cooldownRemaining = 5;
      updateUI(state);

      const button = abilityButton(ARMED);
      assert(button.disabled, "a cooling ability was left clickable");
      click(button);
      assertEqual(state.pendingAbilityTarget, null, "a disabled button still armed the ability");
    });

    /* ---------- Dim ---------- */

    test("ui: arming dims every land that is not a legal target", () => {
      mountWithOneOccupiedLand();
      click(abilityButton(ARMED));

      const legal = landGroup(LEGAL);
      const illegal = landGroup(ILLEGAL);
      assert(legal.classList.contains("land-legal-target"), "the legal land was not marked");
      assert(!illegal.classList.contains("land-legal-target"), "an empty land was marked legal");
      assertEqual(legal.getAttribute("opacity"), "1", "the legal land was dimmed");
      assertEqual(illegal.getAttribute("opacity"), "0.4", "an illegal land was left at full opacity");
    });

    test("ui: the dim lifts when the ability is cancelled", () => {
      mountWithOneOccupiedLand();
      click(abilityButton(ARMED));
      click(abilityButton(ARMED));

      assertEqual(landGroup(ILLEGAL).getAttribute("opacity"), "1", "the board stayed dim after a cancel");
      assert(!landGroup(LEGAL).classList.contains("land-legal-target"), "legality was left painted on");
    });

    /* ---------- Illegal click, legal click ---------- */

    test("ui: a click on an illegal land is refused and leaves the ability armed", () => {
      mountWithOneOccupiedLand();
      click(abilityButton(ARMED));

      click(landFill(ILLEGAL));
      assertEqual(state.pendingAbilityTarget, ARMED, "a refused target disarmed the ability");
      assertEqual(state.abilities[ARMED].cooldownRemaining, 0, "a refused target still cast");
      // A targeting click is not a selection click, however it lands.
      assertEqual(state.ui.selectedLand, null, "a refused target opened the land panel behind the cast");
    });

    test("ui: a click on a legal land casts", () => {
      mountWithOneOccupiedLand();
      click(abilityButton(ARMED));

      click(landFill(LEGAL));
      assertEqual(state.pendingAbilityTarget, null, "the cast left the ability armed");
      assert(state.abilities[ARMED].cooldownRemaining > 0, "the land click never reached the cast");
      assertEqual(state.ui.selectedLand, null, "the cast selected the land it was aimed at");
    });

    test("ui: Enter on a focused land targets it, the same as a click", () => {
      mountWithOneOccupiedLand();
      click(abilityButton(ARMED));

      landGroup(LEGAL).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
      );
      assertEqual(state.pendingAbilityTarget, null, "the keyboard path never cast");
      assert(state.abilities[ARMED].cooldownRemaining > 0, "Enter armed nothing and cast nothing");
    });

    /* ---------- Cancel, and the selection path it gives back ---------- */

    test("ui: clicking the armed ability again cancels it", () => {
      mountWithOneOccupiedLand();
      click(abilityButton(ARMED));
      click(abilityButton(ARMED));

      assertEqual(state.pendingAbilityTarget, null, "the second click did not cancel");
      assertEqual(state.abilities[ARMED].cooldownRemaining, 0, "the cancel cast the ability instead");
    });

    test("ui: with nothing armed a land click selects, and a second one deselects", () => {
      mountWithOneOccupiedLand();

      click(landFill(LEGAL));
      assertEqual(state.ui.selectedLand, LEGAL, "the land click did not select");

      click(landFill(LEGAL));
      assertEqual(state.ui.selectedLand, null, "the second click did not close the panel");
    });

    /* ---------- The per-land bars ----------
     *
     * The board is rebuilt only when mapSignature moves, so that a per-frame patch never
     * destroys hover, focus, or a bar mid-fill. blightProgress is deliberately not in that
     * signature - it moves every tick - which is exactly why the bar has to be patched in
     * place. Nothing asserted that until now, and a patch quietly turned back into a rebuild
     * would still look right in a screenshot.
     */

    test("ui: a frame that changes nothing keeps the board's nodes", () => {
      mountWithOneOccupiedLand();
      const group = landGroup(LEGAL);
      const meter = blightMeter(LEGAL);
      assert(meter, "the land chip carries no blight meter");

      updateUI(state);
      updateUI(state);

      assert(landGroup(LEGAL) === group, "the board was rebuilt on a frame that changed nothing");
      assert(blightMeter(LEGAL) === meter, "the land chips were rebuilt on a frame that changed nothing");
    });

    test("ui: the blight bar is patched in place as it fills", () => {
      mountWithOneOccupiedLand();
      const meter = blightMeter(LEGAL);
      const before = meter.style.width;

      state.round.blightProgress[LEGAL] = 0.5;
      updateUI(state);

      assert(blightMeter(LEGAL) === meter, "the bar was replaced rather than patched");
      assertEqual(meter.style.width, "50%", "the bar did not follow the value");
      assert(before !== meter.style.width, "the bar never moved, so the check proves nothing");
    });

    test("ui: a board that really changed does get rebuilt", () => {
      // The converse of the two checks above. Without it they would both pass on a render that
      // had quietly stopped running at all.
      mountWithOneOccupiedLand();
      const meter = blightMeter(LEGAL);

      setLand(state, LEGAL, { explorers: 2, towns: 1 }, 0);
      updateUI(state);

      assert(blightMeter(LEGAL) !== meter, "a changed board did not rebuild its chips");
    });
  })();
}
