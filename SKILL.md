---
name: artifact-kit
description: Design system and page builder for every claude.ai artifact and HTML page. Use whenever making, restyling or publishing an artifact, HTML page, report, explainer, dashboard, plan or decision page, so they all share one look and pass the artifact server's rules.
---

# artifact-kit

Every artifact gets this look (flat concrete bands, Hanken Grotesk, black ink, one safety-yellow accent) and passes `scripts/check.py` before it is published. Kit root: `~/.claude/skills/artifact-kit/`. Run scripts with `uv run scripts/<name>.py` from the kit root (plain `python3` works too; without Pillow, images embed unresized).

## Pick a way

1. **Spec (default).** Copy the closest `templates/*.json` (print-report, design-change, plan, explainer), fill in the blocks, then:
   `uv run scripts/build.py spec.json -o page.html` (self-contained, images embedded)
   or add `--files` to copy images and STLs beside the page and publish the folder.
   Block types and fields: [references/components.md](references/components.md).
2. **Hand-made**, when a page needs behaviour no block has. Start from `components/organisms/page-shell.html`, paste `assets/kit.css` and `assets/kit.js`, copy snippets from `components/{atoms,molecules,organisms}/`, add your own script with `Kit.register`, then `uv run scripts/check.py page.html`.

The page is done when `check.py` reports `ok` with no errors. Fix every error; read every warning.

## Rules

Layout and colour in [references/style-guide.md](references/style-guide.md); copy in [references/writing.md](references/writing.md). check.py enforces the hard ones:

- `<!DOCTYPE html>`, `<title>`, viewport meta, then `<meta name="claude:search">` right after the title: 2–4 plain sentences under 600 characters, no personal data.
- Scripts only inline or from cdnjs.cloudflare.com, cdn.jsdelivr.net/npm, unpkg.com; styles also from fonts.googleapis.com; fonts via Google Fonts; images only data:/blob: or the artifact's own files.
- No alert, confirm, prompt, print, downloads or window.open; links are plain `<a href>`.
- 44px tap targets, 16px inputs, visible focus, motion off under prefers-reduced-motion, nothing wider than 360px (`minmax(0,1fr)`, `min-width:0`).
- Scripts last in `<body>`, each wrapped in `{ }`. Data goes in as text (`textContent`, escaped attributes), never as markup.
- Under 300 data: URIs (JPEG, PNG, GIF, WebP only) and under 16 MiB.
- Sentence case everywhere; one yellow element per view; ⏳ for anything not yet checked.

## Add-ons

A capability is a folder `capabilities/<name>/` with `manifest.json`, `render.py`, its JS/CSS, `README.md` and `example.json`; `build.py` finds it by itself. Shipped: `stl-viewer` (block `stl`, interactive 3D view of an STL), `assembly-viewer` (block `assembly`, several coloured parts with a take-apart slider and labels), `scene-player` (block `scene`, 3D animation in steps that the reader can turn while it plays), `hbars` (horizontal bars, pending and cut bars), `lanes` (where the work happens, phone / computer / servers), `scorecard` (0 to 2 marks with evidence and ranged totals).

New one: `uv run scripts/new_capability.py <name>`, fill in the TODOs, then build its `example.json` until check.py is ok. CDN libraries go in the manifest's `cdn` list, pinned to an exact version on cdnjs or cdn.jsdelivr.net/npm.

## Changing the kit

Edit `tokens.json` or `assets/src/base.css`, run `uv run scripts/build_tokens.py`, rebuild `examples/` (each template plus `examples/showcase.json`) and check them.
