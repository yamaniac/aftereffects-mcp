// Host-side ExtendScript, loaded once when the panel opens.
// The panel calls mcpRun(code) through evalScript; everything runs in one undo group.

function mcpToJSON(v, depth) {
  depth = depth || 0;
  if (depth > 6) return '"[depth]"';
  if (v === null || v === undefined) return "null";
  var t = typeof v;
  if (t === "number") return isFinite(v) ? String(v) : "null";
  if (t === "boolean") return String(v);
  if (t === "string") {
    return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
  }
  if (v instanceof Array) {
    var a = [];
    for (var i = 0; i < v.length; i++) a.push(mcpToJSON(v[i], depth + 1));
    return "[" + a.join(",") + "]";
  }
  var o = [];
  for (var k in v) {
    try { o.push(mcpToJSON(k, 0) + ":" + mcpToJSON(v[k], depth + 1)); } catch (e) {}
  }
  return "{" + o.join(",") + "}";
}

function mcpRun(code, undoLabel) {
  var out;
  app.beginUndoGroup(undoLabel || "AE MCP");
  try {
    out = { ok: true, result: eval(code) };
  } catch (e) {
    out = { ok: false, error: String(e), line: e.line };
  } finally {
    app.endUndoGroup();
  }
  return mcpToJSON(out);
}

function mcpPing() {
  return mcpToJSON({ ok: true, result: { version: app.version, project: app.project.file ? app.project.file.fsName : null, items: app.project.numItems } });
}
