# AI Usage Report — Assignment 3

## Student Information

**Name:** Shahad Alzahrani  
**Student ID:** 202323210  
**Course:** SWE363 — Web Engineering

## 1. AI Tools Used

I used two AI tools during Assignment 3:

- **Claude (Anthropic):** Used to extend my Assignment 2 portfolio, implement advanced features, improve code organization, run tests, and prepare documentation.
- **ChatGPT (OpenAI):** Used to understand the requirements, ask programming questions, debug errors, improve features, and understand the JavaScript code.

## 2. Purpose of Using AI

The purpose of using AI was to improve my existing Assignment 2 portfolio and implement the advanced functionality required for Assignment 3.

The main requirements were API integration, complex logic, state management, performance optimization, and debugging.

## 3. How AI Was Used

| Requirement | AI Contribution |
|---|---|
| **API Integration** | Claude helped implement the GitHub REST API, loading states, error messages, retry functionality, saved project data, and API timeout handling. ChatGPT explained `fetch()`, `async/await`, and how to display repositories. |
| **Complex Logic** | AI helped implement and explain project searching, filtering, sorting by date, limiting displayed projects, dynamic project counts, and handling empty search results. |
| **State Management** | Claude helped implement saved application state, visitor name, timer, and visit counter. ChatGPT explained saving dark/light mode using `localStorage`. |
| **Contact Form** | Claude helped implement advanced validation, draft saving, spam protection, and submission cooldown. ChatGPT helped me understand and fix empty-field validation using `.trim()` and `||`. |
| **Performance** | Claude helped optimize images, improve CSS and JavaScript, and test performance using Lighthouse. ChatGPT explained debouncing, reusable functions, responsive layouts, and removing unused code. |
| **Error Handling** | AI helped with fallback projects, Retry buttons, HTTP errors, missing API data, and `AbortController` to prevent outdated API requests from replacing newer results. |
| **Testing** | Claude created automated browser tests and performed performance checks. ChatGPT explained how to run Lighthouse and test the website manually. |
| **Documentation** | AI helped prepare the README, technical documentation, and AI Usage Report. |

## 4. Example Prompts Used

### Claude Prompts

- Continue my Assignment 2 portfolio into Assignment 3.
- Implement the requirements for API integration, complex logic, state management, and performance.
- Follow the required repository structure.
- Improve the existing portfolio while keeping its design.
- Test the website and fix problems.
- Prepare the README, technical documentation, and AI usage report.

### ChatGPT Prompts

**API Integration**
- "What external API would be most suitable for my student portfolio?"
- "How can I show my GitHub projects using an API?"
- "Explain step by step how to fetch and display my GitHub repositories."
- "Doesn't catch always detect API errors?"
- "Show a retry button if fetch fails."
- "Can I show my old projects if the API stops working?"
- "Can I prevent old API results from replacing new?"

**Complex Logic**
- "How can I implement project filtering?"
- "I want the search work together with filtering."
- "How do I keep the project count changing automatically after filtering?"
- "How can I let visitors choose how many projects to display?"
- "I want to make search ignore upper and lowercase."
- "If no projects match the selected filter"
- "If the user changes the filter before fetch finishes"

**State Management**
- "I want to save dark mode after refreshing."
- "How do I add a timer or counter?"

**Performance and Debugging**
- "How do I test my website using Lighthouse?"
- "What parts didn't I use to remove?"
- "Why is my event listener running more than once?"
- "Can I stop the same project from appearing twice?"
- "Avoid repeating the same HTML when creating project cards?"
- "Can I make sure the API content doesn't break my page layout?"
- "Check this what's wrong" (with my JavaScript code).
- "It's still accepting empty fields, fix."

## 5. My Role and Understanding

I provided my Assignment 2 portfolio, the Assignment 3 requirements, and questions about the code.

Claude helped develop and organize the project. I also used ChatGPT to understand the implementation and solve programming problems.

I learned:

- How `fetch()` and `async/await` work.
- Why `response.json()` needs `await`.
- How to use `response.ok` and `try/catch`.
- How `.filter()`, `.sort()`, and `.slice()` work.
- How to combine searching, filtering, and sorting.
- How to save user preferences using `localStorage`.
- How `.trim()` prevents submitting spaces as input.
- Why the `input` event runs every time a user types.
- How debouncing improves performance.
- How `AbortController` manages API requests.
- How `textContent` safely displays API information.
- Why reusable functions improve code organization.

## 6. Problem-Solving and Debugging

During development, I used AI to understand and address several problems.

**Problem 1: GitHub API data was not processed correctly.**

I forgot to use `await` with `response.json()`. ChatGPT explained that it returns a Promise and that I must wait for the data before processing it.

**Problem 2: Project sorting was incorrect.**

I tried subtracting date strings directly. ChatGPT explained how to convert dates and sort projects from newest to oldest.

**Problem 3: Empty contact form fields were accepted.**

My validation used `&&`, which only rejected the form when all fields were empty. I changed it to `||` and used `.trim()` to reject spaces.

**Problem 4: Search appeared to run multiple times.**

I learned that the `input` event runs after each character. ChatGPT explained debouncing to reduce unnecessary updates.

**Problem 5: GitHub API failures.**

AI helped with fallback projects, friendly error messages, and a Retry button so the website could still display projects when GitHub was unavailable.

**Problem 6: Duplicate project cards.**

ChatGPT explained how clearing the container and using reusable functions can prevent duplicate cards.

**Problem 7: Outdated API responses.**

ChatGPT explained how `AbortController` and request checks prevent older responses from replacing newer ones.

**Problem 8: Layout shift during loading.**

Claude identified a layout-shift issue during Lighthouse testing and adjusted the page to reserve space for dynamic content.

## 7. Performance Improvements and Testing

Claude assisted with the following reported improvements:

- Converted images to WebP, reducing their combined size from approximately 1,622 KB to 49 KB.
- Added image dimensions to reduce layout shifts.
- Used `defer` for JavaScript loading.
- Improved CSS organization using custom properties.
- Removed repeated code.
- Added automated browser tests.
- Used Lighthouse to check performance, accessibility, best practices, and SEO.
- Fixed a layout-shift issue found during testing.

Claude reported **100/100 for all four Lighthouse categories** in repeated local tests and approximately 79 automated browser tests.

I also used ChatGPT to understand how to test the website manually and run the tests.

I ran `npm install` inside the `tests` folder successfully, installing the required dependencies with no reported vulnerabilities.

The automated test results and Lighthouse scores should be confirmed on the final submitted version.

## 8. Limitations

- The GitHub API depends on an external service, so fallback projects are provided for unavailable data.
- The real GitHub repositories should be checked on the published website.
- Project dates and information should be checked for accuracy.
- The contact form uses demo mode unless a working form service is configured.
- Lighthouse scores may differ between local and published versions.
- Browser compatibility should be checked on other devices.

## 9. AI Usage Log

| Tool | Date | Purpose | Files Affected |
|---|---|---|---|
| Claude | Nov 21, 2026 | Extend Assignment 2 into Assignment 3 | Portfolio files |
| Claude | Nov 21, 2026 | Implement GitHub API integration | `index.html`, `js/script.js`, `css/styles.css` |
| Claude | Nov 21, 2026 | Add advanced logic and state management | HTML, CSS, JavaScript |
| Claude | Nov 21, 2026 | Optimize images and performance | `assets/images/`, HTML, CSS |
| Claude | Nov 21, 2026 | Implement contact form improvements | HTML, CSS, JavaScript |
| Claude | Nov 21, 2026 | Create automated tests and fix layout issues | `tests/`, HTML, JavaScript |
| Claude | Nov 21, 2026 | Prepare documentation | `README.md`, `docs/` |
| ChatGPT | Nov 21, 2026 | Explain Assignment 3 and GitHub API concepts | Code guidance |
| ChatGPT | Nov 21, 2026 | Explain searching, filtering, sorting, and project counts | JavaScript guidance |
| ChatGPT | Nov 21, 2026 | Explain fallback projects, API errors, and retry functionality | JavaScript guidance |
| ChatGPT | Nov 21, 2026 | Explain dark mode persistence and timer functionality | JavaScript guidance |
| ChatGPT | Nov 21, 2026 | Help debug contact form validation and event listeners | JavaScript guidance |
| ChatGPT | Nov 21, 2026 | Explain Lighthouse, code reuse, and performance | HTML, CSS, JavaScript guidance |
| ChatGPT | Nov 21, 2026 | Update AI Usage Report | `docs/ai-usage-report.md` |

## 10. Conclusion

I used Claude and ChatGPT as development and learning assistants during Assignment 3.

Claude mainly helped implement, organize, optimize, test, and document the portfolio. ChatGPT helped me understand the requirements, learn JavaScript concepts, identify errors, and improve the code.

AI helped me improve my understanding of API integration, complex logic, state management, performance, and debugging.

I am responsible for reviewing, testing, and understanding the final submitted project.

## 11. AI Declaration

I declare that I used Claude and ChatGPT as AI assistants during Assignment 3. Claude helped with coding, testing, and documentation, while ChatGPT helped me understand the requirements, debug errors, and improve my code. I reviewed the AI-generated work and take responsibility for my final submission.

**Name:** Shahad Alzahrani  
**Student ID:** 202323210  
**Date:** November 21, 2026  
**Signature:** Shahad Azlahrani