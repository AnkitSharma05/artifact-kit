"""scorecard block -> HTML: marks of 0 to 2 with their evidence, and totals that stay a range while marks are unknown."""


def tag(t, ctx):
    return f'<span class="tag">{ctx.esc(t)}</span>' if t else ""


def span(mark):
    """Lowest and highest value a mark can take."""
    if mark is None or mark == "pending":
        return 0, 2
    lo, hi = mark if isinstance(mark, list) else (mark, mark)
    if not 0 <= lo <= hi <= 2:
        raise ValueError(f"scorecard mark out of range: {mark!r}")
    return lo, hi


def words(lo, hi):
    return f"{lo}" if lo == hi else f"{lo}–{hi}"


def cell(name, c, ctx):
    mark = c.get("mark")
    if mark == "pending":
        m = "<span>⏳</span>"
    elif mark is None:
        m = "<span>?</span>"
    else:
        lo, hi = span(mark)
        m = "".join(f'<i class="{"on" if n < lo else "half" if n < hi else ""}"></i>' for n in range(2)) + f"<span>{words(lo, hi)}</span>"
    why = f'<div class="why">{ctx.esc(c["text"])}</div>' if c.get("text") else ""
    return (f'<li><b>{ctx.esc(name)}</b>{tag(c.get("tag"), ctx) or "<span></span>"}<div class="m">{m}</div>{why}</li>')


def render(b: dict, ctx) -> str:
    systems, rows = b["systems"], b["rows"]
    top = 2 * len(rows)
    out = f'<p class="takeaway">{ctx.esc(b["takeaway"])}</p>' if b.get("takeaway") else ""
    totals = ""
    for n, s in enumerate(systems):
        spans = [span(r["cells"][n].get("mark")) for r in rows]
        lo, hi = sum(x[0] for x in spans), sum(x[1] for x in spans)
        totals += (f'<li>{ctx.esc(s)}<div class="line"><div class="track"><i class="known" style="--a:0%;--w:{100 * lo / top:g}%"></i>'
                   f'<i class="maybe" style="--a:{100 * lo / top:g}%;--w:{100 * (hi - lo) / top:g}%"></i></div><b>{words(lo, hi)}</b></div></li>')
    out += f'<div class="totals"><h3>Total out of {top}</h3><p class="note">Solid is known. Striped is still unknown.</p><ul>{totals}</ul></div>'
    for r in rows:
        if len(r["cells"]) != len(systems):
            raise ValueError(f"scorecard row {r.get('name')!r} needs {len(systems)} cells")
        out += f'<div class="crit"><h3>{ctx.esc(r["name"])}</h3><ul style="--n:{len(systems)}">' + "".join(cell(s, c, ctx) for s, c in zip(systems, r["cells"])) + "</ul></div>"
    notes = "".join(f'<li>{tag(n.get("tag"), ctx)} {ctx.esc(n.get("text"))}</li>' for n in b.get("notes", []))
    return f'<div class="score">{out}</div>' + (f'<ul class="fine">{notes}</ul>' if notes else "")
