# artifact-kit

A Claude Code skill that gives every report, plan and explainer Claude makes the same clean look, in one HTML file.

![Scrolling through pages built with the kit: a drawing you can test, a plan, charts switching to dark, and three 3D viewers](docs/media/demo.gif)

Ask Claude for a page twice and you get two different designs. Some of them also break the claude.ai artifact rules: a script from the wrong host, an `alert()`, a missing meta tag. This kit gives Claude one set of blocks to build from, and a checker that fails the page before the server does.

## Install

```sh
git clone https://github.com/AnkitSharma05/artifact-kit ~/.claude/skills/artifact-kit
```

Keep that exact folder; the skill refers to it by path. Then start a new Claude Code session and ask for what you want:

> Make a plan page comparing these three options.

Claude picks the closest template, fills it in, builds the page and checks it.

## Four templates to start from

**Plan.** A decision, the options behind it, and what is still open.

![Plan page with a green verdict, one yellow callout and an options table](docs/media/template-plan.jpg)

**Design change.** What changed between versions and why, with a drawing the reader can test.

![Design change page with a top-down drawing, version buttons and a "Plug in the cable" button](docs/media/template-design-change.jpg)

**Explainer.** Numbers, charts and plain words, for anything else.

![Explainer page with four big numbers and a bar chart with one yellow bar](docs/media/template-explainer.jpg)

**Print report.** What happened, what passed, and what nobody has checked yet. Written for 3D prints, but it suits any finished job.

![Print report page with a timeline and a checklist where one item is pending](docs/media/template-print-report.jpg)

The built pages are in [`examples/`](examples/). Download one and open it, or start with `showcase.html`, which has every block.

## Build a page yourself

A page is a JSON file. You write the content, and the kit handles the layout.

```json
{
  "template": "plan",
  "title": "Plan: print the test tray before the full box",
  "blocks": [
    {"type": "title",
     "sub": "It takes 14 minutes instead of 24 and tells us the same thing.",
     "verdict": "Decision: print the test tray first", "status": "ok"},
    {"type": "table", "heading": "Options we compared",
     "columns": ["Option", "Time", "What we learn"],
     "rows": [
       [{"text": "Test tray", "tag": "Chosen", "tone": "fill"}, "13.6 min", "Whether the board stays put."],
       ["Full box", "24.2 min", "Same answer, plus the lid fit we already know."]]},
    {"type": "checklist", "heading": "Still open", "items": [
      {"name": "Old stops removed", "status": "ok", "proof": "Checked in the model"},
      {"name": "Guides leave room for the wires", "status": "pending", "proof": "1 mm measured on the model"}]}
  ]
}
```

Save it as `spec.json` in the kit folder and run:

```sh
cd ~/.claude/skills/artifact-kit
uv run scripts/build.py spec.json -o page.html
```

![The page this spec builds: title, verdict, options table and checklist](docs/media/snippet.jpg)

Styles, scripts and images all go inside `page.html`. Only the font comes from Google Fonts. The build runs the checker for you.

To start from a full example, copy one from `templates/`. Image paths are relative to the spec, so keep the copy in `templates/` or change the paths. All the fields are in [references/components.md](references/components.md).

## Blocks

**Drawing.** Shapes from data, a button per version, and one action that shows what happens.

![Drawing after the cable is plugged in: the board has tilted and the verdict reads "Board slides back 2.1 mm"](docs/media/component-drawing.jpg)

**Chart.** Bars or lines, drawn as SVG without a chart library.

![Line chart comparing real progress with an estimate](docs/media/component-chart.jpg)

**Before and after.** Two pictures with a slider between them.

![Before and after pictures split by a yellow line](docs/media/component-compare.jpg)

**Table.** Tags, status marks and links inside the cells.

![Table with new, passed, not tested and failed rows](docs/media/component-table.jpg)

There are also big numbers, timelines, steps, checklists, callouts, galleries and timelapses.

Every page works in light and dark.

![The same explainer in light and dark, side by side](docs/media/light-dark.jpg)

On a phone, tables stack into labelled rows and nothing is wider than a 360px screen.

![Three pages at phone width](docs/media/mobile.jpg)

## Add-ons

Bigger blocks live in `capabilities/`, one folder each. The 3D ones are plain WebGL, with no library to load.

| | |
|---|---|
| ![A grey tray in the 3D viewer](docs/media/addon-stl-viewer.jpg) **stl-viewer:** turn and zoom an STL model. | ![Two coloured parts pulled apart, each with a name label](docs/media/addon-assembly-viewer.jpg) **assembly-viewer:** take a model apart with a slider. |
| ![A yellow lid hovering over a box, with step buttons](docs/media/addon-scene-player.jpg) **scene-player:** a 3D animation in steps that you can turn while it plays. | ![Two systems scored, with striped bars for unknown marks](docs/media/addon-scorecard.jpg) **scorecard:** marks with their evidence. Unknowns stay a range. |
| ![Bars for print time, one cut and one still being measured](docs/media/addon-hbars.jpg) **hbars:** compare named things, even when one is off the scale or not measured yet. | ![A phone sending a file to a computer](docs/media/addon-lanes.jpg) **lanes:** show where the work happens. |

To add your own:

```sh
uv run scripts/new_capability.py my-block
```

This makes `capabilities/my-block/` with a small working example. Fill in the TODOs, and `build.py` finds the new block by itself.

## What the checker catches

```sh
uv run scripts/check.py page.html
```

On a page that gets several things wrong, it prints:

```
  error: missing <meta name="claude:search" content="...">
  error: script from a host not on the allowlist: https://example.com/chart.js
  error: alert() is not allowed; show messages in the page
  error: all-caps h2: 'KEY RESULTS'; use sentence case
  warning: no <h1>
check bad.html: 4 error(s), 1 warning(s)
```

It also looks for remote images, pop-ups and downloads, motion that ignores the reader's reduced-motion setting, and pages over 16 MiB. It works on any HTML file, not only pages from this kit. The style rules, such as no all-caps headings, are the kit's own.

## Make it yours

Colours, fonts and sizes are in `tokens.json`. Change the yellow, then run:

```sh
uv run scripts/build_tokens.py
```

Every page you build after that uses the new look. To change the font, also change the Google Fonts link in `scripts/build.py`.

## What you need

- Python 3.10 or newer.
- [uv](https://docs.astral.sh/uv/) is optional. Without it, use `python3` in place of `uv run`.
- Pillow is optional, and uv fetches it for you. Without it, images go in at full size.
- Claude Code, if you want Claude to do the writing. The scripts also run without it.

## License

[MIT](LICENSE)
