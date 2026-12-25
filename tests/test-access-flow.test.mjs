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
  "home-completed-goal",
  "home-unlimited-locked",
  "home-unlimited",
]) {
  test(`rewarded test access: ${mode}`, () =>
    checkBrowserPage(`http://127.0.0.1:8769/?mode=${mode}`));
}

for (const options of [
  { width: 320, height: 640 },
  { width: 402, height: 874, dark: true },
]) {
  test(`premium offer: ${options.width}px`, () =>
    checkBrowserPage(
      "http://127.0.0.1:8769/?mode=home-premium-offer",
      options,
    ));
}

for (const options of [
  { width: 320, height: 640 },
  { width: 402, height: 874, dark: true },
  { width: 800, height: 600, reducedMotion: true },
]) {
  test(`activity sheet: ${options.width}px`, () =>
    checkBrowserPage("http://127.0.0.1:8769/?mode=activity", options));
}
