// The rival skip. It does not cheat: it searches real deliveries through
// the same physics the player slides on, scores the house each one leaves,
// and picks the best — then throws it with human wobble scaled by difficulty.
// Candidate families mirror a skip's calls: draw, guard, freeze, takeout,
// and the hit-and-roll that hides behind cover.

import { DIFFICULTIES, SHEET, powerForStopX } from './config.js';
import { countHouse } from './match.js';
import { distanceToButton, inHouse, simulateShot } from './physics.js';

// Value of a finished position from `team`'s side: the count dominates,
// then shot-stone proximity, guards in front, and stones buried in the house.
export function evaluatePosition(stones, team) {
  const { team: counting, count } = countHouse(stones);
  let value = 0;
  if (counting === team) value += count * 10;
  else if (counting !== null) value -= count * 10;
  for (const s of stones) {
    if (s.state !== 'rest') continue;
    const mine = s.team === team ? 1 : -1;
    if (inHouse(s)) {
      value += mine * Math.max(0, 2.6 - distanceToButton(s)) * 1.6;
    } else if (s.x > SHEET.farHogX && s.x < SHEET.teeX - SHEET.houseR && Math.abs(s.y) < 1.1) {
      value += mine * 0.9; // a guard on the centre line
    }
  }
  return value;
}

function angleTo(x, y) {
  return Math.atan2(y, x - SHEET.hackX);
}

// Build the candidate deliveries worth simulating for this house.
function candidateShots(match, team) {
  const rest = match.stones.filter((s) => s.state === 'rest');
  const { shotStone } = countHouse(match.stones);
  const targets = [];
  // Draws: button, and either side of it to curl around cover.
  for (const dy of [0, -0.55, 0.55, -1.0, 1.0]) {
    targets.push({ call: 'draw', x: SHEET.teeX, y: dy, stopX: SHEET.teeX + 0.1 });
  }
  // Guards: centre and corner.
  for (const dy of [0, -0.8, 0.8]) {
    targets.push({ call: 'guard', x: 33.1, y: dy, stopX: 33.1 });
  }
  if (shotStone && shotStone.team !== team) {
    // Takeout: through the shot stone; freeze: stop touching it.
    targets.push({ call: 'takeout', x: shotStone.x, y: shotStone.y, stopX: 40.5 });
    targets.push({ call: 'takeout', x: shotStone.x, y: shotStone.y + 0.18, stopX: 39.6 });
    targets.push({ call: 'takeout', x: shotStone.x, y: shotStone.y - 0.18, stopX: 39.6 });
    targets.push({ call: 'freeze', x: shotStone.x - 0.58, y: shotStone.y, stopX: shotStone.x - 0.58 });
  }
  // Clear any opponent stone sitting in the house, not just the shot stone.
  for (const s of rest) {
    if (s.team !== team && inHouse(s)) {
      targets.push({ call: 'takeout', x: s.x, y: s.y, stopX: 40.2 });
    }
  }
  return targets;
}

export function chooseAiShot(match, delivered, rng) {
  const team = match.turnTeam;
  const level = DIFFICULTIES[match.difficulty] || DIFFICULTIES.league;
  const candidates = [];
  for (const target of candidateShots(match, team)) {
    for (const turn of [1, -1]) {
      // Aim wide of the target so the curl brings the stone back onto it.
      for (const aimOffset of [0.55, 0.8, 1.05]) {
        const aimY = target.y - turn * aimOffset;
        const basePower = powerForStopX(target.stopX);
        for (const dPower of [-2.5, 0, 2.5]) {
          candidates.push({
            call: target.call,
            angle: angleTo(target.x, aimY),
            power: Math.min(100, Math.max(5, basePower + dPower)),
            turn,
          });
        }
      }
    }
  }
  // Score every candidate, but cap the search so a slow machine stays snappy:
  // stride through the list when it outgrows the difficulty's budget.
  const stride = Math.max(1, Math.floor(candidates.length / level.candidates));
  let best = null;
  for (let i = 0; i < candidates.length; i += stride) {
    const c = candidates[i];
    const { stones } = simulateShot(match.stones, c.angle, c.power, c.turn, delivered);
    let value = evaluatePosition(stones, team);
    // Skip's strategy on top of raw position: protect a lead with guards,
    // and with the hammer early, keep the house open rather than filling it.
    const { team: counting } = countHouse(match.stones);
    const thrownTotal = match.thrown[0] + match.thrown[1];
    if (c.call === 'guard' && counting === team) value += 1.4;
    if (c.call === 'guard' && match.hammer === team && thrownTotal < 4) value += 1.1;
    if (c.call === 'freeze' && counting !== null && counting !== team) value += 0.7;
    if (c.call === 'draw' && counting === null) value += 0.5;
    if (!best || value > best.value) best = { ...c, value };
  }
  // Human wobble: the skip calls the right shot, the arm is not perfect.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  best.angle += gauss() * level.aimNoise;
  best.power = Math.min(100, Math.max(5, best.power + gauss() * level.weightNoise));
  return best;
}

export function describeAiCall(call, teamName) {
  const lines = {
    draw: `${teamName} calls the draw — button weight.`,
    guard: `${teamName} puts up a guard.`,
    freeze: `${teamName} calls the freeze, right onto your stone.`,
    takeout: `${teamName} calls the takeout — peel weight!`,
  };
  return lines[call] || `${teamName} steps into the hack.`;
}
