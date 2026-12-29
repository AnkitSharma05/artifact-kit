# assembly-viewer

Block type `assembly`: several STL parts in one 3D view, one colour each, with a slider (and a button) that takes the
assembly apart and names every part. Own WebGL code, no CDN library. Works in light and dark, and with keyboard.

```json
{"type": "assembly", "start": 0, "parts": [
  {"src": "box.stl", "label": "Box", "color": "#5f7585", "lift": 0},
  {"src": "lid.stl", "label": "Lid", "color": "#8ba0ad", "lift": 30}]}
```

- Parts must be binary STL, all in assembled position; `lift` is how far (mm, up) a part moves when fully apart.
- Parts are always embedded, so keep the sum under a few MB (simplify meshes first).
- The wheel is left alone so the page still scrolls; zoom with the buttons, a pinch, or `+` / `-`.

Fields: see `manifest.json`.
