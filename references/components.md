# Components

The catalogue of block types for page specs, and where each one's hand-made snippet lives.

## Page spec

```json
{
  "template": "print-report | design-change | plan | explainer",
  "title": "Browser-tab title and default h1",
  "search": "claude:search text (optional; a default per template is written)",
  "theme": "light | dark (optional; omit for auto)",
  "blocks": [ {"type": "title"}, {"type": "table", "heading": "What changes", "columns": [], "rows": []} ]
}
```

Every block takes these optional fields:

| Field | Effect |
|---|---|
| `heading` | h2 above the block (makes it a `<section>`) |
| `intro` | One muted line under the heading |
| `band` | `true`: full-width concrete band |
| `id` | Anchor for `<a href="#id">` |

Image `src` values are paths relative to the spec's folder (or `--base`), absolute paths, or data: JPEG/PNG/GIF/WebP URIs. Remote URLs are refused. The same image used twice is embedded once.

All values are text: build.py escapes them. There is no raw-HTML block.

## Blocks

| Type | Fields | Snippet |
|---|---|---|
| `title` | `title`, `sub`, `meta` [str], `state` + `status` (tag), `verdict` + `status` (ok/fail colour), `note`, `image` {src, alt, caption} | molecules/title-verdict |
| `text` | `text`: string (blank line = new paragraph) or [str] | |
| `callout` | `title`, `text`, `tone`: "" / ok / bad / accent | molecules/callout |
| `stats` | `items` [{value, label}], `style`: grid (default) / row | molecules/stats |
| `table` | `columns` [str], `rows` [[cell]], `stack` (default true), `first` (bold first column, default true), `caption`. Cell: string or {text, tag, tone: new/ok/bad/fill/accent, status, href} | molecules/stack-table |
| `kv` | `data` {key: value} or [[k, v]]; http(s) values become links | molecules/kv-table |
| `timeline` | `items` [{time, stage, detail, now}] | molecules/timeline |
| `steps` | `items` [{title, text, done}] | molecules/steps |
| `checklist` | `items` [{name, status, proof}]; status ok/pass/true/done → ✅, fail/bad/false → ❌, anything else → ⏳ | molecules/checklist |
| `figure` | `src`, `caption`, `alt` | molecules/figure |
| `gallery` | `items` [{src, caption, alt}], `columns`: 2 for a two-up grid without zoom-grid sizing | organisms/gallery |
| `timelapse` | `frames` [{src, label, caption, alt}], `label` | organisms/timelapse |
| `before-after` | `before` {src, caption}, `after` {src, caption}, `compare`: true for the slider | organisms/before-after |
| `drawing` | see below | organisms/drawing |
| `chart` | `kind`: bar / line, `labels` [str], `series` [{name, values, color, dashed}], `unit`, `highlight` (index, accent), `height`, `label`, `caption` | organisms/chart |
| `links` | `items` [{text, href}] | atoms/link |
| `theme` | none: Auto / Light / Dark buttons | atoms/theme-switch |

Add-on block types (from `capabilities/`) are listed by `ls capabilities/*/manifest.json`; each manifest's `fields` documents its block. Shipped: `stl` (stl-viewer), `assembly` (assembly-viewer), `scene` (scene-player), `hbars`, `lanes`, `scorecard`.

### drawing

An SVG drawn from data: shapes per version, version toggles, and one action that animates.

```json
{"type": "drawing", "viewBox": "0 0 40 30", "label": "Shelf on a bracket", "default": "thick",
 "shapes": [{"el": "rect", "x": 0, "y": 0, "width": 4, "height": 30, "fill": "mute"}],
 "versions": [
   {"id": "thick", "label": "Thick",
    "shapes": [{"el": "rect", "x": 4, "y": 12, "width": 24, "height": 2, "fill": "ink", "moves": true},
               {"el": "text", "x": 14, "y": 10, "font-size": 1.6, "text": "5 kg", "when": "on", "moves": true}],
    "move": {"dx": 0, "dy": 0.3, "rotate": 0},
    "readouts": [{"value": "0.3 mm", "label": "Tip drops"}],
    "verdict": "Shelf holds", "status": "ok", "note": "Why, in one line."}],
 "action": {"label": "Add the load", "labelOn": "Remove the load", "idle": "Press \"Add the load\""}}
```

- `shapes` (top level) are drawn for every version, then the version's own.
- Shape keys: `el` (rect, circle, ellipse, line, polyline, polygon, path, text), any SVG attribute, `text` for text content. `fill`/`stroke` take token names (ink, mute, plane, line, bg, accent, on-accent, ok, bad) or a colour.
- `moves: true` puts a shape in the group that the action moves by the version's `move` (units = viewBox units, rotate in degrees, around the group's centre).
- `when: "on"` / `"off"` shows a shape only after / before the action.
- The verdict appears after the action, coloured by `status`; before it, `action.idle` is shown. Without `action`, the verdict shows at once.

## Templates

`templates/*.json` are complete example specs; copy one and edit it. Built output: `examples/*.html`.

| Template | For | Order |
|---|---|---|
| print-report | A finished print or task | title → summary kv → timeline → checks → timelapse → before/after → gallery → 3D model → file and config kv |
| design-change | What changed between versions and why | title → drawing → change table → pictures → stats → next steps |
| plan | A decision and the steps ahead | title + verdict → accent callout → options table → stats → steps → open checklist → timeline → links |
| explainer | Anything else | title → stats → charts → callout → table → pictures |

`examples/showcase.json` uses every block once.

## Hand-made pages

Start from `components/organisms/page-shell.html`, paste `assets/kit.css` and `assets/kit.js`, copy snippets from `components/`, and call `Kit.init()` last. Interactive blocks are `[data-kit="name"]` elements with their data in a child `<script type="application/json">`. A page-specific behaviour registers with `Kit.register('name', el => {...})` before `Kit.init()`.

kit.js exports `Kit.data(el)`, `Kit.svgEl(tag, attrs, text)`, `Kit.color(token)`, `Kit.reduced()`, `Kit.stackLabels()`.
