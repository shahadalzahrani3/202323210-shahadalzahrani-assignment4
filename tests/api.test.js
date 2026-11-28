const { startServer, launch, watchErrors, makeRunner, assert, sleep, shot } = require("./lib");

const CORS = { "access-control-allow-origin": "*", "content-type": "application/json" };
const iso = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString();
const mk = (name, o = {}) => ({
  name, description: o.description === undefined ? "Description of " + name : o.description,
  language: o.language === undefined ? null : o.language, stargazers_count: o.stars || 0, forks_count: o.forks || 0,
  pushed_at: iso(o.days || 5), html_url: o.url || "https://github.com/shahadalzahrani3/" + name
});
const GOOD = [
  mk("portfolio-site", { language: "JavaScript", stars: 4, days: 1, description: "My personal web portfolio" }),
  mk("exam-scheduler", { language: "Python", stars: 9, days: 30, description: "Schedules final exams with SQL" }),
  mk("event-app", { language: "JavaScript", stars: 2, days: 10, description: "Event management web app" }),
  mk("data-notes", { language: "Python", stars: 0, days: 3, description: null }),
  mk("docs-only", { language: null, stars: 1, days: 60, description: "Just documentation" }),
  mk("zeta-lab", { language: "HTML", stars: 7, days: 90, description: "Experiments" })
];

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("GitHub API tests (mocked responses in real Chrome)");

  // Create a page whose GitHub API calls are answered by `handler`
  async function pageWith(handler, ctx) {
    ctx = ctx || (await browser.createBrowserContext());
    const page = await ctx.newPage();
    await page.setViewport({ width: 1100, height: 900 });
    page.errors = watchErrors(page);
    page.apiCalls = 0;
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      if (req.url().startsWith("https://api.github.com/")) {
        page.apiCalls++;
        page.lastApiUrl = req.url();
        return handler(req, page.apiCalls);
      }
      if (req.url().startsWith(url)) return req.continue();
      return req.abort(); // block anything else (e.g. favicon)
    });
    return { ctx, page };
  }
  const ok = (data) => (req) => req.respond({ status: 200, headers: CORS, body: JSON.stringify(data) });
  const status = (code, headers = {}) => (req) => req.respond({ status: code, headers: { ...CORS, ...headers }, body: JSON.stringify({ message: "x" }) });
  const goto = (page) => page.goto(url, { waitUntil: "load" });
  const toRepos = (page) => page.evaluate(() => document.querySelector("#github").scrollIntoView());
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
  const names = (page) => page.$$eval("#repoList .repo-card h3", (h) => h.map((x) => x.textContent));
  const waitDone = (page) => page.waitForFunction(() => document.querySelector("#repoList").getAttribute("aria-busy") === "false", { timeout: 4000 });
  const hidden = (page, sel) => page.$eval(sel, (e) => e.hidden);

  await test("lazy loading: no API call until the section is near the screen, then exactly one", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page); await sleep(500);
    assert(page.apiCalls === 0, "calls before scroll: " + page.apiCalls);
    assert((await page.$$(".skeleton")).length === 6, "6 skeleton placeholders on a first visit");
    assert(await page.$eval("#repoSearch", (e) => e.disabled), "controls disabled while loading");
    await toRepos(page); await waitDone(page);
    assert(page.apiCalls === 1, "calls after scroll: " + page.apiCalls);
    assert(page.lastApiUrl.includes("/users/shahadalzahrani3/repos"), page.lastApiUrl);
    assert((await names(page)).length === 6, "6 cards");
    assert(!(await page.$eval("#repoSearch", (e) => e.disabled)), "controls enabled after loading");
    assert(/^Showing 6 of 6 repositories/.test(await text(page, "#repoStatus")), await text(page, "#repoStatus"));
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("cards show name link, language, stars, forks, date, and fallbacks", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page); await toRepos(page); await waitDone(page);
    const info = await page.$$eval("#repoList .repo-card", (cards) => cards.map((c) => ({
      name: c.querySelector("h3 a").textContent, href: c.querySelector("h3 a").href,
      target: c.querySelector("h3 a").target, rel: c.querySelector("h3 a").rel,
      desc: c.querySelector(".repo-desc").textContent, badge: (c.querySelector(".badge") || {}).textContent,
      stars: c.querySelector("[aria-label$='stars']").getAttribute("aria-label"), time: c.querySelector("time").textContent
    })));
    const data = info.find((i) => i.name === "data-notes");
    assert(data.desc === "No description provided.", "null description fallback: " + data.desc);
    const exam = info.find((i) => i.name === "exam-scheduler");
    assert(exam.badge === "Python" && exam.stars === "9 stars", JSON.stringify(exam));
    assert(exam.href === "https://github.com/shahadalzahrani3/exam-scheduler", exam.href);
    assert(exam.target === "_blank" && exam.rel.includes("noopener"), "safe external link");
    assert(/Updated \w{3} \d{1,2}, \d{4}/.test(exam.time), exam.time);
    assert(info.find((i) => i.name === "docs-only").badge === undefined, "no badge when language null");
    await ctx.close();
  });

  await test("sorting: recently updated, most stars, name A-Z", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page); await toRepos(page); await waitDone(page);
    assert((await names(page))[0] === "portfolio-site", "updated first: " + (await names(page))[0]);
    await page.select("#repoSort", "stars");
    assert((await names(page))[0] === "exam-scheduler", "stars first");
    await page.select("#repoSort", "name");
    const n = await names(page);
    assert(JSON.stringify(n) === JSON.stringify([...n].sort((a, b) => a.localeCompare(b))), "alphabetical: " + n);
    await ctx.close();
  });

  await test("language filter + search + sort combine; empty state and clear", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page); await toRepos(page); await waitDone(page);
    const opts = await page.$$eval("#repoLanguage option", (o) => o.map((x) => x.textContent));
    assert(JSON.stringify(opts) === JSON.stringify(["All languages", "HTML", "JavaScript", "Python", "No language detected"]), opts.join("|"));
    await page.select("#repoLanguage", "Python");
    assert((await names(page)).length === 2, "python = 2");
    assert(/Showing 2 of 6/.test(await text(page, "#repoStatus")), "count");
    await page.type("#repoSearch", "EXAMS"); // case-insensitive, matches description
    await sleep(450);
    assert(JSON.stringify(await names(page)) === JSON.stringify(["exam-scheduler"]), "search AND language: " + (await names(page)));
    await page.$eval("#repoSearch", (e) => (e.value = ""));
    await page.type("#repoSearch", "zzzz"); await sleep(450);
    assert((await names(page)).length === 0 && !(await hidden(page, "#repoEmpty")), "empty state");
    await page.click("#repoClear");
    assert((await names(page)).length === 6 && (await hidden(page, "#repoEmpty")), "cleared");
    await page.select("#repoLanguage", "none");
    assert(JSON.stringify(await names(page)) === JSON.stringify(["docs-only"]), "no-language option");
    await ctx.close();
  });

  await test("fresh saved copy is reused (no second API call) and sort choice persists", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page); await toRepos(page); await waitDone(page);
    await page.select("#repoSort", "stars");
    await page.reload({ waitUntil: "load" }); await toRepos(page); await waitDone(page);
    assert(page.apiCalls === 1, "API calls after reload: " + page.apiCalls); // counter persists on the page object across reloads
    assert(await page.$eval("#repoSort", (e) => e.value) === "stars", "sort persisted");
    assert((await names(page))[0] === "exam-scheduler", "sorted by stars after reload");
    await ctx.close();
  });

  // ---------- failures ----------
  const failures = [
    ["404 not found", status(404), /could not be found/],
    ["403 rate limit", status(403, { "x-ratelimit-remaining": "0" }), /limited requests/],
    ["429 too many requests", status(429), /limited requests/],
    ["500 server error", status(500), /having trouble/],
    ["network failure", (req) => req.abort("failed"), /couldn't reach GitHub/],
    ["invalid JSON", (req) => req.respond({ status: 200, headers: CORS, body: "<<not json" }), /could not read/],
    ["JSON that is not a list", ok({ message: "hello" }), /could not read/]
  ];
  for (const [label, handler, pattern] of failures) {
    await test("error handling: " + label + " -> friendly message, no crash", async () => {
      const { ctx, page } = await pageWith(handler);
      await goto(page); await toRepos(page);
      await page.waitForFunction(() => !document.querySelector("#repoError").hidden, { timeout: 4000 });
      const msg = await text(page, "#repoErrorText");
      assert(pattern.test(msg), "message: " + msg);
      assert((await page.$$(".skeleton")).length === 0, "skeleton removed");
      assert(await page.$eval("#repoSearch", (e) => e.disabled), "controls disabled");
      assert(await page.$eval("#repoError a", (a) => a.href) === "https://github.com/shahadalzahrani3", "fallback link");
      assert(!page.errors.some((e) => e.startsWith("pageerror")), page.errors.join("; "));
      await ctx.close();
    });
  }

  await test("Try again button recovers after a failure and ignores double clicks", async () => {
    let fail = true;
    const { ctx, page } = await pageWith((req) => (fail ? status(500)(req) : ok(GOOD)(req)));
    await goto(page); await toRepos(page);
    await page.waitForFunction(() => !document.querySelector("#repoError").hidden, { timeout: 4000 });
    fail = false;
    await page.evaluate(() => { const b = document.querySelector("#repoRetry"); b.click(); b.click(); });
    await waitDone(page);
    await page.waitForFunction(() => document.querySelectorAll("#repoList .repo-card").length === 6, { timeout: 4000 });
    assert(page.apiCalls === 2, "1 failure + exactly 1 retry, got " + page.apiCalls);
    assert(await hidden(page, "#repoError"), "error hidden");
    await ctx.close();
  });

  await test("timeout: a request that never answers ends with a friendly message", async () => {
    const { ctx, page } = await pageWith(() => { /* never respond */ });
    await goto(page); await toRepos(page);
    await page.waitForFunction(() => !document.querySelector("#repoError").hidden, { timeout: 12000 });
    assert(/too long/.test(await text(page, "#repoErrorText")), await text(page, "#repoErrorText"));
    await ctx.close();
  });

  await test("API failure with an older saved copy: shows the copy plus a notice", async () => {
    let fail = false;
    const { ctx, page } = await pageWith((req) => (fail ? status(500)(req) : ok(GOOD)(req)));
    await goto(page); await toRepos(page); await waitDone(page);
    // age the saved copy past the 10-minute limit
    await page.evaluate(() => { const c = JSON.parse(localStorage.getItem("portfolioRepoCache")); c.savedAt -= 3600000; localStorage.setItem("portfolioRepoCache", JSON.stringify(c)); });
    fail = true;
    await page.reload({ waitUntil: "load" }); await toRepos(page); await waitDone(page);
    assert(page.apiCalls === 2, "tried the API again: " + page.apiCalls);
    assert((await names(page)).length === 6, "old data still shown");
    const notice = await text(page, "#repoNotice");
    assert(!(await hidden(page, "#repoNotice")) && /Showing the copy saved at/.test(notice) && /having trouble/.test(notice), notice);
    assert(await hidden(page, "#repoError"), "no error box");
    await ctx.close();
  });

  await test("loading placeholders match the size of the last saved list (avoids layout jumps)", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page);
    await page.evaluate(() => localStorage.setItem("portfolioRepoCache", JSON.stringify({ user: "shahadalzahrani3", savedAt: Date.now() - 3600000, repos: [1, 2, 3, 4].map((i) => ({ name: "r" + i, url: "https://github.com/a/r" + i })) })));
    await page.reload({ waitUntil: "load" }); await sleep(300); // before the section is near the screen
    assert((await page.$$(".skeleton")).length === 4, "4 placeholders, got " + (await page.$$(".skeleton")).length);
    await ctx.close();
  });

  await test("empty account: friendly status, controls hidden", async () => {
    const { ctx, page } = await pageWith(ok([]));
    await goto(page); await toRepos(page); await waitDone(page);
    assert(/No public repositories/.test(await text(page, "#repoStatus")), await text(page, "#repoStatus"));
    assert(await page.$eval("#repoSearch", (e) => e.disabled), "controls disabled");
    assert(await hidden(page, "#repoEmpty"), "no empty-search box");
    await ctx.close();
  });

  await test("security: HTML in API data is shown as text; non-GitHub links are dropped", async () => {
    const evil = [
      mk("<img src=x onerror=window.__xss=1>", { description: "<script>window.__xss=2</script><b>bold</b>", language: "<i>x</i>" }),
      mk("bad-link", { url: "javascript:window.__xss=3" }),
      mk("other-site", { url: "https://evil.example.com/x" }),
      mk("good", {})
    ];
    const { ctx, page } = await pageWith(ok(evil));
    await goto(page); await toRepos(page); await waitDone(page); await sleep(300);
    assert((await page.evaluate(() => window.__xss)) === undefined, "script executed!");
    assert((await page.$$("#repoList img, #repoList script, #repoList b, #repoList i")).length === 0, "no injected elements");
    const n = await names(page);
    assert(n.length === 2 && n.includes("good") && n.includes("<img src=x onerror=window.__xss=1>"), "shown as text: " + JSON.stringify(n));
    await ctx.close();
  });

  await test("tampered saved copy is validated (bad links removed, junk ignored)", async () => {
    const { ctx, page } = await pageWith(ok(GOOD));
    await goto(page);
    await page.evaluate(() => localStorage.setItem("portfolioRepoCache", JSON.stringify({ user: "shahadalzahrani3", savedAt: Date.now(), repos: [{ name: "ok", url: "https://github.com/a/ok" }, { name: "bad", url: "javascript:alert(1)" }, 7, null] })));
    await toRepos(page); await waitDone(page);
    assert(JSON.stringify(await names(page)) === JSON.stringify(["ok"]), "only valid repo shown: " + (await names(page)));
    await page.evaluate(() => localStorage.setItem("portfolioRepoCache", "garbage{"));
    await page.reload({ waitUntil: "load" }); await toRepos(page); await waitDone(page);
    assert((await names(page)).length === 6, "falls back to API when cache is junk");
    assert(page.errors.every((e) => !e.startsWith("pageerror")), page.errors.join("; "));
    await ctx.close();
  });

  await test("layout screenshots (light + dark + error + mobile)", async () => {
    let { ctx, page } = await pageWith(ok(GOOD));
    await goto(page); await toRepos(page); await waitDone(page); await sleep(800);
    await page.screenshot({ path: shot("stage-api-light.png") });
    await page.click("#themeButton"); await sleep(600);
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.screenshot({ path: shot("stage-api-dark.png") });
    await ctx.close();
    ({ ctx, page } = await pageWith(status(500)));
    await page.setViewport({ width: 390, height: 800 });
    await goto(page); await toRepos(page);
    await page.waitForFunction(() => !document.querySelector("#repoError").hidden, { timeout: 4000 }); await sleep(500);
    await page.screenshot({ path: shot("stage-api-error-mobile.png") });
    await ctx.close();
  });

  const failed = summary();
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
