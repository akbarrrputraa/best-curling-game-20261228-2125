// House & Hammer — sheet geometry, teams, shot calls and tuning constants.
// World units are metres. The sheet runs left (hack) to right (house).

export const SHEET = {
  length: 40,          // x: 0 .. 40
  halfWidth: 2.375,    // y: -2.375 .. 2.375 (a real sheet is 4.75 m wide)
  hackX: 3.0,          // where every stone is delivered from
  nearHogX: 9.0,
  farHogX: 30.6,       // a delivered stone must cross this line
  teeX: 36.0,          // centre of the house (the button)
  backX: 37.95,        // stones fully past this line are out
  houseR: 1.83,        // 12-foot ring radius
  stoneR: 0.29,        // a touch oversized so stones read from above
};

export const TEAMS = [
  { id: 0, name: 'Crimson', short: 'CRI', handle: '#d7263d', handleDark: '#8f1424', glow: 'rgba(215,38,61,.55)' },
  { id: 1, name: 'Gold', short: 'GLD', handle: '#f2b705', handleDark: '#9a7300', glow: 'rgba(242,183,5,.55)' },
];

export const MATCH = {
  ends: 4,
  stonesPerEnd: 6,     // six stones a side keeps an end brisk and tactical
  firstHammer: 1,      // Gold holds the hammer in end 1; Crimson throws first
};

// Delivery weight: power 0..100 maps to release speed. Friction is a plain
// deceleration; curl is a sideways acceleration that grows as the stone
// slows, which is how a real stone bends late. Sweeping polishes the ice:
// less friction, less curl, a longer and straighter stone.
export const ICE = {
  minSpeed: 4.0,
  maxSpeed: 14.5,
  friction: 1.83,        // m/s^2 — brisk arcade ice, a draw slides ~6 s
  sweepFriction: 1.42,   // while the brushes are down — worth a few metres
  curlAccel: 0.17,       // peak sideways acceleration, m/s^2
  sweepCurlScale: 0.42,  // sweeping straightens the line
  restitution: 0.92,     // stone-on-stone bounce
  stopSpeed: 0.045,      // below this a stone is at rest
};

// The four calls a skip makes. `stopX` is where the stone should finish,
// `weight` is the suggested power tick on the meter, and `blurb` is the
// one-line brief shown beside the buttons.
export const SHOT_CALLS = [
  { id: 'guard', name: 'Guard', key: '1', stopX: 33.1, weight: 62, blurb: 'Park it in front of the house and hide behind it.' },
  { id: 'draw', name: 'Draw', key: '2', stopX: 36.0, weight: 67, blurb: 'Slide it onto the button. Pure touch.' },
  { id: 'freeze', name: 'Freeze', key: '3', stopX: 35.4, weight: 65, blurb: 'Nestle against their shot stone. Hard to move.' },
  { id: 'takeout', name: 'Takeout', key: '4', stopX: 39.5, weight: 84, blurb: 'Hit it hard and clear the house. Peel weight!' },
];

export const DIFFICULTIES = {
  club: { name: 'Club night', aimNoise: 0.011, weightNoise: 4.2, candidates: 90 },
  league: { name: 'League', aimNoise: 0.006, weightNoise: 2.4, candidates: 220 },
  skip: { name: 'The Skip', aimNoise: 0.0028, weightNoise: 1.2, candidates: 420 },
};

export function powerToSpeed(power) {
  return ICE.minSpeed + (ICE.maxSpeed - ICE.minSpeed) * (power / 100);
}

// Release speed whose stone, unswept and uncurled, stops at stopX.
export function speedForStopX(stopX) {
  const dist = Math.max(0.5, stopX - SHEET.hackX);
  return Math.sqrt(2 * ICE.friction * dist);
}

export function powerForStopX(stopX) {
  const v = speedForStopX(stopX);
  return ((v - ICE.minSpeed) / (ICE.maxSpeed - ICE.minSpeed)) * 100;
}
