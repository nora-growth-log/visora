/* Visora · Vitamin C và làn da — hình 3D + tương tác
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
const FONT = '"Be Vietnam Pro", system-ui, sans-serif';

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
    this.zoom = opt.zoom || 1.4; this.sway = opt.sway ?? .12; this.t = 0; this.userAt = -1e9; this.ready = false; this.visible = false; this.dirty = true;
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
      const [bi, bo, br] = b.children; bi.onclick = () => zm(.82); bo.onclick = () => zm(1.22); br.onclick = () => { this.zoom = this.opt.zoom || 1.4; this.ty = this.baseYaw; this.tp = this.opt.pitch || 0; this.userAt = -1e9; this.dirty = true; };
      st.appendChild(b); }
    const pts = new Map(); let pd = 0;
    c.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); }); c.addEventListener('pointerup', e => { pts.delete(e.pointerId); pd = 0; }); c.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pd = 0; });
    c.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; const dd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pd) zm(pd / dd); pd = dd; } });
    c.addEventListener('pointerdown', e => { d = {x: e.clientX, y: e.clientY, yaw: this.ty, p: this.tp, moved: false}; });
    c.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > 6) { d.moved = true; try { c.setPointerCapture(e.pointerId); } catch (_) {} }
      if (d.moved) { const lim = this.opt.yawLim || 1.3; this.ty = clamp(d.yaw + dx * .008, this.baseYaw - lim, this.baseYaw + lim); this.tp = clamp(d.p + dy * .004, -.3, .45); this.userAt = performance.now(); this.dirty = true; } });
    const up = e => { if (d && !d.moved && this.onPick) { const r = c.getBoundingClientRect(); this.onPick(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); } d = null; };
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
    const k = Math.max(1, Math.pow((o.refAspect || 1.6) / asp, .85)) * this.zoom * (this.fit || 1);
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
  g.fillStyle = color; g.font = `800 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(c), transparent: true, depthWrite: false})); s.scale.set(size, size, 1); return s; };

/* nhãn có đường dẫn, vẽ trên canvas 2D sau khi render */
function tag(x, v, p, text) { const a = v.proj(p); if (a.z <= 1) v._lg.push({a, text}); }
function drawLabels(x, v) {
  const S = DPR, cw = v.w / S, small = cw < 340, fs = (cw < 300 ? 9.5 : cw < 480 ? 11 : 12.5) * S, ph = fs * 1.75, pad = fs * .55, gap = 3 * S, m = 2 * S;
  if (small && v.canvas.closest('.pair')) return;
  x.font = `600 ${fs}px ${FONT}`; x.textBaseline = 'middle';
  let top = m;
  if (v._st) { const L = v._st; x.font = `700 ${fs}px ${FONT}`; const tw = Math.max(...L.map(l => x.measureText(l).width)); const bh = L.length * (fs * 1.45) + pad * 1.2;
    x.fillStyle = 'rgba(255,255,255,.94)'; x.strokeStyle = '#E7E1D6'; x.lineWidth = S; rr(x, m, m, tw + pad * 2, bh, 8 * S); x.fill(); x.stroke();
    L.forEach((l, k) => { x.fillStyle = k ? '#3F3A33' : '#7C2D12'; x.font = `${k ? 500 : 700} ${fs}px ${FONT}`; x.fillText(l, m + pad, m + pad * .6 + fs * .75 + k * fs * 1.45); });
    top = m + bh + gap * 2; v._stW = m + tw + pad * 2; x.font = `600 ${fs}px ${FONT}`; } else v._stW = 0;
  const sides = [[], []]; v._lg.forEach(l => sides[l.a.x < v.w / 2 ? 0 : 1].push(l));
  if (v.corners && v._lg.length) { let x0 = 1e9, x1 = -1e9, y0 = 1e9; v.corners.forEach(c => { const q = v.pivot.localToWorld(c.clone()).project(v.camera); const px = (q.x + 1) / 2 * v.w, py = (1 - q.y) / 2 * v.h; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); });
    const need = si => { const a = sides[si]; return a.length ? Math.max(...a.map(l => x.measureText(l.text).width + pad * 2)) + fs * 2 + m + 6 * S : 0; };
    const L = need(0), Rr = need(1), stW = v._stW || 0;
    if (((L && x0 < L) || (Rr && x1 > v.w - Rr) || (stW && x0 < stW && y0 < top)) && v.fit < 3.5) { v.fit *= 1.035; v.dirty = true; } }
  sides.forEach((arr, si) => { arr.sort((p, q) => p.a.y - q.a.y); let y = top;
    arr.forEach(l => { l.w = x.measureText(l.text).width + pad * 2; l.y = Math.max(y, l.a.y - ph / 2); y = l.y + ph + gap; });
    const over = y - gap - (v.h - 48 * S); if (over > 0) arr.forEach(l => { l.y -= over; }); for (let k = 1; k < arr.length; k++) arr[k].y = Math.max(arr[k].y, arr[k - 1].y + ph + gap); arr.forEach(l => { l.y = Math.max(l.y, top); });
    arr.forEach((l, k) => { const ind = k % 2 ? fs * 2 : 0, bx = si ? v.w - m - l.w - ind : m + ind, cy = l.y + ph / 2, ex = si ? bx : bx + l.w;
      x.strokeStyle = 'rgba(28,18,6,.55)'; x.lineWidth = 1.2 * S; x.beginPath(); x.moveTo(l.a.x, l.a.y); x.lineTo(ex, cy); x.stroke();
      x.fillStyle = '#EA7A0C'; x.beginPath(); x.arc(l.a.x, l.a.y, 3 * S, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.95)'; x.strokeStyle = '#E7E1D6'; rr(x, bx, l.y, l.w, ph, 7 * S); x.fill(); x.stroke();
      x.fillStyle = '#1C1206'; x.fillText(l.text, bx + pad, cy + .5 * S); }); });
}
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function corner(x, v, lines) { v._st = lines; }

/* ================= khối da ================= */
const W = 8, D = 5, HX = 4, HZ = 2.5, BOT = -4.6, YC = -.13, PX = 150, FZ = HZ + .1;
const peg = (x, z) => { const p = .5 + .5 * Math.sin(2.35 * x + .9 * Math.sin(1.6 * z) + .55 * Math.sin(1.15 * z + .7 * x)); return p * p * p; };
const yJ = (x, z) => -.56 - .34 * peg(x, z) + .025 * Math.sin(5.3 * x + 2.1 * z);
const yP = (x, z) => -1.22 + .05 * Math.sin(1.7 * x + z);
const yR = (x, z) => -3.2 + .12 * Math.sin(.9 * x + .6 * z) + .06 * Math.sin(2.7 * x - 1.3 * z);
const layerAt = (x, y, z) => y > YC ? 0 : y > yJ(x, z) ? 1 : y > yR(x, z) ? 2 : 3;
const FACES = {
  front: {len: W, pos: u => [-HX + u, HZ], rotY: 0, c: [0, BOT / 2, HZ], n: [0, 0, 1]},
  right: {len: D, pos: u => [HX, HZ - u], rotY: Math.PI / 2, c: [HX, BOT / 2, 0], n: [1, 0, 0]},
  back: {len: W, pos: u => [HX - u, -HZ], rotY: Math.PI, c: [0, BOT / 2, -HZ], n: [0, 0, -1]},
  left: {len: D, pos: u => [-HX, -HZ + u], rotY: -Math.PI / 2, c: [-HX, BOT / 2, 0], n: [-1, 0, 0]}};

function paintFace(f) {
  seed = 97 + f.len * 13 + f.rotY * 7 | 0;
  const cw = Math.round(f.len * PX), ch = Math.round(-BOT * PX), cv = mkCanvas(cw, ch), g = cv.getContext('2d');
  const col = []; for (let px = 0; px <= cw + 2; px += 2) { const [x, z] = f.pos(Math.min(px, cw) / PX); col.push({px, x, z, J: -yJ(x, z) * PX, P: -yP(x, z) * PX, R: -yR(x, z) * PX}); }
  const at = px => col[clamp(Math.round(px / 2), 0, col.length - 1)];
  const C = -YC * PX;
  const band = (top, bot) => { const p = new Path2D(); col.forEach((c, i) => { const y = typeof top === 'number' ? top : c[top]; i ? p.lineTo(c.px, y) : p.moveTo(c.px, y); });
    for (let i = col.length - 1; i >= 0; i--) { const c = col[i]; p.lineTo(c.px, typeof bot === 'number' ? bot : c[bot]); } p.closePath(); return p; };
  const paths = [band(0, C), band(C, 'J'), band('J', 'R'), band('R', ch)], pap = band('J', 'P'), ret = band('P', 'R');
  const maxJ = Math.max(...col.map(c => c.J)), maxR = Math.max(...col.map(c => c.R)), minR = Math.min(...col.map(c => c.R));
  const wavy = (x0, y0, len, ang, amp, ph, step = 6) => { const p = new Path2D(); for (let s = 0; s <= len; s += step) { const ox = Math.cos(ang) * s - Math.sin(ang) * Math.sin(s * .09 + ph) * amp, oy = Math.sin(ang) * s + Math.cos(ang) * Math.sin(s * .09 + ph) * amp; s ? p.lineTo(x0 + ox, y0 + oy) : p.moveTo(x0 + ox, y0 + oy); } return p; };

  /* lớp sừng */
  g.save(); g.clip(paths[0]); g.fillStyle = '#FBE9C2'; g.fillRect(0, 0, cw, C + 2);
  for (let y = 2; y < C; y += 3.3) { g.setLineDash([sr(28, 70), sr(2, 5)]); g.lineDashOffset = sr(0, 60); g.strokeStyle = (y / 3.3 | 0) % 2 ? '#E0A960' : '#FFF8DC'; g.lineWidth = 1.2; g.stroke(wavy(-10, y, cw + 20, 0, .8, sr(0, 6), 10)); }
  g.setLineDash([]); g.restore();

  /* biểu bì sống */
  g.save(); g.clip(paths[1]); g.fillStyle = '#FFC79E'; g.fill(paths[1]);
  for (let y = C + 5; y < maxJ; y += 10.5) for (let x = -8; x < cw + 8; x += 12.5) {
    const px = x + sr(-3, 3) + ((y / 10.5 | 0) % 2) * 6, py = y + sr(-2, 2), c = at(px); if (py > c.J - 15) continue;
    const d = (py - C) / (c.J - C);
    if (d < .22) { g.fillStyle = '#FFC48A'; g.strokeStyle = '#E8834A'; g.lineWidth = 1; g.beginPath(); g.ellipse(px, py, 9, 3.3, sr(-.15, .15), 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#8A2E5C'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(px + sr(-6, 6), py + sr(-1.5, 1.5), 1, 0, 7); g.fill(); } }
    else { const n = 6, r0 = 7.4; g.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + sr(-.2, .2), r = r0 + sr(-1.2, 1.2); k ? g.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r * .9) : g.moveTo(px + Math.cos(a) * r, py + Math.sin(a) * r * .9); } g.closePath();
      g.fillStyle = `hsl(${20 + sr(-4, 4)},100%,${83 + sr(-3, 3)}%)`; g.fill(); g.strokeStyle = '#F07848'; g.lineWidth = 1.1; g.stroke();
      g.fillStyle = '#B23A7E'; g.beginPath(); g.arc(px + sr(-1, 1), py + sr(-1, 1), 2.7, 0, 7); g.fill(); }
  }
  /* hàng tế bào đáy dọc theo màng đáy, xen tế bào sắc tố */
  let acc = 0, idx = 0;
  for (let i = 1; i < col.length - 1; i++) {
    const a = col[i - 1], b = col[i + 1], c = col[i]; acc += Math.hypot(2, c.J - a.J); if (acc < 8.5) continue; acc = 0; idx++;
    const tx = b.px - a.px, ty = b.J - a.J, L = Math.hypot(tx, ty), nx = ty / L, ny = -tx / L, ang = Math.atan2(ny, nx) - Math.PI / 2;
    const cx = c.px + nx * 7.5, cy = c.J + ny * 7.5;
    if (idx % 23 === 11) { g.fillStyle = '#FBEDE2'; g.beginPath(); g.ellipse(cx, cy, 6, 7.5, ang, 0, 7); g.fill(); g.fillStyle = '#4A2A3E'; g.beginPath(); g.ellipse(cx, cy + 1, 2.8, 3.4, ang, 0, 7); g.fill();
      g.strokeStyle = '#7B4A2C'; g.lineWidth = 1.5; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx, cy - 4); g.quadraticCurveTo(cx + k * 9, cy - 14, cx + k * 15 + sr(-3, 3), cy - 26 + sr(-3, 3)); g.stroke(); }
      g.fillStyle = '#5A3416'; for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(cx + sr(-12, 12), cy - sr(8, 24), 1.2, 0, 7); g.fill(); } continue; }
    g.fillStyle = '#FF9A6E'; g.strokeStyle = '#F2663C'; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, 4.3, 7.6, ang, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#8E1F5E'; g.beginPath(); g.ellipse(cx + nx * -.8, cy + ny * -.8, 2.4, 4.4, ang, 0, 7); g.fill();
    if (sr() < .45) { g.fillStyle = '#6B4226'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(cx + nx * 4.5 + sr(-2, 2), cy + ny * 4.5 + sr(-2, 2), 1, 0, 7); g.fill(); } }
  }
  g.restore();
  const jl = new Path2D(); col.forEach((c, i) => i ? jl.lineTo(c.px, c.J) : jl.moveTo(c.px, c.J)); g.strokeStyle = '#E0243E'; g.lineWidth = 3.2; g.stroke(jl);

  /* nhú bì (trung bì nhú): sợi mảnh, mao mạch */
  g.save(); g.clip(pap); g.fillStyle = '#FFCCD8'; g.fill(pap);
  for (let i = 0; i < cw * .32; i++) { const px = sr(0, cw), c = at(px), py = sr(c.J, c.P + 8); g.strokeStyle = 'rgba(232,82,128,.55)'; g.lineWidth = 1; g.stroke(wavy(px, py, sr(10, 26), sr(0, 6.28), 1.5, sr(0, 6), 4)); }
  for (let i = 2; i < col.length - 2; i++) { const c = col[i]; if (c.J < col[i - 2].J && c.J <= col[i + 2].J && c.J < maxJ - 18) { g.fillStyle = '#FF6B7A'; g.beginPath(); g.ellipse(c.px, c.J + 12, 5, 7, 0, 0, 7); g.fill(); g.fillStyle = '#D0102C'; g.beginPath(); g.ellipse(c.px, c.J + 12, 3, 5, 0, 0, 7); g.fill(); g.fillStyle = '#E25A5A'; g.beginPath(); g.arc(c.px - .8, c.J + 10, 1.3, 0, 7); g.fill(); } }
  for (let i = 0; i < cw / 90; i++) { const px = sr(0, cw), c = at(px), py = sr(c.J + 10, c.P); g.fillStyle = '#9B2C8A'; g.beginPath(); g.ellipse(px, py, 5.5, 1.8, sr(-.4, .4), 0, 7); g.fill(); }
  g.restore();

  /* trung bì lưới: bó collagen dày, sợi elastin, nguyên bào sợi */
  g.save(); g.clip(ret); g.fillStyle = '#FFB0C4'; g.fill(ret);
  const nb = cw * (maxR - C) / 520;
  for (let i = 0; i < nb; i++) { const px = sr(-60, cw), c = at(px + 40), py = sr(c.P - 6, c.R + 6), len = sr(60, 160), ang = sr(-.28, .28), ph = sr(0, 6), amp = sr(2.5, 6), lw = sr(6, 11);
    const p = wavy(px, py, len, ang, amp, ph); g.lineCap = 'round'; g.strokeStyle = ['#FF8FAE', '#FF80A4', '#FF9EBA', '#FB7499'][i % 4]; g.lineWidth = lw; g.stroke(p);
    g.strokeStyle = 'rgba(255,205,218,.9)'; g.lineWidth = 1.6; g.save(); g.translate(0, -lw * .28); g.stroke(p); g.restore(); }
  for (let i = 0; i < cw / 14; i++) { const px = sr(0, cw), c = at(px), py = sr(c.P, c.R); g.strokeStyle = 'rgba(160,40,120,.55)'; g.lineWidth = 1; g.stroke(wavy(px, py, sr(30, 90), sr(-.5, .5), 3, sr(0, 6), 5)); }
  for (let i = 0; i < cw / 22; i++) { const px = sr(0, cw), c = at(px), py = sr(c.P, c.R); g.fillStyle = '#8C1F7A'; g.beginPath(); g.ellipse(px, py, 6.5, 1.9, sr(-.3, .3), 0, 7); g.fill(); }
  for (let i = 0; i < cw / 130; i++) { const px = sr(0, cw), c = at(px), py = sr(c.P + 20, c.R - 20), r = sr(4, 8); g.fillStyle = '#FF5A6A'; g.beginPath(); g.arc(px, py, r + 2, 0, 7); g.fill(); g.fillStyle = '#C8001E'; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); }
  g.restore();

  /* hạ bì: tế bào mỡ */
  g.save(); g.clip(paths[3]); g.fillStyle = '#FFC640'; g.fill(paths[3]);
  for (let y = minR - 10; y < ch + 20; y += 27) for (let x = -10; x < cw + 20; x += 29) {
    const px = x + sr(-5, 5) + ((y / 27 | 0) % 2) * 14, py = y + sr(-4, 4), r = sr(12.5, 15.5); g.beginPath();
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rr2 = r + sr(-1.6, 1.6); k ? g.lineTo(px + Math.cos(a) * rr2, py + Math.sin(a) * rr2) : g.moveTo(px + Math.cos(a) * rr2, py + Math.sin(a) * rr2); } g.closePath();
    const gr = g.createRadialGradient(px - 4, py - 5, 1, px, py, r); gr.addColorStop(0, '#FFFBD0'); gr.addColorStop(1, '#FFDB3D'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#F29A00'; g.lineWidth = 1.1; g.stroke();
    if (sr() < .3) { g.fillStyle = '#8A6A3A'; g.beginPath(); g.ellipse(px + r * .6, py, 1.2, 3, 0, 0, 7); g.fill(); } }
  for (let i = 0; i < cw / 160; i++) { const px = sr(0, cw); g.strokeStyle = 'rgba(255,140,60,.85)'; g.lineWidth = 3.5; g.stroke(wavy(px, minR, ch, Math.PI / 2 + sr(-.3, .3), 10, sr(0, 6), 8)); }
  g.restore();
  /* viền & bóng nhẹ */
  const sh = g.createLinearGradient(0, 0, 0, ch); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(90,50,20,.04)'); g.fillStyle = sh; g.fillRect(0, 0, cw, ch);
  g.fillStyle = 'rgba(90,45,20,.18)'; g.fillRect(0, 0, 2, ch); g.fillRect(cw - 2, 0, 2, ch);
  return {cv, paths, col, at, cw, ch};
}

function paintTop(cv, bump) {
  const PT = cv.width / W, g = cv.getContext('2d'), b = bump && bump.getContext('2d'); seed = 4242;
  g.fillStyle = '#F0D6AE'; g.fillRect(0, 0, cv.width, cv.height); if (b) { b.fillStyle = '#808080'; b.fillRect(0, 0, cv.width, cv.height); }
  for (let i = 0; i < 6000; i++) { g.fillStyle = sr() < .5 ? 'rgba(255,240,225,.10)' : 'rgba(140,70,40,.07)'; g.beginPath(); g.arc(sr(0, cv.width), sr(0, cv.height), sr(.6, 2), 0, 7); g.fill(); }
  const grid = (st, alpha, lw) => { const pts = []; for (let y = -st; y < cv.height + st; y += st) { const row = []; for (let x = -st; x < cv.width + st; x += st) row.push([x + sr(-st * .35, st * .35), y + sr(-st * .35, st * .35)]); pts.push(row); }
    const line = (p, q) => { [g, b].forEach((c, k) => { if (!c) return; c.strokeStyle = k ? `rgba(20,20,20,${alpha + .2})` : `rgba(150,96,52,${alpha + .15})`; c.lineWidth = lw; c.beginPath(); c.moveTo(...p); c.quadraticCurveTo((p[0] + q[0]) / 2 + sr(-3, 3), (p[1] + q[1]) / 2 + sr(-3, 3), ...q); c.stroke(); }); };
    for (let j = 0; j < pts.length; j++) for (let i = 0; i < pts[j].length; i++) { if (i + 1 < pts[j].length) line(pts[j][i], pts[j][i + 1]); if (j + 1 < pts.length) line(pts[j][i], pts[j + 1][i]); if (j + 1 < pts.length && i + 1 < pts[j].length && sr() < .5) line(pts[j][i], pts[j + 1][i + 1]); } };
  grid(46, .55, 1.5); grid(23, .22, .8);
  for (let i = 0; i < 380; i++) { g.fillStyle = 'rgba(150,96,52,.5)'; g.beginPath(); g.arc(sr(0, cv.width), sr(0, cv.height), sr(.8, 1.6), 0, 7); g.fill(); }
  const sh = g.createLinearGradient(0, 0, 0, cv.height); sh.addColorStop(0, 'rgba(255,255,255,.05)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(0, 0, cv.width, cv.height);
  return PT;
}

let ASSETS = null;
function skinAssets() {
  if (ASSETS) return ASSETS;
  const faces = {};
  for (const k in FACES) { const p = paintFace(FACES[k]); p.tex = canvasTex(p.cv); p.mat = new THREE.MeshStandardMaterial({map: p.tex, roughness: .7, emissive: '#ffffff', emissiveMap: p.tex, emissiveIntensity: .16}); faces[k] = p; }
  const tc = mkCanvas(960, 600), bc = mkCanvas(960, 600); paintTop(tc, bc);
  const tt = canvasTex(tc), bt = new THREE.CanvasTexture(bc);
  ASSETS = {faces, topCanvas: tc, bumpTex: bt, topMat: new THREE.MeshStandardMaterial({map: tt, bumpMap: bt, bumpScale: 1.2, roughness: .55, emissive: '#ffffff', emissiveMap: tt, emissiveIntensity: .08})};
  return ASSETS;
}

const FOL = [{x: -2.5, tilt: .5}, {x: 2.0, tilt: .5}];
function makeSkin(opt = {}) {
  const A = skinAssets(), grp = new THREE.Group(), parts = [], anchors = [], faceMeshes = [];
  const mk = (c, o = {}) => opt.own ? new THREE.MeshStandardMaterial({color: c, roughness: .42, ...o}) : M(c, {roughness: .42, ...o});
  const add = (obj, layer) => { grp.add(obj); parts.push({obj, layer}); return obj; };
  for (const k in FACES) { const f = FACES[k], m = new THREE.Mesh(new THREE.PlaneGeometry(f.len, -BOT), A.faces[k].mat); m.rotation.y = f.rotY; m.position.set(...f.c); m.userData.face = k; grp.add(m); faceMeshes.push(m); }
  const tg = new THREE.PlaneGeometry(W, D, opt.topSeg ? 160 : 1, opt.topSeg ? 100 : 1); tg.rotateX(-Math.PI / 2);
  const top = new THREE.Mesh(tg, opt.topMat || A.topMat); grp.add(top); faceMeshes.push(top);
  const bot = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M('#FFD84A', {roughness: .5})); bot.rotation.x = Math.PI / 2; bot.position.y = BOT; grp.add(bot);
  /* mỡ phồng ở mặt cắt */
  seed = 777; const fat = []; const fz = (x, z, r, face) => fat.push([x, z, r, face]);
  for (let x = -HX + .12; x < HX; x += .25) for (let y = yR(x, HZ) - .16; y > BOT + .1; y -= .24) { const r = sr(.09, .13); fat.push([x + sr(-.05, .05), y + sr(-.04, .04), HZ + r * .2, r]); }
  for (let z = HZ - .12; z > -HZ; z -= .25) for (let y = yR(HX, z) - .16; y > BOT + .1; y -= .24) { const r = sr(.09, .13); fat.push([HX + r * .2, y + sr(-.04, .04), z + sr(-.05, .05), r]); }
  const fm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), mk('#FFE03D', {roughness: .3, emissive: '#ffb400', emissiveIntensity: .22}), fat.length); const mm = new THREE.Matrix4();
  fat.forEach((f, i) => { mm.makeScale(f[3], f[3], f[3]); mm.setPosition(f[0], f[1], f[2]); fm.setMatrixAt(i, mm); }); add(fm, 3);
  anchors.push({l: 3, p: V3(-1.8, -3.9, HZ + .1), t: 'Tế bào mỡ'});
  /* nang lông, sợi lông, tuyến bã, cơ dựng lông */
  const zf = HZ - .07;
  FOL.forEach((F, i) => {
    const x0 = F.x, path = [[x0, -3.0, zf], [x0 + .14, -2.2, zf], [x0 + .3, -1.2, zf], [x0 + .44, -.4, zf], [x0 + .52, .02, zf]];
    add(tube(path.slice(0, 5).map((p, k) => k === 4 ? [p[0], -.12, p[2]] : p), .15, mk('#D9925C')), 2);
    add(tube([[x0 - .02, -3.05, zf + .02], ...path.slice(1), [x0 + .8, .6, zf + .02], [x0 + 1.1, 1.35, zf + .05]], .052, mk('#3A2214', {roughness: .3}), 80), -1);
    const bulb = ball(.21, mk('#B8582E')); bulb.scale.set(1, 1.3, 1); bulb.position.set(x0 - .02, -3.05, zf); add(bulb, 2);
    const dp = ball(.085, mk('#E37E8A')); dp.position.set(x0 - .02, -3.27, zf + .06); add(dp, 2);
    for (let k = 0; k < 8; k++) { const s = ball(sr(.07, .11), mk('#FFD84A', {roughness: .25})); s.position.set(x0 + .42 + sr(-.07, .12), -1.05 - sr(0, .4), zf + .05 + sr(-.02, .04)); add(s, 2); }
    add(tube([[x0 + .2, -1.65, zf + .02], [x0 - .15, -1.35, zf + .03], [x0 - .55, yJ(x0 - .55, HZ) - .14, zf + .02]], .036, mk('#C24B57')), 2);
    if (i === 0) { anchors.push({l: 2, p: V3(x0 + .16, -2.1, HZ + .08), t: 'Nang lông'}, {l: 2, p: V3(x0 + .5, -1.25, HZ + .12), t: 'Tuyến bã'}, {l: 2, p: V3(x0 - .25, -1.32, HZ + .05), t: 'Cơ dựng lông'}); }
  });
  [[-.8, -1.2], [.6, .3], [3.1, -.9], [-3.3, -1.6], [1.2, -1.9], [-1.6, .9]].forEach(([x, z]) => { add(tube([[x, -.05, z], [x + .25, .5, z + .05], [x + .45, 1.1, z + .12]], .042, mk('#3A2214', {roughness: .3}), 20), -1); });
  /* tuyến mồ hôi */
  const sx = .55, sy = -3.35, sz = HZ - .1, coil = [];
  for (let a = 0; a <= 5 * Math.PI; a += .25) coil.push([sx + .24 * Math.cos(a) + .06 * Math.cos(3.1 * a), sy + .13 * Math.sin(1.7 * a), sz + .09 * Math.sin(a)]);
  const duct = [[sx + .15, -3.0, sz + .02], [sx + .05, -2.3, sz + .03], [sx + .16, -1.5, sz + .03], [sx + .06, -.95, sz + .03]];
  const jj = yJ(sx + .06, HZ); for (let k = 0; k <= 24; k++) { const f = k / 24, a = f * 5 * Math.PI; duct.push([sx + .06 + .06 * Math.cos(a), jj + (0 - jj) * f, sz + .05 + .03 * Math.sin(a)]); }
  add(tube([...coil, ...duct], .042, mk('#FF6FA0'), 260, 8), 2);
  anchors.push({l: 2, p: V3(sx + .25, sy + .05, HZ + .05), t: 'Tuyến mồ hôi'});
  /* mạch máu: đám rối sâu, đám rối nông, mao mạch trong nhú bì */
  const art = mk('#F0142A', {roughness: .22, emissive: '#6b0010', emissiveIntensity: .25}), vein = mk('#1F4FF0', {roughness: .22, emissive: '#001a6b', emissiveIntensity: .25}), cap = mk('#FF2E46', {roughness: .25}), capv = mk('#6A4CF0', {roughness: .25});
  const along = (y, r, m, dz = 0) => { const zc = HZ - .05 + dz, xc = HX - .05 + dz;
    add(tube([[-HX, y, zc], [-1.5, y + .06, zc + .01], [1.5, y - .05, zc], [xc - .4, y + .01, zc], [xc, y, zc]], r, m, 90), 2);
    add(tube([[xc, y, zc], [xc, y + .01, zc - .4], [xc, y - .04, 0], [xc, y + .02, -HZ + .3], [xc, y, -HZ]], r, m, 60), 2);
    const j = ball(r, m, 14); j.position.set(xc, y, zc); add(j, 2); };
  along(-2.95, .085, art); along(-3.2, .1, vein, -.02); along(-1.33, .042, art); along(-1.45, .05, vein, -.01);
  [[-1.25, art, .05, -2.95, -1.33], [-1.0, vein, .055, -3.2, -1.45], [1.55, art, .05, -2.95, -1.33], [1.8, vein, .055, -3.2, -1.45], [3.3, art, .045, -2.95, -1.33]].forEach(([x, m, r, a, b]) => add(tube([[x, a, HZ - .05], [x + .08, (a + b) / 2, HZ - .03], [x - .02, b, HZ - .04]], r, m, 20), 2));
  const tops = []; for (let x = -3.85; x < 3.85; x += .02) { const y = yJ(x, HZ); if (y > yJ(x - .05, HZ) && y >= yJ(x + .05, HZ) && y > -.72) tops.push(x); }
  tops.forEach(xp => { const yt = yJ(xp, HZ) - .07; add(tube([[xp - .06, -1.33, HZ - .02], [xp - .07, (yt - 1.33) / 2, HZ - .01], [xp - .03, yt, HZ]], .022, cap, 20, 6), 2); add(tube([[xp - .03, yt, HZ], [xp + .03, yt - .01, HZ], [xp + .07, (yt - 1.45) / 2, HZ - .01], [xp + .06, -1.45, HZ - .02]], .024, capv, 20, 6), 2); });
  anchors.push({l: 2, p: V3(tops[3] || 0, yJ(tops[3] || 0, HZ) - .12, HZ + .03), t: 'Mao mạch nhú bì'}, {l: 2, p: V3(-3.2, -2.93, HZ + .05), t: 'Động mạch'}, {l: 2, p: V3(-2.9, -3.2, HZ + .07), t: 'Tĩnh mạch'}, {l: 2, p: V3(-.9, -2.4, HZ), t: 'Bó collagen'});
  /* dây thần kinh */
  add(tube([[-HX, -2.35, HZ - .04], [-2.6, -2.25, HZ - .03], [-1.6, -2.4, HZ - .03], [-.6, -2.2, HZ - .03], [-.2, -1.7, HZ - .03], [-.35, -1.0, HZ - .03]], .03, mk('#FFC400', {emissive: '#6b4a00', emissiveIntensity: .2}), 50, 6), 2);
  anchors.push({l: 0, p: V3(2.9, -.06, HZ), t: 'Lớp sừng'}, {l: 1, p: V3(-3.0, -.35, HZ), t: 'Tế bào sừng'}, {l: 1, p: V3(-1.2, yJ(-1.2, HZ) + .06, HZ), t: 'Lớp đáy (tế bào sắc tố)'});
  return {group: grp, parts, anchors, faceMeshes, top};
}

/* ================= UI dữ liệu ================= */
const LAYERS = [
  {n: 'Lớp sừng', c: '#C99A62', t: '15–20 lớp tế bào chết dẹt (corneocyte) xếp như gạch, xen giữa là “vữa” lipid. Đây là hàng rào chống mất nước và cũng là cửa ải khó nhất với chất tan trong nước như vitamin C.', v: 'Cản đường vitamin C bôi ngoài, nhất là khi phân tử mang điện.'},
  {n: 'Biểu bì', c: '#E9B892', t: 'Chủ yếu là tế bào sừng (keratinocyte) sinh ra ở lớp đáy rồi đẩy dần lên: lớp đáy → lớp gai → lớp hạt → lớp sừng. Ở lớp đáy có tế bào sắc tố tạo melanin. Ranh giới với trung bì gợn sóng (mào biểu bì và nhú bì). Biểu bì không có mạch máu.', v: 'Nơi chứa nhiều vitamin C nhất. Tế bào sừng hút vitamin C rất mạnh, và đây là lớp hao vitamin C trước tiên khi gặp UV hay khói bụi.'},
  {n: 'Trung bì', c: '#E11D48', t: 'Ít tế bào, chủ yếu là bó collagen (~75% khối lượng khô) và elastin do nguyên bào sợi tạo ra. Phần trên (nhú bì) có mao mạch nuôi biểu bì; phần dưới (lưới) có bó collagen dày, nang lông, tuyến bã, tuyến mồ hôi, mạch máu và dây thần kinh.', v: 'Nơi vitamin C giúp tạo collagen. Vitamin C bôi ngoài đi qua biểu bì xuống được phần trên của lớp này.'},
  {n: 'Hạ bì', c: '#EAC56B', t: 'Lớp mỡ dưới da: các tế bào mỡ gom thành tiểu thùy, ngăn bởi vách xơ có mạch máu đi qua. Giữ nhiệt và đệm lót.', v: 'Không phải đích của vitamin C bôi ngoài.'}];

const DXD = [
  {k: 'aa', n: 'L-ascorbic acid', inci: 'Ascorbic acid · vitamin C nguyên chất', g: null, pass: .8, depth: [-.45, -1.6], cut: null, conv: 1, chips: [['ưa nước', '#DBEAFE', '#1E3A8A'], ['kém bền', '#FFE4E6', '#9F1239']],
    vao: 'Chỉ thấm tốt khi công thức có pH dưới 3,5. Từ biểu bì đi xuống được trung bì.', doi: 'Không cần chuyển hóa: đã là dạng hoạt động.', tac: 'Có dữ liệu cho cả ba tác dụng: hỗ trợ tạo collagen, chống oxy hóa khi gặp UV, làm chậm tạo melanin.', bc: 'Nhiều dữ liệu nhất, kể cả thử nghiệm trên người.'},
  {k: 'map', n: 'Magnesium ascorbyl phosphate (MAP)', inci: 'Vitamin C gắn nhóm phosphate, muối magie', g: 'P', gc: '#8B5CF6', pass: .35, depth: [-.25, -.7], cut: 'phosphatase', cutY: -.42, conv: .55, chips: [['ưa nước', '#DBEAFE', '#1E3A8A'], ['bền', '#DCFCE7', '#14532D'], ['pH gần trung tính', '#F3E8FF', '#581C87']],
    vao: 'Thí nghiệm trên da người (mẫu cắt mỏng) thấy kem MAP 10% vào được biểu bì và còn khoảng 1,6% sau 48 giờ.', doi: 'Enzym phosphatase trong da tách nhóm phosphate ra để thành vitamin C.', tac: 'Ức chế tạo melanin trong ống nghiệm và trên tế bào; kem 10% làm sáng vết sạm ở một số bệnh nhân (Kameyama 1996).', bc: 'Trong nghiên cứu Pinnell trên da heo, bôi MAP không làm tăng lượng L-ascorbic acid đo được trong da. Kết quả hai nghiên cứu chưa thống nhất.'},
  {k: 'sap', n: 'Sodium ascorbyl phosphate (SAP)', inci: 'Vitamin C gắn nhóm phosphate, muối natri', g: 'P', gc: '#A855F7', pass: .35, depth: [-.25, -.7], cut: 'phosphatase', cutY: -.42, conv: .55, chips: [['ưa nước', '#DBEAFE', '#1E3A8A'], ['bền', '#DCFCE7', '#14532D'], ['hay dùng cho da mụn', '#FEF3C7', '#78350F']],
    vao: 'Ưa nước như MAP, nên lớp sừng vẫn là rào cản. Chủ yếu tác động ở lớp trên của da.', doi: 'Cũng được phosphatase cắt thành vitamin C.', tac: 'Ở nồng độ 1%, SAP diệt mạnh vi khuẩn gây mụn trong ống nghiệm. Trên người, nó giảm oxy hóa bã nhờn do UVA. Lotion 5% cải thiện mụn rõ hơn giả dược trong thử nghiệm mù đôi, với mức kích ứng tương đương giả dược.', bc: 'Bằng chứng tốt nhất ở nhóm da mụn; dữ liệu về collagen và chống lão hóa ít hơn.'},
  {k: 'aa2g', n: 'Ascorbyl glucoside (AA2G)', inci: 'Vitamin C gắn một phân tử đường glucose', g: 'G', gc: '#16A34A', pass: .4, depth: [-.25, -.8], cut: 'α-glucosidase', cutY: -.5, conv: .9, slow: true, chips: [['ưa nước', '#DBEAFE', '#1E3A8A'], ['rất bền', '#DCFCE7', '#14532D'], ['pH sinh lý', '#F3E8FF', '#581C87']],
    vao: 'Dùng được ở pH trung tính, không cần môi trường acid mạnh.', doi: 'Enzym α-glucosidase cắt glucose ra, chậm và từ từ. Trong nghiên cứu năm 2021, da chuyển hoàn toàn AA2G thành vitamin C trước khi nó đi xuyên qua, và vẫn giữ lại một “kho” AA2G để chuyển dần.', tac: 'Nhờ kho dự trữ đó, tác dụng chống oxy hóa kéo dài hơn so với một serum L-ascorbic acid 15% trong cùng nghiên cứu (đo trên da ngoài cơ thể).', bc: 'Số liệu chủ yếu từ mẫu da trong phòng thí nghiệm; thử nghiệm lâm sàng còn ít.'},
  {k: 'ea', n: '3-O-ethyl ascorbic acid', inci: 'Vitamin C gắn nhóm ethyl ở vị trí số 3', g: 'Et', gc: '#0EA5E9', pass: .55, depth: [-.35, -1.0], cut: null, conv: 0, chips: [['ưa nước', '#DBEAFE', '#1E3A8A'], ['bền', '#DCFCE7', '#14532D'], ['ít mang điện ở pH da', '#E0F2FE', '#075985']],
    vao: 'pKa khoảng 7,7 (của L-ascorbic acid là 4,2), nên ở pH da phần lớn phân tử không mang điện. Trên da heo, nó thấm được hay không tùy dung môi (Iliopoulos 2019).', doi: 'Liên kết ether ở vị trí số 3 rất bền, nên thường được mô tả là tác động gần như ở dạng nguyên vẹn.', tac: 'Chủ yếu được dùng để làm sáng da; phần lớn dữ liệu là từ phòng thí nghiệm.', bc: 'Dữ liệu thấm da đã có, nhưng thử nghiệm trên người còn hạn chế.'},
  {k: 'atip', n: 'Ascorbyl tetraisopalmitate', inci: 'Tên khác: tetrahexyldecyl ascorbate (VC-IP), gắn 4 đuôi acid béo', g: 'tail4', gc: '#F97316', pass: .85, depth: [-.45, -1.4], cut: 'esterase', cutY: -.62, conv: .6, chips: [['ưa dầu', '#FFEDD5', '#7C2D12'], ['bền', '#DCFCE7', '#14532D'], ['thấm tốt', '#E0F2FE', '#075985']],
    vao: 'Ưa dầu nên hòa vào lớp lipid của lớp sừng và đi qua dễ hơn các dạng ưa nước.', doi: 'Enzym esterase trong tế bào cắt các đuôi acid béo để giải phóng vitamin C.', tac: 'VC-IP giải phóng vitamin C bên trong tế bào và làm giảm sạm da do tia UVB, kể cả trong thử nghiệm trên người (2006).', bc: 'Thấm tốt đã được chứng minh; mức chuyển thành vitamin C trong da người vẫn khác nhau giữa các nghiên cứu.'},
  {k: 'ap', n: 'Ascorbyl palmitate', inci: 'Vitamin C gắn 1 đuôi acid béo', g: 'tail1', gc: '#FB923C', pass: .6, depth: [-.15, -.45], cut: 'esterase', cutY: -.3, conv: .15, chips: [['ưa dầu một phần', '#FFEDD5', '#7C2D12'], ['bền vừa', '#FEF3C7', '#78350F']],
    vao: 'Có một đuôi acid béo nên dễ vào lớp sừng hơn L-ascorbic acid, nhưng đi không sâu.', doi: 'Về lý thuyết esterase cắt được, nhưng thực tế chuyển thành vitamin C kém.', tac: 'Chủ yếu đóng vai trò chất chống oxy hóa giữ cho công thức bền.', bc: 'Trong nghiên cứu Pinnell, bôi ascorbyl palmitate không làm tăng L-ascorbic acid trong da. Dữ liệu tác dụng trên da ít.'}];

const bul = t => { const a = String(t).split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter(Boolean); return a.length > 1 ? '<ul class="pts">' + a.map(x => `<li>${x}</li>`).join('') + '</ul>' : t; };
const FIT = {ok: ['Phù hợp', '#DCFCE7', '#14532D'], mid: ['Hỗ trợ, nên phối hợp', '#FEF3C7', '#78350F'], low: ['Ít tác dụng', '#FFE4E6', '#9F1239']};
const CONDS = [
  {k: 'pih', reach: 'Có. Melanin dư nằm ngay ở biểu bì, trong vùng vitamin C bôi ngoài đi tới.', n: 'Thâm nâu sau mụn', fit: 'ok', where: 'Melanin dư ở biểu bì, quanh lớp đáy', what: 'Vết phẳng màu nâu, nâu đậm còn lại sau khi nốt mụn lành (tăng sắc tố sau viêm, PIH). Ấn vào không mất màu.', why: 'Đây đúng là chỗ vitamin C bôi ngoài với tới dễ nhất và đúng cơ chế: làm chậm tyrosinase, giảm melanin mới. Vết thâm ở biểu bì thường mờ dần sau vài tháng nếu được chống nắng.', more: 'Kết hợp kem chống nắng hằng ngày; có thể thêm niacinamide, azelaic acid hoặc retinoid. Điều trị mụn để không sinh vết mới. Tránh nặn, cạy vì viêm thêm là thâm thêm.'},
  {k: 'pihd', reach: 'Không. Sắc tố đã nằm dưới màng đáy, sâu hơn vùng vitamin C tác động.', n: 'Thâm sâu (xám, xanh)', fit: 'low', where: 'Melanin rơi xuống trung bì, nằm trong đại thực bào', what: 'Vết thâm màu xám, xanh xám, ranh giới mờ, rất lâu phai. Hay gặp sau viêm nặng ở da sẫm màu.', why: 'Melanin đã nằm dưới màng đáy, trong đại thực bào ở trung bì. Ức chế tạo melanin mới (cách vitamin C hoạt động) không dọn được sắc tố cũ ở sâu.', more: 'Chống nắng giúp vết không đậm thêm. Các vết sâu, dai dẳng nên được bác sĩ da liễu đánh giá (có thể cần laser hoặc thời gian rất dài).'},
  {k: 'pie', reach: 'Một phần. Mao mạch giãn nằm ở nhú bì, sát giới hạn, nhưng màu đỏ do mạch máu chứ không do melanin nên vitamin C ít tác động.', n: 'Thâm đỏ sau mụn', fit: 'low', where: 'Mao mạch nhú bì giãn sau viêm', what: 'Vết hồng, đỏ hoặc tím, ấn vào thì nhạt đi (ban đỏ sau viêm, PIE). Hay gặp ở da sáng màu.', why: 'Màu đến từ mạch máu giãn, không phải melanin dư. Vitamin C có tác dụng chống viêm nhẹ nhưng bằng chứng riêng cho thâm đỏ còn ít.', more: 'Thường tự nhạt dần. Chống nắng, phục hồi hàng rào da; một số người dùng niacinamide hoặc azelaic acid. Vết kéo dài có thể cần laser mạch máu do bác sĩ thực hiện.'},
  {k: 'nam', reach: 'Phần nằm ở biểu bì: có. Phần melanin ở trung bì: không.', n: 'Nám (melasma)', fit: 'mid', where: 'Melanin tăng lan rộng ở biểu bì, có thể cả trung bì; mạch máu tăng', what: 'Mảng nâu đối xứng ở má, trán, môi trên. Nặng lên khi nắng, nóng, nội tiết thay đổi, dễ tái phát.', why: 'Thử nghiệm ngẫu nhiên mù đôi (Espinal-Perez 2004): kem vitamin C 5% cải thiện tốt ở 62,5% so với 93% của hydroquinone 4%, nhưng tác dụng phụ chỉ 6,2% so với 68,7%. Nên vitamin C hợp làm một phần của phác đồ hoặc duy trì, hơn là điều trị chính.', more: 'Chống nắng nghiêm ngặt, ưu tiên kem chống nắng có màu (oxide sắt) vì ánh sáng nhìn thấy cũng làm nám đậm. Phác đồ chính (hydroquinone, tranexamic acid, công thức phối hợp) nên do bác sĩ chỉ định. Tránh chà xát, kích ứng.'},
  {k: 'lentigo', reach: 'Có, nhưng sắc tố tập trung dày ở đầu các mào biểu bì nên chỉ nhạt bớt.', n: 'Đốm nâu do nắng, đồi mồi', fit: 'mid', where: 'Mào biểu bì kéo dài, lớp đáy tích nhiều melanin', what: 'Đốm nâu ranh giới rõ ở vùng hay phơi nắng (mặt, mu bàn tay), xuất hiện nhiều sau 30–40 tuổi.', why: 'Vitamin C giúp làm đều màu và phòng đốm mới vì chống oxy hóa và giảm melanin; đốm đã hình thành rõ thường chỉ nhạt bớt một phần.', more: 'Chống nắng; retinoid giúp thêm. Đốm cũ, rõ thường đáp ứng tốt hơn với laser hoặc áp lạnh do bác sĩ thực hiện. Đốm thay đổi hình dạng, màu, chảy máu cần khám ngay.'},
  {k: 'freckle', reach: 'Có. Melanin nằm ở lớp đáy biểu bì.', n: 'Tàn nhang', fit: 'mid', where: 'Lớp đáy tạo nhiều melanin hơn (số tế bào sắc tố bình thường)', what: 'Chấm nâu nhỏ rải rác, đậm lên vào mùa nắng, nhạt đi khi ít nắng. Có yếu tố di truyền.', why: 'Vitamin C có thể làm chấm nhạt bớt, nhưng chấm sẽ đậm lại nếu phơi nắng vì xu hướng tạo sắc tố là do gen.', more: 'Chống nắng là yếu tố quyết định. Tàn nhang lành tính, không bắt buộc điều trị.'},
  {k: 'dull', reach: 'Có. Toàn bộ nằm ở biểu bì.', n: 'Da xỉn, không đều màu', fit: 'ok', where: 'Melanin rải rác ở biểu bì, lớp sừng dày, oxy hóa do UV', what: 'Da thiếu sáng, màu loang nhẹ không thành vết rõ.', why: 'Đây là nhóm vitamin C hay được dùng nhất: chống oxy hóa, giảm melanin rải rác, cải thiện độ sáng trong nhiều thử nghiệm nhỏ.', more: 'Kem chống nắng; tẩy tế bào chết nhẹ (AHA) vào buổi tối khác; ngủ đủ, không hút thuốc.'},
  {k: 'aging', reach: 'Một phần. Vitamin C tới được phần trên trung bì (nhú bì); collagen sâu hơn ít nhận được.', n: 'Nếp nhăn nhỏ, lão hóa do nắng', fit: 'ok', where: 'Collagen trung bì bị cắt vụn, elastin thoái hóa (elastosis)', what: 'Nếp nhăn mảnh, da sần, kém đàn hồi ở vùng hay phơi nắng.', why: 'Vitamin C cần cho tạo collagen. Các thử nghiệm có đối chứng (10% trong 12 tuần; 5% trong 6 tháng) thấy giảm nếp nhăn mảnh, cải thiện kết cấu và mật độ sợi collagen. Nghiên cứu nhỏ, hiệu quả ở mức vừa.', more: 'Kết hợp tốt nhất: vitamin C buổi sáng + kem chống nắng, retinoid buổi tối. Nếp nhăn sâu, chảy xệ cần thủ thuật.'},
  {k: 'acne', reach: 'Một phần. Tới lớp trên quanh lỗ nang, không tới ổ viêm sâu.', n: 'Mụn viêm', fit: 'mid', where: 'Nang lông bít tắc, viêm quanh nang ở trung bì', what: 'Sẩn đỏ, mụn mủ quanh nang lông.', why: 'Sodium ascorbyl phosphate 5% cải thiện mụn rõ hơn giả dược trong thử nghiệm mù đôi, và giảm oxy hóa bã nhờn. Nhưng nó không thay được thuốc trị mụn chính.', more: 'Hoạt chất chính: benzoyl peroxide, retinoid (adapalene), BHA, hoặc thuốc theo bác sĩ. Đừng thoa benzoyl peroxide cùng lúc với vitamin C.'},
  {k: 'scar', reach: 'Không giải quyết được. Đây là mất mô collagen, không phải sắc tố.', n: 'Sẹo rỗ', fit: 'low', where: 'Mất mô collagen, bề mặt lõm xuống', what: 'Sẹo lõm hình đáy nhọn, đáy vuông hoặc gợn sóng sau mụn nặng.', why: 'Đây là mất cấu trúc, không phải sắc tố. Bôi vitamin C không làm đầy được chỗ lõm; nó chỉ hỗ trợ khi đi kèm thủ thuật (ví dụ lăn kim) trong một vài nghiên cứu nhỏ.', more: 'Cần thủ thuật tại cơ sở da liễu: lăn kim, laser, bóc tách đáy sẹo, chất làm đầy.'}];

const CW = 'https://commons.wikimedia.org/wiki/File:';
const IMGS = {
  pih: {src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/Postinflammatory_Hyperpigmentation_PIH.png/960px-Postinflammatory_Hyperpigmentation_PIH.png', page: 'Postinflammatory_Hyperpigmentation_PIH.png', by: 'AlyssaCVC', lic: 'CC0', note: 'Các chấm nâu, tím nâu rải rác trên má và cằm là thâm sau mụn. Ảnh có cả vết hơi đỏ (thâm đỏ) lẫn vết nâu.'},
  pie: {src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/Postinflammatory_Hyperpigmentation_PIH.png/960px-Postinflammatory_Hyperpigmentation_PIH.png', page: 'Postinflammatory_Hyperpigmentation_PIH.png', by: 'AlyssaCVC', lic: 'CC0', note: 'Chưa có ảnh mở riêng cho thâm đỏ. Trong ảnh này, các vết hồng đỏ (nhất là trên má) là kiểu thâm đỏ; các vết nâu là thâm nâu.'},
  nam: {src: 'https://upload.wikimedia.org/wikipedia/commons/e/e4/0501_Melasma.jpg', page: '0501_Melasma.jpg', by: 'Dr. Gandikota Raghurama Rao', lic: 'CC BY 4.0', note: 'Mảng nâu loang, đối xứng ở trán, má, sống mũi.'},
  lentigo: {src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/86/Lentigo_s%C3%A9nile.jpg/960px-Lentigo_s%C3%A9nile.jpg', page: 'Lentigo_s%C3%A9nile.jpg', by: 'Alain Gérard', lic: 'CC BY-SA 4.0', note: 'Đốm nâu ranh giới rõ trên mu bàn tay, vùng hay phơi nắng.'},
  freckle: {src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/FrecklesAfterSummertime.jpg/960px-FrecklesAfterSummertime.jpg', page: 'FrecklesAfterSummertime.jpg', by: 'Drymartini38', lic: 'CC BY-SA 4.0', note: 'Chấm nâu nhỏ, đậm lên sau mùa hè.'},
  acne: {src: 'https://upload.wikimedia.org/wikipedia/commons/f/f4/0601_Acne_Vulgaris.jpg', page: '0601_Acne_Vulgaris.jpg', by: 'Dr. Gandikota Raghurama Rao', lic: 'CC BY 4.0', note: 'Sẩn đỏ và mụn mủ nhỏ quanh nang lông ở má.'},
  scar: {src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/86/Acne_vulgaris%2C_eingesunkene_Narben%2C_%C2%A9WIKIDERM.jpg/960px-Acne_vulgaris%2C_eingesunkene_Narben%2C_%C2%A9WIKIDERM.jpg', page: 'Acne_vulgaris,_eingesunkene_Narben,_%C2%A9WIKIDERM.jpg', by: 'Dr. Thomas Brinkmeier', lic: 'CC BY 4.0', note: 'Sẹo lõm sau mụn: bề mặt có nhiều hố, rãnh nhỏ; một số còn hồng.'}};
const photo = k => { const m = IMGS[k]; if (!m) return '<div class="ph none">Chưa tìm được ảnh thật có giấy phép mở đủ rõ cho tình trạng này.</div>';
  return `<figure class="ph"><img src="${m.src}" alt="Ảnh thật: ${CONDS.find(c => c.k === k).n}" loading="lazy"><figcaption>${m.note}<br><small>Ảnh: ${m.by} · ${m.lic} · <a href="${CW}${m.page}" target="_blank" rel="noopener">Wikimedia Commons</a></small></figcaption></figure>`; };
/* ================= 1. PHÂN TỬ ================= */
const ATOMS = {O1: ['O', 0, 1.15, 0], C1: ['C', -1.09, .36, 0], C2: ['C', -.68, -.93, 0], C3: ['C', .68, -.93, 0], C4: ['C', 1.09, .36, 0], Oc: ['O', -2.27, .74, 0], O2: ['O', -1.45, -2.0, 0], H2: ['H', -2.38, -1.85, .1], O3: ['O', 1.45, -2.0, 0], H3: ['H', 1.15, -2.92, .1], H4: ['H', 1.28, .62, -1.02],
  C5: ['C', 2.45, .32, .62], H5: ['H', 2.42, .25, 1.72], O5: ['O', 3.15, 1.52, .32], H5o: ['H', 3.95, 1.48, .85], C6: ['C', 3.28, -.88, .1], H6a: ['H', 3.12, -1.0, -.98], H6b: ['H', 2.95, -1.78, .6], O6: ['O', 4.66, -.72, .3], H6o: ['H', 5.02, -1.52, 0]};
const BONDS = [['O1', 'C1'], ['C1', 'C2'], ['C2', 'C3', 'd23'], ['C3', 'C4'], ['C4', 'O1'], ['C1', 'Oc', 2], ['C2', 'O2', 'd2'], ['O2', 'H2'], ['C3', 'O3', 'd3'], ['O3', 'H3'], ['C4', 'H4'], ['C4', 'C5'], ['C5', 'H5'], ['C5', 'O5'], ['O5', 'H5o'], ['C5', 'C6'], ['C6', 'H6a'], ['C6', 'H6b'], ['C6', 'O6'], ['O6', 'H6o']];
const MOLS = [
  {n: 'Ascorbic acid', f: 'AscH₂ · C₆H₈O₆', h: ['H2', 'H3'], dbl: {d23: 2, d2: 1, d3: 1}, ch: '', t: '<b>Dạng acid (AscH₂).</b> Vòng 5 cạnh (vòng lacton) mang hai nhóm –OH gắn vào liên kết đôi C=C: nhóm <b>enediol</b>. Đây là “bộ phận” cho đi electron. Có 4 nhóm –OH nên phân tử rất ưa nước, tan tốt trong nước nhưng khó qua lớp sừng nhiều lipid.'},
  {n: 'Ascorbate', f: 'AscH⁻ · ở pH > 4,2', h: ['H2'], dbl: {d23: 2, d2: 1, d3: 1}, ch: 'O3', t: '<b>Mất một proton (H⁺) ở –OH số 3.</b> pKa của nhóm này khoảng 4,2: ở pH sinh lý (~7) gần như toàn bộ vitamin C ở dạng ion mang điện âm. Đây là lý do serum L-ascorbic acid phải để pH thấp mới thấm qua lớp sừng.'},
  {n: 'Gốc ascorbyl', f: 'Asc•⁻ · sau khi cho 1 electron', h: [], dbl: {d23: 2, d2: 1, d3: 1}, ch: 'O3', rad: true, t: '<b>Cho đi 1 electron (cùng 1 H)</b> để trung hòa một gốc tự do. Gốc ascorbyl tạo thành khá “hiền”: electron lẻ được chia đều trên vòng nên nó ít phản ứng, không gây hại tiếp. Đó là điều làm vitamin C thành chất chống oxy hóa tốt.'},
  {n: 'Dehydroascorbic acid', f: 'DHA · C₆H₆O₆', h: [], dbl: {d23: 1, d2: 2, d3: 2}, ch: '', t: '<b>Cho tiếp electron thứ hai</b> → dehydroascorbic acid (DHA): hai –OH thành hai nhóm C=O. Trong tế bào, DHA có thể được khử ngược về vitamin C. Nhưng trong chai serum không có hệ thống đó: DHA tiếp tục bị thủy phân, phân hủy, sinh sản phẩm màu vàng nâu. Đây chính là quá trình làm serum “hỏng”.'}];

new View('v-mol', v => {
  const col = {C: '#3E3A45', O: '#E23B3F', H: '#8FA3C0'}, rad = {C: .34, O: .31, H: .2};
  const am = {}, bm = [];
  for (const k in ATOMS) { const [e, x, y, z] = ATOMS[k]; const m = ball(rad[e], M(col[e], {roughness: .25, metalness: .05}), 28); m.position.set(x, y, z); v.root.add(m); am[k] = m; }
  const bmat = M('#8D857C', {roughness: .35});
  const cyl = (a, b, off) => { const pa = am[a].position.clone().add(off), pb = am[b].position.clone().add(off), L = pa.distanceTo(pb);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, L, 12), bmat); c.position.copy(pa).add(pb).multiplyScalar(.5); c.quaternion.setFromUnitVectors(V3(0, 1, 0), pb.clone().sub(pa).normalize()); v.root.add(c); return c; };
  BONDS.forEach(([a, b, d]) => { const dir = am[b].position.clone().sub(am[a].position).normalize(), perp = V3(0, 0, 1).cross(dir).normalize().multiplyScalar(.12);
    const one = cyl(a, b, V3()), two = [cyl(a, b, perp), cyl(a, b, perp.clone().negate())]; bm.push({a, b, d, one, two}); });
  const minus = textSprite('−', '#fff', .55, '#2563EB'), dot = textSprite('•', '#1C1206', .55, '#FCD34D'); v.root.add(minus, dot);
  const ros = new THREE.Group(); const rm = M('#EF4444', {emissive: '#7f1d1d', emissiveIntensity: .6, flatShading: true});
  const o1 = new THREE.Mesh(new THREE.OctahedronGeometry(.32), rm), o2 = o1.clone(); o2.rotation.set(.8, .8, 0); ros.add(o1, o2, glow('#ff5555', 1.6, .6)); ros.position.set(6.3, -2.4, .6); v.root.add(ros);
  const el = ball(.12, M('#60A5FA', {emissive: '#2563EB', emissiveIntensity: 1.2})); el.add(glow('#93C5FD', .9, .9)); v.root.add(el);
  let st = 0, tr = 1, auto = true, autoT = 0, leaving = null;
  const apply = () => { const s = MOLS[st]; ['H2', 'H3'].forEach(h => am[h].visible = s.h.includes(h) || (leaving && leaving.h === h && tr < 1));
    bm.forEach(b => { const n = b.d === 2 ? 2 : b.d ? s.dbl[b.d] : 1; b.one.visible = n === 1; b.two.forEach(c => c.visible = n === 2);
      if (b.b === 'H2' || b.b === 'H3') { b.one.visible = am[b.b].visible && !(leaving && leaving.h === b.b); } });
    minus.visible = !!s.ch; if (s.ch) minus.position.copy(am[s.ch].position).add(V3(.55, -.45, .35)); dot.visible = !!s.rad; dot.position.set(0, -1.55, .55); };
  v.setMol = (i, user) => { if (user) auto = false; const prev = st; st = i; leaving = null;
    const lost = MOLS[prev].h.filter(h => !MOLS[i].h.includes(h)); if (lost.length && !REDUCE) { leaving = {h: lost[0], from: am[lost[0]].position.clone()}; tr = 0; } else tr = 1;
    apply(); $$('#molBtns .btn').forEach((b, k) => b.classList.toggle('on', k === i)); $('#molTxt').innerHTML = bul(MOLS[i].t); v.dirty = true; };
  v.update = (dt, t) => {
    if (auto) { autoT += dt; if (autoT > 4.2) { autoT = 0; v.setMol((st + 1) % 4); } }
    ros.rotation.y += dt * 1.2; ros.rotation.x += dt * .7;
    if (leaving && tr < 1) { tr = Math.min(1, tr + dt * .7); const a = leaving.from, k = tr * tr; am[leaving.h].position.lerpVectors(a, ros.position, k);
      el.visible = true; el.position.lerpVectors(am.C2.position.clone().lerp(am.C3.position, .5), ros.position, Math.min(1, tr * 1.25)); ros.scale.setScalar(1 - k * .9);
      if (tr >= 1) { am[leaving.h].position.set(...ATOMS[leaving.h].slice(1)); leaving = null; apply(); } }
    else { el.visible = false; ros.scale.setScalar(Math.min(1, ros.scale.x + dt * .8)); }
  };
  v.overlay = (x) => { const s = MOLS[st]; corner(x, v, [s.n, s.f], {dark: true});
    tag(x, v, V3(-.4, .25, 0), 'vòng lacton', {edge: 'left', dy: -60}); tag(x, v, V3(0, -.93, 0), st === 3 ? 'hai nhóm C=O' : 'nhóm enediol: nơi cho electron', {edge: 'left', dy: 90});
    tag(x, v, ros.position.clone(), 'gốc tự do (cần 1 electron)', {edge: 'right', dy: 40}); tag(x, v, V3(3.8, -.4, .3), 'chuỗi bên 2 carbon', {edge: 'right', dy: -80}); };
  v.setMol(0); v.molAuto = () => { auto = true; autoT = 0; };
  $('#molBtns').onclick = e => { const b = e.target.closest('[data-i]'); if (b) v.setMol(+b.dataset.i, true); };
}, {cam: [1.2, 1.6, 17], center: [1.9, -.5, 0], fov: 32, sway: .5, refAspect: 1.3});

/* ================= HERO ================= */
new View('v-hero', v => {
  const s = makeSkin(); v.root.add(s.group);
  const glass = new THREE.MeshStandardMaterial({color: '#FFFFFF', transparent: true, opacity: .32, roughness: .05});
  const dr = new THREE.Group(); const lp = []; [[.02, 0], [.06, .18], [.11, .5], [.11, 1.4], [.0, 1.4]].forEach(([r, y]) => lp.push(new THREE.Vector2(r, y)));
  dr.add(new THREE.Mesh(new THREE.LatheGeometry(lp, 24), glass)); const bulb = ball(.2, M('#2A1D0E', {roughness: .6})); bulb.scale.set(1, 1.5, 1); bulb.position.y = 1.65; dr.add(bulb);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(.085, .05, .6, 18), M('#F5A524', {transparent: true, opacity: .85, roughness: .1})); liq.position.y = .45; dr.add(liq);
  const DX = .7, DZ = 2.05; dr.position.set(DX, 1.05, DZ); v.root.add(dr);
  const drop = ball(.11, M('#F59E0B', {emissive: '#9a4a00', emissiveIntensity: .45, roughness: .1})); v.root.add(drop);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.1, .16, 32), new THREE.MeshBasicMaterial({color: '#FCD34D', transparent: true, side: THREE.DoubleSide})); ring.rotation.x = -Math.PI / 2; ring.position.set(DX, .01, DZ); v.root.add(ring);
  const dots = []; for (let i = 0; i < 16; i++) { const d = ball(.055, M('#F59E0B', {emissive: '#b45309', emissiveIntensity: .6, roughness: .2}), 12); d.userData = {x: DX + rnd(-.55, .55), d: rnd(-.25, -1.5), z: FZ}; v.root.add(d); dots.push(d); }
  v.update = (dt, t) => { const k = (t % 3.4) / 3.4;
    drop.visible = k < .45; drop.position.set(DX, 1.02 - Math.pow(Math.min(1, k / .45), 2) * 1.0, DZ); drop.scale.set(1, 1 + k * .6, 1);
    ring.visible = k > .45 && k < .7; ring.scale.setScalar(1 + (k - .45) * 14); ring.material.opacity = Math.max(0, 1 - (k - .45) * 4);
    dots.forEach((d, i) => { const q = clamp((k - .5 - i * .008) / .45, 0, 1); d.visible = q > 0 && q < 1; const u = d.userData; d.position.set(u.x, -.02 + (u.d + .02) * (1 - Math.pow(1 - q, 2)), u.z); d.scale.setScalar(1 - q * .4); });
  };
  v.overlay = x => { tag(x, v, V3(-3.6, -.06, HZ), 'lớp sừng', {dark: true, dx: -10, dy: -36}); tag(x, v, V3(-3.4, -.5, HZ), 'biểu bì', {dark: true, dx: -26, dy: 18}); tag(x, v, V3(-3.4, -2.2, HZ), 'trung bì', {dark: true, dx: -26, dy: 0}); tag(x, v, V3(-3.4, -3.9, HZ), 'hạ bì (mỡ)', {dark: true, dx: -26, dy: 0}); };
}, {cam: [6.4, 4.8, 13.8], center: [0, -1.5, 0], fov: 30, yaw: -.38, sway: .32, refAspect: 1.1});

/* ================= 2. CẤU TRÚC DA ================= */
new View('v-skin', v => {
  const s = makeSkin({own: true}); v.root.add(s.group); const A = skinAssets();
  const washes = [];
  for (const k in FACES) { const f = FACES[k], a = A.faces[k], cv = mkCanvas(a.cw >> 1, a.ch >> 1), tex = canvasTex(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(f.len, -BOT), new THREE.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false}));
    m.rotation.y = f.rotY; m.position.set(f.c[0] + f.n[0] * .005, f.c[1], f.c[2] + f.n[2] * .005); v.root.add(m); washes.push({cv, tex, a}); }
  const topW = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({color: '#FBFAF7', transparent: true, opacity: .6, depthWrite: false})); topW.rotation.x = -Math.PI / 2; topW.position.y = .006; v.root.add(topW);
  let sel = 0;
  v.setLayer = i => { sel = i; washes.forEach(({cv, tex, a}) => { const g = cv.getContext('2d'); g.setTransform(.5, 0, 0, .5, 0, 0); g.clearRect(0, 0, a.cw, a.ch);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, a.cw, a.ch); g.globalCompositeOperation = 'destination-out'; g.fill(a.paths[i]); g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#EA7A0C'; g.lineWidth = 7; g.stroke(a.paths[i]); tex.needsUpdate = true; });
    topW.visible = i !== 0;
    s.parts.forEach(p => { const on = p.layer === i || p.layer < 0; p.obj.material.transparent = !on; p.obj.material.opacity = on ? 1 : .16; p.obj.material.depthWrite = on; });
    const d = LAYERS[i]; $('#lInfo').innerHTML = `<span class="tag" style="background:${d.c}22;color:${d.c === '#E11D48' ? '#9F1239' : '#7C2D12'}">${d.n}</span>${bul(d.t)}<p><b>Với vitamin C:</b> ${d.v}</p>`;
    $$('#lBtns .btn').forEach((b, k) => b.classList.toggle('on', k === i)); v.dirty = true; };
  const rc = new THREE.Raycaster();
  v.onPick = (nx, ny) => { rc.setFromCamera({x: nx, y: ny}, v.camera); const h = rc.intersectObjects(s.faceMeshes, false)[0]; if (!h) return; const p = v.root.worldToLocal(h.point.clone()); v.setLayer(h.object === s.top ? 0 : layerAt(p.x, p.y, p.z)); };
  v.overlay = x => { s.anchors.filter(a => a.l === sel).forEach(a => tag(x, v, a.p, a.t)); };
  $('#lBtns').innerHTML = LAYERS.map((d, i) => `<button class="btn" data-i="${i}">${d.n}</button>`).join('');
  $('#lBtns').onclick = e => { const b = e.target.closest('[data-i]'); if (b) v.setLayer(+b.dataset.i); };
  v.setLayer(1);
}, {cam: [6.8, 5.3, 14], center: [0, -2.0, 0], fov: 30, yaw: -.42, sway: .22, refAspect: 1.15});

/* ================= 3. pH & LỚP SỪNG ================= */
const frac = p => 1 / (1 + Math.pow(10, p - 4.2));
new View('v-ph', v => {
  seed = 31; const r = v.root;
  const serum = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.3, 3.2), new THREE.MeshStandardMaterial({color: '#FDE68A', transparent: true, opacity: .14, depthWrite: false, roughness: .1})); serum.position.y = 1.65; r.add(serum);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(8.4, .95, 3.2), new THREE.MeshStandardMaterial({color: '#FFE38A', transparent: true, opacity: .3, depthWrite: false})); lip.position.y = .48; r.add(lip);
  const hexG = new THREE.CylinderGeometry(.6, .6, .1, 6); const plates = [];
  for (let l = 0; l < 5; l++) for (let x = -4.2 + (l % 2) * .55; x < 4.3; x += 1.1) for (let z = -1.2 + (l % 2) * .4; z < 1.4; z += 1.05) plates.push([x + sr(-.04, .04), .1 + l * .18, z]);
  const pm = new THREE.InstancedMesh(hexG, new THREE.MeshStandardMaterial({color: '#F2C27A', roughness: .5, transparent: true, opacity: .85, depthWrite: false}), plates.length); const mt = new THREE.Matrix4(), q = new THREE.Quaternion();
  plates.forEach((p, i) => { q.setFromEuler(new THREE.Euler(sr(-.05, .05), sr(0, 1), sr(-.05, .05))); mt.compose(V3(...p), q, V3(1, 1, 1)); pm.setMatrixAt(i, mt); pm.setColorAt(i, new THREE.Color().setHSL(.1, .75, sr(.66, .74))); }); r.add(pm);
  const gran = []; for (let x = -3.8; x < 4; x += .82) for (let z = -1.1; z < 1.3; z += .8) gran.push([x + sr(-.1, .1), -.22, z]);
  const gm = new THREE.InstancedMesh(new THREE.SphereGeometry(.42, 20, 14), M('#FF9F6E', {roughness: .45}), gran.length);
  gran.forEach((p, i) => { mt.compose(V3(...p), q.identity(), V3(1, .38, 1)); gm.setMatrixAt(i, mt); }); r.add(gm);
  const spin = []; for (let y = -.85; y > -2.1; y -= .62) for (let x = -3.9 + (Math.round(-y * 3) % 2) * .35; x < 4; x += .76) for (let z = -1.1; z < 1.3; z += .76) spin.push([x + sr(-.08, .08), y + sr(-.05, .05), z]);
  const sm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.37, 1), M('#FFB98C', {roughness: .5, flatShading: true}), spin.length);
  spin.forEach((p, i) => { q.setFromEuler(new THREE.Euler(sr(0, 3), sr(0, 3), 0)); mt.compose(V3(...p), q, V3(1, .9, 1)); sm.setMatrixAt(i, mt); }); r.add(sm);
  const nm = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 12, 9), M('#B23A7E'), spin.length); spin.forEach((p, i) => { mt.compose(V3(p[0], p[1], p[2] + .3), q.identity(), V3(1, 1, 1)); nm.setMatrixAt(i, mt); }); r.add(nm);
  const neuM = M('#F59E0B', {emissive: '#b45309', emissiveIntensity: .35, roughness: .15}), chM = M('#FBBF24', {emissive: '#92400e', emissiveIntensity: .2, roughness: .2});
  const P = []; let pH = 3, passed = 0, total = 0;
  for (let i = 0; i < 44; i++) { const g = new THREE.Group(); const b = ball(.13, neuM, 16); const m = textSprite('−', '#fff', .24, '#2563EB'); m.position.set(.12, .12, .12); g.add(b, m); r.add(g); P.push({g, b, m}); }
  const spawn = (p, first) => { p.x = rnd(-3.8, 3.8); p.z = rnd(-.6, 1.4); p.y = first ? rnd(1.1, 2.3) : rnd(1.9, 2.3); p.vy = rnd(.5, .9); p.neutral = Math.random() < frac(pH); p.st = 0; p.depth = rnd(-.3, -1.8); p.ph = rnd(0, 6);
    p.b.material = p.neutral ? neuM : chM; p.m.visible = !p.neutral; p.g.scale.setScalar(1); };
  P.forEach(p => spawn(p, true));
  v.setPH = val => { pH = val; passed = total = 0; P.forEach(p => spawn(p, true)); v.dirty = true; };
  v.update = (dt) => { P.forEach(p => {
      if (p.st === 0) { p.y -= p.vy * dt; if (p.y < .98) { total++; if (p.neutral) p.st = 1; else { p.st = 2; p.vy = -rnd(.6, .9); } } }
      else if (p.st === 1) { p.y -= .42 * dt; if (p.y > 0) p.x += Math.sin(p.y * 17 + p.ph) * dt * .9; if (p.y < p.depth) { passed++; p.st = 3; p.t = 0; } }
      else if (p.st === 2) { p.y -= p.vy * dt; p.vy += .9 * dt; if (p.vy > 0 && p.y < 1.1) { p.st = 4; p.t = 0; } }
      else { p.t += dt; p.g.scale.setScalar(Math.max(.01, 1 - p.t)); if (p.t > 1) spawn(p); }
      p.g.position.set(p.x, p.y, p.z); }); };
  v.overlay = x => { const f = frac(pH); corner(x, v, [`pH ${pH.toFixed(1).replace('.', ',')}`, `${Math.round(f * 100)}% không mang điện`, total ? `vào da: ${passed}/${total} phân tử chạm lớp sừng` : '…'], {dark: true, right: true});
    tag(x, v, V3(-3.9, 1.9, 1.6), 'serum', {dark: true, dx: -20, dy: -30}); tag(x, v, V3(-3.9, .5, 1.6), 'lớp sừng: “gạch” tế bào chết + “vữa” lipid', {dark: true, dx: -20, dy: -50}); tag(x, v, V3(3.7, -.25, 1.3), 'lớp hạt', {dark: true, dx: 20, dy: 26}); tag(x, v, V3(3.5, -1.3, 1.4), 'lớp gai (tế bào sống)', {dark: true, dx: -30, dy: 34}); };
  const phs = [[3.0, 'pH 3,0'], [3.5, 'pH 3,5'], [4.2, 'pH 4,2'], [5.5, 'pH 5,5'], [7.0, 'pH 7 (trung tính)']];
  $('#phBtns').innerHTML = phs.map(([val, t]) => `<button class="btn" data-v="${val}">${t}</button>`).join('');
  const setUI = val => { $$('#phBtns .btn').forEach(b => b.classList.toggle('on', +b.dataset.v === val)); const f = frac(val);
    $('#phStat').innerHTML = `<div><b>${Math.round(f * 100)}%</b>không mang điện</div><div><b>${Math.round((1 - f) * 100)}%</b>mang điện âm</div><div><b>${val <= 3.5 ? 'Thấm tốt' : val <= 4.2 ? 'Một nửa bị chặn' : 'Hầu như bị chặn'}</b>qua lớp sừng</div>`; v.setPH(val); };
  $('#phBtns').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setUI(+b.dataset.v); }; setUI(3.0);
}, {cam: [0, 3.5, 10.4], center: [0, .35, 0], fov: 30, sway: .2, yaw: .15, refAspect: 1.7, yawLim: .7, zoom: 1.25});

/* ================= 4. HAI ĐƯỜNG VÀO DA ================= */
new View('v-route', v => {
  const s = makeSkin(); v.root.add(s.group);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(.025, -BOT + .5), new THREE.MeshBasicMaterial({color: '#1C1206', transparent: true, opacity: .5})); wall.position.set(0, (BOT + .5) / 2, FZ + .02); v.root.add(wall);
  const top = [], blood = [];
  const om = M('#F59E0B', {emissive: '#c2410c', emissiveIntensity: .55, roughness: .2});
  for (let i = 0; i < 26; i++) { const b = ball(.06, om, 12); v.root.add(b); top.push({b, t: Math.random()}); }
  for (let i = 0; i < 22; i++) { const b = ball(.06, om, 12); v.root.add(b); blood.push({b, t: Math.random()}); }
  const resetT = p => { p.x = rnd(-3.7, -.3); p.d = Math.random() < .75 ? rnd(-.2, yJ(p.x, HZ)) : rnd(-.9, -1.9); };
  const resetB = p => { p.x = rnd(.4, 3.8); p.y0 = Math.random() < .5 ? -1.38 : -2.95; p.cap = rnd(-.35, -1.0) - (p.y0 < -2 ? .25 : 0); };
  top.forEach(resetT); blood.forEach(resetB);
  v.update = dt => { top.forEach(p => { p.t += dt * .32; if (p.t > 1) { p.t = 0; resetT(p); } const k = 1 - Math.pow(1 - p.t, 2); p.b.position.set(p.x, .35 + (p.d - .35) * k, FZ); p.b.scale.setScalar(p.t > .85 ? (1 - p.t) / .15 : 1); });
    blood.forEach(p => { p.t += dt * .28; if (p.t > 1) { p.t = 0; resetB(p); } const k = 1 - Math.pow(1 - p.t, 3); p.b.position.set(p.x + Math.sin(p.t * 9) * .05, p.y0 + (p.cap - p.y0) * k, FZ); p.b.scale.setScalar(p.t > .85 ? (1 - p.t) / .15 : 1); }); };
  v.overlay = x => { tag(x, v, V3(-2.2, .4, FZ), 'Bôi ngoài'); tag(x, v, V3(2.2, -2.95, FZ), 'Uống → máu'); tag(x, v, V3(2.9, -.55, FZ), 'Trần bão hòa');
    corner(x, v, ['Hai đường vào da', 'trái: bôi ngoài, nhiều nhất ở biểu bì', 'phải: từ máu, dừng khi máu bão hòa']); };
}, {cam: [2.6, 2.4, 13.4], center: [0, -2.0, 0], fov: 30, yaw: -.12, sway: .14, refAspect: 1.45, yawLim: .6});

/* ================= 5. COLLAGEN ================= */
const helixView = (id, C0) => new View(id, v => {
  const cols = ['#FB7185', '#FBBF24', '#A78BFA'], NT = 2.1, L = 6, N = 21; let hasC = C0, blend = C0 ? 1 : 0, fe = C0 ? 1 : 0;
  const grp = new THREE.Group(); v.root.add(grp);
  const cen = (k, s, t) => { const a = 6.283 * NT * s + k * 2.094, r = .32 + (1 - blend) * (.55 + .35 * Math.sin(s * 9 + k * 2 + t * 1.3));
    return V3(-L / 2 + L * s, Math.cos(a) * r + (1 - blend) * .3 * Math.sin(s * 13 + k * 3 + t * 2), Math.sin(a) * r); };
  const chains = cols.map(c => { const m = new THREE.Mesh(new THREE.BufferGeometry(), M(c, {roughness: .35})); grp.add(m); return m; });
  const resM = cols.map(c => { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 12, 9), M(c, {roughness: .3}), N); grp.add(im); return im; });
  const ohM = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 12, 9), M('#F59E0B', {emissive: '#c2410c', emissiveIntensity: .6, roughness: .2}), 3 * N); grp.add(ohM);
  const oh = cols.map(() => new Array(N).fill(C0 ? 1 : 0));
  const enz = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 1), new THREE.MeshStandardMaterial({color: '#8B5CF6', transparent: true, opacity: .45, roughness: .2, flatShading: true, depthWrite: false}));
  const fe2 = ball(.13, M('#22C55E', {emissive: '#16a34a', emissiveIntensity: .8})); enz.add(fe2); const feG = glow('#4ade80', .7, .8); enz.add(feG); v.root.add(enz);
  const vc = ball(.1, M('#F59E0B', {emissive: '#d97706', emissiveIntensity: .7})); vc.add(glow('#fbbf24', .6, .7)); v.root.add(vc);
  let es = 0; const mt = new THREE.Matrix4();
  const regen = t => chains.forEach((m, k) => { const pts = []; for (let i = 0; i <= 120; i++) pts.push(cen(k, i / 120, t)); m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, .075, 8); });
  regen(0); let stale = false;
  v.setK = val => { hasC = val; v.dirty = true; if (REDUCE) { blend = val ? 1 : 0; oh.forEach(a => a.fill(val ? 1 : 0)); regen(0); } };
  v.update = (dt, t) => {
    const tb = hasC ? 1 : 0, ob = blend; blend += (tb - blend) * Math.min(1, dt * 1.6); if (Math.abs(blend - tb) < .002) blend = tb;
    if (blend < 1 || ob !== blend) { regen(t); stale = true; } else if (stale) { regen(t); stale = false; }
    grp.rotation.x = hasC ? t * .35 : grp.rotation.x;
    fe += ((hasC ? 1 : 0) - fe) * Math.min(1, dt * 2); fe2.material = M(fe > .5 ? '#22C55E' : '#DC2626', {emissive: fe > .5 ? '#16a34a' : '#991b1b', emissiveIntensity: .8}); feG.material.color.set(fe > .5 ? '#4ade80' : '#f87171');
    if (hasC) es = (es + dt * .14) % 1; else es += (.5 - es) * Math.min(1, dt);
    const ep = cen(0, es, t).applyAxisAngle(V3(1, 0, 0), grp.rotation.x); enz.position.set(ep.x, ep.y + .55, ep.z); enz.rotation.y += dt * (hasC ? 1.5 : .2);
    vc.visible = hasC; vc.position.set(ep.x + Math.cos(t * 3) * .7, ep.y + .55 + Math.sin(t * 3) * .5, ep.z + Math.sin(t * 3) * .4);
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) {
      const s = (i + .5) / N, p = cen(k, s, t), gly = i % 3 === 0; mt.makeScale(gly ? .6 : 1, gly ? .6 : 1, gly ? .6 : 1); mt.setPosition(p); resM[k].setMatrixAt(i, mt);
      if (i % 3 === 2) { if (hasC && k === 0 && s < es) oh[k][i] = Math.min(1, oh[k][i] + dt * 3); else if (hasC) oh[k][i] = Math.min(1, oh[k][i] + dt * .8); else oh[k][i] = Math.max(0, oh[k][i] - dt * .9); }
      const out = V3(0, p.y, p.z).normalize().multiplyScalar(.2); const sc = i % 3 === 2 ? oh[k][i] : 0; mt.makeScale(sc + .001, sc + .001, sc + .001); mt.setPosition(p.clone().add(out)); ohM.setMatrixAt(k * N + i, mt); }
    resM.forEach(m => m.instanceMatrix.needsUpdate = true); ohM.instanceMatrix.needsUpdate = true;
  };
  v.overlay = x => { corner(x, v, [hasC ? 'Fe²⁺ (xanh lá) hoạt động' : 'Fe³⁺ (đỏ): enzym kẹt', hasC ? 'chuỗi đủ –OH (chấm cam)' : 'chuỗi thiếu –OH, xoắn lỏng'], {});
    tag(x, v, enz.position.clone(), 'enzym prolyl hydroxylase', {edge: 'right', dy: -50}); };
}, {cam: [0, 1.6, 8.6], center: [0, 0, 0], fov: 30, sway: .3, yaw: .25, refAspect: 1.35});
helixView('v-helix-yes', true); helixView('v-helix-no', false);

/* ================= 6. UV ================= */
const uvView = (id, C0) => new View(id, v => {
  const s = makeSkin(); v.root.add(s.group); let uC = C0;
  const sun = ball(.45, new THREE.MeshBasicMaterial({color: '#F59E0B'})); sun.add(glow('#FBBF24', 2.2, .55)); sun.position.set(-3.6, 2.6, HZ + .6); v.root.add(sun);
  const rays = [], R_ = [], C_ = [];
  const rm = new THREE.MeshBasicMaterial({color: '#A855F7', transparent: true, opacity: .55});
  for (let i = 0; i < 7; i++) { const end = V3(-2.3 + i * .75, -.35 - (i % 3) * .22, FZ); const st = sun.position.clone(); const L = st.distanceTo(end);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, L, 6), rm); c.position.copy(st).add(end).multiplyScalar(.5); c.quaternion.setFromUnitVectors(V3(0, 1, 0), end.clone().sub(st).normalize()); v.root.add(c);
    const ph = ball(.05, new THREE.MeshBasicMaterial({color: '#E9D5FF'}), 8); ph.add(glow('#C084FC', .4, .9)); v.root.add(ph); rays.push({st, end, ph, o: Math.random()}); }
  const rosM = M('#EF4444', {emissive: '#991b1b', emissiveIntensity: .7, flatShading: true}), cM = M('#F59E0B', {emissive: '#c2410c', emissiveIntensity: .5, roughness: .2});
  for (let i = 0; i < 9; i++) { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.OctahedronGeometry(.15), rosM); const b = a.clone(); b.rotation.set(.78, .78, 0); g.add(a, b); v.root.add(g); R_.push({g, t: Math.random() * 3});
    const c = ball(.1, cM, 14); c.add(glow('#fbbf24', .35, .6)); v.root.add(c); C_.push(c); }
  const place = r => { const i = (Math.random() * rays.length) | 0, e = rays[i].end; r.x = e.x + rnd(-.25, .25); r.y = e.y + rnd(-.45, .15); };
  R_.forEach(place);
  v.setU = val => { uC = val; v.dirty = true; };
  v.update = (dt, t) => {
    rays.forEach(r => { const k = (t * .7 + r.o) % 1; r.ph.position.lerpVectors(r.st, r.end, k); });
    R_.forEach((r, i) => { r.t += dt; const cyc = 3, k = (r.t % cyc) / cyc; if (k < dt / cyc * 1.5) place(r);
      const life = uC ? Math.max(0, 1 - k * 2.5) : Math.min(1, k * 4); r.g.position.set(r.x, r.y, FZ + .02); r.g.scale.setScalar(.5 + .7 * life); r.g.rotation.z += dt * 2; r.g.visible = life > .02;
      const c = C_[i]; if (uC) { const q = Math.min(1, k * 2.5); c.visible = k < .55; c.position.set(r.x - .45 + .45 * q, r.y - .3 + .3 * q, FZ + .03); } else c.visible = false; });
  };
  v.overlay = x => { tag(x, v, sun.position.clone(), 'Mặt trời: tia UV', {dx: 40, dy: 10});
 corner(x, v, [uC ? 'Có vitamin C' : 'Không có vitamin C', uC ? 'gốc tự do bị trung hòa ngay' : 'gốc tự do tích tụ'], {right: true}); };
}, {cam: [2.1, 1.4, 8.2], center: [-1.3, -.3, 2.2], fov: 32, yaw: .1, sway: .1, refAspect: 1.3, yawLim: .5, zoom: 1.7});
uvView('v-uv-no', false); uvView('v-uv-yes', true);
const PF = [['Không bôi (nền)', 1, '#78716C'], ['Vitamin C + E', 4, '#FB923C'], ['C + E + ferulic acid', 8, '#F59E0B']];
$('#pf').innerHTML = PF.map(([t, val, c]) => `<div class="b"><span class="lab">${t}</span><div class="track"><i style="background:${c}" data-w="${val / 8 * 100}"></i></div><b style="color:#fff">~${val}×</b></div>`).join('');
new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$('#pf i').forEach(i => i.style.width = i.dataset.w + '%'); }), {threshold: .4}).observe($('#pfBox'));

/* ================= 7. MELANIN ================= */
const melView = (id, C0) => new View(id, v => {
  seed = 55; const r = v.root;
  const bm = new THREE.Mesh(new THREE.BoxGeometry(8.6, .07, 3.6), M('#E8213D', {roughness: .4})); bm.position.y = -.04; r.add(bm);
  const der = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.1, 3.6), M('#FF9AB2', {roughness: .6})); der.position.y = -.62; r.add(der);
  const cellM = new THREE.MeshStandardMaterial({color: '#FFAA7A', transparent: true, opacity: .32, roughness: .3, depthWrite: false}), nucM = M('#B02F7A', {roughness: .35});
  const cells = []; const addCell = (x, y, z, sx, sy) => { const c = ball(1, cellM, 22); c.scale.set(sx, sy, sx); c.position.set(x, y, z); r.add(c); const n = ball(1, nucM, 16); n.scale.set(sx * .4, sy * .42, sx * .4); n.position.set(x, y - sy * .05, z); r.add(n); cells.push({x, y, z, sy, caps: []}); };
  for (let x = -3.8; x < 3.9; x += .78) for (const z of [-1.1, 0, 1.1]) { if (Math.abs(x) < .4 && z === 0) continue; addCell(x + sr(-.05, .05), .55, z, .36, .55); }
  for (let x = -3.6; x < 3.8; x += 1.02) for (const z of [-1, .2, 1.2]) addCell(x + sr(-.08, .08), 1.55, z - .1, .5, .44);
    const mcM = new THREE.MeshStandardMaterial({color: '#FFF3E6', transparent: true, opacity: .85, roughness: .3});
  const body = ball(1, mcM, 24); body.scale.set(.42, .5, .42); body.position.set(0, .55, 0); r.add(body); const mn = ball(.17, M('#4A2C40')); mn.position.set(0, .5, 0); r.add(mn);
  const tips = [[-1.5, 1.7, -.7], [-1.05, 1.35, 1.05], [1.15, 1.55, 1.0], [1.55, 1.4, -.85], [.2, 2.1, .45]];
  const dend = tips.map(t => { const c = new THREE.CatmullRomCurve3([V3(0, .8, 0), V3(t[0] * .4, .95 + (t[1] - 1) * .3, t[2] * .4), V3(t[0] * .8, t[1] - .1, t[2] * .8), V3(...t)]); r.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, .07, 8), mcM)); const tgt = cells.filter(cc => cc.y > 1).sort((a, b) => Math.hypot(a.x - t[0], a.z - t[2], a.y - t[1]) - Math.hypot(b.x - t[0], b.z - t[2], b.y - t[1])).slice(0, 2).concat(cells.filter(cc => cc.y < 1).sort((a, b) => Math.hypot(a.x - t[0], a.z - t[2]) - Math.hypot(b.x - t[0], b.z - t[2])).slice(0, 2)); return {c, tgt}; });
  const tyr = []; for (let i = 0; i < 8; i++) { const b = ball(.05, M('#22C55E', {emissive: '#16a34a', emissiveIntensity: .9}), 8); r.add(b); tyr.push(b); }
  const CAP = 260, im = new THREE.InstancedMesh(new THREE.SphereGeometry(.08, 10, 8), M('#3B1F0E', {roughness: .45}), CAP); r.add(im); const mt = new THREE.Matrix4();
  const ms = []; let withC = C0, acc = 0, made = 0;
  v.setM = val => { withC = val; v.dirty = true; };
  v.update = (dt, t) => {
    tyr.forEach((b, i) => { const a = t * 1.3 + i * .78; b.position.set(Math.cos(a) * .25, .55 + Math.sin(a * 1.7) * .3, Math.sin(a) * .25); b.material = withC ? M('#9CA3AF', {emissive: '#374151', emissiveIntensity: .3}) : M('#22C55E', {emissive: '#16a34a', emissiveIntensity: .9}); });
    acc += dt * (withC ? 1.7 : 5.5); while (acc > 1 && ms.length < CAP) { acc--; made++; const d = dend[(Math.random() * dend.length) | 0]; ms.push({d, t: 0, st: 0, life: 0, cell: d.tgt[(Math.random() * d.tgt.length) | 0], off: V3(rnd(-.15, .15), rnd(.12, .24), rnd(-.15, .15))}); }
    for (let i = ms.length - 1; i >= 0; i--) { const m = ms[i]; m.life += dt; if (m.st === 0) { m.t += dt * .55; if (m.t >= 1) { m.st = 1; m.t = 0; m.from = m.d.c.getPoint(1); } } else if (m.st === 1) { m.t = Math.min(1, m.t + dt * 1.1); if (m.t >= 1) m.st = 2; } if (m.life > (withC ? 11 : 16)) ms.splice(i, 1); }
    let n = 0; ms.forEach(m => { const p = m.st === 0 ? m.d.c.getPoint(m.t) : m.st === 1 ? m.from.clone().lerp(V3(m.cell.x, m.cell.y + m.cell.sy * .2, m.cell.z).add(m.off), m.t) : V3(m.cell.x, m.cell.y + m.cell.sy * .2, m.cell.z).add(m.off);
      const sc = m.life > 10 ? Math.max(.05, 1 - (m.life - 10) / 6) : 1; mt.makeScale(sc, sc * .75, sc); mt.setPosition(p); im.setMatrixAt(n++, mt); });
    im.count = n; im.instanceMatrix.needsUpdate = true; v.melCount = n;
  };
  for (let i = 0; i < 260; i++) v.update(.05, i * .05);
  v.overlay = x => { tag(x, v, V3(0, .3, .45), 'tế bào sắc tố', {edge: 'right', dy: 60}); tag(x, v, V3(...tips[3]), 'tua chuyền melanin', {edge: 'right', dy: -40}); tag(x, v, V3(-3.0, 1.55, 1.25), 'tế bào sừng', {edge: 'left', dy: -30}); tag(x, v, V3(-3.4, -.04, 1.6), 'màng đáy', {edge: 'left', dy: 30});
    corner(x, v, [withC ? 'Tyrosinase bị kìm (chấm xám)' : 'Tyrosinase hoạt động (chấm xanh)', `hạt melanin: ${v.melCount || 0}`], {}); };
}, {cam: [0, 2.7, 8.8], center: [0, 1.0, 0], fov: 32, yaw: .3, sway: .35, refAspect: 1.6, zoom: 1.1});
melView('v-mel-no', false); melView('v-mel-yes', true);

/* ================= 8. CHAI SERUM ================= */
const OXS = [[254, 249, 195], [253, 224, 71], [217, 119, 6], [120, 53, 15]];
const oxColor = val => { const k = val / 100 * 3, i = Math.min(2, Math.floor(k)), f = k - i; return OXS[i].map((x, j) => Math.round(x + (OXS[i + 1][j] - x) * f)); };
new View('v-bottle', v => {
  const out = [[.0, 0], [.82, 0], [.9, .08], [.9, 2.15], [.72, 2.5], [.36, 2.66], [.36, 2.95], [0, 2.95]].map(([r, y]) => new THREE.Vector2(r, y));
  const glass = new THREE.MeshPhysicalMaterial({color: '#ffffff', transparent: true, opacity: .26, roughness: .04, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false});
  const b = new THREE.Mesh(new THREE.LatheGeometry(out, 48), glass); v.root.add(b);
  const lin = [[0, .06], [.84, .06], [.84, 1.75], [0, 1.75]].map(([r, y]) => new THREE.Vector2(r, y));
  const liqM = new THREE.MeshStandardMaterial({color: '#FEF9C3', emissive: '#FEF9C3', emissiveIntensity: .35, transparent: true, opacity: .8, roughness: .1}); v.root.add(new THREE.Mesh(new THREE.LatheGeometry(lin, 48), liqM));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .45, 32), M('#1F1A14', {roughness: .35})); cap.position.y = 3.15; v.root.add(cap);
  const bulb = ball(.36, M('#2A221A', {roughness: .7})); bulb.scale.set(1, 1.35, 1); bulb.position.y = 3.65; v.root.add(bulb);
  const pip = new THREE.Mesh(new THREE.CylinderGeometry(.07, .05, 2.6, 16), glass); pip.position.y = 1.6; v.root.add(pip);
  const lc = mkCanvas(512, 128), lg = lc.getContext('2d'); lg.fillStyle = '#FFFFFF'; lg.fillRect(0, 0, 512, 128); lg.fillStyle = '#7C2D12'; lg.font = `800 44px ${FONT}`; lg.textAlign = 'center'; lg.fillText('VITAMIN C 15%', 256, 62); lg.font = `500 24px ${FONT}`; lg.fillText('L-ascorbic acid · serum', 256, 100);
  const lt = canvasTex(lc); const lab = new THREE.Mesh(new THREE.CylinderGeometry(.915, .915, .7, 48, 1, true, -1.35, 2.7), new THREE.MeshStandardMaterial({map: lt, roughness: .6, transparent: true})); lab.position.y = 1.1; v.root.add(lab);
  v.setOx = val => { const c = oxColor(val); liqM.color.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); liqM.emissive.copy(liqM.color); v.dirty = true; };
  v.update = (dt, t) => { v.root.rotation.y = t * .4; };
  const setUI = val => { v.setOx(val); $('#oxTxt').innerHTML = val < 20 ? '<b>Gần như trong:</b> phần lớn còn là L-ascorbic acid.' : val < 55 ? '<b>Ngả vàng:</b> đã bắt đầu oxy hóa thành dehydroascorbic acid.' : val < 80 ? '<b>Vàng cam:</b> oxy hóa nhiều, hoạt tính giảm rõ.' : '<b>Nâu:</b> đã phân hủy phần lớn.'; };
  $('#ox').oninput = e => setUI(+e.target.value); setUI(+$('#ox').value);
}, {cam: [0, 1.0, 9.5], center: [0, 1.85, 0], fov: 30, sway: 0, refAspect: .8});

/* ================= 9. DẪN XUẤT ================= */
new View('v-dx', v => {
  const s = makeSkin(); v.root.add(s.group); let dxi = 1, dxIn = 0, dxAct = 0;
  const cutPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.6, .012), new THREE.MeshBasicMaterial({color: '#7C2D12'})); cutPlane.position.z = FZ + .01; v.root.add(cutPlane);
  const coreA = M('#F59E0B', {emissive: '#c2410c', emissiveIntensity: .5, roughness: .2}), coreD = M('#FDE68A', {emissive: '#a16207', emissiveIntensity: .15, roughness: .25});
  const DM = []; for (let i = 0; i < 28; i++) { const g = new THREE.Group(), core = ball(.09, coreD, 14), grp = new THREE.Group(); g.add(core, grp); v.root.add(g); DM.push({g, core, grp}); }
  const buildGroup = (m, d) => { while (m.grp.children.length) m.grp.remove(m.grp.children[0]); if (!d.g) return; const gm = M(d.gc, {roughness: .3});
    if (d.g === 'P') { const t = new THREE.Mesh(new THREE.TetrahedronGeometry(.08), gm); t.position.set(.13, .07, 0); m.grp.add(t); }
    else if (d.g === 'G') { const h = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .035, 6), gm); h.rotation.x = Math.PI / 2; h.position.set(.15, .06, 0); m.grp.add(h); }
    else if (d.g === 'Et') { [.12, .21].forEach((x, i) => { const b = ball(.04, gm, 10); b.position.set(x, .04 + i * .04, 0); m.grp.add(b); }); }
    else { const n = d.g === 'tail4' ? 4 : 1; for (let i = 0; i < n; i++) { const a = (-2.4 + i * .5); m.grp.add(tube([[Math.cos(a) * .08, Math.sin(a) * .08, 0], [Math.cos(a) * .17, Math.sin(a) * .17 + .03, .02], [Math.cos(a) * .27, Math.sin(a) * .27, 0]], .018, gm, 8, 5)); } } };
  const spawn = (m, first) => { const d = DXD[dxi]; m.x = rnd(-3.4, 3.4); m.y = first ? rnd(.15, 1.3) : rnd(.9, 1.3); m.st = 0; m.t = 0; m.vy = rnd(.45, .7);
    m.passes = Math.random() < d.pass; m.depth = rnd(d.depth[1], d.depth[0]); m.conv = Math.random() < d.conv; m.cut = false; m.ct = 0; m.wait = d.slow ? rnd(1, 3.5) : 0;
    buildGroup(m, d); m.grp.position.set(0, 0, 0); m.grp.visible = true; m.core.material = d.k === 'aa' ? coreA : coreD; m.g.scale.setScalar(1); };
  v.setDX = i => { dxi = i; dxIn = dxAct = 0; const d = DXD[i]; DM.forEach(m => spawn(m, true)); cutPlane.visible = !!d.cut; if (d.cut) cutPlane.position.y = d.cutY; v.dirty = true; };
  v.update = dt => { const d = DXD[dxi]; DM.forEach(m => {
      if (m.st === 0) { m.y -= m.vy * dt; if (m.y < .06) { if (m.passes) m.st = 1; else { m.st = 2; m.vy = -.5; } } }
      else if (m.st === 1) { m.y -= .34 * dt; m.x += Math.sin(m.y * 9) * dt * .2;
        if (d.cut && m.conv && !m.cut && m.y < d.cutY) { if (m.wait > 0) { m.wait -= dt; m.y += .34 * dt; } else { m.cut = true; dxAct++; m.core.material = coreA; } }
        if (m.y < m.depth) { m.st = 3; m.t = 0; dxIn++; if (!d.cut && (d.k === 'aa' || d.k === 'ea')) dxAct++; } }
      else if (m.st === 2) { m.y -= m.vy * dt; m.vy += .9 * dt; if (m.vy > 0 && m.y < .2) { m.st = 4; m.t = 0; } }
      else { m.t += dt; const hold = m.st === 3 ? 1.4 : 0; if (m.t > hold) m.g.scale.setScalar(Math.max(.01, 1 - (m.t - hold))); if (m.t > hold + 1) spawn(m); }
      if (m.cut) { m.ct += dt; m.grp.position.set(m.ct * .5, m.ct * .2, 0); m.grp.visible = m.ct < .9; }
      m.g.position.set(m.x, m.y, FZ + .02); }); };
  v.overlay = x => { const d = DXD[dxi]; corner(x, v, [d.n.replace(/ \(.*\)/, ''), `vào da: ${dxIn} · thành vitamin C hoạt động: ${dxAct}`], {dark: true, right: true});
    if (d.cut) tag(x, v, V3(-3.2, d.cutY, FZ), `✂ ${d.cut} cắt nhóm gắn`, {dark: true, dx: -10, dy: 36}); else tag(x, v, V3(-3.2, -.3, FZ), d.k === 'aa' ? 'đã là dạng hoạt động' : 'tác động gần như nguyên dạng', {dark: true, dx: -10, dy: 36}); };
  const setUI = i => { v.setDX(i); const d = DXD[i]; $$('#dxBtns .btn').forEach((b, k) => b.classList.toggle('on', k === i));
    $('#dxLeg').innerHTML = `<span><i style="background:#FDE68A;border:2px solid #F59E0B"></i>dạng dẫn xuất</span><span><i style="background:#F59E0B"></i>vitamin C hoạt động</span>${d.g ? `<span><i style="background:${d.gc}"></i>nhóm gắn thêm</span>` : ''}`;
    $('#dxInfo').innerHTML = `<h3>${d.n}</h3><div class="inci">${d.inci}</div><div>${d.chips.map(([t, b, c]) => `<span class="chip" style="background:${b};color:${c}">${t}</span>`).join('')}</div>
      <dl style="margin-top:10px"><div><dt>Vào da thế nào</dt><dd>${bul(d.vao)}</dd></div><div><dt>Thành vitamin C ra sao</dt><dd>${bul(d.doi)}</dd></div><div><dt>Tác dụng có nghiên cứu</dt><dd>${bul(d.tac)}</dd></div><div><dt>Độ chắc của bằng chứng</dt><dd>${bul(d.bc)}</dd></div></dl>`; };
  $('#dxBtns').innerHTML = DXD.map((d, i) => `<button class="btn" data-i="${i}">${d.n.replace(/ \(.*\)/, '')}</button>`).join('');
  $('#dxBtns').onclick = e => { const b = e.target.closest('[data-i]'); if (b) setUI(+b.dataset.i); }; setUI(1);
}, {cam: [1.4, 1.5, 8.2], center: [0, -.25, 2.2], fov: 32, yaw: .08, sway: .08, refAspect: 1.25, yawLim: .45});

/* ================= 11. TÌNH TRẠNG DA ================= */
new View('v-cond', v => {
  const A = skinAssets(), base = A.topCanvas, tc = mkCanvas(base.width, base.height), tt = canvasTex(tc), PT = tc.width / W;
  const topMat = new THREE.MeshStandardMaterial({map: tt, bumpMap: A.bumpTex, bumpScale: 1.2, roughness: .55, emissive: '#ffffff', emissiveMap: tt, emissiveIntensity: .08});
  const s = makeSkin({topSeg: true, topMat}); v.root.add(s.group);
  const fa = A.faces.front, oc = mkCanvas(fa.cw, fa.ch), ot = canvasTex(oc);
  const ov = new THREE.Mesh(new THREE.PlaneGeometry(W, -BOT), new THREE.MeshStandardMaterial({map: ot, transparent: true, roughness: .75, depthWrite: false, emissive: '#ffffff', emissiveMap: ot, emissiveIntensity: .3})); ov.position.set(0, BOT / 2, HZ + .004); v.root.add(ov);
  const pos = s.top.geometry.attributes.position, base0 = Float32Array.from(pos.array);
  const X = x => (x + HX) * PX, Y = y => -y * PX, Jp = x => Y(yJ(x, HZ)), tX = x => (x + HX) * PT, tZ = z => (z + HZ) * PT;
  const blob = (g, x, z, r, c, soft = .6) => { const gr = g.createRadialGradient(tX(x), tZ(z), 0, tX(x), tZ(z), r * PT); gr.addColorStop(0, c); gr.addColorStop(soft, c); gr.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.beginPath(); g.arc(tX(x), tZ(z), r * PT, 0, 7); g.fill(); };
  const dots = (o, n, fx, fy, c, r0, r1) => { o.fillStyle = c; for (let i = 0; i < n; i++) { const p = fx(), q = fy(p); if (q == null) continue; o.beginPath(); o.arc(X(p), q, rnd(r0, r1), 0, 7); o.fill(); } };
  const basal = (x0, w, n, c = '#4A2410', up = .25) => dots(oc.getContext('2d'), n, () => x0 + rnd(-w, w), x => Jp(x) - rnd(2, 14 + up * 60), c, 1.2, 2.4);
  const edge = (x, z) => Math.max(0, Math.min(1, (HX - Math.abs(x)) / .25, (HZ - Math.abs(z)) / .25));
  const gauss = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
  const DRAW = {
    pih: (g, o) => { blob(g, .6, 2.05, .75, 'rgba(112,62,32,.55)'); basal(.6, .8, 520, '#4A2410', .5); },
    pihd: (g, o) => { blob(g, .6, 2.05, .8, 'rgba(92,86,104,.5)'); for (let i = 0; i < 38; i++) { const x = .6 + rnd(-.8, .8), y = Jp(x) + rnd(6, 60); o.fillStyle = 'rgba(70,58,72,.85)'; o.beginPath(); o.ellipse(X(x), y, rnd(5, 8), rnd(4, 6), rnd(0, 3), 0, 7); o.fill(); o.fillStyle = '#2E2228'; for (let k = 0; k < 5; k++) { o.beginPath(); o.arc(X(x) + rnd(-4, 4), y + rnd(-3, 3), 1.2, 0, 7); o.fill(); } } basal(.6, .8, 90); },
    pie: (g, o) => { blob(g, .6, 2.05, .7, 'rgba(214,58,72,.5)'); o.fillStyle = 'rgba(224,52,64,.22)'; o.fillRect(X(-.3), Jp(0) - 10, X(1.5) - X(-.3), 120);
      for (let x = -.2; x < 1.4; x += .08) { const y = Jp(x) + rnd(8, 40); o.fillStyle = '#E25050'; o.beginPath(); o.ellipse(X(x), y, rnd(5, 9), rnd(6, 10), 0, 0, 7); o.fill(); o.fillStyle = '#A51D2E'; o.beginPath(); o.ellipse(X(x), y, rnd(3, 6), rnd(4, 7), 0, 0, 7); o.fill(); } },
    nam: (g, o) => { [[-1.2, 1.4, .9], [.2, 1.9, 1.1], [1.6, 1.3, .8], [2.6, 2.0, .7], [-2.4, 2.1, .6]].forEach(([x, z, r]) => blob(g, x, z, r, 'rgba(126,80,46,.42)', .35)); basal(0, 3.3, 1500, '#4A2410', 1);
      for (let i = 0; i < 26; i++) { const x = rnd(-3, 3), y = Jp(x) + rnd(6, 50); o.fillStyle = 'rgba(78,60,64,.75)'; o.beginPath(); o.ellipse(X(x), y, 6, 4.5, rnd(0, 3), 0, 7); o.fill(); } },
    lentigo: (g, o) => { const gg = g; gg.fillStyle = 'rgba(104,60,30,.65)'; gg.beginPath(); gg.ellipse(tX(.8), tZ(2.15), .5 * PT, .38 * PT, .3, 0, 7); gg.fill();
      for (let x = .3; x < 1.35; x += .13) { const y = Jp(x); o.fillStyle = '#E8A98F'; o.beginPath(); o.ellipse(X(x), y + 14, 8, 22, 0, 0, 7); o.fill(); o.fillStyle = '#5A2E14'; for (let k = 0; k < 26; k++) { o.beginPath(); o.arc(X(x) + rnd(-7, 7), y + rnd(2, 34), 1.6, 0, 7); o.fill(); } } },
    freckle: (g, o) => { for (let i = 0; i < 70; i++) blob(g, rnd(-3.6, 3.6), rnd(-2.2, 2.4), rnd(.05, .1), 'rgba(126,74,40,.7)', .5); for (let i = 0; i < 9; i++) basal(rnd(-3.5, 3.5), .12, 60); },
    dull: (g, o) => { for (let i = 0; i < 26; i++) blob(g, rnd(-3.6, 3.6), rnd(-2.2, 2.4), rnd(.3, .7), 'rgba(140,96,64,.16)', .2); basal(0, 3.8, 520, '#5A3218', .8); o.strokeStyle = 'rgba(200,150,110,.9)'; o.lineWidth = 3; o.beginPath(); o.moveTo(0, 2); o.lineTo(oc.width, 2); o.stroke(); },
    aging: (g, o) => { g.strokeStyle = 'rgba(120,70,48,.55)'; g.lineWidth = 3; [[.3, 1.5], [.9, 1.0], [1.5, 1.2]].forEach(([z, a]) => { g.beginPath(); for (let x = -3.5; x < 3.5; x += .1) { const zz = z + .12 * Math.sin(x * a); x === -3.5 ? g.moveTo(tX(x), tZ(zz)) : g.lineTo(tX(x), tZ(zz)); } g.stroke(); });
      o.fillStyle = 'rgba(150,160,196,.75)'; for (let i = 0; i < 70; i++) { const x = rnd(-3.8, 3.8), y = Jp(x) + rnd(20, 110); o.beginPath(); o.ellipse(X(x), y, rnd(8, 22), rnd(3, 7), rnd(0, 3), 0, 7); o.fill(); }
      o.strokeStyle = '#EAB5AE'; o.lineWidth = 6; for (let i = 0; i < 140; i++) { const x = rnd(-3.9, 3.9), y = rnd(Y(-1.4), Y(-3.0)); o.beginPath(); o.moveTo(X(x), y - 7); o.lineTo(X(x) + rnd(-3, 3), y + 7); o.stroke(); } },
    acne: (g, o) => { blob(g, 2.52, 2.2, .45, 'rgba(206,60,66,.6)'); blob(g, 2.52, 2.2, .1, 'rgba(250,236,170,.95)', .7);
      const fx = X(2.32); const gr = o.createRadialGradient(fx, Y(-1.6), 10, fx, Y(-1.6), 120); gr.addColorStop(0, 'rgba(220,40,60,.45)'); gr.addColorStop(1, 'rgba(220,40,60,0)'); o.fillStyle = gr; o.fillRect(fx - 130, Y(-.4), 260, 260);
      o.fillStyle = '#5B3A8C'; for (let i = 0; i < 180; i++) { const a = rnd(0, 6.28), rr2 = rnd(15, 85); o.beginPath(); o.arc(fx + Math.cos(a) * rr2, Y(-1.5) + Math.sin(a) * rr2 * 1.2, 1.8, 0, 7); o.fill(); }
      o.fillStyle = 'rgba(248,232,160,.95)'; o.beginPath(); o.ellipse(X(2.42), Y(-.9), 14, 60, -.3, 0, 7); o.fill(); },
    scar: (g, o) => { const gr = g.createRadialGradient(tX(-1.4), tZ(1.3), 0, tX(-1.4), tZ(1.3), .55 * PT); gr.addColorStop(0, 'rgba(120,70,50,.6)'); gr.addColorStop(.6, 'rgba(150,92,66,.3)'); gr.addColorStop(1, 'rgba(150,92,66,0)'); g.fillStyle = gr; g.beginPath(); g.arc(tX(-1.4), tZ(1.3), .55 * PT, 0, 7); g.fill(); }};
  const HF = {acne: (x, z) => .13 * gauss(x, z, 2.52, 2.2, .2), scar: (x, z) => -.5 * gauss(x, z, -1.4, 1.3, .32), aging: (x, z) => -.035 * (Math.exp(-((z - .3 - .12 * Math.sin(x)) ** 2) / .003) + Math.exp(-((z - .9 - .12 * Math.sin(x)) ** 2) / .003) + Math.exp(-((z - 1.5 - .12 * Math.sin(x * 1.2)) ** 2) / .003))};
  let cur = 0;
  v.setCond = i => { cur = i; const c = CONDS[i], g = tc.getContext('2d'), o = oc.getContext('2d'); g.drawImage(base, 0, 0); o.clearRect(0, 0, oc.width, oc.height);
    DRAW[c.k](g, o); o.save(); const band = new Path2D(); fa.col.forEach((q, i) => i ? band.lineTo(q.px, q.P) : band.moveTo(q.px, q.P)); const edgeP = new Path2D(band); band.lineTo(oc.width, 0); band.lineTo(0, 0); band.closePath();
    o.fillStyle = 'rgba(245,158,11,.13)'; o.fill(band); o.setLineDash([14, 9]); o.strokeStyle = '#EA7A0C'; o.lineWidth = 4; o.stroke(edgeP); o.restore();
    tt.needsUpdate = true; ot.needsUpdate = true;
    const hf = HF[c.k]; for (let j = 0; j < pos.count; j++) { const x = base0[j * 3], z = base0[j * 3 + 2]; pos.array[j * 3 + 1] = hf ? hf(x, z) * edge(x, z) : 0; } pos.needsUpdate = true; s.top.geometry.computeVertexNormals();
    const f = FIT[c.fit]; $$('#cBtns .btn').forEach((b, k) => b.classList.toggle('on', k === i));
    $('#cInfo').innerHTML = `${photo(c.k)}<h3>${c.n}</h3><span class="chip" style="background:${f[1]};color:${f[2]}">Vitamin C: ${f[0]}</span><dl style="margin-top:10px"><div><dt>Nhìn thấy gì</dt><dd>${bul(c.what)}</dd></div><div><dt>Nằm ở đâu trong da</dt><dd>${c.where}</dd></div><div><dt>Vitamin C có với tới không?</dt><dd>${bul(c.reach)}</dd></div><div><dt>Vitamin C giúp được gì</dt><dd>${bul(c.why)}</dd></div><div><dt>Nên kết hợp / cân nhắc</dt><dd>${bul(c.more)}</dd></div></dl>`; v.dirty = true; };
  const where = {pih: [.6, -.6, 'melanin dư ở lớp đáy'], pihd: [.6, -1.0, 'melanin trong đại thực bào, trung bì'], pie: [.6, -.9, 'mao mạch giãn'], nam: [-1, -.6, 'melanin tăng lan rộng'], lentigo: [.8, -.85, 'mào biểu bì dài, nhiều sắc tố'], freckle: [0, -.55, 'lớp đáy tạo nhiều melanin'], dull: [-1.5, -.6, 'melanin rải rác'], aging: [-1, -1.6, 'collagen đứt gãy, elastin thoái hóa'], acne: [2.4, -1.5, 'viêm quanh nang lông'], scar: [-1.4, -.1, 'mặt da lõm do mất collagen']};
  const vcm = M('#F59E0B', {emissive: '#f97316', emissiveIntensity: .7, roughness: .2}), VCs = [];
  for (let i = 0; i < 26; i++) { const b = ball(.07, vcm, 12); v.root.add(b); VCs.push({b, t: Math.random()}); }
  const rsp = p => { p.x = rnd(-3.7, 3.7); p.d = Math.random() < .8 ? rnd(-.15, yJ(p.x, HZ)) : rnd(yJ(p.x, HZ), yP(p.x, HZ)); };
  VCs.forEach(rsp);
  v.update = dt => VCs.forEach(p => { p.t += dt * .28; if (p.t > 1) { p.t = 0; rsp(p); } const k = 1 - Math.pow(1 - Math.min(1, p.t * 1.3), 2); p.b.position.set(p.x, .5 + (p.d - .5) * k, FZ + .02); p.b.scale.setScalar(p.t > .85 ? Math.max(.01, (1 - p.t) / .15) : 1); });
  v.overlay = x => { const w = where[CONDS[cur].k]; tag(x, v, V3(w[0], w[1], CONDS[cur].k === 'scar' ? 1.3 : HZ + .02), w[2], {edge: 'right', dy: -10});
    tag(x, v, V3(-3.5, yP(-3.5, HZ) + .02, HZ + .02), 'giới hạn vitamin C bôi ngoài với tới', {edge: 'left', dy: 40});
    corner(x, v, ['Chú thích', '● cam: vitamin C bôi ngoài', 'vùng cam nhạt: nơi nó tác động được'], {}); };
  $('#cBtns').innerHTML = CONDS.map((c, i) => `<button class="btn" data-i="${i}">${c.n}</button>`).join('');
  $('#cBtns').onclick = e => { const b = e.target.closest('[data-i]'); if (b) v.setCond(+b.dataset.i); }; v.setCond(0);
}, {cam: [5.6, 5.3, 12.8], center: [0, -2.0, 0], fov: 30, yaw: -.3, sway: .16, refAspect: 1.45});

/* ================= Kết hợp hoạt chất (HTML) ================= */
const COMBO = [
  {n: 'Vitamin E + ferulic acid', v: 'ok', h: 'Nên kết hợp', why: 'Vitamin E tan trong dầu, bảo vệ màng tế bào; vitamin C tan trong nước và tái tạo lại vitamin E đã dùng. Ferulic acid làm dung dịch C + E bền hơn và nhân đôi khả năng bảo vệ khỏi UV trong thí nghiệm (Lin 2005).', how: 'Dễ nhất là chọn sẵn một công thức có cả ba trong cùng chai.'},
  {n: 'Kem chống nắng', v: 'ok', h: 'Bắt buộc đi kèm', why: 'Vitamin C không chặn tia UV; kem chống nắng chặn phần lớn tia, vitamin C dọn gốc tự do do phần tia lọt qua. Hai thứ bổ sung chứ không thay nhau.', how: 'Buổi sáng: vitamin C trước, kem chống nắng là bước cuối.'},
  {n: 'Niacinamide', v: 'ok', h: 'Dùng chung được', why: 'Nỗi lo “tạo nicotinic acid gây đỏ bừng” đến từ thí nghiệm cũ trộn chất tinh khiết ở nhiệt độ cao. Ở nhiệt độ phòng và pH mỹ phẩm, mức chuyển hóa không đáng kể; đã có công thức trị nám kết hợp niacinamide với một dạng vitamin C.', how: 'Thoa chung một buổi được. Nếu da nhạy cảm thấy rát đỏ, tách C buổi sáng, niacinamide buổi tối.'},
  {n: 'Hyaluronic acid, ceramide, dưỡng ẩm', v: 'ok', h: 'Hợp', why: 'Không phản ứng với vitamin C, lại giảm cảm giác khô căng do serum pH thấp.', how: 'Thoa sau vitamin C.'},
  {n: 'Retinol, retinoid', v: 'mid', h: 'Được, nhưng tách buổi', why: 'Không “triệt tiêu” nhau, nhưng cả hai đều có thể gây đỏ, bong, châm chích: thoa chồng làm kích ứng cộng dồn. Retinoid kém bền dưới ánh sáng nên hợp buổi tối; vitamin C hợp buổi sáng cùng kem chống nắng.', how: 'Vitamin C sáng, retinoid tối. Thêm từng chất một, cách nhau vài tuần. Retinoid kê đơn (tretinoin, adapalene nồng độ cao) dùng theo bác sĩ.'},
  {n: 'AHA, BHA (acid tẩy da)', v: 'mid', h: 'Tách buổi hoặc xen ngày', why: 'L-ascorbic acid đã ở pH rất thấp; thêm acid tẩy da cùng lúc dễ gây rát, đỏ, bong, và kích ứng ở da dễ thâm còn sinh thêm vết thâm.', how: 'Vitamin C buổi sáng, AHA/BHA vài tối trong tuần. Không dùng C ngay sau khi peel.'},
  {n: 'Benzoyl peroxide', v: 'no', h: 'Không thoa cùng lúc', why: 'Benzoyl peroxide là chất oxy hóa (cách nó diệt vi khuẩn mụn), nên oxy hóa luôn L-ascorbic acid trước khi kịp vào da.', how: 'Vitamin C buổi sáng, benzoyl peroxide buổi tối (hoặc dạng sữa rửa rồi rửa sạch). Người bị mụn có thể chọn SAP thay L-ascorbic acid.'},
  {n: 'Copper peptide (peptide đồng)', v: 'no', h: 'Không thoa cùng lúc', why: 'Ion đồng xúc tác phản ứng oxy hóa ascorbic acid, làm vitamin C hỏng nhanh và có thể sinh gốc tự do.', how: 'Tách hẳn: vitamin C sáng, copper peptide tối.'},
  {n: 'Azelaic acid', v: 'ok', h: 'Hợp cho thâm, nám', why: 'Tác động lên sắc tố theo cơ chế khác, thường được phối hợp trong phác đồ thâm và nám. Cả hai đều có thể châm chích nhẹ.', how: 'Có thể C sáng, azelaic tối. Thêm từng chất một.'},
  {n: 'Tranexamic acid', v: 'ok', h: 'Hợp cho nám', why: 'Hay được phối với vitamin C trong sản phẩm và phác đồ trị nám; chưa ghi nhận tương tác bất lợi.', how: 'Dạng bôi dùng chung được. Dạng uống hay tiêm phải do bác sĩ chỉ định.'},
  {n: 'Hydroquinone (thuốc kê đơn)', v: 'mid', h: 'Theo bác sĩ', why: 'Mạnh hơn vitamin C cho nám nhưng nhiều tác dụng phụ hơn (Espinal-Perez 2004). Vitamin C thường được dùng kèm hoặc để duy trì sau đợt hydroquinone.', how: 'Chỉ dùng hydroquinone theo đơn và thời gian bác sĩ đưa ra.'},
  {n: 'Một serum vitamin C khác', v: 'no', h: 'Thừa', why: 'Lượng vitamin C vào da tăng đến khoảng 20% rồi không tăng nữa; chồng hai sản phẩm chỉ tăng kích ứng và chi phí.', how: 'Chọn một sản phẩm vitamin C chính.'}];
const VC = {ok: ['✅', '#DCFCE7', '#14532D'], mid: ['🟡', '#FEF3C7', '#78350F'], no: ['⛔', '#FFE4E6', '#9F1239']};
(() => { const box = $('#combo'); if (!box) return;
  const G = [['ok', '✅ Bổ trợ: dùng chung được'], ['mid', '🟡 Được, nhưng tách buổi'], ['no', '⛔ Không thoa cùng lúc']];
  box.innerHTML = G.map(([k, t]) => `<div class="ccol ${k}"><h3>${t}</h3>${COMBO.filter(c => c.v === k).map(c => `<details><summary><b>${c.n}</b><span>${c.h}</span></summary><dl><dt>Vì sao</dt><dd>${bul(c.why)}</dd><dt>Cách dùng</dt><dd>${bul(c.how)}</dd></dl></details>`).join('')}</div>`).join(''); })();

/* ================= Chu trình skincare (HTML) ================= */
const RT = {
  tham: {n: 'Thâm, nám', am: [['Rửa mặt dịu nhẹ'], ['Vitamin C', 'L-ascorbic acid 10–20% hoặc dẫn xuất', 1], ['Dưỡng ẩm', 'có thể chứa niacinamide'], ['Kem chống nắng', 'phổ rộng, SPF 30+; nám nên dùng loại có màu']], pm: [['Rửa mặt'], ['Hoạt chất thứ hai', 'azelaic acid hoặc tranexamic acid hoặc retinoid (chọn một)'], ['Dưỡng ẩm']], note: 'Thâm ở biểu bì thường cần 8–12 tuần mới thấy rõ. Nám cần chống nắng nghiêm ngặt, tránh nóng và chà xát; phác đồ chính nên do bác sĩ đưa ra.'},
  lao: {n: 'Chống lão hóa', am: [['Rửa mặt'], ['Vitamin C + E + ferulic', 'một sản phẩm phối sẵn', 1], ['Dưỡng ẩm'], ['Kem chống nắng', 'bước quan trọng nhất để phòng lão hóa do nắng']], pm: [['Rửa mặt'], ['Retinoid', 'bắt đầu 2–3 tối/tuần rồi tăng dần'], ['Dưỡng ẩm', 'ceramide, peptide (không phải peptide đồng nếu thoa cùng C)']], note: 'Vitamin C và retinoid là cặp có bằng chứng tốt nhất cho lão hóa do nắng, nhưng đừng bắt đầu cả hai cùng một tuần.'},
  mun: {n: 'Da mụn', am: [['Rửa mặt'], ['Vitamin C', 'SAP hoặc L-ascorbic acid nồng độ vừa', 1], ['Dưỡng ẩm mỏng nhẹ', 'không gây bít tắc'], ['Kem chống nắng']], pm: [['Rửa mặt'], ['Hoạt chất trị mụn chính', 'benzoyl peroxide hoặc adapalene hoặc BHA (chọn một)'], ['Dưỡng ẩm']], note: 'Không thoa benzoyl peroxide cùng lúc với vitamin C. Vitamin C hỗ trợ thâm sau mụn, không thay thuốc trị mụn.'},
  nhay: {n: 'Da nhạy cảm', am: [['Rửa mặt dịu nhẹ'], ['Vitamin C dạng dịu', 'ascorbyl glucoside, MAP, hoặc L-ascorbic acid nồng độ thấp; 2–3 buổi/tuần lúc đầu', 1], ['Dưỡng ẩm phục hồi', 'ceramide, panthenol'], ['Kem chống nắng']], pm: [['Rửa mặt'], ['Dưỡng ẩm phục hồi']], note: 'Thử ở vùng nhỏ (cạnh hàm) vài ngày trước. Châm chích nhẹ thoáng qua có thể gặp; đỏ rát kéo dài, ngứa, nổi mẩn thì ngừng. Có viêm da cơ địa hay rosacea thì hỏi bác sĩ trước.'}};
(() => { const tabs = $('#rtTabs'); if (!tabs) return; const keys = Object.keys(RT);
  tabs.innerHTML = keys.map(k => `<button class="btn" data-k="${k}">${RT[k].n}</button>`).join('');
  const steps = arr => arr.map(([t, s, c], i) => `<li class="st${c ? ' vc' : ''}" style="animation-delay:${i * 90}ms"><span class="n">${i + 1}</span><div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div></li>`).join('');
  const show = k => { const r = RT[k]; $$('#rtTabs .btn').forEach(b => b.classList.toggle('on', b.dataset.k === k));
    $('#rtAm').innerHTML = steps(r.am); $('#rtPm').innerHTML = steps(r.pm); $('#rtNote').textContent = r.note; };
  tabs.onclick = e => { const b = e.target.closest('[data-k]'); if (b) show(b.dataset.k); }; show('tham'); })();

/* ================= khởi động ================= */
if (!R) { $$('canvas.v3d').forEach(c => { const x = c.getContext('2d'); c.width = c.clientWidth; c.height = c.clientHeight; x.fillStyle = '#B3A28B'; x.font = `600 14px ${FONT}`; x.fillText('Trình duyệt này không hỗ trợ đồ họa 3D (WebGL).', 16, 30); }); }
else requestAnimationFrame(frame);
