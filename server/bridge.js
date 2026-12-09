// Localhost WebSocket hub. The AE panel connects here; MCP tools call bridge.run(code).
// Exactly one server owns the hub. Any later server becomes a "challenger": it stays up,
// tells the owner's panel that a second session tried to connect, and fails every tool call
// with a clear message instead of dying.
import { WebSocketServer, WebSocket } from "ws";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const PORT = Number(process.env.AE_MCP_PORT) || 47821;
const dir = process.env.AE_MCP_HOME || join(homedir(), "Library", "Application Support", "ae-mcp"); // macOS; Windows path added later
const sessionFile = join(dir, "session.json");

export function startBridge() {
  return new Promise((resolve) => {
    const token = randomBytes(24).toString("hex");
    const wss = new WebSocketServer({ host: "127.0.0.1", port: PORT });
    wss.once("error", async (e) => {
      if (e.code !== "EADDRINUSE") { console.error(`aftereffects-mcp: ${e.message}`); process.exit(1); }
      resolve(await challenger());
    });
    wss.once("listening", () => {
      wss.on("error", (e) => console.error(`aftereffects-mcp: ${e.message}`));
      // Only now do we own the port, so only now do we touch the token file.
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeFileSync(sessionFile, JSON.stringify({ token, port: PORT, pid: process.pid, startedAt: new Date().toISOString() }), { mode: 0o600 });
      resolve(owner(wss, token));
    });
  });
}

function owner(wss, token) {
  let panel = null, seq = 0, clientCount = 0, lastConflict = null;
  const pending = new Map();
  const tokenOk = (t) => { const a = Buffer.from(String(t ?? "")), b = Buffer.from(token); return a.length === b.length && timingSafeEqual(a, b); };

  wss.on("connection", (ws) => {
    let role = null; // null until authenticated
    const timer = setTimeout(() => !role && ws.close(), 3000);
    ws.on("message", (data) => {
      let msg; try { msg = JSON.parse(data); } catch { return ws.close(); }
      if (!role) {
        if (msg.type !== "hello" || !tokenOk(msg.token)) return ws.close();
        clearTimeout(timer);
        if (msg.role === "challenger") { role = "challenger"; return ws.send(JSON.stringify({ type: "ack" })); }
        role = "panel"; panel?.close(); panel = ws;
        const recent = lastConflict && Date.now() - lastConflict.at < 10 * 60 * 1000 ? lastConflict : null;
        return ws.send(JSON.stringify({ type: "ready", clients: clientCount, conflict: recent }));
      }
      if (role === "challenger" && msg.type === "conflict") {
        lastConflict = { pid: Number.isInteger(msg.pid) ? msg.pid : null, at: Date.now() };
        panel?.send(JSON.stringify({ type: "conflict", ...lastConflict }));
        return;
      }
      if (role === "panel" && msg.type === "result") {
        const p = pending.get(msg.id);
        if (p) { pending.delete(msg.id); p.resolve(msg); }
      }
    });
    ws.on("close", () => { if (panel === ws) panel = null; });
  });

  let owned = true;
  return {
    owner: true,
    get connected() { return panel !== null; },
    run(code, label, timeoutMs = 30000) {
      if (!panel) return Promise.reject(new Error("After Effects panel not connected"));
      const id = ++seq;
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => { pending.delete(id); reject(new Error("Timed out")); }, timeoutMs);
        pending.set(id, { resolve: (m) => { clearTimeout(t); resolve(m); } });
        panel.send(JSON.stringify({ type: "eval", id, code, label }));
      });
    },
    setClients(n) { clientCount = n; panel?.send(JSON.stringify({ type: "clients", n })); },
    close() { wss.close(); if (owned) rmSync(sessionFile, { force: true }); owned = false; },
  };
}

async function challenger() {
  let info = null;
  try { info = JSON.parse(readFileSync(sessionFile, "utf8")); } catch { /* owner info unavailable */ }
  const message = info?.pid
    ? `Another AI session is already controlling After Effects (bridge process ${info.pid}, started ${info.startedAt}). ` +
      `Only one session can use the After Effects bridge at a time. Close the other session, or stop that process (kill ${info.pid}), then reconnect this server.`
    : `Port ${PORT} is already in use by another process, so this session cannot control After Effects. ` +
      `If it is another AI session, close it, then reconnect this server.`;
  console.error(`aftereffects-mcp: ${message}`);

  let last = 0;
  const notify = () => {
    if (!info?.token || Date.now() - last < 20000) return Promise.resolve();
    last = Date.now();
    return sendConflict(info.token);
  };
  await notify(); // tell the owner's panel right away
  return {
    owner: false,
    conflictMessage: message,
    get connected() { return false; },
    run() { notify(); return Promise.reject(new Error(message)); },
    setClients() {},
    close() {},
  };
}

function sendConflict(token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
    const done = () => { clearTimeout(t); try { ws.close(); } catch { /* ignore */ } resolve(); };
    const t = setTimeout(done, 2000);
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", token, role: "challenger" })));
    ws.on("message", (d) => {
      let m; try { m = JSON.parse(d); } catch { return done(); }
      if (m.type === "ack") { ws.send(JSON.stringify({ type: "conflict", pid: process.pid })); setTimeout(done, 150); }
    });
    ws.on("error", done);
    ws.on("close", done);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const b = await startBridge();
  console.log(b.owner ? `bridge listening on 127.0.0.1:${PORT}` : "bridge not started: another session owns it");
  process.on("SIGINT", () => { b.close(); process.exit(0); });
}
