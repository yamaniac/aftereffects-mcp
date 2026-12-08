# aftereffects-mcp

An MCP bridge for Adobe After Effects with a native docked panel. No polling script:
the panel connects to a localhost WebSocket hub and runs commands in one undo group each.

Status: Phase 0 spike (panel loads, round-trips a command). Not yet an MCP server.

## Try the spike
```bash
npm install
npm run install-panel     # symlinks panel/ into ~/Library/Application Support/Adobe/CEP/extensions
npm run spike             # then open Window > Extensions > AE MCP Bridge in After Effects
```
Remove with `npm run uninstall-panel`.

## Credits
Based on the idea and tool design of [Dakkshin/after-effects-mcp](https://github.com/Dakkshin/after-effects-mcp) (MIT). See [NOTICE.md](NOTICE.md).
