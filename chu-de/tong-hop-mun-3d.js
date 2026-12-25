/* Visora · Tổng hợp các loại mụn — hình 3D + tương tác (dùng lại khung vẽ của trang vitamin C)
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
const W = 5, D = 3, HX = 2.5, HZ = 1.5, BOT = -4.2, PX = 240, WT = .13; let yJ;
const yC = -.1; yJ = x => -.46 - .17 * Math.pow(.5 + .5 * Math.sin(5.2 * x + .8), 2); const yR = x => -3.55 + .08 * Math.sin(1.7 * x);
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
const J0 = yJ, mix = (a, b, x, r) => a + (b - a) * Math.exp(-Math.pow(Math.abs(x) / r, 4)), OPEN = [[0, .2], [-.3, .15], [-1.3, .14], [-3.1, .09]];
const SEED = (n, fn) => { const o = []; let t = 0; while (o.length < n && t++ < n * 60) { const p = fn(); if (p && !o.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < (q[2] + p[2]) * .85)) o.push(p); } return o; };
const lympho = (g, X, Y, n, fn) => { for (let i = 0; i < n; i++) { const p = fn(); if (!p) continue; g.fillStyle = '#5B2A86'; g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(X(p[0]), Y(p[1]), sr(3.6, 5.4), 0, 7); g.fill(); g.stroke(); } };
const lamel = (g, X, Y, cx, cy, rx, ry, a = .95, b = .1) => { let n = 0; for (let f = a; f > b; f -= .1, n++) { g.setLineDash([sr(20, 50), sr(3, 7)]); g.lineDashOffset = sr(0, 60); g.strokeStyle = n % 2 ? '#FFFDF2' : '#D2944A'; g.lineWidth = 3.2; g.beginPath(); g.ellipse(X(cx), Y(cy), rx * PX * f, ry * PX * f, 0, 0, 7); g.stroke(); } g.setLineDash([]); };
const cellRing = (g, X, Y, cx, cy, rx, ry, off) => { const p = []; for (let a = 0; a < 6.4; a += .06) p.push([X(cx + Math.cos(a) * rx), Y(cy + Math.sin(a) * ry)]); basalCells(g, p, off); return p; };
const RED = '#E11D2E', NF = [[0, .02], [-3.1, .02]], flat4 = (h, r) => q => h * Math.exp(-Math.pow(q / r, 4));
Object.assign(LS, {
  staph: {w: [[0, .4], [-.1, .5], [-.36, .44], [-.75, .22], [-1.3, .14], [-3.1, .09]], H: .22, s: .48, gl: .95, bac: 0, neu: 75, fill: 'pus', red: .5, rr: 1.05, ry: -.5, roof: 1, tip: .8, hairOut: 1, nz: () => { const L = LS.staph, y = sr(-.08, -.62); return [sr(-.86, .86) * L.f(y), y]; },
    balls: {c: '#CA8A04', s: '#fff', l: () => [[-.16, -.3], [.2, -.2], [.08, -.55], [-.05, -.78], [.22, -.42]].flatMap(([x, y]) => SEED(9, () => [x + sr(-.075, .075), y + sr(-.075, .075), .026]))}},
  boil: {w: [[0, .2], [-.25, .24], [-.8, .34], [-1.6, .42], [-2.2, .26], [-3.1, .09]], H: .42, s: .95, gl: 0, bac: 0, neu: 300, fill: 'pus', red: 1, rr: 2.1, ry: -1.7, tip: .7, abs: [0, -1.75, 1.3, 1.1], gap: [[1, -.9, -2.0], [-1, -.9, -2.0]], spill: .9, bald: 1,
    nz: () => { const a = sr(0, 6.28), q = .32 + .68 * Math.sqrt(sr()), y = -1.75 + Math.sin(a) * q * 1.02; return y > -.72 ? null : [Math.cos(a) * q * 1.24, y]; },
    balls: {c: '#CA8A04', s: '#fff', l: () => [[0, -.9], [-.12, -1.4], [.14, -1.7], [0, -2.1], [.05, -.5]].flatMap(([x, y]) => SEED(12, () => [x + sr(-.1, .1), y + sr(-.1, .1), .027]))}},
  kp: {w: [[0, .2], [-.12, .27], [-.4, .27], [-.75, .15], [-1.3, .13], [-3.1, .09]], H: .13, s: .34, gl: .5, bac: 0, neu: 0, fill: 'ker', kr: [0, -.72], dark: 0, red: .16, bald: 1,
    ves: [{r: .022, c: '#4A2E1A', p: [[0, -3.0], [.01, -2.0], [0, -1.1], [.03, -.7], [.14, -.52], [.1, -.32], [-.08, -.28], [-.15, -.42], [-.03, -.54], [.07, -.44]]}],
    mesh: G => { const c = new THREE.Mesh(new THREE.ConeGeometry(.24, .34, 22), M('#F7E3B0', {roughness: .7})); c.position.set(0, .13 + .15, HZ - .01); G.add(c); }},
  rosacea: {w: [[0, .22], [-.3, .18], [-1.3, .15], [-3.1, .09]], H: .16, s: .8, gl: 1.3, bac: 0, neu: 0, fill: 'clear', red: .5, rr: 2.0, ry: -.8,
    ves: [[-1.75, 1], [-1.1, 1], [-.6, -1], [.62, 1], [1.15, -1], [1.7, 1]].map(([x, s]) => ({r: .045, c: RED, p: [[x + .16 * s, -1.5], [x - .06 * s, -1.2], [x + .05 * s, -.92], [x - .07 * s, -.74], [x + .12 * s, -.7], [x + .2 * s, -.9]]})),
    over: (g, X, Y) => { lympho(g, X, Y, 170, () => { const y = sr(-.6, -1.4), s = sr() < .5 ? -1 : 1; return [s * (.32 + sr(0, .38)), y]; });
      [[-.05, -.42, 1.45], [.07, -.75, 1.7], [-.04, -1.08, 1.5]].forEach(([x, y, a]) => { g.save(); g.translate(X(x), Y(y)); g.rotate(a); g.fillStyle = '#A3B18A'; g.strokeStyle = '#4B5D34'; g.lineWidth = 2; g.beginPath(); g.moveTo(-26, -7); g.quadraticCurveTo(0, -12, 48, 0); g.quadraticCurveTo(0, 12, -26, 7); g.quadraticCurveTo(-36, 0, -26, -7); g.fill(); g.stroke(); for (let k = 0; k < 4; k++) [-1, 1].forEach(s => { g.beginPath(); g.moveTo(-22 + k * 8, 7 * s); g.lineTo(-24 + k * 8, 14 * s); g.stroke(); }); for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(14 + k * 5, -5 + k * .7); g.lineTo(14 + k * 5, 5 - k * .7); g.stroke(); } g.restore(); }); }},
  perioral: {w: OPEN, H: .14, s: .34, gl: .85, bac: 0, neu: 0, fill: 'clear', red: .4, rr: 1.3, ry: -.6,
    ves: [[-1.2, 1], [1.2, -1]].map(([x, s]) => ({r: .034, c: RED, p: [[x + .1 * s, -1.6], [x, -1.1], [x + .06 * s, -.78]]})),
    over: (g, X, Y) => { for (let i = 0; i < 90; i++) { const x = (sr() < .5 ? -1 : 1) * sr(.28, .85), y = sr(-.17, J0(x) + .05); g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.ellipse(X(x), Y(y), sr(4, 9), sr(2.5, 5), sr(0, 3), 0, 7); g.fill(); }
      lympho(g, X, Y, 230, () => { const y = sr(-.62, -1.35), s = sr() < .5 ? -1 : 1; return [s * (.3 + Math.pow(sr(), 1.5) * .6), y]; });
      g.strokeStyle = '#E0A960'; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const x = sr(-1, 1); if (Math.abs(x) < .25) continue; g.beginPath(); g.moveTo(X(x), Y(-.02)); g.lineTo(X(x + .09), Y(-.002)); g.stroke(); } }},
  milia: {w: NF, nf: 1, H: .15, s: .26, red: 0, gl: 0, bac: 0, neu: 0, pale: 1, J: x => mix(J0(x), -.19, x, .34),
    over: (g, X, Y) => { const cx = 0, cy = -.5, r = .29; g.fillStyle = '#FFC79E'; g.beginPath(); g.arc(X(cx), Y(cy), (r + .055) * PX, 0, 7); g.fill(); cellRing(g, X, Y, cx, cy, r + .06, r + .06, 1); g.strokeStyle = '#E0243E'; g.lineWidth = 3; g.beginPath(); g.arc(X(cx), Y(cy), (r + .06) * PX, 0, 7); g.stroke(); g.fillStyle = '#FFF3CC'; g.beginPath(); g.arc(X(cx), Y(cy), (r - .02) * PX, 0, 7); g.fill(); lamel(g, X, Y, cx, cy, r - .02, r - .02); }},
  sebhyp: {w: [[0, .17], [-.3, .15], [-1.0, .22], [-1.6, .16], [-3.1, .09]], H: .17, gl: 1.55, bac: 0, neu: 0, fill: 'clear', red: 0, hf: q => .19 * Math.exp(-Math.pow(q / .95, 4)) - .13 * Math.exp(-q * q / .03)},
  syringoma: {w: NF, nf: 1, H: .13, hf: flat4(.13, .9), red: 0, gl: 0, bac: 0, neu: 0,
    over: (g, X, Y) => { g.save(); g.fillStyle = 'rgba(255,228,220,.8)'; g.beginPath(); g.ellipse(X(0), Y(-1.35), 1.45 * PX, .66 * PX, 0, 0, 7); g.fill(); for (let i = 0; i < 60; i++) { const a = sr(0, 6.28), q = Math.sqrt(sr()), x = Math.cos(a) * q * 1.35, y = -1.35 + Math.sin(a) * q * .58; g.strokeStyle = 'rgba(236,140,150,.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x + .22), Y(y + sr(-.05, .05))); g.stroke(); } g.restore();
      SEED(17, () => { const a = sr(0, 6.28), q = Math.sqrt(sr()); return [Math.cos(a) * q * 1.25, -1.35 + Math.sin(a) * q * .5, .15]; }).forEach(([x, y], i) => { const r = sr(.085, .125); if (i % 2) { const t = sr(0, 6.28); g.strokeStyle = '#E8759A'; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { g.lineWidth = 17 - k * 2.4; g.beginPath(); g.moveTo(X(x) + Math.cos(t + k * .12) * (r * PX * .8 + k * 7), Y(y) + Math.sin(t + k * .12) * (r * PX * .8 + k * 7)); g.lineTo(X(x) + Math.cos(t + k * .12 + .1) * (r * PX * .8 + k * 7 + 8), Y(y) + Math.sin(t + k * .12 + .1) * (r * PX * .8 + k * 7 + 8)); g.stroke(); } }
        g.fillStyle = '#F7A8C0'; g.strokeStyle = '#D6336C'; g.lineWidth = 2; g.beginPath(); g.arc(X(x), Y(y), r * PX, 0, 7); g.fill(); g.stroke(); for (let a = 0; a < 6.28; a += .42) [.86, .62].forEach(q => { g.fillStyle = '#8E1F5E'; g.beginPath(); g.arc(X(x) + Math.cos(a + q) * r * PX * q, Y(y) + Math.sin(a + q) * r * PX * q, 2.7, 0, 7); g.fill(); }); g.fillStyle = '#FFF6D6'; g.strokeStyle = '#E8759A'; g.beginPath(); g.arc(X(x), Y(y), r * PX * .46, 0, 7); g.fill(); g.stroke(); }); }},
  tag: {w: NF, nf: 1, H: .72, hf: flat4(.72, .52), red: 0, gl: 0, bac: 0, neu: 0, J: x => mix(J0(x), -.24 - .05 * Math.pow(Math.sin(9 * x), 2), x, .7),
    ves: [{r: .035, c: RED, p: [[-.1, -2.6], [-.05, -1.6], [-.16, -.8], [-.12, -.36], [-.02, -.32]]}, {r: .033, c: '#1F4FF0', p: [[.1, -2.6], [.14, -1.6], [.08, -.8], [.12, -.36], [-.02, -.32]]}],
    over: (g, X, Y) => { g.save(); g.beginPath(); g.moveTo(X(-.62), Y(-.34)); g.lineTo(X(.62), Y(-.34)); g.lineTo(X(.42), Y(-1.35)); g.lineTo(X(-.42), Y(-1.35)); g.closePath(); g.clip(); g.fillStyle = 'rgba(255,222,230,.85)'; g.fillRect(X(-.7), Y(-.3), 1.4 * PX, 1.1 * PX); g.strokeStyle = 'rgba(240,130,160,.7)'; g.lineWidth = 3; for (let i = 0; i < 70; i++) { const x = sr(-.6, .6), y = sr(-.36, -1.3); g.beginPath(); g.moveTo(X(x), Y(y)); g.quadraticCurveTo(X(x + .05), Y(y - .08), X(x + sr(-.05, .05)), Y(y - .17)); g.stroke(); } g.restore(); }},
  wart: {w: NF, nf: 1, H: .34, hf: q => .3 * Math.exp(-Math.pow(q / .8, 4)) * (1 + .16 * Math.cos(15 * q)), red: 0, gl: 0, bac: 0, neu: 0, J: x => { const e = Math.exp(-Math.pow(Math.abs(x) / .85, 4)); return J0(x) * (1 - e) + e * (-.72 - .42 * Math.pow(.5 + .5 * Math.cos(13 * x), 1.4)); },
    ves: [-.72, -.24, .24, .72].map(x => ({r: .024, c: RED, p: [[x * .8, -1.75], [x * .95, -1.2], [x, -.7]]})),
    over: (g, X, Y) => { g.save(); const p = new Path2D(); p.moveTo(X(-1), 0); for (let x = -1; x <= 1; x += .02) p.lineTo(X(x), Y(-.1 - .22 * Math.exp(-Math.pow(Math.abs(x) / .8, 6)) - .04 * Math.cos(13 * x) * Math.exp(-Math.pow(Math.abs(x) / .8, 6)))); p.lineTo(X(1), 0); p.closePath(); g.clip(p); g.fillStyle = '#F6DCA6'; g.fillRect(X(-1), 0, 2 * PX, 100); for (let y = 3; y < 96; y += 5) { g.setLineDash([sr(26, 60), sr(3, 7)]); g.strokeStyle = (y / 5 | 0) % 2 ? '#C98A3C' : '#FFF6DA'; g.lineWidth = 2.2; g.beginPath(); for (let x = -1; x <= 1; x += .04) g.lineTo(X(x), y - 7 * Math.cos(13 * x)); g.stroke(); } g.setLineDash([]); [-.72, -.24, .24, .72, .02, -.48].forEach(x => { g.fillStyle = '#5B0A14'; g.beginPath(); g.ellipse(X(x), sr(24, 52), 5, 9, 0, 0, 7); g.fill(); }); g.restore();
      SEED(34, () => { const x = sr(-.75, .75), y = sr(-.4, -.66); return [x, y, .052]; }).forEach(([x, y]) => { g.fillStyle = '#FFFFFF'; g.strokeStyle = '#E8834A'; g.lineWidth = 2; g.beginPath(); g.arc(X(x), Y(y), 12, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#4C1D95'; g.beginPath(); g.ellipse(X(x), Y(y), 5, 3.8, sr(0, 3), 0, 7); g.fill(); }); }},
  mollusc: {w: NF, nf: 1, H: .32, hf: q => .32 * Math.exp(-Math.pow(q / .72, 4)) - .2 * Math.exp(-q * q / .025), red: 0, gl: 0, bac: 0, neu: 0, J: x => { const e = Math.exp(-Math.pow(Math.abs(x) / .74, 6)); return J0(x) * (1 - e) + e * (-1.0 - .3 * Math.pow(Math.abs(Math.cos(4.3 * x)), .7)); },
    balls: {c: '#DB2777', s: '#fff', l: () => SEED(120, () => { const x = sr(-.72, .72), y = sr(-.05, -1.1); const top = -.18 - .5 * Math.abs(x); if (y > (Math.abs(x) < .13 ? -.03 : -.24) || y < yJ(x) + .15) return null; return [x, y, .036 + .026 * clamp(1 + y / 1.1, 0, 1)]; })},
    over: (g, X, Y) => { const p = new Path2D(); p.moveTo(X(-.16), 0); p.quadraticCurveTo(X(-.08), Y(-.5), X(0), Y(-.62)); p.quadraticCurveTo(X(.08), Y(-.5), X(.16), 0); p.closePath(); g.fillStyle = '#FFE9C9'; g.strokeStyle = '#E8834A'; g.lineWidth = 2.5; g.fill(p); g.stroke(p); }},
  herpes: {w: NF, nf: 1, H: .28, hf: flat4(.28, .66), red: .5, rr: 1.4, ry: -.6, gl: 0, bac: 0, neu: 9, J: x => mix(J0(x), -.62 - .05 * Math.sin(16 * x), x, .85), blister: 1, nz: () => [sr(-.5, .5), sr(-.2, -.42)],
    ves: [{r: .032, c: '#F5B301', p: [[1.5, -3.2], [1.1, -2.5], [.5, -1.9], [.25, -1.2], [.12, -.75], [.05, -.6]]}, {r: .02, c: '#F5B301', p: [[.25, -1.2], [-.1, -.95], [-.3, -.66]]}],
    balls: {c: '#7E22CE', s: '#fff', l: () => SEED(26, () => { const t = sr(); return t < .5 ? [sr(-.55, .55), sr(-.17, -.5), .02] : [.25 + (t - .75) * .1 + sr(-.02, .02), sr(-.75, -1.6) , .02]; })},
    over: (g, X, Y) => { g.save(); g.beginPath(); g.ellipse(X(0), Y(-.33), .72 * PX, .2 * PX, 0, 0, 7); const gr = g.createLinearGradient(0, Y(-.13), 0, Y(-.53)); gr.addColorStop(0, '#F2FAFF'); gr.addColorStop(1, '#CFE8FA'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#E8834A'; g.lineWidth = 3; g.stroke(); g.restore();
      [[-.45, -.36, 3], [.4, -.4, 4], [-.05, -.44, 5], [.18, -.24, 2], [-.25, -.22, 2]].forEach(([x, y, n]) => { g.fillStyle = '#FFE0CC'; g.strokeStyle = '#F07848'; g.lineWidth = 2; g.beginPath(); g.ellipse(X(x), Y(y), 12 + n * 3, 13, 0, 0, 7); g.fill(); g.stroke(); for (let k = 0; k < n; k++) { g.fillStyle = '#C9A7E8'; g.strokeStyle = '#6B21A8'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(X(x) + (k - (n - 1) / 2) * 7, Y(y) + (k % 2 ? 3 : -3), 5.5, 6, 0, 0, 7); g.fill(); g.stroke(); } });
      lympho(g, X, Y, 110, () => [sr(-.9, .9), sr(-.78, -1.3)]); }}
});
for (const k in LS) { const L = LS[k]; L.k = k; L.f = prof(L.w); }
const edgeF = (x, z) => clamp(Math.min((HX - Math.abs(x)) / .7, (z + HZ) / .7), 0, 1);
const hump = (L, x, z = HZ) => L.hf ? L.hf(Math.hypot(x, z - HZ)) * smooth(edgeF(x, z)) : L.H ? L.H * Math.exp(-(x * x + (z - HZ) ** 2) / (2 * L.s * L.s)) * smooth(edgeF(x, z)) : 0;
const WD = 1.4, wy = (L, x, y) => y + hump(L, x) * clamp(1 + y / WD, 0, 1);
const inGap = (L, side, y) => (L.gap || []).some(g => g[0] === side && y <= g[1] && y >= g[2]);

/* danh sách tế bào, vi khuẩn (dùng chung cho hình 3D và hình phẳng) */
function cells(L) {
  if (L.cl) return L.cl; yJ = L.J || J0; seed = 311 + L.k.length * 97 + L.k.charCodeAt(0); const o = {bac: [], neu: [], yeast: [], seb: []};
  const lumen = (a, b, m = .86) => { const y = sr(a, b); return [sr(-1, 1) * L.f(y) * m, y]; };
  const [ka, kb] = L.kr || [-.3, -1.6];
  for (let i = 0, cx = 0, cy = 0; i < L.bac; i++) { if (i % 9 === 0) [cx, cy] = L.k === 'normal' ? lumen(-.3, -1.4, .8) : lumen(ka + (kb - ka) * .35, kb + .1, .7); const y = clamp(cy + sr(-.09, .09), kb + .04, ka - .05), x = cx + sr(-.09, .09), m = L.f(y) * .88; o.bac.push([clamp(x, -m, m), y, sr(0, 3.1)]); }
  if (L.k === 'nodule') for (let i = 0; i < 46; i++) o.bac.push([sr(-.9, .9), sr(-1.4, -2.6), sr(0, 3)]);
  for (let i = 0; i < (L.yeast || 0); i++) { const p = lumen(-.2, -1.35, .78); o.yeast.push([...p, sr(.03, .045), sr(0, 6.28), sr() < .4]); }
  const N = L.neu; let tries = 0;
  while (o.neu.length < N && tries++ < 9000) { let x, y, r = sr(.05, .066);
    if (L.nz) { const p = L.nz(); if (!p) continue; [x, y] = p; }
    else if (L.k === 'pustule') { if (o.neu.length < 80) [x, y] = lumen(-.07, -.85, .9); else { const a = sr(0, 6.28), q = Math.sqrt(sr()) * .75; x = -.85 + Math.cos(a) * q * .8; y = -1.0 + Math.sin(a) * q * .65; if (Math.abs(x) < L.f(y) + WT + .06 || y > yJ(x) - .08) continue; } }
    else if (L.k === 'papule') { const a = sr(0, 6.28), q = Math.sqrt(sr()) * .85; x = 1.0 + Math.cos(a) * q * .85; y = -1.0 + Math.sin(a) * q * .62; if (Math.abs(x) < L.f(y) + WT + .06 && !inGap(L, 1, y) || y > yJ(x) - .08) continue; }
    else if (L.k === 'nodule') { const a = sr(0, 6.28), q = Math.sqrt(sr()); x = Math.cos(a) * q * 1.25; y = -1.95 + Math.sin(a) * q * 1.05; if (y > -.9) continue; }
    else if (L.k === 'cyst') { if (o.neu.length < 60) { [x, y] = lumen(-1.5, -2.6, .8); } else { y = sr(-1.0, -2.8); x = (sr() < .5 ? -1 : 1) * (L.f(y) + WT + sr(.08, .5)); if (Math.abs(x) > 2.3) continue; } }
    else { y = sr(-.65, -1.5); x = (sr() < .5 ? -1 : 1) * (L.f(y) + WT + sr(.06, .42)); if (y > yJ(x) - .06) continue; }
    if (o.neu.some(p => Math.hypot(p[0] - x, p[1] - y) < r + p[2] - .012)) continue; o.neu.push([x, y, r, sr(0, 6.28)]); }
  if (L.gl) [-1, 1].forEach(s => { const b = L.f(-1.75) + WT; [[.52, -1.75, .34, .27], [.98, -2.0, .32, .27], [.55, -2.25, .33, .26]].forEach(([lx, ly, rx, ry]) => { rx *= L.gl; ry *= L.gl; const cx = s * (b + lx * L.gl), cy = ly + (1 - L.gl) * .2; for (let i = 0, t = 0; i < 34 * L.gl && t < 500; t++) { const a = sr(0, 6.28), q = Math.sqrt(sr()), x = cx + Math.cos(a) * q * rx, y = cy + Math.sin(a) * q * ry, r = (.062 + .03 * (1 - q)) * Math.sqrt(L.gl); if (o.seb.some(p => Math.hypot(p[0] - x, p[1] - y) < (r + p[2]) * .72)) continue; o.seb.push([x, y, r]); i++; } (o.lobe = o.lobe || []).push([cx, cy, rx + .07, ry + .07]); }); });
  if (L.balls) o.balls = L.balls.l(); return L.cl = o;
}

/* vẽ mặt cắt: nền da + nang lông theo từng loại mụn */
function paintFace(len, L) { yJ = L && L.J || J0;
  seed = 97 + Math.round(len * 13); const cw = Math.round(len * PX), ch = Math.round(-BOT * PX), cv = mkCanvas(cw, ch), g = cv.getContext('2d');
  const x0 = -len / 2, X = x => (x - x0) * PX, Y = y => -y * PX, ux = px => px / PX + x0;
  const band = (a, b) => { const p = new Path2D(); for (let px = 0; px <= cw; px += 4) p.lineTo(px, Y(a(ux(px)))); for (let px = cw; px >= 0; px -= 4) p.lineTo(px, Y(b(ux(px)))); p.closePath(); return p; };
  const wavy = (px, py, ln, ang, amp, ph, st = 8) => { const p = new Path2D(); for (let s = 0; s <= ln; s += st) { const o = Math.sin(s * .06 + ph) * amp; p.lineTo(px + Math.cos(ang) * s - Math.sin(ang) * o, py + Math.sin(ang) * s + Math.cos(ang) * o); } return p; };
  /* trung bì: bó collagen, sợi mảnh, nguyên bào sợi */
  g.fillStyle = '#FFBACB'; g.fillRect(0, 0, cw, ch); g.lineCap = 'round';
  for (let i = 0; i < cw * .46; i++) { const px = sr(-90, cw), py = sr(Y(-.9), Y(-3.7)), lw = sr(7, 13), p = wavy(px, py, sr(80, 210), sr(-.28, .28), sr(3, 7), sr(0, 6)); g.strokeStyle = ['#FF9BB7', '#FF8FAE', '#FFA9C1', '#FC86A6'][i % 4]; g.lineWidth = lw; g.stroke(p); g.save(); g.translate(0, -lw * .28); g.strokeStyle = 'rgba(255,214,225,.9)'; g.lineWidth = 2; g.stroke(p); g.restore(); }
  const pap = band(x => yJ(x) + .05, x => Math.min(yJ(x) - .1, -.95 + .04 * Math.sin(3 * x))); g.save(); g.clip(pap); g.fillStyle = '#FFD2DC'; g.fill(pap); for (let i = 0; i < cw * .4; i++) { g.strokeStyle = 'rgba(232,82,128,.5)'; g.lineWidth = 1.3; g.stroke(wavy(sr(0, cw), sr(Y(-.4), Y(-1)), sr(14, 34), sr(0, 6.28), 2, sr(0, 6), 4)); } g.restore();
  for (let i = 0; i < cw / 26; i++) { g.fillStyle = '#9B2C8A'; g.beginPath(); g.ellipse(sr(0, cw), sr(Y(-.8), Y(-3.5)), 9, 2.6, sr(-.4, .4), 0, 7); g.fill(); }
  /* hạ bì */
  const hyp = band(yR, () => BOT - .1); g.save(); g.clip(hyp); g.fillStyle = '#FFC640'; g.fill(hyp);
  for (let y = Y(-3.45); y < ch + 30; y += 40) for (let x = -10; x < cw + 30; x += 43) { const px = x + sr(-6, 6) + ((y / 40 | 0) % 2) * 21, py = y + sr(-5, 5), r = sr(19, 23), gr = g.createRadialGradient(px - 6, py - 7, 1, px, py, r); gr.addColorStop(0, '#FFFBD0'); gr.addColorStop(1, '#FFDB3D'); g.fillStyle = gr; g.strokeStyle = '#F29A00'; g.lineWidth = 1.6; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.stroke(); } g.restore();
  /* viêm: quầng đỏ, tế bào lympho */
  if (L && L.red > .05) { const cx = X(0), cy = Y(L.ry || -.8), r = (L.rr || .9) * PX, gr = g.createRadialGradient(cx, cy, r * .15, cx, cy, r); gr.addColorStop(0, `rgba(214,20,44,${L.red})`); gr.addColorStop(.6, `rgba(224,36,62,${L.red * .6})`); gr.addColorStop(1, 'rgba(224,36,62,0)'); g.fillStyle = gr; g.fillRect(0, 0, cw, Y(-3.6));
    if (L.neu) for (let i = 0; i < 260; i++) { const a = sr(0, 6.28), q = Math.sqrt(sr()) * r * .95, px = cx + Math.cos(a) * q, py = cy + Math.sin(a) * q * .8; if (py < Y(-.7)) continue; g.fillStyle = '#5B2A86'; g.beginPath(); g.arc(px, py, sr(3, 4.6), 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.stroke(); } }
  /* biểu bì */
  const ep = band(() => 0, yJ); g.save(); g.clip(ep); g.fillStyle = '#FFC79E'; g.fill(ep);
  for (let y = Y(yC) + 8; y < Y(-1.4); y += 16) for (let x = -10; x < cw + 10; x += 19) { const px = x + sr(-4, 4) + ((y / 16 | 0) % 2) * 9, py = y + sr(-2, 2); keratino(g, px, py, 10.5, (py - Y(yC)) < 26); } g.restore();
  basal(g, px => Y(yJ(ux(px))), cw);
  const sc = band(() => 0, () => yC); const corneum = () => { g.save(); g.clip(sc); g.fillStyle = '#FBE9C2'; g.fillRect(0, 0, cw, 40); for (let y = 2; y < Y(yC); y += 4) { g.setLineDash([sr(40, 90), sr(3, 7)]); g.lineDashOffset = sr(0, 90); g.strokeStyle = (y / 4 | 0) % 2 ? '#E0A960' : '#FFF8DC'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-10, y); g.lineTo(cw + 10, y + sr(-1, 1)); g.stroke(); } g.setLineDash([]); g.restore(); };
  corneum();
  if (L && !L.nf) follicle(g, L, X, Y, corneum); if (L && L.over) L.over(g, X, Y);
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
  if (L.dark) { blob(.52, 'rgba(120,70,36,.55)', .7); blob(.42, 'rgba(22,12,7,1)', .86); } else if (!L.tip && !L.pale && !L.nf) blob(Math.max(.05, L.w[0][1]), 'rgba(110,64,34,.75)', .6);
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
  if (inf > 1 && !L.ves) [[-1.55, 1], [1.5, -1]].forEach(([x, s]) => { if (k === 'cyst') return; G.add(tube([[x - .5 * s, -2.9, Z], [x - .15 * s, -2.4, Z + .02], [x, -1.4, Z + .02], [x + .1 * s, -.78, Z + .02]], .036, art, 40)); });
  /* lông + hành lông */
  const up = hump(L, 0), hs = k === 'cyst' || k === 'nodule' || L.bald; const hair = M('#5A3A22', {roughness: .35});
  if (L.nf) ; else if (!hs) { const pts = [[0, -3.12, Z + .03], [.01, -2.2, Z + .04], [0, -1.4, Z + .045]]; if (L.roof && !L.hairOut || k === 'papule') pts.push([.05, -1.0, Z + .05], [-.04, -.75, Z + .05]); else pts.push([0, -.5, Z + .05], [.02, up + .02, Z + .05], [.12, up + .45, Z + .06], [.32, up + .95, Z + .08]); G.add(tube(pts, .027, hair, 60, 8)); }
  else G.add(tube([[0, -3.12, Z + .02], [.02, -2.95, Z + .02]], .027, hair, 8, 6));
  if (!L.nf) { const bulb = ball(.15, M('#C2683A')); bulb.scale.set(1, 1.25, .45); bulb.position.set(0, -3.12, Z); G.add(bulb); const dp = ball(.055, M('#E8475F')); dp.position.set(0, -3.2, Z + .06); G.add(dp); }
  /* lông tơ quanh */
  [[-1.7, -.6], [1.5, -.9], [.4, -1.0], [-.7, -.2], [1.9, .4]].forEach(([x, z]) => { if (L.H > .3 && Math.hypot(x, z - HZ) < 1.8) return; const y = hump(L, x, z); G.add(tube([[x, y - .05, z], [x + .1, y + .25, z], [x + .24, y + .5, z + .04]], .018, hair, 14, 6)); });
  if (C.seb.length) G.add(inst(new THREE.SphereGeometry(1, 14, 10), M('#FFD23A', {roughness: .25, emissive: '#ffae00', emissiveIntensity: .22}), C.seb, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .01); o.scale.set(p[2], p[2], p[2] * .8); }));
  if (C.bac.length) G.add(inst(new THREE.CapsuleGeometry(.014, .045, 3, 8), M('#1D4ED8', {roughness: .3, emissive: '#1e3a8a', emissiveIntensity: .35}), C.bac, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .025); o.rotation.z = p[2]; }));
  if (C.yeast.length) { const ym = M('#0D9488', {roughness: .3, emissive: '#0f766e', emissiveIntensity: .3}), l2 = []; C.yeast.forEach(p => { l2.push([p[0], p[1], p[2]]); if (p[4]) l2.push([p[0] + Math.cos(p[3]) * p[2] * 1.2, p[1] + Math.sin(p[3]) * p[2] * 1.2, p[2] * .6]); }); G.add(inst(new THREE.SphereGeometry(1, 12, 8), ym, l2, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .03); o.scale.setScalar(p[2]); })); }
  if (C.neu.length) { G.add(inst(new THREE.SphereGeometry(1, 16, 10), M('#EFE7FF', {roughness: .35, emissive: '#d8c8ff', emissiveIntensity: .35}), C.neu, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .02); o.scale.set(p[2], p[2], p[2] * .7); }));
    const nu = []; C.neu.forEach(p => { for (let j = 0; j < 3; j++) { const a = p[3] + j * 2.1; nu.push([p[0] + Math.cos(a) * p[2] * .4, p[1] + Math.sin(a) * p[2] * .4, p[2] * .36]); } }); G.add(inst(new THREE.SphereGeometry(1, 8, 6), M('#6D28D9'), nu, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .02 + .052); o.scale.set(p[2], p[2], p[2] * .7); })); }
  (L.ves || []).forEach(q => G.add(tube(q.p.map(([x, y]) => [x, wy(L, x, y), Z + .02]), q.r, M(q.c, {roughness: .3}), 70, 8)));
  if (C.balls) G.add(inst(new THREE.SphereGeometry(1, 14, 10), M(L.balls.c, {roughness: .3, emissive: L.balls.c, emissiveIntensity: .25}), C.balls, (o, p) => { o.position.set(p[0], wy(L, p[0], p[1]), Z + .02); o.scale.set(p[2], p[2], p[2] * .8); }));
  if (L.mesh) L.mesh(G);
  if (L.dark) { const cap = new THREE.Mesh(new THREE.SphereGeometry(.4, 28, 12, 0, 6.283, 0, Math.PI / 2), M('#22140B', {roughness: .5})); cap.scale.set(1, .22, 1); cap.position.set(0, up, Z - .005); const hc = new THREE.Group(); hc.add(cap); G.add(hc); }
  return G;
}

const TAGS0 = {
  normal: [[0, -.02, 'Miệng nang mở'], [.16, -.8, 'Thành nang (tế bào sừng)'], [.95, -1.8, 'Tuyến bã nhờn'], [0, -3.12, 'Hành lông'], [-2.1, -1.6, 'Mạch máu'], [-1.6, -.3, 'Biểu bì'], [1.6, -2.8, 'Trung bì'], [-1, -3.9, 'Mỡ dưới da']],
  micro: [[0, -.75, 'Nút sừng nhỏ mới hình thành'], [.36, -.85, 'Thành nang dày sừng'], [-.05, -1.12, 'Vi khuẩn C. acnes'], [.95, -1.8, 'Tuyến bã tiết nhiều dầu']],
  white: [[0, .15, 'Miệng nang bị bít kín'], [0, -.72, 'Khối sừng và bã nhờn'], [-.25, -1.15, 'Vi khuẩn C. acnes'], [.66, -.75, 'Thành nang bị căng'], [1.25, -1.85, 'Tuyến bã nhờn']],
  black: [[0, .12, 'Đầu đen: melanin và chất béo bị oxy hóa'], [.1, -.75, 'Nút sừng và bã nhờn'], [-.2, -1.15, 'Vi khuẩn C. acnes'], [.6, -.6, 'Thành nang giãn rộng']],
  papule: [[0, .28, 'Mặt da gồ, đỏ, chưa có đầu mủ'], [-.05, -.85, 'Nút sừng, bã nhờn, vi khuẩn'], [.6, -.92, 'Chỗ thành nang bị vỡ'], [1.35, -1.0, 'Bạch cầu trung tính'], [-1.5, -1.5, 'Mạch máu giãn']],
  pustule: [[0, .31, 'Lớp sừng mỏng che đầu mủ'], [.15, -.35, 'Túi mủ: bạch cầu, vi khuẩn, bã nhờn'], [-.55, -.95, 'Chỗ thành nang bị vỡ'], [-1.15, -1.15, 'Bạch cầu kéo tới'], [1.5, -1.5, 'Mạch máu giãn']],
  nodule: [[0, .27, 'Không có đầu mụn'], [.05, -1.95, 'Ổ viêm lớn: bạch cầu, mủ, mảnh sừng'], [.4, -1.4, 'Thành nang vỡ'], [-1.3, -2.1, 'Collagen bị phá hủy, dễ thành sẹo'], [1.5, -1.3, 'Mạch máu giãn']],
  cyst: [[0, .34, 'Mặt da căng, gồ'], [.05, -1.9, 'Mủ và bã nhờn hóa lỏng'], [-.85, -1.6, 'Các lớp sừng'], [1.36, -1.85, 'Vỏ nang'], [1.65, -2.4, 'Viêm và mô xơ bao quanh']],
  fungal: [[0, .16, 'Đầu mủ nhỏ'], [.05, -.65, 'Nấm men Malassezia nảy chồi'], [.65, -1.0, 'Bạch cầu quanh nang'], [-.95, -1.8, 'Tuyến bã nhờn (dầu nuôi nấm)']]};
/* ================= dữ liệu ================= */
const A1 = '<a href="/chu-de/mun.html">Mụn trứng cá</a>';
const GR = [['nang', 'Bệnh của nang lông', 'Tổn thương nằm trong hoặc quanh nang lông: bít tắc, nhiễm vi khuẩn, nhiễm nấm, dày sừng.'], ['viem', 'Bệnh viêm da dạng trứng cá', 'Sẩn, mụn mủ trên nền da đỏ, không có nhân mụn.'], ['u', 'Nang và u lành tính', 'Nốt nhỏ màu da hoặc trắng vàng, không viêm, tồn tại lâu.'], ['virus', 'Nhiễm virus', 'Virus làm biến đổi tế bào biểu bì. Có thể lây.']];
const MU = [
  {k: 'papule', g: 'nang', n: 'Mụn trứng cá', o: 'acne vulgaris', cm: 'Có', pos: 'Mặt, ngực, lưng', sen: 'Có thể đau', see: 'Nhiều dạng cùng lúc: đầu đen, đầu trắng, sẩn đỏ, mụn mủ, mụn bọc.', in: ['Nút sừng và bã nhờn bít nang lông', 'Vi khuẩn C. acnes tăng, thành nang vỡ, viêm'], tx: 'Retinoid bôi, benzoyl peroxide, azelaic acid; mụn nặng cần bác sĩ.', no: 'Dấu hiệu nhận biết: có nhân mụn (đầu đen, đầu trắng).', link: 1},
  {k: 'fungal', g: 'nang', n: 'Viêm nang lông do Malassezia', o: 'hay gọi là mụn nấm', cm: 'Không', pos: 'Trán, ngực, lưng', sen: 'Ngứa', see: 'Nhiều sẩn, mụn mủ nhỏ đều nhau.', in: ['Nấm men Malassezia sinh sôi trong lòng nang', 'Bạch cầu bao quanh nang'], tx: 'Thuốc kháng nấm bôi hoặc uống.', no: 'Kháng sinh không diệt nấm và có thể làm nặng thêm.'},
  {k: 'staph', g: 'nang', n: 'Viêm nang lông do vi khuẩn', o: 'thường do tụ cầu vàng', cm: 'Không', pos: 'Vùng cạo râu, đùi, mông, da đầu', sen: 'Ngứa hoặc đau nhẹ', see: 'Mụn mủ nhỏ, chính giữa có sợi lông xuyên qua, quầng đỏ hẹp.', in: ['Tụ cầu vàng ở phần trên nang lông', 'Mủ nông ngay dưới lớp sừng'], tx: 'Giữ sạch, chườm ấm, ngưng cạo. Lan rộng thì cần kháng sinh theo đơn.', no: 'Không dùng chung khăn, dao cạo.'},
  {k: 'boil', g: 'nang', n: 'Nhọt', o: 'gọi là đinh râu khi mọc quanh miệng', cm: 'Không', pos: 'Mặt, cổ, nách, mông', sen: 'Rất đau', see: 'Khối đỏ, nóng, cứng rồi mềm dần, có ngòi mủ ở giữa.', in: ['Tụ cầu vàng phá hủy cả nang lông', 'Ngòi hoại tử ở giữa, mủ và bạch cầu bao quanh'], tx: 'Chườm ấm. Bác sĩ rạch dẫn lưu khi đã hóa mủ, dùng kháng sinh khi cần.', no: 'Không nặn, nhất là ở mũi và môi trên: nhiễm khuẩn có thể lan sâu. Kèm sốt, sưng lan hoặc sưng quanh mắt: đi khám ngay.'},
  {k: 'kp', g: 'nang', n: 'Dày sừng nang lông', o: 'keratosis pilaris', cm: 'Nút sừng nhỏ', pos: 'Cánh tay, đùi, má', sen: 'Thường không', see: 'Sẩn li ti, sần như da gà, có thể hơi đỏ.', in: ['Nút sừng nhô lên khỏi miệng nang', 'Sợi lông mảnh cuộn bên dưới'], tx: 'Dưỡng ẩm có urea, lactic acid hoặc salicylic acid.', no: 'Lành tính, thường giảm dần theo tuổi. Chà mạnh làm đỏ và thâm hơn.'},
  {k: 'rosacea', g: 'viem', n: 'Trứng cá đỏ', o: 'rosacea', cm: 'Không', pos: 'Giữa mặt: má, mũi, cằm, trán', sen: 'Nóng rát, châm chích', see: 'Đỏ da kéo dài, dễ bừng mặt, thấy mạch máu nhỏ, có thể kèm sẩn và mụn mủ.', in: ['Mạch máu ở trung bì nông giãn', 'Tế bào viêm quanh mạch và nang lông', 'Có thể có nhiều ve Demodex trong nang'], tx: 'Tránh tác nhân gây bừng (nắng, nóng, rượu, đồ cay), chống nắng. Thuốc theo đơn: metronidazole, ivermectin, azelaic acid, doxycycline.', no: 'Mắt cộm, đỏ, khô kèm theo thì cần khám mắt.'},
  {k: 'perioral', g: 'viem', n: 'Viêm da quanh miệng', o: 'perioral dermatitis', cm: 'Không', pos: 'Quanh miệng, mũi, mắt; chừa viền môi', sen: 'Rát, căng', see: 'Cụm sẩn đỏ nhỏ, da khô bong nhẹ.', in: ['Biểu bì phù nhẹ (khoảng trắng giữa các tế bào)', 'Lympho bào quanh nang lông và mạch máu'], tx: 'Ngừng corticoid bôi mặt, tối giản mỹ phẩm. Bác sĩ có thể kê metronidazole hoặc kháng sinh.', no: 'Ngừng corticoid có thể làm bùng lên trong thời gian đầu. Nếu đã dùng lâu, hỏi bác sĩ cách giảm dần.'},
  {k: 'milia', g: 'u', n: 'Hạt kê', o: 'milia, hay gọi là mụn gạo', cm: 'Không có miệng', pos: 'Quanh mắt, má', sen: 'Không', see: 'Hạt trắng, tròn, cứng, 1–2 mm.', in: ['Nang nhỏ chứa keratin, nằm nông dưới biểu bì', 'Không có lỗ thông lên mặt da'], tx: 'Thường tự hết. Bác sĩ có thể chích lấy nhân.', no: 'Không tự nặn: nang không có lỗ mở nên nặn chỉ gây trầy, thâm.'},
  {k: 'sebhyp', g: 'u', n: 'Tăng sản tuyến bã', o: 'sebaceous hyperplasia', cm: 'Không', pos: 'Trán, má, mũi; hay gặp từ tuổi trung niên', sen: 'Không', see: 'Sẩn vàng nhạt, mềm, có chấm lõm ở giữa.', in: ['Các thùy tuyến bã phì đại', 'Xếp quanh một ống tuyến giãn ở giữa'], tx: 'Lành tính, không bắt buộc điều trị. Có thể đốt điện hoặc laser vì thẩm mỹ.', no: 'Có thể giống ung thư biểu mô tế bào đáy. Nốt lớn dần, loét hoặc chảy máu cần khám.'},
  {k: 'syringoma', g: 'u', n: 'U ống tuyến mồ hôi', o: 'syringoma', cm: 'Không', pos: 'Mi dưới, thường hai bên', sen: 'Không', see: 'Nhiều sẩn nhỏ 1–3 mm, màu da hoặc hơi vàng.', in: ['Nhiều ống nhỏ trong trung bì, một số có đuôi như nòng nọc', 'Mô xơ bao quanh'], tx: 'Lành tính. Laser hoặc đốt điện vì thẩm mỹ, có thể tái phát hoặc để sẹo.', no: 'Sản phẩm trị mụn không có tác dụng vì tổn thương nằm trong trung bì.'},
  {k: 'tag', g: 'u', n: 'U mềm treo', o: 'acrochordon, hay gọi là mụn thịt thừa', cm: 'Không', pos: 'Cổ, nách, bẹn, mi mắt', sen: 'Không, trừ khi bị cọ xát', see: 'Mẩu da mềm nhô lên, thường có cuống.', in: ['Lõi collagen lỏng lẻo và mạch máu', 'Biểu bì mỏng phủ bên ngoài'], tx: 'Không cần điều trị. Bác sĩ có thể cắt, đốt hoặc áp lạnh.', no: 'Không tự cắt hay buộc chỉ: dễ chảy máu, nhiễm trùng.'},
  {k: 'wart', g: 'virus', n: 'Hạt cơm', o: 'do virus HPV, hay gọi là mụn cóc', cm: 'Không', pos: 'Tay, chân, mặt', sen: 'Đau khi ở lòng bàn chân', see: 'Sẩn sần sùi, có thể thấy chấm đen nhỏ. Dạng phẳng trên mặt thì nhẵn.', in: ['Lớp sừng và biểu bì dày lên', 'Tế bào rỗng quanh nhân (koilocyte) do HPV', 'Chấm đen là mao mạch bị đông'], tx: 'Salicylic acid bôi tại chỗ (không dùng loại này trên mặt), áp lạnh.', no: 'Có thể lây. Không cạy, cắn hoặc cạo qua vùng có hạt cơm.'},
  {k: 'mollusc', g: 'virus', n: 'U mềm lây', o: 'molluscum contagiosum', cm: 'Không', pos: 'Trẻ em: thân, tay, mặt. Người lớn: có thể ở vùng sinh dục', sen: 'Có thể ngứa', see: 'Sẩn tròn, bóng, lõm ở giữa.', in: ['Biểu bì dày, lấn xuống thành nhiều thùy', 'Tế bào chứa thể molluscum (khối virus màu hồng)'], tx: 'Thường tự hết sau nhiều tháng. Bác sĩ có thể nạo hoặc áp lạnh.', no: 'Lây khi chạm và dùng chung khăn. Không cạy nhân.'},
  {k: 'herpes', g: 'virus', n: 'Herpes môi', o: 'virus herpes simplex, hay gọi là mụn rộp', cm: 'Không', pos: 'Viền môi, quanh miệng', sen: 'Rát, ngứa ran trước khi nổi', see: 'Chùm mụn nước nhỏ, vỡ ra rồi đóng mài.', in: ['Bọng nước nằm trong biểu bì', 'Tế bào khổng lồ nhiều nhân', 'Virus ngủ trong hạch thần kinh, tái hoạt theo dây thần kinh'], tx: 'Thuốc kháng virus (acyclovir, valacyclovir), hiệu quả nhất khi dùng sớm.', no: 'Rất dễ lây khi đang có mụn nước. Tổn thương gần mắt cần khám ngay. Không bôi corticoid.'}];
const by = k => MU.find(m => m.k === k);
const TAGS = {
  papule: TAGS0.papule, fungal: TAGS0.fungal,
  staph: [[0, .2, 'Mủ nông dưới lớp sừng'], [.2, -.2, 'Tụ cầu vàng'], [-.25, -.45, 'Bạch cầu trung tính'], [.95, -1.95, 'Tuyến bã nhờn']],
  boil: [[0, .38, 'Đầu ngòi mủ'], [.02, -1.15, 'Ngòi hoại tử và tụ cầu vàng'], [.85, -1.7, 'Mủ và bạch cầu'], [-1.45, -1.3, 'Trung bì viêm lan rộng']],
  kp: [[0, .4, 'Nút sừng nhô khỏi miệng nang'], [.12, -.45, 'Sợi lông bị cuộn'], [.38, -.6, 'Thành nang']],
  rosacea: [[-1.12, -.85, 'Mạch máu giãn'], [0, -.5, 'Ve Demodex'], [.5, -1.0, 'Tế bào viêm quanh nang'], [1.05, -1.95, 'Tuyến bã nhờn']],
  perioral: [[-.5, -.3, 'Biểu bì phù nhẹ'], [.5, -.85, 'Lympho bào quanh nang'], [1.18, -1.0, 'Mạch máu giãn'], [0, -.7, 'Nang lông không có nhân mụn']],
  milia: [[0, .13, 'Biểu bì phủ kín, không có lỗ mở'], [0, -.5, 'Keratin xếp lớp'], [.34, -.5, 'Vỏ nang']],
  sebhyp: [[0, .06, 'Chấm lõm giữa'], [.05, -1.0, 'Ống tuyến giãn'], [1.1, -1.75, 'Thùy tuyến bã phì đại']],
  syringoma: [[.1, -1.2, 'Ống tuyến mồ hôi tăng sinh'], [-1.05, -1.6, 'Mô xơ'], [0, -.3, 'Biểu bì bình thường']],
  tag: [[.2, .66, 'Biểu bì mỏng'], [.25, -.7, 'Lõi collagen lỏng lẻo'], [-.1, -1.0, 'Mạch máu nuôi']],
  wart: [[.45, .22, 'Lớp sừng dày'], [-.24, -.14, 'Mao mạch bị đông (chấm đen)'], [.1, -.52, 'Tế bào koilocyte'], [-.5, -.95, 'Mào biểu bì kéo dài']],
  mollusc: [[0, .1, 'Lõm giữa'], [-.35, -.5, 'Thể molluscum'], [.5, -1.05, 'Biểu bì lấn xuống thành thùy']],
  herpes: [[.3, -.22, 'Bọng nước trong biểu bì'], [-.05, -.44, 'Tế bào khổng lồ nhiều nhân'], [.33, -1.4, 'Virus đi theo dây thần kinh'], [-.6, -1.0, 'Tế bào viêm']]};
const CAM = {cam: [2.6, 3.0, 10.6], center: [0, -1.85, 0], fov: 32, yaw: -.12, sway: .14, refAspect: 1.05, zoom: 1.12};
const tags = (x, v, k) => { TAGS[k].forEach(([a, b, t]) => tag(x, v, V3(a, b > 0 ? b : wy(LS[k], a, b), HZ + .06), t)); };
new View('v-hero', v => { v.root.add(makeBlock('mollusc')); v.overlay = x => tags(x, v, 'mollusc'); }, {...CAM, yaw: -.3, sway: .2, zoom: 1.2});

let cur = 'fungal';
const main = new View('v-loai', v => { const B = {}; v.show = () => { if (!B[cur]) { B[cur] = makeBlock(cur); v.root.add(B[cur]); } for (const k in B) B[k].visible = k === cur; v.dirty = true; }; v.show(); v.overlay = x => { tags(x, v, cur); corner(x, v, [by(cur).n, by(cur).o]); }; }, CAM);
const li = a => `<ul class="pts">${a.map(t => `<li>${t}</li>`).join('')}</ul>`;
function pick(k) { cur = k; const m = by(k); $$('#mBtns .btn').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#mInfo').innerHTML = `<h3>${m.n}</h3><p class="inci">${m.o}</p><dl><div><dt>Biểu hiện</dt><dd>${m.see}</dd></div><div><dt>Vị trí thường gặp</dt><dd>${m.pos}</dd></div><div><dt>Cấu trúc bên trong</dt><dd>${li(m.in)}</dd></div><div><dt>Hướng xử trí</dt><dd>${m.tx}</dd></div></dl>${m.link ? '<a class="btn go" href="/chu-de/mun.html">Đọc bài Mụn trứng cá →</a>' : ''}`;
  $('#mNo').innerHTML = `<b>Lưu ý:</b> ${m.no}`; if (main.ready) main.show(); }
$('#mBtns').innerHTML = GR.map(([g, n]) => `<div class="gb"><p>${n}</p><div>${MU.filter(m => m.g === g).map(m => `<button class="btn" data-k="${m.k}">${m.n}</button>`).join('')}</div></div>`).join('');
$('#mBtns').onclick = e => { const b = e.target.closest('[data-k]'); if (b) pick(b.dataset.k); }; pick('fungal');

$('#groups').innerHTML = GR.map(([g, n, d]) => `<div class="card"><h3>${n}</h3><p>${d}</p><ul class="pts">${MU.filter(m => m.g === g).map(m => `<li>${m.link ? `<b>${A1}</b>` : m.n}</li>`).join('')}</ul></div>`).join('');

/* ---------- mặt cắt phẳng ---------- */
function flat(cv, k) { const L = LS[k], C = cells(L), src = mkCanvas(W * PX, -BOT * PX), s = src.getContext('2d'), X = x => (x + HX) * PX, Y = y => -y * PX; s.drawImage(assets(L).cv, 0, 0);
  C.seb.forEach(([x, y, r]) => { const gr = s.createRadialGradient(X(x) - 5, Y(y) - 5, 1, X(x), Y(y), r * PX); gr.addColorStop(0, '#FFF6B8'); gr.addColorStop(1, '#FFC928'); s.fillStyle = gr; s.strokeStyle = '#E59A12'; s.lineWidth = 1.5; s.beginPath(); s.arc(X(x), Y(y), r * PX, 0, 7); s.fill(); s.stroke(); });
  s.lineCap = 'round'; (L.ves || []).forEach(q => { s.strokeStyle = q.c; s.lineWidth = q.r * 2 * PX; s.lineJoin = 'round'; s.beginPath(); new THREE.CatmullRomCurve3(q.p.map(p => V3(p[0], p[1], 0))).getPoints(60).forEach(p => s.lineTo(X(p.x), Y(p.y))); s.stroke(); }); (C.balls || []).forEach(([x, y, r]) => { s.fillStyle = L.balls.c; s.strokeStyle = L.balls.s; s.lineWidth = 1.5; s.beginPath(); s.arc(X(x), Y(y), r * PX, 0, 7); s.fill(); s.stroke(); });
  if (L.red > .3 && !L.ves) [[-1.55, 1], [1.5, -1]].forEach(([x, q]) => { s.strokeStyle = '#E11D2E'; s.lineWidth = 17; s.beginPath(); s.moveTo(X(x - .5 * q), Y(-2.9)); s.bezierCurveTo(X(x - .1 * q), Y(-2.4), X(x), Y(-1.6), X(x + .1 * q), Y(-.78)); s.stroke(); });
  C.bac.forEach(([x, y, a]) => { s.strokeStyle = '#1D4ED8'; s.lineWidth = 7.5; s.beginPath(); s.moveTo(X(x) - Math.cos(a) * 6, Y(y) - Math.sin(a) * 6); s.lineTo(X(x) + Math.cos(a) * 6, Y(y) + Math.sin(a) * 6); s.stroke(); });
  C.yeast.forEach(([x, y, r, a, b]) => { s.fillStyle = '#0D9488'; s.strokeStyle = '#fff'; s.lineWidth = 1.5; [[0, 1]].concat(b ? [[1.25, .6]] : []).forEach(([d, q]) => { s.beginPath(); s.arc(X(x) + Math.cos(a) * r * PX * d, Y(y) + Math.sin(a) * r * PX * d, r * PX * q, 0, 7); s.fill(); s.stroke(); }); });
  C.neu.forEach(([x, y, r, a]) => { s.fillStyle = '#FFFFFF'; s.strokeStyle = '#A78BDA'; s.lineWidth = 1.6; s.beginPath(); s.arc(X(x), Y(y), r * PX, 0, 7); s.fill(); s.stroke(); s.fillStyle = '#6D28D9'; for (let j = 0; j < 3; j++) { s.beginPath(); s.arc(X(x) + Math.cos(a + j * 2.1) * r * PX * .42, Y(y) + Math.sin(a + j * 2.1) * r * PX * .42, r * PX * .33, 0, 7); s.fill(); } });
  const x0 = X(-1.9), cw = 3.8 * PX, top = .82 * PX, dh = 3.2 * PX; cv.width = cw; cv.height = top + dh; const g = cv.getContext('2d');
  for (let px = 0; px < cw; px += 2) { const h = hump(L, (px + x0) / PX - HX) * PX; g.drawImage(src, x0 + px, 0, 2, WD * PX, px, top - h, 2, WD * PX + h + 1); g.drawImage(src, x0 + px, WD * PX, 2, dh - WD * PX, px, top + WD * PX, 2, dh - WD * PX); }
  if (k === 'kp') { g.fillStyle = '#F7E3B0'; g.strokeStyle = '#D2944A'; g.lineWidth = 3; g.beginPath(); g.moveTo(cw / 2 - .23 * PX, top - .11 * PX); g.lineTo(cw / 2, top - .44 * PX); g.lineTo(cw / 2 + .23 * PX, top - .11 * PX); g.closePath(); g.fill(); g.stroke(); }
  if (L.dark) { g.fillStyle = '#22140B'; g.beginPath(); g.ellipse(cw / 2, top - hump(L, 0) * PX + 4, .42 * PX, .1 * PX, 0, Math.PI, 0); g.fill(); }
  const S = cw / 380; TAGS[k].filter(t => Math.abs(t[0]) < 1.85 && t[1] > -2.6).slice(0, 5).forEach(([x, y], i) => { const px = cw / 2 + x * PX, py = top - (y > 0 ? y : wy(L, x, y)) * PX; g.fillStyle = '#EA7A0C'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * S; g.beginPath(); g.arc(px, py, 11 * S, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `600 ${13 * S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, px, py + 1); }); }

$('#atlas').innerHTML = MU.map(m => `<article class="card at1"><canvas data-k="${m.k}" width="380" height="400" role="img" aria-label="Mặt cắt ${m.n}"></canvas><p class="gg">${GR.find(q => q[0] === m.g)[1]}</p><h3>${m.link ? A1 : m.n}</h3><p class="gg">${m.o}</p><ol>${TAGS[m.k].filter(t => Math.abs(t[0]) < 1.85 && t[1] > -2.6).slice(0, 5).map(t => `<li>${t[2]}</li>`).join('')}</ol>${m.link ? '<a class="btn on" href="/chu-de/mun.html">Đọc bài Mụn trứng cá</a>' : `<button class="btn" data-go="${m.k}">Soi 3D</button>`}</article>`).join('');
const aio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { aio.unobserve(e.target); flat(e.target, e.target.dataset.k); } }), {rootMargin: '300px'}); $$('#atlas canvas, #acneCv').forEach(c => aio.observe(c));
$('#atlas').onclick = e => { const b = e.target.closest('[data-go]'); if (b) { pick(b.dataset.go); $('#soi').scrollIntoView(); } };
$('#cmp').innerHTML = '<tr><th>Loại</th><th>Nhân mụn</th><th>Vị trí thường gặp</th><th>Cảm giác</th><th>Hướng xử trí</th></tr>' + MU.map(m => `<tr><td><b>${m.link ? A1 : m.n}</b></td><td>${m.cm}</td><td>${m.pos}</td><td>${m.sen}</td><td>${m.tx}</td></tr>`).join('');

/* ================= khởi động ================= */
if (!R) { $$('canvas.v3d').forEach(c => { const x = c.getContext('2d'); c.width = c.clientWidth; c.height = c.clientHeight; x.fillStyle = '#736B60'; x.font = `600 14px ${FONT}`; x.fillText('Trình duyệt này không hỗ trợ đồ họa 3D (WebGL).', 16, 30); }); }
else requestAnimationFrame(frame);
