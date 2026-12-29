# stl-viewer

Block type `stl`: an interactive 3D view of an STL file. Own WebGL code (about 150 lines), no CDN library.

- Parses binary and ASCII STL; normals are recomputed per face (flat shading).
- Drag to turn, wheel or pinch to zoom, double-click or "Reset view" to fit. Arrow keys, `+`, `-`, `0` when the canvas has focus.
- Colours come from the kit tokens (`--plane` background, model shaded from `--bg`/`--ink`), and follow `data-theme` and the system scheme live.
- Shows the bounding-box size in mm and the triangle count.

## Spec

```json
{"type": "stl", "heading": "The model", "src": "part.stl", "embed": "auto", "height": 420, "caption": "Sizes in mm."}
```

Fields: see `manifest.json`. With `embed: "auto"` a file under 2 MB is embedded as base64 in a JSON script tag
(not a data: URI, so it does not count toward the data-URI limit). Larger files, `embed: false`, or
`build.py --files` copy the STL beside the page; publish both files together. A copied STL is loaded with
`fetch`, which browsers block for pages opened straight from disk (file://): it works once published.

## Hand-made pages

Copy the block markup from `render.py`'s output (or build `example.json` and copy from the HTML), then inline
`assets/kit.js`, this folder's `viewer.js` and `viewer.css`, and call `Kit.init()` last.
