// 3D-модель месторождения: блок-диаграмма (поверхность с инфраструктурой, разрез пород, продуктивный пласт)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FIELD, GEO, WELL, NODE, NEW_WELL, resTop, resBot, soil, P4, pres, BLOCKS, BLOCK } from '../data/field.js';

const W = FIELD.W, D = FIELD.D, H = FIELD.H;
const X0 = -W / 2, X1 = W / 2, Z0 = -D / 2, Z1 = D / 2;

export const STATUS_COLOR = {
  work: '#8a94a6', warn: '#e7a01b', alarm: '#e5484d', repair: '#6f86b8', stop: '#5b6474', inj: '#4f7fbf', drill: '#3a82dc', // ISA-101: норма — серая, цвет — только отклонение
};

// Границы слоёв (сверху вниз)
const surf = (x, z) => 0.35 * Math.sin(x * 0.06) * Math.cos(z * 0.05) + 0.2 * Math.sin(x * 0.13 + z * 0.07);
const LAYERS = [
  { name: 'Четвертичные отложения', top: surf, bot: (x, z) => -4.5 + 0.6 * Math.sin(x * 0.05 + 1), color: '#dccba4', over: true },
  { name: 'Покрышка', top: (x, z) => -4.5 + 0.6 * Math.sin(x * 0.05 + 1), bot: (x, z) => -11.5 + 1.1 * Math.sin(x * 0.04 + z * 0.03), color: '#c7b28a', over: true },
  { name: 'Глинистая толща', top: (x, z) => -11.5 + 1.1 * Math.sin(x * 0.04 + z * 0.03), bot: (x, z) => -19 + 1.6 * Math.cos(x * 0.035) + 0.6 * Math.sin(z * 0.06), color: '#a8aeb3', over: true },
  { name: 'Песчано-глинистая толща', top: (x, z) => -19 + 1.6 * Math.cos(x * 0.035) + 0.6 * Math.sin(z * 0.06), bot: (x, z) => resTop(x, z) + 0.01, color: '#c3b896', over: true },
  { name: 'Продуктивный пласт', top: resTop, bot: resBot, color: '#7d5b2c', res: true },
  { name: 'Подстилающие породы', top: resBot, bot: () => -H, color: '#8f979e' },
];

function satColor(s) {
  // s: 1 — нефть (тёмно-янтарный), 0 — вода (синий)
  const oil = new THREE.Color('#6b3f12'), mid = new THREE.Color('#c98a2b'), water = new THREE.Color('#3f86d8');
  return s > 0.5 ? mid.clone().lerp(oil, (s - 0.5) / 0.5) : water.clone().lerp(mid, s / 0.5);
}

function wallGeometry(topFn, botFn, seg = 80) {
  // 4 боковые стенки между двумя поверхностями
  const pos = [], idx = [];
  const edges = [
    (t) => [X0 + t * W, Z1], (t) => [X1, Z1 - t * D], (t) => [X1 - t * W, Z0], (t) => [X0, Z0 + t * D],
  ];
  for (const e of edges) {
    const b = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const [x, z] = e(i / seg);
      pos.push(x, topFn(x, z), z, x, botFn(x, z), z);
    }
    for (let i = 0; i < seg; i++) {
      const a = b + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function surfaceGeometry(fn, nx = 84, nz = 56, colorFn = null) {
  const g = new THREE.PlaneGeometry(W, D, nx, nz);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const cols = colorFn ? new Float32Array(p.count * 3) : null;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, fn(x, z));
    if (cols) { const c = colorFn(x, z); cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
  }
  if (cols) g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

function flowTexture(color = '#ffffff', bg = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 8;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 64, 8);
  x.fillStyle = color; x.fillRect(0, 0, 22, 8);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  return t;
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const VIEWS = {
  overview: { pos: [150, 112, 168], target: [0, -12, 0], over: 1 },
  prod: { pos: [40, 150, 150], target: [4, -6, 4], over: 1 },
  infra: { pos: [6, 196, 74], target: [6, 0, 2], over: 1 },
  plast: { pos: [128, 52, 150], target: [0, -26, 0], over: 0.1 },
  well: { pos: null, target: null, over: 0.16 },
  blk: { pos: null, target: null, over: 0.1 },
};

export class FieldScene {
  constructor(el, opt = {}) {
    this.el = el;
    this.opt = { theme: 'light', mode: 'overview', interactive: true, autoRotate: false, focus: 'w2117', labels: true, ...opt };
    this.statuses = {};
    this.labels = [];
    this.anim = null;
    this.t0 = performance.now();
    this._init();
  }

  _init() {
    const { el, opt } = this;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(el.clientWidth || 800, el.clientHeight || 500);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.domElement.className = 'fs-canvas';
    el.appendChild(r.domElement);

    this.overlay = document.createElement('div');
    this.overlay.className = 'fs-overlay';
    el.appendChild(this.overlay);

    const sc = (this.scene = new THREE.Scene());
    const dark = opt.theme === 'dark';
    sc.fog = new THREE.Fog(dark ? '#0a1a33' : '#eef3fa', 380, 720);

    const cam = (this.camera = new THREE.PerspectiveCamera(32, (el.clientWidth || 800) / (el.clientHeight || 500), 1, 2000));
    const v = VIEWS[opt.mode] && VIEWS[opt.mode].pos ? VIEWS[opt.mode] : VIEWS.overview;
    cam.position.set(...v.pos);
    const ctl = (this.controls = new OrbitControls(cam, r.domElement));
    ctl.target.set(...v.target);
    ctl.enableDamping = true;
    ctl.dampingFactor = 0.08;
    ctl.maxPolarAngle = 1.52;
    ctl.minDistance = 12;
    ctl.maxDistance = 520;
    ctl.zoomToCursor = true;
    ctl.screenSpacePanning = false;
    ctl.panSpeed = 1.1;
    ctl.rotateSpeed = 0.75;
    ctl.enabled = opt.interactive;
    ctl.autoRotate = opt.autoRotate;
    ctl.autoRotateSpeed = 0.35;
    ctl.update();

    sc.add(new THREE.HemisphereLight(dark ? '#9cc0ff' : '#f4f8ff', dark ? '#3a3020' : '#a8977a', dark ? 1.6 : 1.9));
    const sun = new THREE.DirectionalLight('#ffffff', dark ? 1.4 : 1.6);
    sun.position.set(120, 200, 90);
    sc.add(sun);
    const fill = new THREE.DirectionalLight(dark ? '#5b8cff' : '#dfe9ff', 0.6);
    fill.position.set(-140, 60, -120);
    sc.add(fill);

    this._buildBlock();
    this._buildWells();
    this._buildInfra();
    if (opt.labels) this._buildLabels();
    this._buildCells();
    this._buildBlockOutline();
    this._setOver(v.over, true);
    if (opt.mode !== 'overview') this.setMode(opt.mode, opt.focus, true);
    if (opt.layer) this.setLayer(opt.layer, opt.presK || 0);
    if (opt.cells) this.setCells(true);

    this._onResize = () => this.resize();
    this.ro = new ResizeObserver(this._onResize);
    this.ro.observe(el);

    if (opt.interactive) this._bindPick();
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  _buildBlock() {
    const sc = this.scene;
    this.overMats = [];
    const blk = (this.block = new THREE.Group());
    sc.add(blk);
    // Поверхность
    const ground = surfaceGeometry(surf, 84, 56, (x, z) => {
      const c = new THREE.Color('#e9ddc3');
      const n = 0.04 * Math.sin(x * 0.3) * Math.cos(z * 0.27) + 0.03 * Math.sin(x * 0.9 + z * 0.4);
      return c.offsetHSL(0, 0, n);
    });
    const gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, side: THREE.DoubleSide });
    this.ground = new THREE.Mesh(ground, gm);
    blk.add(this.ground);
    this.overMats.push(gm);
    // Контур месторождения на поверхности
    const ring = [];
    for (let i = 0; i <= 128; i++) { const a = (i / 128) * Math.PI * 2; ring.push(new THREE.Vector3(Math.cos(a) * 76, surf(Math.cos(a) * 76, Math.sin(a) * 48) + 0.12, Math.sin(a) * 48)); }
    const rl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineDashedMaterial({ color: '#1f5fd1', dashSize: 2, gapSize: 1.6, transparent: true, opacity: 0.55 }));
    rl.computeLineDistances();
    blk.add(rl);
    this.contour = rl;

    // Стенки слоёв
    for (const L of LAYERS) {
      const g = wallGeometry(L.top, L.bot);
      let mat;
      if (L.res) {
        const p = g.attributes.position;
        const cols = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
          const depthK = (resTop(x, z) - y) / Math.max(0.1, resTop(x, z) - resBot(x, z));
          const c = satColor(soil(x, z) * (1 - 0.35 * depthK));
          cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: L.color, roughness: 0.95, side: THREE.DoubleSide, transparent: true });
        if (L.over) this.overMats.push(mat);
      }
      blk.add(new THREE.Mesh(g, mat));
      // Линия кровли слоя по периметру
      const edge = [];
      const seg = 160;
      const ed = [(t) => [X0 + t * W, Z1], (t) => [X1, Z1 - t * D], (t) => [X1 - t * W, Z0], (t) => [X0, Z0 + t * D]];
      for (const e of ed) for (let i = 0; i <= seg / 4; i++) { const [x, z] = e(i / (seg / 4)); edge.push(new THREE.Vector3(x, L.top(x, z), z)); }
      const lm = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 });
      if (L.over) this.overMats.push(lm);
      blk.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edge), lm));
    }
    // Кровля и подошва пласта (видны, когда вышележащие породы прозрачны)
    const rt = surfaceGeometry(resTop, 84, 56, (x, z) => satColor(soil(x, z)));
    this.resTopMesh = new THREE.Mesh(rt, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
    blk.add(this.resTopMesh);
    const bottom = surfaceGeometry(() => -H, 2, 2);
    blk.add(new THREE.Mesh(bottom, new THREE.MeshStandardMaterial({ color: '#7c858d', side: THREE.DoubleSide })));
  }

  _buildWells() {
    const sc = this.scene;
    const wells = GEO.wells;
    this.wellList = wells;
    const geo = new THREE.CylinderGeometry(0.55, 0.7, 1.5, 10);
    geo.translate(0, 0.75, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 });
    const im = (this.wellMesh = new THREE.InstancedMesh(geo, mat, wells.length));
    const m = new THREE.Matrix4();
    wells.forEach((w, i) => {
      m.makeTranslation(w.x, surf(w.x, w.z), w.z);
      im.setMatrixAt(i, m);
    });
    this._recolor();
    sc.add(im);

    // Стволы (видны в разрезе)
    const pts = [], cols = [];
    const cp = new THREE.Color('#5d6878'), ci = new THREE.Color('#2f7de1');
    for (const w of wells) {
      if (w.story) continue;
      const c = w.type === 'inj' ? ci : cp;
      pts.push(w.x, surf(w.x, w.z), w.z, w.x, w.bot, w.z);
      cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.boreMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.0 });
    this.bores = new THREE.LineSegments(lg, this.boreMat);
    sc.add(this.bores);

    // Скважины сюжета — выразительные стволы
    this.storyBores = new THREE.Group();
    sc.add(this.storyBores);
    for (const w of wells.filter((x) => x.story)) {
      const path = new THREE.LineCurve3(new THREE.Vector3(w.x, surf(w.x, w.z), w.z), new THREE.Vector3(w.x, w.bot, w.z));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 8, w.num === '2117' ? 0.75 : 0.32, 10), new THREE.MeshStandardMaterial({ color: w.num === '2117' ? '#e5484d' : '#3a4657', transparent: true, opacity: 0 }));
      tube.userData.well = w.id;
      this.storyBores.add(tube);
      if (w.num === '2117') {
        this.heroBore = tube;
        // Насос (УЭЦН) над интервалом перфорации
        const pump = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 4.2, 16), new THREE.MeshStandardMaterial({ color: '#1f5fd1', transparent: true, opacity: 0 }));
        pump.position.set(w.x, w.top + 3.4, w.z);
        this.heroPump = pump;
        this.storyBores.add(pump);
        // Интервал перфорации
        const perf = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, w.top - w.bot - 0.6, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#ffb547', emissive: '#c46a00', emissiveIntensity: 0.4, transparent: true, opacity: 0, side: THREE.DoubleSide }));
        perf.position.set(w.x, (w.top + w.bot) / 2, w.z);
        this.heroPerf = perf;
        this.storyBores.add(perf);
      }
    }
    // Горизонтальная скважина в бурении
    const nw = NEW_WELL;
    const top = new THREE.Vector3(nw.x, surf(nw.x, nw.z), nw.z);
    const kop = new THREE.Vector3(nw.x, nw.top + 7, nw.z);
    const land = new THREE.Vector3(nw.x + Math.cos(nw.horiz.az) * 9, (nw.top + nw.bot) / 2 + 0.5, nw.z + Math.sin(nw.horiz.az) * 9);
    const end = new THREE.Vector3(nw.x + Math.cos(nw.horiz.az) * (9 + nw.horiz.len), (resTop(nw.x + 30, nw.z - 10) + resBot(nw.x + 30, nw.z - 10)) / 2, nw.z + Math.sin(nw.horiz.az) * (9 + nw.horiz.len));
    const curve = new THREE.CatmullRomCurve3([top, kop, new THREE.Vector3((kop.x + land.x) / 2 - 1, (kop.y + land.y) / 2 - 1, (kop.z + land.z) / 2), land, end]);
    this.drillPath = curve;
    this.drillTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.62, 10), new THREE.MeshStandardMaterial({ color: '#1f5fd1', emissive: '#0b3a9e', emissiveIntensity: 0.3, transparent: true, opacity: 0 }));
    this.storyBores.add(this.drillTube);
    // Буровая (вышка)
    const rig = new THREE.Group();
    const leg = new THREE.MeshStandardMaterial({ color: '#c9d4e6' });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.9, 9, 4, 1, true), new THREE.MeshStandardMaterial({ color: '#d14b3c', wireframe: true }));
    tower.position.y = 4.5;
    rig.add(tower);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.8, 4.5), leg);
    base.position.y = 0.4;
    rig.add(base);
    rig.position.copy(top);
    rig.userData.well = nw.id;
    this.rig = rig;
    sc.add(rig);

    // Подсветка выбранной скважины (любой из фонда): кольцо и ствол в разрезе
    this.focusG = new THREE.Group();
    const fr = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.1, 40), new THREE.MeshBasicMaterial({ color: '#1f5fd1', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    fr.rotation.x = -Math.PI / 2;
    fr.position.y = 0.2;
    this.focusRing = fr;
    const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), new THREE.MeshStandardMaterial({ color: '#1f5fd1', emissive: '#0b3a9e', emissiveIntensity: 0.35 }));
    this.focusBore = fb;
    this.focusG.add(fr, fb);
    this.focusG.visible = false;
    sc.add(this.focusG);

    // Подсветка героя: кольцо и луч
    const hero = WELL.w2117;
    this.heroRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 40), new THREE.MeshBasicMaterial({ color: '#e5484d', transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    this.heroRing.rotation.x = -Math.PI / 2;
    this.heroRing.position.set(hero.x, surf(hero.x, hero.z) + 0.15, hero.z);
    sc.add(this.heroRing);
    this.heroBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 18, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#e5484d', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    this.heroBeam.position.set(hero.x, 9, hero.z);
    sc.add(this.heroBeam);
  }

  _buildInfra() {
    const sc = this.scene;
    const g = (this.infra = new THREE.Group());
    sc.add(g);
    const y = (x, z) => surf(x, z) + 0.18;
    // Выкидные линии скважина → АГЗУ, ВРП → нагнетательная
    const pts = [], cols = [];
    const cO = new THREE.Color('#6f7b8e'), cW = new THREE.Color('#4d8fe6');
    for (const w of GEO.wells) {
      const n = NODE[w.agzu || w.vrp];
      if (!n) continue;
      const c = w.type === 'inj' ? cW : cO;
      pts.push(w.x, y(w.x, w.z), w.z, n.x, y(n.x, n.z), n.z);
      cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.flowLineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 });
    g.add(new THREE.LineSegments(lg, this.flowLineMat));

    // Магистрали с анимацией потока
    this.flowTex = [];
    this.trunks = {};
    const trunk = (id, a, b, r, color, flowColor) => {
      const mid = new THREE.Vector3((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(a.x, y(a.x, a.z) + r, a.z), new THREE.Vector3(mid.x, y(mid.x, mid.z) + r, mid.z), new THREE.Vector3(b.x, y(b.x, b.z) + r, b.z),
      ]);
      const len = path.getLength();
      const base = new THREE.Mesh(new THREE.TubeGeometry(path, 24, r, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      const tex = flowTexture(flowColor);
      tex.repeat.set(Math.max(1, len / 6), 1);
      this.flowTex.push(tex);
      const fl = new THREE.Mesh(new THREE.TubeGeometry(path, 24, r * 1.06, 8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false }));
      g.add(base, fl);
      this.trunks[id] = { base, fl };
    };
    for (const a of GEO.agzu) trunk(a.id, a, NODE[a.sp], 0.24, '#4a5870', '#9fc4ff');
    for (const p of GEO.sp) trunk('export' + p.id, p, GEO.upn, 0.45, '#33425c', '#bcd6ff');
    for (const v of GEO.vrp) trunk(v.id, NODE[v.kns], v, 0.32, '#2f6fcf', '#d6e8ff');

    // Объекты
    const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    for (const a of GEO.agzu) {
      const b = box(2.6, 1.6, 1.8, '#eef2f8');
      b.position.set(a.x, y(a.x, a.z) + 0.8, a.z);
      const roof = box(2.8, 0.25, 2.0, '#1f5fd1');
      roof.position.set(a.x, y(a.x, a.z) + 1.7, a.z);
      b.userData.obj = a.id; roof.userData.obj = a.id;
      g.add(b, roof);
    }
    for (const dns of GEO.sp) {
    const dnsG = new THREE.Group();
    const hb = box(7, 2.6, 4.5, '#f2f5fa'); hb.position.set(0, 1.3, 0);
    const hr = box(7.3, 0.3, 4.8, '#1f5fd1'); hr.position.set(0, 2.7, 0);
    dnsG.add(hb, hr);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3.4, 20), new THREE.MeshStandardMaterial({ color: '#dfe6f0', roughness: 0.4, metalness: 0.2 }));
      t.position.set(-4.5 + i * 4.5, 1.7, 5.2);
      dnsG.add(t);
    }
    dnsG.position.set(dns.x, y(dns.x, dns.z), dns.z);
    dnsG.userData.obj = dns.id;
    g.add(dnsG);
    }
    for (const kns of GEO.knsAll) {
    const kb = box(5, 2.2, 3.5, '#eaf2ff'); kb.position.set(kns.x, y(kns.x, kns.z) + 1.1, kns.z);
    const kr = box(5.2, 0.3, 3.7, '#2f7de1'); kr.position.set(kns.x, y(kns.x, kns.z) + 2.3, kns.z);
    kb.userData.obj = kns.id; kr.userData.obj = kns.id;
    g.add(kb, kr);
    }
    for (const v of GEO.vrp) {
      const b = box(1.6, 1.2, 1.6, '#dbe8fb'); b.position.set(v.x, y(v.x, v.z) + 0.6, v.z); b.userData.obj = v.id;
      g.add(b);
    }
  }

  // ---------- Сценарий Р4: изобары и ячейки заводнения ----------
  setLayer(layer, k = 0) {
    this._layer = layer;
    const g = this.resTopMesh.geometry;
    const p = g.attributes.position, col = g.attributes.color;
    const stops = ['#2c4fd6', '#21a8c9', '#4cc36b', '#e8c33a', '#e3612b'].map((c) => new THREE.Color(c));
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      if (layer === 'pres') {
        const pr = pres(x, z, k);
        const t = Math.min(0.999, Math.max(0, (pr - 8) / 4.5)) * (stops.length - 1);
        const j = Math.floor(t);
        c.copy(stops[j]).lerp(stops[j + 1], t - j);
        const fr = (pr * 2) % 1;
        if (fr < 0.08) c.multiplyScalar(0.62); // изобары через 0,5 МПа
      } else {
        c.copy(satColor(soil(x, z)));
      }
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  _buildCells() {
    const g = (this.cellsG = new THREE.Group());
    g.visible = false;
    this.scene.add(g);
    // Связи — по кровле пласта поверх карты изобар
    const mid = (w) => new THREE.Vector3(w.x, w.top + 0.9, w.z);
    const cLo = new THREE.Color('#9cc3ff'), cHi = new THREE.Color('#0b3fae');
    this.cellLabels = [];
    for (const cell of P4.cells) {
      const inj = WELL[cell.inj];
      const top = surf(inj.x, inj.z);
      // Ствол нагнетательной скважины ячейки
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, top - inj.bot, 12), new THREE.MeshStandardMaterial({ color: cell.krs ? '#e5484d' : '#2f7de1', emissive: cell.krs ? '#7a1015' : '#0b3a9e', emissiveIntensity: 0.3 }));
      bore.position.set(inj.x, (top + inj.bot) / 2, inj.z);
      bore.userData.cell = cell.id; bore.userData.pick = 'cell:' + cell.id;
      g.add(bore);
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.7, 40), new THREE.MeshBasicMaterial({ color: '#2f7de1', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(inj.x, top + 0.25, inj.z);
      ring.userData.cellOf = cell.id;
      g.add(ring);
      // Межскважинные связи в пласте
      for (const pr of cell.prods) {
        const w = WELL[pr.id];
        const a = mid(inj), b = mid(w);
        const m = a.clone().lerp(b, 0.5); m.y += 1.6;
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 16, 0.2 + pr.k * 1.1, 8), new THREE.MeshStandardMaterial({ color: cLo.clone().lerp(cHi, Math.min(1, pr.k / 0.5)), transparent: true, opacity: 0.92 }));
        tube.userData.cellOf = cell.id; tube.userData.pick = 'cell:' + cell.id;
        g.add(tube);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), new THREE.MeshStandardMaterial({ color: '#2e9d6c', transparent: true }));
        dot.position.copy(b);
        dot.userData.cellOf = cell.id; dot.userData.pick = pr.id;
        g.add(dot);
        // столбик добывающей скважины ячейки — видимый ствол до пласта
        const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, surf(w.x, w.z) - w.bot, 8), new THREE.MeshStandardMaterial({ color: '#2e9d6c', transparent: true, opacity: 0.85 }));
        pb.position.set(w.x, (surf(w.x, w.z) + w.bot) / 2, w.z);
        pb.userData.cellOf = cell.id; pb.userData.pick = pr.id;
        g.add(pb);
      }
      if (this.overlay) {
        const d = document.createElement('div');
        d.className = 'fs-label cell';
        d.innerHTML = `<b>нагн. скв. ${inj.num}</b><span>${cell.krs ? 'в простое · КРС' : cell.comp > 100 ? 'перекомпенсация ' + cell.comp + '%' : 'компенсация ' + cell.comp + '%'}</span>`;
        d.style.display = 'none';
        this.overlay.appendChild(d);
        const L = { el: d, pos: new THREE.Vector3(inj.x, 5.5, inj.z), id: cell.inj, cell };
        this.labels.push(L);
        this.cellLabels.push(L);
      }
    }
  }

  setCells(on) {
    this.cellsG.visible = !!on;
    for (const L of this.cellLabels || []) L.el.style.display = on ? '' : 'none';
  }

  // Фокус на ячейке: остальные приглушаются, камера наводится на нагнетательную скважину
  focusCell(cid, fly = true) {
    this._cell = cid || null;
    this.cellsG.children.forEach((o) => {
      const c = o.userData.cellOf || o.userData.cell;
      const on = !cid || c === cid;
      if (o.material) { o.material.transparent = true; o.material.opacity = on ? (o.geometry.type === 'RingGeometry' ? 0.85 : 0.95) : 0.12; }
    });
    for (const L of this.cellLabels || []) L.el.classList.toggle('dim', !!cid && L.cell.id !== cid);
    if (cid && fly) {
      const cell = P4.cells.find((c) => c.id === cid);
      const inj = WELL[cell.inj];
      const ws = [inj, ...cell.prods.map((p) => WELL[p.id])];
      const cx = ws.reduce((a, w) => a + w.x, 0) / ws.length, cz = ws.reduce((a, w) => a + w.z, 0) / ws.length;
      const t = new THREE.Vector3(cx, -24, cz);
      this._animTo(t.clone().add(new THREE.Vector3(22, 40, 44)), t, 900);
    }
  }

  // Выбор объекта на карте: кольцо выделения и наведение камеры
  select(id, fly = true) {
    this._sel = id || null;
    if (!this.selRing) {
      this.selRing = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.2, 48), new THREE.MeshBasicMaterial({ color: '#1f5fd1', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
      this.selRing.rotation.x = -Math.PI / 2;
      this.selRing.renderOrder = 10;
      this.scene.add(this.selRing);
    }
    const o = id && (WELL[id] || NODE[id] || BLOCK[id]);
    this.selRing.visible = !!o && !BLOCK[id];
    this._hiBlock = BLOCK[id] ? id : null;

    if (!o) return;
    const big = NODE[id] ? 1.6 : 1;
    this.selRing.scale.set(big, big, big);
    this.selRing.position.set(o.x, surf(o.x, o.z) + 0.4, o.z);
    if (fly) {
      const under = this.opt.mode === 'plast';
      const t = new THREE.Vector3(o.x, under ? -22 : 0, o.z);
      const d = BLOCK[id] ? 1.35 : NODE[id] ? 1.1 : 0.8;
      this._animTo(t.clone().add(new THREE.Vector3(30 * d, 42 * d, 52 * d)), t, 900);
    }
  }

  setCellState(krsState) {
    // Ячейка с КРС: красный ствол (простой) → синий (под закачкой)
    if (!this.cellsG) return;
    this.cellsG.children.forEach((o) => {
      if (o.userData.cell === 'c3') { o.material.color.set(krsState === 'inj' ? '#2f7de1' : krsState === 'repair' ? '#5b6cf0' : '#e5484d'); o.material.emissive.set(krsState === 'inj' ? '#0b3a9e' : '#3a1020'); }
    });
    for (const L of this.cellLabels || []) {
      if (L.cell.krs) L.el.innerHTML = `<b>нагн. скв. ${WELL[L.cell.inj].num}</b><span>${krsState === 'inj' ? 'под закачкой · 140 м³/сут' : krsState === 'repair' ? 'капитальный ремонт' : 'в простое · КРС'}</span>`;
    }
  }

  _buildLabels() {
    const add = (text, pos, cls = '', id = null) => {
      const d = document.createElement('div');
      d.className = 'fs-label ' + cls;
      d.innerHTML = text;
      this.overlay.appendChild(d);
      const L = { el: d, pos: new THREE.Vector3(...pos), id };
      this.labels.push(L);
      return L;
    };
    const h = WELL.w2117;
    this.lbHero = add('<b>скв. 2117</b><span>отклонение добычи</span>', [h.x, 4.5, h.z], 'hero', 'w2117');
    this.lbDrill = add('<b>скв. 4612</b><span>бурение · горизонтальный ствол</span>', [NEW_WELL.x, 11, NEW_WELL.z], 'drill', 'w4612');
    this.lbDns = GEO.sp.map((p) => add(p.name, [p.x, 5, p.z], 'obj'));
    this.lbKns = GEO.knsAll.map((k) => add(k.name, [k.x, 4, k.z], 'obj'));
    this.lbAgzu = GEO.agzu.map((a) => add(a.name, [a.x, 3, a.z], 'obj small'));
    this.lbRes = add('Продуктивный пласт', [X1, -30, Z1 - 4], 'layer');
    this.lbField = add(FIELD.name, [-58, 3, -44], 'field');
    this.lbUpn = add('на ЦППН «Кенбай»', [GEO.upn.x - 6, 3, GEO.upn.z], 'obj small');
    this.lbBlocks = BLOCKS.map((b) => {
      const L = add(b.alert ? `<b>${b.name}</b><span>снижение пластового давления</span>` : `<b>${b.name}</b>`, [b.x, 3.5, b.z], b.alert ? 'block alert' : 'block zone');
      L.el.style.pointerEvents = 'auto';
      L.el.addEventListener('click', () => this.opt.onPick && this.opt.onPick(b.id));
      return L;
    });
    this.lbFocus = add('', [0, 4, 0], 'drill');
    this.lbFocus.el.style.display = 'none';
  }

  _buildBlockOutline() {
    // Зоны блоков: заливка по рельефу и граница
    this.blockZones = [];
    for (const b of BLOCKS) {
      const N = 72;
      const pos = [b.x, surf(b.x, b.z) + 0.3, b.z];
      const ring = [];
      for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; const x = b.x + Math.cos(a) * b.rx, z = b.z + Math.sin(a) * b.rz; ring.push(new THREE.Vector3(x, surf(x, z) + 0.3, z)); }
      for (let i = 0; i < N; i++) pos.push(ring[i].x, ring[i].y, ring[i].z);
      const idx = []; for (let i = 1; i <= N; i++) idx.push(0, i, (i % N) + 1);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const col = b.alert ? '#e7a01b' : '#1f5fd1';
      const fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: b.alert ? 0.22 : 0.07, depthWrite: false, side: THREE.DoubleSide }));
      fill.userData.obj = b.id;
      const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 160, b.alert ? 0.32 : 0.16, 6, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: b.alert ? 0.95 : 0.55 }));
      edge.userData.obj = b.id;
      const grp = new THREE.Group(); grp.add(fill, edge);
      this.scene.add(grp);
      this.blockZones.push({ b, grp, fill, edge });
    }
    return;
    const B = P4.block;
    const pts = [];
    for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; const x = B.x + Math.cos(a) * B.r * 0.92, z = B.z + Math.sin(a) * B.r * 0.75; pts.push(new THREE.Vector3(x, surf(x, z) + 0.3, z)); }
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#e7a01b', dashSize: 1.6, gapSize: 1.0, transparent: true, opacity: 0.95 }));
    ln.computeLineDistances();
    this.blockOutline = ln;
    this.scene.add(ln);
  }

  _recolor() {
    const im = this.wellMesh;
    const c = new THREE.Color();
    this.wellList.forEach((w, i) => {
      const s = this.statuses[w.id] || (w.type === 'inj' ? (w.status === 'stop' ? 'stop' : 'inj') : w.status);
      c.set(STATUS_COLOR[s] || STATUS_COLOR.work);
      im.setColorAt(i, c);
    });
    im.instanceColor.needsUpdate = true;
  }

  setStatuses(map) {
    this.statuses = { ...map };
    this._recolor();
    const hs = this.statuses.w2117 || 'alarm';
    const col = STATUS_COLOR[hs];
    if (this.heroRing) { this.heroRing.material.color.set(col); this.heroBeam.material.color.set(col); }
    if (this.lbHero) {
      const txt = { alarm: 'отклонение добычи', repair: 'ремонт · замена УЭЦН', work: 'в работе · режим восстановлен', warn: 'отклонение' }[hs] || '';
      this.lbHero.el.innerHTML = `<b>скв. 2117</b><span>${txt}</span>`;
      this.lbHero.el.dataset.st = hs;
    }
  }

  _setOver(op, instant) {
    const from = this.overMats.map((m) => m.opacity);
    const apply = (k) => {
      this.overMats.forEach((m, i) => {
        const base = m.isLineBasicMaterial ? 0.35 : 1;
        m.opacity = (from[i] + (op * base - from[i]) * k);
        m.depthWrite = m.opacity > 0.9;
      });
      const under = 1 - op;
      this.boreMat.opacity = this.opt.mode === 'well' || this.opt.mode === 'blk' ? Math.min(0.1, under * 0.2) : Math.min(0.75, under * 0.9);
      const foc = this.opt.focus;
      this.storyBores.children.forEach((c) => {
        const mine = this.opt.mode !== 'well' || c === this.drillTube ? true : (c.userData.well ? c.userData.well === foc : foc === 'w2117');
        const isDrillPart = c === this.drillTube;
        const show = this.opt.mode !== 'well' || (isDrillPart ? foc === 'w4612' : mine);
        c.material.opacity = show ? Math.min(1, 0.15 + under * 1.1) : 0.06;
      });
      this.resTopMesh.visible = op < 0.95;
    };
    if (instant) { apply(1); return; }
    this._overAnim = { t: 0, apply };
  }

  setMode(mode, focus = this.opt.focus, instant = false) {
    this.opt.mode = mode;
    this.opt.focus = focus;
    const v = VIEWS[mode] || VIEWS.overview;
    let pos = v.pos, target = v.target;
    if (mode === 'blk') {
      // Блок 3: кровля пласта с изобарами и ячейки — сверху под углом ~40°, кадр по контуру блока
      const B = P4.block;
      target = [B.x + 1, -25, B.z - 1];
      pos = [B.x + 30, 26, B.z + 52];
    }
    if (mode === 'well') {
      const w = WELL[focus] || WELL.w2117;
      const isDrill = w.type === 'drill';
      // Скважина в разрезе: ствол от устья до пласта целиком в кадре, взгляд немного сверху
      target = [w.x + (isDrill ? 16 : 0), isDrill ? -20 : -18, w.z - (isDrill ? 6 : 0)];
      pos = isDrill ? [w.x - 14, 14, w.z + 80] : [w.x + 36, -9, w.z + 50];
    }
    this._setOver(v.over, instant);
    const show = (o, on) => { if (o) o.el.style.display = on ? '' : 'none'; };
    // Выбранная скважина вне сюжета
    const fw = WELL[focus];
    const custom = mode === 'well' && fw && !['w2117', 'w4612'].includes(focus);
    this.focusG.visible = !!custom;
    if (custom) {
      const top = surf(fw.x, fw.z);
      this.focusRing.position.set(fw.x, top + 0.2, fw.z);
      this.focusBore.scale.set(1, top - fw.bot, 1);
      this.focusBore.position.set(fw.x, (top + fw.bot) / 2, fw.z);
      if (this.lbFocus) {
        this.lbFocus.pos.set(fw.x, 4.5, fw.z);
        this.lbFocus.el.innerHTML = `<b>скв. ${fw.num}</b><span>${fw.type === 'inj' ? 'нагнетательная' : fw.gno + ' · ' + fw.qO + ' т/сут'}</span>`;
      }
    }
    show(this.lbFocus, !!custom);
    (this.lbAgzu || []).forEach((l) => show(l, mode === 'infra'));
    show(this.lbUpn, mode === 'infra');
    (this.lbKns || []).forEach((l) => show(l, mode === 'infra' || mode === 'overview'));
    show(this.lbRes, mode === 'plast' || mode === 'well');
    show(this.lbDrill, (mode === 'well' && focus === 'w4612') || mode === 'overview' || mode === 'plast');
    show(this.lbHero, mode !== 'blk' && !(mode === 'well' && focus !== 'w2117'));
    const zonesOn = mode === 'overview' || mode === 'prod' || mode === 'plast';
    (this.lbBlocks || []).forEach((l) => show(l, zonesOn));
    (this.blockZones || []).forEach((z) => { z.grp.visible = zonesOn; });
    this.flowLineMat.opacity = mode === 'infra' ? 0.85 : mode === 'plast' ? 0.15 : 0.5;
    for (const [id, t] of Object.entries(this.trunks)) {
      const hi = mode === 'infra' && id === 'agzu7';
      t.base.material.color.set(hi ? '#e7a01b' : id.startsWith('vrp') ? '#2f6fcf' : id === 'export' ? '#33425c' : '#4a5870');
    }
    if (instant) {
      this.camera.position.set(...pos);
      this.controls.target.set(...target);
      this.controls.update();
      return;
    }
    this.cut = false;
    this.anim = { t: 0, dur: 1300, fp: this.camera.position.clone(), ft: this.controls.target.clone(), tp: new THREE.Vector3(...pos), tt: new THREE.Vector3(...target) };
  }

  // ---------- Навигация ----------
  _animTo(pos, target, dur = 650) {
    this.anim = { t: 0, dur, fp: this.camera.position.clone(), ft: this.controls.target.clone(), tp: pos.clone(), tt: target.clone() };
  }
  zoom(k) {
    const t = this.controls.target, c = this.camera.position;
    const off = c.clone().sub(t);
    const d = THREE.MathUtils.clamp(off.length() * k, this.controls.minDistance, this.controls.maxDistance);
    off.setLength(d);
    this._animTo(t.clone().add(off), t.clone(), 450);
  }
  rotate(dAz, dPol = 0) {
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const sp = new THREE.Spherical().setFromVector3(off);
    sp.theta += dAz;
    sp.phi = THREE.MathUtils.clamp(sp.phi + dPol, 0.08, this.controls.maxPolarAngle);
    off.setFromSpherical(sp);
    this._animTo(t.clone().add(off), t.clone(), 450);
  }
  pan(dx, dz) {
    // Перемещение вдоль земли относительно направления взгляда
    const dir = this.controls.target.clone().sub(this.camera.position);
    dir.y = 0; dir.normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const dist = this.camera.position.distanceTo(this.controls.target);
    const step = dist * 0.18;
    const mv = right.multiplyScalar(dx * step).add(dir.multiplyScalar(dz * step));
    this._animTo(this.camera.position.clone().add(mv), this.controls.target.clone().add(mv), 400);
  }
  resetView() { this.setMode(this.opt.mode, this.opt.focus); }
  setCut(on) {
    // Разрез: вышележащие породы и поверхность становятся прозрачными
    this.cut = on;
    const v = VIEWS[this.opt.mode] || VIEWS.overview;
    this._setOver(on ? 0.12 : v.over);
    return on;
  }
  flyToEvent(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(v, this.camera);
    const hit = ray.intersectObjects([this.ground, this.resTopMesh, this.wellMesh, ...this.block.children], false).find((h) => h.object.visible);
    if (!hit) return;
    const p = hit.point;
    const off = this.camera.position.clone().sub(this.controls.target);
    off.setLength(Math.max(this.controls.minDistance * 2.2, off.length() * 0.55));
    this._animTo(p.clone().add(off), p.clone(), 700);
  }

  _bindPick() {
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector2();
    let down = null;
    const pick = (e) => {
      const r = this.renderer.domElement.getBoundingClientRect();
      v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v, this.camera);
      if (this.cellsG.visible) {
        const hc = ray.intersectObjects(this.cellsG.children, false).find((h) => h.object.userData.pick);
        if (hc) { const k = hc.object.userData.pick; return k.startsWith('cell:') ? { id: k } : WELL[k]; }
      }
      const hit = ray.intersectObject(this.wellMesh)[0];
      if (hit) return this.wellList[hit.instanceId];
      const h2 = ray.intersectObjects([this.rig, ...this.storyBores.children], true)[0];
      if (h2) { let o = h2.object; while (o && !o.userData.well) o = o.parent; if (o) return WELL[o.userData.well]; }
      const h3 = ray.intersectObjects([...this.infra.children, ...(this.blockZones || []).filter((z) => z.grp.visible).map((z) => z.grp)], true).find((h) => { let o = h.object; while (o && !o.userData.obj) o = o.parent; return !!o; });
      if (h3) { let o = h3.object; while (o && !o.userData.obj) o = o.parent; return { id: o.userData.obj }; }
      return null;
    };
    this._pd = (e) => { down = [e.clientX, e.clientY]; this.anim = null; };
    this._dbl = (e) => this.flyToEvent(e);
    this.renderer.domElement.addEventListener('dblclick', this._dbl);
    this._pu = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      const w = pick(e);
      if (w && this.opt.onPick) this.opt.onPick(w.id);
    };
    this._pm = (e) => {
      const w = pick(e);
      this.renderer.domElement.style.cursor = w ? 'pointer' : '';
      if (this.opt.onHover) this.opt.onHover(w && WELL[w.id] ? w.id : null, e);
    };
    const c = this.renderer.domElement;
    c.addEventListener('pointerdown', this._pd);
    c.addEventListener('pointerup', this._pu);
    c.addEventListener('pointermove', this._pm);
  }

  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _loop(now) {
    this.raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this._last = now;
    const t = (now - this.t0) / 1000;
    if (this.anim) {
      const a = this.anim;
      a.t += dt * 1000;
      const k = ease(Math.min(1, a.t / a.dur));
      this.camera.position.lerpVectors(a.fp, a.tp, k);
      this.controls.target.lerpVectors(a.ft, a.tt, k);
      if (k >= 1) this.anim = null;
    }
    if (this._overAnim) {
      this._overAnim.t += dt / 0.9;
      const k = ease(Math.min(1, this._overAnim.t));
      this._overAnim.apply(k);
      if (k >= 1) this._overAnim = null;
    }
    for (const tx of this.flowTex) tx.offset.x -= dt * 0.9;
    const s = 1 + 0.35 * Math.sin(t * 3);
    this.heroRing.scale.set(s, s, s);
    for (const z of this.blockZones || []) {
      const hi = this._hiBlock === z.b.id;
      z.edge.material.color.set(hi ? '#1f5fd1' : z.b.alert ? '#e7a01b' : '#1f5fd1');
      z.edge.material.opacity = hi ? 1 : z.b.alert ? 0.6 + 0.35 * Math.sin(t * 2.4) : 0.55;
      z.fill.material.opacity = hi ? 0.2 : z.b.alert ? 0.2 : 0.07;
    }
    this.heroRing.material.opacity = 0.55 + 0.3 * Math.sin(t * 3);
    if (this.drillTube) this.drillTube.material.emissiveIntensity = 0.25 + 0.2 * Math.sin(t * 2);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if (this.labels.length) this._labels();
  }

  _labels() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    const v = new THREE.Vector3();
    for (const L of this.labels) {
      if (L.el.style.display === 'none') continue;
      v.copy(L.pos).project(this.camera);
      const vis = v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1;
      L.el.style.opacity = vis ? '' : '0';
      L.el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const c = this.renderer.domElement;
    if (this._dbl) c.removeEventListener('dblclick', this._dbl);
    if (this._pd) { c.removeEventListener('pointerdown', this._pd); c.removeEventListener('pointerup', this._pu); c.removeEventListener('pointermove', this._pm); }
    this.controls.dispose();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    this.renderer.dispose();
    c.remove();
    this.overlay.remove();
  }
}
