"""assembly-viewer block -> HTML. Called by build.py as render(block, ctx). Parts are always embedded (base64 in a JSON script tag)."""
import re


def render(b: dict, ctx) -> str:
    esc = ctx.esc
    parts = []
    for p in b["parts"]:
        color = p.get("color", "#9aa5ad")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
            raise ValueError(f"assembly: color must be #rrggbb, got {color!r}")
        ref = ctx.file_ref(p["src"], 10**12)
        parts.append({k: v for k, v in {**ref, "label": p.get("label", ""), "color": color, "lift": float(p.get("lift", 0))}.items() if k != "name"})
    start = max(0, min(100, int(b.get("start", 0))))
    data = {"parts": parts, "start": start, "yaw": float(b.get("yaw", 145)), "elev": float(b.get("elev", 28))}
    label = b.get("label") or "3D view of the assembly"
    cap = f'<p class="note">{esc(b["caption"])}</p>' if b.get("caption") else ""
    return (f'<div class="asm" data-kit="assembly">{ctx.json_script(data)}'
            f'<div class="asm-view"><canvas style="height:{int(b.get("height", 560))}px" tabindex="0" role="img" aria-label="{esc(label)}. Drag to turn, pinch or use the buttons to zoom, arrow keys also work."></canvas>'
            f'<svg class="asm-lines" aria-hidden="true"></svg><div class="asm-labels"></div><p class="asm-msg note" aria-live="polite">Loading the model…</p></div>'
            f'<div class="ctrl"><button type="button" class="accent" data-asm="toggle">Take it apart</button>'
            f'<input type="range" min="0" max="100" value="{start}" aria-label="How far apart">'
            f'<button type="button" data-asm="reset">Reset view</button>'
            f'<button type="button" data-asm="in" aria-label="Zoom in">+</button><button type="button" data-asm="out" aria-label="Zoom out">−</button></div>{cap}</div>')
