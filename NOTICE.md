# Credits and third-party notices

## Original project
This project is inspired by, and builds on the idea of,
[**after-effects-mcp**](https://github.com/Dakkshin/after-effects-mcp) by
**Dakkshin** (MIT licence): an MCP server that lets AI assistants control Adobe After Effects.
Thank you to Dakkshin for the original concept, the tool design and the bridge approach.

This repository replaces the original's polling ScriptUI script with a native docked CEP panel
and a localhost WebSocket transport. Where code or tool designs derived from the original are
included, they remain under the original MIT licence:

    MIT License

    Copyright (c) 2025 Dakkshin

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

## Dependencies
- [ws](https://github.com/websockets/ws) (MIT)
