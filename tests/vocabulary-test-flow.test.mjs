// Start preview-vocabulary-test.mjs first. CHROME_PATH can override the executable.
import test from "node:test";
import { checkBrowserPage } from "./headless-browser.mjs";

for (const mode of ["success", "server-score", "retry", "cooldown"]) {
  test(`vocabulary test flow: ${mode}`, () =>
    checkBrowserPage(`http://127.0.0.1:8768/?check=1&mode=${mode}`));
}

test("finishing removes the completed test from browser Back history", () =>
  checkBrowserPage("http://127.0.0.1:8768/history-origin"));
