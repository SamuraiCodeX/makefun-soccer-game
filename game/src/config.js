// SUPER SOCCER BLITZ — shared tuning numbers for the whole game.
// Every magic number that shapes how the match feels lives here so the
// physics, the AI and the renderer all agree on the same pitch.
export const CONFIG = {
  canvasWidth: 960,
  canvasHeight: 600,

  // The pitch sits inside the canvas, leaving room for the scoreboard
  // strip at the top and a strip of crowd at the bottom.
  pitchLeft: 40,
  pitchTop: 92,
  pitchWidth: 880,
  pitchHeight: 452,

  goalMouthHeight: 132, // opening in the goal line, centred vertically
  goalDepth: 26, // how far the net sticks out past the goal line

  matchSeconds: 120, // a full match lasts two minutes
  goalCelebrationSeconds: 2.4, // freeze-frame party after a goal

  playerRadius: 13,
  ballRadius: 7,

  walkSpeed: 195, // pixels per second, normal running
  sprintSpeed: 295, // pixels per second while holding Shift
  aiSpeed: 185, // how fast computer players run
  keeperSpeed: 215, // keepers shuffle a little quicker on their line

  staminaMax: 100,
  staminaDrainPerSecond: 34, // sprinting burns this much per second
  staminaRegenPerSecond: 16, // resting (not sprinting) restores this much
  sprintMinStamina: 12, // need at least this much to start a sprint

  ballFriction: 1.05, // ball speed decays by exp(-friction * dt)
  ballStopSpeed: 9, // below this the ball is treated as still
  ballMaxSpeed: 980,

  kickPower: 620, // a full kick from the controlled player
  aiKickPower: 520, // computer players shoot a touch softer
  passPower: 430, // a short pass to a nearby team-mate
  teammateShootRange: 300, // a team-mate shoots from inside this distance to goal, lane permitting
  dribbleDistance: 26, // ball rides this far ahead of its owner

  playerBounce: 0.35, // players push apart softly on contact
  ballPlayerBounce: 0.55, // ball rebounds off a player

  kickCooldownSeconds: 0.35, // one kick per third of a second
};

// Team colours: red attacks to the right, blue attacks to the left.
export const TEAM = {
  RED: 'red',
  BLUE: 'blue',
};

export const TEAM_STYLE = {
  red: {
    shirt: '#e63946',
    shirtDark: '#a82633',
    shorts: '#ffffff',
    sock: '#e63946',
    label: 'RED',
    attackDirection: 1, // red shoots at the right-hand goal
  },
  blue: {
    shirt: '#2a6fd6',
    shirtDark: '#1c4d96',
    shorts: '#ffffff',
    sock: '#2a6fd6',
    label: 'BLU',
    attackDirection: -1, // blue shoots at the left-hand goal
  },
};

// Where each outfield role lines up for a kickoff, as a fraction of the
// pitch measured from the team's own goal line.
export const FORMATION = [
  { role: 'keeper', x: 0.045, y: 0.5 },
  { role: 'defender', x: 0.24, y: 0.24 },
  { role: 'defender', x: 0.24, y: 0.76 },
  { role: 'forward', x: 0.44, y: 0.32 },
  { role: 'forward', x: 0.44, y: 0.68 },
];
