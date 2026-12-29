import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Part } from '../data/faults';

type P3 = [number, number, number];
type Mat = THREE.MeshPhysicalMaterial;
type Name = 'base' | 'left' | 'right' | 'back' | 'front' | 'door' | 'posts' | 'coil' | 'lid' | 'guard' | 'fan' | 'compressor' | 'lines' | 'electrics';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FAULT = new THREE.Color('#ff3b14');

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
    for (let i = 0; i < n * n; i++) {
      const v = 118 + Math.random() * 20;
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
    paint: std('#c9ccc6', 0.42, 0, { clearcoat: 0.25, clearcoatRoughness: 0.4, bumpMap: peel, bumpScale: 0.25 }),
    louver: std('#b9bdb7', 0.45, 0, { clearcoat: 0.2, clearcoatRoughness: 0.45 }),
    pan: std('#8d928f', 0.5, 0.2),
    galv: std('#b4b9bb', 0.38, 0.9),
    alu: std('#c8ccce', 0.34, 0.95),
    copper: std('#c4703f', 0.24, 1),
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
    add(g, cyl(s * 1.5, 0.004, 24), M.steel, 0, 0.002, 0);
    add(g, cyl(s, 0.014, 6), M.steel, 0, 0.009, 0);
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
  const slatGeo = (w: number) => {
    const g = new THREE.ExtrudeGeometry(prof, { depth: w, bevelEnabled: false, curveSegments: 5 });
    g.translate(0, 0, -w / 2);
    g.rotateY(-Math.PI / 2);
    return g;
  };
  const panel = (p: THREE.Object3D, w: number, cx = 0) => {
    const n = 33;
    inst(p, slatGeo(w - 0.04), M.louver, n, (d, i) => d.position.set(cx, 0.185 + i * 0.0385, 0.004));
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
  add(fan, pipe([[0.1, H - 0.26, 0.05], [0.24, H - 0.3, 0.12], [0.36, H - 0.3, 0.24], [0.42, H - 0.36, 0.32]], 0.011), M.plastic);

  /* Compressor */
  const comp = part('compressor');
  comp.position.set(-0.2, 0, -0.02);
  add(comp, lathe([[0, 0.1], [0.15, 0.1], [0.19, 0.115], [0.205, 0.15], [0.206, 0.33], [0.213, 0.337], [0.213, 0.35], [0.206, 0.357], [0.206, 0.6], [0.213, 0.607], [0.213, 0.62], [0.2, 0.632], [0.185, 0.69], [0.14, 0.735], [0.07, 0.755], [0, 0.76]], 72), own('compressor', M.black));
  add(comp, new THREE.TorusGeometry(0.2115, 0.006, 10, 96), std('#2c2a27', 0.75, 0.3), 0, 0.343, 0, [Math.PI / 2, 0, 0]);
  add(comp, new THREE.TorusGeometry(0.2115, 0.006, 10, 96), std('#2c2a27', 0.75, 0.3), 0, 0.613, 0, [Math.PI / 2, 0, 0]);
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
    ['R-410A   3 PH LOCK', 'LRA 82   RLA 14.1', 'OIL POE 42 OZ'].forEach((s, i) => x.fillText(s, 24, 160 + i * 60));
    for (let i = 0; i < 60; i++) x.fillRect(24 + i * 7.6, 350, 2 + ((i * 7) % 4), 110);
  });
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.2075, 0.2075, 0.17, 32, 1, true, -0.62, 0.8), std('#fff', 0.5, 0, { map: tag }));
  lab.position.y = 0.48;
  comp.add(lab);

  /* Refrigerant circuit */
  const lines = part('lines');
  const joint = (x: number, y: number, z: number, r = 0.021, rot?: P3) => add(lines, lathe([[r * 0.8, -0.03], [r * 1.18, -0.026], [r * 1.18, 0.026], [r * 0.8, 0.03]], 32), M.braze, x, y, z, rot);
  add(lines, bent([[-0.2, 0.74, -0.02], [-0.2, 0.93, -0.02], [0.02, 0.93, -0.02], [0.02, 0.93, -0.3], [0.02, 0.3, -0.3], [0.3, 0.3, -0.3], [0.5, 0.3, -0.3]], 0.019, 0.075), M.copper);
  joint(-0.2, 0.8, -0.02);
  add(lines, bent([[-0.05, 0.26, 0.12], [0.08, 0.26, 0.2], [0.08, 0.72, 0.2], [0.08, 0.72, 0.02], [0.2, 0.72, 0.02], [0.2, 0.2, 0.02], [0.2, 0.2, 0.42], [0.62, 0.2, 0.42], [0.82, 0.2, 0.42]], 0.026, 0.07), own('line', M.copper));
  joint(0.08, 0.5, 0.2, 0.028);
  add(lines, lathe([[0.012, -0.13], [0.03, -0.11], [0.044, -0.085], [0.046, 0.085], [0.03, 0.11], [0.012, 0.13]], 48), M.paint, 0.36, 0.145, 0.5, [0, 0, Math.PI / 2]);
  add(lines, bent([[-0.06, 0.145, 0.5], [0.24, 0.145, 0.5]], 0.012), M.copper);
  add(lines, bent([[0.48, 0.145, 0.5], [0.82, 0.145, 0.5]], 0.012), M.copper);
  for (const [z, y, k] of [[0.42, 0.2, 1.15], [0.5, 0.145, 0.8]]) {
    add(lines, rbox(0.075 * k, 0.065 * k, 0.065 * k, 0.012, 3), M.brass, 0.7, y, z);
    add(lines, cyl(0.022 * k, 0.07 * k, 6), M.brass, 0.7, y + 0.06 * k, z);
    add(lines, cyl(0.013 * k, 0.05, 24), M.brass, 0.7, y, z + 0.05 * k, [Math.PI / 2, 0, 0]);
  }

  /* Control box */
  const box = part('electrics');
  const bx = 0.47;
  const bz = 0.36;
  add(box, rbox(0.42, 0.66, 0.012, 0.004), M.galv, bx, 1.02, bz);
  for (const x of [-0.206, 0.206]) add(box, rbox(0.01, 0.66, 0.15, 0.003), M.galv, bx + x, 1.02, bz + 0.07);
  add(box, rbox(0.42, 0.01, 0.15, 0.003), M.galv, bx, 0.695, bz + 0.07);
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
    ['440 VAC', '50/60 Hz', 'PROTECTED', 'DISCHARGE', 'BEFORE SERVICE'].forEach((s, i) => x.fillText(s, 40, 200 + i * 76));
    x.fillRect(40, 134, w - 80, 5);
  });
  add(box, new THREE.PlaneGeometry(0.075, 0.13), std('#fff', 0.45, 0, { map: capTag }), bx - 0.105, 0.89, bz + 0.1428);
  
  add(box, rbox(0.15, 0.022, 0.128, 0.004), M.galv, bx - 0.105, 0.93, bz + 0.078);
  for (const x of [-0.035, 0, 0.035]) {
    add(box, cyl(0.013, 0.012, 24), M.plastic, bx - 0.105 + x, 1.022, bz + 0.08);
    for (const z of [-0.006, 0.006]) add(box, rbox(0.012, 0.03, 0.002, 0.0008, 1), M.brass, bx - 0.105 + x, 1.04, bz + 0.08 + z);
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
  const wire = (color: string, pts: P3[]) => add(box, pipe(pts, 0.0062, 0.5, 48, 8), std(color, 0.5, 0, { clearcoat: 0.3 }));
  const cx = bx - 0.105;
  const kx = bx + 0.1;
  wire('#2456b8', [[cx - 0.035, 1.05, bz + 0.08], [cx - 0.05, 1.13, bz + 0.1], [cx + 0.05, 1.19, bz + 0.1], [kx - 0.06, 1.08, bz + 0.12], [kx - 0.035, 0.93, bz + 0.105]]);
  wire('#e0b22a', [[cx, 1.05, bz + 0.08], [cx + 0.01, 1.12, bz + 0.09], [cx + 0.09, 1.16, bz + 0.09], [kx + 0.02, 1.06, bz + 0.115], [kx + 0.035, 0.93, bz + 0.105]]);
  wire('#b5301c', [[cx + 0.035, 1.05, bz + 0.08], [cx + 0.05, 1.1, bz + 0.07], [cx + 0.06, 1.0, bz + 0.05], [cx + 0.085, 0.8, bz + 0.06], [kx - 0.035, 0.76, bz + 0.09], [kx - 0.035, 0.795, bz + 0.105]]);
  wire('#17191a', [[kx + 0.035, 0.795, bz + 0.105], [kx + 0.05, 0.73, bz + 0.09], [kx + 0.02, 0.66, bz + 0.05], [bx, 0.55, bz - 0.02], [0.1, 0.52, 0.22], [-0.08, 0.5, 0.2]]);
  wire('#2f7a45', [[bx + 0.17, 1.26, bz + 0.012], [bx + 0.12, 1.2, bz + 0.05], [bx + 0.05, 1.24, bz + 0.05], [bx - 0.12, 1.26, bz + 0.03], [bx - 0.16, 1.32, bz + 0.012]]);
  screw(box, bx + 0.17, 1.27, bz + 0.006, [Math.PI / 2, 0, 0], 0.011);
  const scheme = canvasTexture(512, 512, (x, w, h) => {
    x.fillStyle = '#f3f1ea';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#222';
    x.lineWidth = 5;
    x.strokeRect(20, 20, w - 40, h - 40);
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      x.moveTo(60, 100 + i * 80);
      x.lineTo(180 + ((i * 53) % 90), 100 + i * 80);
      x.arc(230 + ((i * 53) % 90), 100 + i * 80, 24, Math.PI, Math.PI * 3);
      x.moveTo(254 + ((i * 53) % 90), 100 + i * 80);
      x.lineTo(450, 100 + i * 80);
      x.stroke();
    }
  });
  add(box, new THREE.PlaneGeometry(0.15, 0.15), std('#fff', 0.6, 0, { map: scheme }), bx + 0.1, 1.09, bz + 0.0075);

  // Hundreds of small meshes become a few draw calls per movable part.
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
      const m = o.material as THREE.Material;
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
          m.color.lerpColors(m.userData.base, FAULT, k);
          m.metalness = m.userData.metal * (1 - 0.5 * k);
          m.emissive.copy(FAULT).multiplyScalar(k * 0.16);
        });
    },
    /** 0 closed, 1 fully apart. Order follows how a technician opens it. */
    explode(k: number) {
      parts.door.position.set(1.05 * seg(k, 0, 0.35), 0, 0.55 * seg(k, 0, 0.3));
      parts.front.position.set(-1.35 * seg(k, 0.05, 0.45), 0, 0.75 * seg(k, 0.05, 0.35));
      const up = seg(k, 0.2, 0.65);
      parts.guard.position.y = 1.12 * up;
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
