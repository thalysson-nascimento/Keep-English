// Start preview-vocabulary-test.mjs first. CHROME_PATH can override the executable.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";

const chrome =
  process.env.CHROME_PATH ||
  "C:/Program Files/Google/Chrome/Application/chrome.exe";

for (const mode of ["success", "server-score", "retry", "cooldown"]) {
  test(`vocabulary test flow: ${mode}`, () => {
    const profile = mkdtempSync(join(tmpdir(), "keep-english-ui-"));
    try {
      const result = spawnSync(
        chrome,
        [
          "--headless",
          "--disable-gpu",
          "--no-first-run",
          "--no-default-browser-check",
          `--user-data-dir=${profile}`,
          "--dump-dom",
          "--virtual-time-budget=10000",
          `http://127.0.0.1:8768/?check=1&mode=${mode}`,
        ],
        {
          encoding: "utf8",
          timeout: 60000,
          windowsHide: true,
          maxBuffer: 2 * 1024 * 1024,
        },
      );
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /data-test-result="passed"/, result.stdout);
    } finally {
      assert.equal(dirname(resolve(profile)), resolve(tmpdir()));
      assert.ok(basename(profile).startsWith("keep-english-ui-"));
      rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    }
  });
}
