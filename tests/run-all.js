// Runs every test file one after another and prints a combined result.
const { spawnSync } = require("child_process");
const path = require("path");

const files = ["state", "projects", "api", "contact", "palette", "overview", "resilience", "quality", "responsive", "layout-shift"].map((n) => n + ".test.js");
let failed = 0;

for (const file of files) {
  console.log("\n=== " + file);
  const result = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: "inherit" });
  if (result.status !== 0) failed++;
}

console.log("\n" + (failed === 0 ? "All test files passed." : failed + " test file(s) failed."));
process.exit(failed ? 1 : 0);
