# AI Usage Report: Assignment 4

## Student Information

**Name:** Shahad Alzahrani  
**Student ID:** 202323210  
**Course:** SWE363, Web Engineering  
**Project:** Personal Web Application (final version of my portfolio)

## 1. AI Tools Used

| Tool | Used for |
|---|---|
| **Claude Sonnet 5.5** (Anthropic) | Planning and writing the new features, writing and running the automated tests, checking the site with Lighthouse, ESLint and html-validate, fixing the problems those checks found, and drafting the documentation and the presentation script |
| *Other AI tools* | *Shahad: if you used ChatGPT or another AI tool for Assignment 4, describe it here (what you asked, what you learned). If you did not, delete this row and this line.* |

No AI runs inside the website. The site makes no calls to any AI service, so it has no API keys and sends no visitor data to an AI.

## 2. Purpose of Using AI

Assignment 4 asks for a complete, polished and deployed personal web application that builds on Assignments 1 to 3. I used AI to:

- take my Assignment 3 portfolio and add an innovative feature set without changing its design;
- check the quality of the result with automated tools instead of only by eye;
- document the work and prepare my presentation.

I gave Claude the assignment brief and asked it to follow it carefully, and to keep the work simple and clear without over-designing, as the brief says.

## 3. How AI Was Used

| Area | What Claude did | How the result was checked |
|---|---|---|
| **Starting point** | Copied my Assignment 3 project into the new repository and kept its structure | Existing 79 Assignment 3 tests still pass |
| **Quick Menu** (innovation) | Built a command palette opened with Ctrl+K (Cmd+K on Mac) or a button, with 18 commands in four groups, search, arrow keys, Enter and Escape | 21 tests: keyboard use, search, every command, focus handling, touch use |
| **GitHub overview** (innovation) | Added totals (repositories, languages, stars, last updated), a language bar built from the same API data, a legend and a table version | 16 tests: counts, top-five rule, "Other" group, ordering, placeholders, table |
| **Offline handling** | Added a banner when the device is offline and an automatic refresh of GitHub data when the connection returns | 7 tests: banner appears and disappears, banner when the page opens offline, readable in both themes, a real browser offline switch, refresh of failed or saved data when back online, no extra request when nothing failed |
| **Print layout** | Added a print stylesheet and a "Print or save as PDF" button | Test that the PDF has at most 2 A4 pages and hides interactive parts |
| **Quality and sharing** | Added a skip link, page metadata for link previews, a preview image and a custom 404 page | 3 tests for the 404 page (own title, readable in both themes, fits a 320 px phone, link home works) and 18 tests for keyboard use, print, metadata, markup rules and device profiles |
| **Visual fixes** | Fixed project images that sat in pink bars and a search box that did not line up with its dropdowns | 2 new tests, shown to fail on the old CSS and pass on the new CSS |
| **Verification** | Ran ESLint, html-validate and Lighthouse and reported the results | See section 6 |
| **Documentation** | Drafted this report, the README, the technical documentation and a presentation script | Reviewed against the final code |

### Decisions I made while working with the AI

- I decided the slides were not required and asked Claude to focus on the website and a presentation script only.
- I asked for the test files, the generated demo video and the script to be removed from the submitted repository. I will record my own demo video.
- I asked for the commit author to be my name. Each commit message still ends with a `Co-Authored-By: Claude` line, so the AI contribution stays visible in the history.
- I asked for a list of exactly what changed on the site so that I can document it.

## 4. Prompts Used with Claude

The main prompts I gave Claude in Assignment 4 were (shortened, with spelling corrected):

- "Do the assignment carefully and perfectly", followed by the full Assignment 4 brief.
- "The slides are not required. I just want to improve the web only and a script for my presentation."
- "Is the test file required?" and a request to remove the files I should not submit.
- "The commits should show my name."
- "I just want to know exactly what the new changes in the web are so I can document."

## 5. Understanding: How the New Parts Work

This section explains the main new code in plain language. I should be able to explain each of these in my presentation.

| Feature | How it works |
|---|---|
| **Quick Menu** | A native `<dialog>` element holds a search box and a list. Opening it with `showModal()` makes the browser keep keyboard focus inside and close it with Escape. Each command is an entry in one `COMMANDS` array with a label, hidden search words and a function to run. The functions are ones that already existed (change filters, sort, reload GitHub data), so the menu is only another way to reach the same features. Typing filters the array. The input uses the standard accessible "combobox + listbox" markup so screen readers understand it. |
| **GitHub overview** | `summarizeRepos()` goes through the repository list once. It counts repositories per language, adds up stars and finds the latest update. It sorts languages by count (ties by name, so the order never flickers), keeps the top 5 and puts the rest, and repositories with no language, in "Other". The bar, the legend and the table are drawn from that one result. No extra request to GitHub is made. |
| **Language colours** | The five bar colours (and the grey for "Other") were checked with a palette validation script that simulates colour-blind vision. In dark mode every check passes. In light mode the colours are distinct enough for colour-blind readers, but four of the five have less than 3:1 contrast against the white background, so the script requires visible labels or a table. The legend with counts and percentages and the "View as a table" option provide that, so colour is never the only way to read the chart. |
| **Offline banner** | The browser fires `offline` and `online` events. On `offline` the page shows the banner. On `online` it hides it and, if the GitHub data had failed or only a saved copy was showing, reloads the data. |
| **Print layout** | A `@media print` block forces light colours (even in dark mode), hides interactive parts, turns animations off and avoids splitting cards across pages. A line with the site address is shown on paper only. |
| **Project image fix** | The image box now has the same shape as the exam screenshot (`aspect-ratio: 979 / 528`) and the images use `object-fit: cover`, so they fill the box and nothing is cut off. Before, `object-fit: contain` left pink bars around them. |

### In my own words

*Shahad: answer these four questions in your own words, in two or three sentences each. They are the questions you are most likely to be asked.*

1. Why does the Quick Menu use the `<dialog>` element instead of a custom pop-up?
2. What does `summarizeRepos()` return, and why is it used by three parts of the page?
3. What happens on the page when I go offline, and what happens when I come back online?
4. Why was it better to check the AI's work with tests, ESLint and Lighthouse than only to look at the page?

## 6. Checking the AI's Work (Verification)

I did not accept the code only because it looked right. These checks were run on the final version:

| Check | Result |
|---|---|
| Automated browser tests (headless Chrome, GitHub replaced by mock data) | **144 passed** (79 from Assignment 3, 65 new) |
| Lighthouse, mobile preset, local server, 3 runs | **100** in Performance, Accessibility, Best Practices and SEO. First Contentful Paint 0.9 s, Total Blocking Time 0 ms, layout shift 0 to 0.004 |
| Page weight | 144 KiB (115 KiB in Assignment 3) |
| ESLint | No findings |
| html-validate | 1 report: the Quick Menu search field is flagged as "prefer a native select". I kept it because a text field with `role="combobox"` and a listbox is the standard pattern for a searchable list |
| Device profiles (simulated in Chrome) | iPhone SE, iPhone 13 (portrait and landscape), Galaxy S9+, iPad Mini and Galaxy Tab S4: layout, tap targets and Quick Menu by touch. Also widths from 320 px to 1440 px in light and dark |
| Chart colours (validation script) | Dark mode: all checks pass. Light mode: lightness, colour separation for colour-blind vision and normal vision pass. Contrast against white is below 3:1 for four colours, so the legend and table are required, and they are present |

**Tests that can fail.** After adding the two visual-fix tests, the old CSS was put back temporarily. Exactly those two tests failed, and they passed again with the new CSS. This showed the tests really detect those problems.

The automated tests were run during development. They are not part of the submitted repository, so the results above are the reported results.

## 7. Problems Found and Fixed

These problems were found by the tests or by looking at screenshots, and fixed during the work.

| Problem | How it was found | Fix |
|---|---|---|
| Legend colour squares were grey | Screenshot review | The colour variable was overridden by a more specific CSS rule; the squares now use the variable with a fallback |
| Several Assignment 3 tests failed after the overview was added | Running the full suite | The new legend placeholders reused the class `.skeleton`, which the old tests counted. They were renamed `.skeleton-chip` |
| Some new tests were wrong, not the site (tie ordering, a click racing a retry, a theme switch during a print test) | Failing tests that did not match the real behaviour | The expectations were corrected after checking the behaviour by hand |
| Printing in dark mode showed dark colours halfway through a transition | Print test | Transitions and animations are switched off in print |
| Project images sat in pink bars, and the tall event photo was a thin strip | Screenshot review | Image box uses the screenshot's shape and `object-fit: cover`; the event photo is positioned on the phone |
| GitHub search box was 8 px lower and 2 px shorter than the dropdowns beside it | Screenshot review and measuring the elements | Same label gap and same height for all three controls |
| A line in my first presentation script called the print layout a one-page résumé | Compared with the test result (up to 2 pages) | Reworded to "a clean print layout" |

## 8. Innovation: Creative Uses of AI

- **A checked colour palette.** Instead of choosing chart colours by eye, the colours were run through a validation script that simulates colour-blind vision and checks contrast. The script's warning about low contrast in light mode is the reason the chart has a legend and a table.
- **Tests that prove themselves.** New tests were checked against the old, broken code to make sure they fail when the problem is present.
- **A fake GitHub for reliable tests.** The tests replace the GitHub API with mock answers, so every case (success, empty, rate limit, 404, timeout, bad data) can be tested without internet.
- **Looking at the page, not just the code.** A script took screenshots of the site on desktop, phone and in dark mode with sample data, so layout problems such as the pink bars could be seen and fixed.
- **A keyboard-first feature for a portfolio.** The Quick Menu gives a power-user shortcut, and it works by touch, with a screen reader and without breaking older browsers.

## 9. Limitations

- The GitHub overview was verified with mock data. The environment used for development could not reach GitHub, so my real repositories need to be checked once on the published site.
- Testing was done in Chrome (including simulated phone and tablet sizes). Safari and Firefox have not been tested.
- Lighthouse was run on a local server, before the GitHub section loads, because that section loads only when scrolled into view. Scores on the published site may differ.
- The contact form is in demo mode: it validates everything but sends no email until a form service address is set in `js/script.js`.
- Project dates and levels are typed by hand in the HTML.

## 10. AI Usage Log

| Tool | Date | Purpose | Files affected |
|---|---|---|---|
| Claude | Nov 28, 2026 | Start Assignment 4 from my Assignment 3 portfolio | Whole project |
| Claude | Nov 28, 2026 | Quick Menu, GitHub overview, offline banner, print layout | `index.html`, `css/styles.css`, `js/script.js` |
| Claude | Nov 28, 2026 | 404 page and link-preview image | `404.html`, `assets/images/social-preview.png`, `index.html` |
| Claude | Nov 28, 2026 | Automated tests for the new features (63 tests) | Test files (not submitted) |
| Claude | Nov 28, 2026 | Fix project images and search box alignment, with 2 new tests | `css/styles.css` |
| Claude | Nov 28, 2026 | Run Lighthouse, ESLint and html-validate | Reports only |
| Claude | Nov 28, 2026 | Presentation script and change list | Script and notes (not submitted) |
| Claude | Nov 28, 2026 | Update this report and the other documentation | `docs/`, `README.md` |

## 11. Conclusion

In this final assignment I extended my Assignment 3 portfolio into a complete, tested personal web application. Claude wrote the new features (the Quick Menu, the GitHub overview, the offline banner, the print layout and the 404 page), the automated tests and the first drafts of the documentation. I decided the scope: I kept the work to the website and my presentation script, left out the slides, removed the files I did not want to submit, and set my name as the author of the commits. I also pushed the project to GitHub myself.

The work was checked with 144 automated tests, Lighthouse (100 in all four categories), ESLint and html-validate. Its main limits are that it was tested only in Chrome, the GitHub overview was checked with mock data, and the contact form is still in demo mode. The next steps for the project are to test in Safari and Firefox, check my real repositories on the published site, and connect a real form service.

## 12. AI Declaration

I declare that I used Claude as an AI assistant during Assignment 4. Claude wrote the new features, the tests and the documentation drafts described in this report. The earlier parts of my portfolio contain features that I wrote myself and features that I built with AI tools. I decided what to include and what to remove, and I pushed the repository to GitHub myself. Every commit in the repository carries a `Co-Authored-By: Claude` line to show where AI helped.

**Name:** Shahad Alzahrani  
**Student ID:** 202323210  
**Date:** November 28, 2026  
**Signature:**  
