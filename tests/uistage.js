/* ==================================================================== *
 * The stage ui.js is loaded onto                                        *
 *                                                                       *
 * The suite is engine-only by design, and that is the right default:     *
 * engine/ touches no DOM, so it needs no page. But it left every click   *
 * path in ui.js untested - a refactor could break targeting outright and *
 * the harness would still say pass, because it never opened the view.    *
 *                                                                       *
 * The obvious fix is not available. index.html cannot be pulled into an  *
 * iframe here: a file:// document gets an opaque origin, so              *
 * `contentDocument` reads null and no test can reach inside it. fetch    *
 * and XHR are refused over file:// for the same reason. Copying the      *
 * markup into tests.html was tried once before, for the layout fixture,  *
 * and the copy went stale the first time the layout moved - which is why *
 * vis.js paints over the real page instead of a duplicate of it.         *
 *                                                                       *
 * So ui.js is loaded over a stage rather than over a copy of the page:   *
 * every element it asks for is created on demand, the real one whenever  *
 * one exists. What that tests is the wiring - which handler is on which  *
 * element, what a click does to state - and not the layout, which is     *
 * index.html's business and is not asserted here.                        *
 *                                                                       *
 * Loaded immediately before ui.js in tests.html. It must never load in   *
 * index.html.                                                            *
 * ==================================================================== */

const UI_STAGE = (function () {
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* The stage lives in the document rather than beside it, so that anything ui.js builds
   * inside it is findable by the same getElementById the game uses - the tier fold looks its
   * own body up by id, and it has to find the real node, not a second stand-in for it. */
  const host = document.createElement("div");
  host.id = "uiStage";
  host.hidden = true;
  document.body.appendChild(host);

  /* Real lookup first, stand-in second. The order is what keeps the stage honest: an element
   * the view has actually drawn always wins, and a stand-in only ever fills a hole left by the
   * markup this page does not carry. */
  const realGetElementById = document.getElementById.bind(document);
  const madeUp = new Map();

  document.getElementById = function (id) {
    const real = realGetElementById(id);
    if (real) return real;
    if (madeUp.has(id)) return madeUp.get(id);

    // An <svg> for the board, because the view builds namespaced children into it and reads
    // them back with querySelector. A <div> would hold them, but it would be the one place
    // the stage differed from the page in a way a test could trip over.
    const node = /Svg$/.test(id)
      ? document.createElementNS(SVG_NS, "svg")
      : document.createElement("div");
    node.id = id;
    host.appendChild(node);
    madeUp.set(id, node);
    return node;
  };

  /* No save is ever read or written by the suite.
   *
   * loadState/saveState take their storage by injection, but ui.js calls them bare and gets
   * the real localStorage - which holds the player's game. Running the tests must not be able
   * to see that, let alone overwrite it, so the whole object is replaced for the length of the
   * page with one that starts empty and dies with the tab. */
  const memory = new Map();
  const fakeStorage = {
    getItem: (k) => (memory.has(String(k)) ? memory.get(String(k)) : null),
    setItem: (k, v) => { memory.set(String(k), String(v)); },
    removeItem: (k) => { memory.delete(String(k)); },
    clear: () => memory.clear(),
    key: (i) => Array.from(memory.keys())[i] ?? null,
    get length() { return memory.size; }
  };
  let storageSwapped = false;
  try {
    Object.defineProperty(window, "localStorage", { configurable: true, value: fakeStorage });
    storageSwapped = window.localStorage === fakeStorage;
  } catch (err) {
    storageSwapped = false;
  }

  /* ui.js starts a 100ms interval that ticks the game and redraws. Here that would be a second
   * writer on the same state a test is arranging, so it is refused at the source: setInterval
   * is stubbed for exactly as long as ui.js is loading, and put back straight after. Nothing
   * else on the page uses one. */
  const realSetInterval = window.setInterval;
  window.setInterval = function () { return 0; };

  return {
    host,
    storageSwapped,
    /* Called at the top of the UI test file, which is the first script to run after ui.js. */
    settle() {
      window.setInterval = realSetInterval;
      return this;
    }
  };
})();
