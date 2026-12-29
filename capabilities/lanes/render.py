"""lanes block -> HTML: where the work happens, one lane per setup. Static, no script."""

LINE = 'fill="none" stroke="currentColor" stroke-width="1.6"'
ICONS = {
    "phone": f'<rect x="8" y="2.5" width="14" height="25" {LINE}/><path d="M13 24h4" {LINE}/>',
    "computer": f'<rect x="5" y="6" width="20" height="14" {LINE}/><path d="M1.5 24h27" {LINE}/>',
    "server": f'<path d="M5 4h20v9H5zM5 17h20v9H5zM9 8.500h3M9 21.500h3" {LINE}/>',
}


def tag(t, ctx):
    return f'<span class="tag">{ctx.esc(t)}</span>' if t else ""


def place(p, ctx):
    parts = ""
    for x in p.get("parts", []):
        x = x if isinstance(x, dict) else {"text": x}
        key = x.get("key") if x.get("key") in ("ink", "accent") else ""
        label = f'<span>{ctx.esc(x["label"])}</span>' if x.get("label") else ""
        parts += f'<div class="part {key}">{ctx.esc(x.get("text"))}{label}</div>'
    icon = ICONS.get(p.get("icon"), "")
    icon = f'<svg viewBox="0 0 30 30" aria-hidden="true">{icon}</svg>' if icon else ""
    return f'<div class="place">{icon}<b>{ctx.esc(p.get("place"))}</b>{parts}</div>'


def render(b: dict, ctx) -> str:
    out = f'<p class="takeaway">{ctx.esc(b["takeaway"])}</p>' if b.get("takeaway") else ""
    arrow = f'<svg viewBox="0 0 46 14" aria-hidden="true"><path d="M2 7h40M36 2l6 5-6 5" {LINE}/></svg>'
    lanes = ""
    for n in b.get("lanes", []):
        note = f'<p class="note">{ctx.esc(n["note"])}</p>' if n.get("note") else ""
        lanes += (f'<div class="lane"><h3>{ctx.esc(n.get("title"))} {tag(n.get("tag"), ctx)}</h3><div class="path">{place(n["from"], ctx)}'
                  f'<div class="send">{ctx.esc(n.get("send"))}{arrow}</div>{place(n["to"], ctx)}</div>{note}</div>')
    notes = "".join(f'<li>{tag(n.get("tag"), ctx)} {ctx.esc(n.get("text"))}</li>' for n in b.get("notes", []))
    return f'{out}<div class="lanes">{lanes}</div>' + (f'<ul class="fine">{notes}</ul>' if notes else "")
