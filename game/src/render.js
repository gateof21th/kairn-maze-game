// Canvas rendering for PAPERWAKE: flooded channels between reed banks,
// a lantern-lit paper boat, brass moon seals, the red sluice gate, and
// the parchment chart that inks in only where the boat has sailed.
import { key } from './maze.js';
import { sealsHeld, chartPercent } from './state.js';

export function boardGeometry(level, width, height) {
  const pad = 26;
  const cell = Math.floor(Math.min((width - pad * 2) / level.maze.cols, (height - pad * 2) / level.maze.rows));
  const w = cell * level.maze.cols;
  const h = cell * level.maze.rows;
  return { cell, ox: (width - w) / 2, oy: (height - h) / 2, w, h };
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function visibility(level, x, y) {
  const d = Math.hypot(x - level.boat.x, y - level.boat.y);
  if (d <= level.spec.fog) return 1; // lantern light
  if (level.explored.has(key(x, y))) return 0.62; // remembered water
  if (level.pinged.has(key(x, y))) return 0.45; // pinged, never sailed
  return 0.16; // moonlit silhouette: banks read, detail does not
}

function drawWater(ctx, level, g, now) {
  const { maze } = level;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const v = visibility(level, x, y);
      const px = g.ox + x * g.cell;
      const py = g.oy + y * g.cell;
      const shimmer = 0.5 + 0.5 * Math.sin(now / 900 + hash2(x, y) * 6.28);
      const light = 7 + v * 34 + shimmer * 4 * v;
      ctx.fillStyle = `hsl(${188 + hash2(y, x) * 14} 62% ${light}%)`;
      ctx.fillRect(px, py, g.cell + 1, g.cell + 1);
      if (v > 0.5 && hash2(x * 3, y * 7) > 0.82) {
        // a lily pad drifting in remembered water
        ctx.fillStyle = 'rgba(46,139,87,0.85)';
        ctx.beginPath();
        ctx.arc(px + g.cell * (0.3 + hash2(x, y) * 0.4), py + g.cell * 0.62, g.cell * 0.16, 0.4, 5.6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,183,197,0.9)';
        ctx.beginPath();
        ctx.arc(px + g.cell * 0.5, py + g.cell * 0.55, Math.max(1.6, g.cell * 0.05), 0, 6.29);
        ctx.fill();
      }
    }
  }
}

function drawBanks(ctx, level, g) {
  const { maze } = level;
  const thick = Math.max(4, g.cell * 0.22);
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const cell = maze.at(x, y);
      const v = visibility(level, x, y);
      const px = g.ox + x * g.cell;
      const py = g.oy + y * g.cell;
      const segments = [
        cell.walls[0] && [px, py, px + g.cell, py],
        cell.walls[1] && [px + g.cell, py, px + g.cell, py + g.cell],
        cell.walls[2] && [px, py + g.cell, px + g.cell, py + g.cell],
        cell.walls[3] && [px, py, px, py + g.cell],
      ].filter(Boolean);
      for (const [x1, y1, x2, y2] of segments) {
        ctx.strokeStyle = `rgba(16,34,28,${0.35 + v * 0.65})`;
        ctx.lineWidth = thick;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = `rgba(122,168,110,${0.12 + v * 0.5})`;
        ctx.lineWidth = Math.max(1.5, thick * 0.38);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      // reed tufts on lit banks
      if (v > 0.55 && hash2(x * 11, y * 5) > 0.72) {
        ctx.strokeStyle = 'rgba(140,190,110,0.8)';
        ctx.lineWidth = 1.4;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(px + g.cell / 2 + i * 3, py + 3);
          ctx.quadraticCurveTo(px + g.cell / 2 + i * 5, py - g.cell * 0.22, px + g.cell / 2 + i * 7, py - g.cell * 0.3);
          ctx.stroke();
        }
      }
    }
  }
}

function drawWake(ctx, level, g) {
  if (level.wake.length < 2) return;
  ctx.strokeStyle = 'rgba(255,246,223,0.4)';
  ctx.lineWidth = Math.max(2, g.cell * 0.12);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  level.wake.forEach((p, i) => {
    const px = g.ox + (p.x + 0.5) * g.cell;
    const py = g.oy + (p.y + 0.5) * g.cell;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
}

function drawCurrents(ctx, level, g, now) {
  for (const c of level.currents) {
    if (visibility(level, c.x, c.y) < 0.4) continue;
    const cx = g.ox + (c.x + 0.5) * g.cell;
    const cy = g.oy + (c.y + 0.5) * g.cell;
    const bob = Math.sin(now / 280 + c.x) * g.cell * 0.05;
    ctx.save();
    ctx.translate(cx + c.dx * bob, cy + c.dy * bob);
    ctx.rotate(Math.atan2(c.dy, c.dx));
    ctx.fillStyle = 'rgba(46,196,182,0.9)';
    for (const off of [-0.16, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(g.cell * (off + 0.18), 0);
      ctx.lineTo(g.cell * off, -g.cell * 0.17);
      ctx.lineTo(g.cell * off, g.cell * 0.17);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawSeal(ctx, cx, cy, r, now) {
  const pulse = 1 + Math.sin(now / 320) * 0.08;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.4);
  glow.addColorStop(0, 'rgba(240,185,62,0.55)');
  glow.addColorStop(1, 'rgba(240,185,62,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r * 2.4, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f0b93e';
  ctx.strokeStyle = '#8a5a12';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r * pulse, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(cx - r * 0.25, cy - r * 0.1, r * 0.62, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f0b93e';
  ctx.beginPath(); ctx.arc(cx + r * 0.12, cy - r * 0.28, r * 0.55, 0, 6.29); ctx.fill();
}

function drawGate(ctx, level, g, now) {
  const { gate } = level;
  const cx = g.ox + (gate.x + 0.5) * g.cell;
  const cy = g.oy + (gate.y + 0.5) * g.cell;
  const s = g.cell;
  const open = level.gateOpen;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 1.9);
  glow.addColorStop(0, open ? 'rgba(46,230,160,0.6)' : 'rgba(230,59,46,0.55)');
  glow.addColorStop(1, 'rgba(230,59,46,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, s * 1.9, 0, 6.29); ctx.fill();
  // twin posts and a lintel: a sluice gate, unmistakably the way out
  ctx.fillStyle = open ? '#1f9d6b' : '#e63b2e';
  ctx.strokeStyle = '#4d0f0a';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(cx + side * s * 0.34 - s * 0.09, cy - s * 0.42, s * 0.18, s * 0.84, 3);
    ctx.fill(); ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.46, cy - s * 0.52, s * 0.92, s * 0.2, 4);
  ctx.fill(); ctx.stroke();
  if (!open) {
    ctx.strokeStyle = 'rgba(30,30,36,0.9)';
    ctx.lineWidth = Math.max(2, s * 0.07);
    for (const yy of [-0.12, 0.16]) {
      ctx.beginPath(); ctx.moveTo(cx - s * 0.34, cy + s * yy); ctx.lineTo(cx + s * 0.34, cy + s * yy); ctx.stroke();
    }
  } else {
    ctx.fillStyle = `rgba(255,255,220,${0.65 + Math.sin(now / 200) * 0.25})`;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.3); ctx.lineTo(cx + s * 0.22, cy + s * 0.34); ctx.lineTo(cx - s * 0.22, cy + s * 0.34);
    ctx.closePath(); ctx.fill();
  }
  ctx.font = `bold ${Math.max(11, s * 0.34)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(6,16,26,0.9)';
  const label = open ? 'EXIT OPEN' : 'EXIT';
  ctx.strokeText(label, cx, cy - s * 0.62);
  ctx.fillStyle = open ? '#7dffc4' : '#ffb3ab';
  ctx.fillText(label, cx, cy - s * 0.62);
}

function drawEel(ctx, level, g, now) {
  const eel = level.eel;
  if (!eel || !eel.awake) return;
  if (visibility(level, eel.x, eel.y) < 0.3) return;
  const cx = g.ox + (eel.px + 0.5) * g.cell;
  const cy = g.oy + (eel.py + 0.5) * g.cell;
  const s = g.cell;
  for (let i = 4; i >= 0; i--) {
    const sway = Math.sin(now / 240 - i * 0.9) * s * 0.13;
    ctx.fillStyle = i === 0 ? '#3a2154' : `rgba(58,33,84,${0.95 - i * 0.15})`;
    ctx.strokeStyle = 'rgba(196,141,255,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx - i * s * 0.24, cy + sway, s * (0.38 - i * 0.045), s * (0.26 - i * 0.028), 0, 0, 6.29);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd23e';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(cx + s * 0.18, cy + side * s * 0.12, Math.max(2.4, s * 0.075), 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = '#e63b2e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx + s * 0.3, cy); ctx.lineTo(cx + s * 0.48, cy); ctx.stroke();
}

function drawBoat(ctx, level, g, now) {
  const boat = level.boat;
  const cx = g.ox + (boat.px + 0.5) * g.cell;
  const cy = g.oy + (boat.py + 0.5) * g.cell + Math.sin(now / 420) * 1.6;
  const s = g.cell;
  const glowR = s * level.spec.fog * 0.95;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
  glow.addColorStop(0, 'rgba(255,214,120,0.34)');
  glow.addColorStop(0.55, 'rgba(255,190,90,0.12)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, glowR, 0, 6.29); ctx.fill();
  // ripple rings
  ctx.strokeStyle = 'rgba(255,246,223,0.35)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i++) {
    const r = s * (0.42 + ((now / 1400 + i * 0.5) % 1) * 0.5);
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.24, r, r * 0.36, 0, 0, 6.29); ctx.stroke();
  }
  const angle = { east: 0, south: Math.PI / 2, west: Math.PI, north: -Math.PI / 2 }[boat.facing] || 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle + Math.sin(now / 500) * 0.05);
  // origami paper boat: hull, sail peak, shaded fold
  ctx.fillStyle = '#fff6df';
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(s * 0.46, s * 0.14); ctx.lineTo(s * 0.2, s * 0.34); ctx.lineTo(-s * 0.2, s * 0.34); ctx.lineTo(-s * 0.46, s * 0.14);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.46); ctx.lineTo(s * 0.3, s * 0.14); ctx.lineTo(-s * 0.3, s * 0.14);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.46); ctx.lineTo(s * 0.3, s * 0.14); ctx.lineTo(0, s * 0.14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.46); ctx.lineTo(s * 0.2, -s * 0.36); ctx.lineTo(0, -s * 0.27);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // lantern dot at the bow
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(cx, cy - s * 0.5, Math.max(2.4, s * 0.07), 0, 6.29); ctx.fill();
}

export function drawBoard(ctx, level, width, height, now) {
  const g = boardGeometry(level, width, height);
  ctx.save();
  if (level.shake > 0) {
    ctx.translate((Math.random() - 0.5) * level.shake, (Math.random() - 0.5) * level.shake);
  }
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#0d2c40');
  bg.addColorStop(1, '#081a28');
  ctx.fillStyle = bg;
  ctx.fillRect(-12, -12, width + 24, height + 24);
  drawWater(ctx, level, g, now);
  drawCurrents(ctx, level, g, now);
  drawWake(ctx, level, g);
  for (const flask of level.flasks) {
    if (flask.taken || visibility(level, flask.x, flask.y) < 0.4) continue;
    const cx = g.ox + (flask.x + 0.5) * g.cell;
    const cy = g.oy + (flask.y + 0.5) * g.cell;
    ctx.fillStyle = '#e07b2e';
    ctx.strokeStyle = '#6e3a08';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - g.cell * 0.13, cy - g.cell * 0.2, g.cell * 0.26, g.cell * 0.42, 4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(cx - g.cell * 0.07, cy - g.cell * 0.3, g.cell * 0.14, g.cell * 0.12);
  }
  for (const seal of level.seals) {
    if (seal.taken || visibility(level, seal.x, seal.y) < 0.35) continue;
    drawSeal(ctx, g.ox + (seal.x + 0.5) * g.cell, g.oy + (seal.y + 0.5) * g.cell, g.cell * 0.3, now);
  }
  drawGate(ctx, level, g, now);
  drawBanks(ctx, level, g);
  drawEel(ctx, level, g, now);
  drawBoat(ctx, level, g, now);
  if (level.pingRing) {
    const age = Math.max(0, (now - level.pingRing.at) / 900);
    if (age < 1) {
      ctx.strokeStyle = `rgba(255,214,106,${0.75 * (1 - age)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(g.ox + (level.pingRing.x + 0.5) * g.cell, g.oy + (level.pingRing.y + 0.5) * g.cell, age * g.cell * 7, 0, 6.29);
      ctx.stroke();
    }
  }
  for (const p of level.splash) {
    ctx.fillStyle = `rgba(220,245,255,${Math.max(0, p.life)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  // parchment tag: which chart, what is left to do — readable at a glance
  ctx.fillStyle = 'rgba(242,227,194,0.94)';
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(14, 12, 316, 50, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#33240d';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(level.spec.name, 28, 35);
  ctx.font = '13.5px Georgia, serif';
  const left = level.seals.length - sealsHeld(level);
  ctx.fillText(level.gateOpen ? 'The gate is open — sail through the EXIT!' : `Find ${left} more moon seal${left === 1 ? '' : 's'} to unchain the EXIT`, 28, 55);
  ctx.restore();
  return g;
}

// The parchment chart: blank where you have not sailed, inked channels and
// banks where you have, your wake in red, the gate once known.
export function drawChart(ctx, level, width, height) {
  const { maze } = level;
  ctx.fillStyle = '#f2e3c2';
  ctx.fillRect(0, 0, width, height);
  // parchment grain
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(160,120,60,${0.04 + hash2(i, 7) * 0.07})`;
    ctx.fillRect(hash2(i, 1) * width, hash2(i, 2) * height, 2.4, 2.4);
  }
  const pad = 12;
  const cell = Math.min((width - pad * 2) / maze.cols, (height - pad * 2) / maze.rows);
  const ox = (width - cell * maze.cols) / 2;
  const oy = (height - cell * maze.rows) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = ox + x * cell;
      const py = oy + y * cell;
      const seen = level.explored.has(key(x, y));
      const pinged = level.pinged.has(key(x, y));
      if (seen) {
        ctx.fillStyle = '#9fd8d2';
        ctx.fillRect(px, py, cell, cell);
      } else if (pinged) {
        ctx.fillStyle = 'rgba(120,160,170,0.4)';
        ctx.fillRect(px, py, cell, cell);
      } else {
        ctx.fillStyle = 'rgba(120,90,40,0.16)';
        ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, 1.1, 0, 6.29); ctx.fill();
        continue;
      }
      const c = maze.at(x, y);
      ctx.strokeStyle = seen ? '#3d2c12' : 'rgba(61,44,18,0.45)';
      ctx.lineWidth = Math.max(1.2, cell * 0.16);
      ctx.lineCap = 'round';
      const segs = [
        c.walls[0] && [px, py, px + cell, py],
        c.walls[1] && [px + cell, py, px + cell, py + cell],
        c.walls[2] && [px, py + cell, px + cell, py + cell],
        c.walls[3] && [px, py, px, py + cell],
      ].filter(Boolean);
      for (const [x1, y1, x2, y2] of segs) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
  }
  // wake in red ink
  if (level.wake.length > 1) {
    ctx.strokeStyle = 'rgba(200,40,30,0.75)';
    ctx.lineWidth = Math.max(1.6, cell * 0.2);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    level.wake.forEach((p, i) => {
      const px = ox + (p.x + 0.5) * cell;
      const py = oy + (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  for (const seal of level.seals) {
    if (seal.taken) continue;
    if (!level.explored.has(key(seal.x, seal.y)) && !level.pinged.has(key(seal.x, seal.y))) continue;
    ctx.fillStyle = '#c98a12';
    ctx.beginPath();
    ctx.arc(ox + (seal.x + 0.5) * cell, oy + (seal.y + 0.5) * cell, Math.max(2.6, cell * 0.3), 0, 6.29);
    ctx.fill();
  }
  if (level.gateKnown || level.pinged.has(key(level.gate.x, level.gate.y))) {
    const gx = ox + (level.gate.x + 0.5) * cell;
    const gy = oy + (level.gate.y + 0.5) * cell;
    ctx.fillStyle = '#e63b2e';
    ctx.strokeStyle = '#7e1a12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy - cell * 0.55); ctx.lineTo(gx + cell * 0.45, gy + cell * 0.4); ctx.lineTo(gx - cell * 0.45, gy + cell * 0.4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // the boat, and a compass rose for the cartographer
  ctx.fillStyle = '#0d2436';
  ctx.beginPath();
  ctx.arc(ox + (level.boat.x + 0.5) * cell, oy + (level.boat.y + 0.5) * cell, Math.max(3, cell * 0.34), 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#fff6df';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#7a5a24';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', width - 18, 22);
  ctx.beginPath();
  ctx.moveTo(width - 18, 26); ctx.lineTo(width - 13, 40); ctx.lineTo(width - 23, 40);
  ctx.closePath(); ctx.fill();
  return chartPercent(level);
}
