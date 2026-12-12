// Maze generation for PAPERWAKE: seeded recursive-backtracker channels,
// braided loops so a wrong turn is a choice rather than a dead sentence,
// plus BFS helpers the eel, the click-to-sail helm and the chart all share.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function key(x, y) { return x + ',' + y; }

// A cell is {x, y, walls:[N,E,S,W]}. Channels are carved between cells;
// a standing wall is a reed bank the boat cannot cross.
export function generateMaze(cols, rows, seed, braidChance) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, cell: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.cell && !o.cell.visited);
    if (!options.length) { stack.pop(); continue; }
    const pick = options[Math.floor(rng() * options.length)];
    cur.walls[pick.d.wall] = false;
    pick.cell.walls[pick.d.opposite] = false;
    pick.cell.visited = true;
    stack.push(pick.cell);
  }
  // Braid: knock through some dead-end banks to make loops. Loops are what
  // let you shake the eel, and what make a current worth riding.
  for (const cell of cells) {
    const standing = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    const open = 4 - cell.walls.filter(Boolean).length;
    if (open === 1 && standing.length && rng() < braidChance) {
      const d = standing[Math.floor(rng() * standing.length)];
      cell.walls[d.wall] = false;
      at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
    }
  }
  for (const cell of cells) delete cell.visited;
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  const out = [];
  for (const d of DIRS) {
    if (!cell.walls[d.wall]) out.push({ x: x + d.dx, y: y + d.dy, dir: d });
  }
  return out;
}

// Breadth-first distances from one cell; -1 where water never reaches.
export function distancesFrom(maze, sx, sy) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = n.y * maze.cols + n.x;
      if (dist[i] === -1) { dist[i] = dist[cur.y * maze.cols + cur.x] + 1; queue.push(n); }
    }
  }
  return dist;
}

// Shortest open-water route as a list of cells (start excluded), or null.
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const k = key(n.x, n.y);
      if (prev.has(k)) continue;
      prev.set(k, cur);
      if (n.x === tx && n.y === ty) {
        const path = [];
        let node = { x: tx, y: ty };
        while (node && !(node.x === sx && node.y === sy)) {
          path.unshift(node);
          node = prev.get(key(node.x, node.y));
        }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => c.walls.filter(Boolean).length === 3);
}

// Scatter items on far dead ends first (seals should reward exploring),
// falling back to any distant cell. Deterministic for a given seed.
export function placeOnDeadEnds(maze, count, seed, avoid) {
  const rng = makeRng(seed);
  const dist = distancesFrom(maze, 0, maze.rows - 1);
  const taken = new Set(avoid.map((p) => key(p.x, p.y)));
  const rank = (c) => dist[c.y * maze.cols + c.x] + rng() * 6;
  const pool = deadEnds(maze)
    .filter((c) => !taken.has(key(c.x, c.y)))
    .sort((a, b) => rank(b) - rank(a));
  const rest = maze.cells
    .filter((c) => !taken.has(key(c.x, c.y)) && dist[c.y * maze.cols + c.x] > 8)
    .sort((a, b) => rank(b) - rank(a));
  const chosen = [];
  for (const cell of [...pool, ...rest]) {
    if (chosen.length >= count) break;
    if (chosen.some((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) < 4)) continue;
    chosen.push({ x: cell.x, y: cell.y });
    taken.add(key(cell.x, cell.y));
  }
  return chosen;
}
