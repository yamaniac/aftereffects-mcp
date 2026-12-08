// End-to-end smoke test against live After Effects. Spawns the MCP server over stdio and
// exercises the tools on a temporary comp that it removes at the end. Nothing else is touched.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const server = join(dirname(fileURLToPath(import.meta.url)), "..", "server", "index.js");
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: [server] }));

const { tools } = await client.listTools();
console.log(`${tools.length} tools listed`);

const T = "__aemcp_smoke__";
let failed = 0;
async function call(name, args, expectError = false) {
  const r = await client.callTool({ name, arguments: args });
  const ok = expectError ? r.isError : !r.isError;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${expectError ? " (expected error)" : ""}`);
  if (!ok) { failed++; console.log("   ", r.content[0].text.slice(0, 300)); }
  return r.content[0].text;
}
// wait for the panel to attach
for (let i = 0; i < 60; i++) {
  const r = await client.callTool({ name: "ae_get_project_info", arguments: {} });
  if (!r.isError) break;
  if (i === 0) console.log("waiting for the AE panel...");
  await new Promise((r) => setTimeout(r, 1000));
}
const before = new Set(JSON.parse(await call("ae_get_project_info", {})).items.map((i) => i.id));
try {
  await call("ae_create_composition", { name: T, width: 1280, height: 720, frameRate: 25, duration: 5, bgColor: "#000000" });
  await call("ae_add_layer", { comp: T, type: "solid", name: "bg", color: "#121212" });
  await call("ae_add_layer", { comp: T, type: "text", name: "title", text: "HOSA DAARI", fontSize: 90, color: "#ff4d00", position: [640, 360] });
  await call("ae_add_layer", { comp: T, type: "shape", name: "dot", shape: "ellipse", size: [80, 80], color: "#efefef" });
  await call("ae_add_layer", { comp: T, type: "null", name: "ctrl" });
  await call("ae_set_layer_properties", { comp: T, layer: "title", props: { parent: "ctrl", blendMode: "NORMAL", transform: { opacity: 90 } } });
  await call("ae_set_text", { comp: T, layer: "title", text: "AVARA KATHE" });
  await call("ae_set_keyframe", { comp: T, layer: "dot", property: "position", time: 0, value: [100, 360] });
  await call("ae_set_keyframe", { comp: T, layer: "dot", property: "position", time: 2, value: [1100, 360], interpolation: "easyEase" });
  await call("ae_set_keyframe", { comp: T, layer: "dot", property: "opacity", time: 0, value: 0, interpolation: "linear" });
  await call("ae_set_expression", { comp: T, layer: "ctrl", property: "rotation", expression: "time*10" });
  await call("ae_apply_effect", { comp: T, layer: "bg", effect: "ADBE Gaussian Blur 2", params: { Blurriness: 5 } });
  await call("ae_layer_action", { comp: T, layer: "dot", action: "duplicate" });
  const info = JSON.parse(await call("ae_get_comp", { comp: T }));
  console.log(`   comp has ${info.layers.length} layers: ${info.layers.map((l) => `${l.name}(${l.type})`).join(", ")}`);
  await call("ae_import_footage", { path: "/nonexistent/file.mov" }, true);
  await call("ae_set_layer_properties", { comp: T, layer: "nope", props: { enabled: false } }, true);
  await call("ae_run_script", { code: "app.project.numItems" });
} finally {
  // cleanup: remove only items that did not exist before the test (comp, solids, Solids folder), newest first
  const after = JSON.parse(await call("ae_get_project_info", {})).items.map((i) => i.id).filter((id) => !before.has(id)).sort((a, b) => b - a);
  for (const id of after) await client.callTool({ name: "ae_remove_item", arguments: { item: id } });
  const left = JSON.parse(await call("ae_get_project_info", {})).items.length;
  console.log(`cleanup: removed ${after.length} test items, project has ${left} items (was ${before.size})`);
  if (left !== before.size) failed++;
  await client.close();
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
