# CW Morse Machine — ICR

A zero-build-step, mobile-first Vanilla HTML/CSS/JS **Morse code Instant Character Recognition (ICR)** trainer inspired by LCWO's Morse Machine. Open `index.html` directly in a browser or deploy straight to GitHub Pages.

## Features

- **Customizable Character Set**: Choose presets (`A–Z`, `0–9`, `A–Z + 0–9`, `.,?/`, `Prosigns`, `All 47`), enter a custom string (including bracketed prosigns like `<AR><SK><BT>`), or toggle individual characters on/off.
- **5-Point Accuracy Scale**: Every character starts at `3/5`. Each clean right answer adds `+1` (capped at `5/5`), and each wrong answer or skip deducts `−2` (floored at `0/5`).
- **Rolling Average Speed**: Tracks the mean response time (measured from end-of-character to keystroke) over each character's last 10 clean copies.
- **ICR WPM Target**: Set an independent target speed in WPM (`5–45`), converted to a millisecond threshold (`round(12000 / ICR WPM)`).
- **Farnsworth Spacing**: Set inter-character spacing using standard ARRL PARIS Farnsworth WPM (clamped to `≤` character WPM).
- **Adaptive Frequency**: Characters with lower accuracy appear significantly more often, while slower-than-target accurate characters receive a smaller secondary speed boost.
- **Separate Rankings (Stats Tab)**: View non-overlapping **Best / Worst Accuracy** and **Fastest / Slowest Timing** rankings plus a sortable list of all active characters. Tap any item to audition its CW tone.
- **Web Audio CW Synthesizer**: PARIS-timed sine-wave CW tone with raised-cosine rise/fall shaping (configurable character WPM, Farnsworth WPM, frequency, rise/fall time, and volume) and an optional crisp failure buzzer on wrong answers.
- **Spoiler-Free Retries**: Wrong answers play the buzzer and keep the expected character hidden so you can retype it right away; press `Enter` to skip and reveal it.
- **Local Persistence & Backups**: Auto-saves to `localStorage` with validated JSON export, import, and reset.

## Controls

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

- **Run**: Open `index.html` directly in any modern browser (uses classic `<script defer>` tags, so `file://` works with no CORS or build step).
- **Tests**: Run the Node built-in test suite:

```sh
node --test tests/morse-engine.test.js
```

## Deploying to GitHub Pages

1. Push this repository to GitHub as a public repo named `cwmobile`.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, and click **Save**.
