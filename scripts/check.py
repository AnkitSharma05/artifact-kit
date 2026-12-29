# /// script
# requires-python = ">=3.10"
# ///
"""Lint an HTML page against the artifact server's rules. Exits 1 on errors.

    uv run scripts/check.py page.html [more.html ...]

Errors break publishing or a hard rule; warnings are style heuristics worth a look.
"""
from __future__ import annotations

import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

SCRIPT_HOSTS = ("cdnjs.cloudflare.com", "cdn.jsdelivr.net/npm/", "unpkg.com")
STYLE_HOSTS = ("fonts.googleapis.com",) + SCRIPT_HOSTS
PRECONNECT_HOSTS = ("fonts.googleapis.com", "fonts.gstatic.com") + SCRIPT_HOSTS
DATA_MIME = ("image/jpeg", "image/png", "image/gif", "image/webp")
LABEL_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6", "th", "button", "label", "figcaption", "legend", "summary", "dt", "caption"}
MAX_BYTES = 16 * 1024 * 1024
MAX_DATA_URIS = 300


def host_ok(url: str, allowed: tuple[str, ...]) -> bool:
    u = urlparse(url if not url.startswith("//") else "https:" + url)
    if not u.scheme and not u.netloc:
        return True  # relative: the artifact's own file
    if u.scheme != "https":
        return False
    hp = u.netloc + u.path
    return any(hp.startswith(a) if "/" in a else u.netloc == a for a in allowed)


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.order: list[tuple] = []     # (tag, attrs) in document order, start tags only
        self.stack: list[str] = []
        self.labels: list[tuple[str, str]] = []
        self._label: list = []           # [tag, depth, text] while inside a label tag
        self.scripts: list[dict] = []
        self._script = None
        self.title = None
        self._in_title = False
        self.in_body = False
        self.after_script_content = []   # non-script tags seen after the first executable body script

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.order.append((tag, a))
        if tag == "body":
            self.in_body = True
        if tag == "title":
            self._in_title, self.title = True, ""
        if tag == "script":
            exec_ = a.get("type", "text/javascript") in ("text/javascript", "module", "application/javascript", "")
            self._script = {"attrs": a, "text": "", "exec": exec_, "body": self.in_body}
        elif self.in_body and any(s["exec"] and s["body"] for s in self.scripts) and tag not in ("br",):
            self.after_script_content.append(tag)
        cls = a.get("class") or ""
        if tag in LABEL_TAGS or re.search(r"\b(tag|eyebrow|label|kicker)\b", cls):
            self._label.append([tag, 0, ""])
        for lab in self._label:
            lab[1] += 1 if tag not in ("br", "img", "input", "meta", "link") else 0

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "script" and self._script is not None:
            self.scripts.append(self._script)
            self._script = None
        for lab in list(self._label):
            lab[1] -= 1
            if lab[1] <= 0:
                self.labels.append((lab[0], lab[2].strip()))
                self._label.remove(lab)

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._script is not None:
            self._script["text"] += data
        for lab in self._label:
            lab[2] += data


def all_caps(text: str) -> bool:
    words = re.findall(r"[^\W\d_]{2,}", text)
    letters = "".join(words)
    return len(words) >= 2 and len(letters) >= 8 and letters.isupper()


def check(path: Path) -> tuple[list[str], list[str]]:
    raw = path.read_bytes()
    html = raw.decode("utf-8", errors="replace")
    E, W = [], []
    if not html.lstrip("\ufeff").startswith("<!DOCTYPE html>"):
        E.append("must start with <!DOCTYPE html>")
    if len(raw) > MAX_BYTES:
        E.append(f"file is {len(raw) / 1e6:.1f} MB; limit is 16 MiB")
    p = Page()
    p.feed(html)
    tags = p.order

    # head: title, then claude:search right after it, viewport
    if not (p.title or "").strip():
        E.append("missing or empty <title>")
    idx = next((i for i, (t, _) in enumerate(tags) if t == "title"), None)
    search = next((a for t, a in tags if t == "meta" and a.get("name") == "claude:search"), None)
    if search is None:
        E.append('missing <meta name="claude:search" content="...">')
    else:
        c = (search.get("content") or "").strip()
        if not c:
            E.append("claude:search content is empty")
        if len(c) >= 600:
            E.append(f"claude:search is {len(c)} chars; keep it under 600")
        n = len(re.findall(r"[.!?](\s|$)", c))
        if c and not 2 <= n <= 4:
            W.append(f"claude:search has {n} sentences; aim for 2-4")
        if re.search(r"[\w.+-]+@[\w-]+\.\w+", c):
            E.append("claude:search looks like it contains an email address")
        if idx is not None and not (idx + 1 < len(tags) and tags[idx + 1][0] == "meta" and tags[idx + 1][1].get("name") == "claude:search"):
            W.append("claude:search should come right after <title>")
    vp = next((a for t, a in tags if t == "meta" and a.get("name") == "viewport"), None)
    if not vp or "width=device-width" not in (vp.get("content") or "").replace(" ", ""):
        E.append('missing <meta name="viewport" content="width=device-width, initial-scale=1">')

    # external resources
    for t, a in tags:
        if t == "script" and a.get("src") and not host_ok(a["src"], SCRIPT_HOSTS):
            E.append(f"script from a host not on the allowlist: {a['src']}")
        if t == "link":
            rel, href = (a.get("rel") or "").lower(), a.get("href") or ""
            if "stylesheet" in rel and not host_ok(href, STYLE_HOSTS):
                E.append(f"stylesheet from a host not on the allowlist: {href}")
            if ("preconnect" in rel or "dns-prefetch" in rel) and not host_ok(href, PRECONNECT_HOSTS):
                W.append(f"preconnect to a host the page cannot load from: {href}")
            if "icon" in rel and href and not (href.startswith("data:") or host_ok(href, ())):
                E.append(f"remote icon: {href}")
        for attr in ("src", "poster", "srcset"):
            v = a.get(attr)
            if t in ("img", "source", "video", "audio", "image", "input") and v and not v.startswith(("data:", "blob:")) and not host_ok(v.split()[0], ()):
                E.append(f"remote {t} {attr}: {v[:80]}")
        if t == "a" and "download" in a:
            E.append("<a download> is not allowed")
        if t == "a" and (a.get("href") or "").lower().startswith("javascript:"):
            E.append("javascript: link; use a plain <a href>")
        if t == "iframe":
            W.append("iframe found; embeds are limited (see the artifact guide's embedding topic)")

    # CSS
    css = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", html, re.S)) + "\n" + " ".join(a.get("style", "") for _, a in tags)
    for imp in re.findall(r"@import\s+(?:url\()?['\"]?([^'\")\s;]+)", css):
        if not host_ok(imp, STYLE_HOSTS):
            E.append(f"@import from a host not on the allowlist: {imp}")
    for u in re.findall(r"url\(\s*['\"]?([^'\")]+)", css):
        if u.startswith(("data:", "blob:", "#")):
            continue
        if not (host_ok(u, ()) or host_ok(u, ("fonts.gstatic.com",))):
            E.append(f"CSS url() to a remote host: {u[:80]}")
    if re.search(r"text-transform\s*:\s*uppercase", css):
        E.append("text-transform:uppercase; labels and headings are sentence case")
    for m in re.finditer(r"letter-spacing\s*:\s*(0?\.\d+|\d+(\.\d+)?)(em|px)", css):
        v, unit = float(m.group(1)), m.group(3)
        if (unit == "em" and v >= .05) or (unit == "px" and v >= 1):
            W.append(f"tracked letter-spacing ({m.group(0)}); the kit uses sentence case without tracked eyebrows")
    if re.search(r"(transition|animation)\s*:", css) and "prefers-reduced-motion" not in css:
        E.append("motion without a prefers-reduced-motion rule")

    # scripts
    js = "\n".join(s["text"] for s in p.scripts if s["exec"])
    for fn in ("alert", "confirm", "prompt"):
        if re.search(rf"(?<![\w.$])(window\.)?{fn}\s*\(", js):
            E.append(f"{fn}() is not allowed; show messages in the page")
    if re.search(r"window\.print\s*\(|(?<![\w$.])print\s*\(\s*\)", js):
        E.append("window.print() is not allowed")
    if re.search(r"window\.open\s*\(|(?<![\w.$])open\s*\(\s*['\"`]", js):
        E.append("window.open() is not allowed; use a plain <a href>")
    if re.search(r"\.download\s*=|createObjectURL\([^)]*\)[^;]*\.click\(", js):
        E.append("downloads are not allowed")
    for s in p.scripts:
        if not s["exec"] or s["attrs"].get("src"):
            continue
        if not s["body"]:
            W.append("inline script in <head>; put scripts last in <body>")
        t = s["text"].strip()
        if t and not (t.startswith("{") and t.endswith("}")) and "/*" not in t[:2]:
            stripped = re.sub(r"^\s*/\*.*?\*/\s*", "", t, flags=re.S)
            if not (stripped.startswith("{") and stripped.endswith("}")):
                W.append("inline script not wrapped in { } (keeps its names out of the global scope)")
    if p.after_script_content:
        W.append(f"content after the first script ({', '.join(sorted(set(p.after_script_content))[:5])}); scripts go last in <body>")

    # data: URIs
    uris = re.findall(r"data:([\w.+-]+/[\w.+-]+)?[;,]", html)
    if len(uris) >= MAX_DATA_URIS:
        E.append(f"{len(uris)} data: URIs; keep it under {MAX_DATA_URIS}")
    bad = sorted({u or "(none)" for u in uris if u not in DATA_MIME and u != "application/json"} - {"image/svg+xml"})
    if bad:
        E.append(f"data: URIs with types other than JPEG/PNG/GIF/WebP: {', '.join(bad)}")
    if "data:image/svg+xml" in html:
        W.append("data:image/svg+xml found; inline the <svg> instead")

    # labels and headings
    for tag, text in p.labels:
        if text and all_caps(text):
            E.append(f"all-caps {tag}: {text[:50]!r}; use sentence case")
        if tag == "button" and "→" in text:
            W.append(f"arrow on a button: {text[:40]!r}")
    if not any(t == "h1" for t, _ in tags):
        W.append("no <h1>")
    if "<input" in html and not re.search(r"font-size\s*:\s*(max\(\s*)?16px|font-size\s*:\s*1[6-9]px", css):
        W.append("inputs present: make sure they are at least 16px")
    return E, W


def report(path: Path) -> int:
    E, W = check(Path(path))
    for e in E:
        print(f"  error: {e}")
    for w in W:
        print(f"  warning: {w}")
    print(f"check {path}: {'ok' if not E else f'{len(E)} error(s)'}" + (f", {len(W)} warning(s)" if W else ""))
    return len(E)


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sys.exit(1 if sum(report(Path(f)) for f in sys.argv[1:]) else 0)


if __name__ == "__main__":
    main()
