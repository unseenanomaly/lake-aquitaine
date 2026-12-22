// Builds the park from MAP (real OpenStreetMap geometry, 1 unit = 1 metre).
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, .1, 1500);
const U = { uCd: { value: 0 }, uOv: { value: 0 }, uGr: { value: 1 }, uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFogC: { value: new THREE.Color() }, uFogD: { value: .0021 }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uPl: { value: new THREE.Vector3() }, uNight: { value: 0 }, uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) } };
scene.fog = new THREE.FogExp2(0xffffff, U.uFogD.value);

/* ---------- terrain ---------- */
const LAKE = MAP.lake.slice(0, -1), PARK = MAP.park.slice(0, -1);
const GX = -360, GZ = -450, ST = 3, NX = 240, NZ = 272, H = new Float32Array(NX * NZ), SD = new Float32Array(NX * NZ);
const EXTRA = [[-157, 108], [-120, 103], [-92, 128], [-90, 152], [-128, 156], [-157, 158]]; // community centre forecourt
const elevS = (() => { // blurred survey grid: the raw one includes rooftops
  const e = MAP.elev; let v = e.v.slice(); const n = e.nx, m = e.nz;
  for (let k = 0; k < 4; k++) { const o = v.slice(); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < n && J < m) { s += v[J * n + I]; c++; } } o[j * n + i] = s / c; } v = o; }
  return (x, z) => { const u = clamp((x - e.x0) / e.dx, 0, n - 1.001), w = clamp((z - e.z0) / e.dz, 0, m - 1.001), i = u | 0, j = w | 0, f = u - i, g = w - j; return lerp(lerp(v[j * n + i], v[j * n + i + 1], f), lerp(v[(j + 1) * n + i], v[(j + 1) * n + i + 1], f), g); };
})();
function rawH(x, z, d) {
  if (d < 0) return -Math.min(4.6, .3 - d * .26);
  const reg = clamp((elevS(x, z) - 194) * .75, -2.6, 5.5);
  return .4 + Math.min(d, 8) / 8 * .55 + smooth(d, 6, 75) * reg + smooth(d, 12, 40) * (noise2(x * .035, z * .035) - .5) * 1.5;
}
const shoreD = (x, z) => { const d = lineDist(x, z, LAKE, true); return inPoly(x, z, LAKE) ? -d : d; };
const FLAT = [MAP.splash, MAP.court, MAP.playground, [[108, -131], [158, -148], [196, -88], [146, -68]], MAP.toilets].map(p => { const c = centroid(p); return { p, c, h: rawH(c[0], c[1], shoreD(c[0], c[1])), m: 7 }; });
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const x = GX + i * ST, z = GZ + j * ST, d = shoreD(x, z); let h = rawH(x, z, d);
  if (d > 0) for (const f of FLAT) { const e = inPoly(x, z, f.p) ? 0 : lineDist(x, z, f.p, true); if (e < f.m + 3) h = lerp(f.h, h, smooth(e, 3, f.m + 3)); }
  H[j * NX + i] = h; SD[j * NX + i] = d;
}
function grid(A, x, z) { const u = clamp((x - GX) / ST, 0, NX - 1.001), w = clamp((z - GZ) / ST, 0, NZ - 1.001), i = u | 0, j = w | 0, f = u - i, g = w - j, k = j * NX + i, a = A[k], d = A[k + 1], b = A[k + NX], c = A[k + NX + 1]; return f + g < 1 ? a + (d - a) * f + (b - a) * g : c + (b - c) * (1 - f) + (d - c) * (1 - g); }
const hAt = (x, z) => grid(H, x, z);
const lakeD = (x, z) => grid(SD, x, z);

/* ---------- ground painting, grass mask, map ---------- */
const PX = 2, CW = (NX - 1) * ST * PX, CH = (NZ - 1) * ST * PX;
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const toC = (x, z) => [(x - GX) * PX, (z - GZ) * PX];
function trace(g, p, close) { g.beginPath(); p.forEach((q, i) => { const c = toC(q[0], q[1]); i ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1]); }); if (close) g.closePath(); }
const pathW = p => p.k === 'cycleway' ? 3.6 : p.k === 'path' ? 2.6 : p.f === 'sidewalk' ? 1.8 : 2.4;
const groundCv = mkCanvas(CW, CH), maskCv = mkCanvas(CW, CH);
{
  const g = groundCv.getContext('2d'), m = maskCv.getContext('2d', { willReadFrequently: true }), r = rng(5);
  g.fillStyle = '#7f9a4c'; g.fillRect(0, 0, CW, CH); m.fillStyle = '#fff'; m.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 5200; i++) { const x = r() * CW, y = r() * CH, s = 6 + r() * 46; const q = g.createRadialGradient(x, y, 0, x, y, s), c = pickC(r()); q.addColorStop(0, c + '38'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
  function pickC(v) { return v < .35 ? '#5f8238' : v < .65 ? '#93a856' : v < .85 ? '#a9a05a' : '#4d7434'; }
  const stroke = (p, w, c, cx = g) => { cx.lineJoin = cx.lineCap = 'round'; cx.lineWidth = w * PX; cx.strokeStyle = c; trace(cx, p); cx.stroke(); };
  trace(g, LAKE, true); g.strokeStyle = '#6b6a3f'; g.lineWidth = 9 * PX; g.globalAlpha = .55; g.stroke(); g.globalAlpha = 1; g.fillStyle = '#4b4a35'; g.fill();
  trace(m, LAKE, true); m.fillStyle = '#000'; m.fill();
  const fill = (p, c) => { trace(g, p, true); g.fillStyle = c; g.fill(); trace(m, p, true); m.fillStyle = m.strokeStyle = '#000'; m.fill(); m.lineWidth = 3; m.stroke(); };
  MAP.lots.forEach(p => fill(p, '#6d6e6c')); MAP.roads.forEach(p => { stroke(p.p, p.w, '#606264'); stroke(p.p, p.w + 1, '#000', m); });
  MAP.paths.forEach(p => { stroke(p.p, pathW(p) + 1.4, '#8d8a5c'); stroke(p.p, pathW(p) + .8, '#000', m); });
  fill(EXTRA, '#bdbab2'); [[MAP.playground, '#b5653f'], [MAP.pier.slice(0, -1), '#8a8258'], [MAP.toilets, '#999']].forEach(a => fill(a[0], a[1])); MAP.buildings.forEach(b => fill(b.p, '#777'));
}
const maskPx = maskCv.getContext('2d').getImageData(0, 0, CW, CH).data;
const isLawn = (x, z) => { const [a, b] = toC(x, z), i = (Math.round(b) * CW + Math.round(a)) * 4; return maskPx[i] > 128; };
const groundTex = new THREE.CanvasTexture(groundCv); groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 8; groundTex.flipY = false;
const maskTex = new THREE.CanvasTexture(maskCv); maskTex.flipY = false;
const hTex = (() => { const a = new Uint16Array(NX * NZ * 2); for (let i = 0; i < NX * NZ; i++) { a[i * 2] = THREE.DataUtils.toHalfFloat(H[i]); a[i * 2 + 1] = THREE.DataUtils.toHalfFloat(SD[i]); } const t = new THREE.DataTexture(a, NX, NZ, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const HUV = `vec2 huv(vec2 p){return ((p-vec2(${GX}.,${GZ}.))/${ST}.+.5)/vec2(${NX}.,${NZ}.);}`;

const GLNOISE = `float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
{ // terrain mesh
  const pos = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2), tiles = {};
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; pos.set([GX + i * ST, H[k], GZ + j * ST], k * 3); uv.set([i / (NX - 1), j / (NZ - 1)], k * 2); if (i < NX - 1 && j < NZ - 1) (tiles[(i / 24 | 0) + ',' + (j / 24 | 0)] ??= []).push(k, k + NX, k + 1, k + NX, k + NX + 1, k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(Object.values(tiles).flat()); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ map: groundTex });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + GLNOISE).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=.78+.26*n2(vW.xz*2.3)+.2*n2(vW.xz*9.);'); };
  for (const ix of Object.values(tiles)) { const q = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) q.setAttribute(a, g.attributes[a]); q.setIndex(ix); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const k of ix) b.expandByPoint(v.fromBufferAttribute(g.attributes.position, k)); q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const t = new THREE.Mesh(q, m); t.receiveShadow = true; t.matrixAutoUpdate = false; scene.add(t); }
}

/* ---------- merged static props with vertex colours ---------- */
const LODS = [];
const matVC = new THREE.MeshLambertMaterial({ vertexColors: true });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const geoCache = {};
const gBox = () => geoCache.b ??= new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const gCyl = (t, n) => geoCache['c' + t + n] ??= new THREE.CylinderGeometry(t, 1, 1, n).toNonIndexed();
const gSph = n => geoCache['s' + n] ??= new THREE.SphereGeometry(1, n * 2, n).toNonIndexed();
const gIco = d => geoCache['i' + d] ??= (() => { const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, n = g.attributes.normal, u = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { u.fromBufferAttribute(p, i).normalize(); const k = d > 1 ? .9 + .2 * noise2(u.x * 3.1 + 5, u.y * 3.3 + u.z * 2.7) : 1; n.setXYZ(i, u.x, u.y, u.z); p.setXYZ(i, u.x * k, u.y * k, u.z * k); } return g; })();
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(g, col, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, shade) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)); const nm = new THREE.Matrix3().getNormalMatrix(_m), P = g.attributes.position, N = g.attributes.normal; _c.set(col); const { r, g: gg, b } = _c;
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i); const ly = _v.y; _v.applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(_v.x, _v.y, _v.z); const k = shade ? shade(ly) : 1; this.c.push(r * k, gg * k, b * k); } return this;
  }
  box(w, h, d, col, x, y, z, ry, rx, rz) { return this.add(gBox(), col, x, y, z, w, h, d, ry, rx, rz); }
  cyl(r, h, col, x, y, z, o = {}) { return this.add(gCyl(o.t ?? 1, o.n || 8), col, x, y, z, r, h, r, o.ry, o.rx, o.rz); }
  sph(r, col, x, y, z, sy = 1, sz = 1) { return this.add(gSph(6), col, x, y, z, r, r * sy, r * sz); }
  bar(a, b, r, col, n = 5) { const d = new THREE.Vector3().subVectors(b, a), l = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return this.add(gCyl(1, n), col, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, l, r, e.y, e.x, e.z); }
  slab(poly, y0, y1, top, side = top) {
    const v = poly.map(p => new THREE.Vector2(p[0], p[1])), T = THREE.ShapeUtils.triangulateShape(v, []);
    const put = (a, n, col) => { _c.set(col); for (const q of a) { this.p.push(...q); this.n.push(...n); this.c.push(_c.r, _c.g, _c.b); } };
    for (let [a, b, c] of T) { a = poly[a]; b = poly[b]; c = poly[c]; if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) [b, c] = [c, b]; put([a, b, c].map(q => [q[0], y1, q[1]]), [0, 1, 0], top); }
    if (y1 > y0) { const s = THREE.ShapeUtils.area(v) > 0 ? 1 : -1; for (let i = 0; i < poly.length; i++) { let a = poly[i], b = poly[(i + 1) % poly.length]; if (s < 0) [a, b] = [b, a]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, n = [dz / l, 0, -dx / l]; put([[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [a[0], y0, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], n, side); } }
    return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
  // Split into square cells so anything off screen is skipped
  chunks(cell = 110, mat = matVC, cast = true) {
    const cs = {}; for (let i = 0; i < this.p.length; i += 9) { const key = Math.floor(this.p[i] / cell) + ',' + Math.floor(this.p[i + 2] / cell), t = cs[key] ??= new Kit(); for (let j = i; j < i + 9; j++) { t.p.push(this.p[j]); t.n.push(this.n[j]); t.c.push(this.c[j]); } }
    for (const t of Object.values(cs)) { const m = t.mesh(mat, cast); m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere; scene.add(m); m.matrixAutoUpdate = false; LODS.push({ m, cast, stat: 1, x: s.center.x, z: s.center.z, r: s.radius }); }
  }
  // A single outward-facing rectangle: two triangles instead of twelve
  pane(w, h, col, x, y, z, a, nx, nz) { const c = Math.cos(a) * w / 2, s = -Math.sin(a) * w / 2; _c.set(col); let q = [[x - c, y - h / 2, z - s], [x + c, y - h / 2, z + s], [x + c, y + h / 2, z + s], [x - c, y + h / 2, z - s]]; if (-s * nx + c * nz < 0) q.reverse(); for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...q[i]); this.n.push(nx, 0, nz); this.c.push(_c.r, _c.g, _c.b); } }
  mesh(mat = matVC, cast = true) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- collision and walkable platforms ---------- */
const SOLID = new Map(), PLAT = [], WALLS = [];
const cellK = (x, z) => (Math.floor(x / 8) + 500) * 2000 + Math.floor(z / 8) + 500;
const addSolid = (x, z, r, tall = 3) => { const k = cellK(x, z); (SOLID.get(k) || SOLID.set(k, []).get(k)).push([x, z, r, tall]); };
const solidsNear = function* (x, z) { for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) { const l = SOLID.get(cellK(x + a, z + b)); if (l) yield* l; } };
const addPlat = (poly, y, s = .55) => { const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]); PLAT.push({ poly, y, s, b: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }); };
const rectPoly = (x, z, w, d, a = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const u = i * w / 2, v = j * d / 2; return [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]; });
// Highest surface you could stand on without climbing more than a step above y
function groundAt(x, z, y = 99) { let h = hAt(x, z); for (const p of PLAT) if (p.y > h && p.y < y + p.s && x >= p.b[0] && x <= p.b[2] && z >= p.b[1] && z <= p.b[3] && inPoly(x, z, p.poly)) h = p.y; return h; }
for (const b of MAP.buildings) { const xs = b.p.map(p => p[0]), zs = b.p.map(p => p[1]); b.b = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; const c = centroid(b.p); b.near = inPoly(c[0], c[1], PARK) || lineDist(c[0], c[1], PARK, true) < 90; }
const TOI = MAP.toilets.slice(0, -1); // the open-sided pavilion near the playground
const inBuilding = (x, z) => MAP.buildings.some(b => b.near && x > b.b[0] && x < b.b[2] && z > b.b[1] && z < b.b[3] && dist(b.p[0][0], b.p[0][1], TOI[0][0], TOI[0][1]) > 1 && inPoly(x, z, b.p));
const NWBEND = MAP.loop.filter(q => q[0] < -60 && q[1] < -245 && q[1] > -305); // the loop leaves the mapped outline by a metre or two here
const inPark = (x, z) => inPoly(x, z, PARK) || inPoly(x, z, EXTRA) || (x < -60 && z < -245 && z > -305 && lineDist(x, z, NWBEND) < 2.6);
const canStand = (x, z) => inPark(x, z) && !inBuilding(x, z);

/* ---------- roads and paths as ribbons draped on the terrain ---------- */
function ribbon(kit, p, w, col, lift, dash) {
  const pts = []; for (let i = 1; i < p.length; i++) { const l = dist(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]), n = Math.max(1, Math.ceil(l / 1.5)); for (let k = 0; k < n; k++) pts.push([lerp(p[i - 1][0], p[i][0], k / n), lerp(p[i - 1][1], p[i][1], k / n)]); } pts.push(p[p.length - 1]);
  const rows = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = dist(a[0], a[1], b[0], b[1]) || 1, nx = -(b[1] - a[1]) / l * w / 2, nz = (b[0] - a[0]) / l * w / 2; return [-1, -.33, .33, 1].map(k => { const x = q[0] + nx * k, z = q[1] + nz * k; return [x, hAt(x, z) + lift, z]; }); });
  _c.set(col); const { r, g, b } = _c;
  for (let i = 1; i < rows.length; i++) { if (dash && i % 6 > 2) continue; for (let k = 0; k < 3; k++) { const A = rows[i - 1][k], B = rows[i - 1][k + 1], C = rows[i][k + 1], D = rows[i][k]; for (const q of [A, B, D, B, C, D]) { kit.p.push(...q); kit.n.push(0, 1, 0); kit.c.push(r, g, b); } } }
}
{
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + GLNOISE).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.84+.2*n2(vW.xz*14.)+.12*n2(vW.xz*.7);'); };
  const k = new Kit(); MAP.roads.forEach(r => { ribbon(k, r.p, r.w, '#5c5e61', .05); if (r.w > 9) ribbon(k, r.p, .22, '#d9c36a', .1, true); });
  MAP.paths.forEach(p => ribbon(k, p.p, pathW(p), p.k === 'cycleway' ? '#a5a4a0' : '#b0aca3', .08));
  k.chunks(110, mat, false);
  // sports markings
  const l = new Kit(), rect = p => ribbon(l, [...p.slice(0, 4), p[0]], .12, '#e9eee2', .06);
  MAP.pitches.forEach(p => { rect(p); const c = centroid(p.slice(0, 4)), a = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]; ribbon(l, Array.from({ length: 19 }, (_, i) => [c[0] + Math.cos(i / 18 * TAU) * 3.4, c[1] + Math.sin(i / 18 * TAU) * 3.4]), .1, '#e9eee2', .06); });
  scene.add(l.mesh(mat, false));
}

/* ---------- water ---------- */
const water = (() => {
  const c = centroid(LAKE), big = LAKE.map((p, i) => { const a = LAKE[(i + LAKE.length - 1) % LAKE.length], b = LAKE[(i + 1) % LAKE.length], l = dist(a[0], a[1], b[0], b[1]); let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (inPoly(p[0] + nx * .5, p[1] + nz * .5, LAKE)) { nx = -nx; nz = -nz; } return [p[0] + nx * 3, p[1] + nz * 3]; });
  const k = new Kit().slab(big, 0, 0, '#fff');
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, hT: { value: hTex } }, transparent: true,
    vertexShader: `varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uT,uFogD,uNight;uniform vec3 uSun,uSunC,uAmb,uFogC,uTop,uHor;uniform vec4 uRip[8];uniform sampler2D hT;varying vec3 w;${GLNOISE}${HUV}
    float hh(vec2 p){float a=n2(p*.55+uT*.22)*.5+n2(p*1.5-uT*vec2(.35,.28))*.28+n2(p*4.1+uT*vec2(-.5,.6))*.1;for(int i=0;i<8;i++){float t=uT-uRip[i].z;if(t<4.){float d=length(p-uRip[i].xy);a+=sin((d-t*1.6)*7.)*exp(-abs(d-t*1.6)*2.2)*exp(-t*1.1)*uRip[i].w;}}return a;}
    void main(){vec2 p=w.xz;vec2 hs=texture2D(hT,huv(p)).rg;float dep=-hs.x;float e=.12;float c=hh(p);vec3 V=cameraPosition-w;float D=length(V);V/=D;float am=.24/(1.+D*.012);
    vec3 N=normalize(vec3((c-hh(p+vec2(e,0)))/e*am,1.,(c-hh(p+vec2(0,e)))/e*am));
    float F=.04+.96*pow(1.-max(dot(N,V),0.),4.);vec3 R=reflect(-V,N);R.y=abs(R.y);
    vec3 sky=mix(uHor,uTop,pow(clamp(R.y,0.,1.),.45));
    float bank=smoothstep(26.,2.,-hs.y)*smoothstep(.42,.05,R.y);sky=mix(sky,vec3(.09,.15,.07)*(uSunC*.5+uAmb),bank*.72);
    vec3 lit=uSunC*max(uSun.y,0.)*.5+uAmb;vec3 deep=mix(vec3(.22,.24,.12),vec3(.025,.085,.085),smoothstep(0.,2.4,dep))*lit;
    vec3 col=mix(deep,sky,F);col+=uSunC*pow(max(dot(R,uSun),0.),260.)*3.;
    float foam=smoothstep(.16,.02,dep+.08*sin(uT*1.3+n2(p*.8)*7.));col=mix(col,lit*.75,foam*.35);
    float f=1.-exp(-uFogD*uFogD*D*D);col=mix(col,uFogC,f);gl_FragColor=vec4(col,smoothstep(-.1,.5,dep)*.35+.63);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
  });
  const mesh = k.mesh(m, false); mesh.receiveShadow = false; mesh.renderOrder = 1; scene.add(mesh); return mesh;
})();
let ripI = 0; const ripple = (x, z, a = .5) => { U.uRip.value[ripI++ % 8].set(x, z, U.uT.value, a); };

/* ---------- sky ---------- */
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: `varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float uT,uNight;uniform vec3 uSun,uSunC,uTop,uHor;varying vec3 d;${GLNOISE}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(uHor,uTop,pow(y,.55));float s=max(dot(v,uSun),0.);c+=uSunC*(pow(s,900.)*4.+pow(s,14.)*.13);
  vec2 q=v.xz/(y+.16)*1.5+uT*.004;float f=n2(q)*.5+n2(q*2.1)*.27+n2(q*4.3)*.14+n2(q*9.)*.09;float cl=smoothstep(.5,.78,f)*smoothstep(0.,.16,y);c=mix(c,mix(uHor,vec3(1.),.5)*(1.-uNight*.85),cl*.75);
  float st=step(.9965,h2(floor(v.xz/(y+.3)*150.)))*uNight*(1.-cl);c+=st*.8;gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`
})); sky.frustumCulled = false; scene.add(sky);

/* ---------- key places (positions in metres) ---------- */
const PLACES = {
  dock: { n: 'Fishing dock', x: -97.5, z: 104, d: 'Seven kinds of fish live in the lake. How many can you land?' },
  loop: { n: 'Lake loop run', x: -46, z: 141.5, d: 'The full 1.4 km paved loop against the clock.' },
  swim: { n: 'Buoy swim', x: 38, z: 109, d: 'Swim through ten buoys. Time your strokes and watch your breath.' },
  hoops: { n: 'Basketball court', x: -150, z: 126, d: '45 seconds, moving target, streaks count double.' },
  splash: { n: 'Turtle splash pad', x: -103, z: 142.5, d: 'Run through each jet as it fires.' },
  play: { n: 'Playland scramble', x: 128, z: -141, d: 'Climb and jump for ten flags.' },
  kicks: { n: 'Penalty kicks', x: 133, z: -112, d: 'Five kicks against a keeper who learns your habits.' },
  disc: { n: 'Disc golf', x: -30, z: -345, d: 'Five short holes in the north field.' },
  fit1: { n: 'Chest press', x: -64.4, z: -11, fit: 1 }, fit2: { n: 'Leg press', x: -66.3, z: -120, fit: 1 }, fit3: { n: 'Lat pull', x: -66, z: -286, fit: 1 }, fit4: { n: 'Arm lift', x: 65, z: -203, fit: 1 }, fit5: { n: 'Butterfly open', x: 60, z: -83, fit: 1 }, fit6: { n: 'Butterfly close', x: 63, z: 30, fit: 1 },
  stones: { n: 'Skipping stones', x: -55, z: -264, hid: 1, d: 'Tap on each bounce to keep the stone alive.' },
  ducks: { n: 'Lost ducklings', x: -22, z: 136, hid: 1, d: 'Five ducklings have wandered off. Lead them home.' },
  geese: { n: 'Tiptoe past the geese', x: 118, z: -66, hid: 1, d: 'Move only while their heads are down.' },
  lanterns: { n: 'Lantern song', x: -64, z: 127, hid: 1, d: 'Repeat the melody the lanterns play after dark.' }
};
const FIT = ['fit1', 'fit2', 'fit3', 'fit4', 'fit5', 'fit6'];
const HOLES = [[[-30, -340], [8, -372]], [[14, -382], [58, -396]], [[68, -390], [92, -352]], [[84, -340], [47, -372]], [[44, -338], [1, -326]]];
const BUOYS = [[22, 98], [-8, 84], [-38, 104], [-62, 88], [-46, 58], [-14, 48], [10, 22], [34, 40], [40, 68], [26, 92]];
const FLAGPOS = [];

/* ---------- vegetation ---------- */
const swayMat = (k, leafY) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.uT = U.uT; s.uniforms.uCd = U.uCd; s.uniforms.uOv = U.uOv; s.uniforms.uPl = U.uPl; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip=instanceMatrix[3].xyz;float sw=${CALM ? '0.' : k + '*position.y*position.y'};transformed.x+=sin(uT*1.3+ip.x*.3+ip.z*.2+position.y*.5)*sw;transformed.z+=cos(uT*1.05+ip.z*.3)*sw*.7;\n#endif`); if (leafY !== undefined) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;varying float vF;uniform float uOv,uCd;uniform vec3 uPl;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvL=position;vF=1.;\n#ifdef USE_INSTANCING\n${leafY > 0 ? 'vec2 sa=uPl.xz,sb=cameraPosition.xz-sa,sp=instanceMatrix[3].xz-sa;float sd=length(sp-sb*clamp(dot(sp,sb)/max(dot(sb,sb),.01),.2*(1.-uOv),1.));vF=smoothstep(mix(.8,3.6,uOv),mix(1.3,5.4,uOv),sd);if(uCd<.1)vF=1.;' : ''}\n#endif`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;varying float vF;' + GLNOISE).replace('#include <color_fragment>', `#include <color_fragment>\n{float cz=vViewPosition.z,ct=min(vF,smoothstep(1.7,2.2,cz));if(ct<.99&&ct<=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;}\nif(vL.y>${leafY.toFixed(1)}){float lf=n2(vL.xy*7.+vL.z*5.)*.6+n2(vL.zy*13.+vL.x*6.)*.4;float ed=abs(dot(normalize(vNormal),normalize(vViewPosition)));if(ed<.45&&lf>.4+ed*.9)discard;diffuseColor.rgb*=.62+lf*.78;}`); } }; m.customProgramCacheKey = () => 'sway' + k + leafY; return m; };
function instanced(geo, mat, list, cell = 110, cast = true, far) { // split into cells so off-screen trees are culled
  const cs = {}; for (const o of list) (cs[Math.floor(o.x / cell) + ',' + Math.floor(o.z / cell)] ??= []).push(o);
  for (const l of Object.values(cs)) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((o, i) => { _m.compose(_v.set(o.x, o.y ?? hAt(o.x, o.z), o.z), _q.setFromEuler(_e.set(0, o.r || 0, 0)), _s.set(o.s, o.sy || o.s, o.s)); m.setMatrixAt(i, _m); if (o.c) m.setColorAt(i, _c.set(o.c)); }); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); const s = m.boundingSphere; LODS.push({ m, geo, far, cast, x: s.center.x, z: s.center.z, r: s.radius }); }
}
// Swap distant groups to simpler geometry
function tickLOD(x, z) { for (const o of LODS) { const d = dist(x, z, o.x, o.z) - o.r; if (o.far) o.m.geometry = d < 34 ? o.geo : o.far; if (!o.cast && !o.stat) o.m.visible = d < 130; } }
{
  const r = rng(11);
  const build = det => { const T = [], blob = (k, x, y, z, s, sy, col) => k.add(gIco(det), col, x, y, z, s, s * sy, s, r() * 6, 0, 0, ly => .78 + .34 * (ly * .5 + .5) + (r() - .5) * .16);
  { const k = new Kit(); k.cyl(.17, 2.6, '#8d7660', 0, 1.2, 0, { t: .65 }); blob(k, 0, 4.5, 0, 2, .95, '#fff'); blob(k, 1.05, 3.6, .3, 1.35, .85, '#fff'); blob(k, -1, 3.7, .5, 1.3, .85, '#fff'); blob(k, .1, 3.5, -1.1, 1.35, .85, '#fff'); blob(k, .2, 5.9, .1, 1.2, .9, '#fff'); T.push(k.geo()); }
  { const k = new Kit(); k.cyl(.16, 7, '#a07b60', 0, 3.4, 0, { t: .4 }); [[2.6, 1.5, .5], [3.7, 1.75, 2.1], [4.8, 1.5, 4], [5.8, 1.2, 5.6], [6.8, .8, 1]].forEach(([y, s, a]) => { blob(k, Math.cos(a) * .7, y, Math.sin(a) * .7, s, .42, '#fff'); blob(k, -Math.cos(a) * .8, y + .35, -Math.sin(a) * .8, s * .8, .42, '#fff'); }); T.push(k.geo()); }
  { const k = new Kit(); blob(k, 0, .8, 0, 1.15, .85, '#fff'); blob(k, .8, .6, .3, .8, .85, '#fff'); blob(k, -.7, .55, -.3, .85, .8, '#fff'); T.push(k.geo()); } return T; }, hi = build(1), T = hi, lo = build(0);
  const L = [[], [], []], used = [], open = (x, z, m) => { for (let a = 0; a < 8; a++) if (!isLawn(clamp(x + Math.cos(a * .785) * m, -355, 350), clamp(z + Math.sin(a * .785) * m, -445, 355))) return false; return true; };
  const field = [[104, -136], [160, -154], [204, -86], [146, -62]], keep = Object.values(PLACES).map(p => [p.x, p.z, p.fit ? 5 : 7]).concat(BUOYS.map(b => [b[0], b[1], 1]), [[118, -48, 21], [-62, 138, 9], [-140, 100, 8]]);
  const greens = ['#5f8a34', '#6d9438', '#547f33', '#7b9a3c', '#668f3f'], fall = ['#d9862b', '#c9512a', '#dba93a'], pines = ['#46734a', '#4f7c50', '#3f6a46'];
  const fair = (x, z) => HOLES.some(h => segDist(x, z, h[0], h[1]) < 5.5);
  for (let i = 0; i < 16000 && used.length < (COARSE ? 900 : 1500); i++) {
    const x = -345 + r() * 690, z = -440 + r() * 790, d = lakeD(x, z), ins = inPoly(x, z, PARK); if (d < 3.4) continue;
    const n = noise2(x * .03 + 7, z * .03), want = d < 13 ? .9 : ins ? (n > .5 ? .9 : .16) : .5; if (r() > want) continue;
    if (inPoly(x, z, field) || inPoly(x, z, EXTRA) || fair(x, z) || !open(x, z, 2.2) || keep.some(k => dist(x, z, k[0], k[1]) < k[2]) || !isLawn(x, z)) continue;
    const ty = d < 13 ? (r() < .6 ? 2 : 0) : r() < .24 ? 1 : r() < .14 ? 2 : 0, gap = [4.2, 3.6, 2.4][ty]; if (used.some(u => dist(u[0], u[1], x, z) < gap)) continue; used.push([x, z]);
    L[ty].push({ x, z, r: r() * 6.28, s: [1, 1.15, .85][ty] * (.75 + r() * .65), sy: undefined, y: hAt(x, z) - .1, c: ty === 1 ? pines[r() * 3 | 0] : r() < .13 && ty === 0 ? fall[r() * 3 | 0] : greens[r() * 5 | 0] });
    if (ins) addSolid(x, z, ty === 2 ? .7 : .38, ty === 2 ? 1.6 : 6);
  }
  T.forEach((g, i) => instanced(g, swayMat([.0011, .0007, .008][i], [2.4, 1.9, 0][i]), L[i], 80, true, lo[i]));
  // the row of tall pines by the washroom, seen in photos taken from the terrace
  const row = [[-112, 121], [-106, 117.5], [-94, 137.5], [-88, 132], [-70, 141]].map(([x, z], i) => ({ x, z, s: 1.35, r: i, c: pines[i % 3], y: hAt(x, z) - .1 })); instanced(T[1], swayMat(.0007, 1.9), row); row.forEach(o => addSolid(o.x, o.z, .4, 8));
  // tall reeds around the waterline
  const k = new Kit(); for (let i = 0; i < 7; i++) { const a = r() * 6.28, q = r() * .38, h = 1.1 + r() * .9, x = Math.cos(a) * q, z = Math.sin(a) * q, l = (r() - .5) * .25; k.add(gCyl(.3, 3), '#8f9a52', x, h / 2, z, .022, h, .022, a, l); k.add(gCyl(.4, 3), '#c2a878', x + Math.sin(a) * Math.sin(l) * h * .5, h + .1, z + Math.cos(a) * Math.sin(l) * h * .5, .05, .19, .05, a, l); }
  const R = []; for (let i = 0; i < LAKE.length; i++) { const a = LAKE[i], b = LAKE[(i + 1) % LAKE.length], l = dist(a[0], a[1], b[0], b[1]); for (let q = 0; q < l; q += .85) { const x = lerp(a[0], b[0], q / l) + (r() - .5) * 3, z = lerp(a[1], b[1], q / l) + (r() - .5) * 3, d = lakeD(x, z); if (noise2(x * .07, z * .07 + 9) < .47 || d < -2.4 || d > 2 || dist(x, z, -55, -264) < 9 || dist(x, z, 32, 103) < 11 || lineDist(x, z, MAP.pier, true) < 1.5 || inPoly(x, z, MAP.pier) || MAP.dams.some(m => m.length < 3 && lineDist(x, z, m) < 3)) continue; R.push({ x, z, y: Math.max(hAt(x, z), -.55), s: .8 + r() * .5, r: r() * 6 }); } }
  instanced(k.geo(), swayMat(.02), R, 110, false);
}
let grassM;
{ // lawn blades that follow the player
  const n = COARSE ? 6000 : 13000, r = rng(3), base = [], off = []; for (let i = 0; i < 3; i++) { const a = i * 2.1, c = Math.cos(a) * .028, s = Math.sin(a) * .028, u = Math.sin(a) * .05, v = Math.cos(a) * .05; base.push(u - c, 0, v - s, u + c, 0, v + s, u * 2.4, 1, v * 2.4); } for (let i = 0; i < n; i++) off.push(r() * 34, r() * 34, r());
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); g.setAttribute('o', new THREE.InstancedBufferAttribute(new Float32Array(off), 3)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, hT: { value: hTex }, mT: { value: maskTex }, gT: { value: groundTex } }, vertexShader: `attribute vec3 o;uniform float uT;uniform float uGr;uniform vec3 uPl;uniform sampler2D hT,mT,gT;varying vec3 c;varying float D;${HUV}${GLNOISE}
    void main(){vec2 p=uPl.xz-17.+mod(o.xy-uPl.xz+17.,34.);vec2 t=(p-vec2(${GX}.,${GZ}.))/vec2(${(NX - 1) * ST}.,${(NZ - 1) * ST}.);float k=step(.6,texture2D(mT,t).r);vec2 hs=texture2D(hT,huv(p)).rg;float fd=length(p-uPl.xz);
    float h=(.07+.1*o.z+.16*smoothstep(.55,.8,n2(p*.06))+.3*smoothstep(9.,2.,hs.y))*k*uGr*smoothstep(17.,9.,fd);vec3 q=vec3(p.x,hs.x-.02,p.y)+position*vec3(1.,h,1.);vec2 aw=p-uPl.xz;float pu=smoothstep(.9,.1,fd)*step(abs(uPl.y-hs.x),1.);q.xz+=position.y*(vec2(sin(uT*1.7+p.x*.5),cos(uT*1.3+p.y*.4))*.05*h*4.+normalize(aw+.001)*pu*.25);q.y-=position.y*pu*h*.5;
    c=texture2D(gT,t).rgb*mix(.8,1.3,position.y)*(.9+.25*o.z);vec4 mv=viewMatrix*vec4(q,1.);D=length(mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 uSunC,uAmb,uFogC,uSun;uniform float uFogD;varying vec3 c;varying float D;void main(){vec3 k=c*(uSunC*max(uSun.y,.0)*.42+uAmb*.75);k=mix(k,uFogC,1.-exp(-uFogD*uFogD*D*D));gl_FragColor=vec4(k,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }); const me = new THREE.Mesh(g, m); me.frustumCulled = false; scene.add(me); grassM = me;
}

/* ---------- buildings ---------- */
{
  const k = new Kit(), brick = ['#a87962', '#9c6e58', '#b58c72', '#8f6a5b', '#c0a58a'], roofs = ['#6d4540', '#5e4a46', '#74504a', '#57504d'], TRIM = '#e6e4dc', GLASS = '#4a6570';
  const quad = (a, b, c, d, col) => { // flat face lit from whichever side points up or out
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize(); _c.set(col); for (const q of d ? [a, b, c, a, c, d] : [a, b, c]) { k.p.push(q.x, q.y, q.z); k.n.push(n.x, n.y, n.z); k.c.push(_c.r, _c.g, _c.b); } };
  // Tightest rectangle around a footprint, aligned to one of its walls
  const obb = p => { let best; p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = dist(...a, ...b); if (l < 2) return; const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of p) { const u = q[0] * ux + q[1] * uz, v = -q[0] * uz + q[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, ux, uz, u0, u1, v0, v1 }; }); if (best && best.u1 - best.u0 < best.v1 - best.v0) { const { ux, uz, u0, u1, v0, v1 } = best; Object.assign(best, { ux: -uz, uz: ux, u0: v0, u1: v1, v0: -u1, v1: -u0 }); } return best; };
  MAP.buildings.forEach((b, i) => {
    if (b.p.length < 3) return; const c = centroid(b.p); if (dist(b.p[0][0], b.p[0][1], TOI[0][0], TOI[0][1]) < 1 || inPoly(-81, 153.4, b.p)) return;
    const sg = THREE.ShapeUtils.area(b.p.map(p => new THREE.Vector2(...p))), A = Math.abs(sg), hs = b.p.map(p => hAt(p[0], p[1])), g0 = Math.max(...hs), y0 = Math.min(...hs) - .5, cc = b.n === 'Meadowvale Community Centre', near = b.near;
    const O = obb(b.p), pitched = !cc && O && A < 900 && A / O.A > .8, h = cc ? 7 : b.h || (A > 1600 ? 12.4 : pitched ? 5.8 : 9.3), y1 = g0 + h, wall = cc ? '#dcd9d0' : pitched ? ['#e4e1d8', '#d9d3c5', '#cfc3b0'][i % 3] : brick[i % 5];
    k.slab(b.p, y0, y1, cc ? '#8f9a63' : '#77726b', wall);
    if (pitched) { const { ux, uz, u0, u1, v0, v1 } = O, P3 = (u, v, y) => V3(u * ux - v * uz, y, u * uz + v * ux), vm = (v0 + v1) / 2, rh = Math.min(3.4, (v1 - v0) * .3), o = .45, R = roofs[i % 4], e0 = y1 - o * rh / ((v1 - v0) / 2); quad(P3(u0 - o, vm, y1 + rh), P3(u1 + o, vm, y1 + rh), P3(u1 + o, v0 - o, e0), P3(u0 - o, v0 - o, e0), R); quad(P3(u1 + o, vm, y1 + rh), P3(u0 - o, vm, y1 + rh), P3(u0 - o, v1 + o, e0), P3(u1 + o, v1 + o, e0), R); quad(P3(u0, v0, y1), P3(u0, v1, y1), P3(u0, vm, y1 + rh), 0, wall); quad(P3(u1, v1, y1), P3(u1, v0, y1), P3(u1, vm, y1 + rh), 0, wall); }
    else { const grow = q => { const l = dist(q[0], q[1], c[0], c[1]) || 1, m = 1 + (cc ? 1.3 : .25) / l; return [c[0] + (q[0] - c[0]) * m, c[1] + (q[1] - c[1]) * m]; }; k.slab(b.p.map(grow), y1, y1 + (cc ? .45 : .5), cc ? '#8f9a63' : '#77726b', TRIM); if (!cc && A > 700) k.box(6, 2.4, 5, '#9a958c', c[0], y1 + 1.7, c[1], i); }
    for (let j = 0; j < b.p.length; j++) {
      let p = b.p[j], q = b.p[(j + 1) % b.p.length]; const l = dist(p[0], p[1], q[0], q[1]); if (l < 3) continue; const a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]); let nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; if (inPoly((p[0] + q[0]) / 2 + nx * .3, (p[1] + q[1]) / 2 + nz * .3, b.p)) { nx = -nx; nz = -nz; }
      const at = (f, y, w, hh, col, out = .03) => k.box(w, hh, out * 2, col, lerp(p[0], q[0], f) + nx * .01, y, lerp(p[1], q[1], f) + nz * .01, a);
      if (cc) { const n = Math.max(1, Math.round(l / 2.4)); at(.5, g0 + 2.9, l * .9, 4.6, '#3f7188', .05); for (let m = 0; m <= n; m++) at(.05 + .9 * m / n, g0 + 2.9, .14, 4.7, TRIM, .1); at(.5, g0 + 3.1, l * .9, .12, TRIM, .09); continue; }
      const gap = pitched ? 3.6 : 4.2, nw = Math.min(26, Math.floor((l - 1.2) / gap)), fl = Math.max(1, Math.floor((h - .4) / 2.9)); for (let s = 0; s < fl; s++) for (let m = 0; m < nw; m++) { const f = (m + .5) / nw, y = g0 + 1.6 + s * 2.9; if (y + .9 > y1) continue; const wx = lerp(p[0], q[0], f), wz = lerp(p[1], q[1], f); if (near) k.pane(1.6, 1.5, TRIM, wx + nx * .03, y, wz + nz * .03, a, nx, nz); k.pane(1.38, 1.28, GLASS, wx + nx * .07, y, wz + nz * .07, a, nx, nz); if (near && !pitched && s && m % 2) { const x = lerp(p[0], q[0], f) + nx * .65, z = lerp(p[1], q[1], f) + nz * .65; k.box(3, .14, 1.3, '#b9b4aa', x, y - 1.1, z, a); k.box(3, .9, .06, '#8d9698', x + nx * .62, y - .6, z + nz * .62, a); } }
    }
  });
  k.chunks();
}

/* ---------- park structures ---------- */
function signTex(lines, w = 512, h = 256, bg = '#0c4a50') { const c = mkCanvas(w, h), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, i) => { let s = i ? 34 : 58; g.font = `${i ? 600 : 800} ${s}px Overpass, "Segoe UI", sans-serif`; while (g.measureText(t).width > w - 60) g.font = `${i ? 600 : 800} ${--s}px Overpass, "Segoe UI", sans-serif`; g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 62); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function sign(x, z, a, lines, s = 1) { const g = new THREE.Group(), y = groundAt(x, z), k = new Kit(); k.box(.09, 1.7, .09, '#3c3f3e', -.62, .85, 0).box(.09, 1.7, .09, '#3c3f3e', .62, .85, 0).box(1.4, .72, .06, '#0c4a50', 0, 1.4, 0); g.add(k.mesh()); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.36, .68), new THREE.MeshLambertMaterial({ map: signTex(lines), side: THREE.DoubleSide })); f.position.set(0, 1.4, .035); g.add(f); const f2 = f.clone(); f2.position.z = -.035; f2.rotation.y = Math.PI; g.add(f2); g.position.set(x, y, z); g.rotation.y = a; g.scale.setScalar(s); scene.add(g); addSolid(x, z, .55, 2); }
const DECK = 1.2, pier = MAP.pier.slice(0, -1), boardPoly = [...pier.slice(0, 4), ...pier.slice(21)], shoePoly = pier.slice(3, 22);
const lampPos = [], glowMat = new THREE.MeshBasicMaterial({ color: 0x5a5548 });
const jets = [], hoop = {}, playFlags = [];
{
  const k = new Kit();
  // boardwalk and horseshoe terrace
  k.slab(boardPoly, .75, DECK, '#b39a77', '#7d6950'); addPlat(boardPoly, DECK, .95); k.slab(shoePoly, -.6, DECK, '#b9b5ac', '#8d8a83'); addPlat(shoePoly, DECK, .95);
  const A = pier[21], B = pier[22], L = dist(A[0], A[1], B[0], B[1]), an = Math.atan2(-(B[1] - A[1]), B[0] - A[0]); for (let i = 0; i < L; i += .5) { const f = i / L; k.box(.03, .012, 3.4, '#7d6950', lerp(pier[3][0], pier[2][0], f) * .5 + lerp(A[0], B[0], f) * .5, DECK + .005, lerp(pier[3][1], pier[2][1], f) * .5 + lerp(A[1], B[1], f) * .5, an); }
  for (let i = 1; i < L; i += 4) for (const e of [[A, B], [pier[3], pier[2]]]) k.cyl(.14, 3, '#65543f', lerp(e[0][0], e[1][0], i / L), .1, lerp(e[0][1], e[1][1], i / L));
  const curb = (a, b) => k.box(dist(a[0], a[1], b[0], b[1]), .18, .16, '#8a7355', (a[0] + b[0]) / 2, DECK + .09, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])); [[21, 22], [22, 23], [23, 24], [24, 25], [25, 26], [2, 3]].forEach(([a, b]) => curb(pier[a], pier[b]));
  { const c = [-64.6, 127.4]; for (let i = 0; i < 9; i++) { const a = -2.6 + i * .42; k.box(1.5, .45, .6, '#a5a199', c[0] + Math.cos(a) * 4.1, DECK + .22, c[1] + Math.sin(a) * 4.1, -a + Math.PI / 2); } }
  // weirs that hold back the west settling pool
  MAP.dams.filter(d => d.length < 3).forEach(([a, b]) => { const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, l = dist(a[0], a[1], b[0], b[1]) + 3, an = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); k.box(l, 5, 1.7, '#c9c8c2', x, -2, z, an); addPlat(rectPoly(x, z, l, 1.7, an), .5); });
  // washroom with the green roof, and the open pavilion by the playground
  const wash = MAP.buildings.find(b => inPoly(-81, 153.4, b.p)); if (wash) { const y = hAt(-81, 153.4); k.slab(wash.p, y - .6, y + 3, '#2f7468', '#a9917b'); const c = centroid(wash.p); k.slab(wash.p.map(p => [c[0] + (p[0] - c[0]) * 1.12, c[1] + (p[1] - c[1]) * 1.12]), y + 3, y + 3.3, '#2f7468'); }
  { const c = centroid(TOI), y = hAt(c[0], c[1]); TOI.forEach(p => { const x = lerp(p[0], c[0], .1), z = lerp(p[1], c[1], .1); k.box(.3, 2.8, .3, '#8d8072', x, y + 1.4, z); addSolid(x, z, .3); }); k.slab(TOI, y - .3, y + .06, '#b9b5ac'); const a = Math.atan2(-(TOI[1][1] - TOI[0][1]), TOI[1][0] - TOI[0][0]); k.add(gCyl(.02, 4), '#565c66', c[0], y + 3.7, c[1], 8, 1.9, 7, a + Math.PI / 4); }
  // furniture
  const bench = (x, z, a, y = hAt(x, z)) => { const g = (w, h, d, c, u, v, q, rx) => k.box(w, h, d, c, x + u * Math.cos(a) + q * Math.sin(a), y + v, z - u * Math.sin(a) + q * Math.cos(a), a, rx); g(1.7, .07, .42, '#9a7550', 0, .45, 0); g(1.7, .4, .06, '#9a7550', 0, .75, -.22, -.15); g(.08, .45, .4, '#3c3f3e', -.7, .22, 0); g(.08, .45, .4, '#3c3f3e', .7, .22, 0); addSolid(x, z, .7, 1); };
  const faceLake = (x, z) => { let b = 0, m = 1e9; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, d = lakeD(x + Math.sin(a) * 9, z + Math.cos(a) * 9); if (d < m) { m = d; b = a; } } return b; };
  var BENCH = MAP.poi.bench.filter(([x, z]) => canStand(x, z)).map(([x, z]) => ({ x, z, a: faceLake(x, z) })); BENCH.forEach(b => bench(b.x, b.z, b.a));
  MAP.poi.picnic.forEach(([x, z], i) => { const y = hAt(x, z), a = i * 1.3; k.box(1.8, .07, .8, '#a27d56', x, y + .74, z, a); for (const s of [-1, 1]) k.box(1.8, .06, .28, '#a27d56', x + Math.sin(a) * s * .72, y + .44, z + Math.cos(a) * s * .72, a); k.box(.12, .74, 1.4, '#6f573d', x, y + .37, z, a); addSolid(x, z, 1.05, 1); });
  // lamp posts every ~38 m along the loop
  { let acc = 20; for (let i = 1; i < MAP.loop.length; i++) { const a = MAP.loop[i - 1], b = MAP.loop[i], l = dist(a[0], a[1], b[0], b[1]); for (acc -= l; acc < 0; acc += 38) { const f = clamp(1 + acc / l), nx = (b[1] - a[1]) / l * 2.6, nz = -(b[0] - a[0]) / l * 2.6, x = lerp(a[0], b[0], f) + nx, z = lerp(a[1], b[1], f) + nz, y = hAt(x, z); if (lakeD(x, z) < 1.5) continue; lampPos.push(V3(x, y + 4.1, z)); k.cyl(.06, 4, '#26292a', x, y + 2, z).cyl(.13, .4, '#26292a', x, y + .2, z).cyl(.3, .12, '#26292a', x, y + 4.4, z, { t: .3 }); addSolid(x, z, .14, 5); } } }
  [[-70, 124.3], [-59, 124], [-60, 131.5], [-68.5, 130.3]].forEach(p => { p; });
  const lg = new THREE.InstancedMesh(new THREE.SphereGeometry(.2, 10, 8), glowMat, lampPos.length); lampPos.forEach((p, i) => { _m.makeTranslation(p.x, p.y, p.z); lg.setMatrixAt(i, _m); }); lg.computeBoundingSphere(); scene.add(lg);
  // boundary: split-rail fence along the real park outline
  for (let i = 0; i < PARK.length; i++) { const a = PARK[i], b = PARK[(i + 1) % PARK.length], l = dist(a[0], a[1], b[0], b[1]), n = Math.max(1, Math.round(l / 3.2)); for (let j = 0; j < n; j++) { const p = [lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)], q = [lerp(a[0], b[0], (j + 1) / n), lerp(a[1], b[1], (j + 1) / n)], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (inPoly(mx, mz, EXTRA) || inPoly(mx, mz, LAKE) || inBuilding(mx, mz) || MAP.paths.some(p => lineDist(mx, mz, p.p) < pathW(p) / 2 + 1.5)) continue; const y = hAt(p[0], p[1]), y2 = hAt(q[0], q[1]); k.box(.14, 1.1, .14, '#8b7355', p[0], y + .5, p[1]); for (const h of [.45, .85]) k.bar(V3(p[0], y + h, p[1]), V3(q[0], y2 + h, q[1]), .05, '#a08765', 3); } }
  // splash pad with its turtle
  { const c = centroid(MAP.splash), y = hAt(c[0], c[1]); k.slab(MAP.splash.slice(0, -1), y - .2, y + .06, '#d07a3e'); addPlat(MAP.splash.slice(0, -1), y + .06); const tx = c[0], tz = c[1], g = '#4f8f56'; k.sph(1.25, g, tx, y + .55, tz, .72, 1); for (let i = 0; i < 6; i++) k.sph(.32, '#e0c25a', tx + Math.cos(i * 1.05) * .75, y + 1.12, tz + Math.sin(i * 1.05) * .75, .4); k.sph(.42, '#77b06a', tx + 1.55, y + .75, tz); k.sph(.07, '#1c2a20', tx + 1.86, y + .88, tz + .18).sph(.07, '#1c2a20', tx + 1.86, y + .88, tz - .18); for (const [a, b] of [[.8, .95], [.8, -.95], [-.8, .95], [-.8, -.95]]) k.sph(.4, '#77b06a', tx + a, y + .22, tz + b, .5); addSolid(tx, tz, 1.6, 1.4); addSolid(tx + 1.5, tz, .5, 1.4);
    [[-104.2, 131.5], [-109, 131.6], [-113.3, 138.4], [-118.6, 138.8], [-117.6, 143], [-110.4, 141.1], [-103.4, 138.8], [-106.3, 135.2]].forEach(([x, z]) => { k.cyl(.3, .05, '#e8e4da', x, y + .08, z); jets.push({ x, z, y: y + .08 }); }); }
  // basketball court
  { const p = MAP.court.slice(0, 4), c = centroid(p), y = hAt(c[0], c[1]); k.slab(p, y - .2, y + .05, '#3f4a9c'); addPlat(p, y + .05); const m = i => [(p[i][0] + p[(i + 1) % 4][0]) / 2, (p[i][1] + p[(i + 1) % 4][1]) / 2], a = m(0), b = m(2), l = dist(a[0], a[1], b[0], b[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, an = Math.atan2(ux, uz); Object.assign(hoop, { ux, uz, y: y + .05, x: a[0] + ux * 1.9, z: a[1] + uz * 1.9, a: an }); k.slab(p.map(q => [c[0] + (q[0] - c[0]) * .9, c[1] + (q[1] - c[1]) * .93]), y + .05, y + .06, '#5a4fae');
    for (const [e, s] of [[a, 1], [b, -1]]) { const x = e[0] + ux * s * .5, z = e[1] + uz * s * .5; k.cyl(.11, 3.2, '#2d3133', x, y + 1.6, z); k.box(1.8, 1.1, .06, '#f2f4f2', x + ux * s * .95, y + 3.5, z + uz * s * .95, an); k.box(.62, .46, .07, '#d5452c', x + ux * s * .955, y + 3.35, z + uz * s * .955, an); k.box(.1, .1, 1, '#2d3133', x + ux * s * .45, y + 3.2, z + uz * s * .45, an); k.box(3.6, .02, 4.4, '#3f4a9c', x + ux * s * 2.7, y + .065, z + uz * s * 2.7, an); addSolid(x, z, .2, 4);
      const r = new THREE.Mesh(new THREE.TorusGeometry(.28, .025, 6, 20), new THREE.MeshLambertMaterial({ color: 0xe0532c })); r.rotation.x = Math.PI / 2; r.position.set(x + ux * s * 1.4, y + 3.08, z + uz * s * 1.4); scene.add(r); } hoop.rx = a[0] + ux * 1.9; hoop.rz = a[1] + uz * 1.9; hoop.ry = y + 3.08; }
  // small goals on the first pitch
  { const p = MAP.pitches[0].slice(0, 4), g = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], h = [(p[2][0] + p[3][0]) / 2, (p[2][1] + p[3][1]) / 2], swap = dist(p[0][0], p[0][1], p[1][0], p[1][1]) > dist(p[1][0], p[1][1], p[2][0], p[2][1]); const G = swap ? [(p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2] : g, Q = swap ? [(p[3][0] + p[0][0]) / 2, (p[3][1] + p[0][1]) / 2] : h, l = dist(...G, ...Q), dx = (Q[0] - G[0]) / l, dz = (Q[1] - G[1]) / l; var goal = { x: G[0], z: G[1], dx, dz, y: hAt(...G) }; for (const [e, s] of [[G, 1], [Q, -1]]) { const y = hAt(e[0], e[1]), sx = -dz, sz = dx, P = (u, v, w) => V3(e[0] + sx * u - dx * s * w, y + v, e[1] + sz * u - dz * s * w); for (const u of [-2.4, 2.4]) { k.bar(P(u, 0, 0), P(u, 1.9, 0), .055, '#f4f5f2'); k.bar(P(u, 1.9, 0), P(u, 0, 1.3), .03, '#f4f5f2'); } k.bar(P(-2.4, 1.9, 0), P(2.4, 1.9, 0), .055, '#f4f5f2'); for (let i = -2; i <= 2; i += .4) k.bar(P(i, 1.9, 0), P(i, 0, 1.3), .012, '#dfe4e0'); for (let i = 0; i < 1; i += .2) k.bar(P(-2.4, 1.9 * (1 - i), 1.3 * i), P(2.4, 1.9 * (1 - i), 1.3 * i), .012, '#dfe4e0'); } }
  // Playland: platforms are climbable
  { const c = [128, -150], y = hAt(c[0], c[1]), deck = (x, z, h, w = 2, col = '#d9b34a') => { x += c[0]; z += c[1]; k.box(w, .16, w, col, x, y + h - .08, z); for (const [i, j] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) k.cyl(.07, h, '#2f5f73', x + i * w * .45, y + h / 2, z + j * w * .45); addPlat(rectPoly(x, z, w, w), y + h); return [x, y + h, z]; };
    const D = [[-7.5, 3.5, .5, 1], [-6, 1.6, 1, 1.1], [-4, 0, 1.6, 2], [-1.2, -.6, 2.2, 1.3], [1.4, .2, 2.8, 2.2, '#3b8291'], [4.4, 1.6, 2.4, 1.1], [6.6, 0, 1.8, 1.6], [4.6, -2.9, 2.3, 1.1], [1.8, -4.4, 2.9, 1.4], [-1.2, -5.4, 3.5, 2, '#c4472f']]; D.forEach(d => { const p = deck(...d); FLAGPOS.push([p[0], p[1], p[2]]); });
    k.cyl(1.7, 1.5, '#c4472f', c[0] + 1.4, y + 5.2, c[1] + .2, { t: .02, n: 4, ry: Math.PI / 4 }); for (const [i, j] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) k.cyl(.06, 1.8, '#2f5f73', c[0] + 1.4 + i, y + 3.6, c[1] + .2 + j);
    k.box(.8, .08, 4.4, '#e0c25a', c[0] + 1.4, y + 1.45, c[1] + 3.3, 0, .66); k.box(.08, .3, 4.4, '#c4472f', c[0] + 1, y + 1.55, c[1] + 3.3, 0, .66).box(.08, .3, 4.4, '#c4472f', c[0] + 1.8, y + 1.55, c[1] + 3.3, 0, .66); }
  // disc golf tees and baskets
  HOLES.forEach(([t, b], i) => { const a = Math.atan2(b[0] - t[0], b[1] - t[1]); k.box(1.5, .1, 2.6, '#8f8e89', t[0], hAt(...t) + .05, t[1], a); const y = hAt(...b); k.cyl(.04, 1.6, '#c9cdce', b[0], y + .8, b[1]).cyl(.34, .16, '#b8bdbe', b[0], y + .72, b[1], { n: 12 }).cyl(.3, .12, '#e0b93c', b[0], y + 1.42, b[1], { n: 12 }); for (let j = 0; j < 10; j++) k.bar(V3(b[0] + Math.cos(j * .628) * .27, y + 1.36, b[1] + Math.sin(j * .628) * .27), V3(b[0] + Math.cos(j * .628) * .08, y + .8, b[1] + Math.sin(j * .628) * .08), .008, '#dfe3e4'); addSolid(b[0], b[1], .3, 2); });
  // six exercise machines
  FIT.forEach((id, i) => { const p = PLACES[id], x = p.x, z = p.z, y = hAt(x, z), a = p.a = faceLake(x, z), g = (w, h, d, c, u, v, q, rx) => k.box(w, h, d, c, x + u * Math.cos(a) + q * Math.sin(a), y + v, z - u * Math.sin(a) + q * Math.cos(a), a, rx); g(3, .05, 3.4, '#9b9a94', 0, .03, 0); g(.16, 2.2, .16, '#2f5f73', 0, 1.1, -.75); g(.5, .08, .5, '#26292a', 0, .5, -.15); g(.5, .65, .08, '#26292a', 0, .95, -.45, -.12); if (i === 0 || i > 3) { g(1.3, .07, .07, '#d9b34a', 0, 1.9, -.6); g(.07, .9, .07, '#d9b34a', -.55, 1.45, -.3); g(.07, .9, .07, '#d9b34a', .55, 1.45, -.3); } if (i === 1) { g(.08, .08, 1.3, '#d9b34a', 0, .35, .7); g(.7, .5, .08, '#d9b34a', 0, .55, 1.25); } if (i === 2) { g(.08, .08, .9, '#d9b34a', 0, 2.2, -.35); g(1.4, .06, .06, '#d9b34a', 0, 2.05, .05); } if (i === 3) { g(1.2, .07, .07, '#d9b34a', 0, .85, .35); g(.07, .07, .9, '#d9b34a', .6, .85, -.1); g(.07, .07, .9, '#d9b34a', -.6, .85, -.1); } });
  // logs out in the lake: resting spots only swimmers reach
  var LOGS = [[8, -150, .4], [-2, -40, 2], [6, 70, 1]]; LOGS.forEach(([x, z, a]) => { k.add(gCyl(1, 9), '#6d5641', x, .05, z, .42, 4.6, .42, a, Math.PI / 2); addPlat(rectPoly(x, z, .9, 4.6, a), .45); });
  k.chunks();
}
// main entrance sign and one sign per activity
sign(-88, 146.5, .5, ['Lake Aquitaine Park', 'Dawn to 11 p.m.'], 1.35);
sign(-104.5, 111.5, 2.4, ['Fishing dock']); sign(-46, 147.5, 0, ['Lake loop', '1.4 km']); sign(41, 112, -2.4, ['Buoy swim']); sign(-139, 128, -1.8, ['Court']); sign(-99.6, 145.5, .3, ['Splash pad']); sign(131, -138, .2, ['Playland']); sign(-33, -347, .6, ['Disc golf', '5 holes']);

/* ---------- fountain at the north end ---------- */
const FOUNTAIN = [-4, -215];

/* ---------- light and time of day ---------- */
const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x8d9a68, 1);
sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 260 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sun.shadow.autoUpdate = false; scene.add(sun, sun.target, hemi);
const lampL = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffc98a, 0, 20, 1.6); scene.add(l); return l; });
const DAY = [ // hour, sun colour, sun strength, zenith, horizon, ambient strength
  [0, '#8fa8e0', .5, '#070d22', '#16233f', .42], [5, '#8fa8e0', .4, '#0d1636', '#2b3558', .45], [6.6, '#ffb07a', 1.5, '#4f7fb8', '#f3c3a0', .8], [9, '#fff0d8', 3, '#3f86cf', '#c4dff0', 1.15], [15.5, '#fff1d6', 3.2, '#3a80ca', '#c9e0ec', 1.15], [18, '#ffc27a', 2.7, '#4a80ba', '#f3d2a6', 1], [19.4, '#ff8a4c', 1.5, '#4a5f9a', '#f2a273', .75], [20.6, '#8f9fe0', .4, '#131b42', '#4a4568', .5], [24, '#8fa8e0', .5, '#070d22', '#16233f', .42]].map(d => [d[0], new THREE.Color(d[1]), d[2], new THREE.Color(d[3]), new THREE.Color(d[4]), d[5]]);
function setTime(h, px, pz) {
  let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] <= h) i++; const a = DAY[i], b = DAY[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  const night = U.uNight.value = 1 - smooth(h, 5.2, 7) * (1 - smooth(h, 19.2, 20.6)), day = h > 5.8 && h < 20, q = day ? clamp((h - 5.8) / 14.2, .04, .96) * Math.PI : 1.1;
  U.uSun.value.set(-Math.cos(q) * -1, Math.max(.12, Math.sin(q) * .95), day ? .45 : -.5).normalize(); if (day) U.uSun.value.x = Math.cos(q); U.uSun.value.normalize();
  const str = lerp(a[2], b[2], t); U.uSunC.value.copy(a[1]).lerp(b[1], t).multiplyScalar(str * .5); U.uTop.value.copy(a[3]).lerp(b[3], t); U.uHor.value.copy(a[4]).lerp(b[4], t); U.uFogC.value.copy(U.uHor.value).lerp(U.uTop.value, .22); scene.fog.color.copy(U.uFogC.value);
  const am = lerp(a[5], b[5], t); hemi.intensity = am * 1.6; hemi.color.copy(U.uTop.value).lerp(new THREE.Color(1, 1, 1), .55 - night * .35); U.uAmb.value.copy(hemi.color).multiplyScalar(am * .55);
  sun.color.copy(a[1]).lerp(b[1], t); sun.intensity = str; sun.target.position.set(px, 0, pz); sun.position.set(px, 0, pz).addScaledVector(U.uSun.value, 130);
  glowMat.color.set(0x5a5548).lerp(_c.set(0xffe2b0).multiplyScalar(1.6), night);
  if (night > .05) { const l = lampPos.map(p => [dist(p.x, p.z, px, pz), p]).sort((x, y) => x[0] - y[0]); lampL.forEach((L, j) => { L.position.copy(l[j][1]); L.intensity = night * 26; }); } else lampL.forEach(L => L.intensity = 0);
}
