# Writing

Copy rules for every page the kit makes.

- **Plain words.** Write for someone who was not in the conversation. "The board slides back 2.1 mm", not "Δy = 2.1 mm regression".
- **Sentence case** for titles, headings, buttons, column heads, tags: "File and config", "Plug in the cable".
- **One line per job.** Each label, caption, or table cell says one thing. Split a sentence that needs "and also".
- **Titles say the outcome.** "Box v10 holds the board still when you plug in" beats "Box v10 design review".
- **The sub line says what to do on the page:** "Pick a version, then press Plug in the cable."
- **Verdicts are short and final:** "Board stays put", "Shelf sags 4 mm". The note under them gives the reason.
- **Buttons are verbs** naming the result: "Plug in the cable" / "Unplug", "Reset view", "Prev" / "Next".
- **Numbers carry units** and a short label: "13.6 min · test tray".
- **Pending is ⏳.** Anything not yet checked is pending, never failed.
- **Captions describe what is visible**, not the filename, when you know it: "Test tray: stops and side guides".

## claude:search

`<meta name="claude:search" content="...">` sits right after `<title>`. 2–4 plain sentences, under 600 characters:

1. What the page is.
2. What a person does in it.
3. How it looks.
4. Other names for it.

No names, emails, addresses, serial numbers or other personal data. `build.py` writes a default per template when the spec has no `search`; write your own when the page is unusual.
