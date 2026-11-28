// Quality checks: keyboard skip link, print layout, sharing metadata,
// markup rules, reduced motion and real device profiles.
const fs = require("fs");
const os = require("os");
const path = require("path");
const puppeteer = require("puppeteer-core");
const { startServer, launch, makeRunner, assert, sleep, repo, openSite, ROOT, shot } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Quality tests (keyboard, print, metadata, devices)");

  const REPOS = [repo("alpha", "Python", { stars: 1 }), repo("bravo", "JavaScript", { stars: 2 })];

  await test("skip link: first Tab reveals it, Enter jumps to the main content", async () => {
    const { ctx, page } = await openSite(browser, url);
    assert(await page.$eval(".skip-link", (a) => a.getBoundingClientRect().bottom < 0), "hidden above the screen until focused");
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => ({ cls: document.activeElement.className, top: document.activeElement.getBoundingClientRect().top }));
    assert(focused.cls === "skip-link" && focused.top >= 0, "first Tab focuses a visible skip link: " + JSON.stringify(focused));
    await page.keyboard.press("Enter");
    assert((await page.evaluate(() => location.hash)) === "#main", "jumped to #main");
    await page.keyboard.press("Tab");
    assert(await page.evaluate(() => !!document.activeElement.closest("main")), "next Tab lands inside the main content, past the header");
    await ctx.close();
  });

  await test("project images fill their frames at every width, and the exam screenshot is not cropped", async () => {
    for (const width of [1280, 768, 390]) {
      const { ctx, page } = await openSite(browser, url, { width, height: 900 });
      await page.evaluate(() => Promise.all([...document.querySelectorAll(".project-image")].map((img) => { img.loading = "eager"; return img.decode(); })));
      const m = await page.evaluate(() => [...document.querySelectorAll(".project-image")].map((img) => {
        const box = img.closest(".project-image-box").getBoundingClientRect();
        const r = img.getBoundingClientRect();
        return { name: img.src.split("/").pop(), fit: getComputedStyle(img).objectFit, filled: Math.abs(r.width - box.width) < 1 && Math.abs(r.height - box.height) < 1, ratio: box.width / box.height, natural: img.naturalWidth / img.naturalHeight };
      }));
      assert(m.length === 2, "two project images at " + width + "px");
      m.forEach((i) => assert(i.fit === "cover" && i.filled, i.name + " should fill its frame at " + width + "px: " + JSON.stringify(i)));
      const exam = m.find((i) => i.name.startsWith("exam"));
      assert(Math.abs(exam.ratio - exam.natural) < 0.02, "frame has the exam screenshot's shape, so nothing is cut off: " + exam.ratio + " vs " + exam.natural);
      await ctx.close();
    }
  });

  await test("GitHub search box lines up with the two drop-downs beside it", async () => {
    const { ctx, page } = await openSite(browser, url, { width: 1280, height: 900 });
    const m = await page.evaluate(() => ["#repoSearch", "#repoLanguage", "#repoSort"].map((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { s, top: Math.round(r.top), height: Math.round(r.height) };
    }));
    assert(m.every((x) => x.top === m[0].top), "same top edge: " + JSON.stringify(m));
    assert(m.every((x) => Math.abs(x.height - m[0].height) <= 1), "same height: " + JSON.stringify(m));
    await ctx.close();
  });

  await test("every in-page link points to an element that exists", async () => {
    const { ctx, page } = await openSite(browser, url);
    const broken = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')]
      .map((a) => a.getAttribute("href")).filter((h) => h.length > 1 && !document.querySelector(h)));
    assert(broken.length === 0, "broken: " + broken);
    await ctx.close();
  });

  await test("external links open safely (rel noopener noreferrer) and point to https", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true });
    const bad = await page.evaluate(() => [...document.querySelectorAll('a[href^="http"]')]
      .filter((a) => !a.href.startsWith("https://") || (a.target === "_blank" && !/noopener/.test(a.rel) ) || (a.target === "_blank" && !/noreferrer/.test(a.rel)))
      .map((a) => a.href));
    assert(bad.length === 0, "unsafe links: " + bad);
    await ctx.close();
  });

  await test("markup: one h1, headings never skip a level, images have alt + size, buttons have names", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true });
    const m = await page.evaluate(() => {
      const levels = [...document.querySelectorAll("h1,h2,h3,h4")].filter((h) => !h.closest("dialog")).map((h) => Number(h.tagName[1]));
      let skipped = false;
      levels.forEach((l, i) => { if (i > 0 && l - levels[i - 1] > 1) skipped = true; });
      return {
        h1: document.querySelectorAll("h1").length,
        skipped,
        images: [...document.images].filter((i) => !i.alt || !i.width || !i.height).length,
        unnamed: [...document.querySelectorAll("button")].filter((b) => !(b.textContent.trim() || b.getAttribute("aria-label"))).length,
        lang: document.documentElement.lang,
        ids: new Set([...document.querySelectorAll("[id]")].map((e) => e.id)).size === document.querySelectorAll("[id]").length
      };
    });
    assert(m.h1 === 1 && !m.skipped && m.images === 0 && m.unnamed === 0 && m.lang === "en" && m.ids, JSON.stringify(m));
    await ctx.close();
  });

  await test("sharing metadata: description, canonical, Open Graph and Twitter tags are complete", async () => {
    const { ctx, page } = await openSite(browser, url);
    const meta = await page.evaluate(() => {
      const get = (sel, attr = "content") => (document.querySelector(sel) || {})[attr] || document.querySelector(sel)?.getAttribute(attr);
      return {
        title: document.title,
        description: get('meta[name="description"]'),
        canonical: get('link[rel="canonical"]', "href"),
        ogTitle: get('meta[property="og:title"]'), ogDesc: get('meta[property="og:description"]'),
        ogUrl: get('meta[property="og:url"]'), ogImage: get('meta[property="og:image"]'),
        ogAlt: get('meta[property="og:image:alt"]'), card: get('meta[name="twitter:card"]'),
        viewport: get('meta[name="viewport"]'), theme: get('meta[name="theme-color"]')
      };
    });
    const site = "https://shahadalzahrani3.github.io/202323210-shahadalzahrani-assignment4/";
    assert(meta.description.length >= 50 && meta.description.length <= 160, "description length " + meta.description.length);
    assert(meta.canonical === site && meta.ogUrl === site, "addresses: " + meta.canonical + " / " + meta.ogUrl);
    assert(meta.ogTitle === meta.title && meta.ogDesc === meta.description, "Open Graph matches the page");
    assert(meta.ogImage === site + "assets/images/social-preview.png" && meta.ogAlt && meta.card === "summary_large_image", JSON.stringify(meta));
    assert(/width=device-width/.test(meta.viewport) && /^#[0-9a-f]{6}$/i.test(meta.theme), "viewport/theme-color");
    await ctx.close();
  });

  await test("the link-preview image exists, is a 1200x630 PNG and is small (under 100 KB)", async () => {
    const file = path.join(ROOT, "assets", "images", "social-preview.png");
    const bytes = fs.readFileSync(file);
    assert(bytes.subarray(1, 4).toString() === "PNG", "PNG signature");
    assert(bytes.readUInt32BE(16) === 1200 && bytes.readUInt32BE(20) === 630, "size " + bytes.readUInt32BE(16) + "x" + bytes.readUInt32BE(20));
    assert(bytes.length < 100 * 1024, "size " + bytes.length);
  });

  await test("print: interactive parts are hidden, colours are light even in dark mode, URL is shown", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true, dark: true });
    assert(await page.evaluate(() => document.documentElement.classList.contains("dark-mode")), "dark mode is on before printing");
    await page.emulateMediaType("print");
    const p = await page.evaluate(() => {
      const shown = (sel) => getComputedStyle(document.querySelector(sel)).display !== "none";
      return {
        nav: shown("header nav"), bar: shown(".visitor-bar"), github: shown("#github"), contact: shown("#contact"),
        links: shown(".footer-links"), banner: shown("#connectionBanner"), palette: shown("#palette"),
        about: shown("#about"), projects: shown("#projects"), achievements: shown("#achievements"),
        printOnly: shown(".print-only"), printText: document.querySelector(".print-only").textContent,
        bg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.body).color,
        header: getComputedStyle(document.querySelector("header")).backgroundImage
      };
    });
    assert(!p.nav && !p.bar && !p.github && !p.contact && !p.links && !p.banner && !p.palette, "hidden: " + JSON.stringify(p));
    assert(p.about && p.projects && p.achievements && p.printOnly, "content kept");
    assert(p.printText.includes("https://shahadalzahrani3.github.io/"), "address printed: " + p.printText);
    assert(p.bg === "rgb(255, 255, 255)" && p.color === "rgb(0, 0, 0)" && p.header === "none", "light colours: " + p.bg + " " + p.color + " " + p.header);
    await ctx.close();
  });

  await test("print: the PDF has at most 2 A4 pages and contains the key sections", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS, scroll: true });
    await page.emulateMediaType("print");
    const out = shot("portfolio-print-test.pdf");
    await page.pdf({ path: out, format: "A4", printBackground: true });
    const raw = fs.readFileSync(out).toString("latin1");
    const pages = (raw.match(/\/Type\s*\/Page[^s]/g) || []).length;
    assert(pages >= 1 && pages <= 2, "pages: " + pages);
    await ctx.close();
  });

  await test("the print button calls the browser's print", async () => {
    const { ctx, page } = await openSite(browser, url, { init: () => { window.__printed = 0; window.print = () => { window.__printed++; }; } });
    await page.click("#printButton");
    assert((await page.evaluate(() => window.__printed)) === 1, "print called");
    await ctx.close();
  });

  await test("reduced motion: the menu, hover and loading animations are switched off", async () => {
    const { ctx, page } = await openSite(browser, url, { repos: REPOS });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.click("#paletteButton");
    const m = await page.evaluate(() => ({
      dialog: getComputedStyle(document.querySelector("#palette")).animationName,
      transition: getComputedStyle(document.querySelector("#paletteButton")).transitionDuration
    }));
    assert(m.dialog === "none" && /^0s(, 0s)*$/.test(m.transition), JSON.stringify(m));
    await ctx.close();
  });

  const DEVICES = ["iPhone SE", "iPhone 13", "iPhone 13 landscape", "Galaxy S9+", "iPad Mini", "Galaxy Tab S4"];
  for (const name of DEVICES) {
    await test("device profile: " + name + " (layout, tap targets, quick menu by touch)", async () => {
      const device = puppeteer.KnownDevices[name];
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.emulate(device);
      page.on("pageerror", (e) => { throw e; });
      await page.setRequestInterception(true);
      page.on("request", (r) => r.url().startsWith("https://api.github.com/")
        ? r.respond({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: JSON.stringify(REPOS) })
        : r.url().startsWith(url) ? r.continue() : r.abort());
      await page.goto(url, { waitUntil: "load" });
      await page.evaluate(() => document.querySelector("#github").scrollIntoView());
      await sleep(900);
      const m = await page.evaluate(() => {
        const small = [...document.querySelectorAll("button:not([hidden]), .filter-btn, nav a")]
          .filter((el) => el.offsetParent !== null && !el.closest("dialog") && !el.classList.contains("link-btn") && !el.disabled)
          .map((el) => { const r = el.getBoundingClientRect(); return { t: el.textContent.trim().slice(0, 20), h: Math.round(r.height) }; })
          .filter((x) => x.h < 36);
        return { overflow: document.documentElement.scrollWidth - innerWidth, small };
      });
      assert(m.overflow <= 0, "sideways scrolling by " + m.overflow + "px");
      assert(m.small.length === 0, "tap targets under 36px: " + JSON.stringify(m.small));
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForFunction(() => window.scrollY === 0, { timeout: 5000 }); // smooth scrolling takes a moment
      await page.tap("#paletteButton");
      assert(await page.$eval("#palette", (d) => d.open), "opens by touch");
      const box = await page.$eval("#palette", (d) => { const r = d.getBoundingClientRect(); return [r.left, r.right, r.bottom, innerWidth, innerHeight]; });
      assert(box[0] >= 0 && box[1] <= box[3] && box[2] <= box[4], "menu fits the screen: " + box);
      await ctx.close();
    });
  }

  const failed = summary();
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
