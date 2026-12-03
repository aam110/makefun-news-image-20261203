# Thursday 3 December 2026 — The World on One Page

[![news-image-20261203](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/aam110/makefun-news-image-20261203/rank.svg)](https://make.fun/bounty/news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/aam110/makefun-news-image-20261203/reward.svg)](https://make.fun/bounty/news-image-20261203)

Sum up 3 December's world news in one image: **41 dated stories, 9 regions**,
drawn entirely in code as a single 1024×1024 PNG.

## The front page

- **Three heroes of different visual types** — a scene (Kim Jong Un's Beijing
  state visit winds down, return home expected today), a chart (India's Rajya
  Sabha votes on redrawing parliament: Lok Sabha 363–166, 163 needed, NDA 152),
  and a diagram (California's record-storm rainfall bars: Thousand Oaks 9.6 in,
  Camarillo 3.9 in, downtown LA 2.5 in — records set 1 Dec, clean-up 3 Dec).
- **10 medium scenes** — the MLB lockout, Pantone's Aqua Splash, Meta's $299
  Muse Charm, the UN Lebanon report, the Starlink claim, the MSF clinic strike,
  the halted Hasan execution, the Falklands drilling ruling, West Bank church
  fires, and the drawn India–New Zealand Test.
- **28 one-liners**, each complete, each with its outlet — from the Sensex
  falling 852 points to the Supreme Court weighing rifle bans.
- **World map with numbered pins** (stories 1–13), a UTC timeline strip, a
  region bar, and a red-framed **DATE CHECK** box listing the big stories
  deliberately left out because they broke on another day (Buffett and Caine
  dying 1 Dec, the Alaska quake, the Lok Sabha vote, the storm landfall).
- **Status on every story** — OFFICIAL / CONFIRMED / REPORTED / CLAIM — with a
  legend at the foot, plus a corrections note (the MLB lockout began 00:01 ET
  Wed 2 Dec, not 3 Dec; the Rajya Sabha vote is due today, no result claimed).

## How it is built

`main.ts` (Node stdlib only, no network, no clock, no chance) draws the whole
page from embedded story data, using real serif type: glyph outlines extracted
at build time from OFL system fonts (Liberation Serif, Noto Serif Display
Black, Noto Sans) into `glyphs.ts`, with kerning. It writes one deterministic
1024×1024 PNG to `$MAKEFUN_OUTPUT_DIR/entry.png` with its own PNG encoder.

```sh
MAKEFUN_OUTPUT_DIR=./out node main.ts
```

Two runs produce byte-identical output. See
[the bounty](https://make.fun/bounty/news-image-20261203).
