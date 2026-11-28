// Shared helpers for the browser tests. They drive a real (headless) Chrome
// with puppeteer-core, serve the site from a tiny local server, and replace
// GitHub API responses with mock data so results are repeatable.
const http = require("http");
const os = require("os");
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const ROOT = path.resolve(__dirname, "..");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml"
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let file = decodeURIComponent(req.url.split("?")[0]);
      if (file === "/") file = "/index.html";
      const full = path.join(ROOT, file);
      if (!full.startsWith(ROOT) || !fs.existsSync(full)) { res.writeHead(404); return res.end("nf"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(full)] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: "http://127.0.0.1:" + server.address().port + "/" }));
  });
}

// Find Chrome: use CHROME_PATH if set, otherwise try the usual install locations
function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
  ];
  const found = candidates.find((candidate) => candidate && fs.existsSync(candidate));
  if (!found) {
    throw new Error("Chrome not found. Install Google Chrome or set CHROME_PATH to its executable.");
  }
  return found;
}

async function launch() {
  return puppeteer.launch({
    executablePath: findChrome(),
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
  });
}

// Collects console errors and uncaught exceptions on a page
function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return errors;
}

// Simple test runner
function makeRunner() {
  const results = [];
  return {
    async test(name, fn) {
      try { await fn(); results.push([true, name]); console.log("  PASS  " + name); }
      catch (e) { results.push([false, name, e.message]); console.log("  FAIL  " + name + "\n        " + e.message); }
    },
    summary() {
      const failed = results.filter((r) => !r[0]).length;
      console.log("\n" + (results.length - failed) + "/" + results.length + " passed");
      return failed;
    }
  };
}

function assert(cond, msg) { if (!cond) throw new Error(msg || "assertion failed"); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Where screenshots taken by the tests are saved
const shot = (name) => path.join(os.tmpdir(), name);

// ----- helpers for the Assignment 4 test files -----

const DAY = 864e5;

// One repository in the shape the GitHub API returns
function repo(name, language, options = {}) {
  return {
    name,
    description: options.description === undefined ? "Description of " + name : options.description,
    language,
    stargazers_count: options.stars || 0,
    forks_count: options.forks || 0,
    pushed_at: new Date(Date.now() - (options.days || 5) * DAY).toISOString(),
    html_url: "https://github.com/shahadalzahrani3/" + name
  };
}

const CORS = { "access-control-allow-origin": "*", "content-type": "application/json" };

// Open the site in a fresh browser context.
//   repos:    list returned by the mocked GitHub API
//   handler:  (request, callNumber) => ... to control the API answer yourself
//   init:     function run before the page's own scripts (stubs, saved data)
//   scroll:   scroll to the GitHub section and wait for the data to arrive
async function openSite(browser, url, options = {}) {
  const {
    repos = [], handler = null, init = null, scroll = false,
    width = 1100, height = 900, mobile = false, dark = false
  } = options;

  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();

  await page.setViewport({ width, height, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);

  page.errors = watchErrors(page);
  page.apiCalls = 0;

  if (init) {
    await page.evaluateOnNewDocument(init);
  }

  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const target = req.url();

    if (target.startsWith("https://api.github.com/")) {
      page.apiCalls++;
      if (handler) return handler(req, page.apiCalls);
      return req.respond({ status: 200, headers: CORS, body: JSON.stringify(repos) });
    }

    if (target.startsWith(url)) return req.continue();
    return req.abort(); // nothing else may leave the machine
  });

  await page.goto(url, { waitUntil: "load" });

  if (scroll) {
    await page.evaluate(() => document.querySelector("#github").scrollIntoView());
    await page.waitForFunction(
      () => document.querySelector("#repoList").getAttribute("aria-busy") === "false",
      { timeout: 5000 }
    );
    await settleScroll(page);
  }

  return { ctx, page };
}

// The page scrolls smoothly: wait until it has stopped moving
async function settleScroll(page) {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const now = await page.evaluate(() => Math.round(window.scrollY));
    if (now === last) return;
    last = now;
    await sleep(100);
  }
}

// WCAG contrast ratio between two "rgb(r, g, b)" strings
function contrast(a, b) {
  const lum = (css) => {
    const [r, g, bl] = css.match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

module.exports = {
  startServer, launch, watchErrors, makeRunner, assert, sleep, shot, ROOT,
  repo, openSite, settleScroll, contrast, CORS
};
