// Phase 0 check: start the hub, wait for the AE panel, read basic project info.
import { startBridge } from "../server/bridge.js";
const b = startBridge();
console.log("waiting for the AE panel (Window > Extensions > AE MCP Bridge)...");
const t0 = Date.now();
while (!b.connected) {
  if (Date.now() - t0 > 120000) { console.error("timeout"); b.close(); process.exit(1); }
  await new Promise((r) => setTimeout(r, 500));
}
const res = await b.run("({ aeVersion: app.version, items: app.project.numItems, file: app.project.file ? app.project.file.name : null })", "spike");
console.log(JSON.stringify(res, null, 2));
b.close(); process.exit(res.ok ? 0 : 1);
