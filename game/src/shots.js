// Screenshot scenes behind ?shot=cover|aim|sweep|score. Each stages a real
// match state with the game's own stones and rules — the same sheet, house,
// sweepers and scoreboard a player sees mid-match — then freezes the ice so
// the render is deterministic. Nothing here is drawn specially for the shot.

import { makeStone } from './physics.js';

function place(state, team, number, x, y, handleAngle) {
  const stone = makeStone(team, number);
  stone.x = x;
  stone.y = y;
  stone.state = 'rest';
  stone.handleAngle = handleAngle || 0;
  state.match.stones.push(stone);
  return stone;
}

function brushTrailBehind(state, x, y, length) {
  state.brushTrail = [];
  for (let i = 0; i < length; i++) {
    const t = i / length;
    state.brushTrail.push({
      x: x - t * 7.5,
      y: y + Math.sin(t * 5.2) * 0.34 + (i % 2 ? 0.3 : -0.3),
      age: t * 2.6,
      angle: Math.sin(t * 5.2) * 0.25,
    });
  }
}

function slidingStone(state, team, number, x, y, vx, vy) {
  const stone = place(state, team, number, x, y, 0.7);
  stone.state = 'sliding';
  stone.vx = vx;
  stone.vy = vy;
  stone.turn = vy >= 0 ? 1 : -1;
  stone.crossedHog = x > 30.6;
  state.delivered = stone;
  state.sweeping = true;
  state.match.phase = 'sliding';
  brushTrailBehind(state, x - 0.4, y, 26);
  return stone;
}

// Cover: end 3, Crimson counting two, the sixth Crimson stone on its way
// with both sweepers down and the brush trail polished behind it.
function stageCover(state) {
  const m = state.match;
  m.end = 3;
  m.scores = [4, 3];
  m.endScores = [[2, 0], [0, 3]];
  m.hammer = 1;
  m.thrown = [6, 5];
  m.turnTeam = 0;
  place(state, 0, 1, 35.82, 0.28, 0.4);    // shot stone, near the button
  place(state, 0, 3, 36.55, -0.72, 2.1);   // second counter
  place(state, 1, 2, 36.95, 0.85, 1.2);    // Gold's best, third
  place(state, 1, 4, 35.15, -1.25, 2.8);
  place(state, 0, 2, 33.05, -0.15, 0.9);   // centre guard
  place(state, 1, 1, 33.7, 0.95, 1.9);     // corner guard
  place(state, 1, 5, 37.35, -0.35, 0.2);
  place(state, 0, 5, 34.6, 1.35, 2.4);
  slidingStone(state, 0, 6, 31.6, -0.55, 3.4, 0.28);
  m.commentary = 'End 3 — Crimson counting 2, last Crimson stone sweeping hard for the button!';
  state.lastShotText = 'Gold stone 5 sits third. Crimson sweeping for a third counter.';
}

// Aim: the skip's broom on the ice, curl preview bending around the guard,
// weight meter at draw weight.
function stageAim(state) {
  const m = state.match;
  m.end = 2;
  m.scores = [2, 0];
  m.endScores = [[2, 0]];
  m.hammer = 1;
  m.thrown = [3, 3];
  m.turnTeam = 0;
  place(state, 1, 1, 35.9, 0.35, 1.1);
  place(state, 1, 3, 36.7, -0.6, 2.2);
  place(state, 0, 2, 36.25, 1.05, 0.5);
  place(state, 1, 2, 33.2, 0.1, 1.7);      // the guard to curl around
  place(state, 0, 1, 34.55, 1.45, 2.9);
  place(state, 0, 3, 37.2, 0.55, 0.1);
  m.phase = 'aim';
  state.aim.angle = Math.atan2(-1.08, 33);
  state.aim.turn = 1;
  state.aim.call = 'draw';
  state.displayPower = 69;
  m.commentary = 'End 2 — draw around the guard, in-turn, button weight.';
  state.lastShotText = 'Gold counting 2 behind the centre guard. Curl it in.';
}

// Sweep: final end, tied, Gold's takeout stone a metre from Crimson's shot
// stone with the brushes down.
function stageSweep(state) {
  const m = state.match;
  m.end = 4;
  m.scores = [5, 5];
  m.endScores = [[2, 0], [0, 3], [3, 0]];
  m.hammer = 0;
  m.thrown = [5, 6];
  m.turnTeam = 1;
  place(state, 0, 4, 35.95, 0.12, 0.3);    // Crimson shot stone
  place(state, 0, 2, 36.6, -0.85, 1.8);
  place(state, 1, 3, 36.85, 0.9, 2.6);
  place(state, 1, 1, 33.15, 0.55, 1.4);
  place(state, 0, 1, 33.6, -0.75, 0.8);
  place(state, 1, 5, 35.2, 1.5, 2.0);
  slidingStone(state, 1, 6, 34.35, 0.32, 4.6, -0.12);
  m.commentary = 'Final end, tied 5–5 — Gold sweeping the takeout, Crimson holds the hammer!';
  state.lastShotText = 'Crimson counting 2. Gold must clear the shot stone.';
}

// Score: end 3 just counted, Crimson's three counters ringed and badged.
function stageScore(state) {
  const m = state.match;
  m.end = 3;
  m.scores = [5, 2];
  m.endScores = [[2, 0], [0, 2], [3, 0]];
  m.hammer = 1;
  m.thrown = [6, 6];
  m.turnTeam = 1;
  place(state, 0, 6, 35.95, 0.1, 0.6);
  place(state, 0, 4, 36.5, -0.62, 1.5);
  place(state, 0, 2, 35.45, 0.85, 2.7);
  place(state, 1, 5, 37.15, 0.75, 1.0);
  place(state, 1, 3, 34.9, -1.35, 2.3);
  place(state, 0, 1, 33.1, 0.2, 0.2);
  place(state, 1, 1, 33.75, -0.9, 1.9);
  place(state, 1, 6, 37.55, -0.5, 0.9);
  m.phase = 'endDone';
  m.commentary = 'Crimson scores 3 in end 3. Hammer to Gold.';
  state.endSummary = 'Crimson scores 3 — counting stones ringed 1, 2, 3.';
}

const SCENES = { cover: stageCover, aim: stageAim, sweep: stageSweep, score: stageScore };

export function stageShot(name, state) {
  const scene = SCENES[name];
  if (!scene) return false;
  state.match.stones = [];
  state.brushTrail = [];
  state.particles = [];
  state.delivered = null;
  state.sweeping = false;
  state.frozen = true;
  scene(state);
  return true;
}
