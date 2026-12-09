#!/usr/bin/env node
// MCP server (stdio). Hosts the localhost bridge hub that the After Effects panel connects to.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { startBridge, PORT } from "./bridge.js";
import { PRELUDE, lit } from "./prelude.js";
import { tools } from "./tools.js";

const bridge = await startBridge();
const rawEnabled = process.env.AE_MCP_DISABLE_RAW !== "1";

const server = new McpServer(
  { name: "aftereffects-mcp", version: "0.1.0" },
  bridge.owner ? undefined : { instructions: `NOT CONNECTED. ${bridge.conflictMessage}` },
);

const text = (obj, isError = false) => ({ content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) }], isError });

for (const t of tools) {
  if (t.raw && !rawEnabled) continue;
  server.registerTool(
    t.name,
    {
      title: t.title,
      description: t.description,
      inputSchema: t.input,
      annotations: {
        readOnlyHint: t.name.startsWith("ae_get_"),
        destructiveHint: ["ae_layer_action", "ae_remove_item", "ae_run_script"].includes(t.name),
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const a = t.prep ? t.prep(args) : args;
        const code = `${PRELUDE}\nvar A = ${lit(a)};\n(function () {${t.build()}\n})()`;
        const res = await bridge.run(code, t.name);
        if (!res.ok) return text(`After Effects error: ${res.error}${res.line ? ` (line ${res.line})` : ""}`, true);
        return text(res.result ?? null);
      } catch (e) {
        const msg = String(e.message || e);
        return text(msg.includes("not connected") ? `${msg}. Open Window > Extensions > AE MCP Bridge in After Effects.` : msg, true);
      }
    },
  );
}

server.server.oninitialized = () => bridge.setClients(1);
const transport = new StdioServerTransport();
transport.onclose = () => { bridge.close(); process.exit(0); };
process.on("SIGINT", () => { bridge.close(); process.exit(0); });
process.on("SIGTERM", () => { bridge.close(); process.exit(0); });
await server.connect(transport);
if (bridge.owner) console.error(`aftereffects-mcp: ${tools.length} tools, hub on 127.0.0.1:${PORT}`);
