import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Part } from '../data/faults';

type View = { at: [number, number, number]; from: [number, number, number] };

/** Where the camera stands for each fault. `null` is the whole yard. */
const VIEWS: Record<Part | 'all' | 'inside', View> = {
  all: { at: [-0.06, 0.85, 0], from: [-2.7, 2.95, 4.65] },
  inside: { at: [-0.3, 0.9, 0], from: [0.85, 1.95, 4.9] },
  capacitor: { at: [0.32, 0.98, 0.3], from: [-0.2, 1.65, 3.5] },
  fan: { at: [0, 1.75, 0], from: [-0.9, 4.1, 2.65] },
  condenser: { at: [0, 0.95, 0.1], from: [-1.9, 1.6, 4.0] },
  control: { at: [2.98, 1.62, -1.0], from: [2.81, 1.75, 0.45] },
  coil: { at: [4.15, 1.4, 0], from: [3.3, 1.8, 3.9] },
  drain: { at: [4.35, 0.75, 0.1], from: [3.5, 1.5, 3.9] },
};
const FAULT = new THREE.Color('#d2321a');
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function noise(size: number, low: number, u: number, v = u) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const d = g.createImageData(size, size);
  let s = 7;
  for (let i = 0; i < d.data.length; i += 4) {
    s = (s * 16807) % 2147483647;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = low + (s / 2147483647) * (255 - low);
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(u, v);
  return t;
}

export function createScene(canvas: HTMLCanvasElement, motion: MediaQueryList) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fcde3');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = 0.5;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

  const sun = new THREE.DirectionalLight('#fff0dc', 2.7);
  sun.position.set(-4.5, 7.5, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 6, top: 5, bottom: -3, near: 1, far: 24 });
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, new THREE.HemisphereLight('#cfe8f5', '#c39a78', 0.7));

  const mat = (color: string, roughness = 0.6, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    stucco: mat('#d8b697', 1, 0, { bumpMap: noise(256, 110, 26, 3.4), bumpScale: 1.1 }),
    ground: mat('#b89c84', 1, 0, { bumpMap: noise(256, 20, 60, 21), bumpScale: 2.6 }),
    concrete: mat('#bdb8ae', 0.95, 0, { bumpMap: noise(128, 150, 4), bumpScale: 0.6 }),
    white: mat('#f1f0ec', 0.9),
    floor: mat('#b9bcba', 0.85),
    wood: mat('#c79c68', 0.8),
    foam: mat('#e9b9a8', 0.95),
    shell: mat('#bdc9cb', 0.42, 0.25),
    slat: mat('#74898c', 0.4, 0.3),
    dark: mat('#23292b', 0.55, 0.3),
    steel: mat('#aab2b4', 0.32, 0.85),
    copper: mat('#b8693c', 0.3, 0.9),
    rubber: mat('#1d2224', 0.85),
    leaf: mat('#6f8f78', 0.7, 0, { side: THREE.DoubleSide }),
    pvc: mat('#eceee9', 0.45),
  };
  const add = (p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    p.add(o);
    return o;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r: number, h: number, s = 40) => new THREE.CylinderGeometry(r, r, h, s);
  const tube = (pts: number[][], r: number) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        pts.map((p) => new THREE.Vector3(...(p as [number, number, number]))),
        false,
        'catmullrom',
        0.12,
      ),
      90,
      r,
      12,
    );
  const group = (p: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };

  /* Parts that can fail get their own material, so one can turn red without touching the rest. */
  const faultMat: Record<Part, THREE.MeshStandardMaterial[]> = {
    capacitor: [],
    control: [],
    coil: [],
    drain: [],
    fan: [],
    condenser: [],
  };
  const own = (part: Part, base: THREE.MeshStandardMaterial) => {
    const m = base.clone();
    m.userData.base = m.color.clone();
    faultMat[part].push(m);
    return m;
  };

  /* Yard and house */
  add(scene, box(40, 0.2, 14), M.ground, -12, -0.1, 5.6);
  add(scene, box(24, 3.1, 0.3), M.stucco, -9.75, 1.55, -1.55);
  add(scene, box(24.1, 0.14, 0.44), M.concrete, -9.75, 3.17, -1.55);
  add(scene, box(1.9, 0.12, 1.9), M.concrete, 0, 0.06, 0);
  const layers: [number, THREE.Material][] = [
    [0.07, M.stucco],
    [0.16, M.foam],
    [0.05, M.wood],
    [0.06, M.white],
  ];
  let lx = 2.2;
  for (const [w, m] of layers) {
    add(scene, box(w, 3.1, 1.75), m, lx + w / 2, 1.55, -0.55);
    lx += w;
  }
  add(scene, box(8, 3.1, 0.2), M.white, 6.5, 1.55, -1.3);
  add(scene, box(8, 0.12, 5), M.floor, 6.54, 0.06, 1.1);

  /* Agave */
  const agave = group(scene, -1.42, 0, -0.75);
  for (let i = 0; i < 26; i++) {
    const k = i / 26;
    const leaf: THREE.Mesh = add(agave, new THREE.ConeGeometry(0.075, 0.95 - k * 0.3, 5), M.leaf);
    leaf.geometry.translate(0, 0.42 - k * 0.12, 0);
    leaf.scale.z = 0.35;
    leaf.rotation.set(0, i * 2.4, 0);
    leaf.rotateX(1.2 - k * 1.02);
  }

  agave.scale.setScalar(1.05);
  // Gravel around the pad, batched into a single draw call.
  const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat('#aa8261'), 260);
  const pebble = new THREE.Object3D();
  for (let i = 0; i < stones.count; i++) {
    const r = 0.012 + (i % 7) * 0.006;
    pebble.position.set(3 * Math.sin(i * 83.1), 0.004, 0.8 + 2.1 * Math.cos(i * 9.71));
    pebble.scale.set(r, r * 0.55, r * 1.5);
    pebble.rotation.y = i;
    pebble.updateMatrix();
    stones.setMatrixAt(i, pebble.matrix);
  }
  stones.castShadow = stones.receiveShadow = true;
  scene.add(stones);

  /* Outdoor unit */
  const unit = group(scene, 0, 0.12, 0);
  const S = 1.5;
  const H = 1.5;
  add(unit, box(S, 0.08, S), M.shell, 0, 0.04, 0);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) add(unit, box(0.07, H, 0.07), M.shell, (x * (S - 0.07)) / 2, H / 2, (z * (S - 0.07)) / 2);
  const panel = (parent: THREE.Object3D) => {
    const g = group(parent);
    const n = 24;
    const slats = new THREE.InstancedMesh(box(S - 0.14, 0.02, 0.055), M.slat, n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, 0, 0));
    for (let i = 0; i < n; i++)
      slats.setMatrixAt(i, m4.compose(new THREE.Vector3(0, 0.15 + i * 0.054, 0), q, new THREE.Vector3(1, 1, 1)));
    slats.castShadow = slats.receiveShadow = true;
    g.add(slats);
    for (const x of [-0.45, 0, 0.45]) add(g, box(0.025, H - 0.18, 0.02), M.shell, x, H / 2, 0.035);
    return g;
  };
  const front = group(unit, 0, 0, S / 2 - 0.03);
  panel(front);
  // An enamel maker's plate and captive fasteners on the removable grille.
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512;
  plateCanvas.height = 128;
  const ctx = plateCanvas.getContext('2d')!;
  ctx.fillStyle = '#10383d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ff9d59';
  ctx.beginPath();
  ctx.arc(68, 64, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px Arial';
  ctx.fillText('Loma Air', 126, 94);
  const logo = new THREE.CanvasTexture(plateCanvas);
  logo.colorSpace = THREE.SRGBColorSpace;
  add(front, box(0.46, 0.115, 0.02), mat('#fff', 0.5, 0, { map: logo }), 0, 1.17, 0.06);
  for (const x of [-0.6, 0.6]) {
    for (const y of [0.055, 1.495]) add(unit, cyl(0.018, 0.024, 6), M.steel, x, y, 0.758).rotation.x = Math.PI / 2;
  }
  const sideL = group(unit, -S / 2 + 0.03, 0, 0);
  sideL.rotation.y = -Math.PI / 2;
  panel(sideL);
  const sideR = group(unit, S / 2 - 0.03, 0, 0);
  sideR.rotation.y = Math.PI / 2;
  panel(sideR);

  const coilMat = own('condenser', mat('#4b5558', 0.5, 0.6));
  const coilFins = new THREE.InstancedMesh(box(0.012, H - 0.26, 0.09), coilMat, 180);
  const cm = new THREE.Matrix4();
  for (let i = 0; i < 180; i++) {
    const side = Math.floor(i / 60);
    const t = -0.6 + (i % 60) * (1.2 / 59);
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side === 1 ? 0 : Math.PI / 2, 0));
    const pos =
      side === 1 ? new THREE.Vector3(t, H / 2, -0.62) : new THREE.Vector3(side === 0 ? -0.62 : 0.62, H / 2, t);
    coilFins.setMatrixAt(i, cm.compose(pos, rot, new THREE.Vector3(1, 1, 1)));
  }
  coilFins.receiveShadow = true;
  unit.add(coilFins);
  const tubes = own('condenser', M.copper);
  for (let i = 0; i < 7; i++)
    add(
      unit,
      tube(
        [
          [-0.62, 0.25 + i * 0.17, 0.6],
          [-0.62, 0.25 + i * 0.17, -0.6],
          [0.62, 0.25 + i * 0.17, -0.6],
          [0.62, 0.25 + i * 0.17, 0.6],
        ],
        0.013,
      ),
      tubes,
    );

  const lid = group(unit, 0, H, 0);
  const plate = new THREE.Shape([
    new THREE.Vector2(-S / 2, -S / 2),
    new THREE.Vector2(S / 2, -S / 2),
    new THREE.Vector2(S / 2, S / 2),
    new THREE.Vector2(-S / 2, S / 2),
  ]);
  plate.holes.push(new THREE.Path().absarc(0, 0, 0.6, 0, Math.PI * 2));
  const lidMesh = add(
    lid,
    new THREE.ExtrudeGeometry(plate, {
      depth: 0.07,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
      curveSegments: 48,
    }),
    M.shell,
  );
  lidMesh.rotation.x = -Math.PI / 2;
  const guard = group(lid, 0, 0.1, 0);
  for (let i = 1; i <= 9; i++) {
    const ring = add(guard, new THREE.TorusGeometry(i * 0.066, 0.006, 6, 64), M.dark, 0, 0.05 - (i / 9) ** 2 * 0.05, 0);
    ring.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 12; i++) {
    const bar = add(guard, box(0.6, 0.009, 0.009), M.dark, 0, 0.03, 0);
    bar.geometry.translate(0.3, 0, 0);
    bar.rotation.y = (i * Math.PI) / 6;
  }
  const fanM = own('fan', mat('#8d979a', 0.4, 0.6));
  const fan = group(unit, 0, H - 0.08, 0);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Shape();
    s.moveTo(0.08, -0.05);
    s.quadraticCurveTo(0.35, -0.26, 0.55, -0.17);
    s.quadraticCurveTo(0.6, 0.05, 0.5, 0.19);
    s.quadraticCurveTo(0.3, 0.12, 0.08, 0.07);
    const arm = group(fan);
    arm.rotation.y = (i * Math.PI) / 2;
    const blade = add(
      arm,
      new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 16 }),
      fanM,
    );
    blade.rotation.set(-Math.PI / 2 + 0.32, 0, 0);
  }
  add(fan, cyl(0.09, 0.09), fanM);
  add(unit, cyl(0.13, 0.24), own('fan', mat('#59646a', 0.4, 0.6)), 0, H - 0.27, 0);
  for (let i = 0; i < 3; i++) {
    const a = add(unit, box(0.62, 0.018, 0.03), M.dark, 0, H - 0.2, 0);
    a.geometry.translate(0.31, 0, 0);
    a.rotation.y = 0.5 + (i * Math.PI * 2) / 3;
  }

  add(unit, new THREE.CapsuleGeometry(0.23, 0.42, 8, 32), M.rubber, -0.2, 0.55, 0.02);
  add(unit, cyl(0.27, 0.05), M.dark, -0.2, 0.13, 0.02);
  add(
    unit,
    tube(
      [
        [-0.2, 0.98, 0.02],
        [-0.2, 1.1, 0.05],
        [0.1, 1.12, 0.1],
        [0.42, 0.9, -0.1],
        [0.42, 0.3, -0.2],
      ],
      0.022,
    ),
    M.copper,
  );
  add(
    unit,
    tube(
      [
        [-0.05, 0.4, 0.15],
        [0.12, 0.32, 0.3],
        [0.42, 0.3, 0.1],
        [0.5, 0.3, -0.2],
      ],
      0.018,
    ),
    M.copper,
  );
  add(unit, box(0.44, 0.62, 0.05), M.steel, 0.36, 0.9, 0.3);
  const can = own('capacitor', mat('#d7dcdd', 0.22, 0.9));
  add(unit, cyl(0.085, 0.32), can, 0.26, 0.9, 0.42);
  add(unit, new THREE.TorusGeometry(0.083, 0.012, 10, 40), can, 0.26, 1.06, 0.42).rotation.x = Math.PI / 2;
  for (const x of [-0.035, 0.035]) add(unit, box(0.022, 0.07, 0.012), own('capacitor', M.steel), 0.26 + x, 1.1, 0.42);
  add(unit, box(0.2, 0.025, 0.02), M.dark, 0.26, 0.88, 0.5);
  add(unit, box(0.15, 0.17, 0.12), M.dark, 0.47, 1.0, 0.39);
  add(unit, box(0.1, 0.06, 0.13), M.steel, 0.47, 1.0, 0.4);
  add(
    unit,
    tube(
      [
        [0.225, 1.12, 0.42],
        [0.2, 1.24, 0.42],
        [0.4, 1.24, 0.42],
        [0.45, 1.09, 0.42],
      ],
      0.009,
    ),
    mat('#2b57a5', 0.6),
  );
  add(
    unit,
    tube(
      [
        [0.295, 1.12, 0.42],
        [0.31, 1.19, 0.44],
        [0.46, 1.19, 0.44],
        [0.5, 1.09, 0.42],
      ],
      0.009,
    ),
    mat('#d9b03a', 0.6),
  );

  /* Lines through the wall */
  add(
    scene,
    tube(
      [
        [0.7, 0.45, -0.3],
        [1.1, 0.42, -0.3],
        [1.6, 0.42, -0.35],
        [2.2, 0.42, -0.35],
        [3.1, 0.42, -0.35],
        [3.35, 0.55, -0.3],
        [3.4, 1.3, -0.25],
        [3.75, 1.36, -0.2],
      ],
      0.055,
    ),
    M.rubber,
  );
  add(
    scene,
    tube(
      [
        [0.7, 0.32, -0.18],
        [1.1, 0.27, -0.18],
        [1.6, 0.27, -0.22],
        [2.2, 0.27, -0.22],
        [3.2, 0.27, -0.22],
        [3.5, 0.4, -0.18],
        [3.54, 1.12, -0.14],
        [3.75, 1.2, -0.1],
      ],
      0.024,
    ),
    M.copper,
  );

  /* Indoor unit: frame is open at the front, door comes off */
  const inn = group(scene, 4.2, 0.12, -0.35);
  const W = 1.05;
  const T = 2.45;
  const D = 0.95;
  add(inn, box(0.04, T, D), M.shell, -W / 2, T / 2, 0);
  add(inn, box(0.04, T, D), M.shell, W / 2, T / 2, 0);
  add(inn, box(W, T, 0.04), M.steel, 0, T / 2, -D / 2);
  for (const y of [0.02, 0.62, 1.62, T]) add(inn, box(W, 0.04, D), M.shell, 0, y, 0);
  add(inn, box(0.72, 0.7, 0.68), M.steel, 0, T + 0.36, 0);
  const door = group(inn, 0, 0, D / 2 + 0.02);
  add(door, box(W + 0.03, 1.0, 0.035), M.shell, 0, 1.12, 0);
  add(door, box(0.24, 0.035, 0.03), M.dark, 0, 1.5, 0.025);
  add(inn, box(W + 0.03, 0.8, 0.035), M.shell, 0, 2.05, D / 2 + 0.02);
  for (let i = 0; i < 7; i++) add(inn, box(0.6, 0.018, 0.02), M.dark, 0, 1.85 + i * 0.06, D / 2 + 0.035);
  add(inn, box(W - 0.1, 0.5, 0.05), mat('#dfe6e4', 0.95), 0, 0.32, D / 2 - 0.04);
  for (let i = 0; i < 14; i++) add(inn, box(0.012, 0.46, 0.03), M.steel, -0.44 + i * 0.068, 0.32, D / 2 - 0.005);
  const evap = own('coil', mat('#9fb0b5', 0.35, 0.75));
  const evapCu = own('coil', M.copper);
  for (const s of [-1, 1]) {
    const slab = group(inn, s * 0.2, 1.14, 0.02);
    slab.rotation.z = s * 0.36;
    const fins = new THREE.InstancedMesh(box(0.09, 0.8, 0.008), evap, 44);
    for (let i = 0; i < 44; i++) fins.setMatrixAt(i, cm.makeTranslation(0, 0, -0.36 + i * 0.0168));
    fins.castShadow = true;
    slab.add(fins);
    for (let i = 0; i < 6; i++) {
      const u = add(slab, new THREE.TorusGeometry(0.045, 0.013, 8, 20, Math.PI), evapCu, 0, -0.32 + i * 0.128, 0.375);
      u.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    }
  }
  const pan = own('drain', M.pvc);
  add(inn, box(W - 0.1, 0.03, D - 0.1), pan, 0, 0.67, 0);
  add(inn, box(W - 0.1, 0.09, 0.03), pan, 0, 0.71, D / 2 - 0.06);
  add(
    inn,
    tube(
      [
        [W / 2 - 0.05, 0.7, 0.3],
        [W / 2 + 0.2, 0.7, 0.3],
        [W / 2 + 0.24, 0.62, 0.3],
        [W / 2 + 0.24, 0.05, 0.3],
      ],
      0.035,
    ),
    own('drain', M.pvc),
  );
  const puddle = add(
    scene,
    new THREE.CircleGeometry(0.5, 48),
    mat('#8fb6c4', 0.04, 0.1, { transparent: true, opacity: 0 }),
    4.75,
    0.125,
    0.55,
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(1.25, 0.7, 1);
  puddle.castShadow = false;

  /* Thermostat */
  const stat = group(scene, 2.98, 1.62, -1.17);
  add(stat, box(0.36, 0.27, 0.05), own('control', M.pvc));
  const screen = add(stat, box(0.24, 0.13, 0.012), mat('#22373d', 0.25), -0.03, 0.03, 0.028);
  for (const y of [0.045, -0.02]) add(stat, box(0.035, 0.03, 0.02), M.steel, 0.135, y, 0.028);

  /* State */
  let part: Part | 'inside' | null = null;
  let mix: Record<Part, number> = { capacitor: 0, control: 0, coil: 0, drain: 0, fan: 0, condenser: 0 };
  const pos = new THREE.Vector3();
  const at = new THREE.Vector3();
  const from = { pos: new THREE.Vector3(), at: new THREE.Vector3() };
  const to = { pos: new THREE.Vector3(), at: new THREE.Vector3() };
  const open = { front: 0, door: 0, lid: 0, wet: 0 };
  let start = { ...open };
  let startMix = { ...mix };
  let t = 1;
  let started = 0;

  const goal = () => ({
    front: part === 'inside' || part === 'capacitor' || part === 'condenser' ? 1 : 0,
    door: part === 'coil' || part === 'drain' ? 1 : 0,
    lid: part === 'fan' ? 1 : 0,
    wet: part === 'drain' ? 1 : 0,
  });
  const aim = () => {
    const v = VIEWS[part ?? 'all'];
    to.at.set(...v.at);
    to.pos.set(...v.from);
    to.pos
      .sub(to.at)
      .multiplyScalar(Math.max(1, 1.08 / camera.aspect))
      .add(to.at);
  };
  const apply = (k: number) => {
    const g = goal();
    pos.lerpVectors(from.pos, to.pos, k);
    at.lerpVectors(from.at, to.at, k);
    camera.position.copy(pos);
    camera.lookAt(at);
    (Object.keys(open) as (keyof typeof open)[]).forEach((n) => (open[n] = start[n] + (g[n] - start[n]) * k));
    front.position.set(
      -1.62 * open.front,
      -0.12 * open.front,
      S / 2 - 0.03 + 0.12 * Math.sin(Math.PI * open.front) - 0.55 * open.front,
    );
    front.rotation.set(-0.12 * open.front, 0.25 * open.front, 0);
    door.position.set(
      1.3 * open.door,
      -0.5 * open.door,
      D / 2 + 0.02 - 0.25 * open.door + 0.3 * Math.sin(Math.PI * open.door),
    );
    door.rotation.x = -0.12 * open.door;
    lid.position.set(0, H + 0.44 * open.lid, -1.35 * open.lid);
    (puddle.material as THREE.MeshStandardMaterial).opacity = 0.75 * open.wet;
    puddle.visible = open.wet > 0.01;
    (Object.keys(mix) as Part[]).forEach((n) => {
      mix[n] = startMix[n] + ((n === part ? 1 : 0) - startMix[n]) * k;
      faultMat[n].forEach((m) => {
        m.color.lerpColors(m.userData.base, FAULT, mix[n]);
        m.emissive.copy(FAULT).multiplyScalar(0.28 * mix[n]);
      });
    });
    (screen.material as THREE.MeshStandardMaterial).emissive.set('#5fb7c9').multiplyScalar(0.55 * (1 - mix.control));
  };

  let raf = 0;
  let visible = true;
  const draw = () => renderer.render(scene, camera);
  const loop = (now: number) => {
    raf = 0;
    if (!visible || document.hidden) return;
    t = motion.matches ? 1 : Math.min(1, Math.max(0, now - started) / 850);
    apply(ease(t));
    fan.rotation.y = -Math.PI * ease(t);
    draw();
    if (t < 1) raf = requestAnimationFrame(loop);
  };
  const wake = () => {
    if (!raf && visible && t < 1) raf = requestAnimationFrame(loop);
  };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, 1500 / w));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;

    camera.updateProjectionMatrix();
    aim();
    if (t >= 1) {
      from.pos.copy(to.pos);
      from.at.copy(to.at);
      apply(1);
    }
    draw();
    wake();
  };
  aim();
  from.pos.copy(to.pos);
  from.at.copy(to.at);
  apply(1);
  resize();
  let width = canvas.clientWidth;
  let height = canvas.clientHeight;
  new ResizeObserver(() => {
    if (width === canvas.clientWidth && height === canvas.clientHeight) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    resize();
  }).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => !document.hidden && wake());

  return {
    show(next: Part | 'inside' | null) {
      if (next === part) return;
      part = next;
      from.pos.copy(pos);
      from.at.copy(at);
      start = { ...open };
      startMix = { ...mix };
      aim();
      started = performance.now();
      t = 0;
      wake();
    },
  };
}
