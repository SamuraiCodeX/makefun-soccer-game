// Headless checks for the computer brains in src/ai.js — team-mate
// shooting, shooting lanes, and passing to the most open forward.
// Run from game/ with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { createMatch, distance } from '../src/physics.js';
import { opponentBrain, pickPassTarget, shootingLaneClear, teammateBrain } from '../src/ai.js';

const CENTER_Y = CONFIG.pitchTop + CONFIG.pitchHeight / 2;
const RIGHT_GOAL_X = CONFIG.pitchLeft + CONFIG.pitchWidth;

// Move every blue player (and the other reds) far from the ball so the
// player under test is the one chasing it and nobody blocks anything.
function clearThePitch(match, keep) {
  for (const p of match.players) {
    if (p === keep) continue;
    if (p.team === 'blue') {
      p.x = CONFIG.pitchLeft + 120;
      p.y = CONFIG.pitchTop + 60 + (p.id % 4) * 110;
    } else {
      p.x = CONFIG.pitchLeft + 80;
      p.y = CONFIG.pitchTop + 60 + (p.id % 4) * 110;
    }
  }
}

function giveBallTo(match, player, x, y) {
  player.x = x - 8;
  player.y = y;
  match.ball.x = x;
  match.ball.y = y;
  match.ball.vx = 0;
  match.ball.vy = 0;
}

function ballSpeed(match) {
  return Math.hypot(match.ball.vx, match.ball.vy);
}

test('a forward in range with a clear lane shoots at goal', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  // Blue keeper high up, so the far corner is the bottom one and the lane is open.
  const keeper = match.players.find((p) => p.team === 'blue' && p.role === 'keeper');
  keeper.x = RIGHT_GOAL_X - 26;
  keeper.y = CONFIG.pitchTop + 100;
  giveBallTo(match, fwd, RIGHT_GOAL_X - 200, CENTER_Y);
  assert.equal(shootingLaneClear(match, fwd), true);
  teammateBrain(match, fwd);
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.aiKickPower) < 0.001);
  assert.ok(match.ball.vx > 0, 'the shot travels toward the goal');
});

test('a forward with a defender in the lane passes instead of shooting', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  const keeper = match.players.find((p) => p.team === 'blue' && p.role === 'keeper');
  keeper.x = RIGHT_GOAL_X - 26;
  keeper.y = CONFIG.pitchTop + 100;
  giveBallTo(match, fwd, RIGHT_GOAL_X - 200, CENTER_Y);
  // A blue defender standing on the line to the far (bottom) corner,
  // close enough to the carrier to stop a dribble as well.
  const defender = match.players.find((p) => p.team === 'blue' && p.role === 'defender');
  defender.x = RIGHT_GOAL_X - 150;
  defender.y = CENTER_Y + 13;
  assert.equal(shootingLaneClear(match, fwd), false);
  teammateBrain(match, fwd);
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.passPower) < 0.001);
});

test('a forward with the ball and room to run dribbles upfield, not passes', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  giveBallTo(match, fwd, CONFIG.pitchLeft + CONFIG.pitchWidth / 2, CENTER_Y);
  const intent = teammateBrain(match, fwd);
  assert.equal(intent.kick, false);
  assert.ok(intent.mx > 0, 'the carrier runs toward the goal they attack');
  assert.equal(ballSpeed(match), 0, 'no first-touch pass: the ball stays at their feet');
});

test('a carrier pressed by an opponent passes instead of dribbling', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  giveBallTo(match, fwd, CONFIG.pitchLeft + CONFIG.pitchWidth / 2, CENTER_Y);
  const presser = match.players.find((p) => p.team === 'blue' && p.role === 'defender');
  presser.x = fwd.x + 40;
  presser.y = fwd.y;
  teammateBrain(match, fwd);
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.passPower) < 0.001);
});

test('a forward far from goal passes instead of shooting', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  giveBallTo(match, fwd, CONFIG.pitchLeft + CONFIG.pitchWidth / 2, CENTER_Y);
  // Pressed, so no dribble: the only options are pass or (out of range) shoot.
  const presser = match.players.find((p) => p.team === 'blue' && p.role === 'defender');
  presser.x = fwd.x + 40;
  presser.y = fwd.y;
  teammateBrain(match, fwd);
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.passPower) < 0.001);
});

test('a forward who wins the ball never passes to themselves', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  // The other forward is far away in our own half; the ball must still
  // travel (a pass to the open forward), never die at the carrier's feet.
  const other = match.players.find((p) => p.team === 'red' && p.role === 'forward' && p.id !== fwd.id);
  other.x = CONFIG.pitchLeft + 100;
  other.y = CENTER_Y + 80;
  giveBallTo(match, fwd, CONFIG.pitchLeft + CONFIG.pitchWidth / 2, CENTER_Y);
  // Pressed, so the carrier must pass rather than dribble.
  const presser = match.players.find((p) => p.team === 'blue' && p.role === 'defender');
  presser.x = fwd.x + 40;
  presser.y = fwd.y;
  teammateBrain(match, fwd);
  assert.ok(ballSpeed(match) > 0, 'the ball moves instead of stopping dead');
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.passPower) < 0.001);
});

test('the pass goes to the most open forward, not the nearest one', () => {
  const match = createMatch();
  match.phase = 'play';
  const passer = match.players.find((p) => p.team === 'red' && p.role === 'defender');
  clearThePitch(match, passer);
  const forwards = match.players.filter((p) => p.team === 'red' && p.role === 'forward');
  const [near, far] = forwards;
  // Near forward is heavily marked; far forward has acres of space.
  near.x = CONFIG.pitchLeft + 300;
  near.y = CENTER_Y;
  far.x = CONFIG.pitchLeft + 500;
  far.y = CENTER_Y - 120;
  const marker = match.players.find((p) => p.team === 'blue' && p.role === 'defender');
  marker.x = near.x + 10;
  marker.y = near.y;
  for (const p of match.players) {
    if (p.team === 'blue' && p !== marker) {
      p.x = CONFIG.pitchLeft + 120;
      p.y = CONFIG.pitchTop + 60;
    }
  }
  const target = pickPassTarget(match, passer);
  assert.equal(target.x, far.x);
  assert.equal(target.y, far.y);
});

test('a player with the ball at his feet dribbles upfield', () => {
  const match = createMatch();
  match.phase = 'play';
  const fwd = match.players.find((p) => p.team === 'blue' && p.role === 'forward');
  for (const p of match.players) {
    if (p === fwd) continue;
    p.x = CONFIG.pitchLeft + 120;
    p.y = CONFIG.pitchTop + 60 + (p.id % 4) * 110;
  }
  fwd.x = 448;
  fwd.y = CENTER_Y;
  match.ball.x = 431;
  match.ball.y = CENTER_Y;
  match.ball.vx = 0;
  match.ball.vy = 0;
  const intent = opponentBrain(match, fwd);
  assert.ok(intent.mx < 0, 'with the ball at his feet he dribbles toward the goal he attacks');
  assert.equal(intent.kick, false);
});

test('a team-mate with the ball behind them passes instead of dribbling away from it', () => {
  const match = createMatch();
  match.phase = 'play';
  // Red attacks right; the ball sits 30px to the LEFT of the red forward.
  // Dribbling upfield (right) from here would walk them away from the
  // ball, so they pass to the open forward instead.
  const fwd = match.players.find((p) => p.team === 'red' && p.role === 'forward');
  clearThePitch(match, fwd);
  fwd.x = 512;
  fwd.y = CENTER_Y;
  match.ball.x = 482;
  match.ball.y = CENTER_Y;
  match.ball.vx = 0;
  match.ball.vy = 0;
  teammateBrain(match, fwd);
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.passPower) < 0.001);
});

test('a defender in range with a clear lane still passes — only forwards shoot', () => {
  const match = createMatch();
  match.phase = 'play';
  const def = match.players.find((p) => p.team === 'red' && p.role === 'defender');
  clearThePitch(match, def);
  const keeper = match.players.find((p) => p.team === 'blue' && p.role === 'keeper');
  keeper.x = RIGHT_GOAL_X - 26;
  keeper.y = CONFIG.pitchTop + 100;
  giveBallTo(match, def, RIGHT_GOAL_X - 200, CENTER_Y);
  // Pressed, so the defender passes rather than dribbling into range.
  const presser = match.players.find((p) => p.team === 'blue' && p.role === 'defender');
  presser.x = def.x + 40;
  presser.y = def.y;
  assert.equal(distance(def, match.ball) < CONFIG.playerRadius + CONFIG.ballRadius + 14, true);
  teammateBrain(match, def);
  assert.ok(Math.abs(ballSpeed(match) - CONFIG.passPower) < 0.001);
});
