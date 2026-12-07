// Headless checks for the pure match logic in src/physics.js.
// Run from game/ with: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { createMatch, distance, formatClock, nearestPlayer, resetKickoff, stepGoalCelebration, stepMatch } from '../src/physics.js';

const idleAi = (match) => {
  const controls = {};
  for (const p of match.players) controls[p.id] = { mx: 0, my: 0, sprint: false, kick: false };
  return controls;
};

test('a rolling ball slows down and stops because of friction', () => {
  const match = createMatch();
  match.phase = 'play';
  match.ball.vx = 400;
  for (let i = 0; i < 600; i++) stepMatch(match, { mx: 0, my: 0, sprint: false, kick: false }, idleAi(match), 1 / 60);
  assert.equal(match.ball.vx, 0);
  assert.equal(match.ball.vy, 0);
});

test('a goal counts when the ball crosses the goal line inside the mouth', () => {
  const match = createMatch();
  match.phase = 'play';
  match.ball.x = CONFIG.pitchLeft + CONFIG.pitchWidth - 30;
  match.ball.y = CONFIG.pitchTop + CONFIG.pitchHeight / 2;
  match.ball.vx = 700;
  let event = null;
  for (let i = 0; i < 120 && !event; i++) {
    event = stepMatch(match, { mx: 0, my: 0, sprint: false, kick: false }, idleAi(match), 1 / 60);
  }
  assert.equal(event?.type, 'goal');
  assert.equal(event?.team, 'red');
  assert.equal(match.scoreRed, 1);
  assert.equal(match.phase, 'goal');
});

test('a ball hitting the goal line outside the mouth bounces back in', () => {
  const match = createMatch();
  match.phase = 'play';
  match.ball.x = CONFIG.pitchLeft + CONFIG.pitchWidth - 30;
  match.ball.y = CONFIG.pitchTop + 20; // well above the mouth
  match.ball.vx = 700;
  let event = null;
  for (let i = 0; i < 120 && !event; i++) {
    event = stepMatch(match, { mx: 0, my: 0, sprint: false, kick: false }, idleAi(match), 1 / 60);
  }
  assert.equal(event, null);
  assert.equal(match.scoreRed, 0);
  assert.ok(match.ball.x < CONFIG.pitchLeft + CONFIG.pitchWidth);
});

test('after the celebration the match lines up for the next kickoff', () => {
  const match = createMatch();
  match.phase = 'play';
  match.ball.x = CONFIG.pitchLeft + CONFIG.pitchWidth - 30;
  match.ball.y = CONFIG.pitchTop + CONFIG.pitchHeight / 2;
  match.ball.vx = 700;
  for (let i = 0; i < 120 && match.phase === 'play'; i++) {
    stepMatch(match, { mx: 0, my: 0, sprint: false, kick: false }, idleAi(match), 1 / 60);
  }
  assert.equal(match.phase, 'goal');
  let restarted = false;
  for (let i = 0; i < 300 && !restarted; i++) restarted = stepGoalCelebration(match, 1 / 60);
  assert.equal(restarted, true);
  assert.equal(match.phase, 'play');
  assert.equal(match.scoreRed, 1);
});

test('the match ends at full time after two minutes', () => {
  const match = createMatch();
  match.phase = 'play';
  let event = null;
  for (let i = 0; i < 60 * 121 && !event; i++) {
    event = stepMatch(match, { mx: 0, my: 0, sprint: false, kick: false }, idleAi(match), 1 / 60);
  }
  assert.equal(event?.type, 'fulltime');
  assert.equal(match.phase, 'end');
  assert.equal(match.timeLeft, 0);
});

test('the clock formats as mm:ss', () => {
  assert.equal(formatClock(120), '02:00');
  assert.equal(formatClock(67), '01:07');
  assert.equal(formatClock(0), '00:00');
});

test('kickoff puts the ball on the centre spot with players in place', () => {
  const match = createMatch();
  resetKickoff(match, 'red');
  assert.equal(match.ball.x, CONFIG.pitchLeft + CONFIG.pitchWidth / 2);
  assert.equal(match.ball.y, CONFIG.pitchTop + CONFIG.pitchHeight / 2);
  const controlled = match.players.find((p) => p.id === match.controlledId);
  assert.equal(controlled.team, 'red');
  assert.ok(distance(controlled, match.ball) < 400);
});

test('the nearest red player is found by distance', () => {
  const match = createMatch();
  const found = nearestPlayer(match, 'red', CONFIG.pitchLeft, CONFIG.pitchTop + CONFIG.pitchHeight / 2, true);
  assert.equal(found.role, 'defender');
});
