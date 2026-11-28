const fs = require("fs");
const { startServer, launch, watchErrors, makeRunner, assert, sleep, ROOT, shot } = require("./lib");

(async () => {
  const { server, url } = await startServer();
  const browser = await launch();
  const { test, summary } = makeRunner();
  console.log("Contact form tests");

  const ENDPOINT = "https://forms.example.test/send";
  // Open a page. If `endpoint` is true the script is served with a form service URL configured.
  async function open(endpoint, formHandler) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1100, height: 900 });
    page.errors = watchErrors(page);
    page.posts = [];
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const u = req.url();
      if (u === ENDPOINT) { page.posts.push(req.postData()); return formHandler(req); }
      if (u.startsWith("https://api.github.com/")) return req.respond({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" });
      if (endpoint && u.endsWith("/js/script.js")) {
        const js = fs.readFileSync(ROOT + "/js/script.js", "utf8").replace('formEndpoint: ""', 'formEndpoint: "' + ENDPOINT + '"');
        return req.respond({ status: 200, contentType: "text/javascript", body: js });
      }
      if (u.startsWith(url)) return req.continue();
      return req.abort();
    });
    await page.goto(url, { waitUntil: "load" });
    return { ctx, page };
  }
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
  const type = async (page, sel, value) => { await page.$eval(sel, (e) => (e.value = "")); await page.type(sel, value); };
  const fill = async (page, n, e, m) => { await type(page, "#name", n); await type(page, "#email", e); await type(page, "#message", m); };
  const submit = (page) => page.click("#submitButton");
  const err = (page, f) => text(page, "#" + f + "Error");
  const GOOD = ["Lama Alzahrani", "lama@example.com", "Hello Shahad, I loved your portfolio!"];
  const ls = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
  const noop = (req) => req.respond({ status: 200, headers: { "access-control-allow-origin": "*" }, body: "{}" });

  await test("empty submit: every field flagged, summary shown, focus on first invalid field, nothing sent", async () => {
    const { ctx, page } = await open(false, noop);
    await submit(page);
    assert(/enter your name/i.test(await err(page, "name")), "name error");
    assert(/enter your email/i.test(await err(page, "email")), "email error");
    assert(/write a message/i.test(await err(page, "message")), "message error");
    assert(await page.$$eval("[aria-invalid='true']", (e) => e.length) === 3, "3 aria-invalid");
    assert(/fix the 3 highlighted fields/.test(await text(page, "#formMessage")), await text(page, "#formMessage"));
    assert(await page.evaluate(() => document.activeElement.id) === "name", "focus on name");
    assert(await ls(page, "portfolioLastMessage") === null, "no cooldown set");
    await ctx.close();
  });

  await test("name rules", async () => {
    const { ctx, page } = await open(false, noop);
    const cases = [["A", /at least 2/], ["John3", /only contain letters/], ["<b>x</b>", /only contain letters/], ["Al", ""], ["Mary-Anne O'Neil", ""], ["شهد الزهراني", ""], ["x".repeat(51), /50 characters/]];
    for (const [value, expected] of cases) {
      await page.$eval("#name", (e, v) => { e.maxLength = 200; e.value = v; }, value);
      await submit(page);
      const got = await err(page, "name");
      assert(expected === "" ? got === "" : expected.test(got), JSON.stringify(value) + " -> " + JSON.stringify(got));
    }
    await ctx.close();
  });

  await test("email rules: valid and invalid addresses", async () => {
    const { ctx, page } = await open(false, noop);
    const valid = ["name@example.com", "first.last+tag@sub.example.co.uk", "a_b-c@my-site.org", "x@y.io"];
    const invalid = ["plain", "a@b", "a@b.c", "a..b@c.com", ".a@c.com", "a.@c.com", "a b@c.com", "x@@y.com", "x@-bad.com", "x@bad-.com", "@example.com", "a@example.123", "a@.com", "a@com."];
    for (const v of valid) { await page.$eval("#email", (e, x) => (e.value = x), v); await submit(page); assert((await err(page, "email")) === "", "should be valid: " + v + " -> " + (await err(page, "email"))); }
    for (const v of invalid) { await page.$eval("#email", (e, x) => (e.value = x), v); await submit(page); assert((await err(page, "email")) !== "", "should be invalid: " + v); }
    await ctx.close();
  });

  await test("message rules: too short, single word, too long, valid", async () => {
    const { ctx, page } = await open(false, noop);
    const set = (v) => page.$eval("#message", (e, x) => { e.maxLength = 2000; e.value = x; }, v);
    await set("short"); await submit(page);
    assert(/too short \(5 of at least 10/.test(await err(page, "message")), await err(page, "message"));
    await set("onewordonly"); await submit(page);
    assert(/at least two words/.test(await err(page, "message")), await err(page, "message"));
    await set("word ".repeat(101)); await submit(page);
    assert(/too long/.test(await err(page, "message")), await err(page, "message"));
    await set("This is a fine message"); await submit(page);
    assert((await err(page, "message")) === "", "valid message");
    await ctx.close();
  });

  await test("live feedback: error after leaving a filled field, clears while typing the fix; empty blur is quiet", async () => {
    const { ctx, page } = await open(false, noop);
    await page.focus("#email"); await page.focus("#name"); // blur empty email
    assert((await err(page, "email")) === "", "no error for untouched empty field");
    await page.type("#email", "not-an-email"); await page.focus("#name");
    assert(/valid email/.test(await err(page, "email")), "error on blur");
    await page.focus("#email"); await page.keyboard.press("End");
    await page.keyboard.type("@x.com"); // not-an-email@x.com is valid
    assert((await err(page, "email")) === "", "error cleared as the visitor fixes it");
    assert(await page.$eval("#email", (e) => e.getAttribute("aria-invalid")) === null, "aria-invalid removed");
    await ctx.close();
  });

  await test("character counter and near-limit warning", async () => {
    const { ctx, page } = await open(false, noop);
    await page.type("#message", "hello");
    assert(await text(page, "#messageCounter") === "5 / 500", await text(page, "#messageCounter"));
    await page.$eval("#message", (e) => { e.value = "a".repeat(460); e.dispatchEvent(new Event("input", { bubbles: true })); });
    assert(await page.$eval("#messageCounter", (e) => e.classList.contains("near-limit")), "near-limit");
    // maxlength stops typing past 500
    await page.$eval("#message", (e) => { e.value = "a".repeat(500); });
    await page.focus("#message"); await page.keyboard.press("End"); await page.keyboard.type("zzz");
    assert((await page.$eval("#message", (e) => e.value.length)) === 500, "cannot exceed 500");
    await ctx.close();
  });

  await test("valid submit (demo mode): sending state, success text, form + draft cleared, nothing posted", async () => {
    const { ctx, page } = await open(false, noop);
    await fill(page, ...GOOD);
    await sleep(500); // draft saved
    assert(await ls(page, "portfolioDraft") !== null, "draft saved");
    await submit(page);
    assert(await page.$eval("#submitButton", (b) => b.disabled && b.textContent.trim() === "Sending..."), "sending state");
    await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("success"), { timeout: 3000 });
    const msg = await text(page, "#formMessage");
    assert(msg.includes("Thank you, Lama Alzahrani!") && /Demo mode/.test(msg), msg);
    assert(await page.$eval("#submitButton", (b) => !b.disabled && b.textContent.trim() === "Send Message"), "button restored");
    assert((await page.$eval("#name", (e) => e.value)) === "" && (await page.$eval("#message", (e) => e.value)) === "", "form cleared");
    assert(await text(page, "#messageCounter") === "0 / 500", "counter reset");
    assert(await ls(page, "portfolioDraft") === null, "draft cleared");
    assert(page.posts.length === 0, "nothing posted in demo mode");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("cooldown: second message right away is blocked, allowed after the wait", async () => {
    const { ctx, page } = await open(false, noop);
    await fill(page, ...GOOD); await submit(page);
    await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("success"), { timeout: 3000 });
    await fill(page, ...GOOD); await submit(page);
    const msg = await text(page, "#formMessage");
    assert(/wait \d+ seconds? before sending another/.test(msg), msg);
    assert(await page.$eval("#formMessage", (e) => e.classList.contains("error")), "error style");
    assert((await page.$eval("#name", (e) => e.value)) === GOOD[0], "text kept");
    await page.evaluate(() => localStorage.setItem("portfolioLastMessage", String(Date.now() - 31000)));
    await submit(page);
    await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("success"), { timeout: 3000 });
    await page.evaluate(() => localStorage.setItem("portfolioLastMessage", String(Date.now() + 999999999))); // tampered future time
    await fill(page, ...GOOD); await submit(page);
    assert(/wait (\d+) seconds?/.test(await text(page, "#formMessage")) && +/wait (\d+)/.exec(await text(page, "#formMessage"))[1] <= 30, "tampered timestamp is capped at 30s");
    await ctx.close();
  });

  await test("spam trap: filled hidden field gets a fake success and sets no cooldown", async () => {
    const { ctx, page } = await open(true, noop);
    await fill(page, ...GOOD);
    await page.$eval("#website", (e) => (e.value = "http://spam.example"));
    await submit(page);
    assert(/Thank you! Your message has been received/.test(await text(page, "#formMessage")), await text(page, "#formMessage"));
    assert(page.posts.length === 0, "bot submission not forwarded");
    assert(await ls(page, "portfolioLastMessage") === null, "no cooldown");
    assert(await page.$eval(".hp-field", (e) => e.getAttribute("aria-hidden")) === "true", "hidden from screen readers");
    await ctx.close();
  });

  await test("draft is restored after a reload; name is prefilled from the saved visitor name", async () => {
    const { ctx, page } = await open(false, noop);
    await type(page, "#email", "draft@example.com"); await type(page, "#message", "Unsent draft text here");
    await sleep(600);
    await page.reload({ waitUntil: "load" });
    assert(await page.$eval("#email", (e) => e.value) === "draft@example.com", "email restored");
    assert(await page.$eval("#message", (e) => e.value) === "Unsent draft text here", "message restored");
    assert(await text(page, "#messageCounter") === "22 / 500", "counter restored: " + (await text(page, "#messageCounter")));
    assert(await page.$eval("#name", (e) => e.value) === "", "name still empty");
    await page.type("#visitorName", "Lama"); await page.click("#visitorForm button");
    assert(await page.$eval("#name", (e) => e.value) === "Lama", "name prefilled");
    await type(page, "#name", "Typed Name"); await page.click("#clearVisitor");
    await page.type("#visitorName", "Other"); await page.click("#visitorForm button");
    assert(await page.$eval("#name", (e) => e.value) === "Typed Name", "typed name not overwritten");
    await ctx.close();
  });

  await test("corrupted draft is ignored safely", async () => {
    const { ctx, page } = await open(false, noop);
    await page.evaluate(() => localStorage.setItem("portfolioDraft", JSON.stringify({ name: 5, email: { a: 1 }, message: "x".repeat(900) })));
    await page.reload({ waitUntil: "load" });
    assert((await page.$eval("#message", (e) => e.value.length)) <= 500, "length capped");
    assert(page.errors.length === 0, page.errors.join("; "));
    await ctx.close();
  });

  await test("form service configured: POSTs the fields (FormData) and reports success", async () => {
    const { ctx, page } = await open(true, noop);
    await fill(page, ...GOOD); await submit(page);
    await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("success"), { timeout: 3000 });
    assert(/has been sent/.test(await text(page, "#formMessage")) && !/Demo/.test(await text(page, "#formMessage")), await text(page, "#formMessage"));
    assert(page.posts.length === 1, "one POST");
    const body = page.posts[0];
    for (const [k, v] of [["name", GOOD[0]], ["email", GOOD[1]], ["message", GOOD[2]]]) {
      assert(body.includes('name="' + k + '"') && body.includes(v), "missing field " + k);
    }
    assert(!body.includes('name="website"'), "honeypot must not be sent");
    await ctx.close();
  });

  for (const [label, handler] of [["server error (500)", (req) => req.respond({ status: 500, headers: { "access-control-allow-origin": "*" }, body: "{}" })], ["network failure", (req) => req.abort("failed")]]) {
    await test("form service " + label + ": friendly error, text kept, button usable, no cooldown", async () => {
      const { ctx, page } = await open(true, handler);
      await fill(page, ...GOOD); await submit(page);
      await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("error"), { timeout: 4000 });
      assert(/could not be sent/.test(await text(page, "#formMessage")), await text(page, "#formMessage"));
      assert((await page.$eval("#message", (e) => e.value)) === GOOD[2], "message kept");
      assert(await page.$eval("#submitButton", (b) => !b.disabled && b.textContent.trim() === "Send Message"), "button restored");
      assert(await ls(page, "portfolioLastMessage") === null, "failed send does not start cooldown");
      await ctx.close();
    });
  }

  await test("double submit while sending sends once", async () => {
    const { ctx, page } = await open(true, (req) => setTimeout(() => noop(req), 600));
    await fill(page, ...GOOD);
    await page.evaluate(() => { const f = document.querySelector("#contactForm"); f.requestSubmit(); f.requestSubmit(); });
    await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("success"), { timeout: 4000 });
    assert(page.posts.length === 1, "posts: " + page.posts.length);
    await ctx.close();
  });

  await test("screenshots: errors (light), success (dark), mobile", async () => {
    let { ctx, page } = await open(false, noop);
    await type(page, "#email", "bad@"); await type(page, "#message", "short");
    await submit(page);
    await page.evaluate(() => document.querySelector("#contact").scrollIntoView()); await sleep(600);
    await page.screenshot({ path: shot("stage-contact-errors.png") });
    await page.click("#themeButton");
    await fill(page, ...GOOD); await submit(page);
    await page.waitForFunction(() => document.querySelector("#formMessage").classList.contains("success"), { timeout: 3000 });
    await sleep(700); await page.evaluate(() => document.querySelector("#contact").scrollIntoView());
    await page.screenshot({ path: shot("stage-contact-success-dark.png") });
    await ctx.close();
  });

  const failed = summary();
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
