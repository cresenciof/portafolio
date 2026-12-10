#!/usr/bin/env node
// Renders a share-card source (tools/og-image*.html) to a 1200x630 PNG with headless Chrome,
// waiting for the web fonts so the card never ships in fallback typefaces.
//
//   node tools/og.mjs tools/og-image-es.html assets/og-image-es.png
//
// No dependencies: it drives Chrome over the DevTools protocol with Node's built-in WebSocket
// (Node 22+). Set CHROME to the browser binary when it is not in the default macOS location.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [source, output] = process.argv.slice(2);
if (!source || !output) {
  console.error("usage: node tools/og.mjs <source.html> <output.png>");
  process.exit(1);
}

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "og-profile-"));
const chrome = spawn(
  CHROME,
  ["--headless=new", `--remote-debugging-port=${port}`, "--disable-gpu", "--no-first-run", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: "ignore" }
);

try {
  let target;
  for (let i = 0; i < 80 && !target; i += 1) {
    await sleep(250);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
    } catch {
      /* Chrome is still starting. */
    }
  }
  if (!target) throw new Error(`could not reach Chrome at ${CHROME}`);

  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((open, fail) => {
    socket.onopen = open;
    socket.onerror = fail;
  });
  let id = 0;
  const pending = new Map();
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      id += 1;
      pending.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.result.value;

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: pathToFileURL(resolve(source)).href });
  await sleep(2500);
  await evaluate("document.fonts.ready.then(() => 1)");
  await sleep(500);

  const fonts = await evaluate("[...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight + ' ' + f.style).join(', ')");
  if (!fonts) throw new Error("no web font loaded; the card would render in fallback typefaces");

  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(output, Buffer.from(shot.result.data, "base64"));
  console.log(`wrote ${output}`);
  console.log(`fonts: ${fonts}`);
  socket.close();
} catch (err) {
  console.error(`og.mjs failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
  await sleep(300);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* A leftover temp profile is harmless. */
  }
}
