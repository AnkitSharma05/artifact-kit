"""scene-player block -> HTML. Called by build.py as render(block, ctx). The scene travels as JSON; STL parts are embedded as base64."""
import re

SHAPES = {"box": ("min", "max"), "cyl": ("a", "b", "r"), "ball": ("at", "r"), "prism": ("pts", "from", "to"), "tube": ("path", "r"), "stl": ("src",)}


def render(b: dict, ctx) -> str:
    esc, groups, steps = ctx.esc, b.get("groups", {}), b["steps"]
    parts = []
    for p in b["parts"]:
        need = SHAPES.get(p.get("shape"))
        if need is None or any(k not in p for k in need):
            raise ValueError(f"scene: part needs shape {'/'.join(SHAPES)} and its fields, got {p}")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", p.get("color", "#9aa5ad")):
            raise ValueError(f"scene: color must be #rrggbb, got {p['color']!r}")
        if p["shape"] == "stl":
            p = {**{k: v for k, v in p.items() if k != "src"}, "b64": ctx.file_ref(p["src"], 10**12)["b64"]}
        parts.append(p)
    for x in [*parts, *b.get("tracks", []), *b.get("labels", [])]:
        if x.get("group") and x["group"] not in groups:
            raise ValueError(f"scene: unknown group {x['group']!r}")
    vs = b.get("variants", [])
    data = {"groups": groups, "parts": parts, "steps": steps, "tracks": b.get("tracks", []), "labels": b.get("labels", []), "views": b.get("views", []), "variants": vs}
    var = "".join(f'<button type="button" data-var="{esc(v["id"])}" aria-pressed="{str(i == 0).lower()}">{esc(v["label"])}</button>' for i, v in enumerate(vs))
    step = "".join(f'<button type="button" data-step="{i}"><b>{i + 1}</b> {esc(s["name"])}</button>' for i, s in enumerate(steps))
    view = "".join(f'<button type="button" data-view="{i}">{esc(v["name"])}</button>' for i, v in enumerate(b.get("views", [])))
    cap = f'<p class="note">{esc(b["caption"])}</p>' if b.get("caption") else ""
    label = b.get("label") or "Animated 3D scene"
    return (f'<div class="scn" data-kit="scene">{ctx.json_script(data)}'
            + (f'<div class="ctrl" role="group" aria-label="Version">{var}</div><p class="note scn-vnote"></p>' if vs else "")
            + f'<div class="scn-view"><canvas style="height:{int(b.get("height", 560))}px" tabindex="0" role="img" aria-label="{esc(label)}. Drag to turn, Shift-drag to pan, plus and minus to zoom; arrow keys also work."></canvas>'
            f'<div class="scn-labels" aria-hidden="true"></div><p class="scn-msg note" aria-live="polite">Loading the scene…</p></div>'
            f'<div class="scn-cap" aria-live="polite"><b class="scn-name"></b><span class="scn-text"></span></div>'
            f'<div class="ctrl"><button type="button" class="accent" data-scn="play">Play</button>'
            f'<input type="range" min="0" max="1000" value="0" aria-label="Position in the animation">'
            f'<button type="button" data-scn="speed" aria-label="Speed: normal">1×</button></div>'
            f'<div class="ctrl scn-steps" role="group" aria-label="Steps">{step}</div>'
            f'<div class="ctrl" role="group" aria-label="View">{view}<button type="button" data-scn="in" aria-label="Zoom in">+</button><button type="button" data-scn="out" aria-label="Zoom out">−</button>'
            f'<button type="button" data-scn="follow" aria-pressed="true">Follow the steps</button></div>{cap}</div>')
