// Layout-shift (CLS) regression tests.
// script.js is served 1 second late, so the browser paints the page BEFORE
// JavaScript has filled in the header. This is the worst case for layout
// jumps. Google rates a CLS below 0.1 as "good".
const { startServer, launch, makeRunner, assert, sleep } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Layout shift tests");

  const repoList = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => ({
    name: "repo-" + (i + 1), description: "Two lines of description text for repository number " + (i + 1) + ", long enough to wrap onto a second line in a card.",
    language: "Python", stargazers_count: i, forks_count: 0, pushed_at: new Date(Date.now() - (i + 1) * 8.64e8).toISOString(),
    html_url: "https://github.com/shahadalzahrani3/repo-" + (i + 1)
  })));

  async function measure({ w, h, mobile = false, named = false, filter = false, scroll = false, scriptDelay = 1000, repos = 3, savedCopy = 0 }) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: w, height: h, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
    await page.evaluateOnNewDocument((named, filter, savedCopy) => {
      window.__cls = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
        .observe({ type: "layout-shift", buffered: true });
      if ((named || filter) && !sessionStorage.getItem("seeded")) {
        localStorage.setItem("portfolioState", JSON.stringify({ visitorName: named ? "Shahad" : "", visits: 3, category: filter ? "web" : "all" }));
        sessionStorage.setItem("seeded", "1");
      }
      if (savedCopy && !sessionStorage.getItem("seededCache")) {
        const list = Array.from({ length: savedCopy }, (_, i) => ({ name: "repo-" + (i + 1), description: "Two lines of description text for repository number " + (i + 1) + ", long enough to wrap onto a second line in a card.", language: "Python", stars: 1, forks: 0, updated: Date.now() - (i + 1) * 8.64e8, url: "https://github.com/shahadalzahrani3/repo-" + (i + 1) }));
        localStorage.setItem("portfolioRepoCache", JSON.stringify({ user: "shahadalzahrani3", savedAt: Date.now() - 3600000, repos: list }));
        sessionStorage.setItem("seededCache", "1");
      }
    }, named, filter, savedCopy);
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const u = req.url();
      if (u.startsWith("https://api.github.com/")) { await sleep(350); return req.respond({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: repoList(repos) }); }
      if (u.endsWith("/js/script.js")) { await sleep(scriptDelay); return req.continue(); }
      if (u.startsWith(url)) return req.continue();
      return req.abort();
    });
    await page.goto(url, { waitUntil: "load" });
    await sleep(500);
    if (scroll) { await page.evaluate(() => document.querySelector("#github").scrollIntoView()); await sleep(1500); }
    const cls = await page.evaluate(() => window.__cls);
    await ctx.close();
    return cls;
  }

  const loadCases = [
    ["phone 412px, new visitor", { w: 412, h: 823, mobile: true }],
    ["phone 412px, returning visitor with a saved name", { w: 412, h: 823, mobile: true, named: true }],
    ["phone 360px, returning visitor with a saved name", { w: 360, h: 780, mobile: true, named: true }],
    ["phone 320px, returning visitor with a saved name", { w: 320, h: 640, mobile: true, named: true }],
    ["desktop 1280px, new visitor", { w: 1280, h: 800 }],
    ["desktop 1280px, returning visitor with a saved name", { w: 1280, h: 800, named: true }],
    ["desktop 1280px, returning visitor with a saved filter", { w: 1280, h: 800, filter: true }]
  ];
  for (const [label, opts] of loadCases) {
    await test("page load, late script: " + label + " (CLS <= 0.03)", async () => {
      const cls = await measure(opts);
      assert(cls <= 0.03, "CLS " + cls.toFixed(3));
    });
  }

  const apiCases = [
    ["phone, 6 repositories arrive", { w: 412, h: 823, mobile: true, scroll: true, scriptDelay: 0, repos: 6 }],
    ["phone, 3 repositories arrive", { w: 412, h: 823, mobile: true, scroll: true, scriptDelay: 0, repos: 3 }],
    ["desktop, 6 repositories arrive", { w: 1280, h: 800, scroll: true, scriptDelay: 0, repos: 6 }],
    ["desktop, 3 repositories arrive", { w: 1280, h: 800, scroll: true, scriptDelay: 0, repos: 3 }],
    ["desktop, 8 repositories arrive", { w: 1280, h: 800, scroll: true, scriptDelay: 0, repos: 8 }],
    ["desktop, 8 repositories arrive, returning visitor (placeholders match saved list)", { w: 1280, h: 800, scroll: true, scriptDelay: 0, repos: 8, savedCopy: 8 }]
  ];
  for (const [label, opts] of apiCases) {
    await test("GitHub data arrives: " + label + " (CLS < 0.1)", async () => {
      const cls = await measure(opts);
      assert(cls < 0.1, "CLS " + cls.toFixed(3));
    });
  }

  const failed = summary();
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
