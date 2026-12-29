// House & Hammer — game loop, input, delivery, sweeping and the scoreboard.
// You are Crimson. Aim with the mouse, hold to set the weight, release to
// deliver, then hold again to sweep your stone home.

import { MATCH, SHEET, SHOT_CALLS, TEAMS, powerForStopX } from './config.js';
import {
  anyMoving, deliverStone, makeStone, retireOutStones, simulateShot, stepPhysics, stoneSpeed,
} from './physics.js';
import {
  advanceEnd, countHouse, createMatch, endComplete, finishEnd, houseReport, isHumanTurn, nextStone, startEnd,
} from './match.js';
import { chooseAiShot, describeAiCall } from './ai.js';
import { drawScene, makeView, screenToWorld } from './render.js';
import { stageShot } from './shots.js';
import {
  isMuted, playClack, playRelease, playScore, setMuted, stopSlideSound, unlockAudio, updateSlideSound,
} from './audio.js';

const params = new URLSearchParams(location.search);
let rngState = (Number(params.get('seed')) || 20261228) >>> 0;
function rng() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const view = makeView(canvas);
const $ = (id) => document.getElementById(id);

const state = {
  match: createMatch('ai', 'league'),
  aim: { angle: Math.atan2(-0.8, 33), turn: 1, call: 'draw', preview: [] },
  delivered: null,
  sweeping: false,
  brushTrail: [],
  particles: [],
  time: 0,
  frozen: false,
  paused: false,
  fast: false,
  charging: false,
  chargePower: 0,
  displayPower: 0,
  sweepHeld: false,
  aiTimer: null,
  shotClock: 0,
  hogTime: null,
  endSummary: '',
};
startEnd(state.match);

function currentCall() {
  return SHOT_CALLS.find((c) => c.id === state.aim.call) || SHOT_CALLS[1];
}

function suggestedPower() {
  return powerForStopX(currentCall().stopX);
}

function refreshPreview() {
  const m = state.match;
  if (m.phase !== 'aim' && m.phase !== 'charging') {
    state.aim.preview = [];
    return;
  }
  const power = state.charging ? state.chargePower : suggestedPower();
  const dummy = makeStone(m.turnTeam, 1);
  const { path } = simulateShot(m.stones, state.aim.angle, Math.max(8, power), state.aim.turn, dummy);
  state.aim.preview = path;
}

function weightZone(power) {
  if (power < 58) return 'Guard weight';
  if (power < 72) return 'Draw weight';
  if (power < 82) return 'House / hit weight';
  if (power < 93) return 'Takeout weight';
  return 'Peel weight!';
}

function setCommentary(text) {
  state.match.commentary = text;
  $('commentary').textContent = text;
}

function updateHud() {
  const m = state.match;
  $('end-label').textContent = `END ${m.end} / ${MATCH.ends}`;
  $('hammer-label').textContent = `⚒ Hammer: ${TEAMS[m.hammer].name} (last stone)`;
  const rows = [$('row-crimson'), $('row-gold')];
  rows.forEach((row, team) => {
    const cells = row.querySelectorAll('td');
    for (let e = 0; e < MATCH.ends; e++) {
      const line = m.endScores[e];
      cells[e].textContent = line ? String(line[team]) : '–';
      cells[e].classList.toggle('current-end', e === m.end - 1 && m.phase !== 'matchDone');
    }
    cells[4].textContent = String(m.scores[team]);
    cells[5].textContent = m.hammer === team ? '⚒ HAMMER' : '';
  });
  const human = isHumanTurn(m);
  $('turn-title').textContent = m.phase === 'matchDone'
    ? 'Match complete'
    : m.phase === 'endDone'
      ? `End ${m.end} counted`
      : `${TEAMS[m.turnTeam].name} to throw${m.mode === 'ai' ? (human ? ' — your stone' : ' — rival skip') : ''}`;
  $('commentary').textContent = m.commentary;
  $('house-report').textContent = houseReport(m);
  // Stones remaining as granite pips, spent ones faded.
  $('stone-pips').innerHTML = TEAMS.map((team) => {
    const pips = Array.from({ length: MATCH.stonesPerEnd }, (_, i) =>
      `<span class="pip ${team.id === 0 ? 'crimson' : 'gold'}${i < m.thrown[team.id] ? ' spent' : ''}"></span>`).join('');
    return `<div><span class="pip-label">${team.name}</span>${pips}</div>`;
  }).join('');
  document.querySelectorAll('#calls button').forEach((b) =>
    b.classList.toggle('active', b.dataset.call === state.aim.call));
  $('turn-in').classList.toggle('active', state.aim.turn > 0);
  $('turn-out').classList.toggle('active', state.aim.turn < 0);
  $('weight-tick').style.left = `${suggestedPower()}%`;
  const shown = state.charging ? state.chargePower : state.displayPower;
  $('weight-fill').style.width = `${shown}%`;
  if (m.phase === 'sliding') {
    $('weight-readout').textContent = state.sweeping
      ? 'SWEEPING — longer and straighter! Release to let it curl.'
      : 'Hold mouse / Space / Shift to sweep.';
  } else if (state.charging) {
    $('weight-readout').textContent = `${Math.round(state.chargePower)} · ${weightZone(state.chargePower)} — release to deliver`;
  } else if (m.phase === 'aim') {
    $('weight-readout').textContent =
      `${currentCall().name}: ${currentCall().blurb} Gold tick = suggested weight ${Math.round(suggestedPower())}.`;
  }
}

function showOverlay(title, text, buttonLabel) {
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = text;
  $('overlay-button').textContent = buttonLabel;
  $('overlay').hidden = false;
}

function hideOverlay() {
  $('overlay').hidden = true;
}

function beginTurn() {
  const m = state.match;
  state.delivered = null;
  state.sweeping = false;
  state.displayPower = 0;
  refreshPreview();
  updateHud();
  if (!isHumanTurn(m) && m.phase === 'aim' && !state.frozen) {
    scheduleAi();
  }
}

function scheduleAi() {
  const m = state.match;
  clearTimeout(state.aiTimer);
  state.aiTimer = setTimeout(() => {
    if (state.match !== m || m.phase !== 'aim' || isHumanTurn(m)) return;
    const stone = nextStone(m);
    const shot = chooseAiShot(m, stone, rng);
    state.aim.angle = shot.angle;
    state.aim.turn = shot.turn;
    state.aim.call = shot.call;
    setCommentary(describeAiCall(shot.call, TEAMS[m.turnTeam].name));
    refreshPreview();
    updateHud();
    state.aiTimer = setTimeout(() => {
      if (state.match === m && m.phase === 'aim') {
        launch(stone, shot.angle, shot.power, shot.turn);
      }
    }, state.fast ? 350 : 850);
  }, state.fast ? 300 : 750);
}

function launch(stone, angle, power, turn) {
  const m = state.match;
  deliverStone(stone, angle, power, turn);
  m.thrown[m.turnTeam] += 1;
  m.phase = 'sliding';
  state.delivered = stone;
  state.shotClock = 0;
  state.hogTime = null;
  state.brushTrail = [];
  state.aim.preview = [];
  playRelease();
  updateHud();
}

function humanDeliver() {
  const m = state.match;
  if (m.phase !== 'aim' && m.phase !== 'charging') return;
  if (!isHumanTurn(m)) return;
  const power = Math.max(6, state.chargePower);
  state.charging = false;
  const stone = nextStone(m);
  launch(stone, state.aim.angle, power, state.aim.turn);
}

function describeResult(stone, retired) {
  const m = state.match;
  const { team, count } = countHouse(m.stones);
  const name = TEAMS[stone.team].name;
  if (retired.some((s) => s.id === stone.id && s.hogged)) {
    return `${name} stone ${stone.number} hogged — never crossed the hog line. Removed.`;
  }
  if (stone.state === 'out' || retired.some((s) => s.id === stone.id)) {
    return `${name} stone ${stone.number} through the house and out.`;
  }
  if (stone.touched) {
    return team === null
      ? `${name} clears the house — nobody counting.`
      : `${name} makes contact! ${TEAMS[team].name} now counting ${count}.`;
  }
  const dist = Math.hypot(stone.x - SHEET.teeX, stone.y);
  if (dist < 0.45) return `${name} stone ${stone.number} buried on the button. Shot stone!`;
  if (dist <= SHEET.houseR) return `${name} stone ${stone.number} in the house, ${Math.round(dist * 100)} cm out.`;
  if (stone.x < SHEET.teeX - SHEET.houseR) return `${name} stone ${stone.number} stops as a guard.`;
  return `${name} stone ${stone.number} slides through.`;
}

function settleShot() {
  const m = state.match;
  const stone = state.delivered;
  stopSlideSound();
  for (const s of m.stones) {
    if (s.state === 'sliding') { s.state = 'rest'; s.vx = 0; s.vy = 0; }
  }
  const retired = retireOutStones(m.stones, stone ? stone.id : -1);
  if (stone) {
    const split = state.hogTime ? ` Hog-to-hog ${state.hogTime.toFixed(2)}s.` : '';
    $('last-shot').textContent = describeResult(stone, retired) + split;
    setCommentary(describeResult(stone, retired));
  }
  state.delivered = null;
  state.sweeping = false;
  if (endComplete(m)) {
    const result = finishEnd(m);
    playScore(result.count);
    setCommentary(result.summary);
    updateHud();
    if (!state.frozen) {
      if (m.phase === 'matchDone') {
        const title = m.winner === null ? 'Honours even!' : `${TEAMS[m.winner].name} wins the match!`;
        showOverlay(title,
          `Final score — Crimson ${m.scores[0]}, Gold ${m.scores[1]}. ` +
          (m.winner === 0 && m.mode === 'ai' ? 'The rival skip shakes your hand. Fine curling!' : 'Shake hands and go again?'),
          'New match');
      } else {
        showOverlay(`End ${m.end} — ${result.count ? `${TEAMS[result.team].name} +${result.count}` : 'blanked'}`,
          `${result.summary} Score: Crimson ${m.scores[0]} — Gold ${m.scores[1]}.`,
          `Start end ${m.end + 1}`);
      }
    }
    return;
  }
  m.turnTeam = 1 - m.turnTeam;
  m.phase = 'aim';
  // Keep the player's call and turn; the rival picks its own.
  beginTurn();
}

function spawnChips(x, y, strength) {
  const n = Math.round(4 + strength * 14);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const v = 0.4 + rng() * 1.6 * strength;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      age: 0, size: 1 + rng() * 2.4,
    });
  }
}

let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.paused) return;
  state.time += dt;
  const m = state.match;

  if (state.charging && (m.phase === 'aim' || m.phase === 'charging')) {
    m.phase = 'charging';
    state.chargePower = Math.min(100, state.chargePower + dt * 62);
    refreshPreview();
    updateHud();
  }

  if (m.phase === 'sliding' && !state.frozen) {
    const simDt = dt * (state.fast ? 2.6 : 1);
    state.sweeping = state.sweepHeld && isHumanTurn(m) || (state.sweepHeld && m.mode !== 'ai');
    // The rival sweeps its own stones when they look light.
    if (m.mode === 'ai' && !isHumanTurn(m) && state.delivered) {
      // The rival sweeps late, only to carry a dying stone into the house.
      const s = state.delivered;
      const speed = stoneSpeed(s);
      state.sweeping = speed > 0.8 && speed < 4.2 && s.x < SHEET.teeX - 2 && !s.touched;
    }
    const events = stepPhysics(m.stones, simDt, state.sweeping, state.delivered ? state.delivered.id : -1);
    // A stone past the back line or off the side is out at once; it cannot
    // come back, and nobody waits for it to stop in the boards.
    for (const s of m.stones) {
      if (s.state === 'sliding' && (s.x - SHEET.stoneR > SHEET.backX + 0.6 || Math.abs(s.y) - SHEET.stoneR > SHEET.halfWidth + 0.4)) {
        s.state = 'out';
        s.vx = 0;
        s.vy = 0;
      }
    }
    state.shotClock += simDt;
    if (state.delivered && state.hogTime === null && state.delivered.crossedHog) {
      state.hogTime = state.shotClock;
    }
    for (const ev of events) {
      playClack(ev.strength);
      spawnChips(ev.x, ev.y, ev.strength);
    }
    if (state.delivered && state.sweeping && stoneSpeed(state.delivered) > 0.5) {
      const s = state.delivered;
      const speed = stoneSpeed(s);
      const ux = s.vx / speed;
      const uy = s.vy / speed;
      for (const side of [-1, 1]) {
        state.brushTrail.push({
          x: s.x + ux * 0.55 - uy * side * 0.34,
          y: s.y + uy * 0.55 + ux * side * 0.34,
          age: 0, angle: Math.atan2(uy, ux),
        });
      }
      if (rng() < 0.7) spawnChips(s.x + ux * 0.5, s.y + uy * 0.5, 0.25);
    }
    updateSlideSound(state.delivered ? stoneSpeed(state.delivered) : 0, state.sweeping);
    updateHud();
    if (!anyMoving(m.stones)) settleShot();
  }

  for (const mark of state.brushTrail) mark.age += dt;
  state.brushTrail = state.brushTrail.filter((mark) => mark.age < 5.5);
  for (const chip of state.particles) {
    chip.age += dt;
    chip.x += chip.vx * dt;
    chip.y += chip.vy * dt;
    chip.vx *= 0.92;
    chip.vy *= 0.92;
  }
  state.particles = state.particles.filter((chip) => chip.age < 0.7);

  // Camera: house end while aiming and counting, following the delivered
  // stone down the sheet while it slides.
  let camTarget = 33.5;
  if (m.phase === 'sliding' && state.delivered) {
    camTarget = Math.max(11, Math.min(33.5, state.delivered.x + 2.5));
  }
  if (state.frozen) view.camX = camTarget;
  else view.camX += (camTarget - view.camX) * Math.min(1, dt * 3.2);

  drawScene(ctx, view, state);
}

// ---- Input ---------------------------------------------------------------
function aimFromPointer(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const world = screenToWorld(view, px, py);
  // The mouse names where the line should cross the tee; the skip's broom
  // sits there, so aim by height on the ice, not by distance from the hack.
  const angle = Math.atan2(world.y, SHEET.teeX - SHEET.hackX);
  state.aim.angle = Math.max(-0.062, Math.min(0.062, angle));
  refreshPreview();
}

function pressStart(event) {
  unlockAudio();
  const m = state.match;
  if (m.phase === 'sliding') {
    state.sweepHeld = true;
    return;
  }
  if (m.phase === 'aim' && isHumanTurn(m) && !state.frozen) {
    if (event && event.target === canvas) aimFromPointer(event);
    state.charging = true;
    state.chargePower = 0;
    updateHud();
  }
}

function pressEnd() {
  state.sweepHeld = false;
  if (state.charging) humanDeliver();
}

canvas.addEventListener('pointermove', (event) => {
  if (state.match.phase === 'aim' && isHumanTurn(state.match) && !state.charging) {
    aimFromPointer(event);
  }
});
canvas.addEventListener('pointerdown', pressStart);
window.addEventListener('pointerup', pressEnd);
$('deliver-button').addEventListener('pointerdown', pressStart);
$('deliver-button').addEventListener('pointerup', pressEnd);

document.querySelectorAll('#calls button').forEach((button) => {
  button.addEventListener('click', () => {
    state.aim.call = button.dataset.call;
    refreshPreview();
    updateHud();
  });
});
$('turn-in').addEventListener('click', () => { state.aim.turn = 1; refreshPreview(); updateHud(); });
$('turn-out').addEventListener('click', () => { state.aim.turn = -1; refreshPreview(); updateHud(); });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  unlockAudio();
  if (key === ' ' || key === 'shift') {
    event.preventDefault();
    if (!event.repeat) pressStart(null);
  } else if (key === 'arrowleft' || key === 'a') {
    state.aim.angle = Math.max(-0.062, state.aim.angle - 0.0016);
    refreshPreview();
  } else if (key === 'arrowright' || key === 'd') {
    state.aim.angle = Math.min(0.062, state.aim.angle + 0.0016);
    refreshPreview();
  } else if (key === 'q') {
    state.aim.turn = -1; refreshPreview(); updateHud();
  } else if (key === 'e') {
    state.aim.turn = 1; refreshPreview(); updateHud();
  } else if (key >= '1' && key <= '4') {
    state.aim.call = SHOT_CALLS[Number(key) - 1].id;
    refreshPreview(); updateHud();
  } else if (key === 'f') {
    state.fast = !state.fast;
    setCommentary(state.fast ? 'Fast-forward on — stones fly.' : 'Normal speed.');
  } else if (key === 'p') {
    state.paused = !state.paused;
    setCommentary(state.paused ? 'Paused. Press P to resume.' : 'Resumed.');
  } else if (key === 'm') {
    $('sound-toggle').textContent = `Sound: ${setMuted(!isMuted()) ? 'off' : 'on'}`;
  } else if (key === 'h') {
    $('help-panel').hidden = !$('help-panel').hidden;
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'shift') pressEnd();
});

function newMatch() {
  clearTimeout(state.aiTimer);
  state.match = createMatch($('mode-select').value, $('difficulty-select').value);
  startEnd(state.match);
  state.delivered = null;
  state.brushTrail = [];
  state.particles = [];
  state.frozen = false;
  hideOverlay();
  $('last-shot').textContent = 'No stones thrown yet this end.';
  beginTurn();
}

$('new-match').addEventListener('click', newMatch);
$('mode-select').addEventListener('change', newMatch);
$('difficulty-select').addEventListener('change', newMatch);
$('sound-toggle').addEventListener('click', () => {
  unlockAudio();
  $('sound-toggle').textContent = `Sound: ${setMuted(!isMuted()) ? 'off' : 'on'}`;
});
$('help-toggle').addEventListener('click', () => {
  $('help-panel').hidden = !$('help-panel').hidden;
});
$('overlay-button').addEventListener('click', () => {
  const m = state.match;
  hideOverlay();
  if (m.phase === 'matchDone') {
    newMatch();
  } else if (m.phase === 'endDone') {
    advanceEnd(m);
    $('last-shot').textContent = 'Fresh sheet — no stones thrown yet this end.';
    beginTurn();
  }
});

// ---- Boot ------------------------------------------------------------------
const shot = params.get('shot');
if (shot && stageShot(shot, state)) {
  if (state.endSummary) $('last-shot').textContent = state.endSummary;
  else if (state.lastShotText) $('last-shot').textContent = state.lastShotText;
  refreshPreview();
  updateHud();
} else {
  beginTurn();
}
window.__curling = state;
requestAnimationFrame(frame);
