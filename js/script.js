/* ==========================================================
   Portfolio script — final version (Assignment 4)

   1. Configuration
   2. Helpers
   3. State management (one object, saved in localStorage)
   4. Theme (light / dark)
   5. Visitor name and greeting
   6. Session: visit counter and time-on-site timer
   7. Projects: filter and sort
   8. GitHub repositories (external API) and the overview chart
   9. Contact form
   10. Quick menu (command palette)
   11. Connection status and printing
========================================================== */

(function () {
  "use strict";


  /* ========================================================
     1. Configuration
  ======================================================== */

  const CONFIG = {
    storageKey: "portfolioState",
    githubUser: "shahadalzahrani3",   // whose repositories are shown
    repoCacheKey: "portfolioRepoCache",
    repoCacheMinutes: 10,             // reuse saved data for this long
    requestTimeoutMs: 8000,           // give up on the API after 8 seconds

    // Contact form
    // Paste a form service URL (for example a Formspree endpoint) here to
    // send real messages. While it is empty the form runs in demo mode:
    // everything is validated, but nothing is sent anywhere.
    formEndpoint: "",
    draftKey: "portfolioDraft",
    lastMessageKey: "portfolioLastMessage",
    messageCooldownSeconds: 30
  };


  /* ========================================================
     2. Helpers
  ======================================================== */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  // Build an element and set its text safely (textContent never runs HTML,
  // so data from an API cannot inject markup into the page)
  function el(tag, className, text) {
    const node = document.createElement(tag);

    if (className) {
      node.className = className;
    }

    if (text !== undefined) {
      node.textContent = text;
    }

    return node;
  }

  // Wait until the user stops typing before running expensive work
  function debounce(callback, delay) {
    let timeoutId;

    return function () {
      const args = arguments;
      clearTimeout(timeoutId);
      timeoutId = setTimeout(function () {
        callback.apply(null, args);
      }, delay);
    };
  }

  // localStorage can throw (private browsing, blocked storage, full quota),
  // so every read and write is wrapped and never crashes the page.
  const store = {
    read(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    write(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* nothing to remove */
      }
    }
  };


  /* ========================================================
     3. State management
     All remembered information lives in one object. Values read
     from localStorage are validated, so corrupted or edited data
     falls back to a safe default instead of breaking the page.
  ======================================================== */

  // 2 to 30 characters: letters (any language), spaces, - ' .
  const NAME_PATTERN = /^[\p{L}][\p{L}\p{M}\s'’.-]{1,29}$/u;

  function isValidName(value) {
    return typeof value === "string" && NAME_PATTERN.test(value.trim());
  }

  const ALLOWED_VALUES = {
    theme: ["light", "dark"],
    category: ["all", "web", "database"],
    level: ["all", "beginner", "advanced"],
    sort: ["newest", "oldest", "az", "za"],
    repoSort: ["updated", "stars", "name"]
  };

  const DEFAULT_STATE = {
    theme: null,          // null = follow the visitor's system preference
    visitorName: "",
    visits: 0,
    category: "all",
    level: "all",
    sort: "newest",
    repoSort: "updated"
  };

  function loadState() {
    const saved = store.read(CONFIG.storageKey, {});
    const state = Object.assign({}, DEFAULT_STATE);

    if (!saved || typeof saved !== "object") {
      return state;
    }

    if (isValidName(saved.visitorName)) {
      state.visitorName = saved.visitorName.trim();
    }

    if (Number.isInteger(saved.visits) && saved.visits >= 0) {
      state.visits = saved.visits;
    }

    Object.keys(ALLOWED_VALUES).forEach(function (key) {
      if (ALLOWED_VALUES[key].includes(saved[key])) {
        state[key] = saved[key];
      }
    });

    return state;
  }

  const state = loadState();

  function setState(changes) {
    Object.assign(state, changes);
    store.write(CONFIG.storageKey, state);
  }


  /* ========================================================
     4. Theme (light / dark)
  ======================================================== */

  const themeButton = $("#themeButton");
  const systemDark = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : { matches: false };

  function currentTheme() {
    return state.theme || (systemDark.matches ? "dark" : "light");
  }

  function applyTheme() {
    const isDark = currentTheme() === "dark";
    document.documentElement.classList.toggle("dark-mode", isDark);
    themeButton.textContent = isDark ? "Light Mode" : "Dark Mode";
  }

  themeButton.addEventListener("click", function () {
    setState({ theme: currentTheme() === "dark" ? "light" : "dark" });
    applyTheme();
  });

  // Until the visitor chooses a theme, follow system changes live
  if (systemDark.addEventListener) {
    systemDark.addEventListener("change", function () {
      if (!state.theme) {
        applyTheme();
      }
    });
  }


  /* ========================================================
     5. Visitor name and greeting
  ======================================================== */

  const greeting = $("#greeting");
  const visitorForm = $("#visitorForm");
  const visitorInput = $("#visitorName");
  const visitorMessage = $("#visitorMessage");
  const clearVisitor = $("#clearVisitor");

  function timeOfDay() {
    const hour = new Date().getHours();

    if (hour < 12) {
      return "morning";
    }

    return hour < 18 ? "afternoon" : "evening";
  }

  function renderVisitor() {
    const name = state.visitorName;

    greeting.textContent = name
      ? "Good " + timeOfDay() + ", " + name + "! Welcome to my portfolio."
      : "Good " + timeOfDay() + "! Welcome to my portfolio.";

    // CSS shows the form for new visitors and the "change name" link for
    // known ones. The class is also set by a small script in <head> before
    // the first paint, so the header does not change size when this runs.
    document.documentElement.classList.toggle("has-name", Boolean(name));

    // Other features (project messages, contact form) can react to this
    document.dispatchEvent(new CustomEvent("visitorchange"));
  }

  visitorForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const name = visitorInput.value.trim().replace(/\s+/g, " ");

    if (!name) {
      visitorMessage.textContent = "Please type your name first.";
      return;
    }

    if (!isValidName(name)) {
      visitorMessage.textContent =
        "Use 2 to 30 letters (spaces, hyphens and apostrophes are fine).";
      return;
    }

    visitorMessage.textContent = "";
    visitorInput.value = "";
    setState({ visitorName: name });
    renderVisitor();
  });

  clearVisitor.addEventListener("click", function () {
    setState({ visitorName: "" });
    renderVisitor();
    visitorInput.focus();
  });


  /* ========================================================
     6. Session: visit counter and time-on-site timer
  ======================================================== */

  const visitCount = $("#visitCount");
  const visitDivider = $("#visitDivider");
  const sessionTimer = $("#sessionTimer");

  // Count one visit per browser session, so refreshing does not inflate it
  function countVisit() {
    let alreadyCounted = false;

    try {
      alreadyCounted = sessionStorage.getItem("portfolioVisitCounted") === "1";
      sessionStorage.setItem("portfolioVisitCounted", "1");
    } catch {
      alreadyCounted = true; // storage blocked: do not guess
    }

    if (!alreadyCounted) {
      setState({ visits: state.visits + 1 });
    }

    if (state.visits < 1) {
      visitCount.hidden = true;
      visitDivider.hidden = true;
      return;
    }

    visitCount.textContent =
      state.visits === 1 ? "First visit" : "Visit #" + state.visits;
  }

  function formatDuration(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");

    return hours > 0 ? hours + ":" + minutes + ":" + seconds : minutes + ":" + seconds;
  }

  // The time is calculated from the start timestamp, not by adding 1 each
  // second, so it stays correct even if the browser throttles the interval.
  const sessionStart = Date.now();
  let timerId = null;

  function updateTimer() {
    sessionTimer.textContent =
      formatDuration(Math.floor((Date.now() - sessionStart) / 1000));
  }

  function startTimer() {
    if (timerId === null) {
      updateTimer();
      timerId = setInterval(updateTimer, 1000);
    }
  }

  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }

  // Do not update the page while the tab is hidden (saves CPU and battery)
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopTimer();
    } else {
      startTimer();
    }
  });


  /* ========================================================
     7. Projects: filter and sort
     Rules, in order:
       1. keep only cards that match the chosen category
       2. AND match the chosen level
       3. sort what is left (newest, oldest, A-Z, Z-A)
       4. show/hide cards and re-order them in the page
       5. update the level message, the counter and the empty state
  ======================================================== */

  const projectsContainer = $("#projectsContainer");
  const projectCards = $$(".project-card", projectsContainer);
  const projectChips = $$("#projects [data-group]");
  const projectSort = $("#projectSort");
  const levelMessage = $("#levelMessage");
  const projectCount = $("#projectCount");
  const noProjectsMessage = $("#noProjectsMessage");

  // Ties are broken by title so the order is always predictable
  const byTitle = (a, b) => a.dataset.title.localeCompare(b.dataset.title);

  const SORTERS = {
    newest: (a, b) => b.dataset.date.localeCompare(a.dataset.date) || byTitle(a, b),
    oldest: (a, b) => a.dataset.date.localeCompare(b.dataset.date) || byTitle(a, b),
    az: byTitle,
    za: (a, b) => byTitle(b, a)
  };

  function levelMessageText() {
    const greetingName = state.visitorName ? "Hi " + state.visitorName + "! " : "";

    if (state.level === "beginner") {
      return greetingName +
        "Beginner view: visual, easy-to-follow projects that need no technical background.";
    }

    if (state.level === "advanced") {
      return greetingName +
        "Advanced view: technical projects that involve databases, SQL and scheduling logic.";
    }

    return greetingName +
      "Showing projects of every level. Choose Beginner or Advanced to match your experience.";
  }

  function renderProjects() {

    // Steps 1 and 2: both conditions must be true
    const matching = projectCards.filter(function (card) {
      const categoryMatches =
        state.category === "all" || card.dataset.category === state.category;
      const levelMatches =
        state.level === "all" || card.dataset.level === state.level;

      return categoryMatches && levelMatches;
    });

    // Step 3: sort the matching cards
    matching.sort(SORTERS[state.sort]);

    // Step 4: show/hide, then place the visible cards in sorted order.
    // A card is only moved when it is not already in the right place.
    projectCards.forEach(function (card) {
      card.hidden = !matching.includes(card);
    });

    matching.forEach(function (card, index) {
      const current = projectsContainer.children[index];

      if (current !== card) {
        projectsContainer.insertBefore(card, current);
      }
    });

    // Step 5: messages, counter, empty state and control states
    levelMessage.textContent = levelMessageText();
    projectCount.textContent =
      "Showing " + matching.length + " of " + projectCards.length + " projects";
    noProjectsMessage.hidden = matching.length > 0;

    projectChips.forEach(function (chip) {
      const isActive = state[chip.dataset.group] === chip.dataset.value;
      chip.classList.toggle("active", isActive);
      chip.setAttribute("aria-pressed", String(isActive));
    });

    projectSort.value = state.sort;
  }

  projectChips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      const group = chip.dataset.group;

      if (ALLOWED_VALUES[group].includes(chip.dataset.value)) {
        setState({ [group]: chip.dataset.value });
        renderProjects();
      }
    });
  });

  projectSort.addEventListener("change", function () {
    if (ALLOWED_VALUES.sort.includes(projectSort.value)) {
      setState({ sort: projectSort.value });
      renderProjects();
    }
  });

  function resetProjectFilters() {
    setState({ category: "all", level: "all", sort: "newest" });
    renderProjects();
  }

  $("#resetFilters").addEventListener("click", resetProjectFilters);
  $("#noProjectsReset").addEventListener("click", resetProjectFilters);

  // The level message greets the visitor by name
  document.addEventListener("visitorchange", renderProjects);


  /* ========================================================
     8. GitHub repositories (external API)

     Flow:
       1. wait until the section is close to the screen (saves API calls)
       2. use a saved copy if it is fresh (less than 10 minutes old)
       3. otherwise call the GitHub REST API (with a timeout)
       4. on failure show a saved copy if one exists, or a friendly
          error message with a "Try again" button
  ======================================================== */

  const GITHUB_PROFILE_URL = "https://github.com/";

  const repoList = $("#repoList");
  const repoSearch = $("#repoSearch");
  const repoLanguage = $("#repoLanguage");
  const repoSortSelect = $("#repoSort");
  const repoStatus = $("#repoStatus");
  const repoNotice = $("#repoNotice");
  const repoError = $("#repoError");
  const repoErrorText = $("#repoErrorText");
  const repoEmpty = $("#repoEmpty");

  // Overview card (totals and language bar)
  const insights = $("#repoInsights");
  const statRepos = $("#statRepos");
  const statLanguages = $("#statLanguages");
  const statStars = $("#statStars");
  const statUpdated = $("#statUpdated");
  const langBar = $("#langBar");
  const langLegend = $("#langLegend");
  const langTable = $("#langTable");

  // The bar shows the five most common languages; the rest is grouped
  const MAX_LANGUAGES = 5;

  let allRepos = [];
  let lastSynced = 0;

  // Each kind of failure gets its own plain-language explanation
  const API_MESSAGES = {
    network: "I couldn't reach GitHub. Please check your internet connection and try again.",
    timeout: "GitHub took too long to respond. Please try again in a moment.",
    "rate-limit": "GitHub has temporarily limited requests from this network. Please try again in a few minutes.",
    "not-found": "That GitHub account could not be found.",
    server: "GitHub is having trouble right now. Please try again later.",
    "bad-data": "GitHub sent data I could not read. Please try again later."
  };

  class ApiError extends Error {
    constructor(kind) {
      super(API_MESSAGES[kind] || API_MESSAGES.server);
      this.kind = kind;
    }
  }

  function statusToError(status) {
    if (status === 404) {
      return new ApiError("not-found");
    }

    if (status === 403 || status === 429) {
      return new ApiError("rate-limit");
    }

    return new ApiError("server");
  }

  // Convert one API item into the small shape the page uses
  function fromApi(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    return {
      name: raw.name,
      description: raw.description,
      language: raw.language,
      stars: raw.stargazers_count,
      forks: raw.forks_count,
      updated: Date.parse(raw.pushed_at || raw.updated_at),
      url: raw.html_url
    };
  }

  // Validate a repository (from the API or from the saved copy).
  // Links must point to github.com, so a bad value cannot become a
  // javascript: link.
  function cleanRepo(repo) {
    if (
      !repo ||
      typeof repo.name !== "string" ||
      typeof repo.url !== "string" ||
      !repo.url.startsWith(GITHUB_PROFILE_URL)
    ) {
      return null;
    }

    return {
      name: repo.name,
      description: typeof repo.description === "string" ? repo.description : "",
      language: typeof repo.language === "string" ? repo.language : "",
      stars: Number.isFinite(repo.stars) ? repo.stars : 0,
      forks: Number.isFinite(repo.forks) ? repo.forks : 0,
      updated: Number.isFinite(repo.updated) ? repo.updated : 0,
      url: repo.url
    };
  }

  async function fetchRepos() {
    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, CONFIG.requestTimeoutMs);

    const url =
      "https://api.github.com/users/" +
      encodeURIComponent(CONFIG.githubUser) +
      "/repos?per_page=100&sort=updated";

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/vnd.github+json" },
        signal: controller.signal
      });

      if (!response.ok) {
        throw statusToError(response.status);
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new ApiError("bad-data");
      }

      return data.map(fromApi).map(cleanRepo).filter(Boolean);

    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }

      if (error.name === "AbortError") {
        throw new ApiError("timeout");
      }

      // response.json() throws a SyntaxError when the body is not valid JSON
      throw new ApiError(error instanceof SyntaxError ? "bad-data" : "network");

    } finally {
      clearTimeout(timer);
    }
  }

  // ----- saved copy (cache) -----

  function readRepoCache() {
    const cache = store.read(CONFIG.repoCacheKey, null);

    if (
      !cache ||
      cache.user !== CONFIG.githubUser ||
      !Number.isFinite(cache.savedAt) ||
      !Array.isArray(cache.repos)
    ) {
      return null;
    }

    return { savedAt: cache.savedAt, repos: cache.repos.map(cleanRepo).filter(Boolean) };
  }

  function writeRepoCache(repos) {
    store.write(CONFIG.repoCacheKey, {
      user: CONFIG.githubUser,
      savedAt: Date.now(),
      repos: repos
    });
  }

  function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatDate(timestamp) {
    return new Date(timestamp).toLocaleDateString("en", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }

  // ----- screen states: loading, error, data -----

  function setRepoControlsEnabled(enabled) {
    [repoSearch, repoLanguage, repoSortSelect].forEach(function (control) {
      control.disabled = !enabled;
    });
  }

  // Show as many placeholders as there will probably be cards: the size of
  // the last saved list, or 6 for a first visit. This keeps the content
  // below from jumping when the real cards arrive.
  function showLoading() {
    const cached = readRepoCache();
    const count = cached && cached.repos.length > 0
      ? Math.min(cached.repos.length, 12)
      : 6;
    const placeholders = [];

    for (let i = 0; i < count; i++) {
      placeholders.push(el("div", "skeleton"));
    }

    repoList.setAttribute("aria-busy", "true");
    repoList.replaceChildren(...placeholders);
    showInsightsSkeleton();
    repoStatus.textContent = "Loading repositories from GitHub...";
    repoNotice.hidden = true;
    repoError.hidden = true;
    repoEmpty.hidden = true;
    setRepoControlsEnabled(false);
  }

  function showError(error) {
    repoList.setAttribute("aria-busy", "false");
    repoList.replaceChildren();
    insights.hidden = true;
    repoStatus.textContent = "";
    setRepoControlsEnabled(false);
    repoEmpty.hidden = true;
    repoErrorText.textContent = error.message;
    repoError.hidden = false;
  }

  function showRepos(repos, synced, notice) {
    allRepos = repos;
    lastSynced = synced;
    repoError.hidden = true;
    repoNotice.hidden = !notice;
    repoNotice.textContent = notice || "";

    buildLanguageOptions();
    setRepoControlsEnabled(repos.length > 0);
    renderInsights(repos);
    renderRepos();
  }

  function buildLanguageOptions() {
    const previous = repoLanguage.value;
    const languages = Array.from(
      new Set(allRepos.map(function (repo) { return repo.language; }).filter(Boolean))
    ).sort();

    repoLanguage.replaceChildren(new Option("All languages", "all"));

    languages.forEach(function (language) {
      repoLanguage.append(new Option(language, language));
    });

    if (allRepos.some(function (repo) { return !repo.language; })) {
      repoLanguage.append(new Option("No language detected", "none"));
    }

    // Keep the previous choice if it still exists
    const stillExists = Array.from(repoLanguage.options).some(function (option) {
      return option.value === previous;
    });
    repoLanguage.value = stillExists ? previous : "all";
  }

  // ----- overview: totals and language bar -----

  // Turn the repository list into the numbers the overview shows
  function summarizeRepos(repos) {
    const counts = new Map();
    let stars = 0;
    let latest = 0;
    let withoutLanguage = 0;

    repos.forEach(function (repo) {
      stars += repo.stars;
      latest = Math.max(latest, repo.updated);

      if (repo.language) {
        counts.set(repo.language, (counts.get(repo.language) || 0) + 1);
      } else {
        withoutLanguage++;
      }
    });

    // Most common first; equal counts are ordered by name so it never flickers
    const ranked = Array.from(counts.entries()).sort(function (a, b) {
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    });

    const parts = ranked.slice(0, MAX_LANGUAGES).map(function (entry) {
      return { name: entry[0], count: entry[1], other: false };
    });

    const otherCount = ranked.slice(MAX_LANGUAGES).reduce(function (sum, entry) {
      return sum + entry[1];
    }, withoutLanguage);

    if (otherCount > 0) {
      parts.push({ name: "Other", count: otherCount, other: true });
    }

    return {
      total: repos.length,
      languages: counts.size,
      stars: stars,
      latest: latest,
      parts: parts
    };
  }

  // Placeholders with the same layout as the real overview, so nothing jumps
  function showInsightsSkeleton() {
    const chips = [];

    for (let i = 0; i < MAX_LANGUAGES; i++) {
      chips.push(el("li", "skeleton-chip"));
    }

    insights.hidden = false;
    insights.classList.add("is-loading");
    insights.setAttribute("aria-busy", "true");

    [statRepos, statLanguages, statStars, statUpdated].forEach(function (tile) {
      tile.textContent = "\u2013";
    });

    langBar.setAttribute("aria-label", "Loading language overview");
    langBar.replaceChildren(el("span", "lang-seg lang-loading"));
    langLegend.replaceChildren(...chips);
    langTable.replaceChildren();
  }

  function renderInsights(repos) {
    insights.classList.remove("is-loading");
    insights.removeAttribute("aria-busy");

    if (repos.length === 0) {
      insights.hidden = true;
      return;
    }

    const summary = summarizeRepos(repos);
    const segments = [];
    const legendItems = [];
    const tableRows = [];
    const descriptions = [];

    summary.parts.forEach(function (part, index) {
      const share = Math.round((part.count / summary.total) * 100);
      const colorClass = part.other ? "lang-other" : "lang-c" + (index + 1);
      const noun = part.count === 1 ? " repository" : " repositories";
      const description = part.name + ": " + part.count + noun + " (" + share + "%)";

      // Bar segment: width follows the count. Names come from the API, so
      // they are only ever inserted as text.
      const segment = el("span", "lang-seg " + colorClass);
      segment.style.flexGrow = String(part.count);
      segment.title = description;
      segments.push(segment);

      // Legend entry: the colour mark sits next to the name and numbers
      const item = el("li", colorClass);
      const swatch = el("span", "swatch");
      swatch.setAttribute("aria-hidden", "true");
      item.append(
        swatch,
        el("span", "lang-name", part.name),
        el("span", "lang-count", part.count + " \u00b7 " + share + "%")
      );
      legendItems.push(item);

      // Table row: the same numbers without needing colour or a mouse
      const row = el("tr");
      row.append(
        el("th", "", part.name),
        el("td", "", String(part.count)),
        el("td", "", share + "%")
      );
      row.firstChild.setAttribute("scope", "row");
      tableRows.push(row);

      descriptions.push(description);
    });

    statRepos.textContent = String(summary.total);
    statLanguages.textContent = String(summary.languages);
    statStars.textContent = summary.stars.toLocaleString("en");
    statUpdated.textContent = summary.latest ? formatDate(summary.latest) : "\u2013";

    langBar.setAttribute(
      "aria-label",
      "Repositories by language. " + descriptions.join("; ") + "."
    );
    langBar.replaceChildren(...segments);
    langLegend.replaceChildren(...legendItems);
    langTable.replaceChildren(...tableRows);
    insights.hidden = false;
  }

  // ----- search, filter and sort -----

  const REPO_SORTERS = {
    updated: function (a, b) { return b.updated - a.updated; },
    stars: function (a, b) { return b.stars - a.stars || b.updated - a.updated; },
    name: function (a, b) { return a.name.localeCompare(b.name); }
  };

  function repoMatches(repo) {
    const query = repoSearch.value.trim().toLowerCase();
    const language = repoLanguage.value;

    const languageMatches =
      language === "all" ||
      (language === "none" ? !repo.language : repo.language === language);

    const searchMatches =
      !query ||
      repo.name.toLowerCase().includes(query) ||
      repo.description.toLowerCase().includes(query);

    return languageMatches && searchMatches;
  }

  function buildRepoCard(repo) {
    const card = el("article", "repo-card");

    const title = el("h3");
    const link = el("a", "", repo.name);
    link.href = repo.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    title.append(link);

    const description = el(
      "p",
      "repo-desc",
      repo.description || "No description provided."
    );

    const meta = el("p", "project-meta");

    if (repo.language) {
      meta.append(el("span", "badge", repo.language));
    }

    const stars = el("span", "", "\u2605 " + repo.stars);
    stars.setAttribute("aria-label", repo.stars + " stars");

    const forks = el("span", "", "Forks: " + repo.forks);

    meta.append(stars, forks);

    if (repo.updated) {
      const updated = el("time", "", "Updated " + formatDate(repo.updated));
      updated.dateTime = new Date(repo.updated).toISOString();
      meta.append(updated);
    }

    card.append(title, description, meta);
    return card;
  }

  function renderRepos() {
    const matching = allRepos.filter(repoMatches).sort(REPO_SORTERS[state.repoSort]);

    repoList.replaceChildren(...matching.map(buildRepoCard));
    repoList.setAttribute("aria-busy", "false");
    repoSortSelect.value = state.repoSort;

    repoEmpty.hidden = matching.length > 0 || allRepos.length === 0;

    if (allRepos.length === 0) {
      repoStatus.textContent = "No public repositories were found for this account yet.";
      return;
    }

    repoStatus.textContent =
      "Showing " + matching.length + " of " + allRepos.length +
      " repositories (last synced " + formatTime(lastSynced) + ")";
  }

  repoSearch.addEventListener("input", debounce(renderRepos, 250));
  repoLanguage.addEventListener("change", renderRepos);

  repoSortSelect.addEventListener("change", function () {
    if (ALLOWED_VALUES.repoSort.includes(repoSortSelect.value)) {
      setState({ repoSort: repoSortSelect.value });
      renderRepos();
    }
  });

  $("#repoClear").addEventListener("click", function () {
    repoSearch.value = "";
    repoLanguage.value = "all";
    renderRepos();
  });

  // ----- loading -----

  let loadingRepos = false;

  async function loadRepos(force) {
    if (loadingRepos) {
      return; // ignore double clicks while a request is running
    }

    loadingRepos = true;
    showLoading();

    const cached = readRepoCache();
    const cacheIsFresh =
      cached && Date.now() - cached.savedAt < CONFIG.repoCacheMinutes * 60000;

    if (cacheIsFresh && !force) {
      showRepos(cached.repos, cached.savedAt, "");
      loadingRepos = false;
      return;
    }

    // Only the network request is inside try/catch, so a programming
    // mistake elsewhere is never mistaken for an API failure.
    let repos = null;
    let failure = null;

    try {
      repos = await fetchRepos();
      writeRepoCache(repos);
    } catch (error) {
      failure = error;
    }

    if (!failure) {
      showRepos(repos, Date.now(), "");
    } else if (cached && cached.repos.length > 0) {
      showRepos(
        cached.repos,
        cached.savedAt,
        failure.message + " Showing the copy saved at " + formatTime(cached.savedAt) + "."
      );
    } else {
      showError(failure);
    }

    loadingRepos = false;
  }

  $("#repoRetry").addEventListener("click", function () {
    loadRepos(true);
  });

  // Only call the API when the visitor scrolls near the section.
  // GitHub allows just 60 anonymous requests per hour per network, so
  // there is no reason to spend one for visitors who never get that far.
  function startRepos() {
    showLoading();

    if (!("IntersectionObserver" in window)) {
      loadRepos(false);
      return;
    }

    const observer = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) {
        observer.disconnect();
        loadRepos(false);
      }
    }, { rootMargin: "300px" });

    observer.observe($("#github"));
  }


  /* ========================================================
     9. Contact form

     Submitting runs these steps in order and stops at the first
     one that fails:
       1. spam trap: a filled hidden field means a bot
       2. every field passes its rules (shown next to the field)
       3. the visitor is not sending messages too quickly
       4. send (or demo mode) while the button shows "Sending..."
       5. success: clear the form and the saved draft
          failure: keep what was typed and explain what happened
  ======================================================== */

  const MESSAGE_MIN = 10;
  const MESSAGE_MAX = 500;

  const contactForm = $("#contactForm");
  const formMessage = $("#formMessage");
  const submitButton = $("#submitButton");
  const messageCounter = $("#messageCounter");
  const honeypot = $("#website");

  const fields = {
    name: $("#name"),
    email: $("#email"),
    message: $("#message")
  };

  // A field only shows errors after the visitor has interacted with it
  const touched = { name: false, email: false, message: false };

  // Letters, digits and the usual symbols; domain labels cannot start or
  // end with a hyphen
  const EMAIL_PATTERN =
    /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

  // Each rule returns an error message, or "" when the value is fine
  const FORM_RULES = {

    name: function (value) {
      if (!value) {
        return "Please enter your name.";
      }
      if (value.length < 2) {
        return "Your name must be at least 2 characters.";
      }
      if (value.length > 50) {
        return "Your name must be 50 characters or fewer.";
      }
      if (!/^[\p{L}][\p{L}\p{M}\s'’.-]*$/u.test(value)) {
        return "Your name can only contain letters, spaces, hyphens and apostrophes.";
      }
      return "";
    },

    email: function (value) {
      if (!value) {
        return "Please enter your email address.";
      }
      if (/\s/.test(value)) {
        return "Email addresses cannot contain spaces.";
      }
      if (value.length > 254) {
        return "That email address is too long.";
      }

      const parts = value.split("@");
      const local = parts[0];
      const topLevel = value.split(".").pop();

      const looksValid =
        EMAIL_PATTERN.test(value) &&
        !value.includes("..") &&
        !local.startsWith(".") &&
        !local.endsWith(".") &&
        topLevel.length >= 2 &&
        !/^\d+$/.test(topLevel);

      return looksValid
        ? ""
        : "Please enter a valid email address, like name@example.com.";
    },

    message: function (value) {
      if (!value) {
        return "Please write a message.";
      }
      if (value.length < MESSAGE_MIN) {
        return "Your message is too short (" + value.length + " of at least " +
          MESSAGE_MIN + " characters).";
      }
      if (value.length > MESSAGE_MAX) {
        return "Your message is too long (maximum " + MESSAGE_MAX + " characters).";
      }
      if (value.split(/\s+/).length < 2) {
        return "Please write at least two words.";
      }
      return "";
    }
  };

  // Clean a value before it is checked or sent
  function fieldValue(name) {
    const value = fields[name].value.trim();
    return name === "name" ? value.replace(/\s+/g, " ") : value;
  }

  function showFieldError(name, message) {
    $("#" + name + "Error").textContent = message;

    if (message) {
      fields[name].setAttribute("aria-invalid", "true");
    } else {
      fields[name].removeAttribute("aria-invalid");
    }
  }

  function checkField(name) {
    const message = FORM_RULES[name](fieldValue(name));
    showFieldError(name, message);
    return message === "";
  }

  function setFormMessage(text, kind) {
    formMessage.textContent = text;
    formMessage.classList.remove("success", "error");

    if (kind) {
      formMessage.classList.add(kind);
    }
  }

  function updateCounter() {
    const length = fields.message.value.length;
    messageCounter.textContent = length + " / " + MESSAGE_MAX;
    messageCounter.classList.toggle("near-limit", length >= MESSAGE_MAX * 0.9);
  }

  // ----- draft: keep what the visitor typed if they leave the page -----

  const saveDraft = debounce(function () {
    store.write(CONFIG.draftKey, {
      name: fields.name.value,
      email: fields.email.value,
      message: fields.message.value
    });
  }, 400);

  function loadDraft() {
    const draft = store.read(CONFIG.draftKey, null);

    if (!draft || typeof draft !== "object") {
      return;
    }

    Object.keys(fields).forEach(function (name) {
      if (typeof draft[name] === "string") {
        fields[name].value = draft[name].slice(0, fields[name].maxLength);
      }
    });
  }

  // Use the saved visitor name as a starting point for the Name field
  function prefillName() {
    if (state.visitorName && !fields.name.value.trim()) {
      fields.name.value = state.visitorName;
    }
  }

  // ----- sending -----

  function cooldownSecondsLeft() {
    const last = store.read(CONFIG.lastMessageKey, 0);

    if (!Number.isFinite(last)) {
      return 0;
    }

    const limit = CONFIG.messageCooldownSeconds * 1000;
    const left = Math.min(limit, limit - (Date.now() - last));

    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  async function sendMessage(payload) {
    // Demo mode: no service is configured, so nothing leaves the browser
    if (!CONFIG.formEndpoint) {
      await new Promise(function (resolve) { setTimeout(resolve, 700); });
      return { demo: true };
    }

    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, CONFIG.requestTimeoutMs);

    try {
      // FormData + an Accept header is a "simple" cross-origin request (no
      // CORS preflight) and is accepted by Formspree and similar services.
      const body = new FormData();

      Object.keys(payload).forEach(function (key) {
        body.append(key, payload[key]);
      });

      const response = await fetch(CONFIG.formEndpoint, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: body,
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error("The form service answered with status " + response.status);
      }

      return { demo: false };

    } finally {
      clearTimeout(timer);
    }
  }

  function resetContactForm() {
    contactForm.reset();

    Object.keys(fields).forEach(function (name) {
      touched[name] = false;
      showFieldError(name, "");
    });

    updateCounter();
    store.remove(CONFIG.draftKey);
  }

  function setSending(isSending) {
    submitButton.disabled = isSending;
    submitButton.textContent = isSending ? "Sending..." : "Send Message";
    contactForm.setAttribute("aria-busy", String(isSending));
  }

  let sending = false;

  contactForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (sending) {
      return;
    }

    setFormMessage("", "");

    // Step 1: spam trap. Pretend it worked so the bot learns nothing.
    if (honeypot.value !== "") {
      resetContactForm();
      setFormMessage("Thank you! Your message has been received.", "success");
      return;
    }

    // Step 2: every field must pass its rules
    const invalid = Object.keys(fields).filter(function (name) {
      touched[name] = true;
      return !checkField(name);
    });

    if (invalid.length > 0) {
      setFormMessage(
        "Please fix the " + invalid.length + " highlighted field" +
          (invalid.length === 1 ? "" : "s") + " and try again.",
        "error"
      );
      fields[invalid[0]].focus();
      return;
    }

    // Step 3: no rapid repeat submissions
    const wait = cooldownSecondsLeft();

    if (wait > 0) {
      setFormMessage(
        "You just sent a message. Please wait " + wait +
          " second" + (wait === 1 ? "" : "s") + " before sending another.",
        "error"
      );
      return;
    }

    // Step 4: send
    const payload = {
      name: fieldValue("name"),
      email: fieldValue("email"),
      message: fieldValue("message")
    };

    sending = true;
    setSending(true);

    try {
      const result = await sendMessage(payload);

      // Step 5a: success
      store.write(CONFIG.lastMessageKey, Date.now());
      resetContactForm();
      setFormMessage(
        result.demo
          ? "Thank you, " + payload.name + "! Your message passed every check. " +
            "(Demo mode: no mail service is connected, so nothing was actually sent.)"
          : "Thank you, " + payload.name + "! Your message has been sent.",
        "success"
      );

    } catch {
      // Step 5b: failure. Keep the text so the visitor can try again.
      setFormMessage(
        "Sorry, your message could not be sent. Please check your connection and try again.",
        "error"
      );

    } finally {
      sending = false;
      setSending(false);
    }
  });

  // Live feedback while typing (only after the visitor has touched a field)
  contactForm.addEventListener("input", function (event) {
    const name = event.target.name;

    if (!(name in fields)) {
      return;
    }

    if (name === "message") {
      updateCounter();
    }

    if (touched[name]) {
      checkField(name);
    }

    if (formMessage.classList.contains("error")) {
      setFormMessage("", "");
    }

    saveDraft();
  });

  // Check a field when the visitor leaves it (if they typed something)
  contactForm.addEventListener("focusout", function (event) {
    const name = event.target.name;

    if (name in fields && fields[name].value.trim() !== "") {
      touched[name] = true;
      checkField(name);
    }
  });

  document.addEventListener("visitorchange", prefillName);


  /* ========================================================
     10. Quick menu (command palette)

     Press Ctrl+K (Cmd+K on a Mac) or use the "Quick Menu" button.
     Type to narrow the list, move with the arrow keys, press Enter.
     It is a native <dialog>, so the browser keeps the focus inside it,
     closes it on Esc and returns focus to where the visitor was.

     Every command reuses a function that already exists above
     (setState, renderProjects, loadRepos...), so the menu is only
     another way to reach the same features.
  ======================================================== */

  const palette = $("#palette");
  const paletteInput = $("#paletteInput");
  const paletteList = $("#paletteList");
  const paletteEmpty = $("#paletteEmpty");
  const paletteButton = $("#paletteButton");

  const paletteSupported = typeof palette.showModal === "function";
  const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Scroll to a section and move the keyboard focus to its heading
  function goTo(sectionId) {
    const section = document.getElementById(sectionId);

    if (!section) {
      return;
    }

    section.scrollIntoView();

    const heading = $("h2", section);

    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }

  // Change the project filters, then bring the result into view
  function showProjects(changes) {
    setState(changes);
    renderProjects();
    goTo("projects");
  }

  // A command has: group (shown on the right), label (text or a function
  // for labels that depend on the current state), keywords (extra search
  // words) and run().
  const COMMANDS = [
    { group: "Go to", label: "About me", keywords: "bio skills",
      run: function () { goTo("about"); } },
    { group: "Go to", label: "Projects", keywords: "work portfolio",
      run: function () { goTo("projects"); } },
    { group: "Go to", label: "GitHub repositories", keywords: "code api",
      run: function () { goTo("github"); } },
    { group: "Go to", label: "Achievements", keywords: "awards scholarship ielts",
      run: function () { goTo("achievements"); } },
    { group: "Go to", label: "Contact form", keywords: "email message write",
      run: function () { goTo("contact"); fields.name.focus({ preventScroll: true }); } },

    { group: "Projects", label: "Show beginner projects", keywords: "level easy filter",
      run: function () { showProjects({ level: "beginner" }); } },
    { group: "Projects", label: "Show advanced projects", keywords: "level hard filter",
      run: function () { showProjects({ level: "advanced" }); } },
    { group: "Projects", label: "Show web development projects", keywords: "category filter",
      run: function () { showProjects({ category: "web" }); } },
    { group: "Projects", label: "Show database projects", keywords: "category sql filter",
      run: function () { showProjects({ category: "database" }); } },
    { group: "Projects", label: "Reset project filters", keywords: "clear all show every",
      run: function () { resetProjectFilters(); goTo("projects"); } },

    { group: "GitHub", label: "Search repositories", keywords: "find",
      run: function () {
        goTo("github");
        if (!repoSearch.disabled) { repoSearch.focus({ preventScroll: true }); }
      } },
    { group: "GitHub", label: "Sort repositories by stars", keywords: "most popular",
      run: function () { sortRepos("stars"); } },
    { group: "GitHub", label: "Sort repositories by last update", keywords: "recent newest",
      run: function () { sortRepos("updated"); } },
    { group: "GitHub", label: "Refresh GitHub data", keywords: "reload retry sync",
      run: function () { goTo("github"); loadRepos(true); } },
    { group: "GitHub", label: "Open my GitHub profile", keywords: "external link",
      run: function () {
        window.open(GITHUB_PROFILE_URL + encodeURIComponent(CONFIG.githubUser),
          "_blank", "noopener,noreferrer");
      } },

    { group: "Page", keywords: "theme light dark appearance switch",
      label: function () {
        return currentTheme() === "dark" ? "Switch to light mode" : "Switch to dark mode";
      },
      run: function () { themeButton.click(); } },
    { group: "Page", label: "Change visitor name", keywords: "greeting rename",
      run: function () {
        window.scrollTo(0, 0);
        if (state.visitorName) { clearVisitor.click(); } else { visitorInput.focus(); }
      } },
    { group: "Page", label: "Print or save as PDF", keywords: "resume cv download paper",
      run: function () { window.print(); } }
  ];

  function sortRepos(order) {
    setState({ repoSort: order });

    // Before the data arrives, the saved choice is simply used when it does
    if (allRepos.length > 0) {
      renderRepos();
    }
  }

  function commandLabel(command) {
    return typeof command.label === "function" ? command.label() : command.label;
  }

  let visibleCommands = [];
  let activeIndex = 0;

  function setActive(index) {
    const options = $$(".palette-option", paletteList);

    activeIndex = options.length === 0
      ? 0
      : (index + options.length) % options.length;

    options.forEach(function (option, i) {
      option.setAttribute("aria-selected", String(i === activeIndex));
    });

    if (options.length > 0) {
      paletteInput.setAttribute("aria-activedescendant", options[activeIndex].id);
      options[activeIndex].scrollIntoView({ block: "nearest" });
    } else {
      paletteInput.removeAttribute("aria-activedescendant");
    }
  }

  // Every word typed must appear somewhere in the label, group or keywords
  function renderPalette() {
    const query = paletteInput.value.trim();
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);

    visibleCommands = COMMANDS.filter(function (command) {
      const text = (commandLabel(command) + " " + command.group + " " + command.keywords)
        .toLowerCase();

      return words.every(function (word) { return text.includes(word); });
    });

    const options = visibleCommands.map(function (command, index) {
      const option = el("li", "palette-option");
      option.id = "paletteOption" + index;
      option.dataset.index = String(index);
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.append(
        el("span", "palette-label", commandLabel(command)),
        el("span", "palette-tag", command.group)
      );
      return option;
    });

    paletteList.replaceChildren(...options);
    paletteEmpty.hidden = options.length > 0;
    paletteEmpty.textContent = options.length > 0
      ? ""
      : "No commands match \u201c" + query + "\u201d.";

    setActive(0);
  }

  function openPalette() {
    if (!paletteSupported || palette.open) {
      return;
    }

    paletteInput.value = "";
    renderPalette();
    palette.showModal();
    paletteInput.focus();
  }

  function closePalette() {
    if (palette.open) {
      palette.close();
    }
  }

  function runCommand(index) {
    const command = visibleCommands[index];

    if (command) {
      closePalette(); // first, so focus is back on the page before the command moves it
      command.run();
    }
  }

  if (paletteSupported) {
    $("#paletteShortcut").textContent = isApple ? "\u2318K" : "Ctrl+K";

    paletteButton.addEventListener("click", openPalette);
    $("#paletteClose").addEventListener("click", closePalette);
    paletteInput.addEventListener("input", renderPalette);

    paletteInput.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive(activeIndex + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive(activeIndex - 1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        runCommand(activeIndex);
      }
    });

    paletteList.addEventListener("click", function (event) {
      const option = event.target.closest(".palette-option");

      if (option) {
        runCommand(Number(option.dataset.index));
      }
    });

    // Pointer movement (not "mouseover") so scrolling the list with the
    // wheel does not change the highlighted command by accident
    paletteList.addEventListener("pointermove", function (event) {
      const option = event.target.closest(".palette-option");

      if (option && Number(option.dataset.index) !== activeIndex) {
        setActive(Number(option.dataset.index));
      }
    });

    // A click on the dark area around the box lands on the <dialog> itself
    palette.addEventListener("click", function (event) {
      if (event.target === palette) {
        closePalette();
      }
    });

    document.addEventListener("keydown", function (event) {
      const isShortcut =
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k";

      if (isShortcut) {
        event.preventDefault();

        if (palette.open) {
          closePalette();
        } else {
          openPalette();
        }
      }
    });
  } else {
    // Very old browsers have no <dialog>: hide the button instead of
    // showing one that does nothing. Everything is still reachable by scrolling.
    paletteButton.hidden = true;
  }


  /* ========================================================
     11. Connection status and printing
     - While the device is offline a banner explains which features
       need the internet.
     - When the connection returns, GitHub data that failed to load
       (or is only a saved copy) is fetched again automatically.
  ======================================================== */

  const connectionBanner = $("#connectionBanner");

  function updateConnection() {
    const offline = navigator.onLine === false;

    connectionBanner.hidden = !offline;
    connectionBanner.textContent = offline
      ? "You are offline. GitHub data and the contact form need an internet connection."
      : "";
  }

  window.addEventListener("offline", updateConnection);

  window.addEventListener("online", function () {
    updateConnection();

    const needsRefresh = !repoError.hidden || !repoNotice.hidden;

    if (needsRefresh) {
      loadRepos(true);
    }
  });

  $("#printButton").addEventListener("click", function () {
    window.print();
  });


  /* ========================================================
     Start the page
  ======================================================== */

  applyTheme();
  renderProjects();
  loadDraft();
  updateCounter();
  renderVisitor();
  startRepos();
  countVisit();
  startTimer();
  updateConnection();

})();
