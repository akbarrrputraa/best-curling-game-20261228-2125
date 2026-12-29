# best-curling-game-20261228-2125

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/akbarrrputraa/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/akbarrrputraa/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**House & Hammer** — a top-down curling club in plain JavaScript and canvas,
no libraries and no image or audio assets. Four ends, six stones a side, the
hammer passing to whoever did not score, and a rival skip that searches real
deliveries through the same physics you slide on before calling its shot.
Entered in the make.fun bounty
[Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too; the game makes no network
requests. To produce the hand-in output the grader reads:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

You are **Crimson**; Gold is the rival skip (or a second player, or nobody —
pick in the footer).

- **Aim** — move the mouse; the skip's broom shows your line across the tee,
  and the dotted preview bends with the curl. Arrow keys fine-aim.
- **Turn** — Q / E or the buttons: in-turn or out-turn, the stone curls that
  way, late, as it slows.
- **Call** — keys 1–4: Guard, Draw, Freeze, Takeout. The gold tick on the
  weight meter is the suggested weight for the call.
- **Weight** — hold mouse or Space to charge the meter (Guard → Draw → House
  → Takeout → Peel), release to deliver.
- **Sweep** — hold mouse, Space or Shift while the stone slides: the brushes
  polish a trail ahead of it, carrying it longer and straighter. Release to
  let it curl.
- **Score** — the team with the stone closest to the button counts one for
  each of its stones in the house closer than the opponent's best. Counting
  stones are ringed and badged.
- **Hammer** — last stone of the end, shown on the scoreboard. It passes to
  the team that did not score; a blank end keeps it.
- A stone that never crosses the hog line untouched is removed; stones past
  the back line or off the side are out.
- **F** fast-forward · **P** pause · **M** mute · **H** help.

The camera follows your stone down the sheet and settles on the house; the
strip along the bottom always shows the full sheet, hack to house.

## Layout

- `game/index.html` + `game/src/style.css` — page shell, scoreboard, controls.
- `game/src/config.js` — sheet geometry, teams, shot calls, ice tuning.
- `game/src/physics.js` — sliding, curl, sweeping, collisions; one integrator
  serves the live game, the aim preview and the AI's search.
- `game/src/match.js` — ends, hammer, turn order, house counting.
- `game/src/ai.js` — the rival skip: candidate draws, guards, freezes and
  takeouts simulated and scored, thrown with human wobble.
- `game/src/render.js` — pebbled ice, house, granite stones, sweepers, brush
  trail, full-sheet strip.
- `game/src/audio.js` — synthesized rumble, clacks, brush swish, score chime.
- `game/src/shots.js` — the `?shot=cover|aim|sweep|score` screenshot scenes.
- `game/src/main.js` — game loop, input, delivery, scoreboard wiring.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
