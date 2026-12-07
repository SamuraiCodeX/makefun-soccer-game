// SUPER SOCCER BLITZ — everything the eye sees: the striped pitch, the
// goals and nets, the players and the spinning ball, the scoreboard, the
// crowd, the goal-party particles and the title / full-time screens.
import { CONFIG, TEAM_STYLE } from './config.js';
import { goalMouthBottom, goalMouthTop, matchResultText } from './physics.js';

const C = CONFIG;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, time, excitement) {
  // Two stands of tiny fans above and below the pitch; they bounce when
  // the crowd is excited (right after a goal).
  const bounce = excitement > 0 ? Math.sin(time * 14) * 3 * excitement : 0;
  const colours = ['#f4d35e', '#ee964b', '#e63946', '#2a6fd6', '#ffffff', '#90be6d', '#f9c74f'];
  for (let row = 0; row < 2; row++) {
    const baseY = row === 0 ? 66 : C.canvasHeight - 16;
    for (let i = 0; i < 64; i++) {
      const x = 30 + i * 14.5;
      const bob = bounce * (0.5 + ((i * 37) % 10) / 20);
      const colour = colours[(i * 7 + row * 3) % colours.length];
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x, baseY + bob - ((i * 13) % 5), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx) {
  const { pitchLeft: L, pitchTop: T, pitchWidth: W, pitchHeight: H } = C;
  // Mown stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#359235';
    ctx.fillRect(L + (W / stripes) * i, T, W / stripes + 1, H);
  }
  // Outer border.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  ctx.strokeRect(L, T, W, H);

  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(L + W / 2, T);
  ctx.lineTo(L + W / 2, T + H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(L + W / 2, T + H / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(L + W / 2, T + H / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? L : L + W;
    const sign = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + sign * 130), T + H / 2 - 105, 130, 210);
    ctx.strokeRect(Math.min(x0, x0 + sign * 52), T + H / 2 - 62, 52, 124);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + sign * 92, T + H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(x0 + sign * 92, T + H / 2, 52, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0, a1] of [
    [L, T, 0, Math.PI / 2],
    [L + W, T, Math.PI / 2, Math.PI],
    [L + W, T + H, Math.PI, Math.PI * 1.5],
    [L, T + H, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a1);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  // side: -1 is the left goal (blue defends it), +1 the right goal.
  const x0 = side === -1 ? C.pitchLeft : C.pitchLeft + C.pitchWidth;
  const top = goalMouthTop();
  const bottom = goalMouthBottom();
  const outX = side === -1 ? x0 - C.goalDepth : x0;
  // Net, drawn as a faint crosshatch box behind the line.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(outX, top, C.goalDepth, bottom - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let y = top + 8; y < bottom; y += 12) {
    ctx.beginPath();
    ctx.moveTo(outX, y);
    ctx.lineTo(outX + C.goalDepth, y);
    ctx.stroke();
  }
  for (let x = outX + 8; x < outX + C.goalDepth; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  // White posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(outX, top);
  ctx.lineTo(outX, bottom);
  ctx.lineTo(x0, bottom);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0, top, 5, 0, Math.PI * 2);
  ctx.arc(x0, bottom, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawShadow(ctx, x, y, radius, height) {
  // Shadows shrink and fade as the ball (or a player) rises.
  const shrink = 1 - Math.min(0.55, height / 160);
  ctx.fillStyle = `rgba(0,0,0,${0.28 * shrink})`;
  ctx.beginPath();
  ctx.ellipse(x + 3, y + radius * 0.55, radius * 0.95 * shrink, radius * 0.38 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, player, isControlled, time) {
  const style = TEAM_STYLE[player.team];
  const r = C.playerRadius;
  drawShadow(ctx, player.x, player.y, r, 0);

  // Controlled-player ring + bobbing arrow so the eye never loses them.
  if (isControlled) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    const bobY = player.y - r - 16 + Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(player.x, bobY + 9);
    ctx.lineTo(player.x - 8, bobY - 2);
    ctx.lineTo(player.x + 8, bobY - 2);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle, darker rim, white shorts hint, number.
  ctx.fillStyle = style.shirtDark;
  ctx.beginPath();
  ctx.arc(player.x, player.y, r + 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Facing tick: a short nose showing which way the player looks.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(player.x + player.faceX * (r + 4), player.y + player.faceY * (r + 4));
  ctx.stroke();
  // Head: skin-tone dot above the shirt, so players read as people.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(player.x, player.y - 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Jersey number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.id), player.x, player.y + 5);

  // Stamina bar under the controlled player only.
  if (isControlled) {
    const w = 34;
    const x = player.x - w / 2;
    const y = player.y + r + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 1, y - 1, w + 2, 7, 3);
    ctx.fill();
    ctx.fillStyle = player.stamina > 30 ? '#7CFC66' : '#ffb703';
    roundRect(ctx, x, y, (w * player.stamina) / 100, 5, 2);
    ctx.fill();
  }
}

function drawBall(ctx, ball) {
  const lift = ball.height;
  const drawY = ball.y - lift;
  drawShadow(ctx, ball.x, ball.y, C.ballRadius, lift);
  ctx.save();
  ctx.translate(ball.x, drawY);
  ctx.rotate(ball.angle);
  // Classic black-and-white ball: white disc, dark patches, pentagon dot.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, C.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScoreboard(ctx, match) {
  // Big board across the top: teams, score, clock, and a hint line.
  const cx = C.canvasWidth / 2;
  const top = 8;
  ctx.fillStyle = 'rgba(10,18,10,0.82)';
  roundRect(ctx, cx - 250, top, 500, 52, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx - 250, top, 500, 52, 10);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillStyle = '#ff5d6c';
  ctx.fillText('RED', cx - 168, top + 26);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${match.scoreRed}  —  ${match.scoreBlue}`, cx, top + 26);
  ctx.fillStyle = '#7fb3ff';
  ctx.fillText('BLU', cx + 168, top + 26);

  // Clock in its own yellow pill so it reads at a glance.
  const mins = Math.floor(Math.max(0, match.timeLeft) / 60);
  const secs = Math.floor(Math.max(0, match.timeLeft) % 60);
  const clockText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  ctx.fillStyle = '#ffd60a';
  roundRect(ctx, cx - 52, top + 56, 104, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText(clockText, cx, top + 70);
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCenterText(ctx, big, small, colour) {
  const cx = C.canvasWidth / 2;
  const cy = C.canvasHeight / 2 - 40;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = colour;
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.fillText(big, cx, cy);
  ctx.restore();
  if (small) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(small, cx, cy + 62);
  }
}

/** The title screen: game name, a live pitch behind it, controls, Start. */
export function drawTitleScreen(ctx, match, time, buttons) {
  drawMatch(ctx, match, time, 0, []);
  ctx.fillStyle = 'rgba(6,20,8,0.62)';
  ctx.fillRect(0, 0, C.canvasWidth, C.canvasHeight);
  const cx = C.canvasWidth / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText('SUPER SOCCER', cx, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText('BLITZ', cx, 216);
  ctx.fillStyle = '#b8e6b8';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('5-a-side arcade football  •  2-minute matches  •  first to glory', cx, 268);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('HOW TO PLAY', cx, 318);
  ctx.font = '17px Arial, sans-serif';
  ctx.fillStyle = '#e8f5e8';
  ctx.fillText('WASD / Arrow keys — run      SPACE — shoot / pass', cx, 348);
  ctx.fillText('SHIFT — sprint (watch stamina)      R — play again', cx, 376);
  ctx.fillText('You control the RED player with the yellow arrow.', cx, 404);
  ctx.fillText('Score more than BLU before the clock hits 00:00!', cx, 430);

  // Start button.
  const b = buttons.start;
  ctx.fillStyle = '#ffd60a';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('▶  KICK OFF', cx, b.y + b.h / 2 + 1);
  ctx.fillStyle = '#cfe8cf';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('or press ENTER', cx, b.y + b.h + 26);
}

/** The full-time screen: result, final score, and Play Again. */
export function drawEndScreen(ctx, match, buttons) {
  drawMatch(ctx, match, 0, 0, []);
  ctx.fillStyle = 'rgba(6,20,8,0.66)';
  ctx.fillRect(0, 0, C.canvasWidth, C.canvasHeight);
  const cx = C.canvasWidth / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const result = matchResultText(match);
  ctx.fillStyle = match.scoreRed >= match.scoreBlue ? '#ffd60a' : '#7fb3ff';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText('FULL TIME!', cx, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px Arial, sans-serif';
  ctx.fillText(result, cx, 232);
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillStyle = '#ff5d6c';
  ctx.fillText(`RED ${match.scoreRed}`, cx - 130, 300);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('—', cx, 300);
  ctx.fillStyle = '#7fb3ff';
  ctx.fillText(`${match.scoreBlue} BLU`, cx + 130, 300);
  ctx.fillStyle = '#cfe8cf';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('Thanks for playing SUPER SOCCER BLITZ!', cx, 348);

  const b = buttons.again;
  ctx.fillStyle = '#ffd60a';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('↻  PLAY AGAIN', cx, b.y + b.h / 2 + 1);
  ctx.fillStyle = '#cfe8cf';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('or press R', cx, b.y + b.h + 26);
}

/** The match itself: crowd, pitch, goals, players, ball, board, particles. */
export function drawMatch(ctx, match, time, excitement, particles) {
  // Grass surround.
  ctx.fillStyle = '#2c7a2c';
  ctx.fillRect(0, 0, C.canvasWidth, C.canvasHeight);
  drawCrowd(ctx, time, excitement);
  drawPitch(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);

  // Players, sorted so the ball is drawn after the players it may sit over.
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    drawPlayer(ctx, p, p.id === match.controlledId && match.phase !== 'title', time);
  }
  drawBall(ctx, match.ball);
  drawParticles(ctx, particles);
  drawScoreboard(ctx, match);
}

/** One frame for whatever phase the match is in. */
export function drawFrame(ctx, match, view) {
  const { time, excitement, particles, buttons, phase } = view;
  if (phase === 'title') {
    drawTitleScreen(ctx, match, time, buttons);
    return;
  }
  drawMatch(ctx, match, time, excitement, particles);
  if (phase === 'goal') {
    const scorer = match.lastScorer === 'red' ? 'RED' : 'BLU';
    const colour = match.lastScorer === 'red' ? '#ffd60a' : '#7fb3ff';
    drawCenterText(ctx, 'GOAL!', `${scorer} scores — ${match.scoreRed} : ${match.scoreBlue}`, colour);
  } else if (phase === 'end') {
    drawEndScreen(ctx, match, buttons);
  }
}
