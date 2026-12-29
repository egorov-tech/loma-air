import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Part } from '../data/faults';

type P3 = [number, number, number];
type Mat = THREE.MeshPhysicalMaterial;
type Name = 'base' | 'left' | 'right' | 'back' | 'front' | 'door' | 'posts' | 'coil' | 'lid' | 'guard' | 'fan' | 'compressor' | 'lines' | 'electrics';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FAULT = new THREE.Color('#ed3611');

function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Residential condenser, about 1.5 units wide. Groups in `parts` can be pulled apart. */
export function buildUnit() {
  const root = new THREE.Group();
  const std = (color: string, roughness: number, metalness = 0, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...extra });
  // Fine orange-peel of powder coat.
  const peel = (() => {
    const n = 256;
    const d = new Uint8Array(n * n * 4);
    // A repeatable powder finish keeps the still and the live material in sync.
    let seed = 193;
    for (let i = 0; i < n * n; i++) {
      seed = (seed * 16807) % 2147483647;
      const v = 118 + seed / 2147483647 * 20;
      d.set([v, v, v, 255], i * 4);
    }
    const t = new THREE.DataTexture(d, n, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.repeat.set(3, 3);
    t.needsUpdate = true;
    return t;
  })();
  const M = {
    paint: std('#afb8b6', 0.45, 0.16, { clearcoat: 0.25, clearcoatRoughness: 0.4, bumpMap: peel, bumpScale: 0.25 }),
    louver: std('#899795', 0.48, 0.22, { clearcoat: 0.2, clearcoatRoughness: 0.45 }),
    pan: std('#8d928f', 0.5, 0.2),
    galv: std('#99a6aa', 0.39, 0.79),
    alu: std('#c8ccce', 0.34, 0.95),
    copper: std('#c17b4e', 0.33, 0.92),
    braze: std('#8a6a4c', 0.5, 0.9),
    brass: std('#c9a24d', 0.28, 1),
    black: std('#17191a', 0.42, 0, { clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    wire: std('#1b1e1f', 0.5, 0.1),
    rubber: std('#1f2122', 0.92),
    foam: std('#202325', 1),
    plastic: std('#26292b', 0.55),
    white: std('#eeece4', 0.5),
    steel: std('#9aa0a3', 0.3, 1),
  };
  const parts = {} as Record<Name, THREE.Group>;
  const faults: Record<Part, Mat[]> = { capacitor: [], contactor: [], line: [], compressor: [], fan: [], coil: [] };
  const part = (name: Name) => {
    const g = new THREE.Group();
    root.add(g);
    return (parts[name] = g);
  };
  const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, r?: P3) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    if (r) o.rotation.set(...r);
    o.castShadow = o.receiveShadow = true;
    p.add(o);
    return o;
  };
  const own = (n: Part, m: Mat) => {
    const c = m.clone();
    c.userData.base = c.color.clone();
    c.userData.metal = c.metalness;
    faults[n].push(c);
    return c;
  };
  const rbox = (w: number, h: number, d: number, r = 0.01, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const cyl = (r: number, h: number, s = 24, r2 = r) => new THREE.CylinderGeometry(r, r2, h, s);
  const lathe = (pts: [number, number][], s = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), s);
  const pipe = (pts: number[][], r: number, t = 0.5, n = 90, s = 10) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V(x, y, z)), false, 'catmullrom', t), n, r, s);
  // Pipe with real bend radii instead of a wandering spline.
  const bent = (pts: P3[], r: number, bend = 0.07) => {
    const p = pts.map((q) => V(...q));
    const path = new THREE.CurvePath<THREE.Vector3>();
    let from = p[0];
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i].clone().sub(p[i - 1]);
      const b = p[i + 1].clone().sub(p[i]);
      const k = Math.min(bend, a.length() * 0.49, b.length() * 0.49);
      const s = p[i].clone().addScaledVector(a.normalize(), -k);
      const e = p[i].clone().addScaledVector(b.normalize(), k);
      path.add(new THREE.LineCurve3(from, s));
      path.add(new THREE.QuadraticBezierCurve3(s, p[i], e));
      from = e;
    }
    path.add(new THREE.LineCurve3(from, p[p.length - 1]));
    return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 30 * p.length, r, 14);
  };
  const screw = (p: THREE.Object3D, x: number, y: number, z: number, r?: P3, s = 0.013) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (r) g.rotation.set(...r);
    add(g, cyl(s * 1.5, 0.004, 16), M.steel, 0, 0.002, 0);
    add(g, cyl(s, 0.014, 6), M.steel, 0, 0.009, 0);
    // Recessed hex drive and the dark edge of the captive washer.
    add(g, cyl(s * 0.53, 0.001, 6), M.wire, 0, 0.0162, 0);
    add(g, cyl(s * 1.63, 0.002, 12), M.rubber, 0, 0, 0);
    p.add(g);
  };
  const inst = (p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, n: number, place: (d: THREE.Object3D, i: number) => void) => {
    const o = new THREE.InstancedMesh(geo, m, n);
    const d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      d.position.set(0, 0, 0);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      place(d, i);
      d.updateMatrix();
      o.setMatrixAt(i, d.matrix);
    }
    o.castShadow = o.receiveShadow = true;
    p.add(o);
    return o;
  };

  const S = 1.5;
  const H = 1.42;
  const q = S / 2;

  /* Base pan */
  const base = part('base');
  add(base, rbox(S, 0.07, S, 0.03, 5), M.paint, 0, 0.055, 0);
  add(base, rbox(S - 0.1, 0.02, S - 0.1, 0.01), M.pan, 0, 0.094, 0);
  for (const x of [-0.55, 0.55]) for (const z of [-0.55, 0.55]) add(base, cyl(0.06, 0.03), M.rubber, x, 0.012, z);

  /* Louvred panels: every slat is a folded profile, not a plank */
  const prof = new THREE.Shape();
  prof.moveTo(0, 0);
  prof.lineTo(0.034, -0.02);
  prof.quadraticCurveTo(0.042, -0.025, 0.04, -0.034);
  prof.lineTo(0.035, -0.032);
  prof.quadraticCurveTo(0.036, -0.027, 0.032, -0.025);
  prof.lineTo(0, -0.006);
  // The return of each folded blade is shaded by the next blade.
  const fold = M.louver.clone();
  fold.vertexColors = true;
  const slatGeo = (w: number) => {
    const g = new THREE.ExtrudeGeometry(prof, { depth: w, bevelEnabled: false, curveSegments: 5 });
    g.translate(0, 0, -w / 2);
    const positions = g.getAttribute('position');
    const shade: number[] = [];
    for (let i = 0; i < positions.count; i++) {
      const t = THREE.MathUtils.smoothstep(positions.getX(i), 0.005, 0.038);
      const value = 0.23 + t * 0.77;
      shade.push(value, value, value);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    g.rotateY(-Math.PI / 2);
    return g;
  };
  const panel = (p: THREE.Object3D, w: number, cx = 0) => {
    const n = 33;
    inst(p, slatGeo(w - 0.04), fold, n, (d, i) => d.position.set(cx, 0.185 + i * 0.0385, 0.004));
    for (const y of [0.135, H + 0.015]) add(p, rbox(w, 0.06, 0.03, 0.008), M.paint, cx, y, 0.012);
    for (const x of [-w / 2 + 0.013, w / 2 - 0.013]) add(p, rbox(0.03, H - 0.09, 0.034, 0.008), M.paint, cx + x, 0.78, 0.012);
    const k = w > 1 ? 3 : 1;
    for (let i = 1; i <= k; i++) add(p, rbox(0.012, H - 0.13, 0.008, 0.003), M.louver, cx - w / 2 + (w * i) / (k + 1), 0.78, 0.047);
  };
  const side = (name: Name, x: number, z: number, ry: number) => {
    const holder = part(name);
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    holder.add(g);
    panel(g, S - 0.13);
    return g;
  };
  side('left', -q + 0.03, 0, -Math.PI / 2);
  side('right', q - 0.03, 0, Math.PI / 2);
  side('back', 0, -q + 0.03, Math.PI);
  /* Front: louvres on the left, solid service door on the right */
  const front = part('front');
  const f = new THREE.Group();
  f.position.set(0, 0, q - 0.03);
  front.add(f);
  panel(f, 0.93, -0.22);
  // Inset enamel badge on a pressed metal surround.
  const badge = canvasTexture(768, 192, (g, w, h) => {
    g.fillStyle = '#171a19';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff6a2b';
    g.beginPath();
    g.arc(102, 96, 59, Math.PI, 2 * Math.PI);
    g.fill();
    g.fillRect(43, 107, 118, 14);
    g.fillRect(61, 133, 82, 14);
    g.fillStyle = '#faf9f2';
    g.font = 'bold 132px Arial';
    g.fillText('Loma Air', 191, 142, 538);
  });
  add(f, rbox(0.55, 0.151, 0.025, 0.011), M.steel, -0.22, 1.117, 0.065);
  add(f, new THREE.PlaneGeometry(0.53, 0.13), std('#ffffff', 0.36, 0.18, { map: badge }), -0.22, 1.117, 0.078);
  const door = part('door');
  const dg = new THREE.Group();
  dg.position.set(0.47, 0, q - 0.03);
  door.add(dg);
  add(dg, rbox(0.42, H - 0.05, 0.036, 0.012, 4), M.paint, 0, 0.79, 0.014);
  add(dg, rbox(0.34, 0.012, 0.012, 0.004), M.louver, 0, 0.62, 0.034);
  add(dg, rbox(0.14, 0.035, 0.012, 0.01), M.plastic, 0, 1.36, 0.032);
  for (const x of [-0.18, 0.18]) for (const y of [0.15, 0.62, 1.43]) screw(dg, x, y, 0.032, [Math.PI / 2, 0, 0]);
  const plate = canvasTexture(1024, 640, (c, w, h) => {
    c.fillStyle = '#dfe0db';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#17191a';
    c.fillRect(0, 0, w, 150);
    c.fillStyle = '#fff';
    c.font = '700 92px "Helvetica Neue", Arial';
    c.fillText('LOMA AIR', 40, 108);
    c.fillStyle = '#17191a';
    c.font = '600 38px "Helvetica Neue", Arial';
    [['MODEL', 'LA-36-R4'], ['VOLTS', '208/230  60 HZ  1 PH'], ['MIN CIRCUIT', '18.7 A'], ['MAX FUSE', '30 A'], ['FACTORY CHARGE', '6 LB 3 OZ'], ['SAMPLE PLATE', 'NOT A REAL UNIT']].forEach(([a, b], i) => {
      c.fillText(a, 40, 220 + i * 72);
      c.fillText(b, 430, 220 + i * 72);
      c.fillRect(40, 238 + i * 72, w - 80, 2);
    });
  });
  add(dg, new THREE.PlaneGeometry(0.29, 0.181), std('#fff', 0.35, 0.2, { map: plate }), 0, 1.14, 0.0335);

  const serviceLabel = canvasTexture(512, 214, (g, w, h) => {
    g.fillStyle = '#f6f5ea';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f29239';
    g.fillRect(0, 0, w, 62);
    g.fillStyle = '#17191a';
    g.font = 'bold 44px Arial';
    g.fillText('!   WARNING', 16, 48);
    g.font = 'bold 30px Arial';
    g.fillText('ELECTRICAL HAZARD', 16, 110);
    g.font = '26px Arial';
    g.fillText('Qualified service personnel only', 16, 151);
    g.fillText('LA-36   /   SERVICE ACCESS', 16, 191);
  });
  add(dg, new THREE.PlaneGeometry(0.212, 0.089), std('#fff', 0.58, 0, { map: serviceLabel }), -0.039, 0.93, 0.0335);
  for (const x of [-0.125, 0.125]) {
    add(dg, rbox(0.032, 0.277, 0.013, 0.006), M.paint, x, 0.353, 0.034);
  }
  for (const [x, radius] of [[-0.04, 0.04], [0.049, 0.026]]) {
    add(dg, cyl(radius, 0.003), M.pan, x, 0.27, 0.033, [Math.PI / 2, 0, 0]);
    add(dg, cyl(radius - 0.004, 0.004), M.paint, x, 0.27, 0.034, [Math.PI / 2, 0, 0]);
  }

  /* Corner posts */
  const posts = part('posts');
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      add(posts, rbox(0.085, H - 0.02, 0.085, 0.034, 6), M.paint, x * (q - 0.042), 0.78, z * (q - 0.042));
      for (const y of [0.16, 0.8, 1.42]) screw(posts, x * (q - 0.042), y, z * q - (z > 0 ? 0.001 : -0.001), [(z * Math.PI) / 2, 0, 0], 0.01);
    }

  /* Coil: one row of fins wrapped around three sides, with copper hairpins at the ends */
  const coil = part('coil');
  const fin = own('coil', M.alu);
  // Fine horizontal folds, interrupted by the tube runs. Mipmaps prevent shimmer.
  fin.map = canvasTexture(32, 1024, (g, w, h) => {
    for (let y = 0; y < h; y++) {
      const band = Math.pow(Math.cos((y / h * 14) * Math.PI), 14);
      const v = Math.round(178 + 29 * Math.sin(y * 0.55) - 48 * band);
      g.fillStyle = 'rgb(' + [v - 7, v, v + 3].join(',') + ')';
      g.fillRect(0, y, w, 1);
    }
  });
  const tubeM = own('coil', M.copper);
  const r = 0.12;
  const c = q - 0.16;
  const path: [THREE.Vector3, number][] = [];
  const step = 0.0078;
  const run = (a: THREE.Vector3, b: THREE.Vector3) => {
    const n = Math.round(a.distanceTo(b) / step);
    for (let i = 0; i < n; i++) path.push([a.clone().lerp(b, i / n), Math.atan2(b.x - a.x, b.z - a.z)]);
  };
  const arc = (cx: number, cz: number, a0: number, a1: number) => {
    const n = Math.round((r * Math.abs(a1 - a0)) / step);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      path.push([V(cx + r * Math.cos(a), 0, cz + r * Math.sin(a)), -a + Math.PI]);
    }
  };
  run(V(-c, 0, c + 0.02), V(-c, 0, -c + r));
  arc(-c + r, -c + r, Math.PI, Math.PI * 1.5);
  run(V(-c + r, 0, -c), V(c - r, 0, -c));
  arc(c - r, -c + r, Math.PI * 1.5, Math.PI * 2);
  run(V(c, 0, -c + r), V(c, 0, c - 0.32));
  inst(coil, new THREE.BoxGeometry(0.1, 1.27, 0.0016), fin, path.length, (d, i) => {
    d.position.copy(path[i][0]).setY(0.755);
    d.rotation.y = path[i][1];
  });
  // Return rails protect the edges of the fin pack.
  for (const y of [0.13, 1.38]) {
    for (const [x, length] of [[-c, 1.1], [c, 0.78]]) {
      add(coil, new THREE.BoxGeometry(0.108, 0.023, length), M.galv, x, y, length / 2 - 0.48);
    }
    add(coil, new THREE.BoxGeometry(0.98, 0.023, 0.11), M.galv, 0, y, -c);
  }
  // Headers frame the facing strips, leaving the fin faces visible.
  for (const x of [-c, c]) {
    const z = x < 0 ? c + 0.033 : c - 0.307;
    for (const y of [0.145, 0.751, 1.36]) {
      screw(coil, x - 0.036, y, z, [Math.PI / 2, 0, 0], 0.008);
      screw(coil, x + 0.036, y, z, [Math.PI / 2, 0, 0], 0.008);
    }
  }
  const rows = 14;
  const hairpin = new THREE.TorusGeometry(0.045, 0.0085, 8, 16, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2);
  for (let k = 0; k < rows; k++) {
    const y = 0.17 + k * 0.09;
    const loop: P3[] = [];
    for (let i = 0; i < path.length; i += 6) loop.push([path[i][0].x, y, path[i][0].z]);
    add(coil, pipe(loop, 0.0085, 0.5, 110, 6), tubeM);
    if (k % 2 === 0 && k < rows - 1)
      for (const [x, z] of [[-c, c + 0.02], [c, c - 0.32]]) add(coil, hairpin, tubeM, x, y + 0.045, z);
  }
  for (const [x, z] of [[-c, c + 0.024], [c, c - 0.316]]) add(coil, rbox(0.115, 1.29, 0.008, 0.003), M.galv, x, 0.755, z);

  /* Lid with a rolled orifice and domed guard */
  const lid = part('lid');
  const sh = new THREE.Shape();
  const R = 0.05;
  const L = q + 0.012;
  sh.moveTo(-L + R, -L).lineTo(L - R, -L);
  sh.quadraticCurveTo(L, -L, L, -L + R).lineTo(L, L - R);
  sh.quadraticCurveTo(L, L, L - R, L).lineTo(-L + R, L);
  sh.quadraticCurveTo(-L, L, -L, L - R).lineTo(-L, -L + R);
  sh.quadraticCurveTo(-L, -L, -L + R, -L);
  sh.holes.push(new THREE.Path().absarc(0, 0, 0.615, 0, Math.PI * 2, true));
  add(lid, new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.016, bevelSegments: 5, curveSegments: 96 }), M.paint, 0, H + 0.075, 0, [-Math.PI / 2, 0, 0]);
  const oriM = M.paint.clone();
  oriM.side = THREE.DoubleSide;
  add(lid, lathe([[0.63, 0.062], [0.617, 0.066], [0.607, 0.055], [0.603, 0.03], [0.6, -0.02], [0.6, -0.09], [0.606, -0.1]], 96), oriM, 0, H + 0.075, 0);
  for (const x of [-0.66, 0.66]) for (const z of [-0.66, 0.66]) screw(lid, x, H + 0.136, z);
  const guard = part('guard');
  const dome = (rad: number) => H + 0.15 + 0.062 * (1 - (rad / 0.64) ** 2);
  for (let i = 0; i < 17; i++) {
    const rad = 0.125 + i * 0.0322;
    add(guard, new THREE.TorusGeometry(rad, 0.0046, 6, 96), M.wire, 0, dome(rad), 0, [Math.PI / 2, 0, 0]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pts = [0.1, 0.25, 0.4, 0.55, 0.65].map((d) => [Math.cos(a) * d, dome(Math.min(d, 0.64)) - 0.008, Math.sin(a) * d]);
    pts.push([Math.cos(a) * 0.662, H + 0.137, Math.sin(a) * 0.662]);
    add(guard, pipe(pts, 0.0058, 0.5, 24, 6), M.wire);
  }
  add(guard, lathe([[0, 0.012], [0.11, 0.006], [0.13, -0.002], [0.13, -0.01], [0, -0.01]]), M.wire, 0, dome(0) + 0.004, 0);

  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const x = 0.673 * Math.cos(a), z = 0.673 * Math.sin(a);
    add(guard, rbox(0.099, 0.01, 0.038, 0.004, 1), M.wire, x, H + 0.145, z, [0, -a, 0]);
    screw(guard, x, H + 0.15, z, undefined, 0.012);
  }
  add(guard, cyl(0.084, 0.009, 48), M.plastic, 0, dome(0) + 0.018, 0);
  for (const i of [0, 1, 2, 3]) {
    const a = i * Math.PI / 2;
    screw(guard, 0.101 * Math.cos(a), dome(0) + 0.012, 0.101 * Math.sin(a), undefined, 0.008);
  }

  /* Fan: motor hangs from the guard, blades are swept and pitched */
  const fan = part('fan');
  const spin = new THREE.Group();
  spin.position.y = H - 0.03;
  fan.add(spin);
  const bladeM = own('fan', std('#6d7477', 0.4, 0.75, { side: THREE.DoubleSide }));
  const blade = (() => {
    const nu = 28;
    const nv = 18;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const rad = 0.085 + u * 0.49;
      const half = (0.36 + 0.24 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62)) * (1 - 0.35 * Math.max(0, u - 0.86) / 0.14) * (0.45 + 0.55 * Math.min(1, u * 2.4));
      const pitch = 0.62 - 0.26 * u;
      for (let j = 0; j <= nv; j++) {
        const v = (j / nv - 0.5) * 2;
        const a = v * half + u * 0.42;
        const arcLen = v * half * rad;
        pos.push(rad * Math.cos(a), Math.sin(pitch) * arcLen * 0.62 + 0.018 * (1 - v * v), rad * Math.sin(a));
        if (i < nu && j < nv) {
          const k = i * (nv + 1) + j;
          idx.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  for (let i = 0; i < 3; i++) {
    const a = new THREE.Group();
    a.rotation.y = (i * Math.PI * 2) / 3;
    spin.add(a);
    add(a, blade, bladeM);
    add(a, rbox(0.13, 0.008, 0.06, 0.003), bladeM, 0.1, 0.004, 0.012, [0.35, 0, 0]);
    for (const x of [0.09, 0.13]) add(a, cyl(0.008, 0.02, 16), M.steel, x, 0.01, 0.012);
  }
  add(spin, cyl(0.055, 0.05), own('fan', M.steel));
  add(spin, cyl(0.013, 0.16), M.steel, 0, 0.03, 0);
  const mot = own('fan', std('#2a2e30', 0.45, 0.35));
  add(fan, lathe([[0, -0.13], [0.06, -0.13], [0.1, -0.12], [0.112, -0.105], [0.112, 0.07], [0.1, 0.085], [0.05, 0.09], [0, 0.09]]), mot, 0, H - 0.2, 0);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    add(fan, rbox(0.012, 0.13, 0.004, 0.001, 1), mot, Math.cos(a) * 0.116, H - 0.215, Math.sin(a) * 0.116, [0, -a, 0]);
  }
  add(fan, new THREE.TorusGeometry(0.113, 0.004, 8, 64), M.steel, 0, H - 0.115, 0, [Math.PI / 2, 0, 0]);
  // Three radial steel mounts under the rotor, with the harness clipped to one arm.
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = -0.63 + i * Math.PI * 2 / 3;
    fan.add(arm);
    add(arm, rbox(0.538, 0.024, 0.047, 0.005, 1), M.pan, 0.37, H - 0.257, 0);
    add(arm, rbox(0.04, 0.145, 0.06, 0.006, 1), M.pan, 0.627, H - 0.199, 0);
    screw(arm, 0.16, H - 0.245, 0, undefined, 0.011);
    screw(arm, 0.55, H - 0.245, 0, undefined, 0.011);
  }
  add(spin, cyl(0.039, 0.02, 6), M.steel, 0, 0.034, 0);
  add(spin, cyl(0.022, 0.12), M.steel, 0, -0.072, 0);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * i / 2 + 0.5;
    screw(fan, Math.cos(a) * 0.077, H - 0.122, Math.sin(a) * 0.077, undefined, 0.008);
  }
  add(fan, pipe([[0.096, 1.194, 0.056], [0.22, 1.19, 0.161], [0.36, 1.19, 0.266], [0.427, 1.194, 0.313], [0.456, 1.234, 0.362]], 0.011), M.rubber);
  for (const x of [0.224, 0.367]) add(fan, rbox(0.016, 0.062, 0.054, 0.006, 1), M.plastic, x, 1.175, x * 0.73, [0, -0.63, 0]);
  add(fan, rbox(0.039, 0.045, 0.036, 0.005, 1), M.white, 0.456, 1.239, 0.359);

  /* Compressor */
  const comp = part('compressor');
  comp.position.set(-0.2, 0, -0.02);
  add(comp, lathe([[0, 0.1], [0.15, 0.1], [0.19, 0.115], [0.205, 0.15], [0.206, 0.33], [0.213, 0.337], [0.213, 0.35], [0.206, 0.357], [0.206, 0.6], [0.213, 0.607], [0.213, 0.62], [0.2, 0.632], [0.185, 0.69], [0.14, 0.735], [0.07, 0.755], [0, 0.76]], 72), own('compressor', M.black));
  const seam = std('#2c2a27', 0.75, 0.3);
  add(comp, new THREE.TorusGeometry(0.2115, 0.006, 10, 96), seam, 0, 0.343, 0, [Math.PI / 2, 0, 0]);
  add(comp, new THREE.TorusGeometry(0.2115, 0.006, 10, 96), seam, 0, 0.613, 0, [Math.PI / 2, 0, 0]);
  add(comp, rbox(0.5, 0.012, 0.5, 0.005), M.black, 0, 0.118, 0, [0, Math.PI / 4, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    add(comp, lathe([[0.012, 0], [0.032, 0], [0.032, 0.02], [0.02, 0.026], [0.03, 0.034], [0.03, 0.046], [0.012, 0.046]], 32), M.rubber, Math.cos(a) * 0.285, 0.092, Math.sin(a) * 0.285);
    add(comp, cyl(0.013, 0.02, 6), M.steel, Math.cos(a) * 0.285, 0.146, Math.sin(a) * 0.285);
  }
  add(comp, rbox(0.12, 0.13, 0.07, 0.018, 4), M.plastic, 0.1, 0.5, 0.185, [0, 0.45, 0]);
  const tag = canvasTexture(512, 512, (x, w, h) => {
    x.fillStyle = '#e8e6dc';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#d8431c';
    x.fillRect(0, 0, w, 90);
    x.fillStyle = '#fff';
    x.font = '700 52px Arial';
    x.fillText('SCROLL 36K', 24, 64);
    x.fillStyle = '#222';
    x.font = '600 34px Arial';
    ['R-410A   1 PH 60 HZ', 'LRA 82   RLA 14.1', 'OIL POE 42 OZ'].forEach((s, i) => x.fillText(s, 24, 160 + i * 60));
    for (let i = 0; i < 60; i++) x.fillRect(24 + i * 7.6, 350, 2 + ((i * 7) % 4), 110);
  });
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.2075, 0.2075, 0.17, 32, 1, true, -0.62, 0.8), std('#fff', 0.5, 0, { map: tag }));
  lab.position.y = 0.48;
  comp.add(lab);

  // Cable gland, terminal cover, mounting flange and the rolled band under the cap.
  add(comp, cyl(0.026, 0.051, 6), M.rubber, 0.116, 0.50, 0.218, [Math.PI / 2, 0.45, 0]);
  for (const y of [0.455, 0.545]) screw(comp, 0.108, y, 0.214, [Math.PI / 2, 0.45, 0], 0.007);
  for (const y of [0.328, 0.625]) add(comp, cyl(0.207, 0.004, 64), M.plastic, 0, y, 0);
  add(comp, cyl(0.048, 0.027, 32), M.braze, 0, 0.758, 0);
  add(comp, cyl(0.03, 0.03, 24), M.copper, 0, 0.783, 0);
  for (const x of [-0.38, 0.19]) {
    add(base, rbox(0.058, 0.019, 1.01, 0.009, 1), M.pan, x, 0.105, 0);
  }
  for (const x of [-0.49, -0.02, 0.44]) {
    add(base, cyl(0.022, 0.003, 24), M.rubber, x, 0.105, 0.6);
    add(base, cyl(0.015, 0.004, 24), M.pan, x, 0.106, 0.6);
  }

  /* Refrigerant circuit */
  const lines = part('lines');
  const joint = (x: number, y: number, z: number, r = 0.021, rot?: P3) => add(lines, lathe([[r * 0.8, -0.03], [r * 1.18, -0.026], [r * 1.18, 0.026], [r * 0.8, 0.03]], 32), M.braze, x, y, z, rot);
  add(lines, bent([[-0.2, 0.74, -0.02], [-0.2, 0.93, -0.02], [0.02, 0.93, -0.02], [0.02, 0.93, -0.3], [0.02, 0.3, -0.3], [0.3, 0.3, -0.3], [0.59, 0.3, -0.3]], 0.019, 0.075), M.copper);
  joint(-0.2, 0.8, -0.02);
  add(lines, bent([[-0.05, 0.26, 0.12], [0.08, 0.26, 0.2], [0.08, 0.72, 0.2], [0.08, 0.72, 0.02], [0.2, 0.72, 0.02], [0.2, 0.2, 0.02], [0.2, 0.2, 0.42], [0.62, 0.2, 0.42], [0.82, 0.2, 0.42]], 0.026, 0.07), own('line', M.copper));
  joint(0.08, 0.5, 0.2, 0.028);
  // Collector and soldered flare on the return side of the fin stack.
  add(lines, cyl(0.032, 0.55), M.copper, 0.51, 0.449, -0.3);
  for (const y of [0.18, 0.3, 0.717]) {
    add(lines, cyl(0.04, 0.022), M.braze, 0.51, y, -0.3);
    add(lines, cyl(0.017, 0.082), M.copper, 0.55, y, -0.3, [0, 0, Math.PI / 2]);
  }
  for (const x of [0.08, 0.2]) {
    add(lines, cyl(0.031, 0.021), M.braze, x, 0.65, x === 0.08 ? 0.2 : 0.02);
  }
  add(lines, lathe([[0.012, -0.13], [0.03, -0.11], [0.044, -0.085], [0.046, 0.085], [0.03, 0.11], [0.012, 0.13]], 48), M.paint, 0.36, 0.145, 0.5, [0, 0, Math.PI / 2]);
  add(lines, bent([[-0.06, 0.145, 0.5], [0.24, 0.145, 0.5]], 0.012), M.copper);
  add(lines, bent([[0.48, 0.145, 0.5], [0.82, 0.145, 0.5]], 0.012), M.copper);
  for (const [z, y, k] of [[0.42, 0.2, 1.15], [0.5, 0.145, 0.8]]) {
    add(lines, rbox(0.075 * k, 0.065 * k, 0.065 * k, 0.012, 3), M.brass, 0.7, y, z);
    add(lines, cyl(0.022 * k, 0.07 * k, 6), M.brass, 0.7, y + 0.06 * k, z);
    add(lines, cyl(0.013 * k, 0.05, 24), M.brass, 0.7, y, z + 0.05 * k, [Math.PI / 2, 0, 0]);
  }

  // A return bend joins the liquid line to the coil instead of ending in midair.
  add(lines, bent([[-0.06, 0.145, 0.5], [-0.48, 0.145, 0.5], [-0.48, 0.18, 0.59], [-0.59, 0.18, 0.59]], 0.012, 0.016), M.copper);
  const alongX: P3 = [0, 0, Math.PI / 2];
  joint(-0.06, 0.145, 0.5, 0.013, alongX);
  joint(0.22, 0.145, 0.5, 0.013, alongX);
  joint(0.5, 0.145, 0.5, 0.013, alongX);
  // Rubber insulation leaves the flare and the service valves visible.
  add(lines, cyl(0.044, 0.28, 32), M.foam, 0.415, 0.2, 0.42, alongX);
  for (const x of [0.297, 0.532]) add(lines, cyl(0.046, 0.013), M.plastic, x, 0.2, 0.42, alongX);
  add(lines, cyl(0.047, 0.099, 36), M.plastic, 0.36, 0.145, 0.5, alongX);
  for (const x of [0.301, 0.419]) add(lines, cyl(0.047, 0.008, 36), M.pan, x, 0.145, 0.5, alongX);
  for (const [z, y, k] of [[0.42, 0.2, 1.15], [0.5, 0.145, 0.8]]) {
    add(lines, cyl(0.031 * k, 0.042, 6), M.brass, 0.758, y, z, alongX);
    add(lines, cyl(0.027 * k, 0.023, 6), M.braze, 0.7, y + 0.101 * k, z);
    add(lines, cyl(0.02 * k, 0.018, 6), M.brass, 0.7, y, z + 0.078 * k, [Math.PI / 2, 0, 0]);
    for (const x of [0.79, 0.801, 0.812]) add(lines, cyl(0.019 * k, 0.004, 20), M.braze, x, y, z, alongX);
    add(lines, cyl(0.015 * k, 0.006, 20), M.wire, 0.822, y, z, alongX);
  }
  for (const y of [0.33, 0.55]) add(lines, cyl(0.03, 0.012, 24), M.braze, 0.2, y, 0.02);

  /* Control box */
  const box = part('electrics');
  const bx = 0.47;
  const bz = 0.36;
  add(box, rbox(0.42, 0.66, 0.012, 0.004), M.galv, bx, 1.02, bz);
  for (const x of [-0.206, 0.206]) add(box, rbox(0.01, 0.66, 0.15, 0.003), M.galv, bx + x, 1.02, bz + 0.07);
  add(box, rbox(0.42, 0.01, 0.15, 0.003), M.galv, bx, 0.695, bz + 0.07);
  // Knockouts pressed into the backplate and a lead-through in the lower lip.
  const forward: P3 = [Math.PI / 2, 0, 0];
  for (const x of [0.305, 0.635]) {
    for (const y of [0.734, 1.31]) screw(box, x, y, bz + 0.006, forward, 0.009);
    for (const y of [1.209, 1.252]) add(box, cyl(0.014, 0.003, 16), M.pan, x, y, bz + 0.007, forward);
  }
  add(box, rbox(0.39, 0.012, 0.025, 0.003), M.galv, bx, 1.346, bz + 0.022);
  add(box, cyl(0.025, 0.023), M.rubber, 0.568, 0.695, 0.429);
  add(box, cyl(0.016, 0.025), M.wire, 0.568, 0.695, 0.429);
  add(box, rbox(0.046, 0.039, 0.026, 0.003), M.white, 0.456, 1.239, 0.379);
  for (const x of [0.447, 0.456, 0.465]) add(box, cyl(0.003, 0.009, 8), M.brass, x, 1.239, 0.395, forward);
  const cap = own('capacitor', std('#d3d7d8', 0.22, 0.95));
  const oval = new THREE.Shape();
  oval.absarc(-0.018, 0, 0.056, Math.PI / 2, (Math.PI * 3) / 2);
  oval.absarc(0.018, 0, 0.056, -Math.PI / 2, Math.PI / 2);
  const capGeo = new THREE.ExtrudeGeometry(oval, { depth: 0.24, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 4, curveSegments: 40 });
  capGeo.rotateX(-Math.PI / 2);
  add(box, capGeo, cap, bx - 0.105, 0.77, bz + 0.08);
  add(box, new THREE.TorusGeometry(0.066, 0.005, 8, 48).scale(1.22, 1, 1), cap, bx - 0.105, 1.012, bz + 0.08, [Math.PI / 2, 0, 0]);
  const capTag = canvasTexture(512, 640, (x, w, h) => {
    x.fillStyle = '#f0eee6';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#111';
    x.font = '700 74px Arial';
    x.fillText('45 + 5 µF', 40, 110);
    x.font = '600 46px Arial';
    ['440 VAC', '50/60 Hz', 'LA SERIES', 'DUAL RUN'].forEach((s, i) => x.fillText(s, 40, 200 + i * 76));
    x.fillStyle = '#c45723';
    x.fillRect(40, 466, 432, 20);
    x.fillStyle = '#222';
    for (let i = 0; i < 65; i++) x.fillRect(40 + i * 6.5, 508, 1 + (i * 3) % 5, 92);
    x.fillRect(40, 134, w - 80, 5);
  });
  add(box, new THREE.PlaneGeometry(0.073, 0.108), std('#fff', 0.45, 0, { map: capTag }), bx - 0.105, 0.863, bz + 0.1428);

  // The retainer follows the oval capacitor case instead of passing through it.
  for (const x of [0.347, 0.383]) {
    const arc = new THREE.CylinderGeometry(0.064, 0.064, 0.028, 18, 1, true, x < 0.36 ? -Math.PI / 2 : 0, Math.PI / 2);
    add(box, arc, M.galv, x, 0.937, bz + 0.08);
  }
  add(box, new THREE.BoxGeometry(0.036, 0.028, 0.003), M.galv, 0.365, 0.937, bz + 0.144);
  for (const x of [0.283, 0.447]) {
    add(box, new THREE.BoxGeometry(0.003, 0.028, 0.074), M.galv, x, 0.937, bz + 0.043);
    add(box, rbox(0.023, 0.028, 0.004, 0.002, 1), M.galv, x, 0.937, bz + 0.009);
    screw(box, x, 0.937, bz + 0.011, forward, 0.006);
  }
  for (const x of [-0.035, 0, 0.035]) {
    add(box, cyl(0.013, 0.012, 24), M.plastic, bx - 0.105 + x, 1.022, bz + 0.08);
    for (const z of [-0.006, 0.006]) add(box, rbox(0.012, 0.03, 0.002, 0.0008, 1), M.brass, bx - 0.105 + x, 1.04, bz + 0.08 + z);
  }
  for (const x of [0.33, 0.365, 0.4]) {
    add(box, rbox(0.017, 0.019, 0.012, 0.003, 1), M.brass, x, 1.046, 0.44);
    add(box, cyl(0.009, 0.019, 12), M.rubber, x, 1.06, 0.44);
  }
  // Contactor
  const conM = own('contactor', M.plastic);
  add(box, rbox(0.13, 0.15, 0.08, 0.008), conM, bx + 0.1, 0.86, bz + 0.05);
  add(box, rbox(0.1, 0.07, 0.03, 0.006), own('contactor', std('#c9b58a', 0.6)), bx + 0.1, 0.86, bz + 0.1);
  for (const x of [-0.035, 0.035])
    for (const y of [-0.055, 0.055]) {
      add(box, rbox(0.036, 0.026, 0.02, 0.003), M.brass, bx + 0.1 + x, 0.86 + y, bz + 0.095);
      add(box, cyl(0.01, 0.012, 20), M.steel, bx + 0.1 + x, 0.86 + y, bz + 0.108, [Math.PI / 2, 0, 0]);
    }
  for (const x of [0.535, 0.605]) for (const y of [0.805, 0.915]) {
    add(box, new THREE.BoxGeometry(0.015, 0.003, 0.002), M.wire, x, y, bz + 0.115, [0, 0, 0.55]);
    add(box, new THREE.BoxGeometry(0.015, 0.003, 0.002), M.wire, x, y, bz + 0.115, [0, 0, 2.12]);
  }
  for (const x of [0.52, 0.57, 0.62]) add(box, rbox(0.006, 0.14, 0.038, 0.002, 1), conM, x, 0.86, 0.461);
  add(box, rbox(0.042, 0.047, 0.014, 0.003, 1), M.wire, 0.57, 0.86, 0.49);
  add(box, rbox(0.028, 0.027, 0.009, 0.001, 1), M.pan, 0.57, 0.86, 0.499);
  for (const x of [0.53, 0.61]) {
    for (const y of [0.765, 0.955]) screw(box, x, y, 0.367, forward, 0.009);
  }
  // Lead from the compressor stays on the base as the service box slides out.
  add(lines, pipe([[0.568, 0.68, 0.429], [0.53, 0.594, 0.447], [0.364, 0.582, 0.43],
    [0.26, 0.52, 0.405], [0.065, 0.46, 0.377], [-0.059, 0.495, 0.261],
    [-0.084, 0.5, 0.20]], 0.011, 0.45, 54, 9), M.rubber);
  add(lines, cyl(0.02, 0.035, 8), M.plastic, 0.568, 0.669, 0.429);
  add(lines, cyl(0.014, 0.02, 8), M.pan, 0.568, 0.685, 0.429);
  const insulation = new Set([M.wire, M.plastic, M.white, M.rubber, M.foam]);
  const wire = (color: string, pts: P3[]) => {
    const jacket = std(color, 0.5);
    insulation.add(jacket);
    add(box, pipe(pts, 0.0062, 0.5, 48, 8), jacket);
  };
  const cx = bx - 0.105;
  const kx = bx + 0.1;
  wire('#2456b8', [[cx - 0.035, 1.05, bz + 0.08], [cx - 0.05, 1.13, bz + 0.1], [cx + 0.05, 1.19, bz + 0.1], [kx - 0.06, 1.08, bz + 0.12], [kx - 0.035, 0.93, bz + 0.105]]);
  wire('#e0b22a', [[cx, 1.05, bz + 0.08], [cx + 0.01, 1.12, bz + 0.09], [cx + 0.09, 1.16, bz + 0.09], [kx + 0.02, 1.06, bz + 0.115], [kx + 0.035, 0.93, bz + 0.105]]);
  wire('#b5301c', [[cx + 0.035, 1.05, bz + 0.08], [cx + 0.05, 1.1, bz + 0.07], [cx + 0.06, 1.0, bz + 0.05], [cx + 0.085, 0.8, bz + 0.06], [kx - 0.035, 0.76, bz + 0.09], [kx - 0.035, 0.795, bz + 0.105]]);
  wire('#17191a', [[kx + 0.035, 0.795, bz + 0.105], [kx + 0.05, 0.73, bz + 0.09], [0.568, 0.695, 0.429]]);
  wire('#2f7a45', [[bx + 0.17, 1.26, bz + 0.012], [bx + 0.12, 1.2, bz + 0.05], [bx + 0.05, 1.24, bz + 0.05], [bx - 0.12, 1.26, bz + 0.03], [bx - 0.16, 1.32, bz + 0.012]]);
  screw(box, bx + 0.17, 1.27, bz + 0.006, [Math.PI / 2, 0, 0], 0.011);
  // Loom between the removable fan plug and the terminal block.
  add(box, pipe([[0.456, 1.239, 0.396], [0.43, 1.212, 0.401], [0.462, 1.12, 0.405], [0.476, 1.019, 0.421], [0.501, 0.93, 0.439], [0.505, 0.867, 0.452]], 0.006, 0.38, 40, 8), M.rubber);
  add(box, rbox(0.026, 0.013, 0.059, 0.004, 1), M.plastic, 0.475, 1.026, 0.395);
  add(box, rbox(0.019, 0.028, 0.024, 0.002, 1), M.brass, 0.502, 0.867, 0.445);
  screw(box, bx - 0.16, 1.32, bz + 0.006, forward, 0.009);
  const scheme = canvasTexture(512, 512, (x, w, h) => {
    x.fillStyle = '#f3f1ea';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#262928';
    x.font = 'bold 47px Arial';
    x.fillText('LA–36    /    REV B', 24, 62);
    x.fillRect(22, 82, 468, 5);
    x.font = 'bold 30px Arial';
    x.fillText('COMPONENT INDEX', 24, 133);
    x.font = '28px monospace';
    ['01   FAN MOTOR', '02   CONTACTOR', '03   CAPACITOR', '04   COMPRESSOR'].forEach((s, i) => {
      x.fillText(s, 32, 196 + i * 54);
      x.fillRect(24, 210 + i * 54, 464, 2);
    });
    x.fillStyle = '#de692d';
    x.fillRect(24, 410, 464, 68);
    x.fillStyle = '#17191a';
    x.font = 'bold 32px Arial';
    x.fillText('SERVICE PANEL', 46, 455);
  });
  add(box, new THREE.PlaneGeometry(0.15, 0.15), std('#fff', 0.6, 0, { map: scheme }), bx + 0.1, 1.09, bz + 0.0075);

  // Hundreds of small meshes become a few draw calls per movable part.
  // Non-highlighted clips, grommets and wire jackets share one pass per moving assembly.
  const polymer = std('#fff', 0.59, 0, { vertexColors: true });
  const pack = (group: THREE.Object3D, skip?: THREE.Object3D) => {
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert();
    const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const gone: THREE.Mesh[] = [];
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
      for (let p: THREE.Object3D | null = o; p && p !== group; p = p.parent) if (p === skip) return;
      const g = (o.geometry as THREE.BufferGeometry).index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
      let m = o.material as Mat;
      if (insulation.has(m)) {
        const rgb = new Float32Array(g.getAttribute('position').count * 3);
        for (let i = 0; i < rgb.length; i += 3) m.color.toArray(rgb, i);
        g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
        m = polymer;
      }
      by.set(m, [...(by.get(m) ?? []), g]);
      gone.push(o);
    });
    gone.forEach((o) => {
      o.removeFromParent();
      o.geometry.dispose();
    });
    by.forEach((list, m) => {
      const o = new THREE.Mesh(mergeGeometries(list), m);
      o.castShadow = o.receiveShadow = true;
      group.add(o);
      list.forEach((g) => g.dispose());
    });
  };
  pack(spin);
  Object.values(parts).forEach((g) => pack(g, spin));

  const guardMeshes: THREE.Object3D[] = [];
  parts.guard.traverse((o) => { if (o.castShadow) guardMeshes.push(o); });

  const seg = (k: number, a: number, b: number) => THREE.MathUtils.smoothstep(k, a, b);
  /** Where a price label points, in the space of the part that carries it. */
  const anchors: Record<Part, [Name, THREE.Vector3]> = {
    fan: ['fan', V(0.1, H - 0.2, 0.05)],
    capacitor: ['electrics', V(cx + 0.05, 0.96, bz + 0.12)],
    contactor: ['electrics', V(kx + 0.05, 0.86, bz + 0.11)],
    line: ['lines', V(0.5, 0.22, 0.44)],
    compressor: ['compressor', V(-0.15, 0.58, 0.14)],
    coil: ['coil', V(-c, 1.2, 0.2)],
  };

  return {
    root,
    spin,
    anchor: (n: Part, out: THREE.Vector3) => parts[anchors[n][0]].localToWorld(out.copy(anchors[n][1])),
    /** Weight of red per part. Several can be non-zero while one fault hands over to the next. */
    mark(weight: Partial<Record<Part, number>>) {
      for (const n of Object.keys(faults) as Part[])
        faults[n].forEach((m) => {
          const k = weight[n] ?? 0;
          m.color.lerpColors(m.userData.base, FAULT, k * 0.88);
          m.metalness = m.userData.metal * (1 - 0.3 * k);
          // The fin texture darkens the red, so the coil needs more glow to read as the fault.
          m.emissive.copy(FAULT).multiplyScalar(k * (m.map ? 0.42 : 0.065));
        });
    },
    /** 0 closed, 1 fully apart. Order follows how a technician opens it. */
    explode(k: number) {
      parts.door.position.set(1.05 * seg(k, 0, 0.35), 0, 0.55 * seg(k, 0, 0.3));
      parts.front.position.set(-1.35 * seg(k, 0.05, 0.45), 0, 0.75 * seg(k, 0.05, 0.35));
      const up = seg(k, 0.2, 0.65);
      parts.guard.position.y = 1.12 * up;
      // Once lifted, thin guard wires print rings on the lid and blades instead of a soft shadow.
      for (const m of guardMeshes) m.castShadow = k < 0.02;
      parts.lid.position.y = 0.86 * up;
      parts.fan.position.y = 0.52 * up;
      parts.left.position.x = -0.6 * seg(k, 0.35, 0.8);
      parts.right.position.x = 0.8 * seg(k, 0.35, 0.8);
      parts.back.position.z = -0.8 * seg(k, 0.35, 0.8);
      parts.electrics.position.set(0.28 * seg(k, 0.55, 1), 0, 0.12 * seg(k, 0.55, 1));
      parts.coil.position.z = -0.36 * seg(k, 0.5, 1);
    },
  };
}
