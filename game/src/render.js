// Top-down rendering of the sheet: pebbled ice, the house, granite stones
// with coloured handles, sweepers with their brushes, the polished brush
// trail, aim preview and ice-chip particles. All procedural — no images.

import { SHEET, TEAMS } from './config.js';
import { countHouse } from './match.js';

// Deterministic pebble speckle so the ice looks the same every frame.
const PEBBLES = [];
{
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 900; i++) {
    PEBBLES.push({ x: rand() * SHEET.length, y: (rand() * 2 - 1) * SHEET.halfWidth, r: 0.5 + rand() * 1.3, a: 0.04 + rand() * 0.1 });
  }
}

// The camera shows about 17 m of sheet at a time — the house end while
// aiming, following the stone while it slides — and a full-sheet strip
// along the bottom always shows where everything sits. A whole 40 m sheet
// at once would shrink the house to a coin.
export function makeView(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const scale = w / 17;
  const sheetH = SHEET.halfWidth * 2 * scale;
  return {
    w, h, scale,
    camX: 33.5,
    top: 50,
    sheetH,
    get left() { return this.w / 2 - this.camX * this.scale; },
    get sheetW() { return SHEET.length * this.scale; },
  };
}

export function worldToScreen(view, x, y) {
  return {
    x: view.left + x * view.scale,
    y: view.top + (y + SHEET.halfWidth) * view.scale,
  };
}

export function screenToWorld(view, px, py) {
  return {
    x: (px - view.left) / view.scale,
    y: (py - view.top) / view.scale - SHEET.halfWidth,
  };
}

export function drawScene(ctx, view, state) {
  const { match, time } = state;
  ctx.clearRect(0, 0, view.w, view.h);
  drawSurround(ctx, view);
  drawIce(ctx, view);
  drawHouse(ctx, view);
  drawLines(ctx, view);
  if (state.brushTrail) drawBrushTrail(ctx, view, state.brushTrail);
  if (state.aim && (match.phase === 'aim' || match.phase === 'charging')) drawAim(ctx, view, state);
  drawStoneTracks(ctx, view, match);
  const counting = countHouse(match.stones).counting;
  for (const stone of match.stones) {
    if (stone.state === 'waiting' || stone.state === 'out') continue;
    drawStone(ctx, view, stone, counting.indexOf(stone), time);
  }
  if (state.delivered && state.delivered.state === 'sliding') {
    drawSweepers(ctx, view, state);
  }
  if (state.particles) drawParticles(ctx, view, state.particles);
  drawMiniSheet(ctx, view, state);
}

// The whole sheet in miniature along the bottom: hack, hog lines, house,
// every stone, and the camera's current window outlined.
function drawMiniSheet(ctx, view, state) {
  const stripY = view.h - 52;
  const stripX = 70;
  const stripW = view.w - 140;
  const stripH = 34;
  const sx = (x) => stripX + (x / SHEET.length) * stripW;
  const sy = (y) => stripY + ((y + SHEET.halfWidth) / (SHEET.halfWidth * 2)) * stripH;
  ctx.fillStyle = 'rgba(8,24,40,.88)';
  roundRect(ctx, stripX - 12, stripY - 14, stripW + 24, stripH + 26, 9);
  ctx.fill();
  ctx.fillStyle = '#dceef8';
  roundRect(ctx, stripX, stripY, stripW, stripH, 5);
  ctx.fill();
  const house = { x: sx(SHEET.teeX), y: sy(0) };
  for (const [r, colour] of [[SHEET.houseR, '#2b6cb0'], [1.22, '#f4f9fc'], [0.61, '#c53030']]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(house.x, house.y, (r / (SHEET.halfWidth * 2)) * stripH, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(197,48,48,.8)';
  ctx.lineWidth = 2;
  for (const x of [SHEET.nearHogX, SHEET.farHogX]) {
    ctx.beginPath();
    ctx.moveTo(sx(x), stripY);
    ctx.lineTo(sx(x), stripY + stripH);
    ctx.stroke();
  }
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(sx(SHEET.hackX) - 2, sy(-0.3), 4, sy(0.3) - sy(-0.3));
  for (const stone of state.match.stones) {
    if (stone.state === 'waiting' || stone.state === 'out') continue;
    ctx.fillStyle = TEAMS[stone.team].handle;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx(stone.x), sy(stone.y), stone === state.delivered ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Camera window.
  const camHalf = view.w / view.scale / 2;
  ctx.strokeStyle = 'rgba(255,215,94,.95)';
  ctx.lineWidth = 2;
  roundRect(ctx, sx(Math.max(0, view.camX - camHalf)), stripY - 3,
    sx(Math.min(SHEET.length, view.camX + camHalf)) - sx(Math.max(0, view.camX - camHalf)), stripH + 6, 5);
  ctx.stroke();
  ctx.fillStyle = '#a9c6dc';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FULL SHEET', stripX - 4, stripY - 4);
  ctx.textAlign = 'right';
  ctx.fillText('HACK → HOUSE', stripX + stripW + 4, stripY - 4);
}

function drawSurround(ctx, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, '#12283d');
  grad.addColorStop(1, '#0a1a2b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  // Crowd in the stands above the far boards.
  for (let i = 0; i < 220; i++) {
    const cx = ((i * 47) % view.w) + Math.sin(i * 12.9) * 3;
    const cy = 6 + ((i * 29) % 20);
    ctx.fillStyle = ['#7fb2d9', '#d9a05b', '#b56576', '#8ecae6', '#e9c46a'][i % 5];
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rink boards with fictional local sponsors, scrolling with the camera.
  const sponsors = ['PEBBLE & PINE', 'GRANITE SUPPLY CO.', 'HOUSE & HAMMER CLUB', 'SWEEP CLEAN LAUNDRY', 'BUTTON BAKERY', 'HOG LINE HARDWARE'];
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  sponsors.forEach((name, i) => {
    const bw = 340;
    const x = view.left + bw * i + 60;
    for (const y of [view.top - 30, view.top + view.sheetH + 8]) {
      ctx.fillStyle = i % 2 ? '#e8eef4' : '#d7e5f0';
      roundRect(ctx, x + 3, y, bw - 6, 22, 4);
      ctx.fill();
      ctx.fillStyle = '#274b66';
      ctx.fillText(name, x + bw / 2, y + 15);
    }
  });
}

function drawIce(ctx, view) {
  const grad = ctx.createLinearGradient(view.left, 0, view.left + view.sheetW, 0);
  grad.addColorStop(0, '#dceef8');
  grad.addColorStop(0.55, '#eef7fc');
  grad.addColorStop(1, '#d9ecf7');
  ctx.fillStyle = grad;
  roundRect(ctx, view.left - 6, view.top - 6, view.sheetW + 12, view.sheetH + 12, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,130,170,.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Pebbled texture.
  for (const p of PEBBLES) {
    const s = worldToScreen(view, p.x, p.y);
    ctx.fillStyle = `rgba(120,170,205,${p.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint skate arcs for character.
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const c = worldToScreen(view, 6 + i * 5.2, (i % 2 ? 1.4 : -1.4));
    ctx.beginPath();
    ctx.arc(c.x, c.y, 26 + i * 4, 0.3, 2.4);
    ctx.stroke();
  }
}

function drawHouse(ctx, view) {
  const c = worldToScreen(view, SHEET.teeX, 0);
  const rings = [
    [SHEET.houseR, '#2b6cb0'],
    [1.22, '#f4f9fc'],
    [0.61, '#c53030'],
    [0.24, '#f4f9fc'],
  ];
  for (const [r, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * view.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,90,.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // The button.
  ctx.fillStyle = '#1a365d';
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(26,54,93,.75)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE HOUSE', c.x, c.y + SHEET.houseR * view.scale + 16);
}

function drawLines(ctx, view) {
  const line = (x, colour, width, label) => {
    const a = worldToScreen(view, x, -SHEET.halfWidth);
    const b = worldToScreen(view, x, SHEET.halfWidth);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (label) {
      ctx.fillStyle = 'rgba(26,54,93,.7)';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, a.x, a.y + 14);
    }
  };
  // Centre line the length of the sheet.
  const a = worldToScreen(view, 0.4, 0);
  const b = worldToScreen(view, SHEET.length - 0.2, 0);
  ctx.strokeStyle = 'rgba(43,108,176,.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  line(SHEET.nearHogX, 'rgba(197,48,48,.75)', 4, 'HOG');
  line(SHEET.farHogX, 'rgba(197,48,48,.9)', 5, 'HOG LINE');
  line(SHEET.teeX, 'rgba(26,54,93,.45)', 2, 'TEE');
  line(SHEET.backX, 'rgba(26,54,93,.65)', 3, 'BACK');
  // The hack: two footholds the thrower pushes from.
  for (const dy of [-0.32, 0.32]) {
    const p = worldToScreen(view, SHEET.hackX - 0.25, dy);
    ctx.fillStyle = '#2d3748';
    roundRect(ctx, p.x - 16, p.y - 5, 32, 10, 5);
    ctx.fill();
  }
  const hack = worldToScreen(view, SHEET.hackX, 0);
  ctx.fillStyle = 'rgba(26,54,93,.7)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', hack.x, hack.y + 34);
}

function drawAim(ctx, view, state) {
  const { aim } = state;
  const from = worldToScreen(view, SHEET.hackX, 0);
  // The skip's broom target where the aim line crosses the tee.
  const targetY = Math.tan(aim.angle) * (SHEET.teeX - SHEET.hackX);
  const target = worldToScreen(view, SHEET.teeX, targetY);
  ctx.strokeStyle = 'rgba(215,38,61,.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Predicted curl path from the real physics.
  if (aim.preview && aim.preview.length > 1) {
    ctx.strokeStyle = 'rgba(26,54,93,.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    aim.preview.forEach((p, i) => {
      const s = worldToScreen(view, p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = aim.preview[aim.preview.length - 1];
    const ghost = worldToScreen(view, end.x, end.y);
    ctx.strokeStyle = 'rgba(26,54,93,.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, SHEET.stoneR * view.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawSkip(ctx, view, targetY, state.match.turnTeam, state.time);
  // Turn indicator: a curved arrow showing which way the stone will bend.
  const bend = worldToScreen(view, SHEET.teeX - 5.2, aim.turn * 1.55);
  ctx.strokeStyle = '#1a365d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(bend.x, bend.y, 15, aim.turn > 0 ? 2.6 : -0.5, aim.turn > 0 ? 5.6 : 2.5, aim.turn < 0);
  ctx.stroke();
  ctx.fillStyle = '#1a365d';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(aim.turn > 0 ? 'IN-TURN ↷' : 'OUT-TURN ↶', bend.x, bend.y + 30);
}

function drawSkip(ctx, view, targetY, team, time) {
  // The skip stands beside the house, broom planted on the aim point.
  const broom = worldToScreen(view, SHEET.teeX, targetY);
  const body = worldToScreen(view, SHEET.teeX + 0.9, targetY + (targetY >= 0 ? 1.15 : -1.15));
  ctx.strokeStyle = '#744210';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(body.x, body.y);
  ctx.lineTo(broom.x, broom.y);
  ctx.stroke();
  ctx.fillStyle = '#dd6b20';
  roundRect(ctx, broom.x - 4, broom.y - 13, 8, 26, 3);
  ctx.fill();
  drawPerson(ctx, body.x, body.y, TEAMS[team].handle, time, 0);
  ctx.fillStyle = 'rgba(26,54,93,.85)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKIP', body.x, body.y + 26);
}

// A top-down curler: team jacket, head, and a hint of shoulders.
function drawPerson(ctx, x, y, colour, time, bobPhase) {
  const bob = Math.sin(time * 6 + bobPhase) * 1.6;
  ctx.fillStyle = 'rgba(20,40,60,.25)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y + bob * 0.3, 15, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 4 + bob * 0.3);
  ctx.lineTo(x + 13, y + 4 + bob * 0.3);
  ctx.stroke();
  ctx.fillStyle = '#f6d7b0';
  ctx.beginPath();
  ctx.arc(x, y - 2 + bob * 0.3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d3748';
  ctx.beginPath();
  ctx.arc(x, y - 3.5 + bob * 0.3, 6, Math.PI, Math.PI * 2);
  ctx.fill();
}

function drawStoneTracks(ctx, view, match) {
  for (const stone of match.stones) {
    if (stone.trail.length < 2 || stone.state === 'out') continue;
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = SHEET.stoneR * view.scale * 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    stone.trail.forEach((p, i) => {
      const s = worldToScreen(view, p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
  }
}

// The brush trail: wide polished streaks with bristle lines, fading behind
// the sweepers. This is the visible signature of sweeping hard.
function drawBrushTrail(ctx, view, trail) {
  for (const mark of trail) {
    const s = worldToScreen(view, mark.x, mark.y);
    const alpha = Math.max(0, 0.72 - mark.age * 0.11);
    if (alpha <= 0) continue;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 17, 8, mark.angle || 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(160,205,235,${alpha + 0.15})`;
    ctx.lineWidth = 1.2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(s.x - 14, s.y + i * 3.4);
      ctx.lineTo(s.x + 14, s.y + i * 3.4);
      ctx.stroke();
    }
  }
}

function drawSweepers(ctx, view, state) {
  const stone = state.delivered;
  const speed = Math.hypot(stone.vx, stone.vy);
  const ux = speed > 0.01 ? stone.vx / speed : 1;
  const uy = speed > 0.01 ? stone.vy / speed : 0;
  const team = TEAMS[stone.team];
  [-1, 1].forEach((side, i) => {
    // Each sweeper runs beside the stone, brush just ahead of it.
    const brushX = stone.x + ux * 0.55 - uy * side * 0.34;
    const brushY = stone.y + uy * 0.55 + ux * side * 0.34;
    const scrub = state.sweeping ? Math.sin(state.time * 22 + i * Math.PI) * 0.16 : 0;
    const brush = worldToScreen(view, brushX + scrub * -uy, brushY + scrub * ux);
    const body = worldToScreen(view,
      stone.x - ux * 0.35 - uy * side * 0.95,
      stone.y - uy * 0.35 + ux * side * 0.95);
    ctx.strokeStyle = '#744210';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(body.x, body.y);
    ctx.lineTo(brush.x, brush.y);
    ctx.stroke();
    ctx.fillStyle = state.sweeping ? '#dd6b20' : '#a0aec0';
    roundRect(ctx, brush.x - 5, brush.y - 15, 10, 30, 4);
    ctx.fill();
    drawPerson(ctx, body.x, body.y, team.handle, state.time, i * 2.1);
  });
  if (state.sweeping) {
    const p = worldToScreen(view, stone.x, stone.y);
    ctx.fillStyle = '#c53030';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SWEEP! SWEEP!', p.x, p.y - 34);
  }
}

function drawStone(ctx, view, stone, countingRank, time) {
  const p = worldToScreen(view, stone.x, stone.y);
  const r = SHEET.stoneR * view.scale;
  const team = TEAMS[stone.team];
  if (countingRank >= 0) {
    const pulse = 1 + Math.sin(time * 4) * 0.06;
    ctx.strokeStyle = team.glow;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.35 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow, granite body, speckles, coloured handle and gooseneck.
  ctx.fillStyle = 'rgba(20,40,60,.3)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 5, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.2, p.x, p.y, r);
  body.addColorStop(0, '#9fb3c8');
  body.addColorStop(0.65, '#64798f');
  body.addColorStop(1, '#3d4f63');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,35,50,.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  for (let i = 0; i < 7; i++) {
    const a = stone.id * 1.7 + i * 0.9;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * r * 0.68, p.y + Math.sin(a) * r * 0.68, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(stone.handleAngle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -r * 0.12, -r * 0.5, r * 0.24, r * 0.55, 3);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -r * 0.52, -r * 0.62, r * 1.04, r * 0.34, r * 0.17);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#1a202c';
  ctx.font = `900 ${Math.max(10, r * 0.52)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(stone.number), p.x, p.y + r * 0.55);
  if (countingRank >= 0) {
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(p.x + r * 0.95, p.y - r * 0.95, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.fillText(String(countingRank + 1), p.x + r * 0.95, p.y - r * 0.95 + 4);
  }
}

function drawParticles(ctx, view, particles) {
  for (const chip of particles) {
    const p = worldToScreen(view, chip.x, chip.y);
    ctx.fillStyle = `rgba(240,250,255,${Math.max(0, 0.95 - chip.age * 1.6)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, chip.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
