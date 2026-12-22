// People, birds and particles.
const lam = c => (lam[c] ??= new THREE.MeshLambertMaterial({ color: c }));
const mesh = (g, c, x, y, z, sx = 1, sy = sx, sz = sx) => { const m = new THREE.Mesh(g, typeof c === 'string' ? lam(c) : c); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = Math.max(sx, sy, sz) > .1; return m; };
const capG = (r, l) => geoCache['cap' + r + l] ??= new THREE.CapsuleGeometry(r, l, 3, 8), ballG = geoCache.ball = new THREE.SphereGeometry(1, 12, 8);
// Moving things get a soft contact shadow; the shadow map holds only still scenery, so it never has to chase them
const blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;void main(){float a=smoothstep(1.,.15,length(q))*.42;gl_FragColor=vec4(.05,.08,.06,a);}' }), blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
// Join the small parts of each limb into one mesh: same look, far fewer things to draw
function fuse(g) {
  g.children.filter(c => !c.isMesh).forEach(fuse); const ms = g.children.filter(c => c.isMesh && c.material.isMeshLambertMaterial && !c.material.vertexColors && !c.children.length); if (ms.length < 2) return; const k = new Kit(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of ms) { const G = m.geometry.index ? (m.geometry.userData.flat ??= m.geometry.toNonIndexed()) : m.geometry, p = G.attributes.position, n = G.attributes.normal, c = m.material.color; m.updateMatrix(); nm.getNormalMatrix(m.matrix); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); k.p.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); k.n.push(v.x, v.y, v.z); k.c.push(c.r, c.g, c.b); } g.remove(m); }
  const o = k.mesh(matVC, false); o.receiveShadow = false; g.add(o);
}
function soften(g, r) { fuse(g); g.traverse(o => { o.castShadow = false; }); const b = new THREE.Mesh(blobGeo, blobMat); b.scale.setScalar(r); b.position.y = .05; b.renderOrder = 1; g.add(b); return b; }
function person(o) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.position.y = .88; const P = { body };
  const limb = (par, x, y, r, l1, l2, c1, c2, end, ec) => { const a = new THREE.Group(); a.position.set(x, y, 0); par.add(a); a.add(mesh(capG(r, l1), c1, 0, -l1 / 2 - r * .4, 0)); const b = new THREE.Group(); b.position.y = -l1 - r; a.add(b); b.add(mesh(capG(r * .86, l2), c2, 0, -l2 / 2 - r * .3, 0)); b.add(mesh(ballG, ec, 0, -l2 - r * .9, end ? .05 : 0, end ? .075 : .06, end ? .055 : .065, end ? .14 : .055)); return [a, b]; };
  const torso = P.torso = new THREE.Group(); body.add(torso); torso.add(mesh(capG(.17, .3), o.top, 0, .28, 0, 1.08, 1, .8)); body.add(mesh(capG(.155, .08), o.bottom, 0, .02, 0, 1.05, 1, .85));
  if (o.pack) { torso.add(mesh(gBox(), o.pack, 0, .33, -.2, .3, .38, .16)); torso.add(mesh(gBox(), '#26292a', 0, .24, -.3, .2, .15, .05)); }
  const head = P.head = new THREE.Group(); head.position.y = .72; torso.add(head); head.add(mesh(capG(.05, .06), o.skin, 0, -.07, 0)); head.add(mesh(ballG, o.skin, 0, .1, 0, .135, .155, .14)); head.add(mesh(ballG, o.hair, 0, .145, -.025, .148, .135, .148)); if (o.long) head.add(mesh(ballG, o.hair, 0, .02, -.09, .12, .17, .07));
  for (const s of [-1, 1]) head.add(mesh(ballG, '#1d1a18', s * .05, .1, .128, .016, .022, .012)); head.add(mesh(ballG, o.skin, 0, .07, .14, .02, .022, .025));
  [P.aL, P.fL] = limb(torso, .235, .47, .055, .2, .2, o.top, o.sleeve || o.skin, 0, o.skin); [P.aR, P.fR] = limb(torso, -.235, .47, .055, .2, .2, o.top, o.sleeve || o.skin, 0, o.skin);
  [P.lL, P.kL] = limb(body, .09, 0, .075, .3, .3, o.bottom, o.shorts ? o.skin : o.bottom, 1, o.shoe || '#f0f0ec'); [P.lR, P.kR] = limb(body, -.09, 0, .075, .3, .3, o.bottom, o.shorts ? o.skin : o.bottom, 1, o.shoe || '#f0f0ec');
  P.hat = new THREE.Group(); P.hat.position.y = .2; head.add(P.hat); if (o.hat) setHat(P, o.hat); P.blob = soften(g, .55); g.userData = P; return g;
}
const HATS = { none: 'No hat', straw: 'Straw hat', toque: 'Red toque', goose: 'Goose hat', crown: 'Maple crown' };
function setHat(P, h) {
  P.hat.clear(); const a = m => { m.castShadow = false; P.hat.add(m); };
  if (h === 'straw') { a(mesh(gCyl(1, 8), '#dcc27a', 0, .02, 0, .27, .02, .27)); a(mesh(gCyl(.85, 8), '#dcc27a', 0, .08, 0, .15, .13, .15)); a(mesh(gCyl(1, 8), '#c4472f', 0, .045, 0, .155, .035, .155)); }
  if (h === 'toque') { a(mesh(ballG, '#c4372a', 0, 0, -.015, .16, .15, .16)); a(mesh(gCyl(1, 8), '#f1efe9', 0, -.01, -.01, .163, .06, .163)); a(mesh(ballG, '#f1efe9', 0, .17, -.015, .05)); }
  if (h === 'goose') { a(mesh(ballG, '#8a7458', 0, .05, -.03, .17, .1, .22)); a(mesh(capG(.03, .16), '#1f2020', 0, .2, .12)); a(mesh(ballG, '#1f2020', 0, .32, .15, .05, .05, .07)); a(mesh(ballG, '#f1efe9', 0, .305, .14, .053, .03, .05)); }
  if (h === 'crown') for (let i = 0; i < 9; i++) { const q = i / 9 * TAU, m = mesh(leafGeo, i % 2 ? '#e2562b' : '#e9a63a', Math.sin(q) * .15, .02, Math.cos(q) * .15, .3); m.rotation.y = q; a(m); }
}
// Poses: ph is the stride phase, a the strength
function pose(g, mode, ph = 0, a = 1) {
  const P = g.userData, s = Math.sin(ph), c = Math.cos(ph), z = o => o.rotation.set(0, 0, 0); [P.body, P.torso, P.head, P.aL, P.aR, P.fL, P.fR, P.lL, P.lR, P.kL, P.kR].forEach(z); P.body.position.y = .88; P.blob.visible = mode !== 'swim' && mode !== 'tread';
  if (mode === 'walk') { const k = lerp(.12, .95, a); P.lL.rotation.x = -s * k; P.lR.rotation.x = s * k; P.kL.rotation.x = Math.max(0, c) * k * 1.3; P.kR.rotation.x = Math.max(0, -c) * k * 1.3; P.aL.rotation.x = s * k * .9; P.aR.rotation.x = -s * k * .9; P.fL.rotation.x = P.fR.rotation.x = -.25 - a * 1.1; P.torso.rotation.x = a * .16; P.torso.rotation.y = s * .1 * a; P.body.position.y += s * s * .025 * a; P.aL.rotation.z = .1; P.aR.rotation.z = -.1; }
  else if (mode === 'idle') { P.torso.scale.y = 1 + Math.sin(ph) * .008; P.aL.rotation.z = .1; P.aR.rotation.z = -.1; P.fL.rotation.x = P.fR.rotation.x = -.15; P.head.rotation.y = Math.sin(ph * .3) * .25; }
  else if (mode === 'jump') { P.lL.rotation.x = -.7; P.kL.rotation.x = 1; P.lR.rotation.x = .2; P.kR.rotation.x = .5; P.aL.rotation.z = 1.1; P.aR.rotation.z = -1.1; }
  else if (mode === 'swim') { P.body.rotation.x = 1.42; P.body.position.y = .92; P.head.rotation.x = -.7; P.aL.rotation.x = -ph - 1; P.aR.rotation.x = -ph - 1 + Math.PI; P.lL.rotation.x = Math.sin(ph * 3) * .3; P.lR.rotation.x = -Math.sin(ph * 3) * .3; P.body.rotation.z = s * .12; }
  else if (mode === 'tread') { P.aL.rotation.z = 1.2 + s * .2; P.aR.rotation.z = -1.2 - s * .2; P.lL.rotation.x = s * .4; P.lR.rotation.x = -s * .4; P.body.position.y = .42; }
  else if (mode === 'fish') { P.aR.rotation.x = P.aL.rotation.x = -.95 - a * 1.1; P.fR.rotation.x = P.fL.rotation.x = -.7; P.aL.rotation.y = -.35; P.aR.rotation.y = .35; }
  else if (mode === 'hold') { P.aR.rotation.x = P.aL.rotation.x = -1.5; P.aL.rotation.y = -.2; P.aR.rotation.y = .2; }
  else if (mode === 'throw') { P.torso.rotation.y = -1.1 + a * 2; P.aR.rotation.x = -1.4; P.aR.rotation.y = 1.1 - a * 1.6; }
  else if (mode === 'shoot') { P.aL.rotation.x = P.aR.rotation.x = -1.6 - a * 1.2; P.fL.rotation.x = P.fR.rotation.x = -1.4 + a * 1.2; }
  else if (mode === 'kick') { P.lR.rotation.x = .9 - a * 2; P.kR.rotation.x = (1 - a) * 1.1; P.aL.rotation.z = .8; P.aR.rotation.z = -.8; }
  else if (mode[0] === 'm') { // seated on a machine, a = how far through the rep
    P.body.position.y = .62; P.lL.rotation.x = P.lR.rotation.x = -1.45; P.kL.rotation.x = P.kR.rotation.x = 1.4; const i = +mode[1];
    if (i === 0) { P.aL.rotation.x = P.aR.rotation.x = -1.45 + (1 - a) * .7; P.fL.rotation.x = P.fR.rotation.x = -(1 - a) * 1.7; }
    if (i === 1) { P.lL.rotation.x = P.lR.rotation.x = -1.5 - (1 - a) * .7; P.kL.rotation.x = P.kR.rotation.x = .15 + (1 - a) * 1.6; }
    if (i === 2) { P.aL.rotation.z = 2.9 - a * 1.5; P.aR.rotation.z = -2.9 + a * 1.5; P.fL.rotation.z = a * 1.6; P.fR.rotation.z = -a * 1.6; }
    if (i === 3) { P.aL.rotation.x = P.aR.rotation.x = -.5 - a * 2.1; P.fL.rotation.x = P.fR.rotation.x = -.6 + a * .4; }
    if (i > 3) { const k = i === 4 ? a : 1 - a; P.aL.rotation.x = P.aR.rotation.x = -1.5; P.aL.rotation.y = -.1 + k * 1.3; P.aR.rotation.y = .1 - k * 1.3; }
  }
}
const leafGeo = (() => { // an eleven-point maple leaf
  const p = [[0, .5], [.1, .32], [.2, .36], [.17, .12], [.32, .26], [.36, .17], [.5, .18], [.43, .05], [.48, 0], [.24, -.2], [.27, -.3], [.04, -.26], [.03, -.52]], s = new THREE.Shape(); s.moveTo(...p[0]); p.slice(1).forEach(q => s.lineTo(...q)); p.slice(1).reverse().forEach(q => s.lineTo(-q[0], q[1])); return new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }).translate(0, 0, -.025);
})();

/* ---------- birds ---------- */
function goose(sc = 1, duck, baby) {
  const g = new THREE.Group(), b = baby ? '#e2c04a' : duck ? '#8c8076' : '#83705a', n = baby ? '#e2c04a' : duck ? '#2f6b4a' : '#1d1e1f'; g.add(mesh(ballG, b, 0, .34, 0, .19, .17, .33)); g.add(mesh(ballG, baby ? '#b8923a' : '#4d4238', 0, .4, -.1, .17, .11, .28)); g.add(mesh(ballG, baby ? b : '#efece4', 0, .3, -.24, .12, .1, .14));
  const h = new THREE.Group(); h.position.set(0, .4, .24); g.add(h); const L = duck ? .08 : .34; h.add(mesh(capG(.045, L), n, 0, L / 2, 0)); h.add(mesh(ballG, n, 0, L + .06, .02, .065, .065, .085)); if (!duck) h.add(mesh(ballG, '#efece4', 0, L + .035, .005, .068, .035, .06)); h.add(mesh(ballG, duck ? '#d9a12e' : n, 0, L + .045, .12, .03, .018, .06));
  for (const s of [-1, 1]) g.add(mesh(gCyl(1, 6), duck ? '#d9862b' : '#26292a', s * .07, .1, .02, .014, .2, .014)); soften(g, .42); g.scale.setScalar(sc); g.userData.h = h; scene.add(g); return g;
}
const BIRDS = [];
function bird(x, z, duck, home = 12) { const g = goose(duck ? .62 : .95, duck); BIRDS.push({ g, x, z, hx: x, hz: z, home, a: rand(TAU), t: rand(4), v: 0, duck }); }
[[-30, -290], [-24, -284], [-36, -300], [90, -60], [97, -66], [86, -48], [-200, 30], [-206, 24], [-20, 150]].forEach(p => bird(...p));
[[-30, 110], [-26, 106], [10, 60], [15, 66], [-170, 40], [0, -120], [-4, -126], [20, -190], [-40, -170]].forEach(p => bird(p[0], p[1], true, 18));
function tickBirds(dt, px, pz, pv) {
  for (const b of BIRDS) {
    const D = dist(b.x, b.z, px, pz); b.g.visible = D < 55; if (D > 55) continue; const wet = lakeD(b.x, b.z) < -.8;
    if (D < 3.2 && pv > 3 && !b.flee) { b.flee = 1.6; b.duck ? Snd.quack() : Snd.honk(); b.a = Math.atan2(b.x - px, b.z - pz) + rand(-.4, .4); }
    if (b.flee > 0) { b.flee -= dt; b.v = 3.6; } else { b.flee = 0; if ((b.t -= dt) < 0) { b.t = rand(1.5, 6); b.v = Math.random() < .5 ? 0 : wet ? .6 : .5; b.a = dist(b.x, b.z, b.hx, b.hz) > b.home ? Math.atan2(b.hx - b.x, b.hz - b.z) : b.a + rand(-1.2, 1.2); } }
    const nx = b.x + Math.sin(b.a) * b.v * dt, nz = b.z + Math.cos(b.a) * b.v * dt; if (canStand(nx, nz) && (!b.duck || lakeD(nx, nz) < -1.5)) { b.x = nx; b.z = nz; } else b.a += 1.5;
    const h = hAt(b.x, b.z); b.g.position.set(b.x, h < -.12 ? -.16 + Math.sin(U.uT.value * 1.4 + b.hx) * .02 : h, b.z); b.g.rotation.y += angDiff(b.g.rotation.y, b.a) * Math.min(1, dt * 5); b.g.userData.h.rotation.x = b.v || h < -.1 ? 0 : 1.6 * smooth(Math.sin(U.uT.value * .9 + b.hz), 0, .5); if (b.flee > 0) b.g.position.y += Math.abs(Math.sin(U.uT.value * 14)) * .16;
    if (wet && b.v && Math.random() < dt * .7) ripple(b.x, b.z, .12);
  }
}

/* ---------- people around the park ---------- */
const NPCS = [];
function npc(name, look, x, z, a, lines, route) { const g = person(look); scene.add(g); const n = { name, g, x, z, a, lines, i: 0, ph: rand(9), route, r: 0 }; if (route) { n.r = rand(MAP.loop.length - 2) | 0;[n.x, n.z] = MAP.loop[n.r]; } NPCS.push(n); return n; }
npc('Angler', { skin: '#a8714b', top: '#5a6b42', bottom: '#4a4238', hair: '#2a211c', hat: 'straw' }, -101, 108.5, .8, ['Let the line go slack for a second when a bass runs. Hauling against it snaps the line.', 'Crappie come up after dark. A long cast finds the deep water.', 'They stocked trout here years ago. I still believe there is one left.']);
npc('Birdwatcher', { skin: '#e8c0a0', top: '#7a4b6b', bottom: '#3d4652', hair: '#b9b4ab', long: 1 }, -30, 139.5, Math.PI, ['A mallard near here has lost all five ducklings. They answer if you get close.', 'Those geese on the east lawn guard something. Go only when every head is down.', 'Sit on a bench if you want to wait for evening. The terrace lanterns do something odd then.']);
npc('Kid', { skin: '#8a5a3c', top: '#e0b13a', bottom: '#3b6b8c', hair: '#1c1614', shorts: 1 }, 119, -141, 1, ['Bet you cannot get to the red platform without touching the ground.', 'There is a golden leaf on top of the climber. I saw it.', 'The turtle at the splash pad is friendly. Mostly.']);
npc('Stone skipper', { skin: '#d7a77f', top: '#3f6f7c', bottom: '#6b5a45', hair: '#5a3a22' }, -58.5, -268, .7, ['Flat stones, low throw. Tap the moment it touches the water.', 'My best is eleven skips. Beat that and I will be impressed.']);
npc('Groundskeeper', { skin: '#c68d65', top: '#d9682c', bottom: '#3a3f42', hair: '#43362c' }, -93, 149, 2.4, ['Press M for the park map. You can jump to any place you have already found.', 'Six exercise stations sit around the loop. Each one you finish makes you faster.', 'I keep finding painted turtles in silly places. On the weir, on logs, behind the washroom.', 'This whole lake was dug between 1976 and 1977. Before that, apple orchards.']);
npc('Jogger', { skin: '#dba784', top: '#c4372a', bottom: '#26292a', hair: '#3a2418', shorts: 1, long: 1 }, 0, 0, 0, ['Cannot stop, on a split!', 'The whole loop is about 1.4 kilometres.'], 4.2);
npc('Walker', { skin: '#7a4e35', top: '#6b8f9c', bottom: '#544b63', hair: '#15110f' }, 0, 0, 0, ['Lovely light on the water today.', 'The fountain at the north end is my turnaround point.'], 1.4);
npc('Neighbour', { skin: '#edc9ab', top: '#8a9a5b', bottom: '#5a4a3a', hair: '#d8d2c6' }, 0, 0, 0, ['I have walked this loop every morning since the eighties.', 'The small weir keeps silt in the west pool so the main lake stays clean.'], 1.2);
function tickNPC(dt, px, pz) {
  for (const n of NPCS) {
    const D = dist(n.x, n.z, px, pz); n.g.visible = D < 65; let mv = 0;
    if (n.route && !(D < 2.4 && n.talk > 0)) { const t = MAP.loop[n.r]; if (dist(n.x, n.z, ...t) < 1) n.r = (n.r + 1) % (MAP.loop.length - 1); const w = Math.atan2(t[0] - n.x, t[1] - n.z); n.a += angDiff(n.a, w) * Math.min(1, dt * 4); n.x += Math.sin(w) * n.route * dt; n.z += Math.cos(w) * n.route * dt; mv = n.route; } else if (D < 4) n.a += angDiff(n.a, Math.atan2(px - n.x, pz - n.z)) * Math.min(1, dt * 4);
    n.talk = Math.max(0, (n.talk || 0) - dt); if (!n.g.visible) continue; n.ph += dt * (mv ? 2.4 + mv * 1.5 : 1.6); n.g.position.set(n.x, groundAt(n.x, n.z), n.z); n.g.rotation.y = n.a; pose(n.g, mv ? 'walk' : 'idle', n.ph, clamp(mv / 6));
  }
}

/* ---------- particles ---------- */
const PN = 900, PT = { p: new Float32Array(PN * 3), c: new Float32Array(PN * 3), s: new Float32Array(PN), v: [], i: 0 };
const ptMesh = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(PT.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(PT.c, 3)); g.setAttribute('sz', new THREE.BufferAttribute(PT.s, 1)); for (let i = 0; i < PN; i++) PT.v.push({ t: 0 }); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 } }, vertexShader: 'attribute vec3 color;attribute float sz;uniform float px;varying vec3 c;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=sz*px/max(.5,-m.z);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c,smoothstep(.5,.2,d)*.9);\n#include <colorspace_fragment>\n}' }); const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 3; scene.add(p); return p; })();
function puff(x, y, z, o = {}) { const n = o.n || 1; for (let k = 0; k < n; k++) { const i = PT.i = (PT.i + 1) % PN, q = PT.v[i], s = o.sp || 1; PT.p.set([x, y, z], i * 3); _c.set(o.cols ? pick(o.cols) : o.col || '#fff'); PT.c.set([_c.r, _c.g, _c.b], i * 3); const a = rand(TAU), u = rand(-1, 1), w = Math.sqrt(1 - u * u); q.x = Math.cos(a) * w * s * rand(.5, 1) + (o.vx || 0); q.y = u * s * rand(.5, 1) + (o.up || 0); q.z = Math.sin(a) * w * s * rand(.5, 1) + (o.vz || 0); q.g = o.g ?? 9; q.t = q.T = (o.t || 1) * rand(.6, 1.1); q.s = o.s || .12; q.d = o.d ?? .4; } }
function tickParticles(dt) { for (let i = 0; i < PN; i++) { const q = PT.v[i]; if (q.t <= 0) { PT.s[i] = 0; continue; } q.t -= dt; q.y -= q.g * dt; const f = 1 - q.d * dt; q.x *= f; q.y *= f; q.z *= f; PT.p[i * 3] += q.x * dt; PT.p[i * 3 + 1] += q.y * dt; PT.p[i * 3 + 2] += q.z * dt; PT.s[i] = q.s * Math.min(1, q.t / q.T * 2); } for (const a of ['position', 'color', 'sz']) ptMesh.geometry.attributes[a].needsUpdate = true; }
const FEST = ['#e2452b', '#f2b33d', '#ffffff', '#3b9aa8'];
const shows = []; function fireworks(n = 14) { for (let i = 0; i < n; i++) shows.push({ t: i * .7 + .2, x: rand(-25, 30), y: rand(32, 55), z: rand(-40, 60) }); }
function tickShows(dt) { for (let i = shows.length; i--;) if ((shows[i].t -= dt) < 0) { const s = shows.splice(i, 1)[0]; puff(s.x, s.y, s.z, { n: 60, sp: 15, g: 4, t: 2.2, s: .75, d: 1, col: pick(FEST) }); Snd.noise(.8, 260, .35, 80); } }
