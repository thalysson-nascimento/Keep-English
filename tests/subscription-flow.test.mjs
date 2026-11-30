// Start preview-subscription.mjs first. CHROME_PATH can override the executable.
import test from "node:test";
import { checkBrowserPage } from "./headless-browser.mjs";

for (const currency of ["BRL", "USD", "CAD", "EUR"]) {
  test(`subscription displays Google's ${currency} price`, () =>
    checkBrowserPage(`http://127.0.0.1:8769/?check=1&currency=${currency}`));
}
for (const mode of ["pending", "cancelled", "mismatch", "on-hold"]) {
  test(`subscription never activates on ${mode}`, () =>
    checkBrowserPage(`http://127.0.0.1:8769/?check=1&mode=${mode}`));
}
