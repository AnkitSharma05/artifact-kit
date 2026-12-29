"""hbars block -> HTML: horizontal bars on one shared scale. Static, no script."""

TONES = ("ink", "mute", "accent", "hatch")


def tag(t, ctx):
    return f'<span class="tag">{ctx.esc(t)}</span>' if t else ""


def row(r, top, unit, ctx):
    v, tone = r.get("value"), r.get("tone") if r.get("tone") in TONES else "ink"
    note = f'<div class="note">{ctx.esc(r["note"])}</div>' if r.get("note") else ""
    if v is None:
        bar, text = '<span class="bar wait"></span>', r.get("text") or "⏳ being measured"
    else:
        v = float(v)
        cut = " cut" if v > top else ""
        bar = f'<span class="bar {tone}{cut}" style="--f:{min(v / top, 1):.4f}"></span>'
        text = r.get("text") or f"{v:g}{unit}"
        if cut and not r.get("text_beside"):
            note = f'<div class="note">{ctx.esc(text)}</div>' + note
            text = ""
    val = f'<span class="v">{ctx.esc(text)}</span>' if text else ""
    return f'<li><div>{ctx.esc(r.get("label"))} {tag(r.get("tag"), ctx)}</div><div class="line">{bar}{val}</div>{note}</li>'


def render(b: dict, ctx) -> str:
    top, unit = float(b["max"]), b.get("unit", "")
    out = f'<p class="takeaway">{ctx.esc(b["takeaway"])}</p>' if b.get("takeaway") else ""
    key = "".join(f'<li><i class="{k.get("tone") if k.get("tone") in TONES else "ink"}"></i>{ctx.esc(k.get("text"))}</li>' for k in b.get("key", []))
    out += f'<ul class="key">{key}</ul>' if key else ""
    out += '<div class="panels">'
    for p in b.get("panels", []):
        note = f'<p>{ctx.esc(p["note"])}</p>' if p.get("note") else ""
        rows = "".join(row(r, float(p.get("max", top)), unit, ctx) for r in p.get("rows", []))
        out += f'<div class="panel{" compact" if p.get("compact") else ""}"><h3>{ctx.esc(p.get("title"))} {tag(p.get("tag"), ctx)}</h3>{note}<ul class="rows">{rows}</ul></div>'
    out += "</div>"
    notes = "".join(f'<li>{tag(n.get("tag"), ctx)} {ctx.esc(n.get("text"))}</li>' for n in b.get("notes", []))
    return f'<div class="hbars">{out}</div>' + (f'<ul class="fine">{notes}</ul>' if notes else "")
