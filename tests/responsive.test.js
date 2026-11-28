const { startServer, launch, watchErrors, makeRunner, assert, sleep, shot } = require("./lib");
(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Responsive + final visual tests");
  const GH = [1,2,3,4].map((i) => ({ name: "sample-repo-" + i, description: "Sample repository number " + i + " with a short description.", language: ["Python","JavaScript","HTML","Java"][i-1], stargazers_count: i, forks_count: 0, pushed_at: new Date(Date.now()-i*8.64e7*9).toISOString(), html_url: "https://github.com/shahadalzahrani3/sample-repo-" + i }));
  async function open(w, h) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    page.errors = watchErrors(page);
    await page.setRequestInterception(true);
    page.on("request", (r) => r.url().startsWith("https://api.github.com/") ? r.respond({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: JSON.stringify(GH) }) : r.url().startsWith(url) ? r.continue() : r.abort());
    await page.goto(url, { waitUntil: "load" });
    return { ctx, page };
  }
  for (const w of [320, 375, 414, 768, 1024, 1440]) {
    await test("no horizontal overflow at " + w + "px (with data loaded, dark + light)", async () => {
      const { ctx, page } = await open(w, 800);
      await page.evaluate(() => document.querySelector("#github").scrollIntoView()); await page.waitForFunction(() => document.querySelector("#repoList").getAttribute("aria-busy") === "false");
      for (let i = 0; i < 2; i++) {
        const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        assert(o.sw <= o.cw, `scrollWidth ${o.sw} > clientWidth ${o.cw} (theme ${i})`);
        await page.click("#themeButton");
      }
      assert(page.errors.length === 0, page.errors.join("; "));
      await ctx.close();
    });
  }
  await test("keyboard: tab order reaches every control, focus is visible", async () => {
    const { ctx, page } = await open(1100, 900);
    const seen = new Set();
    for (let i = 0; i < 45; i++) { await page.keyboard.press("Tab"); seen.add(await page.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim().slice(0, 18))); }
    for (const need of ["visitorName", "themeButton", "projectSort", "resetFilters", "name", "email", "message", "submitButton"]) assert(seen.has(need), "tab never reached " + need + " | saw: " + [...seen].join(", "));
    assert(!seen.has("website"), "honeypot must not be tabbable");
    await ctx.close();
  });
  for (const [label, w, h, dark] of [["desktop-light", 1280, 900, false], ["desktop-dark", 1280, 900, true], ["mobile-light", 390, 800, false], ["mobile-dark", 390, 800, true]]) {
    await test("full-page screenshot " + label, async () => {
      const { ctx, page } = await open(w, h);
      if (dark) await page.click("#themeButton");
      await page.type("#visitorName", "Shahad"); await page.click("#visitorForm button");
      await page.evaluate(() => document.querySelector("#github").scrollIntoView());
      await page.waitForFunction(() => document.querySelector("#repoList").getAttribute("aria-busy") === "false"); await sleep(900);
      await page.evaluate(() => window.scrollTo(0, 0)); await sleep(300);
      await page.screenshot({ path: shot("full-" + label + ".png"), fullPage: true });
      await ctx.close();
    });
  }
  const failed = summary();
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
