# Emberfall — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/hanafixampret/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/hanafixampret/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original 2D survival game for the [make.fun "Make the best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200). You are Ash, a lone wanderer in a forest clearing called Emberfall. Gather wood, stone, berries and fiber by day, build a campfire before dark, and hold the clearing against the wolves — and the cold — for five nights. Survive to the dawn of day six to win.

## How to play

- **Move:** WASD or arrow keys (Shift to sprint — it costs extra hunger)
- **Gather / fight:** click (or hold) the mouse to swing the axe toward the cursor — chop trees, mine rocks, pick berries, cut fiber grass, drive off wolves
- **Eat:** Q eats a berry, E eats a roasted berry
- **Cook:** C roasts a berry at a campfire (better food, a little healing)
- **Build:** B opens the build menu, 1–4 pick campfire / wall / spike trap / shelter, click the ground to place it
- **Craft:** F crafts a wolf-pelt cloak from 2 pelts (halves the night cold)
- **Pause:** P or Esc — **Mute:** M — **Restart:** R

## The loop

- **Day** is for gathering and building. Hunger drains as you work; eat berries or roast them at a fire.
- **Night** brings wolves that hunt you and a cold that bites away from firelight. A campfire's glow holds wolves at the edge of its light, warms you, and heals you as you rest beside it. Walls block wolves, spike traps wound them, a shelter keeps you warm and mends you.
- **Win** by surviving five nights. Your score is days survived × 100, plus wolves defeated, things gathered and things built.

## Run it

Static files only — no build step, no network requests, all sound synthesised in code.

```sh
node serve.ts
# open http://localhost:8080
```

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
