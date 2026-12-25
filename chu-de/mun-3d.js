/* Visora · Mụn — hình 3D + tương tác (dùng lại khung vẽ của trang vitamin C)
   Một renderer WebGL dùng chung, vẽ lần lượt vào từng khung <canvas class="v3d"> đang hiện trên màn hình. */
import * as THREE from 'three';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 11; const sr = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const FONT = '"Segoe UI","Noto Sans", system-ui, sans-serif';

/* ================= renderer dùng chung ================= */
let R = null, RW = 1, RH = 1;
try { R = new THREE.WebGLRenderer({antialias: true, alpha: true}); R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; R.setClearColor(0x000000, 0); }
catch (e) { R = null; }

const views = [];
const vio = new IntersectionObserver(es => es.forEach(e => { const v = e.target._view; if (!v) return; v.visible = e.isIntersecting; if (e.isIntersecting) { v.init(); v.dirty = true; } }), {rootMargin: '160px'});

class View {
  constructor(id, setup, opt = {}) {
    this.canvas = document.getElementById(id); if (!this.canvas) return;
    this.canvas._view = this; this.setup = setup; this.opt = opt; this.ctx = this.canvas.getContext('2d');
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(opt.fov || 30, 1, .1, 200);
    this.pivot = new THREE.Group(); this.root = new THREE.Group(); this.scene.add(this.pivot); this.pivot.add(this.root);
    const c = opt.center || [0, 0, 0]; this.root.position.set(-c[0], -c[1], -c[2]);
    this.yaw = this.ty = this.baseYaw = opt.yaw || 0; this.pitch = this.tp = opt.pitch || 0;
    this.zoom = opt.zoom || 1.12; this.sway = opt.sway ?? .12; this.t = 0; this.userAt = -1e9; this.ready = false; this.visible = false; this.dirty = true;
    views.push(this); vio.observe(this.canvas); this.bind();
  }
  init() { if (this.ready || !R) return; this.ready = true; lights(this.scene, this.opt.dark); this.setup(this); this.pivot.rotation.set(0, 0, 0); this.scene.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(this.root); this.corners = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) this.corners.push(V3(x, y, z)); this.fit = 1; }
  bind() {
    const c = this.canvas; let d = null;
    const zm = f => { this.zoom = clamp(this.zoom * f, .45, 2.6); this.dirty = true; this.userAt = performance.now(); };
    let act = false; c.addEventListener('pointerdown', () => { act = true; }); c.addEventListener('pointerleave', () => { act = false; });
    c.addEventListener('wheel', e => { if (!(e.ctrlKey || act)) return; e.preventDefault(); zm(Math.exp(e.deltaY * .0015)); }, {passive: false});
    const st = c.closest('.stage'); if (st) {  const b = document.createElement('div'); b.className = 'zbar';
      b.innerHTML = '<button type="button" aria-label="Phóng to">＋</button><button type="button" aria-label="Thu nhỏ">－</button><button type="button" aria-label="Đặt lại góc nhìn">⟲</button>';
      const [bi, bo, br] = b.children; bi.onclick = () => zm(.82); bo.onclick = () => zm(1.22); br.onclick = () => { this.zoom = this.opt.zoom || 1.12; this.ty = this.baseYaw; this.tp = this.opt.pitch || 0; this.userAt = -1e9; this.dirty = true; };
      st.appendChild(b); }
    const pts = new Map(); let pd = 0;
    c.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); }); c.addEventListener('pointerup', e => { pts.delete(e.pointerId); pd = 0; }); c.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pd = 0; });
    c.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; const dd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pd) zm(pd / dd); pd = dd; } });
    c.addEventListener('pointerdown', e => { d = {x: e.clientX, y: e.clientY, yaw: this.ty, p: this.tp, moved: false}; });
    c.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > 6) { d.moved = true; try { c.setPointerCapture(e.pointerId); } catch (_) {} }
      if (d.moved) { const lim = this.opt.yawLim || 1.3; this.ty = clamp(d.yaw + dx * .008, this.baseYaw - lim, this.baseYaw + lim); this.tp = clamp(d.p + dy * .004, -.3, .45); this.userAt = performance.now(); this.dirty = true; } });
    const up = e => { if (d && !d.moved) { const r0 = c.getBoundingClientRect(), px = (e.clientX - r0.left) * DPR, py = (e.clientY - r0.top) * DPR;
        const hit = (this._lg || []).map(l => ({l, d: Math.hypot(l.a.x - px, l.a.y - py)})).sort((a, b) => a.d - b.d)[0];
        if (hit && hit.d < 34 * DPR) { this._act = this._act === hit.l.text ? null : hit.l.text; this.dirty = true; d = null; return; } if (this._act) { this._act = null; this.dirty = true; } }
      if (d && !d.moved && this.onPick) { const r = c.getBoundingClientRect(); this.onPick(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); } d = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', () => { d = null; });
  }
  step(dt) {
    this.t += dt;
    if (performance.now() - this.userAt > 4000 && !REDUCE) this.ty = this.baseYaw + Math.sin(this.t * .22) * this.sway;
    const k = REDUCE ? 1 : Math.min(1, dt * 5); this.yaw += (this.ty - this.yaw) * k; this.pitch += (this.tp - this.pitch) * k;
    this.pivot.rotation.set(this.pitch, this.yaw, 0);
    if (this.update) this.update(dt, this.t);
  }
  draw() {
    const c = this.canvas, w = Math.max(2, Math.round(c.clientWidth * DPR)), h = Math.max(2, Math.round(c.clientHeight * DPR));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.fit = 1; }
    if (w > RW || h > RH) { RW = Math.max(RW, w); RH = Math.max(RH, h); R.setSize(RW, RH, false); }
    const asp = w / h, cam = this.camera, o = this.opt, look = V3(...(o.look || [0, 0, 0]));
    const k = Math.max(1, Math.pow((o.refAspect || 1.6) / asp, .85)) * this.zoom ;
    cam.aspect = asp; cam.position.copy(V3(...(o.cam || [0, 0, 10])).sub(look).multiplyScalar(k).add(look)); cam.lookAt(look); cam.updateProjectionMatrix();
    R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.setScissorTest(true); R.clear(); R.render(this.scene, cam);
    const x = this.ctx; x.clearRect(0, 0, w, h); x.drawImage(R.domElement, 0, RH - h, w, h, 0, 0, w, h);
    this.w = w; this.h = h; this._lg = []; this._st = null; if (this.overlay) { x.save(); this.overlay(x, w, h); x.restore(); }
    drawLabels(x, this);
  }
  proj(p) { const v = this.root.localToWorld(p.clone()).project(this.camera); return {x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, z: v.z}; }
}

function lights(s) {
  s.add(new THREE.HemisphereLight(0xffffff, 0xfff4f8, 1.45)); s.add(new THREE.AmbientLight(0xffffff, .4));
  const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(5, 9, 7); s.add(d);
  const f = new THREE.DirectionalLight(0xffffff, .8); f.position.set(-7, 3, 6); s.add(f);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  for (const v of views) { if (!v.ready || !v.visible) continue; if (REDUCE && !v.dirty) continue; v.step(REDUCE ? 0 : dt); v.draw(); v.dirty = false; }
  requestAnimationFrame(frame);
}

/* ---------- tiện ích vẽ ---------- */
const MC = {};
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return MC[k] || (MC[k] = new THREE.MeshStandardMaterial({color: c, roughness: .45, metalness: 0, ...o})); };
const mkCanvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
const canvasTex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const tube = (pts, r, mat, seg = 64, rs = 10) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), seg, r, rs), mat);
const ball = (r, mat, seg = 18) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * .7)), mat);
const glowTex = (() => { let t; return () => t || (t = (() => { const c = mkCanvas(128, 128), g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return canvasTex(c); })()); })();
const glow = (color, size, op = .8) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex(), color, transparent: true, opacity: op, depthWrite: false})); s.scale.set(size, size, 1); return s; };
const textSprite = (txt, color = '#fff', size = .2, bg = null) => {
  const c = mkCanvas(128, 128), g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); }
  g.fillStyle = color; g.font = `600 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(c), transparent: true, depthWrite: false})); s.scale.set(size, size, 1); return s; };

/* nhãn có đường dẫn, vẽ trên canvas 2D sau khi render */
function tag(x, v, p, text) { const a = v.proj(p); if (a.z <= 1) v._lg.push({a, text}); }
function drawLabels(x, v) {
  const S = DPR, cw = v.w / S, fs = (cw < 300 ? 10.5 : cw < 480 ? 12 : 13) * S, pad = fs * .6, m = 6 * S, lh = fs * 1.35;
  if (v._st && cw >= 340) { const L = v._st; x.font = `600 ${fs}px ${FONT}`; x.textBaseline = 'middle'; const tw = Math.max(...L.map(l => x.measureText(l).width)); const bh = L.length * lh + pad * 1.2;
    x.fillStyle = 'rgba(255,255,255,.9)'; rr(x, m, m, tw + pad * 2, bh, 8 * S); x.fill();
    L.forEach((l, k) => { x.fillStyle = k ? '#3F3A33' : '#7C2D12'; x.font = `${k ? 400 : 600} ${fs}px ${FONT}`; x.fillText(l, m + pad, m + pad * .6 + lh * .5 + k * lh); }); }
  const pulse = 1 + .18 * Math.sin(performance.now() / 300);
  v._lg.forEach(l => { const on = v._act === l.text, r = (on ? 7 : 5.5) * S * (on ? 1 : pulse);
    x.fillStyle = on ? '#C2410C' : '#EA7A0C'; x.strokeStyle = '#fff'; x.lineWidth = 2 * S; x.beginPath(); x.arc(l.a.x, l.a.y, r, 0, 7); x.fill(); x.stroke(); });
  const l = v._lg.find(q => q.text === v._act); if (!l) return;
  x.font = `600 ${fs}px ${FONT}`; x.textBaseline = 'middle'; const maxW = Math.min(v.w * .62, 280 * S), words = l.text.split(' '), lines = []; let cur = '';
  words.forEach(w => { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }); if (cur) lines.push(cur);
  const bw = Math.max(...lines.map(t => x.measureText(t).width)) + pad * 2, bh = lines.length * lh + pad * 1.1;
  let bx = l.a.x + 12 * S, by = l.a.y - bh - 12 * S; if (bx + bw > v.w - m) bx = l.a.x - 12 * S - bw; if (bx < m) bx = clamp(l.a.x - bw / 2, m, v.w - bw - m); if (by < m) by = l.a.y + 14 * S;
  x.fillStyle = '#1C1206'; rr(x, bx, by, bw, bh, 8 * S); x.fill();
  lines.forEach((t, k) => { x.fillStyle = '#fff'; x.fillText(t, bx + pad, by + pad * .55 + lh * .5 + k * lh); });
}
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function corner(x, v, lines) { v._st = lines; }

/* ================= hình học khối da + nang lông ================= */
const W = 5, D = 3, HX = 2.5, HZ = 1.5, BOT = -4.2, PX = 240, WT = .13;
const yC = -.1, yJ = x => -.46 - .17 * Math.pow(.5 + .5 * Math.sin(5.2 * x + .8), 2), yR = x => -3.55 + .08 * Math.sin(1.7 * x);
const smooth = t => t * t * (3 - 2 * t);
/* nửa bề rộng lòng nang theo độ sâu */
const prof = pts => y => { if (y >= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y >= pts[i][0]) { const a = pts[i - 1], b = pts[i], t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * smooth(t); } return pts[pts.length - 1][1]; };
const LS = {
  normal: {w: [[0, .2], [-.3, .15], [-1.3, .14], [-3.1, .09]], H: 0, s: .5, gl: 1, bac: 14, neu: 0, fill: 'clear'},
  micro: {w: [[0, .17], [-.35, .15], [-.8, .29], [-1.3, .15], [-3.1, .09]], H: 0, s: .5, gl: 1.12, bac: 40, neu: 0, fill: 'ker', red: .08, kr: [-.4, -1.25]},
  white: {w: [[0, .03], [-.13, .04], [-.42, .4], [-.8, .56], [-1.2, .34], [-1.55, .14], [-3.1, .09]], H: .17, s: .42, gl: .85, bac: 80, neu: 0, fill: 'ker', red: .1, kr: [-.16, -1.5], roof: 1, pale: 1},
  black: {w: [[0, .42], [-.2, .4], [-.6, .52], [-1.0, .42], [-1.5, .14], [-3.1, .09]], H: .06, s: .5, gl: .8, bac: 80, neu: 0, fill: 'ker', red: .06, kr: [0, -1.45], dark: 1},
  papule: {w: [[0, .07], [-.2, .1], [-.6, .42], [-1.0, .5], [-1.45, .2], [-3.1, .09]], H: .3, s: .7, gl: .8, bac: 110, neu: 70, fill: 'ker', red: .62, rr: 1.35, ry: -1.0, kr: [-.3, -1.4], gap: [[1, -.72, -1.12]], spill: 1},
  pustule: {w: [[0, .5], [-.08, .74], [-.32, .78], [-.75, .5], [-1.2, .34], [-1.6, .14], [-3.1, .09]], H: .34, s: .6, gl: .75, bac: 90, neu: 145, fill: 'pus', red: .6, rr: 1.4, ry: -.8, roof: 1, kr: [-.8, -1.5], gap: [[-1, -.8, -1.12]], spill: .7, tip: 1},
  nodule: {w: [[0, .05], [-.4, .1], [-1.0, .3], [-1.6, .34], [-2.1, .2], [-3.1, .09]], H: .3, s: 1.0, gl: 0, bac: 120, neu: 300, fill: 'ker', red: .95, rr: 1.9, ry: -1.9, kr: [-.7, -2.1], gap: [[1, -.95, -1.95], [-1, -1.2, -2.05]], spill: 1.5, abs: [0, -1.95, 1.3, 1.12]},
  cyst: {w: [[0, .05], [-.55, .08], [-.85, .42], [-1.3, 1.08], [-1.85, 1.3], [-2.4, 1.05], [-2.85, .42], [-3.1, .1]], H: .38, s: .95, gl: 0, bac: 130, neu: 130, fill: 'cyst', red: .6, rr: 2.1, ry: -1.9, kr: [-.8, -2.95]},
  fungal: {w: [[0, .2], [-.3, .24], [-.7, .34], [-1.15, .24], [-1.5, .13], [-3.1, .09]], H: .17, s: .38, gl: 1, bac: 0, yeast: 75, neu: 45, fill: 'ker', red: .5, rr: 1.0, ry: -.7, kr: [-.35, -1.3], tip: .5}};
for (const k in LS) { const L = LS[k]; L.k = k; L.f = prof(L.w); }
const edgeF = (x, z) => clamp(Math.min((HX - Math.abs(x)) / .7, (z + HZ) / .7), 0, 1);
const hump = (L, x, z = HZ) => L.H ? L.H * Math.exp(-(x * x + (z - HZ) ** 2) / (2 * L.s * L.s)) * smooth(edgeF(x, z)) : 0;
const WD = 1.4, wy = (L, x, y) => y + hump(L, x) * clamp(1 + y / WD, 0, 1);
const inGap = (L, side, y) => (L.gap || []).some(g => g[0] === side && y <= g[1] && y >= g[2]);

/* danh sách tế bào, vi khuẩn (dùng chung cho hình 3D và hình phẳng) */
function cells(L) {
  if (L.cl) return L.cl; seed = 311 + L.k.length * 97 + L.k.charCodeAt(0); const o = {bac: [], neu: [], yeast: [], seb: []};
  const lumen = (a, b, m = .86) => { const y = sr(a, b); return [sr(-1, 1) * L.f(y) * m, y]; };
  const [ka, kb] = L.kr || [-.3, -1.6];
  for (let i = 0, cx = 0, cy = 0; i < L.bac; i++) { if (i % 9 === 0) [cx, cy] = L.k === 'normal' ? lumen(-.3, -1.4, .8) : lumen(ka + (kb - ka) * .35, kb + .1, .7); const y = clamp(cy + sr(-.09, .09), kb + .04, ka - .05), x = cx + sr(-.09, .09), m = L.f(y) * .88; o.bac.push([clamp(x, -m, m), y, sr(0, 3.1)]); }
  if (L.k === 'nodule') for (let i = 0; i < 46; i++) o.bac.push([sr(-.9, .9), sr(-1.4, -2.6), sr(0, 3)]);
  for (let i = 0; i < (L.yeast || 0); i++) { const p = lumen(-.2, -1.35, .78); o.yeast.push([...p, sr(.03, .045), sr(0, 6.28), sr() < .4]); }
  const N = L.neu; let tries = 0;
  while (o.neu.length < N && tries++ < 9000) { let x, y, r = sr(.05, .066);
    if (L.k === 'pustule') { if (o.neu.length < 80) [x, y] = lumen(-.07, -.85, .9); else { const a = sr(0, 6.28), q = Math.sqrt(sr()) * .75; x = -.85 + Math.cos(a) * q * .8; y = -1.0 + Math.sin(a) * q * .65; if (Math.abs(x) < L.f(y) + WT + .06 || y > yJ(x) - .08) continue; } }
    else if (L.k === 'papule') { const a = sr(0, 6.28), q = Math.sqrt(sr()) * .85; x = 1.0 + Math.cos(a) * q * .85; y = -1.0 + Math.sin(a) * q * .62; if (Math.abs(x) < L.f(y) + WT + .06 && !inGap(L, 1, y) || y > yJ(x) - .08) continue; }
    else if (L.k === 'nodule') { const a = sr(0, 6.28), q = Math.sqrt(sr()); x = Math.cos(a) * q * 1.25; y = -1.95 + Math.sin(a) * q * 1.05; if (y > -.9) continue; }
    else if (L.k === 'cyst') { if (o.neu.length < 60) { [x, y] = lumen(-1.5, -2.6, .8); } else { y = sr(-1.0, -2.8); x = (sr() < .5 ? -1 : 1) * (L.f(y) + WT + sr(.08, .5)); if (Math.abs(x) > 2.3) continue; } }
    else { y = sr(-.65, -1.5); x = (sr() < .5 ? -1 : 1) * (L.f(y) + WT + sr(.06, .42)); if (y > yJ(x) - .06) continue; }
    if (o.neu.some(p => Math.hypot(p[0] - x, p[1] - y) < r + p[2] - .012)) continue; o.neu.push([x, y, r, sr(0, 6.28)]); }
  if (L.gl) [-1, 1].forEach(s => { const b = L.f(-1.75) + WT; [[.52, -1.75, .34, .27], [.98, -2.0, .32, .27], [.55, -2.25, .33, .26]].forEach(([lx, ly, rx, ry]) => { rx *= L.gl; ry *= L.gl; const cx = s * (b + lx * L.gl), cy = ly + (1 - L.gl) * .2; for (let i = 0, t = 0; i < 34 && t < 400; t++) { const a = sr(0, 6.28), q = Math.sqrt(sr()), x = cx + Math.cos(a) * q * rx, y = cy + Math.sin(a) * q * ry, r = (.062 + .03 * (1 - q)) * Math.sqrt(L.gl); if (o.seb.some(p => Math.hypot(p[0] - x, p[1] - y) < (r + p[2]) * .72)) continue; o.seb.push([x, y, r]); i++; } (o.lobe = o.lobe || []).push([cx, cy, rx + .07, ry + .07]); }); });
  return L.cl = o;
}

/* vẽ mặt cắt: nền da + nang lông theo từng loại mụn */
function paintFace(len, L) {
  seed = 97 + Math.round(len * 13); const cw = Math.round(len * PX), ch = Math.round(-BOT * PX), cv = mkCanvas(cw, ch), g = cv.getContext('2d');
  const x0 = -len / 2, X = x => (x - x0) * PX, Y = y => -y * PX, ux = px => px / PX + x0;
  const band = (a, b) => { const p = new Path2D(); for (let px = 0; px <= cw; px += 4) p.lineTo(px, Y(a(ux(px)))); for (let px = cw; px >= 0; px -= 4) p.lineTo(px, Y(b(ux(px)))); p.closePath(); return p; };
  const wavy = (px, py, ln, ang, amp, ph, st = 8) => { const p = new Path2D(); for (let s = 0; s <= ln; s += st) { const o = Math.sin(s * .06 + ph) * amp; p.lineTo(px + Math.cos(ang) * s - Math.sin(ang) * o, py + Math.sin(ang) * s + Math.cos(ang) * o); } return p; };
  /* trung bì: bó collagen, sợi mảnh, nguyên bào sợi */
  g.fillStyle = '#FFBACB'; g.fillRect(0, 0, cw, ch); g.lineCap = 'round';
  for (let i = 0; i < cw * .46; i++) { const px = sr(-90, cw), py = sr(Y(-.9), Y(-3.7)), lw = sr(7, 13), p = wavy(px, py, sr(80, 210), sr(-.28, .28), sr(3, 7), sr(0, 6)); g.strokeStyle = ['#FF9BB7', '#FF8FAE', '#FFA9C1', '#FC86A6'][i % 4]; g.lineWidth = lw; g.stroke(p); g.save(); g.translate(0, -lw * .28); g.strokeStyle = 'rgba(255,214,225,.9)'; g.lineWidth = 2; g.stroke(p); g.restore(); }
  const pap = band(x => yJ(x) + .05, x => -.95 + .04 * Math.sin(3 * x)); g.save(); g.clip(pap); g.fillStyle = '#FFD2DC'; g.fill(pap); for (let i = 0; i < cw * .4; i++) { g.strokeStyle = 'rgba(232,82,128,.5)'; g.lineWidth = 1.3; g.stroke(wavy(sr(0, cw), sr(Y(-.4), Y(-1)), sr(14, 34), sr(0, 6.28), 2, sr(0, 6), 4)); } g.restore();
  for (let i = 0; i < cw / 26; i++) { g.fillStyle = '#9B2C8A'; g.beginPath(); g.ellipse(sr(0, cw), sr(Y(-.8), Y(-3.5)), 9, 2.6, sr(-.4, .4), 0, 7); g.fill(); }
  /* hạ bì */
  const hyp = band(yR, () => BOT - .1); g.save(); g.clip(hyp); g.fillStyle = '#FFC640'; g.fill(hyp);
  for (let y = Y(-3.45); y < ch + 30; y += 40) for (let x = -10; x < cw + 30; x += 43) { const px = x + sr(-6, 6) + ((y / 40 | 0) % 2) * 21, py = y + sr(-5, 5), r = sr(19, 23), gr = g.createRadialGradient(px - 6, py - 7, 1, px, py, r); gr.addColorStop(0, '#FFFBD0'); gr.addColorStop(1, '#FFDB3D'); g.fillStyle = gr; g.strokeStyle = '#F29A00'; g.lineWidth = 1.6; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.stroke(); } g.restore();
  /* viêm: quầng đỏ, tế bào lympho */
  if (L && L.red > .05) { const cx = X(0), cy = Y(L.ry || -.8), r = (L.rr || .9) * PX, gr = g.createRadialGradient(cx, cy, r * .15, cx, cy, r); gr.addColorStop(0, `rgba(214,20,44,${L.red})`); gr.addColorStop(.6, `rgba(224,36,62,${L.red * .6})`); gr.addColorStop(1, 'rgba(224,36,62,0)'); g.fillStyle = gr; g.fillRect(0, 0, cw, Y(-3.6));
    if (L.neu) for (let i = 0; i < 260; i++) { const a = sr(0, 6.28), q = Math.sqrt(sr()) * r * .95, px = cx + Math.cos(a) * q, py = cy + Math.sin(a) * q * .8; if (py < Y(-.7)) continue; g.fillStyle = '#5B2A86'; g.beginPath(); g.arc(px, py, sr(3, 4.6), 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.stroke(); } }
  /* biểu bì */
  const ep = band(() => 0, yJ); g.save(); g.clip(ep); g.fillStyle = '#FFC79E'; g.fill(ep);
  for (let y = Y(yC) + 8; y < Y(-.68); y += 16) for (let x = -10; x < cw + 10; x += 19) { const px = x + sr(-4, 4) + ((y / 16 | 0) % 2) * 9, py = y + sr(-2, 2); keratino(g, px, py, 10.5, (py - Y(yC)) < 26); } g.restore();
  basal(g, px => Y(yJ(ux(px))), cw);
  const sc = band(() => 0, () => yC); const corneum = () => { g.save(); g.clip(sc); g.fillStyle = '#FBE9C2'; g.fillRect(0, 0, cw, 40); for (let y = 2; y < Y(yC); y += 4) { g.setLineDash([sr(40, 90), sr(3, 7)]); g.lineDashOffset = sr(0, 90); g.strokeStyle = (y / 4 | 0) % 2 ? '#E0A960' : '#FFF8DC'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-10, y); g.lineTo(cw + 10, y + sr(-1, 1)); g.stroke(); } g.setLineDash([]); g.restore(); };
  corneum();
  if (L) follicle(g, L, X, Y, corneum);
  g.fillStyle = 'rgba(90,45,20,.16)'; g.fillRect(0, 0, 2, ch); g.fillRect(cw - 2, 0, 2, ch);
  return cv;
}
function keratino(g, px, py, r, flat) { if (flat) { g.fillStyle = '#FFC48A'; g.strokeStyle = '#E8834A'; g.lineWidth = 1.3; g.beginPath(); g.ellipse(px, py, r * 1.25, r * .45, 0, 0, 7); g.fill(); g.stroke(); return; }
  g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + sr(-.2, .2), q = r + sr(-1.4, 1.4); g.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q * .9); } g.closePath(); g.fillStyle = `hsl(${20 + sr(-4, 4)},100%,${83 + sr(-3, 3)}%)`; g.fill(); g.strokeStyle = '#F07848'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = '#B23A7E'; g.beginPath(); g.arc(px, py, r * .34, 0, 7); g.fill(); }
function basalCells(g, pts, off) { let acc = 99; for (let i = 1; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i + 1], c = pts[i]; acc += Math.hypot(c[0] - a[0], c[1] - a[1]); if (acc < 12) continue; acc = 0; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L * off, ny = -(b[0] - a[0]) / L * off, ang = Math.atan2(ny, nx) - Math.PI / 2, cx = c[0] + nx * 9, cy = c[1] + ny * 9; g.fillStyle = '#FF9A6E'; g.strokeStyle = '#F2663C'; g.lineWidth = 1.3; g.beginPath(); g.ellipse(cx, cy, 5.8, 9.5, ang, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#8E1F5E'; g.beginPath(); g.ellipse(cx, cy, 3, 5.4, ang, 0, 7); g.fill(); } }
function basal(g, fy, cw) { const pts = []; for (let px = -4; px <= cw + 4; px += 3) pts.push([px, fy(px)]); basalCells(g, pts, 1); g.strokeStyle = '#E0243E'; g.lineWidth = 3.6; g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.stroke(); }

function follicle(g, L, X, Y, corneum) {
  const YB = -3.1, ys = []; for (let y = 0; y >= YB; y -= .02) ys.push(y);
  const outl = (o, sc = 1, a = 0, b = YB) => { const p = new Path2D(), q = ys.filter(y => y <= a && y >= b); q.forEach(y => p.lineTo(X(-(L.f(y) * sc + o)), Y(y))); q.slice().reverse().forEach(y => p.lineTo(X(L.f(y) * sc + o), Y(y))); p.closePath(); return p; };
  /* tuyến bã: nền tiểu thùy + ống tuyến */
  const C = cells(L);
  if (L.gl) { [-1, 1].forEach(s => { const b = L.f(-1.5) + WT; g.strokeStyle = '#F6B93B'; g.lineWidth = 30; g.beginPath(); g.moveTo(X(0), Y(-1.42)); g.quadraticCurveTo(X(s * (b + .1)), Y(-1.5), X(s * (b + .4 * L.gl)), Y(-1.8)); g.stroke(); });
    C.lobe.forEach(([x, y, rx, ry]) => { g.fillStyle = '#FFE9A8'; g.strokeStyle = '#E08A1E'; g.lineWidth = 4; g.beginPath(); g.ellipse(X(x), Y(y), rx * PX, ry * PX, 0, 0, 7); g.fill(); g.stroke(); }); }
  /* ổ áp xe của nốt/cục */
  if (L.abs) { const [ax, ay, rx, ry] = L.abs; g.save(); g.beginPath(); for (let a = 0; a < 6.3; a += .12) { const q = 1 + .05 * Math.sin(5 * a) + .035 * Math.sin(9 * a + 1); g.lineTo(X(ax + Math.cos(a) * rx * q), Y(ay + Math.sin(a) * ry * q)); } g.closePath(); const gr = g.createRadialGradient(X(ax), Y(ay), 20, X(ax), Y(ay), rx * PX); gr.addColorStop(0, '#F7E7A0'); gr.addColorStop(.45, '#F3B98A'); gr.addColorStop(.8, '#D94A55'); gr.addColorStop(1, 'rgba(180,16,40,.55)'); g.fillStyle = gr; g.fill(); g.restore(); }
  /* thành nang (biểu mô) */
  const wall = outl(WT); g.save(); g.clip(wall); g.fillStyle = '#FFC79E'; g.fill(wall);
  for (let y = -.05; y > YB; y -= .062) [-1, 1].forEach(s => { for (let k = 0; k < 2; k++) keratino(g, X(s * (L.f(y) + .025 + k * .055)), Y(y) + sr(-2, 2), 8, false); }); g.restore();
  [-1, 1].forEach(s => { const pts = ys.filter(y => y < yJ(s * (L.f(y) + WT)) + .02).map(y => [X(s * (L.f(y) + WT)), Y(y)]); basalCells(g, pts, s < 0 ? -1 : 1); g.strokeStyle = '#E0243E'; g.lineWidth = 3.6; g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.stroke(); });
  /* lòng nang */
  const lum = outl(0); g.save(); g.clip(lum);
  g.fillStyle = {clear: '#FFF6D6', ker: '#FFE9A6', pus: '#F4E48C', cyst: '#FBE7A2'}[L.fill]; g.fill(lum);
  if (L.kr) { const [a, b] = L.kr, m = (a + b) / 2; g.save(); if (L.fill === 'pus') g.globalAlpha = .7;
    if (L.fill === 'cyst') { for (let f = .95; f > .3; f -= .055) { g.setLineDash([sr(60, 130), sr(6, 14)]); g.lineDashOffset = sr(0, 99); g.strokeStyle = f * 100 % 11 < 5.5 ? '#D99A3E' : '#FFFBEA'; g.lineWidth = 4; const p = new Path2D(); for (let t = 0; t < 6.4; t += .08) p.lineTo(X(Math.cos(t) * 1.27 * f), Y(-1.87 + Math.sin(t) * .98 * f)); g.stroke(p); } const gr = g.createRadialGradient(X(.1), Y(-1.9), 10, X(.1), Y(-1.9), 190); gr.addColorStop(0, 'rgba(226,214,110,1)'); gr.addColorStop(.7, 'rgba(236,222,130,.8)'); gr.addColorStop(1, 'rgba(236,222,130,0)'); g.fillStyle = gr; g.fillRect(X(-1.2), Y(-1), 2.6 * PX, 2 * PX); }
    else { let n = 0; for (let f = .94; f > .04; f -= .085, n++) { const p = new Path2D(), q = ys.filter(y => y <= a && y >= b); const mp = y => L.dark && y > m ? y : m + (y - m) * (1 - (1 - f) * .55); q.forEach(y => p.lineTo(X(-L.f(y) * f), Y(mp(y)))); q.slice().reverse().forEach(y => p.lineTo(X(L.f(y) * f), Y(mp(y)))); if (!L.dark) p.closePath(); g.setLineDash([sr(26, 60), sr(3, 8)]); g.lineDashOffset = sr(0, 60); g.strokeStyle = n % 2 ? '#FFFDF2' : '#D2944A'; g.lineWidth = 3.4; g.stroke(p); } }
    g.restore(); g.setLineDash([]); }
  if (L.dark) { const gr = g.createLinearGradient(0, 0, 0, Y(-.62)); gr.addColorStop(0, 'rgba(24,14,8,1)'); gr.addColorStop(.35, 'rgba(48,28,14,.93)'); gr.addColorStop(.7, 'rgba(110,66,26,.5)'); gr.addColorStop(1, 'rgba(140,90,40,0)'); g.fillStyle = gr; g.fillRect(X(-1), 0, 2 * PX, Y(-.62)); g.fillStyle = 'rgba(12,6,3,.8)'; for (let i = 0; i < 160; i++) { const y = -Math.pow(sr(), 1.6) * .6; g.beginPath(); g.arc(X(sr(-1, 1) * L.f(y)), Y(y), sr(1.5, 3), 0, 7); g.fill(); } }
  if (L.fill === 'pus') { const gr = g.createLinearGradient(0, 0, 0, Y(-1)); gr.addColorStop(0, 'rgba(250,240,160,.95)'); gr.addColorStop(.75, 'rgba(238,220,116,.9)'); gr.addColorStop(1, 'rgba(238,220,116,0)'); g.fillStyle = gr; g.fillRect(X(-1), 0, 2 * PX, Y(-1)); }
  g.restore(); g.strokeStyle = '#E08A4E'; g.lineWidth = 2; g.stroke(lum);
  /* chỗ vỡ thành nang */
  (L.gap || []).forEach(([s, a, b]) => { const m = (a + b) / 2, h = (a - b) / 2, x = L.f(m), R = (L.spill || 1) * .55; const gr = g.createRadialGradient(X(s * x), Y(m), 6, X(s * (x + R * .5)), Y(m), R * PX); gr.addColorStop(0, '#FFE9A6'); gr.addColorStop(.45, 'rgba(250,196,110,.9)'); gr.addColorStop(1, 'rgba(240,90,80,0)'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(X(s * (x - .12)), Y(m + h * .8)); g.lineTo(X(s * (x + WT)), Y(m + h * .75)); g.quadraticCurveTo(X(s * (x + R)), Y(m + h * 1.7), X(s * (x + R * 1.35)), Y(m)); g.quadraticCurveTo(X(s * (x + R)), Y(m - h * 1.7), X(s * (x + WT)), Y(m - h * .75)); g.lineTo(X(s * (x - .12)), Y(m - h * .8)); g.closePath(); g.fill();
    for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? '#FFFDF2' : '#D2944A'; g.lineWidth = 3; const px = X(s * (x + sr(-.08, R))), py = Y(m + sr(-h, h) * .8), t = sr(-.5, .5); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(t) * 16, py + Math.sin(t) * 16); g.stroke(); } });
  /* phủ lại lớp sừng khi lỗ chân lông bị kín */
  if (L.roof) { g.save(); g.beginPath(); g.rect(0, 0, g.canvas.width, Y(L.k === 'pustule' ? -.055 : -.09)); g.clip(); corneum(); g.restore(); }
}

let SIDE = null; const LC = {};
function assets(L) { if (LC[L.k]) return LC[L.k]; const cv = paintFace(W, L), t = canvasTex(cv);
  const tc = mkCanvas(800, 480), g = tc.getContext('2d'), P = 160, bc = mkCanvas(800, 480), b = bc.getContext('2d'); seed = 4242; g.fillStyle = '#F3D9B4'; g.fillRect(0, 0, 800, 480); b.fillStyle = '#808080'; b.fillRect(0, 0, 800, 480);
  const st = 40, pts = []; for (let y = -st; y < 520; y += st) { const r = []; for (let x = -st; x < 840; x += st) r.push([x + sr(-13, 13), y + sr(-13, 13)]); pts.push(r); }
  pts.forEach((r, j) => r.forEach((p, i) => { [[j, i + 1], [j + 1, i], [j + 1, i + 1]].forEach(([a, c], n) => { const q = pts[a] && pts[a][c]; if (!q || n === 2 && sr() < .5) return; [g, b].forEach((c2, k) => { c2.strokeStyle = k ? 'rgba(20,20,20,.7)' : 'rgba(150,96,52,.5)'; c2.lineWidth = 1.4; c2.beginPath(); c2.moveTo(...p); c2.lineTo(...q); c2.stroke(); }); }); }));
  const blob = (r, c, soft) => { const gr = g.createRadialGradient(400, 480, 0, 400, 480, r * P); gr.addColorStop(0, c); gr.addColorStop(soft, c); gr.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(0, 0, 800, 480); };
  if (L.red > .3) blob((L.s || .5) * 1.9, `rgba(214,34,54,${Math.min(.72, L.red)})`, .35);
  if (L.pale) blob(.42, 'rgba(255,250,236,.95)', .45); if (L.tip) blob(L.tip === 1 ? .62 : .26, 'rgba(250,240,168,.97)', .62);
  if (L.dark) { blob(.52, 'rgba(120,70,36,.55)', .7); blob(.42, 'rgba(22,12,7,1)', .86); } else if (!L.tip && !L.pale) blob(Math.max(.05, L.w[0][1]), 'rgba(110,64,34,.75)', .6);
  if (!SIDE) { const c = paintFace(D, null), s = canvasTex(c); SIDE = new THREE.MeshStandardMaterial({map: s, roughness: .7, emissive: '#ffffff', emissiveMap: s, emissiveIntensity: .16}); }
  const tt = canvasTex(tc); return LC[L.k] = {cv, mat: new THREE.MeshStandardMaterial({map: t, roughness: .7, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .18}), top: new THREE.MeshStandardMaterial({map: tt, bumpMap: new THREE.CanvasTexture(bc), bumpScale: 1.1, roughness: .5, emissive: '#ffffff', emissiveMap: tt, emissiveIntensity: .08})}; }

function inst(geo, mat, list, fn) { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); fn(o, p, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; return m; }
function makeBlock(k) {
  const L = LS[k], A = assets(L), C = cells(L), G = new THREE.Group(), Z = HZ;
  const fg = new THREE.PlaneGeometry(W, -BOT, 120, 70), fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i) + BOT / 2; fp.setXYZ(i, x, wy(L, x, y), 0); } const fm = new THREE.Mesh(fg, A.mat); fm.position.z = Z; G.add(fm);
  [[HX, 1], [-HX, -1]].forEach(([x, s]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(D, -BOT), SIDE); m.rotation.y = s * Math.PI / 2; m.position.set(x, BOT / 2, 0); G.add(m); });
  const bk = new THREE.Mesh(new THREE.PlaneGeometry(W, -BOT), M('#FFB0C4')); bk.rotation.y = Math.PI; bk.position.set(0, BOT / 2, -Z); G.add(bk);
  const bt = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M('#FFD84A')); bt.rotation.x = Math.PI / 2; bt.position.y = BOT; G.add(bt);
  const tg = new THREE.PlaneGeometry(W, D, 120, 72); tg.rotateX(-Math.PI / 2); const tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) tp.setY(i, hump(L, tp.getX(i), tp.getZ(i))); tg.computeVertexNormals(); G.add(new THREE.Mesh(tg, A.top));
  /* mỡ phồng */
  seed = 777; const fat = []; for (let x = -HX + .1; x < HX; x += .21) for (let y = yR(x) - .13; y > BOT + .08; y -= .2) fat.push([x + sr(-.03, .03), y + sr(-.03, .03), Z + .01, sr(.08, .11)]); for (let z = Z - .1; z > -Z; z -= .21) for (let y = yR(HX) - .13; y > BOT + .08; y -= .2) { fat.push([HX + .01, y, z, sr(.08, .11)]); fat.push([-HX - .01, y, z, sr(.08, .11)]); }
  G.add(inst(new THREE.SphereGeometry(1, 12, 8), M('#FFE03D', {roughness: .3, emissive: '#ffb400', emissiveIntensity: .2}), fat, (o, p) => { o.position.set(p[0], p[1], p[2]); o.scale.setScalar(p[3]); }));
  /* mạch máu, giãn khi viêm */
  const inf = L.red > .3 ? 1.55 : 1, art = M('#F0142A', {roughness: .22, emissive: '#6b0010', emissiveIntensity: .25}), vein = M('#1F4FF0', {roughness: .22, emissive: '#001a6b', emissiveIntensity: .25});
  G.add(tube([[-HX, -3.42, Z], [-1, -3.36, Z + .02], [.8, -3.44, Z + .02], [HX, -3.38, Z]], .055, art)); G.add(tube([[-HX, -3.27, Z], [-1, -3.22, Z + .01], [.8, -3.3, Z + .01], [HX, -3.24, Z]], .05, vein));
  [[-2.15, 1], [2.05, -1]].forEach(([x, s]) => { G.add(tube([[x, -3.38, Z], [x + .05 * s, -2.2, Z + .01], [x - .06 * s, -1.2, Z + .01], [x + .02, -.72, Z + .01]], .032 * inf, art, 40)); G.add(tube([[x + .02, -.72, Z + .01], [x + .13 * s, -.76, Z + .01], [x + .12 * s, -1.4, Z + .01], [x + .17 * s, -2.3, Z + .01], [x + .12 * s, -3.24, Z]], .03 * inf, vein, 50)); });
  if (inf > 1) [[-1.55, 1], [1.5, -1]].forEach(([x, s]) => { if (k === 'cyst') return; G.add(tube([[x - .5 * s, -2.9, Z], [x - .15 * s, -2.4, Z + .02], [x, -1.4, Z + .02], [x + .1 * s, -.78, Z + .02]], .036, art, 40)); });
  /* lông + hành lông */
  const up = hump(L, 0), hs = k === 'cyst' || k === 'nodule'; const hair = M('#5A3A22', {roughness: .35});
  if (!hs) { const pts = [[0, -3.12, Z + .03], [.01, -2.2, Z + .04], [0, -1.4, Z + .045]]; if (L.roof || L.k === 'papule') pts.push([.05, -1.0, Z + .05], [-.04, -.75, Z + .05]); else pts.push([0, -.5, Z + .05], [.02, up + .02, Z + .05], [.12, up + .45, Z + .06], [.32, up + .95, Z + .08]); G.add(tube(pts, .027, hair, 60, 8)); }
  else G.add(tube([[0, -3.12, Z + .02], [.02, -2.95, Z + .02]], .027, hair, 8, 6));
  const bulb = ball(.15, M('#C2683A')); bulb.scale.set(1, 1.25, .45); bulb.position.set(0, -3.12, Z); G.add(bulb); const dp = ball(.055, M('#E8475F')); dp.position.set(0, -3.2, Z + .06); G.add(dp);
  /* lông tơ quanh */
  [[-1.7, -.6], [1.5, -.9], [.4, -1.0], [-.7, -.2], [1.9, .4]].forEach(([x, z]) => { const y = hump(L, x, z); G.add(tube([[x, y - .05, z], [x + .1, y + .25, z], [x + .24, y + .5, z + .04]], .018, hair, 14, 6)); });
  if (C.seb.length) G.add(inst(new THREE.SphereGeometry(1, 14, 10), M('#FFD23A', {roughness: .25, emissive: '#ffae00', emissiveIntensity: .22}), C.seb, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .01); o.scale.set(p[2], p[2], p[2] * .8); }));
  if (C.bac.length) G.add(inst(new THREE.CapsuleGeometry(.014, .045, 3, 8), M('#1D4ED8', {roughness: .3, emissive: '#1e3a8a', emissiveIntensity: .35}), C.bac, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .025); o.rotation.z = p[2]; }));
  if (C.yeast.length) { const ym = M('#0D9488', {roughness: .3, emissive: '#0f766e', emissiveIntensity: .3}), l2 = []; C.yeast.forEach(p => { l2.push([p[0], p[1], p[2]]); if (p[4]) l2.push([p[0] + Math.cos(p[3]) * p[2] * 1.2, p[1] + Math.sin(p[3]) * p[2] * 1.2, p[2] * .6]); }); G.add(inst(new THREE.SphereGeometry(1, 12, 8), ym, l2, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .03); o.scale.setScalar(p[2]); })); }
  if (C.neu.length) { G.add(inst(new THREE.SphereGeometry(1, 16, 10), M('#EFE7FF', {roughness: .35, emissive: '#d8c8ff', emissiveIntensity: .35}), C.neu, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .02); o.scale.set(p[2], p[2], p[2] * .7); }));
    const nu = []; C.neu.forEach(p => { for (let j = 0; j < 3; j++) { const a = p[3] + j * 2.1; nu.push([p[0] + Math.cos(a) * p[2] * .4, p[1] + Math.sin(a) * p[2] * .4, p[2] * .36]); } }); G.add(inst(new THREE.SphereGeometry(1, 8, 6), M('#6D28D9'), nu, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .02 + .052); o.scale.set(p[2], p[2], p[2] * .7); })); }
  if (L.dark) { const cap = new THREE.Mesh(new THREE.SphereGeometry(.4, 28, 12, 0, 6.283, 0, Math.PI / 2), M('#22140B', {roughness: .5})); cap.scale.set(1, .22, 1); cap.position.set(0, up, Z - .005); const hc = new THREE.Group(); hc.add(cap); G.add(hc); }
  return G;
}

/* ================= hoạt chất ================= */
const AC = {
  ret: {n: 'Retinoid bôi', s: 'adapalene, tretinoin', c: '#16A34A', t: 'wall', r: 'top', do: 'Bám vào thành nang, làm tế bào sừng bong đều nên không kết thành nút mới; giảm viêm.'},
  bha: {n: 'BHA', s: 'salicylic acid 0,5–2%', c: '#0891B2', t: 'plug', r: 'top', do: 'Tan trong dầu nên len vào bã nhờn trong lỗ chân lông, làm lỏng các mảng sừng dính.'},
  bpo: {n: 'Benzoyl peroxide', s: '2,5–5%', c: '#111827', t: 'bac', r: 'top', do: 'Vào lòng nang, giải phóng gốc oxy diệt vi khuẩn C. acnes; tiêu sừng nhẹ. Chưa ghi nhận vi khuẩn kháng.'},
  aza: {n: 'Azelaic acid', s: '15–20%', c: '#DB2777', t: 'both', r: 'top', do: 'Vừa tiêu sừng, vừa kháng khuẩn, vừa giảm viêm; làm mờ thâm sau mụn.'},
  clin: {n: 'Kháng sinh bôi', s: 'clindamycin, luôn kèm benzoyl peroxide', c: '#7C3AED', t: 'bac', r: 'top', do: 'Giảm vi khuẩn và viêm. Dùng một mình dễ gây kháng thuốc.'},
  oral: {n: 'Kháng sinh uống', s: 'doxycycline, thuốc kê đơn', c: '#6D28D9', t: 'infl', r: 'blood', do: 'Đi theo máu tới vùng viêm sâu quanh nang, giảm viêm và vi khuẩn.'},
  iso: {n: 'Isotretinoin uống', s: 'thuốc kê đơn, cần theo dõi', c: '#78350F', t: 'gland', r: 'blood', do: 'Đi theo máu tới tuyến bã, làm tuyến teo nhỏ và giảm tiết dầu mạnh; giảm sừng hóa và viêm.'},
  inj: {n: 'Tiêm corticoid vào nốt', s: 'bác sĩ thực hiện', c: '#334155', t: 'core', r: 'needle', do: 'Đưa thuốc kháng viêm thẳng vào ổ viêm sâu, giúp xẹp nhanh.'},
  keto: {n: 'Thuốc kháng nấm', s: 'ketoconazole bôi hoặc gội; thuốc uống do bác sĩ kê', c: '#4338CA', t: 'plug', r: 'top', do: 'Diệt nấm men Malassezia trong lòng nang.'}};
const LV = {main: ['Chính', '#DCFCE7', '#14532D'], sup: ['Hỗ trợ', '#FEF3C7', '#78350F'], rx: ['Bác sĩ chỉ định', '#E0E7FF', '#312E81'], no: ['Không hợp', '#FFE4E6', '#9F1239']};
const MU = [
  {k: 'normal', n: 'Lỗ chân lông khỏe', in: ['Lòng nang thông thoáng, bã nhờn chảy lên mặt da', 'Tế bào sừng bong ra đều, không dính nhau', 'Có sẵn một ít vi khuẩn C. acnes, sống hòa bình với da']},
  {k: 'micro', n: 'Vi nhân mụn', g: 'Chưa viêm rõ', see: 'Mắt thường chưa thấy gì. Da có thể hơi sần khi sờ.', in: ['Tế bào sừng bong chậm, dính lại thành nút nhỏ', 'Bã nhờn bắt đầu ứ phía sau nút', 'Vi khuẩn C. acnes tăng dần; đã có viêm rất nhẹ quanh nang'],
    act: [['ret', 'main', 'Chặn nút sừng ngay từ đầu. Thoa mỏng cả vùng hay lên mụn, không chấm từng nốt.'], ['bha', 'sup', 'Giữ lỗ chân lông thoáng.'], ['aza', 'sup', 'Thay retinoid khi da nhạy cảm.']], no: 'Đừng chà hạt mạnh: ma sát làm viêm thêm mà không lấy được nút sừng.'},
  {k: 'white', n: 'Mụn đầu trắng', g: 'Chưa viêm rõ', see: 'Nốt nhỏ màu da hoặc trắng, hơi gồ, không đỏ, không đau. Còn gọi là mụn ẩn.', in: ['Khối sừng xếp lớp như củ hành, trộn bã nhờn', 'Miệng nang gần như đóng kín, da phủ lên trên', 'Không tiếp xúc không khí nên giữ màu trắng', 'Vi khuẩn C. acnes nằm trong khối bã, chưa có mủ'],
    act: [['ret', 'main', 'Lựa chọn số một: làm lỏng nút và mở miệng nang. Cần khoảng 8–12 tuần.'], ['bha', 'sup', 'Ngấm qua lớp dầu, làm mềm sừng.'], ['aza', 'sup', 'Hợp với da nhạy cảm hoặc dễ thâm.'], ['bpo', 'sup', 'Thêm vào khi có xen kẽ mụn viêm.']], no: 'Không tự nặn: miệng nang kín, ép mạnh dễ làm vỡ thành nang vào trong và thành mụn viêm.'},
  {k: 'black', n: 'Mụn đầu đen', g: 'Chưa viêm rõ', see: 'Chấm đen hoặc nâu ở lỗ chân lông mở rộng, phẳng, không đau.', in: ['Nút sừng và bã nhờn như đầu trắng, nhưng miệng nang mở rộng', 'Phần trên có màu đen do melanin và chất béo bị oxy hóa, không phải bụi bẩn', 'Phần dưới vẫn vàng nhạt'],
    act: [['ret', 'main', 'Đẩy nút ra và ngăn nút mới hình thành.'], ['bha', 'main', 'Vào thẳng lỗ đang mở, hòa trong bã nhờn, làm rã nút. Dễ mua, nhưng ít thử nghiệm hơn retinoid.'], ['aza', 'sup', 'Tiêu sừng nhẹ.'], ['bpo', 'sup', 'Tiêu sừng nhẹ, hữu ích khi có mụn viêm đi kèm.']], no: 'Miếng lột mụn chỉ lấy phần ngọn, vài tuần là đầy lại. Chấm đều, mịn ở mũi thường là sợi bã nhờn, không phải mụn.'},
  {k: 'papule', n: 'Sẩn viêm (mụn đỏ)', g: 'Mụn viêm', see: 'Nốt đỏ, gồ, chắc, đau khi chạm, chưa thấy đầu mủ.', in: ['Thành nang rạn vỡ, bã nhờn, sừng và vi khuẩn tràn ra trung bì', 'Bạch cầu kéo tới bao quanh', 'Mạch máu giãn nên đỏ và sưng', 'Chưa gom thành túi mủ, nên nặn không ra gì'],
    act: [['bpo', 'main', 'Diệt vi khuẩn trong lòng nang.'], ['ret', 'main', 'Phối với benzoyl peroxide: một chất xử lý nút sừng, một chất xử lý vi khuẩn.'], ['aza', 'sup', 'Giảm viêm, hợp da dễ thâm.'], ['clin', 'rx', 'Dùng ngắn hạn, luôn kèm benzoyl peroxide.'], ['oral', 'rx', 'Khi mụn viêm lan rộng, mức vừa đến nặng.']], no: 'Không nặn. BHA dùng một mình thường không đủ cho mụn đang viêm.'},
  {k: 'pustule', n: 'Mụn mủ', g: 'Mụn viêm', see: 'Nốt đỏ có đầu trắng hoặc vàng ở giữa, đau.', in: ['Túi mủ nằm sát mặt da, chỉ còn một lớp sừng mỏng che', 'Mủ gồm bạch cầu trung tính sống và chết, vi khuẩn, bã nhờn, mảnh mô', 'Trung bì xung quanh đỏ và sưng'],
    act: [['bpo', 'main', 'Diệt vi khuẩn. Nồng độ thấp (2,5%) thường dịu hơn.'], ['ret', 'main', 'Thoa cả vùng để ngăn nốt mới.'], ['clin', 'rx', 'Dùng ngắn hạn, luôn kèm benzoyl peroxide.'], ['aza', 'sup', 'Giảm viêm và giảm nguy cơ thâm.'], ['oral', 'rx', 'Khi có nhiều nốt mủ, lan rộng.']], no: 'Miếng dán hydrocolloid hút dịch và ngăn tay chạm vào, nhưng không trị nguyên nhân. Đừng tự chích.'},
  {k: 'nodule', n: 'Mụn bọc (nốt, cục)', g: 'Mụn nặng', see: 'Cục cứng, to, nằm sâu, rất đau, kéo dài nhiều tuần, thường không có đầu.', in: ['Thành nang vỡ ở nhiều chỗ, sâu trong trung bì', 'Ổ viêm lớn gồm bạch cầu, mảnh sừng, vi khuẩn', 'Tuyến bã và collagen xung quanh bị phá hủy nên dễ để lại sẹo'],
    act: [['iso', 'rx', 'Khuyến cáo mạnh cho mụn nặng, để lại sẹo hoặc không đáp ứng cách khác. Gây dị tật thai: tuyệt đối không dùng khi mang thai hay có thể mang thai.'], ['oral', 'rx', 'Giảm viêm sâu, kèm benzoyl peroxide và retinoid bôi.'], ['inj', 'rx', 'Cho nốt to, đau, cần xẹp nhanh.'], ['bpo', 'sup', 'Đi kèm thuốc uống, giúp giảm kháng thuốc.'], ['ret', 'sup', 'Ngăn nốt mới; khó với tới ổ viêm sâu.']], no: 'Đi khám sớm, đừng chờ. Kem bôi không tới được đáy ổ viêm, còn nặn thì gần như chắc chắn làm sẹo nặng hơn.'},
  {k: 'cyst', n: 'Mụn nang', g: 'Mụn nặng', see: 'Khối to, mềm, căng như có dịch bên trong, đau hoặc căng tức.', in: ['Khoang lớn nằm sâu, đầy sừng lỏng, mủ và bã nhờn', 'Có lớp vỏ bao quanh; nhiều “nang” trong mụn thực ra không có vỏ biểu mô hoàn chỉnh (giả nang)', 'Viêm và mô xơ bao bên ngoài, dễ thành sẹo'],
    act: [['iso', 'rx', 'Thuốc chính cho mụn nốt nang nặng. Gây dị tật thai: tuyệt đối không dùng khi mang thai hay có thể mang thai.'], ['inj', 'rx', 'Giảm viêm tại chỗ; bác sĩ có thể kết hợp dẫn lưu.'], ['oral', 'rx', 'Kiểm soát viêm, có thời hạn.'], ['bpo', 'sup', 'Đi kèm kháng sinh uống.'], ['ret', 'sup', 'Duy trì sau khi đã ổn, theo hướng dẫn bác sĩ.']], no: 'Không nặn, không tự chọc. Khối cứ lớn dần ở một chỗ cũng có thể là u nang bã, cần bác sĩ phân biệt.'},
  {k: 'fungal', n: '“Mụn nấm”', g: 'Không phải mụn thật', see: 'Nhiều nốt nhỏ đều nhau, ngứa, hay ở trán, ngực, lưng. Không có đầu đen, đầu trắng.', in: ['Nấm men Malassezia tròn, nảy chồi trong lòng nang', 'Tên đúng: viêm nang lông do Malassezia', 'Bạch cầu bao quanh nang, viêm nông'],
    act: [['keto', 'main', 'Đúng tác nhân. Trường hợp lan rộng thường cần thuốc uống theo đơn.'], ['clin', 'no', 'Kháng sinh không diệt nấm và có thể làm nặng thêm.'], ['oral', 'no', 'Tương tự: hay gặp sau khi dùng kháng sinh.']], no: 'Dễ nhầm với mụn viêm. Trị mụn mãi không đỡ mà lại ngứa thì nên khám và soi nấm.'}];
const by = k => MU.find(m => m.k === k);

/* điểm chạm (tên cấu trúc) trên từng loại */
const TAGS = {
  normal: [[0, -.02, 'Miệng nang mở'], [.16, -.8, 'Thành nang (tế bào sừng)'], [.95, -1.8, 'Tuyến bã nhờn'], [0, -3.12, 'Hành lông'], [-2.1, -1.6, 'Mạch máu'], [-1.6, -.3, 'Biểu bì'], [1.6, -2.8, 'Trung bì'], [-1, -3.9, 'Mỡ dưới da']],
  micro: [[0, -.75, 'Nút sừng nhỏ mới hình thành'], [.36, -.85, 'Thành nang dày sừng'], [-.05, -1.12, 'Vi khuẩn C. acnes'], [.95, -1.8, 'Tuyến bã tiết nhiều dầu']],
  white: [[0, .15, 'Miệng nang bị bít kín'], [0, -.72, 'Khối sừng và bã nhờn'], [-.25, -1.15, 'Vi khuẩn C. acnes'], [.66, -.75, 'Thành nang bị căng'], [1.25, -1.85, 'Tuyến bã nhờn']],
  black: [[0, .12, 'Đầu đen: melanin và chất béo bị oxy hóa'], [.1, -.75, 'Nút sừng và bã nhờn'], [-.2, -1.15, 'Vi khuẩn C. acnes'], [.6, -.6, 'Thành nang giãn rộng']],
  papule: [[0, .28, 'Mặt da gồ, đỏ, chưa có đầu mủ'], [-.05, -.85, 'Nút sừng, bã nhờn, vi khuẩn'], [.6, -.92, 'Chỗ thành nang bị vỡ'], [1.35, -1.0, 'Bạch cầu trung tính'], [-1.5, -1.5, 'Mạch máu giãn']],
  pustule: [[0, .31, 'Lớp sừng mỏng che đầu mủ'], [.15, -.35, 'Túi mủ: bạch cầu, vi khuẩn, bã nhờn'], [-.55, -.95, 'Chỗ thành nang bị vỡ'], [-1.15, -1.15, 'Bạch cầu kéo tới'], [1.5, -1.5, 'Mạch máu giãn']],
  nodule: [[0, .27, 'Không có đầu mụn'], [.05, -1.95, 'Ổ viêm lớn: bạch cầu, mủ, mảnh sừng'], [.4, -1.4, 'Thành nang vỡ'], [-1.3, -2.1, 'Collagen bị phá hủy, dễ thành sẹo'], [1.5, -1.3, 'Mạch máu giãn']],
  cyst: [[0, .34, 'Mặt da căng, gồ'], [.05, -1.9, 'Mủ và bã nhờn hóa lỏng'], [-.85, -1.6, 'Các lớp sừng'], [1.36, -1.85, 'Vỏ nang'], [1.65, -2.4, 'Viêm và mô xơ bao quanh']],
  fungal: [[0, .16, 'Đầu mủ nhỏ'], [.05, -.65, 'Nấm men Malassezia nảy chồi'], [.65, -1.0, 'Bạch cầu quanh nang'], [-.95, -1.8, 'Tuyến bã nhờn (dầu nuôi nấm)']]};

/* đích tới của từng hoạt chất trong từng loại mụn */
function target(L, t) {
  const [a, b] = L.kr || [-.3, -1.3], s = Math.random() < .5 ? -1 : 1;
  if (t === 'both') t = Math.random() < .5 ? 'wall' : 'bac';
  if (L.k === 'nodule' && (t === 'wall' || t === 'bac')) { const y = rnd(-.25, -1.1); return [s * L.f(y) * (t === 'wall' ? 1.2 : .6), y]; }
  if (L.k === 'cyst' && (t === 'wall' || t === 'bac')) { const y = rnd(-.2, -.85); return [s * L.f(y) * .8, y]; }
  if (t === 'wall') { const y = rnd(-.2, b); return [s * (L.f(y) + .05), y]; }
  if (t === 'plug') { const y = rnd(a, b); return [rnd(-.75, .75) * L.f(y), y]; }
  if (t === 'bac') { const c = cells(L).bac; const p = c.length ? c[Math.random() * c.length | 0] : [0, -.8]; return [p[0], p[1]]; }
  if (t === 'core') return [rnd(-.55, .55), rnd(-1.6, -2.3)];
  if (t === 'gland') { const c = cells(L).seb; if (c.length) { const p = c[Math.random() * c.length | 0]; return [p[0], p[1]]; } return [s * rnd(1.3, 1.7), rnd(-1.5, -2.5)]; }
  const y = rnd(-.8, L.k === 'nodule' || L.k === 'cyst' ? -2.6 : -1.6); return [s * (L.k === 'nodule' ? rnd(.4, 1.3) : L.f(y) + WT + rnd(.05, .5)), y];
}
class Flow {
  constructor(v) { this.v = v; this.P = []; this.on = []; const g = new THREE.SphereGeometry(.05, 12, 8); for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({roughness: .2})); m.visible = false; v.root.add(m); this.P.push({m, t: i / 48}); }
    const s = this.nd = new THREE.Group(); const st = M('#94A3B8', {metalness: .5, roughness: .25}); const n = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 2.6, 10), st); n.position.y = 1.3; const bd = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1, 20), M('#E2E8F0', {transparent: true, opacity: .75, roughness: .1})); bd.position.y = 3.05; const lq = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .6, 16), M('#475569')); lq.position.y = 2.9; s.add(n, bd, lq); s.visible = false; s.scale.setScalar(.9); v.root.add(s); }
  set(L, on) { this.L = L; this.on = on; this.nd.visible = on.includes('inj'); this.nd.position.set(.15, -1.9, HZ + .09); this.nd.rotation.z = -.32; this.P.forEach((p, i) => { p.a = on.length ? on[i % on.length] : null; p.m.visible = false; if (p.a) { p.m.material.color.set(AC[p.a].c); p.m.material.emissive.set(AC[p.a].c); p.m.material.emissiveIntensity = .45; this.spawn(p); } }); }
  spawn(p) { const L = this.L, a = AC[p.a], [x, y] = target(L, a.t), h = hump(L, 0), e = [x, wy(L, x, y)], s = x < 0 ? -1 : 1; p.path = a.r === 'top' ? [[rnd(-.7, .7), h + rnd(.5, .85)], [rnd(-.6, .6) * Math.max(L.f(0), .03), h + .02], [x * .5, wy(L, x * .5, Math.max(y * .6, -.5))], e] : a.r === 'blood' ? [[s * 2.4, -3.42], [s * 2.1, -2.6], [s * 2.05, Math.min(-1, y)], e] : [[.15, -1.9], [.15 + (x - .15) * .5, (y - 1.9) / 2], e, e]; }
  step(dt) { this.P.forEach(p => { if (!p.a) return; p.t += dt * .22; if (p.t > 1) { p.t = 0; this.spawn(p); } const u = Math.min(1, p.t / .68) * 3, i = Math.min(2, u | 0), f = smooth(u - i), A = p.path[i], B = p.path[i + 1]; p.m.visible = true; p.m.position.set(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, HZ + .1); p.m.scale.setScalar(p.t > .9 ? Math.max(.01, (1 - p.t) / .1) : p.t < .05 ? p.t / .05 : 1); }); }
}
const CAM = {cam: [2.6, 3.0, 10.6], center: [0, -1.95, 0], fov: 32, yaw: -.12, sway: .14, refAspect: 1.05, zoom: 1.1};
const tags = (x, v, k) => { TAGS[k].forEach(([a, b, t]) => tag(x, v, V3(a, b > 0 ? b : wy(LS[k], a, b), HZ + .06), t)); };

new View('v-hero', v => { v.root.add(makeBlock('pustule')); v.overlay = x => tags(x, v, 'pustule'); }, {...CAM, yaw: -.3, sway: .2, zoom: 1.2});
new View('v-normal', v => { v.root.add(makeBlock('normal')); v.overlay = x => tags(x, v, 'normal'); }, CAM);

/* ---------- soi từng loại ---------- */
let cur = 'white', act = null; const lvl = () => (by(cur).act.find(a => a[0] === act) || [])[1];
const main = new View('v-mun', v => { const B = {}; v.flow = new Flow(v); v.show = () => { if (!B[cur]) { B[cur] = makeBlock(cur); v.root.add(B[cur]); } for (const k in B) B[k].visible = k === cur; v.flow.set(LS[cur], act && lvl() !== 'no' ? [act] : []); v.dirty = true; }; v.show();
  v.update = dt => v.flow.step(REDUCE ? .5 : dt); v.overlay = x => { tags(x, v, cur); corner(x, v, [by(cur).n, act ? (lvl() === 'no' ? 'Không hợp: ' : '● ') + AC[act].n : 'Chọn hoạt chất để xem nó đi tới đâu']); }; }, CAM);
const chip = l => `<span class="chip" style="background:${LV[l][1]};color:${LV[l][2]}">${LV[l][0]}</span>`;
function render() { const m = by(cur); $$('#mBtns .btn').forEach(b => b.classList.toggle('on', b.dataset.k === cur));
  $('#mInfo').innerHTML = `<h3>${m.n}</h3><p class="inci">${m.g}</p><dl><div><dt>Nhìn thấy gì</dt><dd>${m.see}</dd></div><div><dt>Bên trong có gì</dt><dd><ul class="pts">${m.in.map(t => `<li>${t}</li>`).join('')}</ul></dd></div></dl>`;
  $('#aBtns').innerHTML = m.act.map(([a, l, t]) => `<button class="ab${act === a ? ' on' : ''}" data-a="${a}" aria-pressed="${act === a}" style="--k:${AC[a].c}"><span class="ah"><i></i><b>${AC[a].n}</b>${chip(l)}</span><small>${AC[a].s}</small><span class="at">${t}</span></button>`).join('');
  $('#mNo').innerHTML = `<b>Lưu ý:</b> ${m.no}`; $('#aDo').innerHTML = act ? `<b style="color:${AC[act].c}">${AC[act].n}:</b> ${lvl() === 'no' ? 'không tác động lên nấm men, nên không có hạt nào trong hình.' : AC[act].do}` : ''; if (main.ready) main.show(); }
const pick = k => { cur = k; act = by(k).act[0][0]; render(); };
$('#mBtns').innerHTML = MU.slice(1).map(m => `<button class="btn" data-k="${m.k}">${m.n}</button>`).join('');
$('#mBtns').onclick = e => { const b = e.target.closest('[data-k]'); if (b) pick(b.dataset.k); };
$('#aBtns').onclick = e => { const b = e.target.closest('[data-a]'); if (b) { act = act === b.dataset.a ? null : b.dataset.a; render(); const q = $('#v-mun').getBoundingClientRect(); if (act && (q.bottom < 200 || q.top > innerHeight - 200)) $('#v-mun').scrollIntoView({block: 'center'}); } };
pick('white');

/* ---------- atlas mặt cắt phẳng ---------- */
function flat(cv, k) { const L = LS[k], C = cells(L), src = mkCanvas(W * PX, -BOT * PX), s = src.getContext('2d'), X = x => (x + HX) * PX, Y = y => -y * PX; s.drawImage(assets(L).cv, 0, 0);
  C.seb.forEach(([x, y, r]) => { const gr = s.createRadialGradient(X(x) - 5, Y(y) - 5, 1, X(x), Y(y), r * PX); gr.addColorStop(0, '#FFF6B8'); gr.addColorStop(1, '#FFC928'); s.fillStyle = gr; s.strokeStyle = '#E59A12'; s.lineWidth = 1.5; s.beginPath(); s.arc(X(x), Y(y), r * PX, 0, 7); s.fill(); s.stroke(); });
  s.lineCap = 'round'; if (L.red > .3 && k !== 'cyst') [[-1.55, 1], [1.5, -1]].forEach(([x, q]) => { s.strokeStyle = '#E11D2E'; s.lineWidth = 17; s.beginPath(); s.moveTo(X(x - .5 * q), Y(-2.9)); s.bezierCurveTo(X(x - .1 * q), Y(-2.4), X(x), Y(-1.6), X(x + .1 * q), Y(-.78)); s.stroke(); });
  C.bac.forEach(([x, y, a]) => { s.strokeStyle = '#1D4ED8'; s.lineWidth = 7.5; s.beginPath(); s.moveTo(X(x) - Math.cos(a) * 6, Y(y) - Math.sin(a) * 6); s.lineTo(X(x) + Math.cos(a) * 6, Y(y) + Math.sin(a) * 6); s.stroke(); });
  C.yeast.forEach(([x, y, r, a, b]) => { s.fillStyle = '#0D9488'; s.strokeStyle = '#fff'; s.lineWidth = 1.5; [[0, 1]].concat(b ? [[1.25, .6]] : []).forEach(([d, q]) => { s.beginPath(); s.arc(X(x) + Math.cos(a) * r * PX * d, Y(y) + Math.sin(a) * r * PX * d, r * PX * q, 0, 7); s.fill(); s.stroke(); }); });
  C.neu.forEach(([x, y, r, a]) => { s.fillStyle = '#FFFFFF'; s.strokeStyle = '#A78BDA'; s.lineWidth = 1.6; s.beginPath(); s.arc(X(x), Y(y), r * PX, 0, 7); s.fill(); s.stroke(); s.fillStyle = '#6D28D9'; for (let j = 0; j < 3; j++) { s.beginPath(); s.arc(X(x) + Math.cos(a + j * 2.1) * r * PX * .42, Y(y) + Math.sin(a + j * 2.1) * r * PX * .42, r * PX * .33, 0, 7); s.fill(); } });
  const x0 = X(-1.9), cw = 3.8 * PX, top = .5 * PX, dh = 3.2 * PX; cv.width = cw; cv.height = top + dh; const g = cv.getContext('2d');
  for (let px = 0; px < cw; px += 2) { const h = hump(L, (px + x0) / PX - HX) * PX; g.drawImage(src, x0 + px, 0, 2, WD * PX, px, top - h, 2, WD * PX + h + 1); g.drawImage(src, x0 + px, WD * PX, 2, dh - WD * PX, px, top + WD * PX, 2, dh - WD * PX); }
  if (L.dark) { g.fillStyle = '#22140B'; g.beginPath(); g.ellipse(cw / 2, top - hump(L, 0) * PX + 4, .42 * PX, .1 * PX, 0, Math.PI, 0); g.fill(); }
  const S = cw / 380; TAGS[k].filter(t => Math.abs(t[0]) < 1.85 && t[1] > -2.6).slice(0, 5).forEach(([x, y], i) => { const px = cw / 2 + x * PX, py = top - (y > 0 ? y : wy(L, x, y)) * PX; g.fillStyle = '#EA7A0C'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * S; g.beginPath(); g.arc(px, py, 11 * S, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `600 ${13 * S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, px, py + 1); }); }
$('#atlas').innerHTML = MU.slice(1).map(m => `<article class="card at1"><canvas data-k="${m.k}" width="380" height="370" role="img" aria-label="Mặt cắt ${m.n}"></canvas><p class="gg">${m.g}</p><h3>${m.n}</h3><ol>${TAGS[m.k].filter(t => Math.abs(t[0]) < 1.85 && t[1] > -2.6).slice(0, 5).map(t => `<li>${t[2]}</li>`).join('')}</ol><p class="use"><b>${m.k === 'nodule' || m.k === 'cyst' ? 'Cần bác sĩ:' : 'Dùng chính:'}</b> ${m.act.filter(a => a[1] === (m.k === 'nodule' || m.k === 'cyst' ? 'rx' : 'main')).map(a => `<span><i style="background:${AC[a[0]].c}"></i>${AC[a[0]].n}</span>`).join('')}</p><button class="btn" data-go="${m.k}">Soi 3D và hoạt chất</button></article>`).join('');
const aio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { aio.unobserve(e.target); flat(e.target, e.target.dataset.k); } }), {rootMargin: '300px'}); $$('#atlas canvas').forEach(c => aio.observe(c));
$('#atlas').onclick = e => { const b = e.target.closest('[data-go]'); if (b) { pick(b.dataset.go); $('#soi').scrollIntoView(); } };

/* ---------- bảng tổng hợp ---------- */
const COL = ['ret', 'bha', 'bpo', 'aza', 'clin', 'oral', 'iso', 'inj', 'keto'], SY = {main: '●●', sup: '●', rx: 'Rx', no: '✕'};
$('#mat').innerHTML = `<tr><th>Loại mụn</th>${COL.map(a => `<th>${AC[a].n}</th>`).join('')}</tr>` + MU.slice(1).map(m => `<tr><td><b>${m.n}</b></td>${COL.map(a => { const q = m.act.find(z => z[0] === a); return `<td>${q ? `<span class="mk" title="${LV[q[1]][0]}" style="background:${LV[q[1]][1]};color:${LV[q[1]][2]}">${SY[q[1]]}</span>` : ''}</td>`; }).join('')}</tr>`).join('');
$('#acl').innerHTML = ['ret', 'bha', 'bpo', 'aza', 'clin', 'oral', 'iso', 'inj', 'keto'].map(a => `<div class="card"><h3><i class="dot" style="background:${AC[a].c}"></i>${AC[a].n}</h3><p class="inci">${AC[a].s}</p><p>${AC[a].do}</p></div>`).join('');

/* ================= khởi động ================= */
if (!R) { $$('canvas.v3d').forEach(c => { const x = c.getContext('2d'); c.width = c.clientWidth; c.height = c.clientHeight; x.fillStyle = '#736B60'; x.font = `600 14px ${FONT}`; x.fillText('Trình duyệt này không hỗ trợ đồ họa 3D (WebGL).', 16, 30); }); }
else requestAnimationFrame(frame);
