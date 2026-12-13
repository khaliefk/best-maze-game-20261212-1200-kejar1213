# BLOOMPATH

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/khaliefk/best-maze-game-20261212-1200-kejar1213/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/khaliefk/best-maze-game-20261212-1200-kejar1213/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

A bright hedge maze where the doors keep changing their mind. Grab the gold
key, reach the EXIT flag before the clock runs out, and mind the beetles.
Pink gates and violet gates flip open and shut every ten seconds, always in
opposition, so the route you planned is only good until the next flip. Your
footsteps bloom into flowers, and the side map fills in as you walk.

![BLOOMPATH mid-run](screenshots/1-cover.jpg)

## How to play

- Move: WASD or arrow keys. Click any corridor and you walk there; a key
  press takes over again.
- Grab the gold KEY first. The EXIT gate stays padlocked without it.
- Pink OPEN means violet shut, and the other way round. The top bar counts
  down to the flip, and gates blink before they move. A gate never shuts on
  you; it waits until you step clear.
- Beetles hunt when you are close. A bite costs one heart and five seconds.
  Three bites, or an empty clock, ends the run at that maze.
- Stars are worth 100 each, the key 250, portals 25. Clearing a maze pays
  500 plus 10 per second left. Five mazes, then a letter grade.
- Pause: P or Esc. Restart the maze: R. Sound: M.

Each maze is harder for a reason you can see: a bigger hedge, more beetles
moving faster, more flipping gates, less slack on the clock. Every run is
timed and every step counted, on the top bar and again on the clear card.

## Run it locally

```
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is plain
static files under `game/` with no build step, no assets and no network
requests; any static file server works. Source is split one job per file
under `game/src/` (config, random, maze, world, input, audio, render, shots,
main), and all sound is synthesized with WebAudio. Add `?seed=N` for a
different set of five mazes.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` with the vendored make.fun library. Screenshots are
staged scenes of the real game (`?shot=cover|title|deep|end&seed=1`, listed
in `shots.json`), each played forward by a route-following autopilot.
