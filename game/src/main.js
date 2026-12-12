// PAPERWAKE — sail a paper boat through five flooded archive mazes.
// Collect the moon seals to unchain the red sluice gate, ink the parchment
// chart as you go, mind the lantern oil, and stay ahead of the ink eel
// that hunts along the wake you leave behind you.
import { DIRS, findPath, key, openNeighbours } from './maze.js';
import { CHARTS, buildChart, chartPercent, chartScore, createRun, formatTime, revealAround, sealsHeld } from './state.js';
import { boardGeometry, drawBoard, drawChart } from './render.js';
import { attachInput } from './input.js';
import { isMuted, setMuted, sounds } from './audio.js';

const board = document.getElementById('board');
const chartCanvas = document.getElementById('chart');
const boardCtx = board.getContext('2d');
const chartCtx = chartCanvas.getContext('2d');
const el = (id) => document.getElementById(id);
const hud = {
  level: el('hud-level'), time: el('hud-time'), moves: el('hud-moves'),
  seals: el('hud-seals'), oil: el('oil-fill'), score: el('hud-score'),
  chartPct: el('chart-pct'), objective: el('objective'),
  banner: el('banner'), bannerTitle: el('banner-title'),
  bannerText: el('banner-text'), bannerButton: el('banner-button'),
  toast: el('toast'),
};

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261212;
const run = createRun(seed);
let course = []; // queued cells from a click-to-sail course
let toastUntil = 0;
let eelWarnedAt = 0;
let lastFrame = performance.now();

function toast(text, ms = 2600) {
  hud.toast.textContent = text;
  hud.toast.classList.remove('hidden');
  toastUntil = performance.now() + ms;
}

function showBanner(title, text, button) {
  hud.bannerTitle.textContent = title;
  hud.bannerText.textContent = text;
  hud.bannerButton.textContent = button;
  hud.banner.classList.remove('hidden');
}
function hideBanner() { hud.banner.classList.add('hidden'); }

function startChart(index) {
  run.chartIndex = index;
  run.level = buildChart(run, index);
  course = [];
  revealAround(run.level);
  run.level.wake.push({ x: run.level.boat.x, y: run.level.boat.y });
  hud.objective.textContent =
    `${CHARTS[index].name}: collect ${CHARTS[index].seals} moon seals, then reach the red sluice gate.`;
}

function startRun() {
  run.score = 0;
  run.totalTime = 0;
  run.totalMoves = 0;
  startChart(0);
  run.phase = 'sailing';
  hideBanner();
  toast('Chart I — follow the lantern light. The chart inks itself as you sail.', 3400);
}

function splashAt(cellX, cellY, count, colour) {
  const g = boardGeometry(run.level, board.width, board.height);
  for (let i = 0; i < count; i++) {
    run.level.splash.push({
      x: g.ox + (cellX + 0.5) * g.cell + (Math.random() - 0.5) * g.cell * 0.7,
      y: g.oy + (cellY + 0.5) * g.cell + (Math.random() - 0.5) * g.cell * 0.7,
      r: 1.5 + Math.random() * 2.6,
      life: 0.9,
      colour,
    });
  }
}

function dirByName(name) { return DIRS.find((d) => d.name === name); }

function eelStep() {
  const level = run.level;
  const eel = level.eel;
  if (!eel || !eel.awake) return;
  const path = findPath(level.maze, eel.x, eel.y, level.boat.x, level.boat.y);
  if (path && path.length) {
    eel.x = path[0].x;
    eel.y = path[0].y;
  }
  const gap = Math.abs(eel.x - level.boat.x) + Math.abs(eel.y - level.boat.y);
  if (gap <= 4 && performance.now() - eelWarnedAt > 5000) {
    eelWarnedAt = performance.now();
    sounds.eelNear();
    toast('Something is reading your wake… the ink eel is close.', 2200);
  }
  if (eel.x === level.boat.x && eel.y === level.boat.y) eelCatch();
}

function eelCatch() {
  const level = run.level;
  level.catches += 1;
  level.oil = Math.max(1, level.oil - 18);
  level.time += 10;
  level.shake = 14;
  sounds.caught();
  splashAt(level.boat.x, level.boat.y, 26);
  toast('The eel bites the hull! −18 oil, +10s. It slips back to the gate.', 3200);
  level.eel.x = level.gate.x;
  level.eel.y = level.gate.y;
  level.eel.px = level.gate.x;
  level.eel.py = level.gate.y;
  course = [];
}

function checkCellEvents(fromCurrent) {
  const level = run.level;
  const { boat } = level;
  for (const seal of level.seals) {
    if (!seal.taken && seal.x === boat.x && seal.y === boat.y) {
      seal.taken = true;
      sounds.seal();
      splashAt(boat.x, boat.y, 18);
      if (level.eel && !level.eel.awake) {
        level.eel.awake = true;
        toast(`Moon seal ${sealsHeld(level)}/${level.seals.length}. The ink eel wakes at the gate!`, 3400);
      } else {
        toast(`Moon seal ${sealsHeld(level)}/${level.seals.length} aboard.`, 2400);
      }
      if (sealsHeld(level) === level.seals.length && !level.gateOpen) {
        level.gateOpen = true;
        level.gateKnown = true;
        sounds.gateOpen();
        toast('Every seal aboard — the sluice gate unchains. Sail for the EXIT!', 3800);
      }
    }
  }
  for (const flask of level.flasks) {
    if (!flask.taken && flask.x === boat.x && flask.y === boat.y) {
      flask.taken = true;
      level.oil = Math.min(100, level.oil + 32);
      sounds.flask();
      toast('Oil flask! Lantern +32.', 2000);
    }
  }
  const current = level.currents.find((c) => c.x === boat.x && c.y === boat.y);
  if (current && !fromCurrent) {
    const cell = level.maze.at(boat.x, boat.y);
    const dir = DIRS.find((d) => d.dx === current.dx && d.dy === current.dy);
    if (!cell.walls[dir.wall]) {
      boat.x += current.dx;
      boat.y += current.dy;
      boat.facing = dir.name;
      level.wake.push({ x: boat.x, y: boat.y });
      revealAround(level);
      sounds.current();
      splashAt(boat.x, boat.y, 12);
      toast('A current takes the boat — one free cell!', 1800);
      checkCellEvents(true);
      return;
    }
  }
  if (boat.x === level.gate.x && boat.y === level.gate.y) {
    if (level.gateOpen) finishChart();
    else toast(`The gate is chained. ${level.seals.length - sealsHeld(level)} moon seal(s) still out in the dark.`, 3000);
  }
  if (level.eel && level.eel.awake && level.eel.x === boat.x && level.eel.y === boat.y) eelCatch();
}

// One cell of sailing. Returns true when the boat actually moved.
function sailStep(dirName, hurrying) {
  const level = run.level;
  if (run.phase !== 'sailing') return false;
  const dir = dirByName(dirName);
  const boat = level.boat;
  boat.facing = dirName;
  const cell = level.maze.at(boat.x, boat.y);
  if (cell.walls[dir.wall]) {
    level.shake = Math.max(level.shake, 5);
    sounds.bump();
    return false;
  }
  boat.x += dir.dx;
  boat.y += dir.dy;
  level.moves += 1;
  run.totalMoves += 1;
  level.oil -= hurrying ? 0.62 : 0.34;
  level.wake.push({ x: boat.x, y: boat.y });
  if (level.wake.length > 240) level.wake.shift();
  revealAround(level);
  sounds.sail();
  splashAt(boat.x, boat.y, 3);
  const here = level.maze.at(boat.x, boat.y);
  if (here.walls.filter(Boolean).length === 3 && !(boat.x === level.gate.x && boat.y === level.gate.y)) {
    toast('Dead water. The chart remembers, even if the boat regrets it.', 1900);
  }
  checkCellEvents(false);
  if (run.phase !== 'sailing') return true;
  if (level.eel && level.spec.eelEvery && level.moves % level.spec.eelEvery === 0) eelStep();
  if (level.oil <= 0) strandBoat();
  return true;
}

function strandBoat() {
  run.phase = 'stranded';
  sounds.stranded();
  showBanner('THE LANTERN DIES',
    'Out of oil, the paper boat drifts in the dark and the chart stays unfinished.\n' +
    'Flasks hide in dead ends, pings and hurrying burn oil, and the eel takes its share.',
    'Relight and retry this chart');
}

function finishChart() {
  const level = run.level;
  const gained = chartScore(level);
  run.score += gained;
  run.totalTime += level.time;
  sounds.win();
  splashAt(level.gate.x, level.gate.y, 40);
  if (run.chartIndex >= CHARTS.length - 1) {
    run.phase = 'won';
    showBanner('THE ARCHIVE, CHARTED',
      `All five flooded charts sailed.\nTotal time ${formatTime(run.totalTime)} · ${run.totalMoves} moves · score ${run.score}\n` +
      'The paper boat dries its hull on the last page, and the eel keeps the dark.',
      'Sail the whole archive again');
  } else {
    run.phase = 'chart-done';
    showBanner('CHART COMPLETE',
      `${level.spec.name} inked ${chartPercent(level)}% in ${formatTime(level.time)} with ${level.moves} moves.\n` +
      `+${gained} points (score ${run.score}). Next water is darker, and the eel is quicker.`,
      'Next chart');
  }
}

function lanternPing() {
  const level = run.level;
  if (run.phase !== 'sailing') return;
  if (level.oil < 7) { toast('Too little oil to ping. Find a flask.', 2200); return; }
  level.oil -= 6;
  level.pings += 1;
  level.pingRing = { x: level.boat.x, y: level.boat.y, at: performance.now() };
  for (let y = 0; y < level.maze.rows; y++) {
    for (let x = 0; x < level.maze.cols; x++) {
      if (Math.hypot(x - level.boat.x, y - level.boat.y) <= 6.5) level.pinged.add(key(x, y));
    }
  }
  // The ping answers the two questions that matter: where are the seals,
  // and where is the way out? Both get inked on the chart.
  for (const seal of level.seals) if (!seal.taken) level.pinged.add(key(seal.x, seal.y));
  level.pinged.add(key(level.gate.x, level.gate.y));
  level.gateKnown = true;
  sounds.ping();
  toast('Ping! Seals and the EXIT are inked on your chart (−6 oil).', 2600);
}

// Click-to-sail only follows water the chart already knows: no autopilot
// through the unknown, the exploring is still yours.
function courseTo(tx, ty) {
  const level = run.level;
  const prev = new Map([[key(level.boat.x, level.boat.y), null]]);
  const queue = [{ x: level.boat.x, y: level.boat.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(level.maze, cur.x, cur.y)) {
      const k = key(n.x, n.y);
      if (prev.has(k) || !level.explored.has(k)) continue;
      prev.set(k, cur);
      queue.push(n);
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const path = [];
  let node = { x: tx, y: ty };
  while (node && !(node.x === level.boat.x && node.y === level.boat.y)) {
    path.unshift(node);
    node = prev.get(key(node.x, node.y));
  }
  return path;
}

const input = attachInput(board, {
  onDirection(dir) {
    if (run.phase === 'sailing') { course = []; sailStep(dir, input.isSprinting()); }
  },
  onPing: lanternPing,
  onRestart() {
    if (run.phase === 'sailing' || run.phase === 'paused' || run.phase === 'stranded') {
      startChart(run.chartIndex);
      run.phase = 'sailing';
      hideBanner();
      toast('Chart restarted. Fresh oil, blank parchment.', 2200);
    }
  },
  onPause() {
    if (run.phase === 'sailing') {
      run.phase = 'paused';
      showBanner('BECALMED', 'Paused. The eel, politely, also waits.', 'Keep sailing');
    } else if (run.phase === 'paused') {
      run.phase = 'sailing';
      hideBanner();
    }
  },
  onMute() {
    setMuted(!isMuted());
    el('btn-sound').textContent = isMuted() ? 'Sound off' : 'Sound on';
    toast(isMuted() ? 'Sound off.' : 'Sound on.', 1400);
  },
  onConfirm() { confirmBanner(); },
  onCanvasClick(px, py) {
    if (run.phase !== 'sailing') return;
    const level = run.level;
    const g = boardGeometry(level, board.width, board.height);
    const cx = Math.floor((px - g.ox) / g.cell);
    const cy = Math.floor((py - g.oy) / g.cell);
    if (cx < 0 || cy < 0 || cx >= level.maze.cols || cy >= level.maze.rows) { lanternPing(); return; }
    const adjacent = Math.abs(cx - level.boat.x) + Math.abs(cy - level.boat.y) === 1;
    if (adjacent) {
      const dir = DIRS.find((d) => level.boat.x + d.dx === cx && level.boat.y + d.dy === cy);
      course = [];
      sailStep(dir.name, false);
      return;
    }
    if (level.explored.has(key(cx, cy))) {
      const path = courseTo(cx, cy);
      if (path && path.length) {
        course = path;
        toast(`Course set — ${path.length} cells of charted water.`, 1800);
        return;
      }
    }
    lanternPing();
  },
});

function confirmBanner() {
  if (run.phase === 'title' || run.phase === 'won') startRun();
  else if (run.phase === 'chart-done') {
    startChart(run.chartIndex + 1);
    run.phase = 'sailing';
    hideBanner();
    toast(`${CHARTS[run.chartIndex].name} — darker water, quicker eel.`, 2800);
  } else if (run.phase === 'paused') {
    run.phase = 'sailing';
    hideBanner();
  } else if (run.phase === 'stranded') {
    startChart(run.chartIndex);
    run.phase = 'sailing';
    hideBanner();
  }
}
hud.bannerButton.addEventListener('click', confirmBanner);
el('btn-ping').addEventListener('click', lanternPing);
el('btn-restart').addEventListener('click', () => {
  startChart(run.chartIndex);
  run.phase = 'sailing';
  hideBanner();
});
el('btn-pause').addEventListener('click', () => {
  if (run.phase === 'sailing') { run.phase = 'paused'; showBanner('BECALMED', 'Paused. The eel, politely, also waits.', 'Keep sailing'); }
  else if (run.phase === 'paused') { run.phase = 'sailing'; hideBanner(); }
});
el('btn-sound').addEventListener('click', () => {
  setMuted(!isMuted());
  el('btn-sound').textContent = isMuted() ? 'Sound off' : 'Sound on';
});

function updateHud() {
  const level = run.level;
  hud.level.textContent = `${run.chartIndex + 1} / ${CHARTS.length}`;
  hud.time.textContent = formatTime(level.time);
  hud.moves.textContent = String(level.moves);
  hud.seals.textContent = `${sealsHeld(level)} / ${level.seals.length}`;
  hud.oil.style.width = `${Math.max(0, Math.min(100, level.oil))}%`;
  hud.oil.style.background = level.oil < 25
    ? 'linear-gradient(90deg,#c22e22,#e63b2e)'
    : 'linear-gradient(90deg,#e07b2e,#f0b93e)';
  hud.score.textContent = String(run.score);
  hud.chartPct.textContent = `${chartPercent(level)}% inked`;
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const level = run.level;
  if (run.phase === 'sailing') {
    level.time += dt;
    // smooth hull: the boat glides to its cell, held keys chain steps
    const boat = level.boat;
    const speed = input.isSprinting() ? 10 : 6.2;
    const dx = boat.x - boat.px;
    const dy = boat.y - boat.py;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001) {
      const step = Math.min(dist, speed * dt);
      boat.px += (dx / dist) * step;
      boat.py += (dy / dist) * step;
    } else if (course.length) {
      const next = course.shift();
      const dir = DIRS.find((d) => boat.x + d.dx === next.x && boat.y + d.dy === next.y);
      if (dir) sailStep(dir.name, false); else course = [];
    } else {
      const held = input.heldDirection();
      if (held) sailStep(held, input.isSprinting());
    }
    if (level.eel) {
      const eel = level.eel;
      eel.px += (eel.x - eel.px) * Math.min(1, dt * 5);
      eel.py += (eel.y - eel.py) * Math.min(1, dt * 5);
    }
  }
  level.shake = Math.max(0, level.shake - dt * 42);
  level.splash = level.splash.filter((p) => (p.life -= dt * 1.4) > 0);
  if (toastUntil && now > toastUntil) { hud.toast.classList.add('hidden'); toastUntil = 0; }
  drawBoard(boardCtx, level, board.width, board.height, now);
  drawChart(chartCtx, level, chartCanvas.width, chartCanvas.height);
  updateHud();
  requestAnimationFrame(frame);
}

// --- screenshot staging (?shot=cover|eel|gate|win): real game states,
// reached by sailing the actual rules along real routes, then frozen. ---
// Route that respects currents: stepping onto a current cell ends one
// cell further on, so a plain shortest path can loop forever against one.
function sailPath(tx, ty) {
  const level = run.level;
  const start = { x: level.boat.x, y: level.boat.y };
  const prev = new Map([[key(start.x, start.y), null]]);
  const queue = [start];
  const landing = (x, y) => {
    const current = level.currents.find((c) => c.x === x && c.y === y);
    if (!current) return { x, y };
    const dir = DIRS.find((d) => d.dx === current.dx && d.dy === current.dy);
    if (level.maze.at(x, y).walls[dir.wall]) return { x, y };
    return { x: x + current.dx, y: y + current.dy };
  };
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(level.maze, cur.x, cur.y)) {
      const land = landing(n.x, n.y);
      // stepping on the target counts even if a current would carry past it
      const node = (n.x === tx && n.y === ty) ? n : land;
      const k = key(node.x, node.y);
      if (prev.has(k)) continue;
      prev.set(k, { from: cur, dir: n.dir.name });
      queue.push(node);
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const dirs = [];
  let node = { x: tx, y: ty };
  while (!(node.x === start.x && node.y === start.y)) {
    const step = prev.get(key(node.x, node.y));
    if (!step) return null;
    dirs.unshift(step.dir);
    node = step.from;
  }
  return dirs;
}

function sailRouteTo(tx, ty, stopShort = 0) {
  const level = run.level;
  for (let guard = 0; guard < 600 && run.phase === 'sailing'; guard++) {
    const dirs = sailPath(tx, ty);
    if (!dirs || dirs.length <= stopShort) break;
    if (!sailStep(dirs[0], false)) break;
    level.boat.px = level.boat.x;
    level.boat.py = level.boat.y;
    if (level.eel) { level.eel.px = level.eel.x; level.eel.py = level.eel.y; }
  }
}

function stageShot(name) {
  setMuted(true);
  if (name === 'cover') {
    startChart(1);
    run.phase = 'sailing';
    const level = run.level;
    sailRouteTo(level.seals[0].x, level.seals[0].y, 52);
    lanternPing();
    level.time = 41.7;
    level.oil = 74;
    toast('Ping! Moon seals and the EXIT are inked on your chart.', 60000);
  } else if (name === 'eel') {
    startChart(2);
    run.phase = 'sailing';
    const level = run.level;
    sailRouteTo(level.seals[0].x, level.seals[0].y);
    sailRouteTo(level.seals[1].x, level.seals[1].y, 3);
    lanternPing();
    level.time = 83.6;
    level.oil = 54;
    if (level.eel) {
      const behind = level.wake[Math.max(0, level.wake.length - 4)];
      level.eel.awake = true;
      level.eel.x = behind.x; level.eel.y = behind.y;
      level.eel.px = behind.x; level.eel.py = behind.y;
    }
    toast('Something is reading your wake… the ink eel is close.', 60000);
  } else if (name === 'gate') {
    startChart(0);
    run.phase = 'sailing';
    const level = run.level;
    for (const seal of [...level.seals]) sailRouteTo(seal.x, seal.y);
    sailRouteTo(level.gate.x, level.gate.y, 2);
    level.time = 62.8;
    level.oil = 63;
    toast('Every seal aboard — the sluice gate unchains. Sail for the EXIT!', 60000);
  } else if (name === 'win') {
    startChart(4);
    run.phase = 'sailing';
    const level = run.level;
    for (const seal of [...level.seals]) sailRouteTo(seal.x, seal.y);
    sailRouteTo(level.gate.x, level.gate.y, 3);
    lanternPing();
    level.time = 214.4;
    level.oil = 38;
    run.score = 5210;
    toast('The Last Flood — one gate between the boat and dry paper.', 60000);
  }
  hideBanner();
}

startChart(0);
if (params.get('shot')) {
  stageShot(params.get('shot'));
} else {
  run.phase = 'title';
  showBanner('PAPERWAKE',
    'A paper boat, a lantern, five flooded archive mazes.\n' +
    'Collect the brass moon seals to unchain the red sluice gate. Your parchment chart only inks water you have sailed — and the ink eel hunts along your wake.\n' +
    'WASD / arrows to sail · Space to ping · click charted water to set a course.',
    'Set sail');
}
requestAnimationFrame(frame);
