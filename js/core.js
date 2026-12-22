// Shared helpers: maths, saved progress, sound, input and the HUD widgets.
const $ = id => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const TAU = Math.PI * 2;
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
function inPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); }
function lineDist(x, z, p, closed) { let m = 1e9; for (let i = 1; i < p.length; i++) m = Math.min(m, segDist(x, z, p[i - 1], p[i])); if (closed) m = Math.min(m, segDist(x, z, p[p.length - 1], p[0])); return m; }
const centroid = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
function noise2(x, z) { const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }; const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); }
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor(s * 10 % 10)}`;
const COARSE = matchMedia('(pointer:coarse)').matches;
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- saved progress ---------- */
const SAVE_KEY = 'aquitaine-v1';
const S = { leaves: [], plaques: [], turtles: [], ducks: [], medals: {}, best: {}, fish: {}, seen: {}, hat: 'none', hour: 15, pos: null, mute: false, started: false, finale: false, ghost: null };
try { Object.assign(S, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* private mode: play without saving */ }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage blocked */ } }

/* ---------- sound: everything is synthesised ---------- */
const Snd = {
  ctx: null,
  init() {
    if (this.ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try {
      const c = this.ctx = new C(); this.out = c.createGain(); this.out.gain.value = S.mute ? 0 : .7; this.out.connect(c.destination);
      const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
      const loop = (f, q, g) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const l = c.createBiquadFilter(); l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; const v = c.createGain(); v.gain.value = g; s.connect(l).connect(v).connect(this.out); s.start(); return v; };
      this.wind = loop(320, .5, .035); this.water = loop(900, .7, 0); this.nextBird = 2; this.nextNote = 3; this.step = 0;
    } catch (e) { this.ctx = null; }
  },
  mute(m) { S.mute = m; if (this.ctx) this.out.gain.value = m ? 0 : .7; save(); },
  tone(f, t = .2, { type = 'sine', g = .15, to, at = 0 } = {}) {
    const c = this.ctx; if (!c) return; const n = c.currentTime + at, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); if (to) o.frequency.exponentialRampToValueAtTime(to, n + t);
    v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + .012); v.gain.exponentialRampToValueAtTime(.0008, n + t); o.connect(v).connect(this.out); o.start(n); o.stop(n + t + .03);
  },
  noise(t = .2, f = 1200, g = .2, to) {
    const c = this.ctx; if (!c) return; const n = c.currentTime, s = c.createBufferSource(); s.buffer = this.nb; const l = c.createBiquadFilter(); l.type = 'bandpass'; l.frequency.setValueAtTime(f, n); if (to) l.frequency.exponentialRampToValueAtTime(to, n + t);
    const v = c.createGain(); v.gain.setValueAtTime(g, n); v.gain.exponentialRampToValueAtTime(.0008, n + t); s.connect(l).connect(v).connect(this.out); s.start(n, Math.random()); s.stop(n + t);
  },
  leaf() { [660, 880, 1320].forEach((f, i) => this.tone(f, .3, { g: .1, at: i * .07 })); },
  good() { this.tone(740, .14, { g: .12 }); this.tone(1110, .2, { g: .1, at: .06 }); },
  bad() { this.tone(210, .25, { type: 'triangle', g: .16, to: 130 }); },
  click() { this.tone(520, .06, { g: .07 }); },
  splash() { this.noise(.5, 900, .3, 300); },
  medal() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .5, { type: 'triangle', g: .13, at: i * .11 })); },
  honk() { this.tone(330, .16, { type: 'sawtooth', g: .07, to: 250 }); this.tone(300, .22, { type: 'sawtooth', g: .07, to: 210, at: .19 }); },
  quack() { this.tone(620, .09, { type: 'square', g: .03, to: 480 }); },
  tick(dt, night, nearWater) {
    if (!this.ctx) return; this.water.gain.value = lerp(this.water.gain.value, nearWater * .03, .05);
    if ((this.nextBird -= dt) < 0) { this.nextBird = rand(2, 7); if (night > .6) for (let i = 0; i < 5; i++) this.tone(4300, .04, { g: .008, at: i * .07 }); else { const f = rand(2200, 3600); for (let i = 0; i < 2 + rand(3); i++) this.tone(f * rand(.9, 1.15), .09, { g: .02, to: f * rand(.8, 1.3), at: i * .13 }); } }
    // Sparse generative background: random walk over a pentatonic scale.
    if ((this.nextNote -= dt) < 0) { const sc = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3]; this.step = clamp(this.step + pick([-2, -1, 1, 1, 2]), 0, 7); this.tone(sc[this.step], 2.2, { type: 'triangle', g: .035 }); if (Math.random() < .3) this.tone(sc[this.step] / 2, 3, { g: .04 }); this.nextNote = pick([.6, .6, 1.2, 1.8, 3.6]); }
  }
};

/* ---------- input ---------- */
const keys = {};
const In = { mx: 0, mz: 0, run: false, act: false, dragged: 0, stickRun: false };
const onPress = [], onRelease = [];
function actDown() { if (In.act) return; In.act = true; onPress.forEach(f => f()); }
function actUp() { if (!In.act) return; In.act = false; onRelease.forEach(f => f()); }

/* ---------- HUD widgets ---------- */
let toastT;
function toast(msg, who) { const t = $('toast'); t.textContent = ''; if (who) { const b = document.createElement('b'); b.textContent = who; t.append(b, ' '); } t.append(msg); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), Math.max(2600, msg.length * 62)); }
const Panel = {
  open(title, help) { $('game').hidden = false; $('gTitle').textContent = title; this.help(help); this.score(''); this.bar(null); $('gBtns').textContent = ''; document.body.classList.add('playing'); },
  close() { $('game').hidden = true; document.body.classList.remove('playing'); },
  help(t) { if (this._h !== t) $('gHelp').textContent = this._h = t; },
  score(t) { if (this._s !== t) $('gScore').textContent = this._s = t; },
  // z0..z1 is the target zone, m the marker, f a fill from the left; all 0..1
  bar(o) { const b = $('gBar'); b.hidden = !o; if (!o) return; $('gZone').style.cssText = `left:${o.z0 * 100}%;width:${(o.z1 - o.z0) * 100}%`; $('gMark').style.left = clamp(o.m) * 100 + '%'; $('gMark').hidden = o.m === undefined; $('gFill').style.width = clamp(o.f || 0) * 100 + '%'; b.classList.toggle('hot', !!o.hot); },
  flash(ok) { const g = $('gBar'); g.classList.remove('ok', 'no'); void g.offsetWidth; g.classList.add(ok ? 'ok' : 'no'); }
};
