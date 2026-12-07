// SUPER SOCCER BLITZ — the wiring: game loop, keyboard and mouse input,
// the title / play / goal / end state machine, WebAudio bleeps, goal
// particles, and the ?shot= states the screenshots are taken from.
import { CONFIG } from './config.js';
import { MATCH_PHASE, createMatch, distance, formatClock, nearestPlayer, startMatch, stepGoalCelebration, stepMatch } from './physics.js';
import { computeAiControls, shootAim } from './ai.js';
import { drawFrame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const BUTTONS = {
  start: { x: 380, y: 470, w: 200, h: 56 },
  again: { x: 380, y: 400, w: 200, h: 56 },
};

const match = createMatch();
let particles = [];
let excitement = 0; // crowd energy, 1 right after a goal, fading out
let time = 0;
let lastTimestamp = 0;
let kickQueued = false;
let audio = null; // WebAudio context, created on the first user gesture

// ---- sound: tiny synthesised bleeps, no audio files -----------------------

function ensureAudio() {
  if (audio) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audio = new AudioContextClass();
  } catch {
    audio = null;
  }
}

function beep(frequency, seconds, kind, volume, when = 0) {
  if (!audio) return;
  const start = audio.currentTime + when;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = kind;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

function noiseBurst(seconds, volume) {
  if (!audio) return;
  const length = Math.floor(audio.sampleRate * seconds);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const gain = audio.createGain();
  gain.gain.value = volume;
  source.connect(gain);
  gain.connect(audio.destination);
  source.start();
}

function playKick() {
  beep(150, 0.12, 'sine', 0.25);
  noiseBurst(0.08, 0.12);
}

function playWhistle(long = false) {
  beep(2200, long ? 0.7 : 0.18, 'square', 0.08);
  if (long) {
    beep(2200, 0.4, 'square', 0.08, 0.8);
    beep(2200, 0.9, 'square', 0.08, 1.3);
  }
}

function playGoalCheer() {
  noiseBurst(0.9, 0.3);
  beep(523, 0.18, 'triangle', 0.2);
  beep(659, 0.18, 'triangle', 0.2, 0.15);
  beep(784, 0.3, 'triangle', 0.22, 0.3);
  beep(1047, 0.45, 'triangle', 0.2, 0.45);
}

// ---- goal particles ------------------------------------------------------

function burstGoalParticles(team) {
  const colours = team === 'red'
    ? ['#ffd60a', '#ff5d6c', '#ffffff', '#ff9f1c']
    : ['#7fb3ff', '#ffd60a', '#ffffff', '#4cc9f0'];
  const cx = team === 'red'
    ? CONFIG.pitchLeft + CONFIG.pitchWidth
    : CONFIG.pitchLeft;
  const cy = CONFIG.pitchTop + CONFIG.pitchHeight / 2;
  for (let i = 0; i < 90; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 320;
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: 2 + Math.random() * 4,
      colour: colours[i % colours.length],
      life: 0.9 + Math.random() * 0.9,
      maxLife: 1.8,
    });
  }
  excitement = 1;
}

function stepParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  excitement = Math.max(0, excitement - dt * 0.35);
}

// ---- input ---------------------------------------------------------------

const keys = new Set();

function readMoveInput() {
  let mx = 0;
  let my = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
  return { mx, my };
}

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  ensureAudio();
  keys.add(event.code);
  if (event.code === 'Space') kickQueued = true;
  if (event.code === 'Enter' && match.phase === MATCH_PHASE.TITLE) {
    beginMatch();
  }
  if (event.code === 'KeyR' && (match.phase === MATCH_PHASE.END || match.phase === MATCH_PHASE.TITLE)) {
    beginMatch();
  }
  if (event.code === 'KeyR' && match.phase === MATCH_PHASE.PLAY) {
    beginMatch();
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
});

function insideButton(point, button) {
  return (
    point.x >= button.x &&
    point.x <= button.x + button.w &&
    point.y >= button.y &&
    point.y <= button.y + button.h
  );
}

canvas.addEventListener('click', (event) => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const point = {
    x: ((event.clientX - rect.left) / rect.width) * CONFIG.canvasWidth,
    y: ((event.clientY - rect.top) / rect.height) * CONFIG.canvasHeight,
  };
  if (match.phase === MATCH_PHASE.TITLE && insideButton(point, BUTTONS.start)) beginMatch();
  if (match.phase === MATCH_PHASE.END && insideButton(point, BUTTONS.again)) beginMatch();
});

// ---- state machine -------------------------------------------------------

function beginMatch() {
  startMatch(match);
  particles = [];
  excitement = 0;
  kickQueued = false;
  playWhistle(false);
  announce('Kick off! Red versus Blue, two minutes on the clock.');
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function humanKickAim(player) {
  // Near the opponent's box, bend the shot toward the far corner;
  // further out, shoot straight at the goal; otherwise kick where the
  // player is facing (a pass upfield).
  const ball = match.ball;
  const goalX = player.team === 'red'
    ? CONFIG.pitchLeft + CONFIG.pitchWidth
    : CONFIG.pitchLeft;
  const distToGoal = Math.abs(goalX - ball.x);
  if (distToGoal < 300) return shootAim(match, player);
  if (distToGoal < 520) return { mx: goalX > ball.x ? 1 : -1, my: (CONFIG.pitchTop + CONFIG.pitchHeight / 2 - ball.y) / 200 };
  return { mx: player.faceX, my: player.faceY };
}

function update(dt) {
  time += dt;
  if (match.phase === MATCH_PHASE.PLAY) {
    const move = readMoveInput();
    const controlled = match.players.find((p) => p.id === match.controlledId);
    const human = {
      mx: move.mx,
      my: move.my,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      kick: false,
    };
    if (kickQueued && controlled) {
      const aim = humanKickAim(controlled);
      controlled.faceX = aim.mx;
      controlled.faceY = aim.my;
      const len = Math.hypot(aim.mx, aim.my) || 1;
      controlled.faceX = aim.mx / len;
      controlled.faceY = aim.my / len;
      human.kick = true;
      kickQueued = false;
      const ball = match.ball;
      if (distance(controlled, ball) < CONFIG.playerRadius + CONFIG.ballRadius + 14) playKick();
    } else {
      kickQueued = false;
    }
    const event = stepMatch(match, human, computeAiControls(match), dt);
    if (event && event.type === 'goal') {
      burstGoalParticles(event.team);
      playGoalCheer();
      announce(`${event.team === 'red' ? 'Red' : 'Blue'} scores! ${match.scoreRed} - ${match.scoreBlue}`);
    } else if (event && event.type === 'fulltime') {
      playWhistle(true);
      announce(`Full time: Red ${match.scoreRed}, Blue ${match.scoreBlue}.`);
    }
  } else if (match.phase === MATCH_PHASE.GOAL) {
    if (stepGoalCelebration(match, dt)) {
      announce(`Kick off. Red ${match.scoreRed}, Blue ${match.scoreBlue}.`);
    }
  }
  stepParticles(dt);
}

function frame(timestamp) {
  const dt = Math.min(0.05, lastTimestamp ? (timestamp - lastTimestamp) / 1000 : 0.016);
  lastTimestamp = timestamp;
  update(dt);
  drawFrame(ctx, match, {
    time,
    excitement,
    particles,
    buttons: BUTTONS,
    phase: match.phase,
  });
  requestAnimationFrame(frame);
}

// ---- ?shot= states, for screenshots only ---------------------------------
// ?shot=title  — the title screen over a live pitch
// ?shot=play   — mid-match, red on the ball, 1-0, 1:07 left
// ?shot=goal   — the GOAL! celebration, red 2-0
// ?shot=end    — the full-time screen, red 2-1
// With no parameter the game opens on the title screen as normal.
function applyShotParam() {
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (!shot) return;
  if (shot === 'title') {
    match.phase = MATCH_PHASE.TITLE;
    return;
  }
  if (shot === 'play') {
    startMatch(match);
    match.scoreRed = 1;
    match.scoreBlue = 0;
    match.timeLeft = 67;
    // Red forward on the ball, halfway up the pitch, blue pressing.
    const red = nearestPlayer(match, 'red', CONFIG.pitchLeft + 520, CONFIG.pitchTop + 300, true);
    if (red) {
      red.x = CONFIG.pitchLeft + 520;
      red.y = CONFIG.pitchTop + 300;
    }
    match.ball.x = CONFIG.pitchLeft + 545;
    match.ball.y = CONFIG.pitchTop + 300;
    match.ball.vx = 60;
    match.ball.vy = 0;
    const blue = nearestPlayer(match, 'blue', match.ball.x, match.ball.y, true);
    if (blue) {
      blue.x = match.ball.x + 70;
      blue.y = match.ball.y - 40;
    }
    return;
  }
  if (shot === 'goal') {
    startMatch(match);
    match.scoreRed = 2;
    match.scoreBlue = 0;
    match.timeLeft = 41;
    match.phase = MATCH_PHASE.GOAL;
    match.goalTimer = 2.0;
    match.lastScorer = 'red';
    match.ball.x = CONFIG.pitchLeft + CONFIG.pitchWidth + 12;
    match.ball.y = CONFIG.pitchTop + CONFIG.pitchHeight / 2;
    burstGoalParticles('red');
    return;
  }
  if (shot === 'end') {
    startMatch(match);
    match.scoreRed = 2;
    match.scoreBlue = 1;
    match.timeLeft = 0;
    match.phase = MATCH_PHASE.END;
  }
}

applyShotParam();
announce('Super Soccer Blitz. Press Enter or click Kick Off to start.');
requestAnimationFrame(frame);

// Keep the clock honest in the document title for screen readers.
setInterval(() => {
  if (match.phase === MATCH_PHASE.PLAY) {
    document.title = `SUPER SOCCER BLITZ — RED ${match.scoreRed} : ${match.scoreBlue} BLU — ${formatClock(match.timeLeft)}`;
  }
}, 1000);
