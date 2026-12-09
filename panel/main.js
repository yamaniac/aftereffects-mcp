// AE MCP Bridge panel: connects out to the local hub over WebSocket, runs commands in
// After Effects via evalScript, drives the live UI. Falls back to demo mode outside AE.
(function () {
  var UI = window.AEUI, PORT = 47821;
  var cep = window.__adobe_cep__;
  var ws = null, retry = null, clients = 0;
  var $ = function (id) { return document.getElementById(id); };

  if (!cep) return demo();

  UI.setNode("ae", "on");           // the panel is running inside AE, so AE is always linked

  function readToken() {
    try {
      var base = decodeURI(cep.getSystemPath("userData")).replace(/^file:\/\//, "");
      var r = window.cep.fs.readFile(base + "/ae-mcp/session.json");
      return r.err === 0 ? JSON.parse(r.data).token : null;
    } catch (e) { return null; }
  }
  function offline(text) {
    UI.setNode("bridge", "off"); UI.setNode("ai", "off"); UI.pill("", text); UI.uptime(false);
  }
  function setClients(n) {
    clients = n; UI.setNode("ai", n > 0 ? "on" : "off");
    UI.log(n > 0 ? "AI client attached (" + n + ")" : "no AI client attached", "");
  }

  function conflict(c) {
    UI.warn("A second AI session" + (c.pid ? " (process " + c.pid + ")" : "") +
      " tried to connect. Only one session can control After Effects at a time. Close one of them, then reconnect it.");
  }

  function connect() {
    clearTimeout(retry);
    var token = readToken();
    if (!token) { offline("WAITING FOR BRIDGE"); retry = setTimeout(connect, 2000); return; }
    ws = new WebSocket("ws://127.0.0.1:" + PORT);
    ws.onopen = function () { ws.send(JSON.stringify({ type: "hello", token: token, host: "AEFT" })); };
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === "ready") {
        UI.boot(); UI.setNode("bridge", "on"); UI.pill("on", "LIVE"); UI.uptime(true);
        UI.log("bridge connected", "rx"); setClients(m.clients || 0);
        if (m.conflict) conflict(m.conflict);
      } else if (m.type === "clients") setClients(m.n);
      else if (m.type === "conflict") conflict(m);
      else if (m.type === "eval") run(m);
    };
    ws.onclose = function () { offline("OFFLINE"); UI.log("bridge disconnected", "err"); retry = setTimeout(connect, 2000); };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }

  function reply(id, p) { p.type = "result"; p.id = id; ws.send(JSON.stringify(p)); }

  function run(m) {
    var label = m.label || "command";
    if ($("paused").checked) { UI.log("blocked (paused): " + label, "err"); return reply(m.id, { ok: false, error: "Panel is paused" }); }
    var t0 = Date.now();
    UI.log(label, "tx"); UI.setNode("ae", "busy");
    UI.sendChain([["ai", "bridge"], ["bridge", "ae"]]);
    cep.evalScript("mcpRun(" + JSON.stringify(m.code) + "," + JSON.stringify(label) + ")", function (raw) {
      var out, ms = Date.now() - t0;
      try { out = JSON.parse(raw); } catch (e) { out = { ok: false, error: "Bad host reply: " + String(raw).slice(0, 160) }; }
      UI.setNode("ae", out.ok ? "on" : "error");
      if (!out.ok) setTimeout(function () { UI.setNode("ae", "on"); }, 1800);
      UI.sendChain([["ae", "bridge"], ["bridge", "ai"]], out.ok ? "#efefef" : UI.colors.err);
      UI.log(out.ok ? "done: " + label : "error: " + out.error, out.ok ? "rx" : "err", ms);
      UI.stats(ms, !out.ok);
      reply(m.id, out);
    });
  }

  UI.pill("", "OFFLINE");
  connect();

  // ---------- demo mode (no After Effects): shows the UI with simulated traffic ----------
  function demo() {
    $("demoTag").hidden = false; $("foot").textContent = "simulated traffic";
    var tools = ["create-composition", "setLayerKeyframe", "applyEffect", "setLayerExpression", "importFootage", "addTextLayer", "renderQueue.add", "getLayerInfo"];
    UI.pill("", "OFFLINE");
    if (location.hash === "#conflict") setTimeout(function () { UI.warn("A second AI session (process 48213) tried to connect. Only one session can control After Effects at a time. Close one of them, then reconnect it."); }, 3000);
    setTimeout(function () { UI.setNode("ae", "on"); UI.log("panel loaded in After Effects", "rx"); }, 500);
    setTimeout(function () { UI.boot(); UI.setNode("bridge", "on"); UI.pill("on", "LIVE"); UI.uptime(true); UI.log("bridge connected", "rx"); }, 1400);
    setTimeout(function () { UI.setNode("ai", "on"); UI.log("AI client attached (1)", ""); }, 2300);
    (function next() {
      setTimeout(function () {
        var label = tools[Math.floor(Math.random() * tools.length)], ms = 40 + Math.floor(Math.random() * 260), bad = Math.random() < 0.12;
        UI.log(label, "tx"); UI.setNode("ae", "busy"); UI.sendChain([["ai", "bridge"], ["bridge", "ae"]]);
        setTimeout(function () {
          UI.setNode("ae", bad ? "error" : "on"); if (bad) setTimeout(function () { UI.setNode("ae", "on"); }, 1800);
          UI.sendChain([["ae", "bridge"], ["bridge", "ai"]], bad ? UI.colors.err : "#efefef");
          UI.log(bad ? "error: Unable to set property" : "done: " + label, bad ? "err" : "rx", ms); UI.stats(ms, bad);
        }, 700 + ms);
        next();
      }, 3200 + Math.random() * 2200);
    })();
  }
})();
