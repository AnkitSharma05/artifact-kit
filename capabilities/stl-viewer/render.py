"""stl-viewer block -> HTML. Called by build.py as render(block, ctx)."""


def render(b: dict, ctx) -> str:
    esc = ctx.esc
    embed = b.get("embed", "auto")
    if embed is False or ctx.mode == "files":
        ref = {"url": ctx.copy_beside(ctx.path(b["src"])), "name": ctx.path(b["src"]).name}
    else:
        limit = 10**12 if embed is True else b.get("embed_limit")
        ref = ctx.file_ref(b["src"], limit)
    label = b.get("label") or f"3D view of {ref['name']}"
    data = {**ref, "label": label}
    h = int(b.get("height", 420))
    cap = f'<p class="note">{esc(b["caption"])}</p>' if b.get("caption") else ""
    return (f'<div class="stl" data-kit="stl">{ctx.json_script(data)}'
            f'<div class="stl-view"><canvas style="height:{h}px" tabindex="0" role="img" aria-label="{esc(label)}. Drag to turn, scroll or pinch to zoom, arrow keys also work."></canvas></div>'
            f'<div class="ctrl"><button type="button" data-stl="reset">Reset view</button>'
            f'<button type="button" data-stl="in" aria-label="Zoom in">+</button><button type="button" data-stl="out" aria-label="Zoom out">−</button>'
            f'<span class="stl-info note" aria-live="polite">Loading the model…</span></div>{cap}</div>')
