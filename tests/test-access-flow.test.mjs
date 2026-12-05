import test from "node:test";
import { checkBrowserPage } from "./headless-browser.mjs";

for (const mode of [
  "home",
  "overview",
  "delayed",
  "already-granted",
  "incomplete",
  "ad-error",
  "verification-error",
  "home-no-goal",
  "home-day-rollover",
]) {
  test(`rewarded test access: ${mode}`, () =>
    checkBrowserPage(`http://127.0.0.1:8769/?mode=${mode}`));
}
