# Technical Documentation — Assignment 3

## 1. Project Overview

This project is the third version of my personal portfolio. It builds on
Assignment 1 (static portfolio) and Assignment 2 (filtering, saved theme,
form validation) and adds four things required by the Assignment 3 rubric:

1. **API integration** — live GitHub repositories with error handling
2. **Complex logic** — combined filtering and sorting, level-based messages,
   a multi-step contact form, a timer and a counter
3. **State management** — one validated, saved state object
4. **Performance** — smaller images, efficient CSS and JavaScript, Lighthouse testing

The site uses plain HTML, CSS and JavaScript with no libraries or build step.

## 2. Technologies

| Technology | Purpose |
|---|---|
| HTML5 | Structure, accessible forms, data attributes for filtering |
| CSS3 | Custom properties (themes), grid and flexbox, animations, responsive layout |
| JavaScript | DOM updates, `fetch` + `async/await`, validation, `localStorage` |
| GitHub REST API | Source of the repository list |
| localStorage / sessionStorage | Remembering state between visits and sessions |
| IntersectionObserver | Loading the API data only when the section is near the screen |
| WebP | Compressed images |
| Puppeteer + Chrome, Lighthouse | Testing (development only, not part of the website) |

## 3. Code Organisation

All JavaScript is in `js/script.js`, wrapped in one function so that no
variables leak into the global scope. It is divided into numbered sections:

| # | Section | Responsibility |
|---|---|---|
| 1 | Configuration | GitHub user, cache time, timeout, form endpoint, cooldown |
| 2 | Helpers | `$` / `$$` selectors, `el()` (safe element builder), `debounce()`, `store` (safe localStorage wrapper) |
| 3 | State management | Defaults, validation of saved values, `setState()` |
| 4 | Theme | Light / dark mode |
| 5 | Visitor name and greeting | Name form, personalised greeting |
| 6 | Session | Visit counter and time-on-site timer |
| 7 | Projects | Category + level filtering and sorting |
| 8 | GitHub repositories | API request, saved copy, rendering, error handling |
| 9 | Contact form | Validation, spam trap, cooldown, draft, sending |

Sections communicate in one way only: when the visitor name changes, section 5
dispatches a `visitorchange` event, and sections 7 and 9 listen for it. This keeps
the sections independent of each other.

`css/styles.css` starts with design tokens (CSS custom properties) for both themes.
Every component uses the tokens, so the dark theme only redefines variables
(`.dark-mode { --bg: ...; --surface: ...; }`).

## 4. API Integration

### Request

```
GET https://api.github.com/users/<githubUser>/repos?per_page=100&sort=updated
Accept: application/vnd.github+json
```

The fields used from each repository are `name`, `description`, `language`,
`stargazers_count`, `forks_count`, `pushed_at` (or `updated_at`) and `html_url`.
Each item is converted by `fromApi()` into a small object and then checked by
`cleanRepo()` before it is used.

### Flow

```
visitor scrolls near #github
        │
        ▼
fresh saved copy (< 10 min)? ──yes──► show saved copy
        │ no
        ▼
fetch() with 8 second timeout
   ├─ success ─► save copy, show repositories
   └─ failure ─► older saved copy exists? ─yes─► show it + notice about the problem
                          │ no
                          ▼
                 friendly error message + "Try again" + link to GitHub profile
```

### Error handling

Every failure is turned into an `ApiError` with a `kind`, and each kind has its own
plain-language message:

| Situation | `kind` | Message shown to the visitor |
|---|---|---|
| No internet / blocked request | `network` | I couldn't reach GitHub. Please check your internet connection and try again. |
| No answer within 8 seconds | `timeout` | GitHub took too long to respond. Please try again in a moment. |
| HTTP 403 or 429 | `rate-limit` | GitHub has temporarily limited requests from this network. Please try again in a few minutes. |
| HTTP 404 | `not-found` | That GitHub account could not be found. |
| Other HTTP errors (500, ...) | `server` | GitHub is having trouble right now. Please try again later. |
| Invalid JSON or not a list | `bad-data` | GitHub sent data I could not read. Please try again later. |

Other behaviour:
- The loading state shows placeholder cards (`.skeleton`) and sets `aria-busy`. Their number matches the
  last saved list (or 6 on a first visit) and their height matches a card, so the content below does not jump
  when the real cards arrive. The search and filter controls stay in place but are disabled until data is loaded.
- The **Try again** button forces a new request; clicks are ignored while a request is running.
- Only the network request is inside `try/catch`, so a programming mistake in the display
  code cannot be mistaken for an API failure.
- If the account has no public repositories, a specific message is shown.

### Why the API is loaded lazily

GitHub allows 60 anonymous requests per hour per network address. An
`IntersectionObserver` (with a 300 px margin) starts the request only when the visitor
scrolls near the section, and the 10-minute saved copy avoids repeating it on refresh.
Browsers without `IntersectionObserver` load the data immediately.

### Search, filter and sort

`repoMatches()` combines three conditions: language filter **and** search text
(name or description, not case sensitive). `REPO_SORTERS` then sorts the matches by
recent update, stars (ties broken by update date), or name. Search typing is debounced
(250 ms) so the list is not rebuilt on every key press.

## 5. Complex Logic

### 5.1 Project filtering and sorting (section 7)

Each project card carries its own data:

```html
<article class="project-card" data-category="database" data-level="advanced"
         data-date="2025-10-01" data-title="Exam Scheduler Database">
```

`renderProjects()` runs these steps whenever a choice changes:

1. Keep cards whose category matches the chosen category (or "all").
2. **And** whose level matches the chosen level (or "all").
3. Sort the remaining cards (`newest`, `oldest`, `az`, `za`); ties are broken by title
   so the order is always predictable.
4. Hide non-matching cards and place the visible ones in sorted order.
   A card is only moved when it is not already in the right place, so unchanged cards
   do not replay their fade-in animation.
5. Update the level message, the "Showing X of Y projects" counter, the pressed state of
   each button (`aria-pressed`) and the empty-state message.

Examples of the combined logic: *Database + Advanced* shows one project;
*Database + Beginner* matches nothing, so the empty state appears with a
**Show all projects** button.

### 5.2 Level messages

The level buttons choose which projects are shown **and** which message is displayed
(Beginner view, Advanced view, or all levels). If the visitor has saved a name, the
message begins with "Hi <name>!".

### 5.3 Contact form (section 9)

Submission runs these steps in order and stops at the first one that fails:

| Step | Check | If it fails |
|---|---|---|
| 1 | Spam trap: the hidden `website` field must be empty | A fake "received" message is shown and nothing is sent |
| 2 | All fields pass their rules | Errors appear under each field, a summary is shown, focus moves to the first invalid field |
| 3 | Cooldown: at least 30 seconds since the last sent message | Message tells the visitor how many seconds to wait |
| 4 | Send (real request or demo mode) | The button shows "Sending..." and is disabled; double submits are ignored |
| 5 | Result | Success: form and draft cleared, cooldown starts. Failure: text kept, friendly error, no cooldown |

Field rules:

| Field | Rules |
|---|---|
| Name | Required; 2–50 characters; letters from any language, spaces, hyphens, apostrophes, periods |
| Email | Required; no spaces; at most 254 characters; valid local part and domain; no `..`; cannot start or end the local part with a dot; ending (TLD) of at least 2 characters and not all digits |
| Message | Required; 10–500 characters; at least two words |

User experience details:
- A field shows its error only after the visitor has typed in it and left it (empty fields
  are not flagged just for being tabbed through). Once an error is shown, it updates while
  typing, so it disappears as soon as the problem is fixed.
- Invalid fields get `aria-invalid="true"`; error text is in an `aria-live` region.
- A live counter (`n / 500`) warns when the message is within 10% of the limit.
- The draft is saved (debounced 400 ms) in `localStorage` and restored on the next visit.
- The name field is pre-filled from the saved visitor name but never overwrites typing.

**Demo mode and real sending.** `CONFIG.formEndpoint` is empty by default, so the form
validates everything, waits 0.7 seconds, and shows a message that says it is a demo and
nothing was sent. If a URL is set (for example a Formspree endpoint), the message is sent
with `fetch` as `FormData` and an `Accept: application/json` header. This is a "simple"
cross-origin request, so the browser does not need a CORS preflight.

### 5.4 Timer and counter (section 6)

- The timer shows the time on the site as `mm:ss` (or `h:mm:ss`). It is calculated from
  the start timestamp (`Date.now() - sessionStart`) rather than by adding one every second,
  so it stays accurate even if the browser slows the interval down.
- While the tab is hidden, screen updates stop (`visibilitychange`), saving CPU and battery.
- The visit counter increases once per browser session (a flag in `sessionStorage`),
  so refreshing the page does not inflate it.

## 6. State Management

### State object

All remembered values live in one object and are saved with `setState()`:

| Key | Type | Allowed values | Default |
|---|---|---|---|
| `theme` | string or null | `light`, `dark` (null = follow system) | `null` |
| `visitorName` | string | 2–30 characters, letters/spaces/`-`/`'`/`.` | empty |
| `visits` | integer | 0 or more | `0` |
| `category` | string | `all`, `web`, `database` | `all` |
| `level` | string | `all`, `beginner`, `advanced` | `all` |
| `sort` | string | `newest`, `oldest`, `az`, `za` | `newest` |
| `repoSort` | string | `updated`, `stars`, `name` | `updated` |

### Storage keys

| Key | Storage | Content |
|---|---|---|
| `portfolioState` | localStorage | The state object above |
| `portfolioRepoCache` | localStorage | Repository list, user name, time saved |
| `portfolioDraft` | localStorage | Unsent contact form text |
| `portfolioLastMessage` | localStorage | Time of the last sent message (cooldown) |
| `portfolioVisitCounted` | sessionStorage | Flag so a visit is counted once per session |

### Reliability

- **Validation on load.** `loadState()` checks every saved value against the allowed values.
  If the data was edited or corrupted, the default is used instead, and the page still works.
  The same applies to the repository cache (`cleanRepo()`), the draft, and the cooldown time
  (a time in the future is capped at 30 seconds).
- **Safe storage.** All reads and writes go through `store`, which catches errors from blocked
  or full storage (private browsing, disabled cookies). The site then works without
  remembering anything.
- **No flash of the wrong theme or layout.** A tiny inline script in `<head>` applies the saved or
  system theme, and adds a `has-name` class when a visitor name is saved, before the first paint.
  CSS uses that class to show the name form or the "Not you?" link, so the header does not change size
  when the main script runs.
- **System theme.** Until the visitor chooses a theme, the site follows the system setting,
  including when it changes while the page is open.

## 7. Performance

### Changes made

| Technique | Effect |
|---|---|
| Project images converted from PNG to WebP, resized to the size they are displayed at | 1,622 KB → 49 KB (97% smaller) |
| `width` and `height` on images, `loading="lazy"`, `decoding="async"` | No layout shift; off-screen images wait |
| `<script defer>` | Page can render while the script downloads |
| `<link rel="preconnect" href="https://api.github.com">` | The connection to the API is opened early |
| API called only near the section, with a 10-minute saved copy | Fewer requests, stays within GitHub's rate limit |
| CSS custom properties for both themes | About 55 lines of repeated dark-mode rules removed; new components are theme-aware automatically |
| Shared classes (`.filter-btn`, `.badge`, `.empty-box`, `.control-group`) and one handler for every filter button | Less repeated CSS and JavaScript |
| Cards moved in the DOM only when their position changes; debounced search; timer pauses on hidden tabs | Less unnecessary work |
| Inline SVG favicon, system fonts, no libraries | No extra requests |
| Layout reserved before JavaScript runs: default greeting text, a `has-name` class set in `<head>`, disabled (not hidden) GitHub controls, placeholders sized like the real cards | Layout shift 0.28 → 0.01 when the script loads late; 0 – 0.04 when GitHub data arrives |
| Static scan after the work | No unused CSS classes, IDs or variables; ESLint reports no unused JavaScript variables; HTML passes html-validate |

### Lighthouse results

Lighthouse 13.6.0, Chrome 153, mobile preset with simulated throttling, local server (Assignment 3 was run
three times with identical category scores; the ranges in the table are the run-to-run variation):

| Metric | Assignment 2 | Assignment 3 |
|---|---|---|
| Performance | 100 | 100 |
| Accessibility | 100 | 100 |
| Best Practices | 96 | 100 |
| SEO | 91 | 100 |
| Total page weight | 1,639 KiB | 115 KiB |
| First Contentful Paint | 1.0 s | 0.9 s |
| Largest Contentful Paint | 1.0 s | 0.9 s |
| Total Blocking Time | 0 ms | 0 – 20 ms |
| Cumulative Layout Shift | 0 | 0 – 0.004 |

How to read these results:
- Assignment 2 already scored 100 for Performance on a local server, because a local
  connection hides the cost of downloading 1.6 MB. On a real mobile connection the
  1.5 MB saving is what matters, which is why page weight is listed.
- The Best Practices and SEO improvements come from adding the favicon (removing a failed
  request for `favicon.ico`) and the meta description.
- Remaining Lighthouse suggestions (minify CSS/JS, cache lifetimes, compression) depend on
  the hosting server. GitHub Pages compresses files and sets cache headers automatically.
  Lighthouse was run before the page scrolls, so it does not include the GitHub API request,
  which is deliberately delayed until the section is near the screen.

To repeat the test: serve the folder (for example with Live Server) and run
`npx lighthouse http://localhost:5500 --view`, or paste the published address into
[PageSpeed Insights](https://pagespeed.web.dev).

## 8. Accessibility

- Semantic structure: `header`, `nav`, `main`, `section` with headings, `article` cards, `footer`.
- Every field has a label (the visitor name label is visually hidden); errors are linked with
  `aria-describedby` and announced with `aria-live`.
- Filter buttons expose their state with `aria-pressed` and sit in labelled groups.
- Result counts and API status use `role="status"`; API failures use `role="alert"`.
- The loading area uses `aria-busy`; the timer has `role="timer"` with `aria-live="off"`
  so it does not interrupt screen readers.
- The spam-trap field is `aria-hidden` and not reachable with the keyboard.
- Keyboard focus is visible; every control can be reached with the Tab key (tested).
- `prefers-reduced-motion` turns off animations and smooth scrolling.
- Light and dark colour pairs were chosen for readable contrast; Lighthouse accessibility is 100.

## 9. Security and Privacy

- **No HTML injection.** Data from the API and from the visitor is always inserted with
  `textContent` (through `el()`), never with `innerHTML`.
- **Safe links.** Repository links must start with `https://github.com/` and open with
  `rel="noopener noreferrer"`. A `javascript:` or other-site link in the data is dropped.
- **Names are validated** before they are saved or shown.
- **Privacy.** Everything is stored only in the visitor's own browser. The draft notice
  tells the visitor this. No cookies, analytics or tracking are used, and nothing is sent
  anywhere unless a form endpoint is configured.

## 10. Testing

### Automated browser tests (79 tests, in `tests/`)

The tests open the site in headless Chrome and interact with it like a visitor.
GitHub API calls are intercepted and answered with mock data so every outcome can be tested.

| File | Tests | What it checks |
|---|---|---|
| `state.test.js` | 9 | Greeting, theme saving and system theme, visitor name (including Arabic names and HTML injection), timer, visit counter, corrupted saved data |
| `projects.test.js` | 10 | All four sort orders, category and level filters, combined filters, empty state and reset, saving and restoring choices, level message with name, tampered saved values |
| `api.test.js` | 20 | Lazy loading, card contents, sorting, search + language filter, saved copy, 404 / 403 / 429 / 500 / network failure / invalid JSON / wrong data type, timeout, retry button and double clicks, stale saved copy fallback, empty account, HTML injection and bad links, corrupted cache, loading placeholders sized from the last saved list |
| `contact.test.js` | 16 | Empty form, name / email / message rules (including 14 invalid and 4 valid email examples), live feedback, counter, demo success, cooldown, spam trap, draft restore, name pre-fill, real sending (success, 500, network failure), double submit |
| `responsive.test.js` | 11 | No horizontal scrolling at 320, 375, 414, 768, 1024 and 1440 px in both themes; keyboard tab order; full-page screenshots |
| `layout-shift.test.js` | 13 | Cumulative Layout Shift with the script served 1 second late (new and returning visitors, phone and desktop) and when GitHub data arrives with 3, 6 and 8 repositories |

Run them with `cd tests && npm install && npm test` (about one minute; Chrome must be installed).

**Checking that the tests can fail.** The link check and the double-click guard in
`js/script.js` were temporarily disabled; exactly the three tests that cover them failed,
and they passed again after the code was restored.

### Static checks

- ESLint (`no-unused-vars`, `no-undef`, `eqeqeq`, `no-var`, `prefer-const`): no findings after fixes.
- html-validate: no findings after fixes.
- Unused CSS classes, IDs and variables: none.

### Manual checklist

| Test | Expected result |
|---|---|
| Open the site | Greeting, "First visit" and a running timer appear |
| Save a name, refresh | The name stays; "Not you?" clears it |
| Switch theme, refresh | The theme stays |
| Database + Beginner | Empty-state message with a working **Show all projects** button |
| Change the sort order, refresh | The sort order is remembered |
| Scroll to GitHub | Placeholders, then repository cards |
| Turn off the internet, press **Try again** | A friendly message appears; the site does not break |
| Submit an empty form | Errors under each field, focus on the first |
| Submit a valid form twice quickly | First succeeds, second asks the visitor to wait |
| Type a message and refresh | The draft is restored |
| Open on a phone-size window | No horizontal scrolling |

### What has not been tested

The automated tests replace the GitHub API with mock responses that follow GitHub's
documented format. They have **not** been run against the real GitHub service, because the
environment used for development could not reach it. Before submission, open the published
site once and confirm that my real repositories appear. The Safari and Firefox browsers
were not used for testing.

## 11. Problem-Solving and Debugging Log

| Problem | How it was found | Solution |
|---|---|---|
| Sending to a form service failed in tests when the body was JSON | A test with a mocked form service reported failed sends; the cause was the CORS preflight that a JSON `Content-Type` triggers | The message is sent as `FormData` with only an `Accept` header, a "simple" request without a preflight, which is also what Formspree-style services expect |
| The "server error (500)" form test was passing for the wrong reason | While fixing the problem above: the test had only passed because the preflight failed, not because the 500 response was handled | After the fix the 500 response is really received, and the test confirms the friendly error, kept text and no cooldown |
| Rendering code mistakes could be reported as "network errors" | Reviewing the first version of `loadRepos()` | Only the request is inside `try/catch`; display code runs outside it |
| Empty gap in the header | Reviewing the header layout | Replaced a fixed `min-height` on the message with `:empty { display: none }` |
| Unused `catch (error)` variables; raw `&` in the tagline (from Assignment 2) | ESLint and html-validate | Removed the unused bindings; encoded the ampersand |
| A later Lighthouse run scored Performance 97 with a layout shift of 0.104 (earlier run: 100 and 0) | The whole `<main>` had moved, so something in the header changed height after the first paint. A test that serves `script.js` one second late reproduced it (0.06 – 0.28 shift): the greeting started empty and was filled in by JavaScript, and a returning visitor's name form disappeared. Loading the GitHub data added another 0.08 – 0.20 | Static default greeting text with a reserved line; a `has-name` class set by a script in `<head>` before the first paint decides whether the name form or the "Not you?" link is shown; GitHub controls are disabled instead of hidden; placeholders are sized like real cards and match the last saved list. Re-measured: 0.01 and 0 – 0.04. A regression suite (`layout-shift.test.js`) now guards it, and three more Lighthouse runs all scored 100 |
| Old tests failed after the redesign | Test run after the form and filter changes | The failures were expected (different button attributes and a more specific error message); the tests were updated |
| Saved data could be edited or corrupted (negative visit count, `javascript:` links, a time stored in the future) | Thinking through what happens if a visitor edits `localStorage`, then writing tests that do it | Every saved value is validated on load and has a safe default |

## 12. Limitations and Future Work

- The contact form is in demo mode until a form service URL is set.
- The repository list is limited to 100 public repositories and to GitHub's anonymous rate limit.
- The project list is written in HTML; with more projects it could be generated from a JSON file.
- Levels and dates of the projects are set manually.
- Possible extensions: pin selected repositories, show repository topics, add a language chart,
  and add a login simulation.

## 13. Conclusion

Assignment 3 turns the portfolio from a static page with small interactions into a
data-driven application: it fetches live data and survives failures, combines several
conditions in its logic, remembers what the visitor did, and loads fast. The code is
organised in clearly separated sections, documented, and covered by automated tests,
which made it possible to find and fix problems before submission.
