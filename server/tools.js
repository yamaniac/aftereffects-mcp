// Tool catalog. Each tool: { name, title, description, input (zod shape), build(args) -> ExtendScript body }.
// The body runs after PRELUDE with `A` bound to the validated args; it must return plain data.
import { z } from "zod";

const color = z.union([z.string(), z.array(z.number()).length(3)]).describe('Hex like "#ff4d00" or [r,g,b] in 0-1');
const comp = z.union([z.string(), z.number()]).optional().describe("Composition name or item id; defaults to the active comp");
const layerRef = z.union([z.string(), z.number()]).describe("Layer name or 1-based index");
const num = z.number();
const vec = z.array(num).min(1).max(3);

// Normalise color args to [r,g,b] 0-1 floats server-side so ExtendScript stays simple.
export function toRGB(c) {
  if (Array.isArray(c)) { const big = c.some((x) => x > 1); return c.map((x) => (big ? x / 255 : x)); }
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim());
  if (!m) throw new Error(`Bad color: ${c}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const prep = (a, keys) => { const o = { ...a }; for (const k of keys) if (o[k] !== undefined) o[k] = toRGB(o[k]); return o; };

export const tools = [
  {
    name: "ae_get_project_info", title: "Project info",
    description: "Project file, active item and all project items (comps, footage, folders) with ids.",
    input: {},
    build: () => `
      var items = [], i, lim = Math.min(app.project.numItems, 300);
      for (i = 1; i <= lim; i++) items.push(_itemDesc(app.project.item(i)));
      var ai = app.project.activeItem;
      return { aeVersion: app.version, file: app.project.file ? app.project.file.fsName : null,
               numItems: app.project.numItems, active: ai ? ai.name : null, items: items };`,
  },
  {
    name: "ae_get_comp", title: "Composition details",
    description: "Settings and layer list of a composition, plus which layers are selected.",
    input: { comp },
    build: () => `
      var c = _comp(A.comp), layers = [], sel = [], i;
      for (i = 1; i <= c.numLayers; i++) layers.push(_desc(c.layer(i)));
      for (i = 0; i < c.selectedLayers.length; i++) sel.push(c.selectedLayers[i].index);
      return { id: c.id, name: c.name, width: c.width, height: c.height, frameRate: c.frameRate,
               duration: c.duration, bgColor: c.bgColor, layers: layers, selectedLayers: sel };`,
  },
  {
    name: "ae_create_composition", title: "Create composition",
    description: "Create a new composition and make it the active item.",
    input: {
      name: z.string(), width: z.number().int().min(4).max(30000).default(1920), height: z.number().int().min(4).max(30000).default(1080),
      frameRate: z.number().min(1).max(240).default(25), duration: z.number().positive().default(10), bgColor: color.optional(),
    },
    build: () => `
      var c = app.project.items.addComp(A.name, A.width, A.height, 1, A.duration, A.frameRate);
      if (A.bgColor) c.bgColor = A.bgColor;
      c.openInViewer();
      return _itemDesc(c);`,
    prep: (a) => prep(a, ["bgColor"]),
  },
  {
    name: "ae_add_layer", title: "Add layer",
    description: "Add a text, solid, shape (rect/ellipse), null, camera or adjustment layer.",
    input: {
      comp, type: z.enum(["text", "solid", "shape", "null", "camera", "adjustment"]), name: z.string().optional(),
      text: z.string().optional().describe("Text layer content"), fontSize: num.optional(), font: z.string().optional().describe("PostScript font name"),
      color: color.optional().describe("Fill/solid/text color"), strokeColor: color.optional(), strokeWidth: num.optional(),
      shape: z.enum(["rect", "ellipse"]).optional(), size: z.array(num).length(2).optional().describe("[w,h] for shape/solid"),
      position: vec.optional(), duration: num.optional(), startTime: num.optional(),
    },
    build: () => `
      var c = _comp(A.comp), l, w = c.width, h = c.height, sz = A.size || [w, h];
      if (A.type === "text") {
        l = c.layers.addText(A.text || "Text");
        var tp = l.property("ADBE Text Properties").property("ADBE Text Document"), td = tp.value;
        if (A.fontSize) td.fontSize = A.fontSize;
        if (A.font) td.font = A.font;
        if (A.color) { td.applyFill = true; td.fillColor = A.color; }
        tp.setValue(td);
      } else if (A.type === "solid" || A.type === "adjustment") {
        l = c.layers.addSolid(A.color || [0.5, 0.5, 0.5], A.name || (A.type === "solid" ? "Solid" : "Adjustment"), sz[0], sz[1], 1, c.duration);
        if (A.type === "adjustment") l.adjustmentLayer = true;
      } else if (A.type === "shape") {
        l = c.layers.addShape();
        var g = l.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group"), ct = g.property("ADBE Vectors Group");
        var isE = A.shape === "ellipse";
        var s = ct.addProperty(isE ? "ADBE Vector Shape - Ellipse" : "ADBE Vector Shape - Rect");
        s.property(isE ? "ADBE Vector Ellipse Size" : "ADBE Vector Rect Size").setValue(sz.length === 2 && A.size ? sz : [200, 200]);
        if (A.color || !A.strokeColor) ct.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(A.color || [1, 0.3, 0]);
        if (A.strokeColor) {
          var st = ct.addProperty("ADBE Vector Graphic - Stroke");
          st.property("ADBE Vector Stroke Color").setValue(A.strokeColor);
          st.property("ADBE Vector Stroke Width").setValue(A.strokeWidth || 4);
        }
      } else if (A.type === "null") { l = c.layers.addNull(c.duration);
      } else if (A.type === "camera") { l = c.layers.addCamera(A.name || "Camera", [w / 2, h / 2]); }
      if (A.name) l.name = A.name;
      if (A.position && !(l instanceof CameraLayer)) l.property("ADBE Transform Group").property("ADBE Position").setValue(A.position);
      if (A.startTime !== undefined) l.startTime = A.startTime;
      if (A.duration !== undefined) l.outPoint = l.inPoint + A.duration;
      return _desc(l);`,
    prep: (a) => prep(a, ["color", "strokeColor"]),
  },
  {
    name: "ae_set_layer_properties", title: "Set layer properties",
    description: "Change layer attributes and transform values in one undoable step.",
    input: {
      comp, layer: layerRef,
      props: z.object({
        name: z.string(), enabled: z.boolean(), solo: z.boolean(), locked: z.boolean(), shy: z.boolean(), threeD: z.boolean(),
        inPoint: num, outPoint: num, startTime: num, parent: z.union([z.string(), z.number(), z.null()]),
        blendMode: z.string().describe("e.g. NORMAL, MULTIPLY, SCREEN, ADD, OVERLAY, SOFT_LIGHT"),
        trackMatteType: z.enum(["NO_TRACK_MATTE", "ALPHA", "ALPHA_INVERTED", "LUMA", "LUMA_INVERTED"]),
        transform: z.object({ position: vec, scale: vec, rotation: num, opacity: num, anchorPoint: vec }).partial(),
      }).partial(),
    },
    build: () => `
      var c = _comp(A.comp), l = _layer(c, A.layer), P = A.props || {}, done = [], k;
      function set(key, fn) { if (P[key] !== undefined) { fn(P[key]); done.push(key); } }
      set("name", function (v) { l.name = v; });
      set("enabled", function (v) { l.enabled = v; });
      set("solo", function (v) { l.solo = v; });
      set("locked", function (v) { l.locked = v; });
      set("shy", function (v) { l.shy = v; });
      set("threeD", function (v) { l.threeDLayer = v; });
      set("startTime", function (v) { l.startTime = v; });
      set("inPoint", function (v) { l.inPoint = v; });
      set("outPoint", function (v) { l.outPoint = v; });
      set("parent", function (v) { l.parent = (v === null) ? null : _layer(c, v); });
      set("blendMode", function (v) { if (BlendingMode[v] === undefined) throw new Error("Unknown blendMode: " + v); l.blendingMode = BlendingMode[v]; });
      set("trackMatteType", function (v) { l.trackMatteType = TrackMatteType[v]; });
      if (P.transform) { for (k in P.transform) { if (!_TX[k]) throw new Error("Unknown transform: " + k); _prop(l, _TX[k]).setValue(P.transform[k]); done.push("transform." + k); } }
      return { changed: done, layer: _desc(l) };`,
  },
  {
    name: "ae_set_text", title: "Set text content",
    description: "Replace the text of a text layer, preserving its styling.",
    input: { comp, layer: layerRef, text: z.string() },
    build: () => `
      var l = _layer(_comp(A.comp), A.layer);
      if (!(l instanceof TextLayer)) throw new Error("Not a text layer: " + l.name);
      var tp = l.property("ADBE Text Properties").property("ADBE Text Document"), td = tp.value;
      td.text = A.text; tp.setValue(td);
      return { layer: l.name, text: A.text };`,
  },
  {
    name: "ae_set_keyframe", title: "Set keyframe",
    description: 'Add a keyframe. "property" is a transform alias (position, scale, rotation, opacity, anchorPoint) or a property path of match/display names separated by "/".',
    input: {
      comp, layer: layerRef, property: z.string(), time: num, value: z.union([num, z.array(num), z.string()]),
      interpolation: z.enum(["linear", "bezier", "hold", "easyEase"]).optional(),
    },
    build: () => `
      var c = _comp(A.comp), l = _layer(c, A.layer), path = _TX[A.property] || A.property, p = _prop(l, path);
      if (!p.canVaryOverTime) throw new Error("Property cannot be keyframed: " + A.property);
      p.setValueAtTime(A.time, A.value);
      var k = p.nearestKeyIndex(A.time);
      if (A.interpolation) {
        try {
          if (A.interpolation === "easyEase") {
            var dims = (p.value instanceof Array) ? p.value.length : 1, ease = [], d;
            if (p.isSpatial) dims = 1;
            for (d = 0; d < dims; d++) ease.push(new KeyframeEase(0, 33.33));
            p.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
            p.setTemporalEaseAtKey(k, ease, ease);
          } else {
            var t = KeyframeInterpolationType[A.interpolation.toUpperCase()];
            p.setInterpolationTypeAtKey(k, t, t);
          }
        } catch (e) { throw new Error("Keyframe added but interpolation failed: " + e); }
      }
      return { property: A.property, keyframeIndex: k, numKeys: p.numKeys };`,
  },
  {
    name: "ae_set_expression", title: "Set expression",
    description: "Set (or clear with an empty string) an expression on a property.",
    input: { comp, layer: layerRef, property: z.string(), expression: z.string() },
    build: () => `
      var l = _layer(_comp(A.comp), A.layer), p = _prop(l, _TX[A.property] || A.property);
      if (!p.canSetExpression) throw new Error("Property cannot hold an expression: " + A.property);
      p.expression = A.expression;
      return { property: A.property, expression: p.expression, error: p.expressionError || null };`,
  },
  {
    name: "ae_apply_effect", title: "Apply effect",
    description: 'Apply an effect by match name (e.g. "ADBE Gaussian Blur 2", "ADBE Fill") and optionally set its parameters by name.',
    input: { comp, layer: layerRef, effect: z.string().describe("Effect match name or display name"), params: z.record(z.string(), z.any()).optional() },
    build: () => `
      var l = _layer(_comp(A.comp), A.layer), fx = l.property("ADBE Effect Parade").addProperty(A.effect), k, set = [];
      if (!fx) throw new Error("Effect not found: " + A.effect);
      if (A.params) for (k in A.params) { fx.property(k).setValue(A.params[k]); set.push(k); }
      return { effect: fx.name, matchName: fx.matchName, set: set };`,
  },
  {
    name: "ae_layer_action", title: "Layer action",
    description: "Duplicate or delete a layer.",
    input: { comp, layer: layerRef, action: z.enum(["duplicate", "delete"]) },
    build: () => `
      var l = _layer(_comp(A.comp), A.layer), n = l.name;
      if (A.action === "delete") { l.remove(); return { deleted: n }; }
      return _desc(l.duplicate());`,
  },
  {
    name: "ae_import_footage", title: "Import footage",
    description: "Import a file from an absolute path into the project, optionally adding it to a comp.",
    input: { path: z.string().describe("Absolute path to an existing file"), comp: comp, addToComp: z.boolean().default(false) },
    build: () => `
      var f = new File(A.path);
      if (!f.exists) throw new Error("File not found: " + A.path);
      var item = app.project.importFile(new ImportOptions(f)), out = { item: _itemDesc(item) };
      if (A.addToComp) out.layer = _desc(_comp(A.comp).layers.add(item));
      return out;`,
  },
  {
    name: "ae_remove_item", title: "Remove project item",
    description: "Remove a composition, footage item or folder from the project (undoable with Cmd/Ctrl+Z).",
    input: { item: z.union([z.string(), z.number()]).describe("Item name or id") },
    build: () => `
      var it = _item(A.item), d = _itemDesc(it);
      it.remove();
      return { removed: d };`,
  },
  {
    name: "ae_render_queue_add", title: "Add to render queue",
    description: "Queue a composition for rendering with an output file. Does not start the render.",
    input: { comp, outputPath: z.string().describe("Absolute output file path"), outputTemplate: z.string().optional().describe('Output module template, e.g. "Lossless"') },
    build: () => `
      var c = _comp(A.comp), rq = app.project.renderQueue.items.add(c), om = rq.outputModule(1);
      if (A.outputTemplate) om.applyTemplate(A.outputTemplate);
      om.file = new File(A.outputPath);
      return { queued: c.name, queueIndex: app.project.renderQueue.numItems, output: om.file.fsName };`,
  },
  {
    name: "ae_run_script", title: "Run raw ExtendScript",
    description: "Run arbitrary ExtendScript (ES3) in After Effects inside one undo group. Escape hatch: prefer the specific tools. Disabled when AE_MCP_DISABLE_RAW=1.",
    input: { code: z.string().describe("ExtendScript source; the value of the last expression is returned") },
    raw: true,
    build: () => `return eval(A.code);`,
  },
];
