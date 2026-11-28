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

module.exports = { startServer, launch, watchErrors, makeRunner, assert, sleep, shot, ROOT };
