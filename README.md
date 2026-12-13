# ROTATE THE WORLD — gravity is your tool

![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)
![reward](https://make.fun/badge/ayangg88/best-maze-game-20261213-v4.svg)

A bright paper maze you do not walk through — you **turn it**. Press
`Q`/`E` (or click the left/right half of the board) and the whole maze
rotates 90°; gravity then rolls the hero downhill until a wall, a locked
gate, ice, a portal or spikes decide where he stops. The way out is never
a secret: a big green **EXIT** door with a banner over it, always behind
its barred gate, so every level starts with a hunt for the gold key.

## How to play

- **Q / E** or **← / →** — rotate the world counter-clockwise / clockwise.
  Gravity rolls you in the new downhill direction.
- **W A S D** — nudge one step (on ice, you keep sliding).
- **Mouse** — click the left or right half of the board to rotate that way,
  or use the buttons under the game.
- **R** restart level · **M** mute · **Enter** next level.

## What's inside

- **6 hand-built levels** — First Tilt, Key and Gate, Ice Corridors,
  Portal Paper, Spike Garden, The Whole World — each with a par move count
  and a 1–3 star rating when you escape.
- **Gold key + locked gate** in every level; the key rides on the hero's
  head once grabbed, and the gate visibly opens.
- **Ice** you slide across, **violet portal twins**, **spikes** that send
  you home with a +5 second penalty, and collectible **stars**.
- **A map that fills as you go**: the minimap starts blank paper and charts
  walls, trail, key, portals and the EXIT as you explore, with a
  "% charted" readout. Your gold explored trail paints the maze itself too.
- **Timed and counted**: live timer, move counter and rotation counter in
  the HUD; best times kept in `localStorage`. Small fields, big numbers:
  every rotation is a decision, so the counters are the score.
- Animated board rotation, rolling hero with gravity-tracking eyes,
  particles, and WebAudio sound effects — no assets, no network, plain
  static files under `game/` (canvas + ES modules).

## Run it

Serve the folder statically and open `game/index.html`, e.g.
`node serve.ts` then visit `http://localhost:8080`.
Screenshot scenes: `?shot=cover`, `?shot=play`, `?shot=portal`, `?shot=win`.
The four screenshots in `screenshots/` are 1280×724 JPEGs, sized to the kit caps.

Built for the make.fun "best maze game" bounty by @ayangg88.
Join make.fun with referral code **ye9vf8mj**.
