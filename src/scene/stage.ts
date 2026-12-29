import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Part } from '../data/faults';
import { buildUnit } from './unit';

export { Vector3 } from 'three';
export interface Box { x: number; y: number; size: number }
export interface View {
  cam: THREE.Vector3;
  at: THREE.Vector3;
  fov: number;
  explode: number;
  mark: Partial<Record<Part, number>>;
  box: Box;
  yaw: number;
}

const SUN = new THREE.Vector3(2.6, 6.2, 5.2).normalize();
const quadVertex = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Softboxes around the unit. Small enough to build at runtime, so no environment file is downloaded. */
function studio(gl: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  const wall = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;void main(){float h=p.y*.5+.5;gl_FragColor=vec4(mix(vec3(.34,.31,.29),vec3(.8,.83,.88),smoothstep(.25,.9,h)),1.);}',
    }),
  );
  room.add(wall);
  const lamp = (w: number, h: number, power: number, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
    o.position.set(x, y, z);
    o.lookAt(0, 0.5, 0);
    room.add(o);
  };
  lamp(5, 3, 7, -5, 5, 3.5);
  lamp(1.2, 6, 8, 6, 2, 3);
  lamp(6, 1, 4, 0, 6, -5);
  lamp(0.7, 5, 9, -6.5, 1.5, -1);
  const pmrem = new THREE.PMREMGenerator(gl);
  const map = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  return map;
}

const halton = (i: number, base: number) => {
  let f = 1;
  let r = 0;
  for (let n = i + 1; n > 0; n = Math.floor(n / base)) r += (f /= base) * (n % base);
  return r;
};

/**
 * While the camera moves, one frame is one pass with one lamp. Once it rests, every next frame lights
 * the scene from another point of the sun's disc or of the sky, and the average settles into soft
 * shadows and occlusion. Then drawing stops until something changes.
 */
export function createStage(canvas: HTMLCanvasElement, { samples = 64, shadow = 2048, maxRatio = 1.5 } = {}) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) throw new Error('No float targets');
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.setClearColor(0, 0);

  const scene = new THREE.Scene();
  scene.environment = studio(gl);
  scene.environmentIntensity = 0.52;
  const unit = buildUnit();
  scene.add(unit.root);

  const floorMat = new THREE.ShadowMaterial({ opacity: 0.42 });
  /* The shadow ends inside the frame of a closed unit and reaches further once the panels are out. */
  const reach = { value: 0 };
  floorMat.onBeforeCompile = (s) => {
    s.uniforms.reach = reach;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vFloor;\nvoid main() {\nvFloor = position.xy;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'varying vec2 vFloor;\nuniform float reach;\nvoid main() {')
      .replace(/}\s*$/, 'gl_FragColor.a *= 1. - smoothstep(mix(.72, 1.4, reach), mix(1.32, 3.4, reach), length(vFloor));\n}');
  };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.5, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const lamp = new THREE.DirectionalLight();
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(shadow, shadow);
  Object.assign(lamp.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 22 });
  lamp.shadow.normalBias = 0.014;
  lamp.shadow.bias = -0.0005;
  lamp.target.position.set(0, 1, 0);
  const fill = new THREE.HemisphereLight('#ffffff', '#b8a99c', 1.35);
  scene.add(lamp, lamp.target, fill);

  const target = (msaa: number) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa });
  const live = target(4);
  const pass = target(2);
  const sum = target(0);
  const adder = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { t: { value: pass.texture } },
      vertexShader: quadVertex,
      fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){gl_FragColor=min(texture2D(t,u),vec4(8.));}',
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  );
  const print = new THREE.ShaderMaterial({
    uniforms: { live: { value: live.texture }, sum: { value: sum.texture }, n: { value: 1 }, k: { value: 0 } },
    vertexShader: quadVertex,
    fragmentShader: `uniform sampler2D live;uniform sampler2D sum;uniform float n;uniform float k;varying vec2 u;
      void main(){
        vec4 c=mix(texture2D(live,u),texture2D(sum,u)/n,k);
        float a=clamp(c.a,0.,1.);
        gl_FragColor=vec4(a>0.?c.rgb/a:vec3(0.),1.);
        #include <tonemapping_fragment>
        vec3 v=gl_FragColor.rgb;
        v=pow(max(mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.28),0.),vec3(1.14));
        gl_FragColor=vec4(v,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);
      }`,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const printer = new FullScreenQuad(print);

  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 40);
  let w = 1;
  let h = 1;
  let n = 0;
  let box: Box = { x: 0, y: 0, size: 1 };

  const frame = (dx = 0, dy = 0) => {
    camera.setViewOffset(box.size, box.size, dx - box.x, dy - box.y, w, h);
  };
  const toScreen = () => {
    gl.setRenderTarget(null);
    gl.toneMapping = THREE.AgXToneMapping;
    gl.toneMappingExposure = 1.22;
    printer.render(gl);
    gl.toneMapping = THREE.NoToneMapping;
  };
  const light = (dir: THREE.Vector3, color: string, power: number) => {
    lamp.position.copy(dir).multiplyScalar(10).add(lamp.target.position);
    lamp.color.set(color);
    lamp.intensity = power;
  };

  return {
    resize(width: number, height: number) {
      w = width;
      h = height;
      // Three multisampled buffers share the viewport. Bound memory on 4K and Retina screens.
      const budget = width < 900 ? 1_300_000 : 3_000_000;
      gl.setPixelRatio(Math.min(devicePixelRatio, maxRatio, Math.sqrt(budget / (w * h))));
      gl.setSize(w, h, false);
      const s = gl.getDrawingBufferSize(new THREE.Vector2());
      [live, pass, sum].forEach((t) => t.setSize(s.x, s.y));
    },
    draw(v: View) {
      box = v.box;
      camera.fov = v.fov;
      camera.position.copy(v.cam);
      camera.lookAt(v.at);
      frame();
      unit.root.rotation.y = v.yaw;
      unit.explode(v.explode);
      reach.value = v.explode;
      unit.mark(v.mark);
      light(SUN, '#fff1e0', 2.7);
      fill.visible = true;
      gl.setRenderTarget(live);
      gl.clear();
      gl.render(scene, camera);
      n = 0;
      print.uniforms.k.value = 0;
      toScreen();
    },
    /** Adds one light sample. Returns false when the picture is finished. */
    refine() {
      if (n >= samples) return false;
      const a = halton(n, 2);
      const b = halton(n, 3);
      const dir = new THREE.Vector3();
      if (n % 2 === 0) {
        dir.set(a - 0.5, b - 0.5, halton(n, 5) - 0.5).multiplyScalar(0.09).add(SUN).normalize();
        light(dir, '#fff1e0', 5.2);
      } else {
        const up = Math.asin(Math.sqrt(0.03 + 0.97 * a));
        const around = b * Math.PI * 2;
        dir.set(Math.cos(up) * Math.cos(around), Math.sin(up), Math.cos(up) * Math.sin(around));
        light(dir, '#f2f6ff', 3.5);
      }
      fill.visible = false;
      frame(halton(n, 7) - 0.5, halton(n, 11) - 0.5);
      gl.setRenderTarget(pass);
      gl.clear();
      gl.render(scene, camera);
      gl.setRenderTarget(sum);
      if (n === 0) gl.clear();
      gl.autoClear = false;
      adder.render(gl);
      gl.autoClear = true;
      n++;
      print.uniforms.n.value = n;
      print.uniforms.k.value = THREE.MathUtils.smoothstep(n, 4, samples * 0.75);
      toScreen();
      return n < samples;
    },
    /** Screen position of a part, for the lines that lead to prices. */
    project(part: Part) {
      frame();
      const p = unit.anchor(part, new THREE.Vector3()).project(camera);
      return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h] as const;
    },
    info: () => gl.info.render,
  };
}
export type Stage = ReturnType<typeof createStage>;
