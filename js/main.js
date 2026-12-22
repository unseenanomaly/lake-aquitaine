// Player, camera, collectibles, interface and the frame loop.
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !COARSE, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
// Integrated and phone graphics start on lighter settings instead of stuttering first
const GPU = (() => { try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; } catch (e) { return ''; } })();
const LIGHT = COARSE || /Intel|UHD|Iris|SwiftShader|Basic Render|Mali|Adreno/i.test(GPU);
let qScale = 1, ratio = 1;
const PIXELS = COARSE ? 8e5 : LIGHT ? 1.05e6 : 3.6e6;
if (LIGHT) renderer.shadowMap.type = THREE.PCFShadowMap;
function resize() { const w = innerWidth, h = innerHeight; ratio = Math.max(.45, Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(PIXELS * qScale / (w * h)))); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 70 : 58; camera.updateProjectionMatrix(); ptMesh.material.uniforms.px.value = h * ratio * .9; }
addEventListener('resize', resize); resize();

/* ---------- player ---------- */
const HERO = { skin: '#b98058', top: '#d8402a', sleeve: '#d8402a', bottom: '#2f3d4a', hair: '#2a1d16', shoe: '#f0f0ec', pack: '#0c6a70' };
const P = { x: -109.5, z: 113.5, y: 1, a: 2.25, v: V3(0, 0, 0), vy: 0, air: false, swim: false, st: 1, breath: 1, beat: 0, burst: 0, ph: 0, sph: 0, amt: 0, mode: null, prop: new THREE.Group(), g: person(HERO) };
P.g.add(P.prop); scene.add(P.g); setHat(P.g.userData, S.hat);
const cam = { yaw: 2.25, pitch: .24, d: 6, x: 0, y: 0, z: 0, idle: 9, ty: 0, tp: 0 };
if (S.pos && canStand(S.pos[0], S.pos[1])) { P.x = S.pos[0]; P.z = S.pos[1]; } P.y = groundAt(P.x, P.z);
const fitN = () => FIT.filter(f => S.medals[f]).length;
let bumpT = 0;
function stroke() { if (!P.swim) return; const ok = P.beat > .33 && P.beat < .62; P.burst = Math.min(3.4, P.burst + (ok ? 2.1 : .7) * (P.breath > .08 ? 1 : .3)); P.breath = Math.max(0, P.breath - (ok ? .035 : .13)); P.beat = 0; Snd.noise(.25, ok ? 800 : 400, .12, 300); ripple(P.x, P.z, .5); puff(P.x + Math.sin(P.a) * .8, .05, P.z + Math.cos(P.a) * .8, { n: 6, up: 1.6, s: .09, t: .4 }); if (G && G.id === 'swim') Panel.flash(ok); }
function movePlayer(dt) {
  let f = -In.mz, r = In.mx; const l = Math.hypot(f, r), hold = G && G.hold && G.hold(); if (l > 1) { f /= l; r /= l; } if (hold || !started || menuOpen()) f = r = 0;
  const mag = Math.min(1, Math.hypot(f, r)), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), wx = f * sy - r * cy, wz = f * cy + r * sy, fit = fitN();
  const g0 = groundAt(P.x, P.z, P.swim ? .1 : P.y); P.swim = g0 < -.93 && P.y < -.5;
  const run = (In.run || In.stickRun) && mag > .3 && !P.swim && P.st > .02 && !P.tired; const cap = 14 + 4 * fit; if (run) P.st = Math.max(0, P.st - dt / cap); else P.st = Math.min(1, P.st + dt / cap * 1.35); if (P.st <= .02) P.tired = true; if (P.st > .25) P.tired = false;
  P.beat += dt / 1.05; P.breath = Math.min(1, P.breath + dt * (.075 + fit * .006)); P.burst = Math.max(0, P.burst - dt * (1.3 + P.burst * .5));
  const wade = g0 < -.15 && P.y < 0 ? .6 : 1, sp = P.swim ? 1.7 + P.burst + fit * .06 : (run ? 7.8 + fit * .22 : 5.1) * wade; const k = Math.min(1, dt * (P.air ? 2.5 : P.swim ? 3 : 10)); P.v.x = lerp(P.v.x, wx * sp, k); P.v.z = lerp(P.v.z, wz * sp, k);
  let nx = P.x + P.v.x * dt, nz = P.z + P.v.z * dt; for (const s of solidsNear(nx, nz)) { const d = dist(nx, nz, s[0], s[1]), m = s[2] + .28; if (d < m && d > .001 && P.y < hAt(s[0], s[1]) + s[3]) { nx = s[0] + (nx - s[0]) / d * m; nz = s[1] + (nz - s[1]) / d * m; } }
  if (!canStand(nx, nz)) { const edge = !inPark(nx, nz); if (canStand(nx, P.z)) nz = P.z; else if (canStand(P.x, nz)) nx = P.x; else { nx = P.x; nz = P.z; } if (edge && mag > .3 && bumpT <= 0) { bumpT = 7; toast('That is the edge of Lake Aquitaine Park. The lake is the other way.'); } }
  bumpT -= dt; P.x = nx; P.z = nz; const g = groundAt(nx, nz, P.swim ? .1 : P.y), floor = Math.max(g, -.97);
  if (P.air || P.y > floor + .35) { P.air = true; P.vy -= 14 * dt; P.y += P.vy * dt; if (P.y <= floor) { P.y = floor; if (g < -.6 && P.vy < -2.5) { Snd.splash(); ripple(nx, nz, 1); puff(nx, .1, nz, { n: 26, up: 4, sp: 2.5, s: .14, t: .7 }); } P.vy = 0; P.air = false; } } else { P.y = lerp(P.y, floor, Math.min(1, dt * 14)); P.vy = 0; }
  const spd = Math.hypot(P.v.x, P.v.z); if (mag > .05) P.a += angDiff(P.a, Math.atan2(wx, wz)) * Math.min(1, dt * 11);
  P.amt = lerp(P.amt, clamp(spd / 8), Math.min(1, dt * 9)); const p0 = P.ph; P.ph += dt * (spd > .4 ? 3.2 + spd * 1.35 : 1.6); P.sph += dt * (1.6 + spd * 1.5);
  if (spd > 1 && !P.air && !P.swim && Math.floor(p0 / Math.PI) !== Math.floor(P.ph / Math.PI)) { const wet = g < -.05; Snd.noise(.07, wet ? 900 : g > hAt(nx, nz) + .05 ? 380 : isLawn(nx, nz) ? 1700 : 850, wet ? .1 : .035); if (wet) { ripple(nx, nz, .3); } }
  if (P.swim && spd > .6 && Math.random() < dt * 3) ripple(P.x, P.z, .22);
  pose(P.g, P.swim ? (spd > .5 ? 'swim' : 'tread') : P.air && P.vy ? 'jump' : spd > .4 ? 'walk' : 'idle', P.swim ? P.sph : P.ph, P.amt);
}
function jump() { if (P.swim) return stroke(); if (!P.air && !menuOpen()) { P.vy = 5.3; P.air = true; P.y += .02; Snd.noise(.08, 600, .05); } }

/* ---------- collectibles ---------- */
const freeSpot = (x, z, m = .9) => { for (let i = 0; i < 260; i++) { const a = i * 2.4, r = Math.sqrt(i) * .55, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (!canStand(u, v) || lakeD(u, v) < 1 || lineDist(u, v, PARK, true) < 1.5) continue; let ok = true; for (const s of solidsNear(u, v)) if (dist(u, v, s[0], s[1]) < s[2] + m) { ok = false; break; } if (ok) return [u, v]; } return [x, z]; };
const LEAVES = (() => { const top = FLAGPOS[9], o = [[top[0], top[2]], [-99.6, 100.6], [-134, 67.6]], r = rng(41); for (let i = 0; i < 40000 && o.length < 30; i++) { const x = -315 + r() * 575, z = -405 + r() * 725, gap = o.length < 24 ? 48 : 34; if (!canStand(x, z) || lakeD(x, z) < 2.5 || lineDist(x, z, PARK, true) < 3 || o.some(q => dist(x, z, ...q) < gap)) continue; o.push(freeSpot(x, z, 1.1)); } return o; })();
const TURTLES = [...LOGS.map(l => [l[0], l[1]]), [-220.4, 7], freeSpot(-83, 163), freeSpot(201, -161)];
const PLAQ = [
  ['Digging a lake', 'Excavation started in September 1976 and finished in November 1977. Everything you see here was farmland first.', -122, 103],
  ['Orchard country', 'The lake sits on the former Isaac Wylie property. A small creek ran just south of its apple orchards, which is why this site was picked.', -78, -190],
  ['A lake with a job', 'Lake Aquitaine is a stormwater pond. Rain from the surrounding streets collects here and is cleaned before it reaches the Credit River.', 60, -218],
  ['The settling pool', 'The west arm covers about an acre. Silt sinks here first, then clearer water slips over the low weir into the main lake.', -152, 90],
  ['Planting day', 'The first landscaping plan called for 1,265 trees and more than 15,000 shrubs. Many of the maples on the slopes date from then.', 92, -285],
  ['A planned town', 'Meadowvale was announced in April 1969 as a complete new community. This park was among the first features of its master plan.', 176, -160],
  ['The community centre', 'Meadowvale Community Centre opened in January 1982. It closed in 2014, was rebuilt and expanded, and reopened in 2016.', -146, 150],
  ['What swims below', 'The City lists largemouth bass, smallmouth bass, rock bass, perch and crappie here. The water is up to about five metres deep.', 70, 60]
].map(p => { const [x, z] = freeSpot(p[2], p[3], 1.3); return { t: p[0], d: p[1], x, z }; });
const leafM = LEAVES.map(([x, z], i) => { const m = mesh(leafGeo, new THREE.MeshLambertMaterial({ color: '#f0a02c', emissive: '#b8480c', emissiveIntensity: .55 }), x, groundAt(x, z) + 1, z, .62); m.visible = !S.leaves.includes(i); scene.add(m); return m; });
const turtM = TURTLES.map(([x, z], i) => { const g = new THREE.Group(), c = ['#d8402a', '#f2b33d', '#3b9aa8', '#8b5fa8', '#5f9a48', '#e07b9a'][i]; g.add(mesh(ballG, c, 0, .16, 0, .26, .17, .3)); g.add(mesh(ballG, '#f4f1e6', 0, .3, 0, .1, .04, .1)); g.add(mesh(ballG, '#87a86a', 0, .16, .34, .09)); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(mesh(ballG, '#87a86a', a * .2, .06, b * .18, .08, .05, .1)); g.position.set(x, groundAt(x, z), z); g.rotation.y = i * 1.3; g.visible = !S.turtles.includes(i); scene.add(g); return g; });
{ const k = new Kit(); PLAQ.forEach((p, i) => { const y = hAt(p.x, p.z); k.add(gIco(1), '#8f8d86', p.x, y + .3, p.z, .75, .55, .55, i); k.box(.62, .4, .05, '#b98a3e', p.x, y + .78, p.z, i, -.5); addSolid(p.x, p.z, .6, 1.2); }); scene.add(k.mesh()); }
// ducklings
const MUM = freeSpot(-22, 137.5), mum = goose(.62, true); mum.position.set(MUM[0], hAt(...MUM), MUM[1]); PLACES.ducks.x = MUM[0]; PLACES.ducks.z = MUM[1];
const DUCKS = [[-62, -300], [186, -138], [-206, 28], [74, 40], [96, -174]].map((p, i) => { const [x, z] = freeSpot(...p), g = goose(.32, true, true); return { g, x, z, i, home: S.ducks.includes(i), f: false }; });
const trail = [];
function tickDucks(dt) {
  const t = U.uT.value; mum.userData.h.rotation.x = Math.sin(t) * .2; mum.rotation.y = Math.sin(t * .3) * .8; if (!trail.length || dist(P.x, P.z, trail[0][0], trail[0][1]) > .3) { trail.unshift([P.x, P.z, P.y]); if (trail.length > 60) trail.pop(); } let n = 0;
  for (const d of DUCKS) {
    if (d.home) { const a = d.i * 1.25 + Math.sin(t * .4 + d.i) * .5; d.x = MUM[0] + Math.cos(a) * .9; d.z = MUM[1] + Math.sin(a) * .9; d.g.position.set(d.x, hAt(d.x, d.z) + Math.abs(Math.sin(t * 5 + d.i * 2)) * .03, d.z); d.g.rotation.y = -a; continue; }
    const D = dist(P.x, P.z, d.x, d.z); if (!d.f) { d.g.visible = D < 120; d.g.position.set(d.x, hAt(d.x, d.z) + Math.max(0, Math.sin(t * 4)) * .06, d.z); d.g.rotation.y = t * .6; if (D < 22 && Math.random() < dt * .8) Snd.tone(1900, .07, { g: .05 * (1 - D / 24), to: 2500 }); if (D < 2) { d.f = true; Snd.good(); toast('The duckling hops after you. Take it back to its mother by the south shore.', 'Peep!'); S.seen.ducks = 1; hud(); } continue; }
    const q = trail[Math.min(trail.length - 1, 5 + n * 3)]; n++; const ox = d.x, oz = d.z; d.x = lerp(d.x, q[0], Math.min(1, dt * 7)); d.z = lerp(d.z, q[1], Math.min(1, dt * 7)); const mv = dist(ox, oz, d.x, d.z) / Math.max(dt, .001); d.g.visible = true; d.g.position.set(d.x, Math.max(-.08, groundAt(d.x, d.z, q[2] + .5)) + (mv > .3 ? Math.abs(Math.sin(t * 14 + d.i)) * .07 : 0), d.z); if (mv > .2) d.g.rotation.y = Math.atan2(d.x - ox, d.z - oz);
    if (dist(d.x, d.z, ...MUM) < 5) { d.home = true; d.f = false; S.ducks.push(d.i); Snd.quack(); Snd.medal(); S.seen.ducks = 1; const c = S.ducks.length; S.medals.ducks = c >= 5 ? 3 : c >= 3 ? 2 : 1; toast(c === 5 ? 'All five are home. Mum looks very relieved.' : `${c} of 5 ducklings home.`); puff(MUM[0], hAt(...MUM) + .6, MUM[1], { n: 24, sp: 3, s: .15, cols: FEST }); save(); hud(); checkFinale(); }
  }
}

/* ---------- interaction ---------- */
let near = null; const LISTED = Object.keys(PLACES).filter(k => !PLACES[k].fit);
function findNear() {
  if (G || menuOpen() || !started) return null; let b = null, bd = 9; const c = (x, z, r, o) => { const d = dist(P.x, P.z, x, z); if (d < r && d - r * .3 < bd) { bd = d - r * .3; b = o; } };
  for (const id in PLACES) { const p = PLACES[id], D = dist(P.x, P.z, p.x, p.z); if (!S.seen[id] && D < (p.hid ? 9 : 14) && !(id === 'lanterns' && U.uNight.value < .5)) { S.seen[id] = 1; toast(p.hid ? `Secret found: ${p.n}. ${p.d}` : `${p.n} added to your map.`); Snd.leaf(); hud(); save(); } if (id === 'ducks') continue; if (id === 'lanterns' && U.uNight.value < .5) { c(p.x, p.z, 2.6, { t: 'Look at the unlit lanterns', f: () => toast('Four coloured lanterns hang here, unlit. Maybe after dark.') }); continue; } c(p.x, p.z, p.fit ? 2.6 : 3.4, { t: `${p.fit ? 'Use the' : 'Play'} ${p.fit ? p.n.toLowerCase() : p.n.toLowerCase()}`, f: () => startGame(id) }); }
  for (const n of NPCS) c(n.x, n.z, 2.3, { t: `Talk to the ${n.name.toLowerCase()}`, f: () => { toast(n.lines[n.i++ % n.lines.length], n.name); n.talk = 4; Snd.click(); } });
  PLAQ.forEach((p, i) => c(p.x, p.z, 2.3, { t: 'Read the plaque', f: () => { const nw = !S.plaques.includes(i); if (nw) { S.plaques.push(i); Snd.leaf(); save(); checkFinale(); hud(); } showCard(p.t, p.d, `Plaque ${S.plaques.length} of ${PLAQ.length} found`); } }));
  for (const q of BENCH) c(q.x, q.z, 1.7, { t: 'Rest until ' + (S.hour > 5.5 && S.hour < 19.5 ? 'evening' : 'morning'), f: () => { const h = S.hour > 5.5 && S.hour < 19.5 ? 21 : 9; $('fade').classList.add('on'); setTimeout(() => { S.hour = h; P.st = 1; setTimeout(() => $('fade').classList.remove('on'), 250); }, 550); } });
  return b;
}
function interact() { Snd.init(); if (near && !G) near.f(); }
function tickPickups(dt) {
  const t = U.uT.value; leafM.forEach((m, i) => { if (!m.visible) return; const D = dist(P.x, P.z, ...LEAVES[i]); if (D > 160) return; m.rotation.y = t * 1.6 + i; m.position.y = groundAt(...LEAVES[i]) + 1 + Math.sin(t * 2 + i) * .12; if (D < 1.15 && Math.abs(P.y + .9 - m.position.y) < 1.4) { m.visible = false; S.leaves.push(i); Snd.leaf(); puff(m.position.x, m.position.y, m.position.z, { n: 18, sp: 3, g: 3, s: .16, cols: ['#f0a02c', '#d8402a', '#fff'] }); const n = S.leaves.length, u = { 8: 'Straw hat', 18: 'Red toque', 30: 'Maple crown' }[n]; toast(u ? `${n} golden leaves. ${u} unlocked, wear it from the journal.` : `Golden leaf ${n} of ${LEAVES.length}.`); save(); hud(); checkFinale(); } });
  turtM.forEach((m, i) => { if (m.visible && dist(P.x, P.z, ...TURTLES[i]) < 1.5 && Math.abs(P.y - m.position.y) < 1.8) { m.visible = false; S.turtles.push(i); Snd.leaf(); puff(m.position.x, m.position.y + .3, m.position.z, { n: 18, sp: 3, s: .15, cols: FEST }); toast(`Painted turtle ${S.turtles.length} of ${TURTLES.length}.`); save(); hud(); checkFinale(); } });
}
const MEDAL_IDS = Object.keys(PLACES), total = () => { const g = MEDAL_IDS.filter(i => S.medals[i]).length; return Math.floor((S.leaves.length + S.plaques.length * 2 + S.turtles.length * 2 + g * 3) / (LEAVES.length + PLAQ.length * 2 + TURTLES.length * 2 + MEDAL_IDS.length * 3) * 100); };
function checkFinale() { if (total() === 100 && !S.finale) { S.finale = true; S.hour = 21.2; save(); fireworks(34); setTimeout(() => toast('You have seen everything Lake Aquitaine has to offer. Look up.'), 1500); } }

/* ---------- interface ---------- */
let started = false; const dlg = ['mapD', 'jourD', 'cardD', 'helpD'].map($), menuOpen = () => dlg.some(d => d.open);
function openD(id) { dlg.forEach(d => d.open && d.close()); $(id).showModal(); Snd.click(); for (const k in keys) keys[k] = false; In.mx = In.mz = 0; }
dlg.forEach(d => { d.querySelector('.x').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); }; });
function hud() { $('cLeaf').textContent = `${S.leaves.length}/${LEAVES.length}`; $('cPlaq').textContent = `${S.plaques.length}/${PLAQ.length}`; $('cTurt').textContent = `${S.turtles.length}/${TURTLES.length}`; $('cPct').textContent = total() + '%'; }
function showCard(t, d, foot, btns = []) { $('cardT').textContent = t; $('cardD_').textContent = d; $('cardF').textContent = foot || ''; $('cardB').textContent = ''; for (const [l, f] of btns) { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.onclick = () => { $('cardD').close(); f(); }; $('cardB').append(b); } openD('cardD'); }
function showResult(n, m, text, nw, id) { showCard(m ? `${MEDAL[m]}: ${n}` : n, text, m && nw ? 'New medal earned' : '', [['Play again', () => startGame(id)], ['Keep walking', () => { }]]); $('cardD').dataset.m = m; }
const mapCv = (() => { const s = 1.6, X = -330, Z = -425, c = mkCanvas(610 * s, 770 * s), g = c.getContext('2d'), tr = (p, cl) => { g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((q[0] - X) * s, (q[1] - Z) * s)); if (cl) g.closePath(); }; g.fillStyle = '#dfe3dc'; g.fillRect(0, 0, c.width, c.height); g.lineJoin = g.lineCap = 'round';
  MAP.roads.forEach(r => { tr(r.p); g.strokeStyle = '#fff'; g.lineWidth = r.w * s; g.stroke(); }); tr(PARK, 1); g.fillStyle = '#a9c98a'; g.fill(); MAP.buildings.forEach(b => { tr(b.p, 1); g.fillStyle = '#c3bdb3'; g.fill(); }); MAP.pitches.forEach(p => { tr(p, 1); g.fillStyle = '#95ba77'; g.fill(); }); for (const [p, k] of [[MAP.playground, '#d9b34a'], [MAP.splash, '#dd8a50'], [MAP.court, '#5a4fae']]) { tr(p, 1); g.fillStyle = k; g.fill(); } tr(LAKE, 1); g.fillStyle = '#2c8794'; g.fill(); MAP.paths.forEach(p => { if (!p.p.some(q => inPark(...q))) return; tr(p.p); g.strokeStyle = '#fffdf6'; g.lineWidth = pathW(p) * s; g.stroke(); }); MAP.dams.filter(d => d.length < 3).forEach(d => { tr(d); g.strokeStyle = '#eee'; g.lineWidth = 3; g.stroke(); }); tr(pier, 1); g.fillStyle = '#c7a678'; g.fill(); tr(PARK, 1); g.strokeStyle = '#0c4a50'; g.lineWidth = 2.5; g.setLineDash([9, 7]); g.stroke(); return Object.assign(c, { s, X, Z }); })();
const mini = $('mini'), mg = mini.getContext('2d');
function drawMini() { const n = mini.width, z = 1.05, M = mapCv, k = n / 2; mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, n, n); mg.save(); mg.beginPath(); mg.arc(k, k, k - 3, 0, TAU); mg.clip(); mg.fillStyle = '#dfe3dc'; mg.fillRect(0, 0, n, n); mg.drawImage(M, k - (P.x - M.X) * M.s * z, k - (P.z - M.Z) * M.s * z, M.width * z, M.height * z); const dot = (x, y, c, r) => { let a = (x - P.x) * M.s * z, b = (y - P.z) * M.s * z; const l = Math.hypot(a, b), m = k - 12; if (r > 7 && l > m) { a *= m / l; b *= m / l; } mg.beginPath(); mg.arc(k + a, k + b, r, 0, TAU); mg.fillStyle = c; mg.fill(); mg.lineWidth = 2; mg.strokeStyle = '#fff'; mg.stroke(); };
  for (const id in PLACES) if (S.seen[id]) dot(PLACES[id].x, PLACES[id].z, S.medals[id] ? '#0c6a70' : '#6d7f80', 6); LEAVES.forEach((l, i) => { if (leafM[i].visible && dist(P.x, P.z, ...l) < 42) dot(l[0], l[1], '#f0a02c', 5); }); const t = G && G.target && G.target(); if (t) dot(t[0], t[1], '#d8402a', 9); mg.translate(k, k); mg.rotate(Math.PI - P.a); mg.beginPath(); mg.moveTo(0, -11); mg.lineTo(8, 9); mg.lineTo(0, 4); mg.lineTo(-8, 9); mg.closePath(); mg.fillStyle = '#d8402a'; mg.fill(); mg.strokeStyle = '#fff'; mg.lineWidth = 2.5; mg.stroke(); mg.restore(); mg.beginPath(); mg.arc(k, k, k - 3, 0, TAU); mg.lineWidth = 6; mg.strokeStyle = '#fff'; mg.stroke(); }
let sel = null;
function openMap() {
  const box = $('mapBox'), M = mapCv; box.querySelectorAll('button,i').forEach(e => e.remove()); if (!M.isConnected) { M.setAttribute('role', 'img'); M.setAttribute('aria-label', 'Map of Lake Aquitaine Park'); box.prepend(M); } const at = (e, x, z) => { e.style.left = (x - M.X) * M.s / M.width * 100 + '%'; e.style.top = (z - M.Z) * M.s / M.height * 100 + '%'; box.append(e); };
  const list = $('mapL'); list.textContent = ''; const choose = id => { sel = id; const p = PLACES[id]; box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); list.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); $('mapN').textContent = p.n; $('mapT').textContent = p.d || 'One of six stations around the loop. A medal here raises your stamina and top speed.'; $('go').disabled = !S.seen[id]; $('go').textContent = S.seen[id] ? 'Go here' : 'Walk here once to unlock'; };
  for (const id in PLACES) { const p = PLACES[id]; if (p.hid && !S.seen[id]) continue; const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.className = (S.medals[id] ? 'done' : '') + (S.seen[id] ? ' seen' : ''); b.setAttribute('aria-label', p.n); b.title = p.n; b.onclick = () => choose(id); at(b, p.x, p.z); const l = document.createElement('button'); l.type = 'button'; l.dataset.id = id; l.textContent = p.n + (S.medals[id] ? `, ${MEDAL[S.medals[id]].toLowerCase()}` : ''); l.onclick = () => choose(id); list.append(l); }
  const y = document.createElement('i'); y.title = 'You are here'; at(y, P.x, P.z); choose(sel && (S.seen[sel] || !PLACES[sel].hid) ? sel : 'dock'); openD('mapD');
}
$('go').onclick = () => { const p = PLACES[sel]; if (!p || !S.seen[sel]) return; if (G) endGame(); $('mapD').close(); $('fade').classList.add('on'); setTimeout(() => { const [x, z] = sel === 'dock' ? [-99, 103] : sel === 'lanterns' ? [-64, 128] : freeSpot(p.x + (p.fit ? 0 : 1.2), p.z + (p.fit ? 2.4 : 1), .5); P.x = x; P.z = z; P.y = groundAt(x, z); P.v.set(0, 0, 0); P.vy = 0; P.air = false; trail.length = 0; snapCam(); setTimeout(() => $('fade').classList.remove('on'), 150); }, 420); };
function openJournal() {
  const el = (t, x, c) => { const e = document.createElement(t); if (x !== undefined) e.textContent = x; if (c) e.className = c; return e; }, J = $('jour'); J.textContent = ''; $('jPct').textContent = `${total()}% of the park complete`;
  const sec = (h, rows) => { const s = el('section'); s.append(el('h3', h)); const d = el('dl'); rows.forEach(([a, b, on]) => { const r = el('div', undefined, on ? 'on' : ''); r.append(el('dt', a), el('dd', b)); d.append(r); }); s.append(d); J.append(s); };
  const bf = { swim: fmtTime, loop: fmtTime, play: fmtTime, disc: v => v + ' throws', hoops: v => v + ' pts', kicks: v => v + ' of 5', splash: v => v + ' jets', stones: v => v + ' skips', lanterns: v => v + ' in a row' };
  sec('Activities', LISTED.map(i => [S.seen[i] || !PLACES[i].hid ? PLACES[i].n : 'Undiscovered secret', (S.medals[i] ? MEDAL[S.medals[i]] : 'No medal') + (S.best[i] !== undefined && bf[i] ? `, ${bf[i](S.best[i])}` : ''), S.medals[i]])); sec('Exercise circuit', FIT.map(i => [PLACES[i].n, S.medals[i] ? MEDAL[S.medals[i]] : 'Not done', S.medals[i]])); sec('Fish landed', FISH.map(f => [f.n, S.fish[f.n] ? S.fish[f.n] + ' cm' : 'Not caught', S.fish[f.n]])); sec('Heritage plaques', PLAQ.map((p, i) => [S.plaques.includes(i) ? p.t : 'Not found yet', S.plaques.includes(i) ? 'Read' : '', S.plaques.includes(i)]));
  const s = el('section'); s.append(el('h3', 'Hats')); const w = el('div', undefined, 'hats'), ok = { none: 1, straw: S.leaves.length >= 8, toque: S.leaves.length >= 18, crown: S.leaves.length >= 30, goose: S.hats }, how = { straw: '8 leaves', toque: '18 leaves', crown: '30 leaves', goose: 'a secret' }; for (const h in HATS) { const b = el('button', ok[h] ? HATS[h] : `${HATS[h]}: needs ${how[h]}`); b.type = 'button'; b.disabled = !ok[h]; b.setAttribute('aria-pressed', S.hat === h); b.onclick = () => { S.hat = h; setHat(P.g.userData, h); save(); openJournal(); }; w.append(b); } s.append(w); J.append(s); openD('jourD');
}
$('bMap').onclick = openMap; $('miniB').onclick = openMap; $('bJour').onclick = openJournal; $('bHelp').onclick = () => openD('helpD'); const muteB = $('bMute'), muteL = () => muteB.textContent = S.mute ? 'Sound off' : 'Sound on'; muteL(); muteB.onclick = () => { Snd.init(); Snd.mute(!S.mute); muteL(); };
$('leave').onclick = () => endGame(); $('prompt').onclick = interact; let resetArm = 0; $('reset').onclick = e => { if (!resetArm) { resetArm = 1; e.target.textContent = 'Tap again to erase all progress'; setTimeout(() => { resetArm = 0; e.target.textContent = 'Erase progress'; }, 3500); return; } wiped = true; try { localStorage.removeItem(SAVE_KEY); } catch (x) { } location.reload(); }; let wiped = false;

/* ---------- keyboard, mouse, touch ---------- */
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const readKeys = () => { let x = 0, z = 0; for (const k in MOVE) if (keys[k]) { x += MOVE[k][0]; z += MOVE[k][1]; } In.mx = clamp(x, -1, 1); In.mz = clamp(z, -1, 1); In.run = keys.ShiftLeft || keys.ShiftRight || runLock; };
let runLock = false;
addEventListener('keydown', e => { if (!started || e.ctrlKey || e.metaKey || e.altKey) return; if (menuOpen()) { if (!e.repeat && ((e.code === 'KeyM' && $('mapD').open) || (e.code === 'KeyJ' && $('jourD').open))) dlg.forEach(d => d.open && d.close()); return; } if (e.code in MOVE || e.code === 'Space') e.preventDefault(); if (e.repeat) return; keys[e.code] = true; readKeys(); if (e.code === 'Space') G && (G.lock || G.id === 'swim') ? actDown() : jump(); if (e.code === 'KeyE') G && G.lock ? actDown() : interact(); if (e.code === 'KeyF') { statEl.hidden = !statEl.hidden; statA = []; } if (e.code === 'KeyM') openMap(); if (e.code === 'KeyJ') openJournal(); if (e.code === 'Escape' && G) endGame(); if (G && G.digit && /^Digit[1-9]/.test(e.code)) G.digit(+e.code[5] - 1); });
addEventListener('keyup', e => { keys[e.code] = false; readKeys(); if (e.code === 'Space' || e.code === 'KeyE') actUp(); }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; readKeys(); actUp(); });
onPress.push(() => G && G.press && G.press()); onRelease.push(() => G && G.release && G.release());
const V = $('view'), ptr = new Map(), stick = $('stick'), nub = $('nub');
V.addEventListener('pointerdown', e => { Snd.init(); if (!started) return; try { V.setPointerCapture(e.pointerId); } catch (x) { } const left = e.clientX < innerWidth * .42, touch = e.pointerType !== 'mouse', needStick = !G || !G.lock || G.id === 'disc'; const o = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, m: 'look' }; if (touch && left && needStick) { o.m = 'stick'; stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; nub.style.transform = ''; } else if (G && G.lock && G.press) { o.m = 'act'; actDown(); } ptr.set(e.pointerId, o); });
V.addEventListener('pointermove', e => { const o = ptr.get(e.pointerId); if (!o) return; if (o.m === 'look') { cam.ty -= (e.clientX - o.x) * .0052; cam.tp += (e.clientY - o.y) * .0036; cam.idle = 0; } if (o.m === 'stick') { let a = (e.clientX - o.sx) / 52, b = (e.clientY - o.sy) / 52; const l = Math.hypot(a, b); if (l > 1) { a /= l; b /= l; } In.mx = a; In.mz = b; In.stickRun = l > 1.45; nub.style.transform = `translate(${a * 40}px,${b * 40}px)`; } o.x = e.clientX; o.y = e.clientY; });
const up = e => { const o = ptr.get(e.pointerId); if (!o) return; ptr.delete(e.pointerId); if (o.m === 'stick') { In.mx = In.mz = 0; In.stickRun = false; stick.hidden = true; } if (o.m === 'act') actUp(); }; V.addEventListener('pointerup', up); V.addEventListener('pointercancel', up); V.addEventListener('contextmenu', e => e.preventDefault()); V.addEventListener('wheel', e => { cam.d = clamp(cam.d + e.deltaY * .006, 3, 13); }, { passive: true });
$('tJump').addEventListener('pointerdown', e => { e.preventDefault(); Snd.init(); G && (G.lock || G.id === 'swim') ? actDown() : jump(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('tJump').addEventListener(t, actUp); $('tRun').onclick = () => { runLock = !runLock; $('tRun').setAttribute('aria-pressed', runLock); In.run = runLock; }; if (COARSE) document.body.classList.add('touch'); addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

/* ---------- camera ---------- */
const look = V3(0, 0, 0), cp = V3(0, 0, 0); let snap = true, camY = 0, camD = 6, camH = 0, side = 0, blend = 0; const from = V3(0, 0, 0), ease = (r, dt) => 1 - Math.exp(-r * dt); const snapCam = () => snap = true;
function tickCam(dt) {
  if (snap) cam.ty = cam.tp = 0; else { const k = ease(26, dt); cam.yaw += cam.ty * k; cam.pitch = clamp(cam.pitch + cam.tp * k, -.12, 1.25); cam.ty -= cam.ty * k; cam.tp -= cam.tp * k; } U.uGr.value = 1 - smooth(cam.pitch, .7, 1); grassM.visible = U.uGr.value > .02; U.uCd.value = started ? camD : 0; U.uOv.value = started ? smooth(cam.pitch, .5, .8) : 0;
  const o = G && G.cam && G.cam(); if (o) { const k = Math.min(1, dt * 6); cp.lerp(o.p, k); cp.y = Math.max(cp.y, groundAt(cp.x, cp.z) + .5); look.lerp(o.l, Math.min(1, dt * 10)); camera.position.copy(cp); camera.lookAt(look); blend = 1; from.copy(cp); return; }
  if (!started) { const t = U.uT.value * .025, r = 74; cp.set(-28 + Math.sin(t + 2.5) * r, 20, 78 + Math.cos(t + 2.5) * r * .8); camera.position.copy(cp); look.set(-38, 1.5, 88); camera.lookAt(look); return; }
  cam.idle += dt; const spd = Math.hypot(P.v.x, P.v.z); if (cam.idle > 1.1 && spd > 1.5 && !(G && G.lock) && In.mz < .5) cam.yaw += angDiff(cam.yaw, P.a) * ease(.8, dt) * (1 - smooth(cam.pitch, .55, .95));
  const lock = G && G.lock, d = (lock && P.mode && P.mode[0] === 'fish' ? 4.6 : lock && P.mode && P.mode[0][0] === 'm' ? 4 : cam.d) * (innerWidth < innerHeight ? 1.12 : 1), h = P.swim ? 1.25 : 1.55;
  // Horizontal position is locked to the player; only height, zoom and shoulder offset are eased, so uneven frames cannot shake the view
  side = snap ? (lock ? .7 : 0) : lerp(side, lock ? .7 : 0, ease(6, dt)); const fx = P.x + Math.cos(cam.yaw) * side, fz = P.z - Math.sin(cam.yaw) * side; camY = snap ? P.y + h : lerp(camY, P.y + h, ease(P.air ? 5 : 7, dt));
  const c = Math.cos(cam.pitch), s = Math.sin(cam.pitch), sx = Math.sin(cam.yaw) * c, sz = Math.cos(cam.yaw) * c; let D = d; while (D > 1.4 && inBuilding(fx - sx * D, fz - sz * D)) D -= .25; camD = snap ? D : lerp(camD, D, ease(D < camD ? 14 : 4, dt));
  const x = fx - sx * camD, z = fz - sz * camD, want = camY + s * camD, lift = Math.max(0, Math.max(groundAt(x, z), 0) + .35 - want); camH = snap ? lift : lerp(camH, lift, ease(8, dt)); cp.set(x, want + camH, z); look.set(fx, camY, fz); snap = false;
  if (blend > 0) { blend = Math.max(0, blend - dt * 2.2); cp.lerp(from, blend * blend * (3 - 2 * blend)); } camera.position.copy(cp); camera.lookAt(look);
}

/* ---------- shadows ---------- */
// Scenery shadows are drawn into a spare map a few pieces per frame, then swapped in whole, so no single frame pays for them
const SH = { half: 50, n: LIGHT ? 1536 : 2048, x: 1e9, z: 1e9, h: -9, q: null, c: V3(0, 0, 0), scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 420), list: [] };
{
  const dm = side => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, blending: THREE.NoBlending, side }), back = dm(THREE.BackSide), both = dm(THREE.DoubleSide), rt = () => new THREE.WebGLRenderTarget(SH.n, SH.n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  SH.back = rt(); SH.spare = rt(); SH.scene.matrixWorldAutoUpdate = false; scene.updateMatrixWorld(true); const lod = new Map(LODS.map(o => [o.m, o])), src = [], s = new THREE.Sphere();
  scene.traverse(m => { if (!m.isMesh || !m.castShadow) return; const o = lod.get(m); if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); s.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld); if (o || s.radius > .8) src.push([m, o ? o.far || o.geo || m.geometry : m.geometry, o ? o.x : s.center.x, o ? o.z : s.center.z, o ? o.r : s.radius]); });
  for (const [m, g, x, z, r] of src) { const mat = m.material.side === THREE.DoubleSide ? both : back; let c; if (m.isInstancedMesh) { c = new THREE.InstancedMesh(g, mat, 0); c.instanceMatrix = m.instanceMatrix; c.count = m.count; c.boundingSphere = m.boundingSphere; } else c = new THREE.Mesh(g, mat); c.matrixAutoUpdate = false; c.matrixWorld.copy(m.matrixWorld); c.visible = false; SH.scene.add(c); SH.list.push({ c, x, z, r, t: (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.count || 1) }); }
  sun.shadow.mapSize.setScalar(SH.n); sun.shadow.bias = -.00037;
}
function beginShadow(x, z) {
  const d = U.uSun.value, C = SH.cam, t = V3(x, 0, z), R = V3(0, 0, 0), Up = V3(0, 0, 0), B = V3(0, 0, 0); C.position.copy(t).addScaledVector(d, 210); C.lookAt(t); C.updateMatrix(); C.matrix.extractBasis(R, Up, B);
  const px = 2 * SH.half / SH.n, off = V3(0, 0, 0); for (const a of [R, Up]) { const k = t.dot(a); off.addScaledVector(a, Math.round(k / px) * px - k); } C.position.add(off); C.updateMatrixWorld();
  SH.x = x; SH.z = z; SH.h = S.hour; SH.q = SH.list.filter(o => dist(x, z, o.x, o.z) < o.r + 85); SH.first = true;
}
function drawShadow(budget) {
  const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear, on = []; let t = 0; while (SH.q.length && (t < budget || !on.length)) { const o = SH.q.pop(); o.c.visible = true; t += o.t; on.push(o); }
  renderer.setRenderTarget(SH.back); renderer.autoClear = false; if (SH.first) { renderer.setClearColor(0xffffff, 1); renderer.clear(); SH.first = false; } renderer.render(SH.scene, SH.cam); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.setClearColor(cc, ca); on.forEach(o => { o.c.visible = false; });
  if (!SH.q.length) { SH.q = null; const m = sun.shadow.matrix; m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); m.multiply(SH.cam.projectionMatrix).multiply(SH.cam.matrixWorldInverse); sun.shadow.map = SH.back; [SH.back, SH.spare] = [SH.spare, SH.back]; }
}
function tickShadow(x, z) {
  const d = dist(x, z, SH.x, SH.z); if (d > 38) { beginShadow(x, z); drawShadow(1e9); return; }
  if (!SH.q && (d > 12 || Math.abs(S.hour - SH.h) > .05)) beginShadow(x, z); if (SH.q) drawShadow(5000);
}

/* ---------- quality ---------- */
// Watches for uneven frames, not just slow ones: draws fewer pixels first, and if that cannot hold the pace settles on an even 30
const Q = { raw: [], cap: false, hits: [], last: 0, wait: 0 };
function tickQuality(raw) {
  if (!started || raw > .25 || menuOpen()) { Q.raw.length = 0; return; } if ((Q.wait -= raw) > 0) return; Q.raw.push(raw); if (Q.raw.length < 75 || Q.cap) { if (Q.cap) Q.raw.length = 0; return; }
  const s = [...Q.raw].sort((a, b) => a - b), beat = Math.max(s[7], 1 / 62), late = Q.raw.filter(r => r > beat * 1.45).length / 75, mid = s[37]; Q.raw.length = 0; if (late < .1 && mid < .021) { Q.hits.length = 0; return; }
  Q.hits.push(mid + late * .02); if (Q.hits.length < 2) return; const now = Math.min(...Q.hits); Q.hits.length = 0;
  if (qScale > .36) { qScale *= .7; Q.wait = .6; resize(); } else { Q.cap = true; qScale = .7; resize(); } Q.was = now;
}
const statEl = document.createElement('div'); statEl.id = 'stats'; statEl.hidden = true; document.body.append(statEl); let statA = [];
function tickStats(raw) { if (statEl.hidden) return; statA.push(raw * 1000); if (statA.length < 60) return; const s = [...statA].sort((a, b) => a - b); statEl.textContent = `${Math.round(60000 / statA.reduce((a, b) => a + b))} fps, slowest ${Math.round(s[59])} ms, ${statA.filter(v => v > s[20] * 1.45).length} late of 60. ${$('view').width} x ${$('view').height}${Q.cap ? ', steady 30' : ''}. ${GPU.replace(/ANGLE \(|Direct3D.*|\(0x.*?\)/g, '').slice(0, 60)}`; statA = []; }

/* ---------- frame ---------- */
const dts = [];
let last = performance.now(), hudT = 0, saveT = 0, lodT = 9;
function step(dt) {
  U.uT.value += dt; const paused = started && menuOpen(); if (started && !paused) S.hour = (S.hour + dt * .014) % 24;
  if (!paused) { if (!(G && G.lock)) movePlayer(dt); else P.y = P.y; if (G) G.update(dt); if (P.mode) pose(P.g, ...P.mode); tickDucks(dt); if (started) tickPickups(dt); tickBirds(dt, P.x, P.z, started ? Math.hypot(P.v.x, P.v.z) : 0); tickNPC(dt, P.x, P.z); tickShows(dt); tickParticles(dt); }
  P.g.position.set(P.x, P.y, P.z); P.g.rotation.y = P.a; U.uPl.value.set(started ? P.x : -60, P.y, started ? P.z : 110);
  if (!paused && dist(P.x, P.z, ...FOUNTAIN) < 260) for (let i = 0; i < 3; i++) if (Math.random() < .75) puff(FOUNTAIN[0], .2, FOUNTAIN[1], { up: 11, sp: 1.7, s: .42, t: 2.1, d: .1, col: '#e6f3f3' });
  if (U.uNight.value > .5 && Math.random() < dt * 14) { const a = rand(TAU), r = rand(3, 20), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (lakeD(x, z) > .5) puff(x, hAt(x, z) + rand(.3, 1.6), z, { sp: .5, g: -.1, s: .09, t: 2.6, col: '#d7e86a' }); }
  tickCam(dt); setTime(S.hour, started ? P.x : -60, started ? P.z : 110); Snd.tick(dt, U.uNight.value, smooth(lakeD(P.x, P.z), 25, 0)); sky.position.copy(camera.position);
  if (!paused) near = findNear(); const pr = $('prompt'); pr.hidden = !near; if (near && pr.dataset.t !== near.t) { pr.dataset.t = near.t; $('promptT').textContent = near.t; }
  if ((lodT += dt) > .4) { lodT = 0; tickLOD(camera.position.x, camera.position.z); }
  if ((hudT += dt) > .07 && started) { hudT = 0; drawMini(); const sw = P.swim, v = sw ? P.breath : P.st; $('stam').hidden = v > .985 || (G && G.id === 'swim'); $('stamF').style.width = v * 100 + '%'; $('stamF').classList.toggle('low', !!P.tired || v < .12); $('stamL').textContent = sw ? 'Breath' : 'Stamina'; const h = Math.floor(S.hour), m = Math.floor(S.hour % 1 * 6) * 10; $('clock').textContent = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`; }
  if ((saveT += dt) > 6 && started) { saveT = 0; if (!G && !P.swim) S.pos = [+P.x.toFixed(1), +P.z.toFixed(1)]; if (!wiped) save(); }
}
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden) { last = now; return; } if (Q.cap && now - last < 29) return; const raw = (now - last) / 1000; last = now; dts.push(Math.min(.05, raw)); if (dts.length > 10) dts.shift(); step(dts.reduce((a, b) => a + b) / dts.length); tickShadow(started ? P.x : -60, started ? P.z : 110); renderer.render(scene, camera);
  tickQuality(raw); tickStats(raw);
}
$('start').onclick = () => { Snd.init(); started = true; S.started = true; document.body.classList.add('on'); $('title').hidden = true; snapCam(); hud(); V.focus(); save(); if (!S.leaves.length && !Object.keys(S.medals).length) { toast(COARSE ? 'Left thumb walks, right thumb looks around. The fishing dock is straight ahead, along the boardwalk.' : 'WASD to walk, drag to look, Shift to run. The fishing dock is ahead, along the boardwalk.'); } };
$('start').textContent = S.started ? 'Keep exploring' : 'Start exploring'; $('start').disabled = false; $('load').hidden = true; hud(); setTime(S.hour, -60, 110); tickLOD(-60, 110); tickShadow(-60, 110); renderer.compile(scene, camera); requestAnimationFrame(frame);
