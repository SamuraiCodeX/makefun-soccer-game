// SUPER SOCCER BLITZ — pure match logic, no DOM, no canvas, no sound.
// Everything here runs the same in a browser and in Node, which is what
// lets the physics be unit-tested headlessly. A match is a plain object:
// players with positions and velocity, a ball, a score and a clock.
import { CONFIG, FORMATION, TEAM_STYLE } from './config.js';

export const MATCH_PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  GOAL: 'goal',
  END: 'end',
};

let nextPlayerId = 1;

function makePlayer(team, role, x, y) {
  return {
    id: nextPlayerId++,
    team,
    role,
    x,
    y,
    vx: 0,
    vy: 0,
    faceX: TEAM_STYLE[team].attackDirection,
    faceY: 0,
    stamina: CONFIG.staminaMax,
    sprinting: false,
    kickCooldown: 0,
    homeX: x,
    homeY: y,
  };
}

function lineUp(team, attackDirection) {
  const pitch = CONFIG;
  const players = [];
  for (const slot of FORMATION) {
    // Mirror the formation so each team defends its own goal.
    const fx = attackDirection === 1 ? slot.x : 1 - slot.x;
    const x = pitch.pitchLeft + fx * pitch.pitchWidth;
    const y = pitch.pitchTop + slot.y * pitch.pitchHeight;
    players.push(makePlayer(team, slot.role, x, y));
  }
  return players;
}

/** A fresh match: both teams lined up, ball on the centre spot. */
export function createMatch() {
  const players = [
    ...lineUp('red', 1),
    ...lineUp('blue', -1),
  ];
  const match = {
    phase: MATCH_PHASE.TITLE,
    players,
    ball: {
      x: CONFIG.pitchLeft + CONFIG.pitchWidth / 2,
      y: CONFIG.pitchTop + CONFIG.pitchHeight / 2,
      vx: 0,
      vy: 0,
      angle: 0, // spin, for the renderer
      height: 0, // how high the ball is off the grass (a shot rises)
      heightVelocity: 0,
    },
    scoreRed: 0,
    scoreBlue: 0,
    timeLeft: CONFIG.matchSeconds,
    goalTimer: 0,
    lastScorer: null, // 'red' | 'blue' | null
    controlledId: null, // the red player the human drives
    kickoffTeam: 'red',
    elapsed: 0,
  };
  resetKickoff(match, 'red');
  return match;
}

/** Put everyone back on their kickoff spots and the ball on the centre spot. */
export function resetKickoff(match, teamWithBall) {
  const pitch = CONFIG;
  match.kickoffTeam = teamWithBall;
  for (const p of match.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.faceX = TEAM_STYLE[p.team].attackDirection;
    p.faceY = 0;
    p.kickCooldown = 0;
    p.sprinting = false;
  }
  match.ball.x = pitch.pitchLeft + pitch.pitchWidth / 2;
  match.ball.y = pitch.pitchTop + pitch.pitchHeight / 2;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.angle = 0;
  match.ball.height = 0;
  match.ball.heightVelocity = 0;
  // The human always drives the red forward nearest the ball.
  match.controlledId = nearestPlayer(match, 'red', match.ball.x, match.ball.y).id;
}

export function pitchCenterY() {
  return CONFIG.pitchTop + CONFIG.pitchHeight / 2;
}

export function goalMouthTop() {
  return pitchCenterY() - CONFIG.goalMouthHeight / 2;
}

export function goalMouthBottom() {
  return pitchCenterY() + CONFIG.goalMouthHeight / 2;
}

/** The red or blue player closest to (x, y); optionally only outfielders. */
export function nearestPlayer(match, team, x, y, outfieldOnly = false) {
  let best = null;
  let bestDist = Infinity;
  for (const p of match.players) {
    if (p.team !== team) continue;
    if (outfieldOnly && p.role === 'keeper') continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function clampToPitch(p, margin) {
  const c = CONFIG;
  p.x = Math.max(c.pitchLeft + margin, Math.min(c.pitchLeft + c.pitchWidth - margin, p.x));
  p.y = Math.max(c.pitchTop + margin, Math.min(c.pitchTop + c.pitchHeight - margin, p.y));
}

/** Move one player toward (mx, my) — a unit-ish direction — for dt seconds. */
export function movePlayer(player, mx, my, sprint, dt) {
  const c = CONFIG;
  const len = Math.hypot(mx, my);
  if (len < 0.001) {
    player.vx = 0;
    player.vy = 0;
    player.sprinting = false;
    return;
  }
  const wantSprint = sprint && player.stamina > 0;
  const speed = wantSprint ? c.sprintSpeed : c.walkSpeed;
  const nx = mx / len;
  const ny = my / len;
  player.vx = nx * speed;
  player.vy = ny * speed;
  player.faceX = nx;
  player.faceY = ny;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.sprinting = wantSprint;
  if (wantSprint) {
    player.stamina = Math.max(0, player.stamina - c.staminaDrainPerSecond * dt);
  }
  clampToPitch(player, c.playerRadius);
}

/** Let stamina creep back while a player is not sprinting. */
export function regenStamina(player, dt) {
  if (!player.sprinting) {
    player.stamina = Math.min(CONFIG.staminaMax, player.stamina + CONFIG.staminaRegenPerSecond * dt);
  }
  if (player.kickCooldown > 0) player.kickCooldown -= dt;
}

/**
 * Kick the ball from `player` in direction (dx, dy) with the given power.
 * A shot lifts the ball a little; a pass stays on the ground.
 */
export function kickBall(match, player, dx, dy, power, lift = 0) {
  if (player.kickCooldown > 0) return false;
  const len = Math.hypot(dx, dy) || 1;
  const ball = match.ball;
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  ball.heightVelocity = lift;
  player.kickCooldown = CONFIG.kickCooldownSeconds;
  return true;
}

/** Is the ball close enough for `player` to kick or dribble it? */
export function canReachBall(match, player) {
  const d = distance(player, match.ball);
  return d < CONFIG.playerRadius + CONFIG.ballRadius + 14 && match.ball.height < 26;
}

function stepBall(match, dt) {
  const ball = match.ball;
  const c = CONFIG;
  // Friction slows the ball until it is still.
  const drag = Math.exp(-c.ballFriction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < c.ballStopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > c.ballMaxSpeed) {
    ball.vx = (ball.vx / speed) * c.ballMaxSpeed;
    ball.vy = (ball.vy / speed) * c.ballMaxSpeed;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.angle += (speed * dt) / c.ballRadius;

  // A lifted ball arcs and comes back down.
  if (ball.height > 0 || ball.heightVelocity !== 0) {
    ball.height += ball.heightVelocity * dt;
    ball.heightVelocity -= 260 * dt;
    if (ball.height <= 0) {
      ball.height = 0;
      ball.heightVelocity = 0;
    }
  }

  // Top and bottom touchlines: the ball bounces back in.
  const top = c.pitchTop + c.ballRadius;
  const bottom = c.pitchTop + c.pitchHeight - c.ballRadius;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.6;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  // Goal lines: inside the mouth the ball can cross (a goal); outside it
  // the ball bounces off the post and the wall behind the goal.
  const left = c.pitchLeft + c.ballRadius;
  const right = c.pitchLeft + c.pitchWidth - c.ballRadius;
  const inMouth = ball.y > goalMouthTop() && ball.y < goalMouthBottom();
  if (ball.x < left) {
    if (inMouth && ball.vx < 0) {
      // Let it travel into the net a little before the goal is called.
      if (ball.x < c.pitchLeft - c.goalDepth + c.ballRadius) return 'goal-blue';
    } else {
      ball.x = left;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
  } else if (ball.x > right) {
    if (inMouth && ball.vx > 0) {
      if (ball.x > c.pitchLeft + c.pitchWidth + c.goalDepth - c.ballRadius) return 'goal-red';
    } else {
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  // Goal posts: a ball clipping a post pings off it.
  for (const postY of [goalMouthTop(), goalMouthBottom()]) {
    for (const postX of [c.pitchLeft, c.pitchLeft + c.pitchWidth]) {
      const dx = ball.x - postX;
      const dy = ball.y - postY;
      const d = Math.hypot(dx, dy);
      const minD = c.ballRadius + 4;
      if (d > 0.01 && d < minD) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = postX + nx * minD;
        ball.y = postY + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.85;
          ball.vy *= 0.85;
        }
      }
    }
  }
  return null;
}

/** Players shove each other apart and nudge the ball when they touch it. */
function resolveContacts(match) {
  const c = CONFIG;
  const players = match.players;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = c.playerRadius * 2 - 2;
      if (d > 0.01 && d < minD) {
        const push = (minD - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampToPitch(a, c.playerRadius);
        clampToPitch(b, c.playerRadius);
      }
    }
  }
  // Ball vs players: a moving ball bounces off, a slow ball gets dribbled.
  const ball = match.ball;
  for (const p of players) {
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.hypot(dx, dy);
    const minD = c.playerRadius + c.ballRadius;
    if (d > 0.01 && d < minD && ball.height < 30) {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const playerSpeed = Math.hypot(p.vx, p.vy);
      if (ballSpeed > 260) {
        // A hard ball pings off the player.
        const nx = dx / d;
        const ny = dy / d;
        ball.x = p.x + nx * minD;
        ball.y = p.y + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= (1 + c.ballPlayerBounce) * dot * nx;
          ball.vy -= (1 + c.ballPlayerBounce) * dot * ny;
        }
      } else if (playerSpeed > 20) {
        // A dribbling player carries the ball along in front of them.
        const targetX = p.x + p.faceX * c.dribbleDistance;
        const targetY = p.y + p.faceY * c.dribbleDistance;
        ball.x += (targetX - ball.x) * 0.35;
        ball.y += (targetY - ball.y) * 0.35;
        ball.vx = p.vx * 0.9;
        ball.vy = p.vy * 0.9;
      }
    }
  }
}

/**
 * One simulation tick. `controls` maps player id -> { mx, my, sprint, kick }
 * for the human player; every other player is driven by the AI callback.
 * Returns an event: null, { type: 'goal', team } or { type: 'fulltime' }.
 */
export function stepMatch(match, controls, aiControls, dt) {
  if (match.phase !== MATCH_PHASE.PLAY) return null;
  match.elapsed += dt;
  match.timeLeft -= dt;

  // The human drives the red player nearest the ball; switch when another
  // red gets clearly closer, so control always feels responsive.
  const nearest = nearestPlayer(match, 'red', match.ball.x, match.ball.y, true);
  const current = match.players.find((p) => p.id === match.controlledId);
  if (nearest && current && nearest.id !== current.id) {
    const dNew = distance(nearest, match.ball);
    const dCur = distance(current, match.ball);
    if (dNew < dCur - 30) match.controlledId = nearest.id;
  }

  for (const p of match.players) {
    const isHuman = p.id === match.controlledId;
    const input = isHuman ? controls : aiControls[p.id];
    if (input) {
      movePlayer(p, input.mx || 0, input.my || 0, !!input.sprint, dt);
      if (input.kick && canReachBall(match, p)) {
        kickBall(match, p, p.faceX, p.faceY, CONFIG.kickPower, 90);
      }
    } else {
      p.vx = 0;
      p.vy = 0;
      p.sprinting = false;
    }
    regenStamina(p, dt);
  }

  resolveContacts(match);
  const goal = stepBall(match, dt);
  if (goal === 'goal-red') {
    match.scoreRed += 1;
    match.lastScorer = 'red';
    match.phase = MATCH_PHASE.GOAL;
    match.goalTimer = CONFIG.goalCelebrationSeconds;
    return { type: 'goal', team: 'red' };
  }
  if (goal === 'goal-blue') {
    match.scoreBlue += 1;
    match.lastScorer = 'blue';
    match.phase = MATCH_PHASE.GOAL;
    match.goalTimer = CONFIG.goalCelebrationSeconds;
    return { type: 'goal', team: 'blue' };
  }

  if (match.timeLeft <= 0) {
    match.timeLeft = 0;
    match.phase = MATCH_PHASE.END;
    return { type: 'fulltime' };
  }
  return null;
}

/** Tick the goal celebration; when it ends, line up for the next kickoff. */
export function stepGoalCelebration(match, dt) {
  if (match.phase !== MATCH_PHASE.GOAL) return false;
  match.goalTimer -= dt;
  stepBall(match, dt); // the ball settles in the net while fans cheer
  if (match.goalTimer <= 0) {
    resetKickoff(match, match.lastScorer === 'red' ? 'blue' : 'red');
    match.phase = MATCH_PHASE.PLAY;
    return true;
  }
  return false;
}

/** Start a brand-new match from the title screen. */
export function startMatch(match) {
  const fresh = createMatch();
  Object.assign(match, fresh);
  match.phase = MATCH_PHASE.PLAY;
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function matchResultText(match) {
  if (match.scoreRed > match.scoreBlue) return 'RED WINS!';
  if (match.scoreBlue > match.scoreRed) return 'BLUE WINS!';
  return "IT'S A DRAW!";
}
