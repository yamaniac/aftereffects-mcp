# aftereffects-mcp

An MCP server for Adobe After Effects with a **native docked panel**. No polling script:
the panel connects to a token-secured localhost WebSocket and every AI action runs as a
single undo step (one Cmd/Ctrl+Z reverts it). The panel shows live connection lights, packet
flow and a log, so you can see exactly what the AI is doing.

```
AI client ──stdio MCP──▶ Node server ──WebSocket 127.0.0.1──▶ panel (in AE) ──evalScript──▶ After Effects
```

<p align="center">
  <img src="docs/in-after-effects.webp" alt="The AE MCP Bridge panel docked inside After Effects next to the composition viewer, showing live connection lights" width="900">
</p>
<p align="center"><sub>The panel docked in After Effects beside the composition viewer, connected and live.</sub></p>

**It docks straight into the After Effects UI, like any native panel. There is nothing to run: no `File > Scripts > Run Script File`, no script to keep open.** Install it once, open it from the Window menu, and it connects by itself.

<p align="center">
  <img src="docs/panel.png" alt="Close-up of the panel: AI client, bridge and After Effects nodes with live status lights, signal trace, stats and command log" width="340">
</p>
<p align="center"><sub>Close-up of the panel, shown in demo mode with simulated traffic.</sub></p>

Status: **v0.1** works on After Effects 2027 (macOS). Windows paths and a signed ZXP are planned.

## Getting started (macOS)

**1. Install the panel**
```bash
git clone https://github.com/yamaniac/aftereffects-mcp.git
cd aftereffects-mcp
npm install
npm run install-panel
```
This links `panel/` into `~/Library/Application Support/Adobe/CEP/extensions`. Undo it any time with `npm run uninstall-panel`.

**2. Allow unsigned panels** (once). Adobe only loads unsigned CEP panels in debug mode:
```bash
for v in 11 12 13 14; do defaults write com.adobe.CSXS.$v PlayerDebugMode 1; done
```

**3. Open the panel.** Restart After Effects, then choose **Window ▸ Extensions ▸ AE MCP Bridge**. It is a normal dockable panel, so drag it into your workspace and it stays there. There is no script to run.

**4. Connect your AI client.** For Claude Code:
```bash
claude mcp add --scope user aftereffects -- node /absolute/path/to/aftereffects-mcp/server/index.js
```
For Claude Desktop, Cursor or any other MCP client, add this to its config:
```json
{ "mcpServers": { "aftereffects": { "command": "node", "args": ["/absolute/path/to/aftereffects-mcp/server/index.js"] } } }
```
Start a **new** session after adding it, because clients only load tools at startup. In Claude Code, run `/mcp` to check it shows as connected.

## Using it

1. Keep After Effects open with the panel visible.
2. Ask your AI in plain language. For example:
   - "List the comps in my project."
   - "Create a 1920x1080, 25 fps comp called Title, 10 seconds long, with a black background."
   - "Add a text layer saying CHAPTER 1 in Bebas Neue 200 pt, off-white, centred."
   - "Animate the position of the DOT layer from x=100 to x=1100 over 2 seconds with easy ease."
   - "Add a Gaussian Blur of 20 to the background layer."
   - "Import /path/to/photo.jpg and add it to the comp."
   - "Queue this comp for render to /path/to/out.mov."
3. Watch the panel while it works.

**Reading the panel**

| Light | Meaning |
|---|---|
| Grey, **OFFLINE** | Not connected |
| Orange, **LINKED** | Connected and idle |
| Spinning ring, **WORKING** | After Effects is running a command |
| Red, **ERROR** | The last command failed (clears after a moment) |
| **TX / RX / ER** | A command went out / a result came back / a command failed |

A glowing packet travels AI client → Bridge → After Effects for each command and returns with the result. The log lists every command with its time and latency.

**One session at a time.** Only one AI session can control After Effects. If you open a second, its tools
stay listed but every call returns a clear error naming the session that owns the bridge, and the panel shows a red
**TWO AI SESSIONS OPEN** banner with the ER light lit. Close one of the sessions and reconnect the other.

**Staying in control**
- **Undo:** every AI action is a single undo step. Press Cmd+Z to revert it.
- **Pause commands:** the switch at the bottom of the panel rejects everything until you turn it back off.
- **Save yourself:** none of the built-in tools save or close your project (only the raw-script tool could), so save as usual.
- **No raw scripting:** set `AE_MCP_DISABLE_RAW=1` in the server's environment to remove the `ae_run_script` tool.

## Troubleshooting

| Problem | Fix |
|---|---|
| Panel is missing from Window ▸ Extensions | Run step 2, check `npm run install-panel` printed a link, then restart After Effects fully. |
| "After Effects panel not connected" | Open the panel (Window ▸ Extensions ▸ AE MCP Bridge). It reconnects by itself within a couple of seconds. |
| Tools return "Another AI session is already controlling After Effects" | Only one AI session can use the bridge at a time. Close the other session (or stop the process named in the message), then reconnect this server. The panel also shows a red "Two AI sessions open" banner. |
| Tools don't appear in the AI client | Start a new session after registering the server, and check the path in the config is absolute. |
| Panel stuck on "Waiting for bridge" | The server isn't running. Your AI client starts it, so open a session that has `aftereffects` registered. |
| Wrong font or colour | Fonts must be installed on your machine. Colours are hex like `#ff4d00`. |

Windows is not supported yet (the session-file path and installer are macOS-only).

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
`npm run test:conflict` checks the one-session rule on a private port (no After Effects needed). `npm run smoke` runs an end-to-end test against live After Effects. It creates a temporary comp,
exercises the tools, and removes everything it created. `npm run spike` is the bare round-trip check.
The panel shows simulated traffic when `panel/index.html` is opened in a normal browser.

## Security
The hub binds to 127.0.0.1 only and requires a random per-session token, stored in a `0600` file that
the panel reads. The panel has a Pause switch that rejects all commands.

## Credits
Based on the idea and tool design of [Dakkshin/after-effects-mcp](https://github.com/Dakkshin/after-effects-mcp) (MIT). See [NOTICE.md](NOTICE.md).

## Licence
MIT
