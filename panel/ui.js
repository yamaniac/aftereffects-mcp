// Signal-flow stage: three nodes, travelling packets, arrival ripples, level meter.
(function () {
  var C = { panel: "#121212", edge: "#3a3a3a", mute: "#747474", txt: "#efefef", sub: "#c4c4c4", or: "#ff4d00", err: "#ff3b3b" };
  var cv = document.getElementById("stage"), g = cv.getContext("2d");
  var W = 0, H = 0, dpr = 1;
  var nodes = {
    ai:     { fx: 0.15, label: "AI CLIENT", icon: "AI",  state: "off", glow: 0 },
    bridge: { fx: 0.50, label: "BRIDGE",    icon: "⇄", state: "off", glow: 0 },
    ae:     { fx: 0.85, label: "AFTER EFFECTS", icon: "Ae", state: "off", glow: 0 }
  };
  var links = [["ai", "bridge"], ["bridge", "ae"]];
  var packets = [], ripples = [], energy = 0, t = 0, last = 0, bootSweep = -1;
  var trace = [], acc = 0, tt = 0, ind = { tx: 0, rx: 0, er: 0 };

  function size() {
    dpr = window.devicePixelRatio || 1;
    var r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", size);
  if (window.ResizeObserver) new ResizeObserver(size).observe(cv);
  size();

  function nx(n) { return nodes[n].fx * W; }
  function ny() { return H * 0.34; }
  function live(n) { return nodes[n].state !== "off"; }

  function setNode(name, state) {
    var n = nodes[name]; if (!n || n.state === state) return;
    n.state = state;
    if (state === "on") ripples.push({ n: name, r: 0, c: C.or });
  }

  // chain: [{a,b,delay,color}] hops that run one after another
  function sendChain(chain, color) {
    var d = 0;
    chain.forEach(function (h) {
      packets.push({ a: h[0], b: h[1], p: -d * 1.9, color: color || C.or, ind: color === C.err ? "er" : (h[0] === "ai" || h[0] === "bridge" && h[1] === "ae" ? "tx" : "rx") });
      d += 0.34;
    });
  }
  function boot() { bootSweep = 0; }

  function drawNode(name) {
    var n = nodes[name], x = nx(name), y = ny(), r = 22;
    var target = n.state === "off" ? 0 : n.state === "busy" ? 1 : 0.45;
    n.glow += (target - n.glow) * 0.12;
    var col = n.state === "error" ? C.err : C.or;
    if (n.glow > 0.02) {
      var gr = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
      gr.addColorStop(0, hex(col, 0.30 * n.glow)); gr.addColorStop(1, hex(col, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.6, 0, 6.283); g.fill();
    }
    g.fillStyle = "#000"; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = n.state === "off" ? C.edge : (n.state === "error" ? C.err : C.txt);
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke();
    if (n.state === "busy") {            // spinning arc
      g.strokeStyle = C.or; g.lineWidth = 2.5; g.beginPath();
      g.arc(x, y, r + 5, t * 5, t * 5 + 1.6); g.stroke();
    }
    g.fillStyle = n.state === "off" ? C.mute : C.txt;
    g.font = "600 14px 'JetBrains Mono',Menlo,monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(n.icon, x, y + 1);
    // status LED
    var pulse = n.state === "on" ? 0.65 + 0.35 * Math.sin(t * 3 + x) : 1;
    g.fillStyle = n.state === "off" ? C.edge : hex(col, pulse);
    g.beginPath(); g.arc(x, y - r - 11, 3.4, 0, 6.283); g.fill();
    if (n.state !== "off") { g.shadowColor = col; g.shadowBlur = 10; g.fill(); g.shadowBlur = 0; }
    g.fillStyle = n.state === "off" ? C.mute : C.sub;
    g.font = "9px 'JetBrains Mono',Menlo,monospace";
    g.fillText(n.label, x, y + r + 16);
    g.fillStyle = n.state === "error" ? C.err : (n.state === "off" ? C.mute : C.or);
    g.fillText(n.state === "off" ? "OFFLINE" : n.state === "busy" ? "WORKING" : n.state === "error" ? "ERROR" : "LINKED", x, y + r + 28);
  }

  function drawLinks() {
    links.forEach(function (l) {
      var a = l[0], b = l[1], x1 = nx(a) + 24, x2 = nx(b) - 24, y = ny();
      var both = live(a) && live(b);
      g.lineWidth = 1; g.strokeStyle = both ? "#5a5a5a" : C.edge;
      g.setLineDash(both ? [] : [3, 5]); g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke(); g.setLineDash([]);
      if (both) {                         // idle heartbeat blips
        for (var k = 0; k < 2; k++) {
          var p = ((t * 0.22 + k * 0.5 + x1 * 0.001) % 1);
          g.fillStyle = "rgba(239,239,239,0.35)"; g.beginPath(); g.arc(x1 + (x2 - x1) * p, y, 1.6, 0, 6.283); g.fill();
        }
      }
    });
  }

  function drawPackets(dt) {
    for (var i = packets.length - 1; i >= 0; i--) {
      var k = packets[i]; k.p += dt * 2.1;
      if (k.p < 0) continue;
      if (!k.lit) { k.lit = true; ind[k.ind] = 1; }
      if (k.p >= 1) { ripples.push({ n: k.b, r: 0, c: k.color }); energy = Math.min(1, energy + 0.35); packets.splice(i, 1); continue; }
      var dir = nx(k.b) > nx(k.a) ? 1 : -1;
      var x1 = nx(k.a) + 24 * dir, x2 = nx(k.b) - 24 * dir, y = ny();
      var e = k.p * k.p * (3 - 2 * k.p);             // ease
      var x = x1 + (x2 - x1) * e;
      for (var j = 0; j < 14; j++) {                  // trail
        var te = Math.max(0, e - j * 0.018), tx = x1 + (x2 - x1) * te;
        g.fillStyle = hex(k.color, (1 - j / 14) * 0.5); g.beginPath(); g.arc(tx, y, 3.4 - j * 0.18, 0, 6.283); g.fill();
      }
      g.shadowColor = k.color; g.shadowBlur = 14; g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, 3.4, 0, 6.283); g.fill(); g.shadowBlur = 0;
    }
  }

  function drawRipples(dt) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i]; r.r += dt * 1.6;
      if (r.r >= 1) { ripples.splice(i, 1); continue; }
      g.strokeStyle = hex(r.c, (1 - r.r) * 0.8); g.lineWidth = 1.5;
      g.beginPath(); g.arc(nx(r.n), ny(), 22 + r.r * 26, 0, 6.283); g.stroke();
    }
  }

  // Signal trace: a flat scope line that scrolls left and bursts when packets land.
  function drawTrace(dt) {
    var x0 = 54, x1 = W - 12, y0 = H - 22, amp = 11, step = 2, cols = Math.max(10, Math.floor((x1 - x0) / step));
    var any = live("bridge");
    energy = Math.max(0, energy - dt * 0.7);
    acc += dt;
    while (acc > 0.016) {
      acc -= 0.016; tt += 0.016;
      var v = any ? 0.025 * Math.sin(tt * 2.2) : 0;
      v += energy * Math.sin(tt * 61) * (0.55 + 0.45 * Math.sin(tt * 17));
      trace.push(v);
    }
    while (trace.length > cols) trace.shift();
    // indicators
    var rows = [["TX", "tx", C.or], ["RX", "rx", C.txt], ["ER", "er", C.err]];
    for (var r = 0; r < 3; r++) {
      var ry = H - 31 + r * 9, on = ind[rows[r][1]];
      ind[rows[r][1]] = Math.max(0, on - dt * 2.2);
      g.fillStyle = on > 0.05 ? hex(rows[r][2], 0.35 + 0.65 * on) : C.edge;
      g.beginPath(); g.arc(16, ry, 2.6, 0, 6.283); g.fill();
      if (on > 0.3) { g.shadowColor = rows[r][2]; g.shadowBlur = 8; g.fill(); g.shadowBlur = 0; }
      g.fillStyle = on > 0.05 ? C.sub : C.mute; g.font = "8px 'JetBrains Mono',Menlo,monospace";
      g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(rows[r][0], 26, ry + 0.5);
    }
    // baseline + trace
    g.strokeStyle = C.edge; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0 + 0.5); g.lineTo(x1, y0 + 0.5); g.stroke();
    var off = x1 - trace.length * step;
    for (var i = 1; i < trace.length; i++) {
      var m = Math.max(Math.abs(trace[i]), Math.abs(trace[i - 1]));
      g.strokeStyle = m > 0.08 ? C.or : (any ? "#7a7a7a" : C.edge);
      g.lineWidth = m > 0.08 ? 1.6 : 1;
      g.beginPath(); g.moveTo(off + (i - 1) * step, y0 - trace[i - 1] * amp); g.lineTo(off + i * step, y0 - trace[i] * amp); g.stroke();
    }
    if (any) {                                     // live cursor dot at the head
      var hv = trace.length ? trace[trace.length - 1] : 0;
      g.fillStyle = Math.abs(hv) > 0.08 ? C.or : C.txt; g.beginPath(); g.arc(x1, y0 - hv * amp, 2.2, 0, 6.283); g.fill();
    }
    if (bootSweep >= 0) {                          // boot scan line
      var sx = x0 + bootSweep * (x1 - x0);
      var sg = g.createLinearGradient(sx - 40, 0, sx, 0); sg.addColorStop(0, "rgba(255,77,0,0)"); sg.addColorStop(1, "rgba(255,77,0,0.5)");
      g.fillStyle = sg; g.fillRect(sx - 40, y0 - 16, 40, 32);
      g.fillStyle = "#fff"; g.fillRect(sx - 1, y0 - 16, 2, 32);
      bootSweep += dt * 1.1; if (bootSweep > 1.1) bootSweep = -1;
    }
  }

  function hex(c, a) {
    var n = parseInt(c.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; t += dt;
    g.clearRect(0, 0, W, H);
    // faint dot grid
    g.fillStyle = "rgba(255,255,255,0.045)";
    for (var gx = 10; gx < W; gx += 16) for (var gy = 10; gy < H; gy += 16) g.fillRect(gx, gy, 1, 1);
    drawLinks(); drawRipples(dt);
    ["ai", "bridge", "ae"].forEach(drawNode);
    drawPackets(dt); drawTrace(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- DOM side ----------
  var $ = function (id) { return document.getElementById(id); };
  var logEl = $("log"), cmds = 0, errs = 0, lat = [], upStart = 0;
  function log(text, kind, ms) {
    var d = document.createElement("div"); d.className = "ln " + (kind || "");
    var tm = new Date().toLocaleTimeString([], { hour12: false });
    d.innerHTML = "<time>" + tm + "</time><i></i><span class=t></span><span class=ms></span>";
    d.querySelector(".t").textContent = text;
    if (ms != null) d.querySelector(".ms").textContent = ms + "ms";
    logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight;
    while (logEl.children.length > 150) logEl.removeChild(logEl.firstChild);
  }
  function pill(state, text) { var p = $("pill"); p.className = "pill " + state; $("pillText").textContent = text; }
  function stats(ms, isErr) {
    cmds++; if (isErr) errs++;
    if (ms != null) { lat.push(ms); if (lat.length > 50) lat.shift(); }
    $("sCmds").textContent = cmds; $("sErr").textContent = errs;
    $("sLast").textContent = ms != null ? ms + "ms" : "–";
    if (lat.length) $("sAvg").textContent = Math.round(lat.reduce(function (a, b) { return a + b; }, 0) / lat.length) + "ms";
  }
  function uptime(on) { upStart = on ? Date.now() : 0; if (!on) $("sUp").textContent = "–"; }
  setInterval(function () {
    if (!upStart) return; var s = Math.floor((Date.now() - upStart) / 1000), m = Math.floor(s / 60);
    $("sUp").textContent = (m ? m + "m " : "") + (s % 60) + "s";
  }, 1000);

  var warnTimer = null;
  function warn(text) {
    $("warnText").textContent = text; $("warn").hidden = false;
    ind.er = 1; log(text, "err");
    clearTimeout(warnTimer); warnTimer = setTimeout(function () { $("warn").hidden = true; }, 120000);
  }
  $("warnX").addEventListener("click", function () { $("warn").hidden = true; });

  window.AEUI = { warn: warn, setNode: setNode, sendChain: sendChain, boot: boot, log: log, pill: pill, stats: stats, uptime: uptime, colors: C };
})();
