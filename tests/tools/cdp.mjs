/* Minimal Chrome DevTools Protocol driver (Node 24, no dependencies).
   Used by capture.mjs to test the prototype over file:// and capture screenshots. */
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [];
  if (process.platform === "win32") {
    candidates.push(
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      path.join(process.env.LOCALAPPDATA || "", "Google/Chrome/Application/chrome.exe")
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium"
    );
  }
  for (const c of candidates) { if (c && fs.existsSync(c)) return c; }
  for (const cmd of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome", "msedge"]) {
    try {
      const r = spawnSync(cmd, ["--version"], { stdio: "ignore" });
      if (r.status === 0) return cmd;
    } catch { /* try next */ }
  }
  throw new Error("Chrome/Chromium not found. Set CHROME_PATH to the browser executable.");
}

const CHROME = findChrome();

export { sleep };

export async function launch({ port = 9333 } = {}) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "les-cdp-"));
  const proc = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-sync", "--disable-component-update",
    "--allow-file-access-from-files", "--hide-scrollbars", "--force-color-profile=srgb",
    `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "about:blank"
  ], { stdio: "ignore" });

  let info = null;
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) { info = await r.json(); break; }
    } catch { /* not up yet */ }
    await sleep(250);
  }
  if (!info) { try { proc.kill(); } catch {} throw new Error("Chrome did not start on port " + port); }

  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error("CDP socket failed")); });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8")); } catch { return; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message + " " + (msg.error.data || "")));
      else resolve(msg.result);
    } else {
      for (const l of listeners) { try { l(msg); } catch { /* listener errors are non-fatal */ } }
    }
  };

  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    ws.send(JSON.stringify(payload));
  });

  async function close() {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
    await sleep(300);
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
  }
  return { proc, send, listeners, close, info };
}

export async function openPage(browser, { width = 1280, height = 900, reducedMotion = false } = {}) {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (method, params) => browser.send(method, params, sessionId);

  const state = { errors: [], external: [], consoleLogs: [] };
  const onMsg = (msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      state.errors.push("exception: " + ((d.exception && d.exception.description) || d.text));
    } else if (msg.method === "Runtime.consoleAPICalled") {
      const text = (msg.params.args || []).map((a) => (a.value !== undefined ? String(a.value) : (a.description || a.type || ""))).join(" ");
      state.consoleLogs.push({ type: msg.params.type, text });
      if (msg.params.type === "error") state.errors.push("console.error: " + text);
    } else if (msg.method === "Log.entryAdded") {
      const e = msg.params.entry;
      if (e.level === "error") state.errors.push("log." + e.source + ": " + e.text + (e.url ? " [" + e.url + "]" : ""));
    } else if (msg.method === "Network.requestWillBeSent") {
      const u = msg.params.request.url;
      if (!/^(file:|data:|about:|blob:|chrome:)/.test(u)) state.external.push(u);
    }
  };
  browser.listeners.add(onMsg);

  await s("Page.enable");
  await s("Runtime.enable");
  await s("Log.enable");
  await s("Network.enable");
  await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await setReducedMotion(s, reducedMotion);

  const page = {
    targetId, sessionId, s, state, width, height,
    async goto(url, { settle = 450 } = {}) {
      state.errors.length = 0;
      state.external.length = 0;
      await s("Page.navigate", { url });
      for (let i = 0; i < 120; i++) {
        const r = await page.eval("document.readyState");
        if (r === "complete") break;
        await sleep(50);
      }
      await page.eval("(document.fonts && document.fonts.ready) ? document.fonts.ready.then(function(){ return true; }) : true");
      await sleep(settle);
      return page;
    },
    async eval(expr, awaitPromise = true) {
      const r = await s("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise, userGesture: true });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error("eval failed: " + ((d.exception && d.exception.description) || d.text) + " :: " + expr.slice(0, 140));
      }
      return r.result.value;
    },
    async viewport(w, h) {
      page.width = w; page.height = h;
      await s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await sleep(220);
    },
    async reducedMotion(on) { await setReducedMotion(s, on); await sleep(200); },
    async scrollTo(y, smooth = false) {
      await page.eval(`window.scrollTo({ top: ${Number(y)}, behavior: ${smooth ? "'smooth'" : "'instant'"} }); true`);
      await sleep(320);
    },
    async scrollToSel(sel, block = "start", offset = 0) {
      await page.eval(`(function(){ var el = document.querySelector(${JSON.stringify(sel)}); if(!el) return false; var y = el.getBoundingClientRect().top + window.scrollY - ${Number(offset)}; window.scrollTo({ top: Math.max(0, y), behavior: 'instant' }); return true; })()`);
      await sleep(320);
    },
    async click(sel) {
      const ok = await page.eval(`(function(){ var el = document.querySelector(${JSON.stringify(sel)}); if(!el) return false; if (typeof el.click === 'function') { el.click(); } else { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); } return true; })()`);
      await sleep(160);
      return ok;
    },
    async clickAt(x, y) {
      await s("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await s("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      await sleep(150);
    },
    async mouseMove(x, y) {
      await s("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await sleep(90);
    },
    async key(key, code, vk, modifiers = 0) {
      await s("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
      await s("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
      await sleep(110);
    },
    async insertText(text) {
      await s("Input.insertText", { text });
      await sleep(220);
    },
    async focus(sel) {
      const ok = await page.eval(`(function(){ var el = document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.focus(); return document.activeElement === el; })()`);
      await sleep(90);
      return ok;
    },
    async screenshot(file, { full = false } = {}) {
      let params = { format: "png", fromSurface: true };
      if (full) {
        const m = await s("Page.getLayoutMetrics");
        const cs = m.cssContentSize || m.contentSize;
        params.captureBeyondViewport = true;
        params.clip = { x: 0, y: 0, width: Math.max(1, Math.ceil(cs.width)), height: Math.max(1, Math.ceil(cs.height)), scale: 1 };
      }
      const r = await s("Page.captureScreenshot", params);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(r.data, "base64"));
      return file;
    }
  };
  return page;
}

async function setReducedMotion(s, on) {
  await s("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: on ? "reduce" : "no-preference" }]
  });
}

export function fileUrl(absPath, query = "") {
  const p = path.resolve(absPath).replace(/\\/g, "/");
  const q = query ? (query.startsWith("?") ? query : "?" + query) : "";
  return "file:///" + encodeURI(p).replace(/#/g, "%23") + q;
}
