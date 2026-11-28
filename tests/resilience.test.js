// Tests for behaviour when things go wrong: offline use, reconnecting,
// and the 404 page.
const { startServer, launch, makeRunner, assert, sleep, repo, openSite, CORS, contrast } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Resilience tests (offline, reconnecting, 404 page)");

  const REPOS = [repo("alpha", "Python", { stars: 1 }), repo("bravo", "JavaScript", { stars: 2 })];

  // A fake connection switch: lets a test go "offline" and "online" on demand
  const withSwitch = () => {
    window.__online = true;
    Object.defineProperty(navigator, "onLine", { get: () => window.__online });
  };
  const setOnline = (page, value) => page.evaluate((v) => {
    window.__online = v;
    window.dispatchEvent(new Event(v ? "online" : "offline"));
  }, value);
  const banner = (page) => page.$eval("#connectionBanner", (b) => ({ hidden: b.hidden, text: b.textContent, role: b.getAttribute("role") }));

  await test("offline banner appears when the connection drops and disappears when it returns", async () => {
    const { ctx, page } = await openSite(browser, url, { init: withSwitch });
    assert((await banner(page)).hidden, "hidden while online");
    await setOnline(page, false);
    const offline = await banner(page);
    assert(!offline.hidden && /offline/i.test(offline.text) && offline.role === "status", JSON.stringify(offline));
    await setOnline(page, true);
    const online = await banner(page);
    assert(online.hidden && online.text === "", JSON.stringify(online));
    await ctx.close();
  });

  await test("a page opened while already offline shows the banner at once", async () => {
    const { ctx, page } = await openSite(browser, url, {
      init: () => { Object.defineProperty(navigator, "onLine", { get: () => false }); }
    });
    assert(!(await banner(page)).hidden, "banner visible on load");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("the banner stays on screen (fixed position) and is readable in both themes", async () => {
    for (const dark of [false, true]) {
      const { ctx, page } = await openSite(browser, url, { dark, init: () => { Object.defineProperty(navigator, "onLine", { get: () => false }); } });
      const info = await page.evaluate(() => {
        const b = document.querySelector("#connectionBanner");
        const css = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        return { position: css.position, color: css.color, bg: css.backgroundColor, inView: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, height: document.documentElement.scrollHeight };
      });
      assert(info.position === "fixed" && info.inView, JSON.stringify(info));
      assert(contrast(info.color, info.bg) >= 4.5, (dark ? "dark" : "light") + " contrast " + contrast(info.color, info.bg).toFixed(2));
      await ctx.close();
    }
  });

  await test("coming back online reloads GitHub data that had failed", async () => {
    const { ctx, page } = await openSite(browser, url, {
      init: withSwitch,
      handler: (req, n) => n === 1
        ? req.abort("failed")
        : req.respond({ status: 200, headers: CORS, body: JSON.stringify(REPOS) })
    });
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(() => !document.querySelector("#repoError").hidden);
    await setOnline(page, false);
    await setOnline(page, true);
    await page.waitForFunction(() => document.querySelector("#repoError").hidden && document.querySelectorAll("#repoList .repo-card").length === 2, { timeout: 5000 });
    assert(page.apiCalls === 2, "exactly one automatic retry: " + page.apiCalls);
    await ctx.close();
  });

  await test("coming back online replaces a saved copy with fresh data and removes the notice", async () => {
    const { ctx, page } = await openSite(browser, url, {
      init: () => {
        window.__online = true;
        Object.defineProperty(navigator, "onLine", { get: () => window.__online });
        if (!localStorage.getItem("portfolioRepoCache")) {
          localStorage.setItem("portfolioRepoCache", JSON.stringify({ user: "shahadalzahrani3", savedAt: Date.now() - 3 * 3600000,
            repos: [{ name: "old-copy", description: "", language: "", stars: 0, forks: 0, updated: Date.now() - 864e5, url: "https://github.com/shahadalzahrani3/old-copy" }] }));
        }
      },
      handler: (req, n) => n === 1
        ? req.abort("failed")
        : req.respond({ status: 200, headers: CORS, body: JSON.stringify(REPOS) })
    });
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(() => !document.querySelector("#repoNotice").hidden);
    assert((await page.$eval("#repoList .repo-card h3", (h) => h.textContent)) === "old-copy", "saved copy shown first");
    await setOnline(page, true);
    await page.waitForFunction(() => document.querySelector("#repoNotice").hidden && document.querySelectorAll("#repoList .repo-card").length === 2, { timeout: 5000 });
    await ctx.close();
  });

  await test("coming back online does not call the API when nothing failed, or before the section was reached", async () => {
    let session = await openSite(browser, url, { init: withSwitch, repos: REPOS, scroll: true });
    await setOnline(session.page, false);
    await setOnline(session.page, true);
    await sleep(400);
    assert(session.page.apiCalls === 1, "no extra call after a successful load: " + session.page.apiCalls);
    await session.ctx.close();

    session = await openSite(browser, url, { init: withSwitch, repos: REPOS });
    await setOnline(session.page, false);
    await setOnline(session.page, true);
    await sleep(400);
    assert(session.page.apiCalls === 0, "no call before the section is near: " + session.page.apiCalls);
    await session.ctx.close();
  });

  await test("a real browser offline switch (not just a test stub) shows the banner", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS });
    await page.emulateNetworkConditions({ offline: true, download: 0, upload: 0, latency: 0 });
    await page.waitForFunction(() => !document.querySelector("#connectionBanner").hidden, { timeout: 3000 });
    await page.emulateNetworkConditions(null);
    await page.waitForFunction(() => document.querySelector("#connectionBanner").hidden, { timeout: 3000 });
    await ctx.close();
  });

  await test("404 page: own title, message, one link home with a full address, no external requests", async () => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width: 1100, height: 800 });
    await page.goto(url + "404.html", { waitUntil: "load" });
    const info = await page.evaluate(() => ({
      title: document.title,
      h1: document.querySelector("h1").textContent,
      links: [...document.querySelectorAll("a")].map((a) => a.href),
      robots: document.querySelector('meta[name="robots"]').content,
      lang: document.documentElement.lang,
      scripts: document.scripts.length
    }));
    assert(info.title.startsWith("Page not found") && /does not exist/.test(info.h1), JSON.stringify(info));
    assert(info.links.length === 1 && info.links[0] === "https://shahadalzahrani3.github.io/202323210-shahadalzahrani-assignment4/", "link home: " + info.links);
    assert(info.robots === "noindex" && info.lang === "en" && info.scripts === 0, JSON.stringify(info));
    assert(requests.every((u) => u.startsWith(url)), "only the page itself was requested: " + requests);
    assert(errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await test("404 page: readable in light and dark, fits a 320px phone, link is keyboard-focusable", async () => {
    for (const dark of [false, true]) {
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.setViewport({ width: 320, height: 568, isMobile: true });
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
      await page.goto(url + "404.html", { waitUntil: "load" });
      const c = await page.evaluate(() => {
        const css = (s) => getComputedStyle(document.querySelector(s));
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          text: css("p:not(.code)").color, card: css("main").backgroundColor,
          h1: css("h1").color, linkText: css("a").color, linkBg: css("a").backgroundColor
        };
      });
      const label = dark ? "dark" : "light";
      assert(!c.overflow, label + ": no sideways scrolling");
      assert(contrast(c.text, c.card) >= 4.5 && contrast(c.h1, c.card) >= 4.5 && contrast(c.linkText, c.linkBg) >= 4.5, label + " contrast " + JSON.stringify(c));
      await page.keyboard.press("Tab");
      assert(await page.evaluate(() => document.activeElement.tagName === "A"), label + ": link reachable with Tab");
      await ctx.close();
    }
  });

  await test("a missing address on the test server answers 404 (the real site serves 404.html for this)", async () => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    const response = await page.goto(url + "no/such/page.html");
    assert(response.status() === 404, "status " + response.status());
    await ctx.close();
  });

  const failed = summary();
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
