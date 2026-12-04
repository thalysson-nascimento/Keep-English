import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

async function openPage(url, options, action) {
  const {
    width = 800,
    height = 600,
    dark = false,
    reducedMotion = false,
  } = options;
  const profile = await mkdtemp(join(tmpdir(), "keep-english-ui-"));
  const browser = spawn(
    process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  let socket;
  let command;
  try {
    let port;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        port = (
          await readFile(join(profile, "DevToolsActivePort"), "utf8")
        ).split("\n")[0];
        if (port) break;
      } catch (error) {
        if (error.code !== "ENOENT" && error.code !== "EBUSY") throw error;
      }
      await delay(50);
    }
    assert.ok(port, "Chrome did not start its test interface");
    const version = await (
      await fetch(`http://127.0.0.1:${port}/json/version`)
    ).json();
    socket = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((done, reject) => {
      socket.addEventListener("open", done, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener("message", ({ data }) => {
      const response = JSON.parse(data);
      const item = pending.get(response.id);
      if (!item) return;
      pending.delete(response.id);
      clearTimeout(item.timer);
      if (response.error) item.reject(new Error(response.error.message));
      else item.resolve(response.result);
    });
    command = (method, params = {}, sessionId) =>
      new Promise((resolveCommand, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Chrome command timed out: ${method}`));
        }, 15000);
        pending.set(id, { resolve: resolveCommand, reject, timer });
        socket.send(
          JSON.stringify({
            id,
            method,
            params,
            ...(sessionId ? { sessionId } : {}),
          }),
        );
      });
    const target = await command("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await command("Target.attachToTarget", {
      targetId: target.targetId,
      flatten: true,
    });
    const send = (method, params) => command(method, params, sessionId);
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await send("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: dark ? "dark" : "light" },
        {
          name: "prefers-reduced-motion",
          value: reducedMotion ? "reduce" : "no-preference",
        },
      ],
    });
    await send("Page.navigate", { url });
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
      });
      if (result.exceptionDetails)
        throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    return await action({ send, evaluate });
  } finally {
    if (socket?.readyState === WebSocket.OPEN && command)
      await command("Browser.close");
    socket?.close();
    for (let attempt = 0; attempt < 50 && browser.exitCode === null; attempt++)
      await delay(50);
    if (browser.exitCode === null) browser.kill();
    assert.equal(dirname(resolve(profile)), resolve(tmpdir()));
    assert.ok(basename(profile).startsWith("keep-english-ui-"));
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

export async function checkBrowserPage(url, options = {}) {
  return openPage(url, options, async ({ evaluate }) => {
    let result;
    for (let attempt = 0; attempt < 300; attempt++) {
      result = await evaluate("document.body?.dataset.testResult");
      if (result) break;
      await delay(50);
    }
    assert.equal(
      result,
      "passed",
      await evaluate("document.documentElement.outerHTML"),
    );
  });
}

export async function captureBrowserPage(url, destination, options = {}) {
  return openPage(url, options, async ({ evaluate, send }) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (
        await evaluate(
          "Boolean(document.querySelector('[role=progressbar]')) && [...document.images].every(image => image.complete && image.naturalWidth > 0)",
        )
      )
        break;
      await delay(50);
    }
    await delay(1800);
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(destination, Buffer.from(data, "base64"));
    return evaluate(
      "({ width:innerWidth, scrollWidth:document.documentElement.scrollWidth, height:innerHeight })",
    );
  });
}
