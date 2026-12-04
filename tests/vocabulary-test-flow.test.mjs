// Start preview-vocabulary-test.mjs first. CHROME_PATH can override the executable.
import test from "node:test";
import { checkBrowserPage } from "./headless-browser.mjs";

for (const mode of ["success", "server-score", "retry", "cooldown"]) {
  test(`vocabulary test flow: ${mode}`, () =>
    checkBrowserPage(`http://127.0.0.1:8768/?check=1&mode=${mode}`));
}

test("finishing removes the completed test from browser Back history", () =>
  checkBrowserPage("http://127.0.0.1:8768/history-origin"));

for (const stars of [0, 1, 2, 3]) {
  test(`new result layout and completion history: ${stars} stars`, () =>
    checkBrowserPage(`http://127.0.0.1:8768/resultado?check=1&stars=${stars}`, {
      width: 390,
      height: 844,
    }));
}
test("result X also discards the completed screen", () =>
  checkBrowserPage("http://127.0.0.1:8768/resultado?check=1&mode=close"));
test("retry requests an ad, closes its modal and replaces the result document", () =>
  checkBrowserPage("http://127.0.0.1:8768/resultado?check=1&mode=watch"));
test("premium retry replaces the result without requiring an ad", () =>
  checkBrowserPage(
    "http://127.0.0.1:8768/resultado?check=1&premium=1&mode=premium",
  ));
test("unchanged retries show the previous best and zero additional XP", () =>
  checkBrowserPage("http://127.0.0.1:8768/resultado?check=1&repeated=1"));

test("compact mobile layout respects reduced motion", () =>
  checkBrowserPage("http://127.0.0.1:8768/resultado?check=1&stars=2", {
    width: 320,
    height: 740,
    reducedMotion: true,
  }));
