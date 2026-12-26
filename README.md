# Morse Mobile

**Live App:** [https://thedigitallink.net/mobile-morse/](https://thedigitallink.net/mobile-morse/)

A zero-build-step, mobile-first Vanilla HTML/CSS/JS Morse code trainer supporting **Single Character** ICR drills, **Code Groups**, configurable **Words** (`States`, `POTA`, `QSO`, `Custom`), and **US Callsigns**. Open `index.html` directly in a browser or deploy straight to GitHub Pages.

## Features

- **Unified Effective Speed Model**: One prominent **Effective Speed** control drives both ARRL PARIS Farnsworth spacing between characters and the Single Character ICR target (`round(12000 / Effective WPM)`), paired with an independent **Character Speed** (`10–45 WPM`).
- **Four Practice Modes**:
  - **Single Character**: Instant single-character feedback with reaction-time meter, 5-point accuracy scale (`+1` right, `−2` wrong), spoiler-free retries, failure buzzer, and adaptive frequency weighting.
  - **Code Groups**: Group-by-group drills using your Settings character set, with fixed lengths `1–5` or `Any` (random `1–5`). Box-per-character input lets you click any box to skip or change characters, auto-submits when every box is filled, and grades directly in the boxes (green = right, red = missed).
  - **Words**: Choose a word set — **All**, **States** (all 50 US abbreviations), **POTA** (on-air CW park exchanges), **QSO** abbreviations, or **Custom** words — with optional max word length (`Any`, `2–5`).
  - **US Callsigns**: FCC-valid US callsigns (`1×1`, `1×2`, `2×1`, `2×2`, `1×3`, and `2×3` excluding invalid `A*` 2×3 prefixes), filtered by max length (`Any`, `3–6`).
- **Customizable Character Set**: Presets (`A–Z`, `0–9`, `A–Z + 0–9`, `.,?/`, `Prosigns`, `All 47`), custom input (supporting `<AR><SK><BT>` bracketed tokens), and individual character toggles.
- **Stats Tab**: Separate non-overlapping **Best / Worst Accuracy** (5-point scale) and **Fastest / Slowest Timing** (10-copy rolling average) rankings, updated across all modes. Tap any item to audition its CW tone.
- **Web Audio CW Synthesizer**: PARIS-timed sine-wave CW tone with raised-cosine rise/fall shaping (configurable frequency, rise/fall time, and volume) and a crisp dual-triangle failure buzzer.
- **Local Persistence & Backups**: Auto-saves to `localStorage` with validated JSON export, import, and reset.

## Controls

| Key | Action |
| --- | --- |
| `Space` | Replay current item in any mode (or Start in Single Character) |
| `Enter` | Submit partial answer (with blank boxes) or skip & reveal if empty |
| `← / →` | Move between character boxes (or tap any box directly) |
| `Esc` | Pause / Stop, return from Stats, or close modal |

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

1. Push this repository to GitHub as a public repo named `mobile-morse`.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, and click **Save**.
