# aftereffects-mcp

An MCP server for Adobe After Effects with a **native docked panel**. No polling script:
the panel connects to a token-secured localhost WebSocket and every AI action runs as a
single undo step (one Cmd/Ctrl+Z reverts it). The panel shows live connection lights, packet
flow and a log, so you can see exactly what the AI is doing.

```
AI client ──stdio MCP──▶ Node server ──WebSocket 127.0.0.1──▶ panel (in AE) ──evalScript──▶ After Effects
```

<p align="center">
  <img src="docs/panel.png" alt="AE MCP Bridge panel: AI client, bridge and After Effects nodes with live status lights, signal trace, stats and command log" width="380">
</p>
<p align="center"><sub>The panel, shown in demo mode with simulated traffic.</sub></p>

Status: **v0.1** works on After Effects 2027 (macOS). Windows paths and a signed ZXP are planned.

## Install
```bash
npm install
npm run install-panel     # symlinks panel/ into the user CEP extensions folder; undo with uninstall-panel
```
Restart After Effects, then open **Window ▸ Extensions ▸ AE MCP Bridge**. CEP debug mode must be on
for unsigned panels (`defaults write com.adobe.CSXS.12 PlayerDebugMode 1`; also 11, 13, 14).

## Connect an AI client
```json
{ "mcpServers": { "aftereffects": { "command": "node", "args": ["/absolute/path/to/aftereffects-mcp/server/index.js"] } } }
```
Only one server instance can own the bridge port (47821) at a time.

## Tools
| Tool | What it does |
|---|---|
| `ae_get_project_info` | Project file and all items with ids |
| `ae_get_comp` | Comp settings, layers, selection |
| `ae_create_composition` | New comp |
| `ae_add_layer` | Text, solid, shape (rect/ellipse), null, camera, adjustment |
| `ae_set_layer_properties` | Name, timing, parent, blend mode, matte, 3D, transform |
| `ae_set_text` | Replace text, keep styling |
| `ae_set_keyframe` | Keyframe any property, with linear/bezier/hold/easyEase |
| `ae_set_expression` | Set or clear an expression |
| `ae_apply_effect` | Apply an effect by match name and set params |
| `ae_layer_action` | Duplicate or delete a layer |
| `ae_import_footage` | Import a file, optionally add to a comp |
| `ae_remove_item` | Remove a project item |
| `ae_render_queue_add` | Queue a comp (does not start rendering) |
| `ae_run_script` | Raw ExtendScript escape hatch. Disable with `AE_MCP_DISABLE_RAW=1` |

## Develop
`npm run smoke` runs an end-to-end test against live After Effects. It creates a temporary comp,
exercises the tools, and removes everything it created. `npm run spike` is the bare round-trip check.
The panel shows simulated traffic when `panel/index.html` is opened in a normal browser.

## Security
The hub binds to 127.0.0.1 only and requires a random per-session token, stored in a `0600` file that
the panel reads. The panel has a Pause switch that rejects all commands.

## Credits
Based on the idea and tool design of [Dakkshin/after-effects-mcp](https://github.com/Dakkshin/after-effects-mcp) (MIT). See [NOTICE.md](NOTICE.md).

## Licence
MIT
