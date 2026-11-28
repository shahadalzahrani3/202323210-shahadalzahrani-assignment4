// Tests for the GitHub overview: totals, the language bar, its legend and
// table view, grouping rules, loading/error states and unsafe data.
const { startServer, launch, makeRunner, assert, sleep, repo, openSite, CORS } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("GitHub overview tests");

  // Read everything the overview shows, in one object
  const read = (page) => page.evaluate(() => {
    const text = (sel) => document.querySelector(sel).textContent.trim();
    const css = (el) => getComputedStyle(el);
    const segments = [...document.querySelectorAll("#langBar .lang-seg")];
    const legend = [...document.querySelectorAll("#langLegend li")];
    return {
      hidden: document.querySelector("#repoInsights").hidden,
      loading: document.querySelector("#repoInsights").classList.contains("is-loading"),
      repos: text("#statRepos"), languages: text("#statLanguages"),
      stars: text("#statStars"), updated: text("#statUpdated"),
      grow: segments.map((s) => s.style.flexGrow),
      titles: segments.map((s) => s.title),
      segColors: segments.map((s) => getComputedStyle(s, "::before").backgroundColor),
      names: legend.map((li) => (li.querySelector(".lang-name") || {}).textContent),
      counts: legend.map((li) => (li.querySelector(".lang-count") || {}).textContent),
      swatches: legend.map((li) => li.querySelector(".swatch") ? css(li.querySelector(".swatch")).backgroundColor : ""),
      rows: [...document.querySelectorAll("#langTable tr")].map((r) => [...r.children].map((c) => c.textContent)),
      label: document.querySelector("#langBar").getAttribute("aria-label")
    };
  });

  const MIXED = [
    repo("a", "Python", { stars: 3, days: 40 }),
    repo("b", "Python", { stars: 2, days: 1 }),
    repo("c", "JavaScript", { stars: 10, days: 9 }),
    repo("d", "JavaScript", { stars: 0, days: 9 }),
    repo("e", "JavaScript", { stars: 1, days: 9 }),
    repo("f", "Java", { stars: 0, days: 30 }),
    repo("g", null, { stars: 1, days: 60 })
  ];

  await test("totals and bar are calculated from the API data (most common language first)", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true });
    const o = await read(page);
    assert(!o.hidden && !o.loading, "card visible, not loading");
    assert(o.repos === "7" && o.languages === "3" && o.stars === "17", JSON.stringify([o.repos, o.languages, o.stars]));
    assert(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(o.updated), "last updated is a date: " + o.updated);
    assert(JSON.stringify(o.names) === JSON.stringify(["JavaScript", "Python", "Java", "Other"]), "order: " + o.names);
    assert(JSON.stringify(o.grow) === JSON.stringify(["3", "2", "1", "1"]), "bar widths follow counts: " + o.grow);
    assert(JSON.stringify(o.counts) === JSON.stringify(["3 · 43%", "2 · 29%", "1 · 14%", "1 · 14%"]), "legend: " + o.counts);
    assert(o.titles[0] === "JavaScript: 3 repositories (43%)" && o.titles[3] === "Other: 1 repository (14%)", "hover text: " + o.titles);
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("last updated shows the most recent push", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true });
    const o = await read(page);
    const expected = new Date(Date.now() - 864e5).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
    assert(o.updated === expected, o.updated + " vs " + expected);
    await ctx.close();
  });

  await test("more than five languages: top five are shown, the rest and unlabelled repositories become 'Other'", async () => {
    const many = [
      repo("r1", "Python"), repo("r1b", "Python"), repo("r1c", "Python"),
      repo("r2", "Java"), repo("r2b", "Java"),
      repo("r3", "C"), repo("r4", "Go"), repo("r5", "Ruby"),   // one each: ties are ordered A-Z, so these make the top five
      repo("r6", "Rust"), repo("r7", "Swift"),                  // these two fall into "Other"
      repo("r8", null)                                          // no language: also "Other"
    ];
    const { ctx, page } = await openSite(browser, url, { repos: many, scroll: true });
    const o = await read(page);
    assert(JSON.stringify(o.names) === JSON.stringify(["Python", "Java", "C", "Go", "Ruby", "Other"]), "names: " + o.names);
    assert(o.grow[5] === "3", "Other = Rust + Swift + no language: " + o.grow);
    assert(o.languages === "7", "Languages tile counts real languages only: " + o.languages);
    await ctx.close();
  });

  await test("repositories without any language: one 'Other' segment and 0 languages", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: [repo("x", null), repo("y", null)], scroll: true });
    const o = await read(page);
    assert(o.languages === "0" && JSON.stringify(o.names) === JSON.stringify(["Other"]), JSON.stringify(o));
    assert(o.counts[0] === "2 · 100%", o.counts);
    await ctx.close();
  });

  await test("a single repository still renders (singular wording, 100%)", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: [repo("solo", "Python", { stars: 1 })], scroll: true });
    const o = await read(page);
    assert(o.repos === "1" && o.titles[0] === "Python: 1 repository (100%)", JSON.stringify(o));
    await ctx.close();
  });

  await test("legend swatches use the same colours as the bar segments, in both themes", async () => {
    const expected = {
      light: ["rgb(37, 125, 224)", "rgb(244, 114, 48)", "rgb(0, 184, 148)", "rgb(118, 118, 118)"],
      dark: ["rgb(51, 140, 237)", "rgb(231, 102, 36)", "rgb(0, 168, 136)", "rgb(168, 168, 168)"]
    };
    for (const dark of [false, true]) {
      const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true, dark });
      const o = await read(page);
      const want = expected[dark ? "dark" : "light"];
      assert(JSON.stringify(o.swatches) === JSON.stringify(want), (dark ? "dark" : "light") + " swatches: " + o.swatches);
      assert(JSON.stringify(o.segColors) === JSON.stringify(want), (dark ? "dark" : "light") + " segments: " + o.segColors);
      await ctx.close();
    }
  });

  await test("table view: same numbers, proper headers, closed by default, opens with the keyboard", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true });
    const o = await read(page);
    assert(JSON.stringify(o.rows[0]) === JSON.stringify(["JavaScript", "3", "43%"]), "first row: " + o.rows[0]);
    assert(o.rows.length === 4, "one row per legend item");
    const markup = await page.evaluate(() => ({
      open: document.querySelector(".lang-details").open,
      caption: !!document.querySelector(".lang-table caption"),
      colHeaders: document.querySelectorAll('.lang-table thead th[scope="col"]').length,
      rowHeaders: document.querySelectorAll('#langTable th[scope="row"]').length
    }));
    assert(!markup.open && markup.caption && markup.colHeaders === 3 && markup.rowHeaders === 4, JSON.stringify(markup));
    await page.focus(".lang-details summary");
    await page.keyboard.press("Enter");
    assert(await page.$eval(".lang-details", (d) => d.open), "Enter opens the table");
    await ctx.close();
  });

  await test("the bar has a text equivalent that lists every language", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true });
    const o = await read(page);
    assert(o.label.startsWith("Repositories by language."), o.label);
    for (const piece of ["JavaScript: 3 repositories (43%)", "Python: 2 repositories (29%)", "Java: 1 repository (14%)", "Other: 1 repository (14%)"]) {
      assert(o.label.includes(piece), "missing " + piece);
    }
    await ctx.close();
  });

  await test("loading: placeholders with the final layout, then replaced by the real numbers", async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const { ctx, page } = await openSite(browser, url, {
      handler: async (req) => { await gate; req.respond({ status: 200, headers: CORS, body: JSON.stringify(MIXED) }); }
    });
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(() => !document.querySelector("#repoInsights").hidden);
    const loading = await page.evaluate(() => ({
      busy: document.querySelector("#repoInsights").getAttribute("aria-busy"),
      tiles: [...document.querySelectorAll(".stat-tile dd")].map((d) => d.textContent),
      chips: document.querySelectorAll("#langLegend .skeleton-chip").length,
      label: document.querySelector("#langBar").getAttribute("aria-label")
    }));
    assert(loading.busy === "true" && loading.tiles.every((t) => t === "–") && loading.chips === 5, JSON.stringify(loading));
    assert(loading.label === "Loading language overview", "bar has a name while loading");
    release();
    await page.waitForFunction(() => !document.querySelector("#repoInsights").classList.contains("is-loading"));
    assert((await read(page)).repos === "7", "real numbers arrived");
    assert(await page.$eval("#repoInsights", (e) => !e.hasAttribute("aria-busy")), "busy flag removed");
    await ctx.close();
  });

  await test("failure or an empty account: the overview is hidden and the normal message is shown instead", async () => {
    let session = await openSite(browser, url, {
      scroll: false,
      handler: (req) => req.respond({ status: 500, headers: CORS, body: "{}" })
    });
    await session.page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await session.page.waitForFunction(() => !document.querySelector("#repoError").hidden);
    assert((await read(session.page)).hidden, "hidden after an error");
    await session.ctx.close();

    session = await openSite(browser, url, { repos: [], scroll: true });
    assert((await read(session.page)).hidden, "hidden for 0 repositories");
    assert((await session.page.$eval("#repoStatus", (e) => e.textContent)).includes("No public repositories"), "empty message");
    await session.ctx.close();
  });

  await test("retry after an error shows the overview", async () => {
    const { ctx, page } = await openSite(browser, url, {
      handler: (req, n) => n === 1
        ? req.respond({ status: 500, headers: CORS, body: "{}" })
        : req.respond({ status: 200, headers: CORS, body: JSON.stringify(MIXED) })
    });
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(() => !document.querySelector("#repoError").hidden);
    await page.click("#repoRetry");
    await page.waitForFunction(() => {
      const card = document.querySelector("#repoInsights");
      return document.querySelector("#repoError").hidden && !card.hidden && !card.classList.contains("is-loading");
    });
    assert((await read(page)).repos === "7", "numbers shown after retry");
    await ctx.close();
  });

  await test("search and filters do not change the overview (it describes the whole account)", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true });
    const before = await read(page);
    await page.type("#repoSearch", "zzz-no-match");
    await page.waitForSelector("#repoEmpty:not([hidden])");
    const after = await read(page);
    assert(JSON.stringify(before) === JSON.stringify(after), "unchanged while filtering");
    await ctx.close();
  });

  await test("a saved copy also fills the overview when GitHub cannot be reached", async () => {
    const { ctx, page } = await openSite(browser, url, {
      handler: (req) => req.abort("failed"),
      init: () => {
        if (!localStorage.getItem("portfolioRepoCache")) {
          localStorage.setItem("portfolioRepoCache", JSON.stringify({
            user: "shahadalzahrani3", savedAt: Date.now() - 3 * 3600000,
            repos: [{ name: "kept", description: "", language: "SQL", stars: 5, forks: 0, updated: Date.now() - 864e5, url: "https://github.com/shahadalzahrani3/kept" }]
          }));
        }
      }
    });
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(() => document.querySelector("#repoList").getAttribute("aria-busy") === "false");
    const o = await read(page);
    assert(!o.hidden && o.repos === "1" && o.stars === "5" && o.names[0] === "SQL", JSON.stringify(o));
    assert(await page.$eval("#repoNotice", (n) => !n.hidden), "the saved-copy notice is shown too");
    await ctx.close();
  });

  await test("unsafe language names are shown as plain text (no HTML, no script)", async () => {
    const evil = '<img src=x onerror="window.__pwned=1">';
    const { ctx, page } = await openSite(browser, url, { repos: [repo("bad", evil, { stars: 1 })], scroll: true });
    const o = await read(page);
    assert(o.names[0] === evil, "shown literally: " + o.names[0]);
    assert((await page.$$("#repoInsights img, #langBar img, #langTable img")).length === 0, "no image created");
    assert(await page.evaluate(() => window.__pwned === undefined), "no script ran");
    assert(o.titles[0].startsWith(evil), "hover text keeps it as text");
    await ctx.close();
  });

  await test("very large numbers stay readable (1,234 stars) and layout does not overflow on a 320px phone", async () => {
    const big = [repo("hit", "Python", { stars: 1234 }), repo("hit2", "Python", { stars: 0 })];
    const { ctx, page } = await openSite(browser, url, { repos: big, scroll: true, width: 320, height: 640, mobile: true });
    const o = await read(page);
    assert(o.stars === "1,234", "formatted: " + o.stars);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scrolling");
    await ctx.close();
  });

  await test("hovering a bar segment gives it a tall enough target (24px) and a visible response", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: MIXED, scroll: true });
    const target = await page.$eval("#langBar .lang-seg", (s) => s.getBoundingClientRect().height);
    assert(target >= 24, "hit area " + target);
    await page.hover("#langBar .lang-seg");
    await sleep(350); // let the 0.2s animation run
    const transform = await page.evaluate(() => getComputedStyle(document.querySelector("#langBar .lang-seg"), "::before").transform);
    assert(transform !== "none", "mark grows on hover: " + transform);
    await ctx.close();
  });

  const failed = summary();
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
