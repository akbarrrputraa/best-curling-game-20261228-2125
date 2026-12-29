// Stone physics: sliding, curling, sweeping and stone-on-stone collisions.
// One integrator serves the live game, the aim preview and the AI's search,
// so what the preview promises is what the ice delivers.

import { ICE, SHEET, powerToSpeed } from './config.js';

let nextStoneId = 1;

export function makeStone(team, number) {
  return {
    id: nextStoneId++,
    team,
    number,
    x: SHEET.hackX,
    y: 0,
    vx: 0,
    vy: 0,
    turn: 1,          // +1 curls toward +y, -1 toward -y
    handleAngle: 0,   // visual rotation of the handle
    spin: 0,
    state: 'waiting', // waiting | sliding | rest | out
    touched: false,   // has this delivered stone hit another?
    crossedHog: false,
    trail: [],        // recent positions, for the polished-ice track
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function stoneSpeed(s) {
  return Math.hypot(s.vx, s.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.state === 'sliding' && stoneSpeed(s) > ICE.stopSpeed);
}

// Release a stone from the hack. `angle` is radians from the centre line,
// `power` 0..100, `turn` +1 / -1.
export function deliverStone(stone, angle, power, turn) {
  const v = powerToSpeed(power);
  stone.x = SHEET.hackX;
  stone.y = 0;
  stone.vx = Math.cos(angle) * v;
  stone.vy = Math.sin(angle) * v;
  stone.turn = turn;
  stone.spin = turn * 0.55;
  stone.state = 'sliding';
  stone.touched = false;
  stone.crossedHog = false;
  stone.trail = [];
  return stone;
}

// Advance every sliding stone by dt seconds. `sweeping` is true while the
// brushes are down on the delivered stone. Returns collision events
// ({x, y, strength}) so the caller can play clacks and spray ice chips.
export function stepPhysics(stones, dt, sweeping, deliveredId) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (s.state !== 'sliding') continue;
      const speed = stoneSpeed(s);
      if (speed <= ICE.stopSpeed) {
        s.vx = 0; s.vy = 0; s.state = 'rest';
        continue;
      }
      const swept = sweeping && s.id === deliveredId;
      const friction = swept ? ICE.sweepFriction : ICE.friction;
      // Curl: sideways acceleration perpendicular to travel, in the turn
      // direction, strongest as the stone slows (the late bend).
      const curlScale = (swept ? ICE.sweepCurlScale : 1) *
        Math.min(1, Math.max(0.12, 1.15 - speed / 6.5));
      const curl = ICE.curlAccel * curlScale * s.turn;
      const px = -s.vy / speed;
      const py = s.vx / speed;
      s.vx += px * curl * h;
      s.vy += py * curl * h;
      // Friction opposes travel.
      const drag = Math.min(speed, friction * h);
      s.vx -= (s.vx / speed) * drag;
      s.vy -= (s.vy / speed) * drag;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.handleAngle += s.spin * h * Math.min(1, speed);
      if (s.x > SHEET.farHogX) s.crossedHog = true;
    }
    resolveCollisions(stones, events);
  }
  for (const s of stones) {
    if (s.state === 'sliding') {
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 90) s.trail.shift();
    }
  }
  return events;
}

// Equal-mass elastic collisions with a little tangential grip, so a hit
// stone picks up the shooter's line and a touch of its turn.
function resolveCollisions(stones, events) {
  const minDist = SHEET.stoneR * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.state === 'out' || a.state === 'waiting') continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.state === 'out' || b.state === 'waiting') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      // Separate the overlap so stones never interpenetrate.
      const push = (minDist - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const closing = rvx * nx + rvy * ny;
      if (closing >= 0) continue;
      const impulse = -(1 + ICE.restitution) * closing / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // Tangential grip: a whisper of the shooter's spin changes hands.
      const grip = 0.06;
      const tx = -ny;
      const ty = nx;
      const tangent = rvx * tx + rvy * ty;
      a.vx += tangent * grip * tx; a.vy += tangent * grip * ty;
      b.vx -= tangent * grip * tx; b.vy -= tangent * grip * ty;
      for (const s of [a, b]) {
        if (s.state === 'rest' && stoneSpeed(s) > ICE.stopSpeed) s.state = 'sliding';
        s.touched = true;
      }
      b.turn = a.turn;
      b.spin = a.spin * 0.7;
      events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: Math.min(1, -closing / 4) });
    }
  }
}

// Stones that finish out of bounds leave the sheet: past the back line,
// off the side, or a delivery that never crossed the hog line untouched.
export function retireOutStones(stones, deliveredId) {
  const retired = [];
  for (const s of stones) {
    if (s.state !== 'rest') continue;
    const pastBack = s.x - SHEET.stoneR > SHEET.backX;
    const offSide = Math.abs(s.y) - SHEET.stoneR > SHEET.halfWidth;
    const hogged = s.id === deliveredId && !s.crossedHog && !s.touched;
    if (pastBack || offSide || hogged) {
      s.state = 'out';
      s.hogged = hogged;
      retired.push(s);
    }
  }
  return retired;
}

// Run a whole delivery forward on clones; used by the aim preview and AI.
export function simulateShot(stones, angle, power, turn, delivered) {
  const sim = cloneStones(stones.filter((s) => s.state === 'rest'));
  const shot = { ...delivered, trail: [] };
  deliverStone(shot, angle, power, turn);
  sim.push(shot);
  const path = [{ x: shot.x, y: shot.y }];
  let t = 0;
  while (anyMoving(sim) && t < 30) {
    stepPhysics(sim, 1 / 60, false, shot.id);
    t += 1 / 60;
    if (path.length === 0 || Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 0.7) {
      path.push({ x: shot.x, y: shot.y });
    }
  }
  for (const s of sim) if (s.state === 'sliding') s.state = 'rest';
  retireOutStones(sim, shot.id);
  return { stones: sim, shot, path, seconds: t };
}

export function distanceToButton(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return s.state === 'rest' && distanceToButton(s) <= SHEET.houseR + SHEET.stoneR;
}
