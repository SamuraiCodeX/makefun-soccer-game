# SUPER SOCCER BLITZ

![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/SamuraiCodeX/makefun-soccer-game/rank.svg)
![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/SamuraiCodeX/makefun-soccer-game/reward.svg)

A 5-a-side arcade soccer game that runs offline in a desktop browser — no
libraries, no network requests, just vanilla JavaScript on a canvas.

Entry for the make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600)
($100, 50 places paid).

## The game

You are RED, attacking the right-hand goal; BLU attacks the left. A match
lasts 2 minutes on the clock. Score more than BLU before full time.

- **Striped pitch** with halfway line, centre circle, penalty boxes, penalty
  spots and arcs, corner arcs, and two goals with nets and posts the ball
  pings off.
- **Two teams of five** — keeper, two defenders, two forwards — with
  readable red and blue kits and jersey numbers.
- **You drive the red player nearest the ball** (yellow ring and arrow);
  control switches automatically when a team-mate gets clearly closer.
- **Team-mates hold shape and support**; a forward who wins the ball in
  range with a clear lane shoots at the far corner, carriers with room
  dribble upfield, and passes go to the most open forward (never to
  themselves); opponents press the ball, mark passing lanes and shoot
  inside range; keepers shuffle on their line, rush out to smother
  danger, and launch the ball upfield.
- **Shooting with aim**: near the box your shot bends to the far corner;
  further out it goes straight at goal. Sprinting drains stamina, which
  creeps back when you rest.
- **Feel**: a ball that rolls, spins, bounces off posts and rises on a shot;
  shadows under players and ball; a goal flash, confetti particles and a
  cheering crowd; a big scoreboard and clock; WebAudio whistle, kick thump
  and goal cheer (synthesised, no audio files).
- **A match that ends**: after a goal the teams line up for the next
  kickoff; at 00:00 the full-time screen shows the result and a Play Again
  button.

## Controls

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Run |
| Space | Shoot / pass (aims at goal near the box) |
| Shift | Sprint (drains stamina) |
| Enter | Kick off from the title screen |
| R | Play again |
| Mouse | Click the Kick Off / Play Again buttons |

## Run it locally

```sh
cd game
node serve.mjs
# open localhost:8080
```

Or serve `game/` with any static HTTP server and open `index.html`.
No build step, no dependencies.

## Screenshot states

For taking the entry screenshots, the game accepts a `?shot=` parameter
that sets the opening state (normal play ignores it):

- `?shot=title` — title screen over the live pitch
- `?shot=play` — mid-match, red on the ball, 1–0, 1:07 left
- `?shot=goal` — the GOAL! celebration, red 2–0
- `?shot=end` — the full-time screen, red 2–1

## Layout

- `game/index.html` — the page (960×600 canvas, loads the modules)
- `game/src/config.js` — tuning numbers: pitch, speeds, stamina, kick power
- `game/src/physics.js` — pure match logic: movement, friction, collisions,
  goals, kickoffs, clock (no DOM, unit-tested in Node)
- `game/src/ai.js` — team-mate, opponent and keeper brains
- `game/src/render.js` — pitch, players, ball, scoreboard, crowd, particles,
  title and full-time screens
- `game/src/main.js` — game loop, input, state machine, sound, `?shot=`
- `game/src/style.css` — page styling
- `game/test/physics.test.mjs` — headless physics tests (`npm test` from `game/`)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the vendored
  make.fun library
- `vendor/makefun-game.ts` — the kit's library, unchanged

## License

MIT — see [LICENSE](LICENSE).
