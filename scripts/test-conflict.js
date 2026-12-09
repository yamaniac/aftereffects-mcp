// Verifies "one session at a time": a second server must stay up, fail tool calls with a clear
// message, notify the owner's panel, and never touch the owner's token file.
// Runs on a private port and temp dir, so it never disturbs a real bridge.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import WebSocket from "ws";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const server = join(dirname(fileURLToPath(import.meta.url)), "..", "server", "index.js");
const env = { ...process.env, AE_MCP_PORT: "47999", AE_MCP_HOME: mkdtempSync(join(tmpdir(), "aemcp-")) };
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const spawn = async (name) => {
  const c = new Client({ name, version: "0" });
  await c.connect(new StdioClientTransport({ command: "node", args: [server], env, stderr: "pipe" }));
  return c;
};

const a = await spawn("owner");
await sleep(500);
const sessionFile = join(env.AE_MCP_HOME, "session.json");
const info = JSON.parse(readFileSync(sessionFile, "utf8"));
check("owner wrote token file with pid", !!info.token && Number.isInteger(info.pid));

// fake panel on the owner's hub
const events = [];
const panel = new WebSocket("ws://127.0.0.1:47999");
panel.on("open", () => panel.send(JSON.stringify({ type: "hello", token: info.token })));
panel.on("message", (d) => events.push(JSON.parse(d)));
await sleep(400);
check("panel authenticated", events.some((e) => e.type === "ready"));

const before = { text: readFileSync(sessionFile, "utf8"), m: statSync(sessionFile).mtimeMs };
const b = await spawn("second");                       // must NOT fail to start
const { tools } = await b.listTools();
check("second server stays up and lists tools", tools.length > 0);
const r = await b.callTool({ name: "ae_get_project_info", arguments: {} });
const text = r.content[0].text;
check("second server's tool call is an error", r.isError === true);
check("error names the other session", /Another AI session is already controlling After Effects/.test(text) && text.includes(String(info.pid)), `"${text.slice(0, 70)}..."`);
await sleep(500);
check("owner's panel was told about the conflict", events.some((e) => e.type === "conflict" && Number.isInteger(e.pid)));
check("owner's token file untouched", readFileSync(sessionFile, "utf8") === before.text && statSync(sessionFile).mtimeMs === before.m);
check("owner still works after the challenger", panel.readyState === WebSocket.OPEN);

// a panel connecting later still hears about a recent conflict
const late = []; const p2 = new WebSocket("ws://127.0.0.1:47999");
p2.on("open", () => p2.send(JSON.stringify({ type: "hello", token: info.token })));
p2.on("message", (d) => late.push(JSON.parse(d)));
await sleep(400);
check("late panel gets the recent conflict in 'ready'", late.find((e) => e.type === "ready")?.conflict?.pid > 0);

panel.close(); p2.close(); await b.close(); await a.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
