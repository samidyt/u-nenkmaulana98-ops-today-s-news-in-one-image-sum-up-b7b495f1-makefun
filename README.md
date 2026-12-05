# The Sunday Page — Today's News in One Image

[![make.fun · u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
[![rank](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/samidyt/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1-makefun/rank.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
[![reward](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/samidyt/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1-makefun/reward.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)

A single newspaper-style page summing up the world news of Sunday
6 December 2026, for the [make.fun](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
**"Today's News in One Image"** bounty.

Lead story: Isack Hadjar's maiden Formula 1 pole ahead of the Abu Dhabi
season finale. Also on the page: the attack on Barrick's Reko Diq mine
camp in Pakistan, the US F-16 down in the Gulf, The Gambia voting with
marbles, and Premier League Super Sunday — every story naming its source
and the date 6 December 2026.

## Run it

Node 22.18 or later, no dependencies, no network:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
# writes /tmp/out/entry.png — 1024x1024, under 1 MiB
```

## Layout

- `main.ts` — the hand-in program: its own rasterizer, PNG encoder
  (zlib + CRC32), bitmap-font text engine, and five flat-illustration
  scenes (night F1 race, desert mine, Hormuz strait, Gambian ballot
  drum, floodlit derby)
- `font.json` — bitmap glyphs baked from system DejaVu Sans / DejaVu
  Sans Bold at the seven sizes the page uses
- `content.json` — the page copy: the five stories, sources, and dates

## License

MIT — see `LICENSE`.
