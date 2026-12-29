// Match flow: ends, hammer, turn order and end scoring.
// The hammer is the last stone of the end — the sport's great advantage.
// It passes to the team that did not score; a blank end keeps it where it is.

import { MATCH, TEAMS } from './config.js';
import { distanceToButton, inHouse, makeStone } from './physics.js';

export function createMatch(mode, difficulty) {
  return {
    mode,                 // 'ai' | 'hotseat' | 'practice'
    difficulty,
    end: 1,
    hammer: MATCH.firstHammer,
    scores: [0, 0],
    endScores: [],        // per end: [crimson, gold] or null while playing
    stones: [],
    thrown: [0, 0],       // stones delivered this end, per team
    turnTeam: 1 - MATCH.firstHammer,
    phase: 'aim',         // aim | charging | sliding | endDone | matchDone
    lastShot: null,
    commentary: 'End 1. Crimson to throw — Gold holds the hammer.',
    winner: null,
  };
}

export function startEnd(match) {
  match.stones = [];
  match.thrown = [0, 0];
  match.turnTeam = 1 - match.hammer;
  match.phase = 'aim';
  match.lastShot = null;
  return match;
}

export function stonesLeft(match, team) {
  return MATCH.stonesPerEnd - match.thrown[team];
}

export function endComplete(match) {
  return match.thrown[0] >= MATCH.stonesPerEnd && match.thrown[1] >= MATCH.stonesPerEnd;
}

export function nextStone(match) {
  const team = match.turnTeam;
  const stone = makeStone(team, match.thrown[team] + 1);
  match.stones.push(stone);
  return stone;
}

// Who is counting right now, and how many? The team with the stone closest
// to the button scores one for each of its stones in the house that sits
// closer than the opponent's best.
export function countHouse(stones) {
  const inPlay = stones.filter(inHouse)
    .map((s) => ({ stone: s, dist: distanceToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (inPlay.length === 0) return { team: null, count: 0, counting: [], shotStone: null };
  const team = inPlay[0].stone.team;
  const counting = [];
  for (const entry of inPlay) {
    if (entry.stone.team !== team) break;
    counting.push(entry.stone);
  }
  return { team, count: counting.length, counting, shotStone: inPlay[0].stone };
}

// Close the end: award the count, move the hammer, advance or finish.
export function finishEnd(match) {
  const { team, count } = countHouse(match.stones);
  const line = [0, 0];
  if (team !== null && count > 0) {
    line[team] = count;
    match.scores[team] += count;
    match.hammer = 1 - team;
  }
  match.endScores[match.end - 1] = line;
  const summary = team === null || count === 0
    ? `End ${match.end} blanked — ${TEAMS[match.hammer].name} keeps the hammer.`
    : `${TEAMS[team].name} scores ${count} in end ${match.end}. Hammer to ${TEAMS[match.hammer].name}.`;
  if (match.end >= MATCH.ends) {
    match.phase = 'matchDone';
    match.winner = match.scores[0] === match.scores[1] ? null
      : (match.scores[0] > match.scores[1] ? 0 : 1);
  } else {
    match.phase = 'endDone';
  }
  return { team, count, summary };
}

export function advanceEnd(match) {
  match.end += 1;
  startEnd(match);
  match.commentary = `End ${match.end}. ${TEAMS[match.turnTeam].name} to throw — ` +
    `${TEAMS[match.hammer].name} holds the hammer.`;
  return match;
}

// A one-line read of the house for the side panel.
export function houseReport(match) {
  const { team, count, shotStone } = countHouse(match.stones);
  if (team === null) return 'House is empty. First stone in counts.';
  const dist = Math.round(distanceToButton(shotStone) * 100);
  return `${TEAMS[team].name} counting ${count} — shot stone ${dist} cm from the button.`;
}

export function isHumanTurn(match) {
  if (match.mode === 'hotseat' || match.mode === 'practice') return true;
  return match.turnTeam === 0;
}
