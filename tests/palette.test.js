// Tests for the quick menu (command palette): opening, searching, keyboard
// and mouse use, every kind of command, accessibility and phones.
const { startServer, launch, makeRunner, assert, sleep, repo, openSite, contrast } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Quick menu (command palette) tests");

  const REPOS = [
    repo("alpha", "Python", { stars: 1, days: 2 }),
    repo("bravo", "JavaScript", { stars: 9, days: 20 }),
    repo("charlie", "Python", { stars: 4, days: 8 })
  ];

  const isOpen = (page) => page.$eval("#palette", (d) => d.open);
  const labels = (page) => page.$$eval("#paletteList .palette-label", (nodes) => nodes.map((n) => n.textContent));
  const activeId = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
  const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("portfolioState") || "null"));
  const selectedLabel = (page) => page.$eval('.palette-option[aria-selected="true"] .palette-label', (n) => n.textContent);

  async function shortcut(page, modifier = "Control") {
    await page.keyboard.down(modifier);
    await page.keyboard.press("k");
    await page.keyboard.up(modifier);
  }

  // The page scrolls smoothly, so a jump takes a moment to arrive
  const scrolledPast = (page, pixels) =>
    page.waitForFunction((p) => window.scrollY > p, { timeout: 4000 }, pixels);

  // Open the menu, type a search and press Enter
  async function run(page, query) {
    await page.click("#paletteButton");
    if (query) await page.keyboard.type(query);
    await page.keyboard.press("Enter");
    assert(!(await isOpen(page)), "menu closes after running a command");
  }

  await test("opens from the button: search field focused, every command listed, first one highlighted", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");
    assert(await isOpen(page), "dialog open");
    assert((await activeId(page)) === "paletteInput", "search field has focus");
    const list = await labels(page);
    assert(list.length === 18, "18 commands, got " + list.length);
    assert((await selectedLabel(page)) === "About me", "first command highlighted");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("Ctrl+K and Cmd+K toggle the menu, Esc closes it and focus goes back", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.focus("#themeButton");
    await shortcut(page);
    assert(await isOpen(page), "Ctrl+K opens");
    await shortcut(page);
    assert(!(await isOpen(page)), "Ctrl+K again closes");
    await shortcut(page, "Meta");
    assert(await isOpen(page), "Cmd+K opens");
    await page.keyboard.press("Escape");
    assert(!(await isOpen(page)), "Esc closes");
    assert((await activeId(page)) === "themeButton", "focus returns to the button that had it");
    await ctx.close();
  });

  await test("the shortcut is ignored with Shift or Alt held (no clash with browser shortcuts)", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.keyboard.down("Control");
    await page.keyboard.down("Shift");
    await page.keyboard.press("k");
    await page.keyboard.up("Shift");
    await page.keyboard.up("Control");
    assert(!(await isOpen(page)), "Ctrl+Shift+K does nothing");
    await ctx.close();
  });

  await test("search: every word must match; case, group names and keywords all count", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");

    await page.keyboard.type("DARK");
    assert(JSON.stringify(await labels(page)) === JSON.stringify(["Switch to dark mode"]), "uppercase query: " + (await labels(page)));

    await page.$eval("#paletteInput", (i) => { i.value = ""; });
    await page.keyboard.type("show web");
    assert(JSON.stringify(await labels(page)) === JSON.stringify(["Show web development projects"]), "two words");

    await page.$eval("#paletteInput", (i) => { i.value = ""; });
    await page.keyboard.type("sql");
    assert(JSON.stringify(await labels(page)) === JSON.stringify(["Show database projects"]), "keyword match");

    await page.$eval("#paletteInput", (i) => { i.value = ""; });
    await page.keyboard.type("github");
    const github = await labels(page);
    assert(github.length === 6 && github.includes("Refresh GitHub data") && github.includes("GitHub repositories"), "group + label match: " + github);
    await ctx.close();
  });

  await test("no match: a message appears, the list is empty, Enter does nothing", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");
    await page.keyboard.type("zzzz");
    assert((await labels(page)).length === 0, "empty list");
    const message = await page.$eval("#paletteEmpty", (e) => ({ hidden: e.hidden, text: e.textContent }));
    assert(!message.hidden && message.text.includes("zzzz"), "message: " + message.text);
    assert(await page.$eval("#paletteInput", (i) => !i.hasAttribute("aria-activedescendant")), "no active descendant");
    await page.keyboard.press("Enter");
    assert(await isOpen(page), "stays open");
    await page.keyboard.press("ArrowDown"); // must not throw on an empty list
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("typed text is shown as text, never as HTML", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");
    await page.keyboard.type('<img src=x onerror="window.__hacked=1">');
    assert((await page.$$("#palette img")).length === 0, "no image element created");
    assert(await page.evaluate(() => window.__hacked === undefined), "no script ran");
    assert((await page.$eval("#paletteEmpty", (e) => e.textContent)).includes("<img"), "text is visible as typed");
    await ctx.close();
  });

  await test("arrow keys move the highlight and wrap around; Enter runs the highlighted command", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");
    await page.keyboard.press("ArrowUp");
    assert((await selectedLabel(page)) === "Print or save as PDF", "wraps from first to last");
    await page.keyboard.press("ArrowDown");
    assert((await selectedLabel(page)) === "About me", "wraps from last to first");
    await page.keyboard.press("ArrowDown");
    assert((await selectedLabel(page)) === "Projects", "moves down");
    await page.keyboard.press("Enter");
    assert(!(await isOpen(page)), "closed");
    await scrolledPast(page, 200); // the page scrolls smoothly, so wait for it to arrive
    const where = await page.evaluate(() => ({
      tag: document.activeElement.tagName,
      section: document.activeElement.closest("section") && document.activeElement.closest("section").id,
      scrolled: window.scrollY > 200
    }));
    assert(where.tag === "H2" && where.section === "projects" && where.scrolled, "scrolled to Projects and focused its heading: " + JSON.stringify(where));
    await ctx.close();
  });

  await test("accessibility: combobox + listbox roles, one selected option, activedescendant matches", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");
    await page.keyboard.press("ArrowDown");
    const info = await page.evaluate(() => {
      const input = document.querySelector("#paletteInput");
      const list = document.querySelector("#paletteList");
      const selected = list.querySelectorAll('[aria-selected="true"]');
      return {
        role: input.getAttribute("role"),
        controls: input.getAttribute("aria-controls"),
        listRole: list.getAttribute("role"),
        optionRoles: [...list.children].every((li) => li.getAttribute("role") === "option"),
        selected: selected.length,
        matches: selected[0] && selected[0].id === input.getAttribute("aria-activedescendant"),
        dialogName: document.querySelector("#palette").getAttribute("aria-labelledby"),
        hasLabel: !!document.querySelector('label[for="paletteInput"]')
      };
    });
    assert(info.role === "combobox" && info.controls === "paletteList" && info.listRole === "listbox", JSON.stringify(info));
    assert(info.optionRoles && info.selected === 1 && info.matches, JSON.stringify(info));
    assert(info.dialogName === "paletteTitle" && info.hasLabel, "dialog and field have names");
    await ctx.close();
  });

  await test("mouse: hover highlights, click runs, dark area and Esc button close", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.click("#paletteButton");
    await page.hover("#paletteList .palette-option:nth-child(3)");
    assert((await selectedLabel(page)) === "GitHub repositories", "hover highlights");
    await page.click("#paletteList .palette-option:nth-child(3)");
    assert(!(await isOpen(page)), "click runs and closes");
    assert(await page.evaluate(() => document.activeElement.closest("section").id === "github"), "went to GitHub");

    await page.click("#paletteButton");
    await page.mouse.click(5, 5); // the dark area around the box
    assert(!(await isOpen(page)), "click outside closes");

    await page.click("#paletteButton");
    await page.click("#paletteClose");
    assert(!(await isOpen(page)), "Esc button closes");
    await ctx.close();
  });

  await test("project commands set and save the filters; reset restores the defaults", async () => {
    const { ctx, page } = await openSite(browser, url);
    await run(page, "beginner");
    let saved = await state(page);
    assert(saved.level === "beginner", "level saved");
    assert(await page.$eval('.filter-btn[data-value="beginner"]', (b) => b.getAttribute("aria-pressed") === "true"), "chip pressed");
    assert((await page.$$eval(".project-card:not([hidden])", (c) => c.length)) === 1, "one beginner project");
    assert((await page.$eval("#levelMessage", (e) => e.textContent)).startsWith("Beginner view"), "message");

    await run(page, "database");
    saved = await state(page);
    assert(saved.category === "database", "category saved");
    assert((await page.$$eval(".project-card:not([hidden])", (c) => c.length)) === 0, "beginner + database matches nothing");
    assert(await page.$eval("#noProjectsMessage", (e) => !e.hidden), "empty state shown");

    await run(page, "reset project");
    saved = await state(page);
    assert(saved.category === "all" && saved.level === "all" && saved.sort === "newest", JSON.stringify(saved));
    assert((await page.$$eval(".project-card:not([hidden])", (c) => c.length)) === 2, "both projects back");

    await run(page, "advanced");
    assert((await state(page)).level === "advanced", "advanced");
    await run(page, "web development");
    assert((await state(page)).category === "web", "web category");
    await ctx.close();
  });

  await test("theme command switches the theme and its label follows the current theme", async () => {
    const { ctx, page } = await openSite(browser, url);
    await run(page, "dark");
    assert(await page.evaluate(() => document.documentElement.classList.contains("dark-mode")), "dark on");
    assert((await state(page)).theme === "dark", "saved");
    await page.click("#paletteButton");
    await page.keyboard.type("mode");
    assert((await labels(page)).includes("Switch to light mode"), "label updated: " + (await labels(page)));
    await page.keyboard.press("Enter");
    assert(!(await page.evaluate(() => document.documentElement.classList.contains("dark-mode"))), "light again");
    await ctx.close();
  });

  await test("contact command scrolls to the form and focuses the Name field", async () => {
    const { ctx, page } = await openSite(browser, url);
    await run(page, "contact form");
    assert((await activeId(page)) === "name", "Name field focused");
    await scrolledPast(page, 500);
    await ctx.close();
  });

  await test("visitor command clears the saved name and focuses the name field", async () => {
    const { ctx, page } = await openSite(browser, url);
    await page.type("#visitorName", "Sara");
    await page.click("#visitorForm button");
    assert((await state(page)).visitorName === "Sara", "name saved first");
    await run(page, "change visitor");
    assert((await state(page)).visitorName === "", "name cleared");
    assert((await activeId(page)) === "visitorName", "name field focused");
    await ctx.close();
  });

  await test("sorting repositories before the data has loaded is remembered and breaks nothing", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS });
    const before = await page.$eval("#repoStatus", (e) => e.textContent);
    const skeletons = await page.$$eval("#repoList .skeleton", (n) => n.length);
    await run(page, "sort repositories by stars");
    assert((await state(page)).repoSort === "stars", "choice saved");
    // the command scrolls to nothing here, so the section may or may not have started loading
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(() => document.querySelector("#repoList").getAttribute("aria-busy") === "false", { timeout: 5000 });
    assert(!(await page.$eval("#repoStatus", (e) => e.textContent)).includes("No public repositories"), "no false 'empty' message");
    assert(await page.$eval("#repoSort", (s) => s.value) === "stars", "dropdown shows the saved order");
    assert((await page.$eval("#repoList .repo-card h3", (h) => h.textContent)) === "bravo", "most-starred first");
    assert(before.length > 0 && skeletons > 0, "was loading before");
    await ctx.close();
  });

  await test("sorting repositories after the data loaded re-orders the list at once", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true });
    assert((await page.$eval("#repoList .repo-card h3", (h) => h.textContent)) === "alpha", "newest first by default");
    await run(page, "sort repositories by stars");
    assert((await page.$eval("#repoList .repo-card h3", (h) => h.textContent)) === "bravo", "stars order");
    await run(page, "last update");
    assert((await page.$eval("#repoList .repo-card h3", (h) => h.textContent)) === "alpha", "update order");
    await ctx.close();
  });

  await test("search command focuses the repository search once it is enabled", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true });
    await run(page, "search repositories");
    assert((await activeId(page)) === "repoSearch", "search field focused");
    await ctx.close();
  });

  await test("refresh command loads the GitHub data again", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true });
    assert(page.apiCalls === 1, "one call so far: " + page.apiCalls);
    await run(page, "refresh github");
    await page.waitForFunction(() => document.querySelector("#repoList").getAttribute("aria-busy") === "false");
    assert(page.apiCalls === 2, "second call: " + page.apiCalls);
    await ctx.close();
  });

  await test("print command calls the browser's print; profile command opens a new tab safely", async () => {
    const { ctx, page } = await openSite(browser, url, {
      init: () => {
        window.__printed = 0;
        window.__opened = null;
        window.print = () => { window.__printed++; };
        window.open = (...args) => { window.__opened = args; return null; };
      }
    });
    await run(page, "print");
    assert((await page.evaluate(() => window.__printed)) === 1, "print called once");
    await run(page, "open my github");
    const opened = await page.evaluate(() => window.__opened);
    assert(opened && opened[0] === "https://github.com/shahadalzahrani3", "address: " + opened);
    assert(opened[1] === "_blank" && opened[2].includes("noopener") && opened[2].includes("noreferrer"), "safe options: " + opened);
    await ctx.close();
  });

  await test("readable in both themes: highlighted row, normal row and tag meet WCAG AA (4.5:1)", async () => {
    for (const dark of [false, true]) {
      const { ctx, page } = await openSite(browser, url, { dark });
      await page.click("#paletteButton");
      const c = await page.evaluate(() => {
        const css = (el) => getComputedStyle(el);
        const dialog = document.querySelector("#palette");
        const selected = document.querySelector('.palette-option[aria-selected="true"]');
        const normal = document.querySelector('.palette-option[aria-selected="false"]');
        return {
          surface: css(dialog).backgroundColor,
          selectedBg: css(selected).backgroundColor,
          selectedText: css(selected.querySelector(".palette-label")).color,
          selectedTag: css(selected.querySelector(".palette-tag")).color,
          normalText: css(normal.querySelector(".palette-label")).color,
          normalTag: css(normal.querySelector(".palette-tag")).color
        };
      });
      const label = dark ? "dark" : "light";
      assert(contrast(c.selectedText, c.selectedBg) >= 4.5, label + " selected text " + contrast(c.selectedText, c.selectedBg).toFixed(2));
      assert(contrast(c.selectedTag, c.selectedBg) >= 4.5, label + " selected tag " + contrast(c.selectedTag, c.selectedBg).toFixed(2));
      assert(contrast(c.normalText, c.surface) >= 4.5, label + " text " + contrast(c.normalText, c.surface).toFixed(2));
      assert(contrast(c.normalTag, c.surface) >= 4.5, label + " tag " + contrast(c.normalTag, c.surface).toFixed(2));
      await ctx.close();
    }
  });

  await test("phone: tap opens the menu, it fits the screen, the field is 16px+ (no iOS zoom), tap runs a command", async () => {
    const { ctx, page } = await openSite(browser, url, { width: 375, height: 667, mobile: true });
    await page.tap("#paletteButton");
    assert(await isOpen(page), "opened by tap");
    const box = await page.$eval("#palette", (d) => { const r = d.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; });
    assert(box.left >= 0 && box.right <= 375 && box.bottom <= 667, "fits: " + JSON.stringify(box));
    assert((await page.$eval("#paletteInput", (i) => parseFloat(getComputedStyle(i).fontSize))) >= 16, "font size");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scrolling");
    await page.tap("#paletteList .palette-option:nth-child(2)");
    assert(!(await isOpen(page)), "closed after tap");
    await scrolledPast(page, 100);
    await ctx.close();
  });

  await test("browsers without <dialog> support: the button is hidden and nothing breaks", async () => {
    const { ctx, page } = await openSite(browser, url, {
      init: () => { HTMLDialogElement.prototype.showModal = undefined; }
    });
    assert(await page.$eval("#paletteButton", (b) => getComputedStyle(b).display === "none"), "button hidden");
    await shortcut(page);
    assert(!(await isOpen(page)), "shortcut does nothing");
    await page.click("#themeButton"); // the rest of the page still works
    assert(await page.evaluate(() => document.documentElement.classList.contains("dark-mode")), "theme still works");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  const failed = summary();
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
