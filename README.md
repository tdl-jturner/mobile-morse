# CW Morse Machine — ICR

A zero-build-step, mobile-first Vanilla HTML/CSS/JS Morse code trainer covering the CWops / LCWO ICR training model alongside an adaptive single-character **Morse Machine**. Open `index.html` directly in a browser or deploy straight to GitHub Pages.

## Features

- **Unified Effective Speed Model**: One prominent **Effective Speed** control drives both ARRL PARIS Farnsworth spacing between characters and the Morse Machine ICR target (`round(12000 / Effective WPM)`), paired with an independent **Character Speed** (`10–45 WPM`).
- **Four Practice Modes**:
  - **Morse Machine**: Single-character instant feedback with reaction-time meter, 5-point accuracy scale (`+1` right, `−2` wrong), spoiler-free retries, failure buzzer, and adaptive frequency weighting.
  - **Code Groups**: Continuous timed copy (`30s / 1m / 2m`) with group lengths `1–5`, `Letters / Figures / Mixed / Custom` sets, Extra Word Spacing (EWS), start delay, group-by-group error diff, and a 5-run rolling average.
  - **Words**: Configurable word sets — **States** (all 50 US abbreviations), **POTA** (park exchanges & generated IDs like `US1482`), **QSO** abbreviations, and **Custom** words — with optional max word length (`2–5`) and Copy Behind cue.
  - **US Callsigns**: FCC-valid US callsigns (`1×2`, `2×1`, `2×2`, `1×3`, and `2×3` excluding invalid `A*` 2×3 prefixes), with an `All US` / `Short` toggle and Copy Behind cue.
- **Customizable Character Set**: Presets (`A–Z`, `0–9`, `A–Z + 0–9`, `.,?/`, `Prosigns`, `All 47`), custom input (supporting `<AR><SK><BT>` bracketed tokens), and individual character toggles.
- **Stats Tab**: Separate non-overlapping **Best / Worst Accuracy** (5-point scale) and **Fastest / Slowest Timing** (10-copy rolling average) rankings, updated across all modes. Tap any item to audition its CW tone.
- **Web Audio CW Synthesizer**: PARIS-timed sine-wave CW tone with raised-cosine rise/fall shaping (configurable frequency, rise/fall time, and volume) and a crisp dual-triangle failure buzzer.
- **Local Persistence & Backups**: Auto-saves to `localStorage` with validated JSON export, import, and reset.

## Morse Machine Controls

| Key | Action |
| --- | --- |
| `Space` | Repeat current character (or Start when idle) |
| `Enter` | Skip current character & reveal the answer |
| Any other key | Submit your answer |
| `Esc` | Pause / Resume, return from Stats, or close modal |

## Prosign Key Mappings

| Key | Prosign | Morse | Meaning |
| --- | --- | --- | --- |
| `=` | **BT** | `− · · · −` | Break |
| `+` | **AR** | `· − · − ·` | End of message |
| `%` | **SK** | `· · · − · −` | End of contact |
| `(` | **KN** | `− · − − ·` | Named station only |
| `&` | **AS** | `· − · · ·` | Wait / Stand by |
| `*` | **BK** | `− · · · − · −` | Break-in |
| `<` | **KA** | `− · − · −` | Starting signal |

## Running Locally & Testing

- **Run**: Open `index.html` directly in any modern browser (uses classic `<script defer>` tags — zero build step, works over `file://`).
- **Tests**: Run the Node built-in test suite:

```sh
node --test tests/morse-engine.test.js
```

## Deploying to GitHub Pages

1. Push this repository to GitHub as a public repo named `cwmobile`.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, and click **Save**.
