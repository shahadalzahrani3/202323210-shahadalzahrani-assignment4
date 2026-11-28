#!/usr/bin/env node
/*
  Records presentation/demo-video.mp4: a captioned walkthrough of the website.

  It drives a real (headless) Chrome like a visitor would, shows the mouse
  pointer and a caption for each step, then joins the clips with ffmpeg.

  Usage (from the project folder, after "npm install" inside tests/):

    node presentation/record-demo.js
        Uses the local files and SAMPLE GitHub repositories, so the result is
        the same every time and works without internet.

    node presentation/record-demo.js https://your-name.github.io/your-repo/
        Uses the published site and your REAL GitHub repositories.
        (Only the "GitHub fails" scene is simulated, so it can be shown.)

  Needs: Chrome (set CHROME_PATH if it is not found), ffmpeg, and pdftoppm
  (from poppler) for the print-layout picture.
*/

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const { startServer, launch, sleep, CORS } = require(path.join(__dirname, "..", "tests", "lib"));

const LIVE_URL = process.argv[2] || "";
const OUTPUT = path.join(__dirname, "demo-video.mp4");
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "demo-"));
const SIZE = { width: 1280, height: 720 };

// Sample repositories, used only when no live address is given
const DAY = 864e5;
const sample = (name, language, stars, days, description) => ({
  name, description, language,
  stargazers_count: stars, forks_count: 0,
  pushed_at: new Date(Date.now() - days * DAY).toISOString(),
  html_url: "https://github.com/shahadalzahrani3/" + name
});
const SAMPLE_REPOS = [
  sample("sample-web-app", "JavaScript", 5, 2, "Sample: a small web application"),
  sample("sample-data-analysis", "Python", 8, 12, "Sample: charts and statistics"),
  sample("sample-sql-database", "PLpgSQL", 3, 25, "Sample: database design practice"),
  sample("sample-java-practice", "Java", 2, 40, "Sample: object-oriented exercises"),
  sample("sample-css-layouts", "CSS", 1, 18, "Sample: responsive layout experiments"),
  sample("sample-python-tools", "Python", 4, 33, "Sample: small automation scripts"),
  sample("sample-notes", null, 0, 60, "Sample: study notes")
];


/* ---------- what is drawn on top of the page while recording ---------- */

// Runs inside the page before its own scripts. The caption and pointer live
// in "popovers" so they stay visible above the quick-menu dialog.
function injectOverlay() {
  window.addEventListener("DOMContentLoaded", function () {
    const style = document.createElement("style");
    style.textContent =
      "#demo-caption,#demo-cursor{position:fixed;inset:auto;margin:0;border:0;overflow:visible;pointer-events:none}" +
      "#demo-caption{left:50%;bottom:24px;transform:translateX(-50%);max-width:88vw;padding:12px 22px;border-radius:12px;" +
      "background:rgba(20,8,12,.92);color:#fff;font:600 22px/1.35 Arial,sans-serif;text-align:center;opacity:0;transition:opacity .25s}" +
      "#demo-caption.on{opacity:1}#demo-caption.top{bottom:auto;top:24px}" +
      "#demo-cursor{left:-60px;top:-60px;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;" +
      "background:rgba(255,214,102,.55);border:3px solid #ffb703;padding:0;transition:transform .12s}" +
      "#demo-cursor.down{transform:scale(.6)}" +
      "@media (max-width:600px){#demo-caption{font-size:15px;padding:9px 14px;bottom:14px}}";
    document.head.append(style);

    const caption = document.createElement("div");
    caption.id = "demo-caption";
    caption.setAttribute("popover", "manual");
    const cursor = document.createElement("div");
    cursor.id = "demo-cursor";
    cursor.setAttribute("popover", "manual");
    document.body.append(caption, cursor);

    // Showing a popover again moves it to the front of everything
    window.__raise = function () {
      [caption, cursor].forEach(function (node) {
        try { node.hidePopover(); } catch (e) { /* not shown yet */ }
        node.showPopover();
      });
    };
    window.__caption = function (text, top) {
      caption.textContent = text || "";
      caption.classList.toggle("on", Boolean(text));
      caption.classList.toggle("top", Boolean(top));
      window.__raise();
    };

    function move(x, y) { cursor.style.left = x + "px"; cursor.style.top = y + "px"; }
    document.addEventListener("mousemove", function (e) { move(e.clientX, e.clientY); }, true);
    document.addEventListener("mousedown", function () { cursor.classList.add("down"); }, true);
    document.addEventListener("mouseup", function () { cursor.classList.remove("down"); }, true);
    document.addEventListener("touchstart", function (e) {
      move(e.touches[0].clientX, e.touches[0].clientY);
      cursor.classList.add("down");
    }, true);
    document.addEventListener("touchend", function () { cursor.classList.remove("down"); }, true);
    window.__raise();
  });
}


/* ---------- small helpers for "acting" like a visitor ---------- */

// "top" puts the caption at the top of the screen (used while a banner is at the bottom)
const say = async (page, text, pause = 0, top = false) => {
  await page.evaluate((t, onTop) => window.__caption(t, onTop), text, top);
  if (pause) await sleep(pause);
};
const raise = (page) => page.evaluate(() => window.__raise());

async function glide(page, selector) {
  const handle = await page.$(selector);
  if (!handle) throw new Error("Not found: " + selector);
  await handle.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "smooth" }));
  await sleep(900);
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 22 });
  await sleep(180);
  return box;
}

async function click(page, selector) {
  await glide(page, selector);
  await page.mouse.down();
  await sleep(90);
  await page.mouse.up();
  await sleep(350);
}

const type = (page, text, delay = 85) => page.keyboard.type(text, { delay });

async function shortcut(page) {
  await page.keyboard.down("Control");
  await page.keyboard.press("k");
  await page.keyboard.up("Control");
  await sleep(250);
  await raise(page);
}

const scrollToSection = async (page, id) => {
  await page.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "smooth" }), id);
  await sleep(1100);
};

// ffmpeg: turn any clip or picture into the common format used for joining
function encode(args, out) {
  const filter =
    "fps=30,scale=" + SIZE.width + ":" + SIZE.height + ":force_original_aspect_ratio=decrease," +
    "pad=" + SIZE.width + ":" + SIZE.height + ":(ow-iw)/2:(oh-ih)/2:color=0x1f0d13,format=yuv420p";
  const result = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args, "-vf", filter,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-movflags", "+faststart", out], { stdio: "inherit" });
  if (result.status !== 0) throw new Error("ffmpeg failed for " + out);
  return out;
}

async function titleCard(browser, name, html, seconds) {
  const page = await browser.newPage();
  await page.setViewport(SIZE);
  await page.setContent(
    "<style>*{box-sizing:border-box;margin:0}body{width:1280px;height:720px;font-family:Arial,sans-serif;color:#fff;" +
    "background:linear-gradient(135deg,#800020,#9b2c4f);display:flex;flex-direction:column;justify-content:center;" +
    "align-items:center;text-align:center;padding:0 90px}h1{font-size:60px;margin-bottom:18px}h2{font-size:30px;font-weight:normal;" +
    "color:#ffe0e8;margin-bottom:34px}p{font-size:24px;color:#f7e0e8;line-height:1.7}.chip{display:inline-block;background:#f8d7e2;" +
    "color:#800020;font-weight:bold;padding:6px 18px;border-radius:999px;margin:5px;font-size:22px}</style>" + html);
  const png = path.join(WORK, name + ".png");
  await page.screenshot({ path: png });
  await page.close();
  return encode(["-loop", "1", "-framerate", "30", "-t", String(seconds), "-i", png], path.join(WORK, name + ".mp4"));
}


/* ---------- the recording ---------- */

(async () => {
  const local = LIVE_URL ? null : await startServer();
  const base = LIVE_URL || local.url;
  const browser = await launch();
  const clips = [];

  // Stay in control of what the GitHub API answers (only the live mode passes it through)
  let failApi = false;
  let apiDelay = 0;

  async function newPage(viewport, mobile) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ ...viewport, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    await page.evaluateOnNewDocument(injectOverlay);
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const address = req.url();
      if (address.startsWith("https://api.github.com/")) {
        if (apiDelay) await sleep(apiDelay);
        if (failApi) return req.respond({ status: 500, headers: CORS, body: "{}" });
        if (LIVE_URL) return req.continue();
        return req.respond({ status: 200, headers: CORS, body: JSON.stringify(SAMPLE_REPOS) });
      }
      if (address.startsWith(base)) return req.continue();
      return req.abort();
    });
    await page.goto(base, { waitUntil: "load" });
    await sleep(500);
    return { ctx, page };
  }

  try {
    // ----- opening card -----
    clips.push(await titleCard(browser, "intro",
      "<h1>Personal Web Application</h1><h2>Shahad Alzahrani &middot; 202323210</h2>" +
      "<p>Final project: a live demonstration</p><p><span class='chip'>HTML</span><span class='chip'>CSS</span>" +
      "<span class='chip'>JavaScript</span><span class='chip'>GitHub API</span></p>", 4));

    // ----- main walkthrough (desktop) -----
    {
      const { ctx, page } = await newPage(SIZE, false);
      const recorder = await page.screencast({ path: path.join(WORK, "desktop-raw.mp4") });

      await say(page, "1. The home page: greeting, visit counter and a live time-on-site timer", 3200);

      await say(page, "State management: the visitor's name is saved and used in the greeting");
      await click(page, "#visitorName");
      await type(page, "Sara");
      await click(page, "#visitorForm button");
      await sleep(1800);

      await say(page, "Light and dark themes are remembered between visits");
      await click(page, "#themeButton");
      await sleep(2200);
      await click(page, "#themeButton");
      await sleep(1200);

      // Projects: combined filters, sorting, messages for each level
      await say(page, "2. Projects: filter by category and level, then sort");
      await scrollToSection(page, "projects");
      await sleep(1200);
      await click(page, '.filter-btn[data-value="beginner"]');
      await say(page, "Beginner level: a different message and only the matching project", 2200);
      await click(page, '.filter-btn[data-value="advanced"]');
      await say(page, "Advanced level: the other project, with its own message", 2200);
      await click(page, '.filter-btn[data-value="web"]');
      await say(page, "Rules combine: Web + Advanced matches nothing, so a helpful message appears", 2400);
      await click(page, "#noProjectsReset");
      await click(page, "#projectSort");
      await page.select("#projectSort", "oldest");
      await say(page, "Sorting by oldest first re-orders the cards", 2000);
      await click(page, "#resetFilters");

      // GitHub API
      await say(page, "3. GitHub section: loaded live from the GitHub REST API");
      apiDelay = 1800; // slow it down so the loading placeholders can be seen
      await scrollToSection(page, "github");
      await sleep(1600);
      apiDelay = 0;
      await say(page, LIVE_URL
        ? "Totals and a language chart are calculated from the real data"
        : "Totals and a language chart are calculated from the data (sample data in this recording)", 2400);
      await glide(page, ".lang-seg:nth-child(1)");
      await sleep(500);
      await glide(page, ".lang-seg:nth-child(2)");
      await sleep(500);
      await click(page, ".lang-details summary");
      await say(page, "The same numbers are available as a table, so colour is never the only clue", 2600);
      await click(page, "#repoSearch");
      await type(page, "web");
      await say(page, "Search, language filter and sorting work on the repository list", 2200);
      await page.$eval("#repoSearch", (input) => { input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true })); });
      await sleep(600);
      await click(page, "#repoSort");
      await page.select("#repoSort", "stars");
      await sleep(1600);

      // Innovation: quick menu
      await say(page, "4. New feature: the Quick Menu. Press Ctrl+K from anywhere");
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      await sleep(1200);
      await shortcut(page);
      await sleep(900);
      await type(page, "dark");
      await say(page, "Type to search the commands, press Enter to run one", 1800);
      await page.keyboard.press("Enter");
      await sleep(1800);
      await shortcut(page);
      await type(page, "contact");
      await sleep(900);
      await page.keyboard.press("Enter");
      await sleep(1600);

      // Contact form
      await say(page, "5. Contact form: every field is checked before anything is sent");
      await click(page, "#submitButton");
      await say(page, "Empty fields: clear messages next to each field", 2600);
      await click(page, "#email");
      await type(page, "sara@");
      await click(page, "#message");
      await say(page, "Invalid email: caught as soon as the field is left", 2400);
      await click(page, "#email");
      await type(page, "example.com");
      await click(page, "#message");
      await type(page, "Hi! I really liked your projects.");
      await say(page, "Live character counter; the draft is saved if the page is closed", 2200);
      await click(page, "#submitButton");
      await sleep(2600);

      // Failure handling
      await say(page, "6. When things go wrong: GitHub is down, so the last saved copy is shown");
      failApi = true;
      await click(page, ".lang-details summary"); // close the table so the notice below is in view
      await shortcut(page);
      await type(page, "refresh");
      await sleep(500);
      await page.keyboard.press("Enter");
      await sleep(1500);
      await glide(page, "#repoNotice");
      await sleep(3200);
      await say(page, "The device goes offline: a banner explains what will not work", 0, true);
      await page.emulateNetworkConditions({ offline: true, download: 0, upload: 0, latency: 0 });
      await sleep(3200);
      failApi = false;
      await say(page, "Back online: the GitHub data refreshes by itself", 0, true);
      await page.emulateNetworkConditions(null);
      await sleep(3600);

      await say(page, "");
      await recorder.stop();
      await ctx.close();
      clips.push(encode(["-i", path.join(WORK, "desktop-raw.mp4")], path.join(WORK, "desktop.mp4")));
    }

    // ----- phone layout -----
    {
      const { ctx, page } = await newPage({ width: 390, height: 844 }, true);
      const recorder = await page.screencast({ path: path.join(WORK, "phone-raw.mp4") });

      await say(page, "7. Responsive: the same site on a phone", 2800);
      await page.evaluate(() => document.getElementById("projects").scrollIntoView({ behavior: "smooth" }));
      await sleep(1800);
      await page.evaluate(() => document.getElementById("github").scrollIntoView({ behavior: "smooth" }));
      await sleep(2800);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      await sleep(1800);
      await page.tap("#paletteButton");
      await sleep(600);
      await raise(page);
      await say(page, "The Quick Menu works by touch too", 1800);
      await type(page, "advanced", 110);
      await sleep(500);
      await page.keyboard.press("Enter");
      await sleep(2400);
      await say(page, "");
      await recorder.stop();
      await ctx.close();
      clips.push(encode(["-i", path.join(WORK, "phone-raw.mp4")], path.join(WORK, "phone.mp4")));
    }

    // ----- print layout (a picture of the PDF) -----
    {
      const { ctx, page } = await newPage(SIZE, false);
      await page.emulateMediaType("print");
      const pdf = path.join(WORK, "print.pdf");
      await page.pdf({ path: pdf, format: "A4", printBackground: true });
      await ctx.close();
      spawnSync("pdftoppm", ["-png", "-r", "70", "-f", "1", "-l", "1", pdf, path.join(WORK, "print")]);
      const png = fs.readdirSync(WORK).find((f) => /^print-.*\.png$/.test(f));
      if (png) {
        const data = fs.readFileSync(path.join(WORK, png)).toString("base64");
        clips.push(await titleCard(browser, "print",
          "<h2 style='margin-bottom:10px'>8. Print or save as PDF: a clean one-page r&eacute;sum&eacute;</h2>" +
          "<img style='height:560px;border:1px solid #fff;box-shadow:0 8px 30px rgba(0,0,0,.4)' src='data:image/png;base64," + data + "'>", 5));
      }
    }

    // ----- closing card -----
    clips.push(await titleCard(browser, "outro",
      "<h1>Thank you</h1><h2>Shahad Alzahrani &middot; 202323210</h2>" +
      "<p>github.com/shahadalzahrani3/202323210-shahadalzahrani-assignment4</p>" +
      "<p>shahadalzahrani3.github.io/202323210-shahadalzahrani-assignment4/</p>", 4));

    // ----- join everything -----
    const list = path.join(WORK, "list.txt");
    fs.writeFileSync(list, clips.map((c) => "file '" + c.replace(/'/g, "'\\''") + "'").join("\n"));
    const joined = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list,
      "-c", "copy", "-movflags", "+faststart", OUTPUT], { stdio: "inherit" });
    if (joined.status !== 0) throw new Error("Joining the clips failed");

    const size = (fs.statSync(OUTPUT).size / 1048576).toFixed(1);
    console.log("Saved " + path.relative(process.cwd(), OUTPUT) + " (" + size + " MB)");

  } finally {
    await browser.close();
    if (local) local.server.close();
    fs.rmSync(WORK, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
