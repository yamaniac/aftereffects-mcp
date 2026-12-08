// ExtendScript (ES3!) helpers prepended to every command. No let/const, arrows, or JSON.parse.
export const PRELUDE = String.raw`
var _TX = {
  position: "ADBE Transform Group/ADBE Position", scale: "ADBE Transform Group/ADBE Scale",
  rotation: "ADBE Transform Group/ADBE Rotate Z", opacity: "ADBE Transform Group/ADBE Opacity",
  anchorPoint: "ADBE Transform Group/ADBE Anchor Point"
};
function _comp(ref) {
  var c, i, it;
  if (ref === undefined || ref === null || ref === "") {
    c = app.project.activeItem;
    if (!(c instanceof CompItem)) throw new Error("No active composition; pass 'comp' (name or id)");
    return c;
  }
  if (typeof ref === "number") { c = app.project.itemByID(ref); }
  else {
    for (i = 1; i <= app.project.numItems; i++) {
      it = app.project.item(i);
      if (it instanceof CompItem && it.name === ref) { c = it; break; }
    }
  }
  if (!(c instanceof CompItem)) throw new Error("Composition not found: " + ref);
  return c;
}
function _layer(comp, ref) {
  var l = (typeof ref === "number") ? comp.layer(ref) : comp.layer(String(ref));
  if (!l) throw new Error("Layer not found: " + ref);
  return l;
}
function _prop(layer, path) {
  var p = layer, parts = String(path).split("/"), i;
  for (i = 0; i < parts.length; i++) {
    p = p.property(parts[i]);
    if (!p) throw new Error("Property not found: " + parts.slice(0, i + 1).join("/"));
  }
  return p;
}
function _desc(l) {
  var t = "av";
  if (l instanceof TextLayer) t = "text";
  else if (l instanceof ShapeLayer) t = "shape";
  else if (l instanceof CameraLayer) t = "camera";
  else if (l instanceof LightLayer) t = "light";
  else if (l.nullLayer) t = "null";
  else if (l.adjustmentLayer) t = "adjustment";
  else if (l.source && l.source.mainSource instanceof SolidSource) t = "solid";
  var d = { index: l.index, name: l.name, type: t, enabled: l.enabled, locked: l.locked,
            inPoint: l.inPoint, outPoint: l.outPoint, startTime: l.startTime,
            parent: l.parent ? l.parent.index : null };
  if (l instanceof AVLayer) d.threeD = l.threeDLayer;
  return d;
}
function _item(ref) {
  var it, i;
  if (typeof ref === "number") it = app.project.itemByID(ref);
  else for (i = 1; i <= app.project.numItems; i++) { if (app.project.item(i).name === ref) { it = app.project.item(i); break; } }
  if (!it) throw new Error("Project item not found: " + ref);
  return it;
}
function _itemDesc(it) {
  var t = "footage";
  if (it instanceof CompItem) t = "comp";
  else if (it instanceof FolderItem) t = "folder";
  var d = { id: it.id, name: it.name, type: t };
  if (t === "comp") { d.width = it.width; d.height = it.height; d.frameRate = it.frameRate; d.duration = it.duration; d.numLayers = it.numLayers; }
  else if (t === "footage") { d.width = it.width; d.height = it.height; d.duration = it.duration; d.file = it.file ? it.file.fsName : null; }
  return d;
}
`;

// Embed args as a JS literal, safe for eval (escapes U+2028/2029).
export const lit = (v) => JSON.stringify(v).split(String.fromCharCode(0x2028)).join("\\u2028").split(String.fromCharCode(0x2029)).join("\\u2029");
