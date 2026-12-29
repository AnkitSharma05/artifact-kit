# /// script
# requires-python = ">=3.10"
# ///
"""Scaffold an add-on block: capabilities/<name>/ with manifest, render.py, component JS/CSS, README, example.

    uv run scripts/new_capability.py <name> [--block TYPE]

build.py finds it on the next run; nothing else needs editing. Then fill in the TODOs.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent

RENDER = '''"""{name} block -> HTML. Called by build.py as render(block, ctx).

ctx helpers: ctx.esc(text), ctx.json_script(obj), ctx.img(src, alt), ctx.file_ref(src) -> {{b64|url, name}},
ctx.copy_beside(path), ctx.path(src), ctx.mode ("inline" or "files"). Escape every value: data is text, never markup.
"""


def render(b: dict, ctx) -> str:
    data = {{"text": b.get("text", "")}}  # TODO: pass what the browser side needs
    return (f'<div class="{name}" data-kit="{block}">{{ctx.json_script(data)}}'
            f'<p class="{name}-out note">{{ctx.esc(b.get("text", ""))}}</p></div>')
'''

JS = '''/* {name}: browser side of the "{block}" block. Kit.data(el) returns the block's JSON. Set data as text, never innerHTML. */
{{
Kit.register('{block}', el => {{
  const d = Kit.data(el);
  // TODO: build the interactive part here
  el.querySelector('.{name}-out').textContent = d.text ? d.text + ' (ready)' : 'Ready';
}});
}}
'''


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("name", help="folder name, lowercase-with-dashes")
    ap.add_argument("--block", help="block type in specs (default: the name)")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z][a-z0-9-]*", a.name):
        sys.exit("name: lowercase letters, digits and dashes")
    block = a.block or a.name
    d = KIT / "capabilities" / a.name
    if d.exists():
        sys.exit(f"{d} already exists")
    for m in (KIT / "capabilities").glob("*/manifest.json"):
        if json.loads(m.read_text()).get("block") == block:
            sys.exit(f"block type {block!r} is taken by {m.parent.name}")
    d.mkdir(parents=True)
    manifest = {
        "name": a.name, "block": block,
        "purpose": "TODO: one line on what the block shows or does.",
        "when": "TODO: one line on when a page should use it.",
        "cdn": [], "js": "component.js", "css": "component.css", "render": "render.py",
        "fields": {"text": "TODO: describe each spec field."},
        "example": "example.json",
    }
    (d / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (d / "render.py").write_text(RENDER.format(name=a.name, block=block))
    (d / "component.js").write_text(JS.format(name=a.name, block=block))
    (d / "component.css").write_text(f".{a.name}{{background:var(--plane);padding:14px}}\n")
    example = {"template": "explainer", "title": f"{a.name} example",
               "search": f"An example page for the {a.name} block of artifact-kit. A person sees one sample of the block. Flat grey layout, light or dark.",
               "blocks": [{"type": "title"}, {"type": block, "heading": "Example", "text": "Hello from the new block"}]}
    (d / "example.json").write_text(json.dumps(example, indent=2) + "\n")
    (d / "README.md").write_text(
        f"# {a.name}\n\nBlock type `{block}`. TODO: what it is for.\n\n## Spec\n\n```json\n"
        + json.dumps(example["blocks"][1]) + "\n```\n\nFields: see `manifest.json`. CDN libraries (pinned, cdnjs or "
        "cdn.jsdelivr.net/npm only) go in `manifest.json` `cdn` as {\"url\": ...}.\n")
    print(f"created {d.relative_to(KIT)}/ (manifest.json, render.py, component.js, component.css, example.json, README.md)")
    print(f"try: uv run scripts/build.py {d.relative_to(KIT)}/example.json -o /tmp/{a.name}.html")


if __name__ == "__main__":
    main()
