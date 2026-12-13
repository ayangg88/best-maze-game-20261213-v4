// ROTATE THE WORLD — gravity is your tool.
// A bright paper maze you do not walk through: you turn it. Rotate the
// whole board 90 degrees and gravity rolls the hero downhill until a
// wall, a locked gate, ice, a portal or spikes decide where he stops.
// Six levels, a gold key for every gate, a map that fills as you explore,
// and a run that is timed and counted in moves and rotations.

import { LEVELS, parseLevel } from './levels.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
const INK = '#1d2a4a', PAPER = '#fff8e7', GOLD = '#f5b301', GREEN = '#159947';
const DIRS = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }]; // gravity by orientation

const params = new URLSearchParams(location.search);
const shot = params.get('shot') || location.hash.replace('#', '');

let levelIdx = 0;
let L = null;            // parsed level
let cells = [];          // mutable copy (pickups removed)
let hero = { x: 1, y: 1, px: 1, py: 1 };
let orientation = 0;     // 0..3, board drawn rotated orientation*90deg
let angle = 0, angleFrom = 0, angleTo = 0, angleT = 1;
let explored = new Set(), trail = new Set();
let hasKey = false, gateOpen = false, stars = 0, starsTotal = 0;
let moves = 0, rotations = 0, deaths = 0;
let elapsed = 0, lastTick = performance.now(), started = false;
let state = 'cover';     // cover | play | win | done
let slidePath = [], slideT = 0, busy = false;
let particles = [], message = '', messageT = 0;
let muted = false, audio = null;
let totalTime = 0, totalMoves = 0;

const key2 = (x, y) => x + ',' + y;
const inB = (x, y) => y >= 0 && y < L.rows && x >= 0 && x < L.cols;
const cellAt = (x, y) => (inB(x, y) ? cells[y][x] : '#');

function loadLevel(idx, keepTotals = true) {
  levelIdx = ((idx % LEVELS.length) + LEVELS.length) % LEVELS.length;
  L = parseLevel(levelIdx);
  cells = L.cells.map(r => r.slice());
  hero = { x: L.start.x, y: L.start.y, px: L.start.x, py: L.start.y };
  orientation = 0; angle = angleFrom = angleTo = 0; angleT = 1;
  explored = new Set(); trail = new Set();
  hasKey = false; gateOpen = false; stars = 0;
  starsTotal = cells.flat().filter(c => c === '*').length;
  moves = 0; rotations = 0; deaths = 0; elapsed = 0;
  slidePath = []; busy = false; particles = [];
  if (!keepTotals) { totalTime = 0; totalMoves = 0; }
  reveal(hero.x, hero.y);
  trail.add(key2(hero.x, hero.y));
  say(L.def.name + ' — ' + L.def.hint);
}

function reveal(x, y) {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) + Math.abs(dy) <= 2 && inB(x + dx, y + dy)) explored.add(key2(x + dx, y + dy));
  }
}
function say(t) { message = t; messageT = 4.5; }

function beep(freq, dur = 0.12, type = 'sine', gain = 0.08) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is a garnish, never a blocker */ }
}
function jingle(notes) { notes.forEach((n, i) => setTimeout(() => beep(n, 0.16, 'triangle', 0.09), i * 110)); }

function burst(x, y, colour, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 2.2;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 1, colour });
  }
}

function passable(x, y) {
  const c = cellAt(x, y);
  if (c === '#') return false;
  if (c === 'G' && !gateOpen) return false;
  return true;
}

// Walk a slide in direction d from the hero, collecting what happens.
// Returns the list of cells stepped on; the animation then plays it back.
function planSlide(d, maxSteps = 99) {
  const path = [];
  let { x, y } = hero;
  let teleported = false;
  for (let i = 0; i < maxSteps; i++) {
    const nx = x + d.x, ny = y + d.y;
    if (!passable(nx, ny)) break;
    x = nx; y = ny; path.push({ x, y });
    const c = cellAt(x, y);
    if (c === '^' || c === 'E') break;
    if ((c === 'P' || c === 'Q') && !teleported) {
      const twin = L.portals[c === 'P' ? 'Q' : 'P'];
      if (twin) { x = twin.x; y = twin.y; path.push({ x, y, teleport: true }); teleported = true; }
      break; // portals deposit you; gravity resumes on the next tilt
    }
    if (maxSteps === 1 && c !== 'I') break; // a nudge is one step, unless ice
    if (maxSteps === 1 && c === 'I') { /* keep sliding on ice */ }
  }
  return path;
}

function applyCell(x, y) {
  const c = cellAt(x, y);
  trail.add(key2(x, y)); reveal(x, y);
  if (c === 'K') { hasKey = true; cells[y][x] = '.'; say('Gold key! The gate will open now.'); beep(880, 0.15, 'triangle'); burst(x, y, GOLD); }
  if (c === '*') { stars++; cells[y][x] = '.'; say('Star ' + stars + ' of ' + starsTotal); beep(1175, 0.12, 'triangle'); burst(x, y, '#ffd34d', 10); }
  if (c === 'G' && hasKey && !gateOpen) { gateOpen = true; say('Gate open — the EXIT is yours!'); jingle([523, 659, 784]); }
  if (c === 'P' || c === 'Q') { say('Portal! Out the violet twin.'); beep(440, 0.2, 'sine'); burst(x, y, '#8b5cf6', 20); }
}

function finishSlide() {
  busy = false;
  const c = cellAt(hero.x, hero.y);
  if (c === '^') {
    deaths++; elapsed += 5;
    say('Spikes! Back to the start, +5 seconds.');
    beep(160, 0.3, 'sawtooth', 0.06); burst(hero.x, hero.y, '#e63946', 22);
    hero.x = L.start.x; hero.y = L.start.y; hero.px = hero.x; hero.py = hero.y;
    reveal(hero.x, hero.y);
    return;
  }
  if (c === 'E') winLevel();
}

function winLevel() {
  state = levelIdx === LEVELS.length - 1 ? 'done' : 'win';
  totalTime += elapsed; totalMoves += moves;
  jingle([523, 659, 784, 1047]);
  burst(hero.x, hero.y, GREEN, 34); burst(hero.x, hero.y, GOLD, 24);
  try {
    const k = 'rotate-world-best-' + levelIdx;
    const prev = Number(localStorage.getItem(k) || 0);
    if (!prev || elapsed < prev) localStorage.setItem(k, String(Math.round(elapsed)));
  } catch (e) { /* private mode: no best time, no problem */ }
}

function doSlide(d, maxSteps) {
  if (busy || state !== 'play') return;
  const path = planSlide(d, maxSteps);
  moves++;
  if (!path.length) {
    const ahead = cellAt(hero.x + d.x, hero.y + d.y);
    say(ahead === 'G' ? 'Locked gate — find the gold key first.' : 'A wall. Rotate the world instead.');
    beep(220, 0.08, 'square', 0.04);
    return;
  }
  slidePath = path; slideT = 0; busy = true;
  beep(330, 0.1, 'sine', 0.05);
}

function rotate(dir) { // dir +1 clockwise, -1 counter-clockwise
  if (busy) return;
  if (state === 'cover') { state = 'play'; started = true; }
  if (state !== 'play') return;
  orientation = (orientation + dir + 4) % 4;
  rotations++;
  angleFrom = angle; angleTo = angle + dir * Math.PI / 2; angleT = 0;
  beep(dir > 0 ? 392 : 294, 0.14, 'triangle', 0.07);
  // Gravity rolls the hero once the board settles (see update()).
  pendingGravity = true;
}
let pendingGravity = false;

function nudge(screenDir) {
  if (state === 'cover') { state = 'play'; started = true; return; }
  if (state !== 'play' || busy) return;
  // Convert a screen direction into maze coordinates for this orientation.
  let d = { ...screenDir };
  for (let i = 0; i < orientation; i++) d = { x: d.y, y: -d.x };
  doSlide(d, 1);
}

function nextLevel() {
  if (state === 'done') { loadLevel(0, false); }
  else loadLevel(levelIdx + 1);
  state = 'play'; started = true;
}

// ---------- deterministic screenshot scenes ----------
function setupShot(name) {
  if (name === 'cover' || name === 'start') {
    loadLevel(0, false); state = 'cover';
    // A short gold trail so the cover already tells the story.
    [[2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [5, 3]].forEach(([x, y]) => { trail.add(key2(x, y)); reveal(x, y); });
    hero.x = 5; hero.y = 3; hero.px = 5; hero.py = 3; reveal(5, 3);
    elapsed = 0; moves = 0; rotations = 0;
  } else if (name === 'play') {
    loadLevel(2, false); state = 'play'; started = true;
    for (let y = 1; y < 8; y++) for (let x = 1; x < 12; x++) if ((x + y) % 3) explored.add(key2(x, y));
    [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]].forEach(([x, y]) => trail.add(key2(x, y)));
    hero.x = 7; hero.y = 1; hero.px = 7; hero.py = 1; reveal(7, 1);
    elapsed = 42; moves = 7; rotations = 3; stars = 0;
    say('Ice! You keep sliding — rotate to choose where you stop.');
  } else if (name === 'portal' || name === 'end') {
    loadLevel(3, false); state = 'play'; started = true;
    for (let y = 1; y < 12; y++) for (let x = 1; x < 14; x++) if ((x * y) % 4) explored.add(key2(x, y));
    [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [7, 1], [8, 1]].forEach(([x, y]) => trail.add(key2(x, y)));
    hero.x = 8; hero.y = 1; hero.px = 8; hero.py = 1; reveal(8, 1); reveal(9, 1);
    cells[6][1] = '.'; // key already collected
    hasKey = true; elapsed = 68; moves = 11; rotations = 5;
    say('Portal ahead — and the key is already in your pocket.');
  } else if (name === 'win') {
    loadLevel(0, false); state = 'play'; started = true;
    for (let y = 1; y < 12; y++) for (let x = 1; x < 14; x++) explored.add(key2(x, y));
    [[1, 11], [2, 11], [3, 11], [5, 9], [5, 7], [7, 5], [9, 3], [11, 3], [13, 3], [13, 2], [13, 1]]
      .forEach(([x, y]) => trail.add(key2(x, y)));
    cells[11][1] = '.'; cells[1][10] = '.'; // key and star already collected
    hasKey = true; gateOpen = true; stars = 1;
    hero.x = L.exit.x; hero.y = L.exit.y; hero.px = hero.x; hero.py = hero.y;
    elapsed = 37; moves = 9; rotations = 6;
    state = 'win'; totalTime = 37; totalMoves = 9;
  } else {
    loadLevel(0, false); state = 'cover';
  }
}

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function fmtTime(s) { const m = Math.floor(s / 60), ss = Math.floor(s % 60); return m + ':' + String(ss).padStart(2, '0'); }

function drawBackground() {
  ctx.fillStyle = '#f3e9d2'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(29,42,74,0.07)';
  for (let x = 18; x < W; x += 36) for (let y = 14; y < H; y += 36) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
  ctx.fillStyle = PAPER; rr(14, 12, W - 28, H - 24, 20); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; rr(14, 12, W - 28, H - 24, 20); ctx.stroke();
}

function drawHeader() {
  ctx.textAlign = 'left'; ctx.fillStyle = INK;
  ctx.font = '900 43px Georgia, serif';
  ctx.fillText('ROTATE THE WORLD', 38, 58);
  ctx.font = 'italic 19px Georgia, serif'; ctx.fillStyle = '#5a4a2a';
  ctx.fillText('gravity is your tool — turn the maze, roll to the EXIT', 40, 86);
  const pills = [
    ['LEVEL', (levelIdx + 1) + ' / ' + LEVELS.length],
    ['TIME', fmtTime(elapsed)],
    ['MOVES', String(moves)],
    ['ROTATIONS', String(rotations)],
    ['KEY', hasKey ? 'YES' : '—'],
    ['STARS', stars + '/' + starsTotal],
  ];
  let x = 700;
  ctx.textAlign = 'center';
  for (const [label, val] of pills) {
    const w = label === 'ROTATIONS' ? 104 : 82;
    ctx.fillStyle = label === 'KEY' && hasKey ? '#ffe08a' : '#fff3d6';
    rr(x, 26, w, 52, 12); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; rr(x, 26, w, 52, 12); ctx.stroke();
    ctx.fillStyle = '#8a6d2f'; ctx.font = '700 11px Georgia, serif'; ctx.fillText(label, x + w / 2, 44);
    ctx.fillStyle = INK; ctx.font = '900 21px Georgia, serif'; ctx.fillText(val, x + w / 2, 68);
    x += w + 8;
  }
}

const BOARD = { x: 38, y: 104, size: 572 };
function cellSize() { return BOARD.size / Math.max(L.cols, L.rows); }

function drawCell(x, y, cs, t) {
  const c = cells[y][x];
  const px = (x - L.cols / 2) * cs, py = (y - L.rows / 2) * cs;
  ctx.fillStyle = (x + y) % 2 ? '#fff3d6' : '#ffeec4';
  ctx.fillRect(px, py, cs, cs);
  if (trail.has(key2(x, y))) { ctx.fillStyle = 'rgba(245,179,1,0.45)'; ctx.fillRect(px + 2, py + 2, cs - 4, cs - 4); }
  if (c === '#') {
    ctx.fillStyle = INK; rr(px + 1.5, py + 1.5, cs - 3, cs - 3, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,231,0.20)'; rr(px + 4, py + 4, cs - 8, cs * 0.34, 5); ctx.fill();
    return;
  }
  if (c === 'I') {
    ctx.fillStyle = '#bfe8ff'; ctx.fillRect(px + 2, py + 2, cs - 4, cs - 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + 6, py + cs * (0.3 + i * 0.22)); ctx.lineTo(px + cs - 8, py + cs * (0.18 + i * 0.22)); ctx.stroke(); }
  }
  if (c === '^') {
    ctx.fillStyle = '#ffd9de'; ctx.fillRect(px + 2, py + 2, cs - 4, cs - 4);
    ctx.fillStyle = '#5b6472';
    for (let i = 0; i < 3; i++) {
      const bx = px + cs * (0.18 + i * 0.3);
      ctx.beginPath(); ctx.moveTo(bx, py + cs - 6); ctx.lineTo(bx + cs * 0.13, py + 8); ctx.lineTo(bx + cs * 0.26, py + cs - 6); ctx.closePath(); ctx.fill();
    }
  }
  if (c === 'P' || c === 'Q') {
    const cx = px + cs / 2, cy = py + cs / 2;
    for (let i = 3; i >= 1; i--) {
      ctx.strokeStyle = i % 2 ? '#8b5cf6' : '#c4b5fd'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx, cy, cs * 0.13 * i + Math.sin(t * 3 + i) * 1.5, t * 1.5 + i, t * 1.5 + i + 4.6); ctx.stroke();
    }
    ctx.fillStyle = '#ede9fe'; ctx.beginPath(); ctx.arc(cx, cy, cs * 0.12, 0, 7); ctx.fill();
  }
  if (c === '*') {
    const cx = px + cs / 2, cy = py + cs / 2;
    ctx.fillStyle = GOLD; ctx.strokeStyle = '#9a6b00'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? cs * 0.16 : cs * 0.34, a = -Math.PI / 2 + i * Math.PI / 5 + Math.sin(t * 2) * 0.08;
      const vx = cx + Math.cos(a) * r, vy = cy + Math.sin(a) * r;
      i ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (c === 'K') {
    const cx = px + cs / 2, cy = py + cs / 2 + Math.sin(t * 3) * 2;
    ctx.strokeStyle = '#b97e00'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx - cs * 0.14, cy - cs * 0.08, cs * 0.2, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + cs * 0.05); ctx.lineTo(cx + cs * 0.32, cy + cs * 0.3); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + cs * 0.2, cy + cs * 0.18); ctx.lineTo(cx + cs * 0.3, cy + cs * 0.06); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + cs * 0.3, cy + cs * 0.28); ctx.lineTo(cx + cs * 0.4, cy + cs * 0.16); ctx.stroke();
  }
  if (c === 'G') {
    ctx.fillStyle = gateOpen ? '#d8f3dc' : '#8a5a2b'; ctx.fillRect(px + 2, py + 2, cs - 4, cs - 4);
    ctx.strokeStyle = gateOpen ? '#95d5b2' : '#5f3d17'; ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) { const bx = px + cs * (0.18 + i * 0.21); ctx.beginPath(); ctx.moveTo(bx, py + 4); ctx.lineTo(bx, py + cs - 4); ctx.stroke(); }
    if (!gateOpen) {
      ctx.fillStyle = GOLD; rr(px + cs * 0.34, py + cs * 0.4, cs * 0.32, cs * 0.3, 4); ctx.fill();
      ctx.strokeStyle = '#9a6b00'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px + cs / 2, py + cs * 0.4, cs * 0.13, Math.PI, 0); ctx.stroke();
    }
  }
  if (c === 'S') {
    ctx.strokeStyle = '#e07a2f'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.36, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  if (c === 'E') drawExit(px, py, cs, t);
}

function drawExit(px, py, cs, t) {
  // The EXIT is the goal: a big green door filling its cell, a pulsing
  // halo, and a wide banner above it. Nothing else is drawn over it.
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  ctx.fillStyle = 'rgba(21,153,71,' + (0.18 + pulse * 0.16) + ')';
  ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * (0.72 + pulse * 0.1), 0, 7); ctx.fill();
  ctx.fillStyle = GREEN; rr(px + 1, py + 1, cs - 2, cs - 2, 8); ctx.fill();
  ctx.strokeStyle = '#0b5c2a'; ctx.lineWidth = 3; rr(px + 1, py + 1, cs - 2, cs - 2, 8); ctx.stroke();
  ctx.fillStyle = '#eafff1';
  ctx.beginPath();
  ctx.moveTo(px + cs * 0.28, py + cs - 4); ctx.lineTo(px + cs * 0.28, py + cs * 0.42);
  ctx.arc(px + cs / 2, py + cs * 0.42, cs * 0.22, Math.PI, 0);
  ctx.lineTo(px + cs * 0.72, py + cs - 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = GREEN; ctx.beginPath(); ctx.arc(px + cs * 0.62, py + cs * 0.62, 3, 0, 7); ctx.fill();
}

function drawExitBanner(cs, t) {
  // Screen-space banner pinned to the exit cell's rotated position, always
  // upright and unobstructed: big white EXIT on deep green, with an arrow.
  const ex = L.exit.x, ey = L.exit.y;
  let vx = (ex + 0.5 - L.cols / 2) * cs, vy = (ey + 0.5 - L.rows / 2) * cs;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const rx = vx * cos - vy * sin, ry = vx * sin + vy * cos;
  const cx = BOARD.x + BOARD.size / 2 + rx, cy = BOARD.y + BOARD.size / 2 + ry;
  const bw = cs * 3.4, bh = cs * 1.05;
  let bx = Math.max(BOARD.x + 6, Math.min(BOARD.x + BOARD.size - bw - 6, cx - bw / 2));
  let by = cy - cs * 1.55;
  if (by < BOARD.y + 6) by = cy + cs * 0.75;
  ctx.save();
  ctx.shadowColor = 'rgba(11,92,42,0.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#0b7a37'; rr(bx, by, bw, bh, 12); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#eafff1'; ctx.lineWidth = 3; rr(bx, by, bw, bh, 12); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = '900 ' + Math.round(cs * 0.78) + 'px Georgia, serif';
  ctx.fillText('EXIT', bx + bw / 2 - cs * 0.28, by + bh * 0.74);
  // Down-arrow from banner to the door (small, clear of the word).
  const ax = bx + bw - cs * 0.42, ay = by + bh / 2;
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(ax - 8, ay - 11); ctx.lineTo(ax + 8, ay - 11); ctx.lineTo(ax + 8, ay + 2);
  ctx.lineTo(ax + 15, ay + 2); ctx.lineTo(ax, ay + 16); ctx.lineTo(ax - 15, ay + 2); ctx.lineTo(ax - 8, ay + 2);
  ctx.closePath(); ctx.fill();
}

function drawHero(cs, t) {
  const px = (hero.px + 0.5 - L.cols / 2) * cs, py = (hero.py + 0.5 - L.rows / 2) * cs;
  const r = cs * 0.36;
  ctx.fillStyle = 'rgba(29,42,74,0.25)';
  ctx.beginPath(); ctx.ellipse(px, py + r * 0.85, r * 0.85, r * 0.3, 0, 0, 7); ctx.fill();
  const grad = ctx.createRadialGradient(px - r * 0.4, py - r * 0.5, r * 0.2, px, py, r * 1.15);
  grad.addColorStop(0, '#ffb35c'); grad.addColorStop(1, '#e63946');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7f1d2d'; ctx.lineWidth = 2.5; ctx.stroke();
  const g = DIRS[orientation];
  const lx = g.x * r * 0.28, ly = g.y * r * 0.28;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(px - r * 0.34 + lx, py - r * 0.16 + ly, r * 0.24, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(px + r * 0.34 + lx, py - r * 0.16 + ly, r * 0.24, 0, 7); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(px - r * 0.34 + lx * 1.7, py - r * 0.16 + ly * 1.7, r * 0.11, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(px + r * 0.34 + lx * 1.7, py - r * 0.16 + ly * 1.7, r * 0.11, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7f1d2d'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(px + lx, py + r * 0.18 + ly, r * 0.34, 0.25, Math.PI - 0.25); ctx.stroke();
  if (hasKey) { // the key rides on his head, impossible to miss
    ctx.strokeStyle = '#b97e00'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px + r * 0.55, py - r * 0.95, r * 0.3, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + r * 0.75, py - r * 0.75); ctx.lineTo(px + r * 1.05, py - r * 0.45); ctx.stroke();
  }
}

function drawBoard(t) {
  const cs = cellSize();
  ctx.save();
  ctx.shadowColor = 'rgba(29,42,74,0.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#fff3d6'; rr(BOARD.x, BOARD.y, BOARD.size, BOARD.size, 18); ctx.fill();
  ctx.restore();
  ctx.save();
  rr(BOARD.x, BOARD.y, BOARD.size, BOARD.size, 18); ctx.clip();
  ctx.translate(BOARD.x + BOARD.size / 2, BOARD.y + BOARD.size / 2);
  ctx.rotate(angle);
  for (let y = 0; y < L.rows; y++) for (let x = 0; x < L.cols; x++) drawCell(x, y, cs, t);
  // particles live in maze coordinates
  for (const p of particles) {
    ctx.fillStyle = p.colour; ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc((p.x + 0.5 - L.cols / 2) * cs, (p.y + 0.5 - L.rows / 2) * cs, 4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawHero(cs, t);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; rr(BOARD.x, BOARD.y, BOARD.size, BOARD.size, 18); ctx.stroke();
  drawExitBanner(cs, t);
  // Small gravity tag under the board, far from the EXIT banner.
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('▼ GRAVITY pulls down — Q / E rotate the world', BOARD.x + 4, BOARD.y + BOARD.size + 26);
}

function drawMinimap() {
  const mx = 646, my = 104, mw = 596, mh = 336;
  ctx.fillStyle = '#fff3d6'; rr(mx, my, mw, mh, 16); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; rr(mx, my, mw, mh, 16); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = '900 21px Georgia, serif';
  ctx.fillText('MAP — fills in as you explore', mx + 20, my + 34);
  const pct = Math.round(100 * explored.size / (L.cols * L.rows));
  ctx.textAlign = 'right'; ctx.font = '700 17px Georgia, serif'; ctx.fillStyle = '#8a6d2f';
  ctx.fillText(pct + '% charted', mx + mw - 20, my + 34);
  const cs = Math.min((mw - 48) / L.cols, (mh - 64) / L.rows);
  const ox = mx + (mw - cs * L.cols) / 2, oy = my + 48;
  for (let y = 0; y < L.rows; y++) for (let x = 0; x < L.cols; x++) {
    const px = ox + x * cs, py = oy + y * cs;
    if (!explored.has(key2(x, y))) {
      ctx.fillStyle = 'rgba(29,42,74,0.08)'; ctx.fillRect(px + 1, py + 1, cs - 2, cs - 2);
      continue;
    }
    const c = cells[y][x];
    ctx.fillStyle = c === '#' ? INK : c === 'E' ? GREEN : c === 'I' ? '#bfe8ff'
      : c === '^' ? '#f4a7b9' : (c === 'P' || c === 'Q') ? '#8b5cf6'
      : c === 'K' ? GOLD : c === 'G' ? (gateOpen ? '#95d5b2' : '#8a5a2b')
      : trail.has(key2(x, y)) ? '#f5c542' : '#ffe9bd';
    ctx.fillRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
    if (c === 'E') {
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 ' + Math.round(cs * 0.62) + 'px Georgia, serif';
      ctx.fillText('E', px + cs / 2, py + cs * 0.78);
    }
  }
  ctx.fillStyle = '#e63946'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ox + (hero.px + 0.5) * cs, oy + (hero.py + 0.5) * cs, Math.max(5, cs * 0.34), 0, 7); ctx.fill(); ctx.stroke();
}

function drawSidePanel() {
  const mx = 646, my = 448, mw = 596;
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = '900 22px Georgia, serif';
  ctx.fillText('Level ' + (levelIdx + 1) + ': ' + L.def.name, mx + 4, my + 8);
  ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = '#5a4a2a';
  ctx.fillText(L.def.hint, mx + 4, my + 34);
  // message ribbon
  if (messageT > 0 && message) {
    ctx.fillStyle = '#1d2a4a'; rr(mx, my + 48, mw, 44, 12); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.font = '700 18px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(message, mx + mw / 2, my + 76, mw - 24);
    ctx.textAlign = 'left';
  }
  const rows = [
    ['#159947', 'EXIT — behind the gate, marked in green'],
    ['#f5b301', 'gold key + gold trail of everywhere you rolled'],
    ['#bfe8ff', 'ice — you keep sliding across it'],
    ['#8b5cf6', 'portals — violet twins, in one, out the other'],
    ['#f4a7b9', 'spikes — back to start, +5 seconds'],
  ];
  ctx.font = '15px Georgia, serif';
  rows.forEach(([colour, text], i) => {
    const y = my + 122 + i * 24;
    ctx.fillStyle = colour; rr(mx + 4, y - 14, 20, 20, 5); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; rr(mx + 4, y - 14, 20, 20, 5); ctx.stroke();
    ctx.fillStyle = INK; ctx.fillText(text, mx + 36, y + 2);
  });
  ctx.font = '700 15px Georgia, serif'; ctx.fillStyle = '#5a4a2a';
  ctx.fillText('Q/E or ←/→ rotate  ·  WASD nudge  ·  click board halves  ·  R restart', mx + 4, my + 122 + rows.length * 24 + 6);
}

function drawOverlay() {
  if (state === 'cover') {
    // Bottom-left card only: the EXIT banner at top-right stays clear.
    const x = BOARD.x + 22, y = BOARD.y + BOARD.size - 196, w = 392, h = 172;
    ctx.save(); ctx.shadowColor = 'rgba(29,42,74,0.4)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
    ctx.fillStyle = 'rgba(255,248,231,0.96)'; rr(x, y, w, h, 16); ctx.fill(); ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; rr(x, y, w, h, 16); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = INK;
    ctx.font = '900 30px Georgia, serif'; ctx.fillText('Turn the world.', x + 24, y + 44);
    ctx.font = '19px Georgia, serif';
    ctx.fillText('Press E (or click the right half) and', x + 24, y + 78);
    ctx.fillText('gravity rolls you downhill. Grab the', x + 24, y + 104);
    ctx.fillText('gold key, open the gate, reach the', x + 24, y + 130);
    ctx.fillStyle = GREEN; ctx.font = '900 21px Georgia, serif';
    ctx.fillText('big green EXIT  ↗', x + 24, y + 158);
  }
  if (state === 'win' || state === 'done') {
    const x = BOARD.x + 30, y = BOARD.y + 190, w = 400, h = 252;
    ctx.save(); ctx.shadowColor = 'rgba(29,42,74,0.4)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
    ctx.fillStyle = 'rgba(255,248,231,0.97)'; rr(x, y, w, h, 18); ctx.fill(); ctx.restore();
    ctx.strokeStyle = GREEN; ctx.lineWidth = 4; rr(x, y, w, h, 18); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = GREEN;
    ctx.font = '900 38px Georgia, serif';
    ctx.fillText(state === 'done' ? 'WORLD MASTERED!' : 'YOU ESCAPED!', x + 28, y + 56);
    ctx.fillStyle = INK; ctx.font = '20px Georgia, serif';
    const rating = moves <= L.def.par ? '★★★ at or under par!' : moves <= L.def.par + 5 ? '★★☆ smooth rolling' : '★☆☆ escaped is escaped';
    ctx.fillText('Time  ' + fmtTime(elapsed) + '    Moves  ' + moves + '  (par ' + L.def.par + ')', x + 28, y + 100);
    ctx.fillText('Rotations  ' + rotations + '    Stars  ' + stars + '/' + starsTotal + '    Spikes  ' + deaths, x + 28, y + 132);
    ctx.fillStyle = '#b97e00'; ctx.font = '900 23px Georgia, serif'; ctx.fillText(rating, x + 28, y + 172);
    ctx.fillStyle = INK; ctx.font = '700 19px Georgia, serif';
    ctx.fillText(state === 'done'
      ? 'All 6 levels in ' + fmtTime(totalTime) + ', ' + totalMoves + ' moves. Enter: play again'
      : 'Press Enter or Next level for level ' + (levelIdx + 2) + ' →', x + 28, y + 214);
  }
}

function draw(t) {
  drawBackground();
  drawHeader();
  drawBoard(t);
  drawMinimap();
  drawSidePanel();
  drawOverlay();
}

// ---------- update ----------
function update(now) {
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  if (state === 'play' && started) elapsed += dt;
  if (messageT > 0) messageT -= dt;
  if (angleT < 1) {
    angleT = Math.min(1, angleT + dt / 0.38);
    const e = 1 - Math.pow(1 - angleT, 3);
    angle = angleFrom + (angleTo - angleFrom) * e;
    if (angleT >= 1 && pendingGravity) { pendingGravity = false; doSlide(DIRS[orientation], 99); }
  }
  if (busy && slidePath.length) {
    slideT += dt * 9; // nine cells a second: fast, but you see the roll
    const i = Math.min(slidePath.length - 1, Math.floor(slideT));
    const frac = Math.min(1, slideT - i);
    const from = i === 0 ? { x: hero.x, y: hero.y } : slidePath[i - 1];
    const to = slidePath[i];
    if (to.teleport) { hero.px = to.x; hero.py = to.y; }
    else { hero.px = from.x + (to.x - from.x) * frac; hero.py = from.y + (to.y - from.y) * frac; }
    if (slideT >= slidePath.length) {
      for (const step of slidePath) applyCell(step.x, step.y);
      const last = slidePath[slidePath.length - 1];
      hero.x = last.x; hero.y = last.y; hero.px = last.x; hero.py = last.y;
      slidePath = [];
      finishSlide();
    }
  }
  for (const p of particles) { p.x += p.vx * dt * 3; p.y += p.vy * dt * 3; p.vy += dt * 4; p.life -= dt * 1.4; }
  particles = particles.filter(p => p.life > 0);
  draw(now / 1000);
  requestAnimationFrame(update);
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  if (k === 'q' || k === 'arrowleft') rotate(-1);
  else if (k === 'e' || k === 'arrowright') rotate(1);
  else if (k === 'w' || k === 'arrowup') nudge({ x: 0, y: -1 });
  else if (k === 's' || k === 'arrowdown') nudge({ x: 0, y: 1 });
  else if (k === 'a') nudge({ x: -1, y: 0 });
  else if (k === 'd') nudge({ x: 1, y: 0 });
  else if (k === 'r') { const s = state; loadLevel(levelIdx); state = s === 'cover' ? 'cover' : 'play'; started = state === 'play'; }
  else if (k === 'm') { muted = !muted; say(muted ? 'Sound off.' : 'Sound on.'); }
  else if (k === 'enter' || k === ' ') {
    if (state === 'cover') { state = 'play'; started = true; }
    else if (state === 'win' || state === 'done') nextLevel();
  }
});
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
  if (state === 'win' || state === 'done') { nextLevel(); return; }
  if (x >= BOARD.x && x <= BOARD.x + BOARD.size && y >= BOARD.y && y <= BOARD.y + BOARD.size) {
    rotate(x < BOARD.x + BOARD.size / 2 ? -1 : 1);
  }
});
document.getElementById('rotL').addEventListener('click', () => rotate(-1));
document.getElementById('rotR').addEventListener('click', () => rotate(1));
document.getElementById('stepBtn').addEventListener('click', () => { if (state === 'play') doSlide(DIRS[orientation], 99); });
document.getElementById('restartBtn').addEventListener('click', () => { loadLevel(levelIdx); state = 'play'; started = true; });
document.getElementById('nextBtn').addEventListener('click', () => nextLevel());

setupShot(shot);
requestAnimationFrame(update);
