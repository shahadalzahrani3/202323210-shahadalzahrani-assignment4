# Personal Portfolio Website — Assignment 3: Advanced Functionality

**Student:** Shahad Alzahrani  
**Student ID:** 202323210  
**Course:** SWE363 — Web Engineering

## Project Description

This project continues my personal portfolio from
[Assignment 2](https://github.com/shahadalzahrani3/202323210-shahadalzahrani-assignment2).
It keeps the same pink and burgundy design and the same sections
(About, Projects, Achievements, Contact) and adds advanced
functionality: live data from the GitHub API, multi-step logic,
saved application state, and performance improvements.

## What Is New in Assignment 3

| Rubric area | What I added | Where to look |
|---|---|---|
| **API integration** | Live GitHub repositories with search, language filter and sorting; loading placeholders; friendly error messages with a retry button | `#github` section, `js/script.js` section 8 |
| **Complex logic** | Project list filtered by category **and** level, then sorted; contact form with step-by-step checks; messages that change with the visitor's level; time-on-site timer | `js/script.js` sections 6, 7 and 9 |
| **State management** | One saved state object: theme, visitor name, visit counter, filter and sort choices (all restored after a refresh) | `js/script.js` section 3 |
| **Performance** | Images reduced from 1.6 MB to 49 KB, deferred script, CSS custom properties, API calls only when needed, Lighthouse 100/100/100/100 | `assets/images/`, `css/styles.css` |

## Features

### 1. API Integration: GitHub Repositories
The **GitHub Repositories** section loads my public repositories from the
[GitHub REST API](https://docs.github.com/en/rest/repos/repos#list-repositories-for-a-user)
and shows name, description, language, stars, forks and last update.

- Search by name or description, filter by language, sort by recently updated, stars, or name.
- A loading placeholder is shown while the data downloads.
- **Error handling:** if the request fails, the visitor sees a clear message
  (no internet, timeout, rate limit, account not found, server problem, unreadable data),
  a **Try again** button, and a link to my GitHub profile.
- A copy of the data is saved for 10 minutes. If GitHub cannot be reached later,
  the saved copy is shown with a notice instead of an empty section.
- The API is only called when the visitor scrolls near the section,
  because GitHub allows only 60 anonymous requests per hour.

### 2. Complex Logic
- **Filter + sort projects:** choose a category (All / Web / Database) and a level
  (All / Beginner / Advanced), then sort by newest, oldest, A–Z or Z–A.
  Both filters must match, then the result is sorted.
  If nothing matches, a friendly message with a **Show all projects** button appears.
- **Level messages:** choosing Beginner or Advanced shows a different message
  (and greets the visitor by name if they saved one).
- **Contact form with extra checks** (see the step list below).
- **Timer and counter:** a live "time on site" timer and a visit counter.

**Contact form steps**

1. A hidden spam-trap field must be empty (bots usually fill it).
2. Name, email and message must each pass their rules; errors appear next to the field
   and focus moves to the first invalid field.
   - Name: 2–50 letters (any language), spaces, hyphens, apostrophes.
   - Email: no spaces, no double dots, valid domain and ending.
   - Message: 10–500 characters, at least two words, live character counter.
3. A 30-second cooldown prevents repeated sending.
4. The button changes to "Sending..." and double submits are ignored.
5. On success the form and the saved draft are cleared; on failure the text is kept.

> **Demo mode:** no mail server is connected, so by default the form validates everything
> but does not send the message, and says so on screen. To send real messages, create a free
> form endpoint (for example at [Formspree](https://formspree.io)) and paste its URL into
> `formEndpoint` at the top of `js/script.js`.

### 3. State Management
Everything the site remembers is stored in one object in `localStorage`
(key `portfolioState`) and validated when it is loaded.

| State | Behaviour |
|---|---|
| Theme | Follows the system theme until the visitor chooses Light or Dark; the choice is remembered and applied before the page paints (no flash) |
| Visitor name | Saved, shown in the greeting and the level message, and pre-filled in the contact form; "Not you? Change name" clears it |
| Visit counter | Counts one visit per browser session |
| Filters and sorting | Category, level and sort order for projects, and the sort order for repositories, are remembered |
| Contact draft | Unsent form text is restored after a refresh and removed after sending |

### 4. Performance
- Project images converted from PNG to WebP: **1,622 KB → 49 KB**, with width/height set to avoid layout shift.
- Script loaded with `defer`; early `preconnect` to the GitHub API.
- Theme colours use CSS custom properties, replacing about 55 lines of repeated dark-mode rules.
- Project cards are only moved in the page when their position changes.
- The timer pauses its screen updates when the tab is hidden.
- **No layout jumps:** the greeting, the name form and the GitHub loading placeholders reserve their space
  before the data arrives (layout shift of 0.04 or less in tests; Google rates under 0.1 as good).
- No frameworks or libraries: the whole site is about 115 KB uncompressed.

### Lighthouse results (mobile, run locally)

| | Assignment 2 | Assignment 3 |
|---|---|---|
| Performance | 100 | 100 |
| Accessibility | 100 | 100 |
| Best Practices | 96 | 100 |
| SEO | 91 | 100 |
| Page weight | 1,639 KiB | 115 KiB |
| First / Largest Contentful Paint | 1.0 s / 1.0 s | 0.9 s / 0.9 s |
| Cumulative Layout Shift | 0 | 0 – 0.004 |

Measured with Lighthouse 13.6.0 on a local server (no compression, no network delay);
Assignment 3 was run three times with the same scores.
Because a local network hides download time, the smaller page weight matters most on
real phones. Please also run PageSpeed Insights on the published site.

## Technologies Used

- HTML5 — structure and accessible markup
- CSS3 — custom properties, grid, flexbox, animations, responsive design
- Modern JavaScript (no libraries) — DOM, `fetch`, `async/await`, `localStorage`, `IntersectionObserver`
- GitHub REST API — live repository data
- WebP images
- Git and GitHub — version control
- Puppeteer + headless Chrome — automated tests (development only)

## Project Structure

```text
202323210-shahadalzahrani-assignment3/
├── README.md
├── index.html
├── css/
│   └── styles.css
├── js/
│   └── script.js
├── assets/
│   └── images/
│       ├── event-project.webp
│       └── exam-project.webp
├── docs/
│   ├── ai-usage-report.md
│   └── technical-documentation.md
├── tests/                  (development only: automated browser tests)
└── .gitignore
```

## How to Run Locally

1. Download or clone this repository.
2. Open the folder in Visual Studio Code.
3. Install the **Live Server** extension if needed.
4. Right-click `index.html` and choose **Open with Live Server**.

No build step and no `npm install` are needed to view the website.
It needs an internet connection only for the GitHub section.

To publish it, open the repository on GitHub, go to
**Settings → Pages**, choose the `main` branch and the root folder, and save.
The site will then be available at
`https://shahadalzahrani3.github.io/202323210-shahadalzahrani-assignment3/`.

## Configuration

At the top of `js/script.js`:

| Setting | Purpose |
|---|---|
| `githubUser` | GitHub account whose repositories are shown |
| `repoCacheMinutes` | How long saved repository data is reused (default 10) |
| `requestTimeoutMs` | When to give up on a slow request (default 8000) |
| `formEndpoint` | Form service URL for real messages (empty = demo mode) |
| `messageCooldownSeconds` | Minimum wait between messages (default 30) |

The level (`data-level`) and date (`data-date`) of each project are set on the project
cards in `index.html`.

## Testing

Automated browser tests (79 tests) check state saving, filtering and sorting,
the GitHub API integration (success, every error type, timeout, saved copy, malicious data),
the contact form (every rule, cooldown, spam trap, draft, real and demo sending),
layouts from 320 px to 1440 px, keyboard access, and layout stability (no page jumps).
The GitHub API is replaced by mock data in these tests so they are repeatable.

```bash
cd tests
npm install
npm test
```

Google Chrome must be installed (set `CHROME_PATH` if it is not found automatically).
See `docs/technical-documentation.md` for the full test list and the manual checklist.

## Assignment 1 vs 2 vs 3

| Assignment 1 | Assignment 2 | Assignment 3 |
|---|---|---|
| Static portfolio | Category filter | Category + level filter with sorting |
| Basic theme switch | Theme saved with localStorage | Full saved state (theme, name, filters, visits, drafts) |
| Basic contact form | Empty/email checks | Multi-step validation, spam trap, cooldown, draft saving |
| Static project cards | No external data | Live GitHub API data with error handling |
| Original images | Original images | WebP images (97% smaller), Lighthouse 100/100/100/100 |

## 9. AI Usage Log

| ID | Tool (model) | Date | Purpose | Files affected | What you changed and how you verified it |
|---|---|---|---|---|---|
| C01 | Claude (Claude Sonnet 5.5) | 2026-11-28 | One conversation covering: (1) starting Assignment 4 from my Assignment 3 portfolio; (2) Quick Menu, GitHub overview, offline banner and print layout; (3) 404 page and link-preview image; (4) automated tests; (5) fixing project images and search box alignment; (6) running Lighthouse, ESLint and html-validate; (7) presentation script; (8) writing this report | `index.html`, `404.html`, `css/styles.css`, `js/script.js`, `assets/images/social-preview.png`, `docs/ai-usage-report.md`, `docs/technical-documentation.md` | Kept my Assignment 3 site as the base. Reviewed each change before committing. Verified: 144 automated tests passed, Lighthouse 100 in all four categories on 3 runs, ESLint no findings, html-validate run, screenshots compared, and the site tested in the browser on phone and tablet sizes. Figures in this report were checked against the real test and tool results. |
| A01 | Claude (Claude Sonnet 5.5) | 2026-11-28 | Automated browser tests (63 new, 144 in total) | Test files (not submitted) | Ran the tests and checked they passed; the 2 tests for the image fix failed on the old CSS and passed on the new CSS. I kept the tests out of the submitted repository. |
| A02 | Claude (Claude Sonnet 5.5) | 2026-11-28 | Presentation script | Script (not submitted) | Checked statements against the real files and tool results and corrected wrong ones (for example "one-page résumé" became "a clean print layout"). I used it only to prepare my own talk. |
| A03 | Claude (Claude Sonnet 5.5) | 2026-11-28 | Automatically recorded backup demo video and its recorder script | `presentation/demo-video.mp4`, `presentation/record-demo.js` (later removed) | A captioned walkthrough with no voice, made by a script as a backup in case my live demo failed. It is not my presentation; these files were removed from the repository in a cleanup commit on Nov 28. |
| C02 | ChatGPT | 2026-11-28 | One conversation covering: (1) a first set of slides and speaker notes from the brief; (2) combining and simplifying the presentation script; (3) how to record the screen and switch the network off in Microsoft Edge; (4) explaining GitHub stars | None (presentation preparation only) | I did not use the slides because Dr. Khadijah said slides are not required. I combined the scripts and recorded the presentation video myself on Nov 28, 2026, following those steps. No code was involved. |
| A04 | ChatGPT | 2026-11-28 | Slides and speaker notes | None (not submitted) | Not used, because slides were not required. |
| C03 | Claude (Claude Opus 5.5) | 2026-12-13 | Shorten my recorded presentation video and help with my regrade request | `assignment4-presentation.mp4` | Claude removed long pauses and sped the video up slightly (1.22×) to bring my 11:08 recording to 7:51. No new content was added and none of my speech was removed. I watched the shortened video to check it. My original recording from Nov 28 is kept unchanged as evidence. |

## 10. Conclusion

In this final assignment I extended my Assignment 3 portfolio into a complete, tested personal web application. Claude wrote the new features (the Quick Menu, the GitHub overview, the offline banner, the print layout and the 404 page), the automated tests and the first drafts of the documentation. I decided the scope: I kept the work to the website and my presentation, left out the slides, and set my name as the author of the commits. I recorded my presentation video myself, and later used Claude to shorten it by removing pauses. 

The work was checked with 144 automated tests, Lighthouse (100 in all four categories), ESLint and html-validate. Its main limits are that it was tested only in Chrome, the GitHub overview was checked with mock data, and the contact form is still in demo mode. The next steps for the project are to test in Safari and Firefox, check my real repositories on the published site, and connect a real form service.

## 11. Declaration

I declare that this report and the attached evidence document all of my AI use in this assignment, with complete and unedited conversations, and that I understand and can explain all the code I submitted. I understand that undeclared AI use or a false declaration will be treated as plagiarism according to KFUPM regulations.

**Name:** Shahad Alzahrani  
**Student ID:** 202323210  
**Date:** 2026-12-14
## Known Limitations

- The contact form is in demo mode until a form service URL is added.
- The GitHub list shows at most 100 public repositories and depends on GitHub's
  anonymous limit of 60 requests per hour per network (saved data reduces this).
- Project levels and dates are set by hand in `index.html`.
- Tested in Chrome; the code uses features supported by current Chrome, Edge, Firefox and Safari.
