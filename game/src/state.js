// Run state for PAPERWAKE: the five charts, what a level contains, and
// every rule that changes score, oil or position. Rendering reads this;
// input asks it to move. Nothing here touches the DOM.
import { generateMaze, placeOnDeadEnds, distancesFrom, key, makeRng, openNeighbours, DIRS } from './maze.js';

// Directed reachability with currents applied: stepping onto a current
// ends one cell further on, so a current in a chokepoint could seal off
// a whole reach of water. Currents are only placed where every seal,
// flask and the gate stay reachable, and the gate stays reachable back.
function directedReachable(maze, currents, from) {
  const landing = (x, y) => {
    const current = currents.find((c) => c.x === x && c.y === y);
    if (!current) return { x, y };
    const dir = DIRS.find((d) => d.dx === current.dx && d.dy === current.dy);
    return maze.at(x, y).walls[dir.wall] ? { x, y } : { x: x + current.dx, y: y + current.dy };
  };
  const seen = new Set([key(from.x, from.y)]);
  const queued = new Set([key(from.x, from.y)]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    for (const n of openNeighbours(maze, queue[head].x, queue[head].y)) {
      const land = landing(n.x, n.y);
      seen.add(key(n.x, n.y)); // sailed through, even if carried onward
      const k = key(land.x, land.y);
      seen.add(k);
      if (!queued.has(k)) { queued.add(k); queue.push(land); }
    }
  }
  return seen;
}

function currentsKeepChartSailable(maze, currents, start, gate, targets) {
  const fromStart = directedReachable(maze, currents, start);
  if (!targets.every((t) => fromStart.has(key(t.x, t.y)))) return false;
  return targets.every((t) => directedReachable(maze, currents, t).has(key(gate.x, gate.y)));
}

export const CHARTS = [
  { name: 'I. The Reading Room', cols: 15, rows: 11, seals: 2, fog: 4.0, braid: 0.35, eelEvery: 0, currents: 3, oil: 100 },
  { name: 'II. Stacks at Low Tide', cols: 19, rows: 13, seals: 3, fog: 3.7, braid: 0.3, eelEvery: 3, currents: 5, oil: 100 },
  { name: 'III. The Drowned Index', cols: 23, rows: 15, seals: 3, fog: 3.4, braid: 0.26, eelEvery: 3, currents: 7, oil: 95 },
  { name: 'IV. Marginalia Deep', cols: 27, rows: 17, seals: 4, fog: 3.1, braid: 0.22, eelEvery: 2, currents: 9, oil: 95 },
  { name: 'V. The Last Flood', cols: 31, rows: 19, seals: 5, fog: 2.9, braid: 0.18, eelEvery: 2, currents: 11, oil: 90 },
];

export function createRun(seed) {
  return {
    seed,
    chartIndex: 0,
    score: 0,
    totalTime: 0,
    totalMoves: 0,
    phase: 'title', // title | sailing | paused | chart-done | won | stranded
    level: null,
  };
}

// Build one chart: boat starts bottom-left, the red sluice gate sits on the
// farthest reachable cell, seals hide in dead ends, currents point along
// open water, oil flasks wait where a detour can save a run.
export function buildChart(run, chartIndex) {
  const spec = CHARTS[chartIndex];
  const seed = run.seed + chartIndex * 7919;
  const maze = generateMaze(spec.cols, spec.rows, seed, spec.braid);
  const start = { x: 0, y: spec.rows - 1 };
  const dist = distancesFrom(maze, start.x, start.y);
  let gate = { x: spec.cols - 1, y: 0 };
  let best = -1;
  for (const cell of maze.cells) {
    const d = dist[cell.y * spec.cols + cell.x];
    if (d > best) { best = d; gate = { x: cell.x, y: cell.y }; }
  }
  const seals = placeOnDeadEnds(maze, spec.seals, seed + 11, [start, gate])
    .map((p) => ({ ...p, taken: false }));
  const flasks = placeOnDeadEnds(maze, 3, seed + 23, [start, gate, ...seals])
    .map((p) => ({ ...p, taken: false }));

  const rng = makeRng(seed + 37);
  const currents = [];
  const busy = new Set([start, gate, ...seals, ...flasks].map((p) => key(p.x, p.y)));
  let guard = 0;
  while (currents.length < spec.currents && guard++ < 400) {
    const cell = maze.cells[Math.floor(rng() * maze.cells.length)];
    if (busy.has(key(cell.x, cell.y))) continue;
    const open = DIRS.filter((d) => !cell.walls[d.wall]);
    if (open.length < 2) continue;
    const dir = open[Math.floor(rng() * open.length)];
    const candidate = { x: cell.x, y: cell.y, dx: dir.dx, dy: dir.dy };
    if (!currentsKeepChartSailable(maze, [...currents, candidate], start, gate, [...seals, ...flasks, gate])) continue;
    currents.push(candidate);
    busy.add(key(cell.x, cell.y));
  }

  return {
    spec,
    maze,
    start,
    gate,
    gateOpen: false,
    seals,
    flasks,
    currents,
    boat: { x: start.x, y: start.y, px: start.x, py: start.y, facing: 'east' },
    eel: spec.eelEvery ? { x: gate.x, y: gate.y, px: gate.x, py: gate.y, awake: false } : null,
    explored: new Set(),
    wake: [], // the inked trail, oldest first — the eel reads this
    pinged: new Set(), // cells a lantern ping has revealed on the chart
    gateKnown: false,
    time: 0,
    moves: 0,
    oil: spec.oil,
    pings: 0,
    catches: 0,
    message: '',
    messageUntil: 0,
    shake: 0,
    pingRing: null,
    splash: [],
  };
}

export function sealsHeld(level) {
  return level.seals.filter((s) => s.taken).length;
}

// Reveal everything inside the lantern radius: this is what inks the chart.
export function revealAround(level) {
  const { boat, spec, maze } = level;
  // The chart inks a little inside the lantern's reach: you can glimpse
  // water you have not yet earned a line on the parchment for.
  const inkRadius = spec.fog - 0.85;
  const r = Math.ceil(inkRadius);
  for (let y = boat.y - r; y <= boat.y + r; y++) {
    for (let x = boat.x - r; x <= boat.x + r; x++) {
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      const d = Math.hypot(x - boat.x, y - boat.y);
      if (d <= inkRadius) level.explored.add(key(x, y));
    }
  }
  if (level.explored.has(key(level.gate.x, level.gate.y))) level.gateKnown = true;
}

export function chartPercent(level) {
  return Math.round((level.explored.size / (level.maze.cols * level.maze.rows)) * 100);
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

// Score a finished chart: seals and speed pay, pings and eel-bites cost.
export function chartScore(level) {
  const par = level.maze.cols * level.maze.rows;
  const speed = Math.max(0, Math.round(par * 2.2 - level.time * 4 - level.moves * 2));
  return 400 + sealsHeld(level) * 150 + speed - level.pings * 25 - level.catches * 120;
}
