# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""Build one artifact page from a JSON page spec.

    uv run scripts/build.py spec.json [-o page.html] [--files] [--base DIR] [--no-check]

Self-contained by default: kit CSS/JS inlined, images embedded as base64 (resized with Pillow when
installed). --files copies images/STLs beside the page and links them instead. Runs check.py at the end.
Spec format and block types: references/components.md.
"""
from __future__ import annotations

import argparse
import base64
import importlib.util
import io
import json
import re
import shutil
import sys
from html import escape
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
FONT_LINKS = ('<link rel="preconnect" href="https://fonts.googleapis.com">'
              '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
              '<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;700&display=swap" rel="stylesheet">')
IMG_MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp"}
OK = {"ok", "pass", "passed", "true", "yes", "done", "✅", "1"}
BAD = {"fail", "failed", "bad", "false", "no", "error", "❌", "0"}

SEARCH = {
    "print-report": ("A one-page report on a finished 3D print or task: {t}. A person reads the summary table and timeline, "
                     "checks what passed and what is pending, steps through camera frames, compares before and after photos and opens a photo gallery. "
                     "Flat layout with grey bands, light or dark. Also called a print log or job report."),
    "design-change": ("A plain-language explainer of a design change: {t}. A person switches between versions in an interactive drawing, "
                      "presses a button to see what happens, and reads a table of what changed and why. "
                      "Flat layout with grey bands, light or dark. Also called an engineering change note."),
    "plan": ("A plan and decision page: {t}. A person reads the decision, the options that were compared, the steps ahead and what is still open. "
             "Flat layout with tables and numbered steps, light or dark. Also called a decision record or project plan."),
    "explainer": ("A plain-language explainer: {t}. A person reads short sections with key numbers, tables, charts and pictures. "
                  "Flat layout with grey bands, light or dark. Also called an overview or guide."),
}


def esc(v) -> str:
    return escape("" if v is None else str(v), quote=True)


def json_script(obj) -> str:
    """Data for kit.js: JSON in a non-executing script tag. '<' escaped so it can never close the tag."""
    return '<script type="application/json">' + json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c") + "</script>"


def safe_href(h: str) -> str:
    h = str(h or "").strip()
    if re.match(r"^(https?:|mailto:|#|\.{0,2}/|[\w.-]+(/|$|\.html))", h) and not h.lower().startswith("javascript"):
        return h
    raise ValueError(f"unsafe link: {h!r}")


def status_mark(s) -> tuple[str, str]:
    v = str(s if s is not None else "").strip().lower()
    if v in OK:
        return "✅", "ok"
    if v in BAD:
        return "❌", "bad"
    return "⏳", "pending"


class Ctx:
    """Shared state for one build: where files come from, where they go, embedded images, used capabilities."""

    def __init__(self, base: Path, out: Path, mode: str = "inline", embed_limit: int = 2_000_000):
        self.base, self.out, self.mode, self.embed_limit = base, out, mode, embed_limit
        self.images: dict[str, str] = {}       # key -> data URI (inline mode)
        self.placed: set[str] = set()          # keys already emitted with a src
        self.copied: dict[str, str] = {}       # source path -> relative name (files mode)
        self.caps_used: set[str] = set()
        self.warnings: list[str] = []
        self.ids = 0

    esc = staticmethod(esc)
    json_script = staticmethod(json_script)

    def uid(self, prefix="k") -> str:
        self.ids += 1
        return f"{prefix}{self.ids}"

    def path(self, src: str) -> Path:
        p = Path(str(src)).expanduser()
        return p if p.is_absolute() else (self.base / p)

    def copy_beside(self, p: Path) -> str:
        if str(p) in self.copied:
            return self.copied[str(p)]
        name, n = p.name, 1
        while name in self.copied.values():
            name, n = f"{p.stem}-{n}{p.suffix}", n + 1
        dest = self.out.parent / name
        if p.resolve() != dest.resolve():
            shutil.copyfile(p, dest)
        self.copied[str(p)] = name
        return name

    def image_data(self, p: Path, width: int) -> str:
        ext = p.suffix.lower()
        if ext not in IMG_MIME:
            raise ValueError(f"{p.name}: images must be JPEG, PNG, GIF or WebP")
        raw = p.read_bytes()
        try:
            from PIL import Image
            if ext in (".jpg", ".jpeg", ".png"):
                im = Image.open(io.BytesIO(raw))
                if im.width > width:
                    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
                buf = io.BytesIO()
                if ext == ".png":
                    im.save(buf, "PNG", optimize=True)
                else:
                    im.convert("RGB").save(buf, "JPEG", quality=80, optimize=True)
                raw = buf.getvalue()
        except ImportError:
            pass
        return f"data:{IMG_MIME[ext]};base64," + base64.b64encode(raw).decode()

    def img(self, src: str, alt: str = "", cls: str = "", width: int = 1200, lazy: bool = True) -> str:
        """<img> for a local file or data: URI. Inline mode stores each image once; repeats get filled by kit.js."""
        src = str(src)
        extra = (f' class="{esc(cls)}"' if cls else "") + (' loading="lazy"' if lazy else "") + ' decoding="async"'
        if re.match(r"^(https?:)?//", src):
            raise ValueError(f"remote images are not allowed: {src}")
        if src.startswith("data:"):
            if not re.match(r"^data:image/(jpeg|png|gif|webp);", src):
                raise ValueError("data: images must be JPEG, PNG, GIF or WebP")
            key = f"d{hash(src) & 0xffffffff:x}"
            self.images.setdefault(key, src)
        else:
            p = self.path(src)
            if self.mode == "files":
                return f'<img src="{esc(self.copy_beside(p))}" alt="{esc(alt)}"{extra}>'
            key = f"i{len(self.images)}" if str(p) not in self.images else None
            if key is None:
                key = self.images[str(p)]
            else:
                self.images[str(p)] = key
                self.images[key] = self.image_data(p, width)
        if key in self.placed:
            return f'<img data-img="{key}" alt="{esc(alt)}"{extra}>'
        self.placed.add(key)
        return f'<img data-img="{key}" src="{self.images[key]}" alt="{esc(alt)}"{extra}>'

    def file_ref(self, src: str, limit: int | None = None) -> dict:
        """A non-image file (e.g. STL) for a viewer: {"b64": ...} when embedded, else {"url": relative name}."""
        p = self.path(src)
        limit = self.embed_limit if limit is None else limit
        if self.mode == "inline" and p.stat().st_size <= limit:
            return {"b64": base64.b64encode(p.read_bytes()).decode(), "name": p.name}
        if self.mode == "inline":
            self.warnings.append(f"{p.name} is over {limit / 1e6:.1f} MB: copied beside the page; publish both files")
        return {"url": self.copy_beside(p), "name": p.name}


# ---------------------------------------------------------------------------- blocks

def cell(c) -> str:
    if isinstance(c, dict):
        out = ""
        if c.get("status") is not None:
            m, tone = status_mark(c["status"])
            out += f'<span class="mark" aria-label="{tone}">{m}</span> '
        if c.get("tag"):
            tone = c.get("tone", "")
            out += f'<span class="tag {esc(tone)}">{esc(c["tag"])}</span> '
        text = esc(c.get("text", ""))
        if c.get("href"):
            text = f'<a href="{esc(safe_href(c["href"]))}">{text or esc(c["href"])}</a>'
        return out + text
    return esc(c)


def link_or_text(v) -> str:
    s = str(v)
    if re.fullmatch(r"https?://\S+", s):
        return f'<a href="{esc(s)}">{esc(s)}</a>'
    return esc(s)


def b_title(b, ctx, spec):
    h = f'<h1>{esc(b.get("title") or spec.get("title"))}</h1>'
    if b.get("sub"):
        h += f'<p class="sub">{esc(b["sub"])}</p>'
    meta = [f"<span>{esc(m)}</span>" for m in b.get("meta", [])]
    if b.get("state"):
        st = b["state"]
        tone = b.get("tone") or {"ok": "ok", "bad": "bad"}.get(status_mark(b.get("status", st))[1], "")
        meta.append(f'<span class="tag {tone}">{esc(st)}</span>')
    if meta:
        h += f'<div class="meta">{"".join(meta)}</div>'
    if b.get("verdict"):
        m, tone = status_mark(b.get("status")) if b.get("status") is not None else ("", "")
        cls = f" {tone}" if tone in ("ok", "bad") else ""
        h += f'<p class="verdict{cls}">{esc(b["verdict"])}</p>'
    if b.get("note"):
        h += f'<p class="note">{esc(b["note"])}</p>'
    if b.get("image"):
        im = b["image"] if isinstance(b["image"], dict) else {"src": b["image"]}
        h += f'<figure class="hero" style="margin-top:22px">{ctx.img(im["src"], im.get("alt", ""), lazy=False)}' + \
             (f'<figcaption>{esc(im["caption"])}</figcaption>' if im.get("caption") else "") + "</figure>"
    return f'<header class="hero">{h}</header>'


def b_text(b, ctx, spec):
    t = b.get("text", "")
    paras = t if isinstance(t, list) else [p for p in str(t).split("\n\n") if p.strip()]
    return "".join(f"<p>{esc(p)}</p>" for p in paras)


def b_callout(b, ctx, spec):
    tone = b.get("tone", "")
    inner = (f'<b>{esc(b["title"])}</b>' if b.get("title") else "") + b_text(b, ctx, spec)
    return f'<aside class="callout {esc(tone)}">{inner}</aside>'


def b_stats(b, ctx, spec):
    cls = "stats row" if b.get("style") == "row" else "stats"
    return f'<div class="{cls}">' + "".join(
        f'<div><b>{esc(i.get("value"))}</b><span>{esc(i.get("label"))}</span></div>' for i in b.get("items", [])) + "</div>"


def b_table(b, ctx, spec):
    cols = b.get("columns", [])
    cls = " ".join(c for c in ["stack" if b.get("stack", True) else "", "first" if b.get("first", True) else ""] if c)
    th = "".join(f"<th>{esc(c)}</th>" for c in cols)
    rows = ""
    for r in b.get("rows", []):
        rows += "<tr>" + "".join(f'<td data-l="{esc(cols[i] if i < len(cols) else "")}">{cell(c)}</td>' for i, c in enumerate(r)) + "</tr>"
    cap = f'<caption>{esc(b["caption"])}</caption>' if b.get("caption") else ""
    return f'<div class="scroll"><table class="{cls}">{cap}<thead><tr>{th}</tr></thead><tbody>{rows}</tbody></table></div>'


def b_kv(b, ctx, spec):
    d = b.get("data", {})
    items = d.items() if isinstance(d, dict) else d
    rows = "".join(f"<tr><td>{esc(k)}</td><td>{link_or_text(v)}</td></tr>" for k, v in items if v not in (None, ""))
    return f'<div class="scroll"><table class="kv">{rows}</table></div>'


def b_timeline(b, ctx, spec):
    li = ""
    for i in b.get("items", []):
        now = ' class="now"' if i.get("now") else ""
        body = f'<b>{esc(i.get("stage") or i.get("title"))}</b>' + (f'<span>{esc(i.get("detail") or i.get("text"))}</span>' if (i.get("detail") or i.get("text")) else "")
        li += f'<li{now}><span class="t">{esc(i.get("time", ""))}</span><div>{body}</div></li>'
    return f'<ol class="timeline">{li}</ol>'


def b_steps(b, ctx, spec):
    return '<ol class="steps">' + "".join(
        f'<li{" class=done" if i.get("done") else ""}><b>{esc(i.get("title"))}</b><span>{esc(i.get("text", ""))}</span></li>'
        for i in b.get("items", [])) + "</ol>"


def b_checklist(b, ctx, spec):
    li = ""
    for i in b.get("items", []):
        m, tone = status_mark(i.get("status"))
        proof = i.get("proof") or i.get("note") or ""
        li += (f'<li><span class="mark" role="img" aria-label="{tone}">{m}</span><b>{esc(i.get("name") or i.get("text"))}</b>'
               + (f"<span>{esc(proof)}</span>" if proof else "") + "</li>")
    return f'<ul class="checklist">{li}</ul>'


def b_figure(b, ctx, spec):
    return f'<figure>{ctx.img(b["src"], b.get("alt") or b.get("caption", ""))}' + \
        (f'<figcaption>{esc(b["caption"])}</figcaption>' if b.get("caption") else "") + "</figure>"


def b_gallery(b, ctx, spec):
    figs = ""
    for i in b.get("items", []):
        cap = i.get("caption", "")
        figs += (f'<figure><button type="button" aria-label="Open photo: {esc(cap or i.get("alt", ""))}">'
                 f'{ctx.img(i["src"], i.get("alt") or cap)}</button>'
                 + (f"<figcaption>{esc(cap)}</figcaption>" if cap else "") + "</figure>")
    cls = "pics" if b.get("columns") == 2 else "gallery"
    return f'<div class="{cls}" data-kit="gallery">{figs}</div>'


def b_timelapse(b, ctx, spec):
    frames = b.get("frames", [])
    figs = ""
    for n, f in enumerate(frames):
        label = f.get("label") or f.get("time") or ""
        figs += (f'<figure data-label="{esc(label)}">{ctx.img(f["src"], f.get("alt") or f"Frame {n + 1}" + (f", {label}" if label else ""))}'
                 + (f'<figcaption>{esc(f["caption"])}</figcaption>' if f.get("caption") else "") + "</figure>")
    rng = f'<input type="range" min="0" max="{len(frames) - 1}" value="0" aria-label="Frame">' if len(frames) > 2 else ""
    return (f'<div class="snap" data-kit="snap" role="group" aria-label="{esc(b.get("label", "Timelapse"))}">'
            f'<div class="track" tabindex="0" aria-label="Frames, use arrow keys">{figs}</div>'
            f'<div class="ctrl"><button type="button" data-step="-1">Prev</button><button type="button" data-step="1">Next</button>{rng}'
            f'<span class="pos" aria-live="polite"></span></div></div>')


def b_before_after(b, ctx, spec):
    be, af = b["before"], b["after"]
    if b.get("compare"):
        return (f'<div class="compare" data-kit="compare"><div class="pair">{ctx.img(be["src"], be.get("alt") or be.get("caption", "Before"))}'
                f'{ctx.img(af["src"], af.get("alt") or af.get("caption", "After"))}</div>'
                f'<input type="range" min="0" max="100" value="50" aria-label="Split between before and after">'
                f'<div class="lbl"><span>{esc(be.get("caption", "Before"))}</span><span>{esc(af.get("caption", "After"))}</span></div></div>')
    return '<div class="ba">' + "".join(
        f'<figure>{ctx.img(x["src"], x.get("alt") or x.get("caption", lbl))}<figcaption>{esc(x.get("caption", lbl))}</figcaption></figure>'
        for x, lbl in ((be, "Before"), (af, "After"))) + "</div>"


def b_drawing(b, ctx, spec):
    vs = b.get("versions", [])
    default = b.get("default") or (vs[0]["id"] if vs else "")
    toggles = "".join(f'<button type="button" data-v="{esc(v["id"])}" aria-pressed="{str(v["id"] == default).lower()}">{esc(v.get("label", v["id"]))}</button>' for v in vs)
    act = f'<div class="ctrl"><button type="button" class="accent" data-act>{esc(b["action"]["label"])}</button></div>' if b.get("action") else ""
    data = {k: b[k] for k in ("shapes", "versions", "default", "action") if k in b}
    data["default"] = default
    return (f'<div data-kit="drawing">{json_script(data)}<div class="stage"><div class="draw">'
            f'<svg viewBox="{esc(b.get("viewBox", "0 0 100 60"))}" role="img" aria-label="{esc(b.get("label", "Drawing"))}"></svg></div>'
            f'<div>{"<div class=ctrl role=group aria-label=Version>" + toggles + "</div>" if len(vs) > 1 else ""}{act}'
            f'<div class="read"></div><p class="verdict"></p><p class="note"></p></div></div></div>')


def b_chart(b, ctx, spec):
    data = {k: b[k] for k in ("kind", "labels", "series", "unit", "highlight", "height", "label") if k in b}
    legend = ""
    if len(b.get("series", [])) > 1:
        cols = ["ink", "ok", "bad", "mute"]
        legend = '<ul class="legend">' + "".join(
            f'<li><i style="background:var(--{esc(s.get("color") or cols[n % 4])})"></i>{esc(s.get("name", ""))}</li>'
            for n, s in enumerate(b["series"])) + "</ul>"
    cap = f'<p class="note">{esc(b["caption"])}</p>' if b.get("caption") else ""
    return f'<div class="chart" data-kit="chart">{json_script(data)}<div class="plot" style="min-height:{int(b.get("height", 260))}px"></div>{legend}{cap}</div>'


def b_links(b, ctx, spec):
    return '<ul class="links">' + "".join(
        f'<li><a href="{esc(safe_href(i["href"]))}">{esc(i.get("text") or i["href"])}</a></li>' for i in b.get("items", [])) + "</ul>"


def b_theme(b, ctx, spec):
    return ('<div class="ctrl" role="group" aria-label="Theme">'
            + "".join(f'<button type="button" data-theme-set="{t}">{lbl}</button>' for t, lbl in (("auto", "Auto"), ("light", "Light"), ("dark", "Dark")))
            + "</div>")


BLOCKS = {
    "title": b_title, "text": b_text, "callout": b_callout, "stats": b_stats, "table": b_table, "kv": b_kv,
    "timeline": b_timeline, "steps": b_steps, "checklist": b_checklist, "figure": b_figure, "gallery": b_gallery,
    "timelapse": b_timelapse, "before-after": b_before_after, "drawing": b_drawing, "chart": b_chart,
    "links": b_links, "theme": b_theme,
}


# ---------------------------------------------------------------------------- capabilities

def capabilities() -> dict[str, dict]:
    """Every capabilities/<name>/manifest.json, keyed by the block type it adds."""
    caps = {}
    for m in sorted((KIT / "capabilities").glob("*/manifest.json")):
        man = json.loads(m.read_text())
        man["dir"] = m.parent
        caps[man["block"]] = man
    return caps


def cap_render(man: dict):
    spec = importlib.util.spec_from_file_location(f"cap_{man['name'].replace('-', '_')}", man["dir"] / man.get("render", "render.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.render


# ---------------------------------------------------------------------------- page

def search_text(spec: dict, blocks: list) -> str:
    if spec.get("search"):
        return spec["search"]
    t = str(spec.get("title", "Page"))[:140]
    return SEARCH.get(spec.get("template", "explainer"), SEARCH["explainer"]).format(t=t)


def render_blocks(spec: dict, ctx: Ctx) -> str:
    caps = capabilities()
    out = []
    for b in spec.get("blocks", []):
        t = b.get("type")
        if t in BLOCKS:
            html = BLOCKS[t](b, ctx, spec)
        elif t in caps:
            ctx.caps_used.add(t)
            html = cap_render(caps[t])(b, ctx)
        else:
            raise ValueError(f"unknown block type {t!r}; known: {sorted(BLOCKS) + sorted(caps)}")
        head = f'<h2>{esc(b["heading"])}</h2>' if b.get("heading") else ""
        intro = f'<p class="mute">{esc(b["intro"])}</p>' if b.get("intro") else ""
        bid = f' id="{esc(b["id"])}"' if b.get("id") else ""
        tag = "section" if head else "div"
        cls = "band" if b.get("band") else "block"
        out.append(f'<{tag} class="{cls}"{bid}>{head}{intro}{html}</{tag}>')
    return "\n".join(out)


def build_html(spec: dict, ctx: Ctx) -> str:
    body = render_blocks(spec, ctx)
    caps = capabilities()
    css = (KIT / "assets/kit.css").read_text()
    js = (KIT / "assets/kit.js").read_text()
    cdn, cap_css, cap_js = [], "", ""
    for t in sorted(ctx.caps_used):
        man = caps[t]
        for lib in man.get("cdn", []):
            url = lib["url"] if isinstance(lib, dict) else lib
            cdn.append(f'<script src="{esc(url)}"></script>')
        if man.get("css"):
            cap_css += (man["dir"] / man["css"]).read_text()
        if man.get("js"):
            cap_js += f"<script>{(man['dir'] / man['js']).read_text()}</script>\n"
    theme = f' data-theme="{esc(spec["theme"])}"' if spec.get("theme") in ("light", "dark") else ""
    title = spec.get("title") or "Untitled"
    return f"""<!DOCTYPE html>
<html lang="{esc(spec.get('lang', 'en'))}"{theme}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="claude:search" content="{esc(search_text(spec, spec.get('blocks', [])))}">
{FONT_LINKS}
<style>
{css}{cap_css}</style>
</head>
<body>
<main>
{body}
</main>
{''.join(cdn)}
<script>
{js}</script>
{cap_js}<script>{{ Kit.init(); }}</script>
</body>
</html>
"""


def build(spec: dict, out: Path, base: Path | None = None, mode: str = "inline", check: bool = True) -> int:
    """Write the page; return check.py's error count (0 = clean)."""
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    ctx = Ctx(Path(base) if base else Path.cwd(), out, mode)
    html = build_html(spec, ctx)
    out.write_text(html)
    for w in ctx.warnings:
        print(f"warning: {w}", file=sys.stderr)
    print(f"{out} ({out.stat().st_size / 1024:.0f} KB)" + (f" + {len(ctx.copied)} files beside it" if ctx.copied else ""))
    if not check:
        return 0
    sys.path.insert(0, str(KIT / "scripts"))
    import check as checker
    return checker.report(out)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("spec", type=Path)
    ap.add_argument("-o", "--output", type=Path)
    ap.add_argument("--files", action="store_true", help="copy images/STLs beside the page instead of embedding")
    ap.add_argument("--base", type=Path, help="folder that relative src paths resolve from (default: the spec's folder)")
    ap.add_argument("--no-check", action="store_true")
    a = ap.parse_args()
    spec = json.loads(a.spec.read_text())
    out = a.output or a.spec.with_suffix(".html")
    errors = build(spec, out, a.base or a.spec.parent, "files" if a.files else "inline", not a.no_check)
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
