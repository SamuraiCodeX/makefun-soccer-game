// SUPER SOCCER BLITZ — the computer brains: team-mates who hold shape and
// support, opponents who press and shoot, and keepers who guard the line.
// Every function here only reads the match and returns movement intents
// ({ mx, my, sprint, kick }); the physics decides what actually happens.
import { CONFIG, TEAM_STYLE } from './config.js';
import { canReachBall, distance, goalMouthBottom, goalMouthTop, kickBall, nearestPlayer, pitchCenterY } from './physics.js';

function toward(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy) || 1;
  return { mx: dx / len, my: dy / len };
}

function idle() {
  return { mx: 0, my: 0, sprint: false, kick: false };
}

/** Where a player should shoot: the far corner of the goal they attack. */
function shootTarget(match, player) {
  const dir = TEAM_STYLE[player.team].attackDirection;
  const goalX = dir === 1
    ? CONFIG.pitchLeft + CONFIG.pitchWidth
    : CONFIG.pitchLeft;
  // Aim at the corner farthest from the keeper's current spot.
  const keeper = match.players.find((p) => p.team !== player.team && p.role === 'keeper');
  const farCornerY = keeper && keeper.y < pitchCenterY() ? goalMouthBottom() - 12 : goalMouthTop() + 12;
  return { x: goalX, y: farCornerY };
}

/** Where a player should shoot: the far corner of the goal they attack. */
export function shootAim(match, player) {
  const target = shootTarget(match, player);
  return toward(player.x, player.y, target.x, target.y);
}

/**
 * Is the line from the ball to the far corner free of opponents? A
 * defender standing on that line would ping the shot straight back, so a
 * shot is only worth taking when the lane is clear.
 */
export function shootingLaneClear(match, player) {
  const ball = match.ball;
  const target = shootTarget(match, player);
  const dx = target.x - ball.x;
  const dy = target.y - ball.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return false;
  for (const opp of match.players) {
    if (opp.team === player.team) continue;
    const t = ((opp.x - ball.x) * dx + (opp.y - ball.y) * dy) / len2;
    if (t < 0.1 || t > 1) continue;
    const cx = ball.x + dx * t;
    const cy = ball.y + dy * t;
    if (Math.hypot(opp.x - cx, opp.y - cy) < 34) return false;
  }
  return true;
}

/**
 * The best team-mate to pass to: the most open forward — the one whose
 * nearest opponent is farthest away — never the passer themselves (passing
 * to yourself just kills the ball dead at your feet). A forward upfield of
 * the ball counts extra, so passes move the attack forward, not sideways.
 */
export function pickPassTarget(match, player) {
  const ball = match.ball;
  const dir = TEAM_STYLE[player.team].attackDirection;
  const opponents = match.players.filter((p) => p.team !== player.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.players) {
    if (mate.team !== player.team || mate.role !== 'forward' || mate.id === player.id) continue;
    const space = Math.min(...opponents.map((o) => distance(mate, o)));
    const upfield = dir * (mate.x - ball.x);
    const score = space + 0.4 * upfield;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (best) return { x: best.x, y: best.y };
  return { x: attackGoalX(player), y: pitchCenterY() };
}

/** The opponent closest to `player`, whatever team they are on. */
function nearestOpponent(match, player) {
  let best = null;
  let bestDist = Infinity;
  for (const p of match.players) {
    if (p.team === player.team) continue;
    const d = distance(p, player);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/** The goal the player attacks, as an x coordinate on the pitch. */
export function attackGoalX(player) {
  return TEAM_STYLE[player.team].attackDirection === 1
    ? CONFIG.pitchLeft + CONFIG.pitchWidth
    : CONFIG.pitchLeft;
}

/** The goal the player defends. */
export function ownGoalX(player) {
  return TEAM_STYLE[player.team].attackDirection === 1
    ? CONFIG.pitchLeft
    : CONFIG.pitchLeft + CONFIG.pitchWidth;
}

/**
 * A team-mate's brain: the closest outfielder chases the ball when the
 * other team has it; everyone else drifts back toward a support spot
 * between the ball and their own goal, ready for a pass. A forward who
 * wins the ball in range with a clear lane shoots; with room to run the
 * carrier dribbles upfield instead of passing on first touch; otherwise
 * the ball goes to the most open forward.
 */
export function teammateBrain(match, player) {
  const ball = match.ball;
  const ownGoal = ownGoalX(player);
  const dir = TEAM_STYLE[player.team].attackDirection;
  const chasing = nearestPlayer(match, player.team, ball.x, ball.y, true);
  const ballComingToUs = ball.vx * dir > 40;

  if (chasing && chasing.id === player.id && !ballComingToUs) {
    // Closest to the ball: press it.
    const intent = toward(player.x, player.y, ball.x, ball.y);
    intent.sprint = distance(player, ball) > 120 && player.stamina > 25;
    if (canReachBall(match, player)) {
      const goalX = attackGoalX(player);
      const distToGoal = Math.abs(goalX - ball.x);
      if (
        player.role === 'forward' &&
        distToGoal < CONFIG.teammateShootRange &&
        shootingLaneClear(match, player)
      ) {
        // A forward in range with a clear lane: shoot at the far corner,
        // a touch softer than the human's shot so the human stays the star.
        const aim = shootAim(match, player);
        kickBall(match, player, aim.mx, aim.my, CONFIG.aiKickPower, 100);
        return idle();
      }
      // Room to run? Dribble upfield, veering away from the nearest
      // opponent — a team-mate who always passes on first touch never
      // carries the ball into shooting range. But only when the dribble
      // carries us toward the ball: if it sits behind us, dribbling
      // upfield walks us away from it, so fall through and pass to the
      // open forward instead (which also gets the ball out of a corner).
      const nearestOpp = nearestOpponent(match, player);
      if (nearestOpp && distance(nearestOpp, player) > 70) {
        let vy = (pitchCenterY() - player.y) * 0.002;
        if (distance(nearestOpp, player) < 140) {
          vy += nearestOpp.y > player.y ? -0.5 : 0.5;
        }
        if (dir * (ball.x - player.x) + vy * (ball.y - player.y) > 0) {
          return { mx: dir, my: vy, sprint: player.stamina > 20, kick: false };
        }
      }
      // No room: pass to the most open forward — never to ourselves.
      const target = pickPassTarget(match, player);
      const aim = toward(player.x, player.y, target.x, target.y);
      kickBall(match, player, aim.mx, aim.my, CONFIG.passPower, 0);
    }
    return intent;
  }

  // Support spot: between the ball and our goal, a little wide.
  const supportX = ball.x - dir * 130;
  const laneY = player.homeY + (ball.y - player.homeY) * 0.25;
  const spotX = Math.max(
    CONFIG.pitchLeft + 30,
    Math.min(CONFIG.pitchLeft + CONFIG.pitchWidth - 30, supportX),
  );
  const spotY = Math.max(CONFIG.pitchTop + 30, Math.min(CONFIG.pitchTop + CONFIG.pitchHeight - 30, laneY));
  if (distance(player, { x: spotX, y: spotY }) < 12) return idle();
  return toward(player.x, player.y, spotX, spotY);
}

/**
 * An opponent's brain: press the ball hard, win it, dribble toward goal,
 * and shoot once inside range. Off the ball they mark the nearest red.
 */
export function opponentBrain(match, player) {
  const ball = match.ball;
  const dir = TEAM_STYLE[player.team].attackDirection;
  const distToBall = distance(player, ball);
  const chasing = nearestPlayer(match, player.team, ball.x, ball.y, true);
  const iAmChasing = chasing && chasing.id === player.id;

  if (canReachBall(match, player)) {
    const goalX = attackGoalX(player);
    const distToGoal = Math.abs(goalX - ball.x);
    if (distToGoal < 260) {
      // In range: shoot at the far corner, ball rising.
      const aim = shootAim(match, player);
      kickBall(match, player, aim.mx, aim.my, CONFIG.aiKickPower, 110);
    } else {
      // Dribble upfield, veering away from the nearest red defender.
      const red = nearestPlayer(match, 'red', player.x, player.y, true);
      let vy = (pitchCenterY() - player.y) * 0.002;
      if (red && distance(red, player) < 60) {
        vy += red.y > player.y ? -0.6 : 0.6;
      }
      return { mx: dir, my: vy, sprint: player.stamina > 20, kick: false };
    }
    return idle();
  }

  if (iAmChasing) {
    const intent = toward(player.x, player.y, ball.x, ball.y);
    intent.sprint = distToBall > 100 && player.stamina > 20;
    return intent;
  }

  // Second-nearest opponent cuts off the passing lane to the red forward.
  const redForward = nearestPlayer(match, 'red', ball.x + dir * 120, ball.y, true);
  if (redForward) {
    const markX = (ball.x + redForward.x) / 2;
    const markY = (ball.y + redForward.y) / 2;
    if (distance(player, { x: markX, y: markY }) < 14) return idle();
    return toward(player.x, player.y, markX, markY);
  }
  return teammateBrain(match, player);
}

/**
 * A keeper's brain: shuffle along the goal line tracking the ball, rush
 * out to smother a ball that gets close, and boot it clear when it arrives.
 */
export function keeperBrain(match, player) {
  const ball = match.ball;
  const goalX = ownGoalX(player);
  const dir = TEAM_STYLE[player.team].attackDirection;
  const keeperLineX = goalX + (dir === 1 ? 26 : -26);
  const distToBall = distance(player, ball);

  if (canReachBall(match, player)) {
    // Smother it, then launch it upfield.
    const upfield = match.players
      .filter((p) => p.team === player.team && p.role === 'forward')
      .sort((a, b) => distance(a, ball) - distance(b, ball))[0];
    const target = upfield || { x: goalX + dir * 400, y: pitchCenterY() };
    const aim = toward(player.x, player.y, target.x, target.y);
    kickBall(match, player, aim.mx, aim.my, CONFIG.aiKickPower + 60, 60);
    return idle();
  }

  if (distToBall < 130 && Math.abs(ball.x - goalX) < 200) {
    // Ball is dangerous and close: rush out to meet it.
    const intent = toward(player.x, player.y, ball.x, ball.y);
    intent.sprint = true;
    return intent;
  }

  // Shuffle on the line, following the ball's height with a little lag.
  const trackY = pitchCenterY() + (ball.y - pitchCenterY()) * 0.55;
  const clampedY = Math.max(goalMouthTop() + 16, Math.min(goalMouthBottom() - 16, trackY));
  const dx = keeperLineX - player.x;
  const dy = clampedY - player.y;
  if (Math.hypot(dx, dy) < 6) return idle();
  return { mx: dx / (Math.hypot(dx, dy) || 1), my: dy / (Math.hypot(dx, dy) || 1), sprint: false, kick: false };
}

/** Fill one control intent per computer player, keyed by player id. */
export function computeAiControls(match) {
  const controls = {};
  for (const p of match.players) {
    if (p.id === match.controlledId) continue;
    if (p.role === 'keeper') controls[p.id] = keeperBrain(match, p);
    else if (p.team === 'blue') controls[p.id] = opponentBrain(match, p);
    else controls[p.id] = teammateBrain(match, p);
  }
  return controls;
}
