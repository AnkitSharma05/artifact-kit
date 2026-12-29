# Style guide

The look comes from the "v10 explainer": flat concrete bands, black ink, one safety-yellow accent.
Tokens live in `tokens.json` (DTCG). After editing them run `uv run scripts/build_tokens.py` to regenerate `assets/kit.css`.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #ffffff | #1a1a19 | Page |
| `--ink` | #141414 | #ececea | Text, borders, pressed buttons, chart series 1 |
| `--mute` | #5d5d5a | #a6a6a1 | Secondary text, column heads, captions |
| `--plane` | #d8d8d4 | #2a2a28 | Concrete band behind media, drawings, callouts |
| `--line` | #c4c4bf | #3d3d3a | Hairlines, grid gaps |
| `--accent` | #ffe600 | same | Safety yellow, with `--on-accent` #141414 text |
| `--ok` | #2f8052 | same | Passed |
| `--bad` | #c62828 | same | Failed |

- **Accent:** one element per view: the action button, the highlighted bar, the "now" timeline step, or an accent callout. Pick one.
- **Status:** ✅ ok, ⏳ pending, ❌ failed. Unchecked or unknown is ⏳.
- **Themes:** `:root{color-scheme:light dark}` plus `light-dark()` tokens gives auto; `data-theme="light"` or `"dark"` on `<html>` forces one. `#theme=dark` in the URL also works (kit.js).
- In SVG, use token names (`fill="var(--ink)"`; in drawing specs just `"ink"`) so drawings follow the theme.

## Type

Hanken Grotesk 400/500/700 from Google Fonts, `system-ui` fallback.

| Role | Size | Weight | Line height |
|---|---|---|---|
| h1 | clamp 32–52px | 500 | 1.05, letter-spacing -0.015em |
| h2 | 26px | 500 | 1.15 |
| Big number | clamp 28–40px | 500 | 1.1 |
| Body | 17px (16px on phones) | 400 | 1.55 |
| Small (captions, column heads) | 14px | 400–500 | |

Bold (700) only for emphasis inside drawings and text. Numbers in tables use tabular figures.

## Shape and layout

- Flat full-width bands and hairline grids. Square corners everywhere; depth comes from the concrete plane, never from shadows.
- Buttons: square, 1.5px ink border, transparent; pressed = inverted (ink background, bg text). 44px tall minimum.
- Content max width 1240px, side padding max(16px, 3vw). Sections start 52px below the previous one.
- Grids use `minmax(0,1fr)` and every element has `min-width:0`, so nothing widens a 360px screen.
- Tables stack on phones (`.stack`, cells labelled by `data-l`). Two-up images become one column under 600px.
- Focus: 3px ink outline, 2px offset. Inputs are 16px or larger. Motion is off under `prefers-reduced-motion`.

## Do / don't

| Do | Instead of |
|---|---|
| Sentence case: "Before and after" | All caps, tracked eyebrows, monospace labels |
| "Plug in the cable" | "Plug in →" |
| One yellow thing per view | Yellow highlights everywhere |
| ⏳ for not yet checked | ❌ for not yet checked |
| Concrete band behind a picture | Rounded card with a shadow |
| Plain `<a href>` for links | Buttons that call window.open |
