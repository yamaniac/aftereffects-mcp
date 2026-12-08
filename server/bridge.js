// Localhost WebSocket hub. The AE panel connects here; MCP tools call bridge.run(code).
import { WebSocketServer } from "ws";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const PORT = 47821;
const dir = join(homedir(), "Library", "Application Support", "ae-mcp"); // macOS; Windows path added later
const sessionFile = join(dir, "session.json");

export function startBridge() {
  const token = randomBytes(24).toString("hex");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(sessionFile, JSON.stringify({ token, port: PORT }), { mode: 0o600 });

  const wss = new WebSocketServer({ host: "127.0.0.1", port: PORT });
  wss.on("error", (e) => {
    console.error(e.code === "EADDRINUSE" ? `aftereffects-mcp: port ${PORT} is in use (another bridge or MCP server is already running)` : `aftereffects-mcp: ${e.message}`);
    process.exit(1);
  });
  let panel = null;
  let seq = 0;
  let clientCount = 0; // MCP clients attached (set by the MCP server layer in Phase 1)
  const pending = new Map();

  wss.on("connection", (ws) => {
    let authed = false;
    const timer = setTimeout(() => !authed && ws.close(), 3000);
    ws.on("message", (data) => {
      let msg; try { msg = JSON.parse(data); } catch { return ws.close(); }
      if (!authed) {
        const a = Buffer.from(String(msg.token ?? "")), b = Buffer.from(token);
        if (msg.type !== "hello" || a.length !== b.length || !timingSafeEqual(a, b)) return ws.close();
        authed = true; clearTimeout(timer);
        panel?.close(); panel = ws;
        return ws.send(JSON.stringify({ type: "ready", clients: clientCount }));
      }
      if (msg.type === "result") {
        const p = pending.get(msg.id);
        if (p) { pending.delete(msg.id); p.resolve(msg); }
      }
    });
    ws.on("close", () => { if (panel === ws) panel = null; });
  });

  return {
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
    close() { wss.close(); rmSync(sessionFile, { force: true }); },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const b = startBridge();
  console.log(`bridge listening on 127.0.0.1:${PORT}`);
  process.on("SIGINT", () => { b.close(); process.exit(0); });
}
