const { startServer, launch, watchErrors, makeRunner, assert, sleep, shot } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("State management tests");

  const fresh = async () => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1100, height: 900 });
    page.errors = watchErrors(page);
    await page.goto(url, { waitUntil: "load" });
    return { ctx, page };
  };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
  const shown = (page, sel) => page.$eval(sel, (e) => getComputedStyle(e).display !== "none");
  const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("portfolioState") || "null"));

  await test("page loads with no console errors and shows a greeting", async () => {
    const { ctx, page } = await fresh();
    const g = await text(page, "#greeting");
    assert(/^Good (morning|afternoon|evening)! Welcome to my portfolio\.$/.test(g), "greeting: " + g);
    assert(await shown(page, "#visitorForm") && !(await shown(page, "#clearVisitor")), "new visitor sees the name form");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("theme toggle switches class, button label, and survives reload", async () => {
    const { ctx, page } = await fresh();
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    await page.reload({ waitUntil: "load" });
    assert(await text(page, "#themeButton") === "Dark Mode", "initial label");
    await page.click("#themeButton");
    assert(await page.evaluate(() => document.documentElement.classList.contains("dark-mode")), "dark class on");
    assert(await text(page, "#themeButton") === "Light Mode", "label after toggle");
    assert((await state(page)).theme === "dark", "saved theme");
    await page.reload({ waitUntil: "load" });
    assert(await page.evaluate(() => document.documentElement.classList.contains("dark-mode")), "dark after reload");
    await page.click("#themeButton");
    assert(!(await page.evaluate(() => document.documentElement.classList.contains("dark-mode"))), "light again");
    assert((await state(page)).theme === "light", "saved light");
    await ctx.close();
  });

  await test("first visit follows the system dark preference, explicit choice overrides it", async () => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    await page.goto(url, { waitUntil: "load" });
    assert(await page.evaluate(() => document.documentElement.classList.contains("dark-mode")), "system dark");
    assert(await text(page, "#themeButton") === "Light Mode", "label");
    await page.click("#themeButton"); // choose light explicitly
    await page.reload({ waitUntil: "load" });
    assert(!(await page.evaluate(() => document.documentElement.classList.contains("dark-mode"))), "explicit light wins");
    await ctx.close();
  });

  await test("visitor name: validation, save, greeting, persistence, change", async () => {
    const { ctx, page } = await fresh();
    await page.click("#visitorForm button");
    assert(/type your name/i.test(await text(page, "#visitorMessage")), "empty message");
    await page.type("#visitorName", "7");
    await page.click("#visitorForm button");
    assert(/2 to 30 letters/.test(await text(page, "#visitorMessage")), "invalid message");
    await page.$eval("#visitorName", (e) => (e.value = ""));
    await page.type("#visitorName", "  Sara   Al-Qahtani ");
    await page.click("#visitorForm button");
    const g = await text(page, "#greeting");
    assert(g.includes("Sara Al-Qahtani"), "greeting: " + g);
    assert(!(await shown(page, "#visitorForm")), "form hidden");
    assert(await shown(page, "#clearVisitor"), "change link shown");
    await page.reload({ waitUntil: "load" });
    assert((await text(page, "#greeting")).includes("Sara Al-Qahtani"), "persists");
    await page.click("#clearVisitor");
    assert(!(await text(page, "#greeting")).includes("Sara"), "cleared");
    assert(await shown(page, "#visitorForm"), "form back");
    assert(!(await shown(page, "#clearVisitor")), "change link hidden again");
    assert((await state(page)).visitorName === "", "state cleared");
    await ctx.close();
  });

  await test("Arabic names are accepted and HTML in names is rejected (no injection)", async () => {
    const { ctx, page } = await fresh();
    await page.type("#visitorName", "شهد");
    await page.click("#visitorForm button");
    assert((await text(page, "#greeting")).includes("شهد"), "arabic name");
    await page.click("#clearVisitor");
    await page.type("#visitorName", "<img src=x onerror=alert(1)>");
    await page.click("#visitorForm button");
    assert(/2 to 30 letters/.test(await text(page, "#visitorMessage")), "html rejected");
    assert((await page.$$("#greeting img")).length === 0, "no img injected");
    await ctx.close();
  });

  await test("timer counts up in real time", async () => {
    const { ctx, page } = await fresh();
    await sleep(2300);
    const t = await text(page, "#sessionTimer");
    assert(/^00:0[2-3]$/.test(t), "timer: " + t);
    await ctx.close();
  });

  await test("visit counter: counts once per session, increments for a new session", async () => {
    const ctx = await browser.createBrowserContext();
    let page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load" });
    assert(await text(page, "#visitCount") === "First visit", "first");
    await page.reload({ waitUntil: "load" });
    assert(await text(page, "#visitCount") === "First visit", "refresh does not count");
    const page2 = await ctx.newPage(); // new tab = new sessionStorage, same localStorage
    await page2.goto(url, { waitUntil: "load" });
    assert(await text(page2, "#visitCount") === "Visit #2", "second: " + (await text(page2, "#visitCount")));
    await ctx.close();
  });

  await test("corrupted or tampered saved state falls back to safe defaults", async () => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    page.errors = watchErrors(page);
    await page.goto(url, { waitUntil: "load" });
    await page.evaluate(() => localStorage.setItem("portfolioState", JSON.stringify({ theme: "neon", visitorName: "<b>x</b>", visits: -4, category: "zzz", sort: 5 })));
    await page.reload({ waitUntil: "load" });
    assert(!(await text(page, "#greeting")).includes("<b>"), "bad name ignored");
    assert(page.errors.length === 0, page.errors.join("; "));
    await page.evaluate(() => localStorage.setItem("portfolioState", "{not json"));
    await page.reload({ waitUntil: "load" });
    assert(/Welcome to my portfolio/.test(await text(page, "#greeting")), "still renders");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("Assignment 2 behaviours still work (category filter + empty form rejected)", async () => {
    const { ctx, page } = await fresh();
    await page.click('[data-group="category"][data-value="web"]');
    const shown = await page.$$eval(".project-card", (c) => c.filter((x) => !x.hidden).length);
    assert(shown === 1, "web shows 1, got " + shown);
    await page.click('#contactForm button[type="submit"]');
    assert(/fix the 3 highlighted fields/.test(await text(page, "#formMessage")), "empty form message");
    await ctx.close();
  });

  // Screenshots for visual review
  const { ctx, page } = await fresh();
  await page.setViewport({ width: 1100, height: 1000 });
  await page.screenshot({ path: shot("stage-state-light.png") });
  await page.click("#themeButton");
  await page.screenshot({ path: shot("stage-state-dark.png") });
  await ctx.close();

  const failed = summary();
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
