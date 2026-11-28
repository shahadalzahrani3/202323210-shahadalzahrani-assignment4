const { startServer, launch, watchErrors, makeRunner, assert, shot } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Project filter / sort tests");

  const fresh = async () => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1100, height: 1000 });
    page.errors = watchErrors(page);
    await page.goto(url, { waitUntil: "load" });
    return { ctx, page };
  };
  const visible = (page) => page.$$eval(".project-card", (c) => c.filter((x) => !x.hidden).map((x) => x.dataset.title));
  const order = (page) => page.$$eval("#projectsContainer .project-card", (c) => c.map((x) => x.dataset.title));
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
  const chip = (page, group, value) => page.click(`[data-group="${group}"][data-value="${value}"]`);
  const EXAM = "Exam Scheduler Database", EVENT = "Event Management System";

  await test("default: both projects, newest first, counter correct, no errors", async () => {
    const { ctx, page } = await fresh();
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EXAM, EVENT]), "visible: " + (await visible(page)));
    assert(await text(page, "#projectCount") === "Showing 2 of 2 projects", await text(page, "#projectCount"));
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("all four sort orders", async () => {
    const { ctx, page } = await fresh();
    const expect = { newest: [EXAM, EVENT], oldest: [EVENT, EXAM], az: [EVENT, EXAM], za: [EXAM, EVENT] };
    for (const key of ["oldest", "az", "za", "newest"]) {
      await page.select("#projectSort", key);
      const got = await order(page);
      assert(JSON.stringify(got) === JSON.stringify(expect[key]), key + ": " + got);
    }
    await ctx.close();
  });

  await test("category filter and aria-pressed", async () => {
    const { ctx, page } = await fresh();
    await chip(page, "category", "web");
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EVENT]), "web");
    assert(await page.$eval('[data-group="category"][data-value="web"]', (e) => e.getAttribute("aria-pressed")) === "true", "pressed true");
    assert(await page.$eval('[data-group="category"][data-value="all"]', (e) => e.getAttribute("aria-pressed")) === "false", "all false");
    await chip(page, "category", "database");
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EXAM]), "database");
    await ctx.close();
  });

  await test("level filter shows level-specific message", async () => {
    const { ctx, page } = await fresh();
    await chip(page, "level", "beginner");
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EVENT]), "beginner");
    assert(/Beginner view/.test(await text(page, "#levelMessage")), "beginner msg");
    await chip(page, "level", "advanced");
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EXAM]), "advanced");
    assert(/Advanced view/.test(await text(page, "#levelMessage")), "advanced msg");
    await chip(page, "level", "all");
    assert(/every level/.test(await text(page, "#levelMessage")), "all msg");
    await ctx.close();
  });

  await test("category AND level combine; empty state appears and Show-all button resets", async () => {
    const { ctx, page } = await fresh();
    await chip(page, "category", "database");
    await chip(page, "level", "advanced");
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EXAM]), "db+adv");
    assert(await text(page, "#projectCount") === "Showing 1 of 2 projects", "count");
    await chip(page, "level", "beginner"); // database + beginner = nothing
    assert((await visible(page)).length === 0, "none visible");
    assert(!(await page.$eval("#noProjectsMessage", (e) => e.hidden)), "empty state visible");
    assert(await text(page, "#projectCount") === "Showing 0 of 2 projects", "count 0");
    await page.click("#noProjectsReset");
    assert((await visible(page)).length === 2, "all back");
    assert(await page.$eval("#noProjectsMessage", (e) => e.hidden), "empty state hidden");
    await ctx.close();
  });

  await test("filter + sort together: filter first, then order", async () => {
    const { ctx, page } = await fresh();
    await page.select("#projectSort", "oldest");
    await chip(page, "level", "all");
    assert(JSON.stringify(await order(page)) === JSON.stringify([EVENT, EXAM]), "oldest order");
    await chip(page, "category", "database");
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EXAM]), "filtered");
    // hidden cards stay after visible ones in the DOM
    assert((await order(page))[0] === EXAM, "visible first in DOM");
    await ctx.close();
  });

  await test("choices persist after reload; Reset restores defaults", async () => {
    const { ctx, page } = await fresh();
    await chip(page, "category", "web");
    await page.select("#projectSort", "az");
    await page.reload({ waitUntil: "load" });
    assert(JSON.stringify(await visible(page)) === JSON.stringify([EVENT]), "filter persisted");
    assert(await page.$eval("#projectSort", (e) => e.value) === "az", "sort persisted");
    assert(await page.$eval('[data-group="category"][data-value="web"]', (e) => e.classList.contains("active")), "chip active");
    await page.click("#resetFilters");
    assert((await visible(page)).length === 2, "reset shows all");
    assert(await page.$eval("#projectSort", (e) => e.value) === "newest", "sort reset");
    await page.reload({ waitUntil: "load" });
    assert((await visible(page)).length === 2, "reset persisted");
    await ctx.close();
  });

  await test("level message greets the visitor by name", async () => {
    const { ctx, page } = await fresh();
    await page.type("#visitorName", "Noura");
    await page.click("#visitorForm button");
    assert(/^Hi Noura! /.test(await text(page, "#levelMessage")), await text(page, "#levelMessage"));
    await ctx.close();
  });

  await test("tampered saved filter values are ignored", async () => {
    const { ctx, page } = await fresh();
    await page.evaluate(() => localStorage.setItem("portfolioState", JSON.stringify({ category: "hacked", level: "x", sort: "boom" })));
    await page.reload({ waitUntil: "load" });
    assert((await visible(page)).length === 2, "defaults used");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("dark theme + filters render (screenshot for review)", async () => {
    const { ctx, page } = await fresh();
    await page.click("#themeButton");
    await page.evaluate(() => document.querySelector("#projects").scrollIntoView());
    await new Promise((r) => setTimeout(r, 900));
    await page.screenshot({ path: shot("stage-projects-dark.png") });
    await chip(page, "category", "database");
    await chip(page, "level", "beginner");
    await new Promise((r) => setTimeout(r, 700));
    await page.screenshot({ path: shot("stage-projects-empty-dark.png") });
    await page.click("#themeButton");
    await chip(page, "category", "all"); await chip(page, "level", "all");
    await new Promise((r) => setTimeout(r, 900));
    await page.screenshot({ path: shot("stage-projects-light.png") });
    await ctx.close();
  });

  const failed = summary();
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
