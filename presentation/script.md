# Presentation script: Personal Web Application

**Student:** Shahad Alzahrani (202323210) | **Course:** SWE363 | **Planned length:** about 6 minutes 30 seconds (the limit is 5 to 7)

How to use this file: the **bold text** is what you say. Text in `[square brackets]` is what you do on screen. Speaking pace is about 140 words a minute, and each part is written to fit its time.

| Part | Time | Words you speak |
|---|---|---|
| 1. Introduction | 1:00 | about 120 |
| 2. Technical demonstration | 3:15 | about 420 |
| 3. Deep dive | 1:15 | about 150 |
| 4. Conclusion | 1:00 | about 125 |

## Edit before you present

Three things in this script are placeholders or claims only you can confirm:

1. **Your reason for building it** (Introduction, fourth paragraph). Replace the text in brackets with your own words.
2. **The AI paragraph** (section 2.7). It says you reviewed the code and only kept what passed the checks. Say only what is true for you, and match it to `docs/ai-usage-report.md`.
3. **The live address** (last paragraph). Say it only after you have published the site on GitHub Pages.

## Before you start (about 2 minutes, not part of the talk)

- Open the live site and press **Ctrl+Shift+R** once, so the GitHub data is already saved on your device.
- If the site greets you by name, click **Not you?** so the demo starts as a first visit. Use the light theme at 100% zoom in a wide window.
- Press F12 once to find the **Network** tab, so you know where to switch **Offline** on and off later. Then close DevTools until you need it.
- Keep `presentation/demo-video.mp4` open in another tab as a backup.

---

## 1. Introduction (about 1 minute)

`[Home page on screen. Do not click anything yet.]`

**"Hello, I'm Shahad Alzahrani, a Computer Science student. This is my final project for SWE363: my personal web application."**

**"It is the fourth version of the portfolio I started in Assignment 1. It shows who I am, my projects, my GitHub work and my achievements, and it uses only plain HTML, CSS and JavaScript, with no libraries."**

**"I had four goals. Show my work clearly in one place. Use what this course taught me: an API, saved state, validation and testing. Keep it working when things go wrong, like no internet. And add something of my own."**

**"I built it because [say your real reason here, in one or two sentences]."**

**"I'll show it live, explain how it works, talk about the hardest problems, and finish with what I learned."**

---

## 2. Technical demonstration (about 3 minutes 15 seconds)

### 2.1 Saved state (about 20 seconds)

`[Type "Shahad" in the name box and click Save Name. Click Dark Mode. Point at "Time on site".]`

**"The site remembers me. I save my name and the greeting changes. I switch to dark mode. Both are kept in one validated state object, so they survive a refresh."** `[Press F5, then switch back to light mode.]`

### 2.2 Filtering and sorting (about 25 seconds)

`[Scroll to Projects. Click Database, then Beginner.]`

**"Filters work together. Database and Beginner match nothing, so the page says so and offers a button to show everything, instead of leaving a blank space."** `[Click Show all projects. Change Sort by to Oldest first.]` **"My choices are saved here too."**

### 2.3 Live GitHub data (about 35 seconds)

`[Scroll to GitHub Repositories and let the data load.]`

**"This section uses the GitHub API. It loads only when I scroll here, because GitHub allows just sixty requests an hour. While it loads, placeholder cards keep the page from jumping."**

**"This overview is new: repositories, languages, stars, and a bar of my languages."** `[Point at the bar, then click View as a table.]` **"The colours work for colour-blind readers, and the table gives the same numbers as text."** `[Type a word in Search, then choose Most stars.]` **"I can search and sort."**

### 2.4 Quick Menu, my own feature (about 30 seconds)

`[Press Ctrl+K.]`

**"This is the feature I added myself: the Quick Menu. Press Control K anywhere and a command list opens."** `[Type "stars" and press Enter.]` **"I type stars, press Enter, and the list is sorted by stars. It can also jump to any section, filter projects, refresh the data or print."**

**"It uses the browser's native dialog element, so focus stays inside and Escape closes it. It works with a screen reader."** `[Press Ctrl+K, type "contact", press Enter.]`

### 2.5 Contact form (about 25 seconds)

`[Click Send Message with the form empty.]`

**"The form checks every field. Empty, each field explains the problem and focus moves to the first one."** `[Type "S", then "abc@", then "hi".]` **"It checks the name, a real email format and the message length."** `[Fix all three and send.]` **"When it is correct, I get a clear message. It is in demo mode, so it sends no email until I connect a form service, and the page says so."**

### 2.6 When things fail (about 30 seconds)

`[Open DevTools, Network tab, switch to Offline. A banner appears at the bottom.]`

**"Now I turn the internet off. A banner explains what needs a connection, and everything else keeps working."** `[Press Ctrl+K, type "refresh", press Enter. A notice appears with the saved copy.]` **"If GitHub cannot be reached, I get my last saved data with a note, or a friendly message, never a broken page."** `[Set Network back to No throttling.]` **"When the connection returns, the page refreshes the data by itself."**

### 2.7 Architecture and AI (about 30 seconds)

`[Keep the site visible.]`

**"Technically, three files run in the browser: the HTML, one stylesheet that uses variables for both themes, and one JavaScript file with eleven numbered sections. The only outside service is the GitHub API, plus an optional form service. Everything the site remembers stays on the visitor's device."**

**"About AI: I used Claude as my coding assistant. I gave it the requirements and my Assignment 3 project, and it wrote code, tests and documentation in small steps. I reviewed the changes and kept only what passed the automated tests, the code checker and Lighthouse. No AI runs inside the site, so there are no keys to leak. The full account is in the AI usage report."**

---

## 3. Deep dive (about 1 minute 15 seconds)

**"Three problems taught me the most."**

**"First, the page jumped while content loaded. Lighthouse reported a layout shift of about 0.1, and my late-loading test measured up to 0.28. The cause was text that JavaScript filled in late. Now I reserve space before anything loads, so the shift is close to zero."**

**"Second, the GitHub rate limit. I load data only when the section is visible and keep a ten-minute saved copy."**

**"Third, I cannot trust outside data. GitHub text is always inserted as plain text, and links must point to github.com, so bad data cannot inject code."**

**"Not solved yet: the contact form sends nothing until I add a form service address. I tested in Chrome only, not Safari or Firefox. And project details are written by hand in the HTML."**

**"Next, I plan to load projects from a JSON file, deliver real messages, and add an Arabic and English switch."**

---

## 4. Conclusion (about 1 minute)

**"To finish. The site is complete, responsive and accessible. It has 144 automated browser tests that all pass, and Lighthouse scores 100 in all four categories. The page is about 144 kilobytes, with no libraries."**

**"New in this final version: the Quick Menu, the GitHub overview with its language chart, the offline banner, a clean print layout, and a friendly 404 page."**

**"What I learned: design for failure first, because offline and broken data are normal. Measure instead of guessing, because the tests and Lighthouse found problems I could not see. And treat accessibility as part of quality from the start."**

**"The code, documentation and a demo video are in my GitHub repository, and the site is live at [say the address once it is published]. Thank you. I'm happy to answer questions."**

---

## If something goes wrong during the live demo

| Problem | What to do |
|---|---|
| No internet at all | Say "I will show the recorded demo". Play `presentation/demo-video.mp4` and talk over it, following sections 2.1 to 2.6. |
| The GitHub section shows an error | Say "This is exactly the failure case I designed for". Point at the message and the **Try again** button, then continue. It is a valid demo of error handling. |
| Ctrl+K does nothing | Click the **Quick Menu** button in the header instead. |
| You are short of time | Skip 2.2 (filtering). Keep GitHub, Quick Menu and the failure demo. |
| You are over time | Shorten 2.7 and the "not solved" list in the deep dive. |

## Questions you may get (short answers)

- **Why plain JavaScript and no framework?** To learn the fundamentals and keep the page small, about 144 KB. This is one page with a small amount of saved state, so a framework would add more than it solves.
- **How does the Quick Menu work?** A native `<dialog>` holds a search box and a list. Typing filters the commands, the arrow keys move, Enter runs one. It follows the standard accessible combobox pattern.
- **How do you know the AI's code is correct?** I do not trust it by default. Every feature has automated tests that open the site in a real browser, ESLint and an HTML checker run on the code, and Lighthouse measures the result.
- **How is data kept safe?** Text from GitHub and from visitors is inserted as plain text, never as HTML. Saved values are checked when they load, so edited or broken storage falls back to safe defaults.
- **Why is the contact form in demo mode?** A site with no server cannot send email by itself. It needs a form service, which is one setting (`formEndpoint` in `js/script.js`) that I left empty on purpose.
- **What would you improve first?** Delivering real messages, then moving the project list into a JSON file.
