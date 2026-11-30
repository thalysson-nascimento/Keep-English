import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

export function checkBrowserPage(url) {
  const profile = mkdtempSync(join(tmpdir(), "keep-english-ui-"));
  try {
    const result = spawnSync(
      process.env.CHROME_PATH ||
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
      [
        "--headless",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--user-data-dir=${profile}`,
        "--dump-dom",
        "--virtual-time-budget=10000",
        url,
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
}
