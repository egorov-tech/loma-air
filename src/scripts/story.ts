import type { Part } from '../data/faults';
import type { Box, Stage, View } from '../scene/stage';
import type { PoseName } from '../scene/poses';

const $ = <T extends HTMLElement>(s: string, from: ParentNode = document) => from.querySelector<T>(s)!;
const root = document.documentElement;
const story = $('.story');
const pin = $('.pin');
const canvas = $<HTMLCanvasElement>('.pin canvas');
const chapters = [...pin.querySelectorAll<HTMLElement>('.ch')];
const slots = chapters.map((c) => $('.slot', c));
const rows = [...pin.querySelectorAll<HTMLButtonElement>('.parts button')];
const line = pin.querySelector('line')!;
const digits = $('.deg span');
const sign = $('.temp');
const book = $('#book');
const theme = $<HTMLMetaElement>('meta[name=theme-color]');
const faults = JSON.parse(story.dataset.faults!) as { part: Part; title: string; why: string; price: string; time: string }[];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px)');

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ramp = (v: number, a: number, b: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/* Where the scroll stops of the three chapters are, as shares of the story. */
const OPEN = [0.03, 0.24] as const;
const PARTS = [0.27, 0.7] as const;
const CLOSER = [0.73, 0.91] as const;

/* The page cools down as you read it. */
const heat: [number, number[]][] = [
  [104, [255, 106, 43]],
  [96, [255, 138, 76]],
  [89, [247, 181, 138]],
  [82, [243, 220, 196]],
  [78, [219, 233, 234]],
  [74, [191, 224, 234]],
];
let shown = 0;
function setTemperature(value: number) {
  const v = Math.round(value * 5) / 5;
  if (v === shown) return;
  shown = v;
  const i = clamp(heat.findIndex(([d]) => d <= v), 1, heat.length - 1);
  const [hot, from] = heat[i - 1];
  const [cool, to] = heat[i];
  const color = `rgb(${from.map((c, n) => Math.round(mix(to[n], c, (v - cool) / (hot - cool))))})`;
  root.style.setProperty('--bg', color);
  theme.content = color;
  const text = `${Math.round(v)}°`;
  if (sign.textContent !== text) {
    sign.textContent = text;
    digits.dataset.text = text;
    digits.style.setProperty('font-stretch', `${Math.round(mix(100, 62, clamp((v - 84) / 20)))}%`);
  }
}

/* The selected fault: text, form and camera follow it. */
const finder = $<HTMLSelectElement>('#symptom');
const heroPick = $<HTMLSelectElement>('#hero-symptom');
const formPick = $<HTMLSelectElement>('#problem');
let fault: Part = faults[0].part;
let hovered: Part | null = null;
let still: HTMLImageElement | null = null;
function updateForm(part: Part) {
  formPick.value = part;
  // Reopen a previous preview so a new selection cannot show the old request.
  formPick.dispatchEvent(new Event('change', { bubbles: true }));
}
function choose(part: Part, intoForm = true) {
  const f = faults.find((x) => x.part === part)!;
  fault = part;
  finder.value = part;
  if (intoForm) updateForm(part);
  $('#fault-title').textContent = f.title;
  $('#fault-why').textContent = f.why;
  $('#fault-price').textContent = f.price;
  $('#fault-time').textContent = f.time;
  $('#fault-summary').textContent = f.price + ', ' + f.time;
  if (still) setStill(still, part);
  tweenFrom();
  wake();
}
let destination: 1 | 2 | null = null;
function goToChapter(next: 1 | 2) {
  destination = next;
  const progress = next === 1 ? PARTS[0] : 0.95;
  const top = story.getBoundingClientRect().top + scrollY + (story.offsetHeight - pin.offsetHeight) * progress;
  scrollTo({ top, behavior: calm.matches ? 'instant' : 'smooth' });
  wake();
}
function open(part: Part) {
  choose(part);
  goToChapter(2);
}
$('#explore').addEventListener('click', () => goToChapter(1));
pin.querySelectorAll<HTMLButtonElement>('[data-part]').forEach((b) => b.addEventListener('click', () => open(b.dataset.part as Part)));
heroPick.addEventListener('change', () => {
  if (heroPick.value) open(heroPick.value as Part);
  heroPick.value = '';
});
finder.addEventListener('change', () => choose(finder.value as Part));
$('#book-this').addEventListener('click', () => updateForm(fault));
rows.forEach((b) => {
  const on = () => { hovered = b.dataset.part as Part; wake(); };
  const off = () => { hovered = null; wake(); };
  b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && on());
  b.addEventListener('pointerleave', off);
  b.addEventListener('focus', () => b.matches(':focus-visible') && on());
  b.addEventListener('blur', off);
});

/* Three.js arrives with the first sign of a visitor. Until then, and without WebGL, the page shows stills. */
let stage: Stage | undefined;
let Vector3: typeof import('three').Vector3;
let poses: typeof import('../scene/poses').poses;
let view: View;
let asked = false;
function setStill(img: HTMLImageElement, part: Part) {
  const src = img.dataset.src!.replace('capacitor', part);
  img.srcset = src.replace('.webp','-s.webp') + ' 720w, ' + src + ' 1200w';
  img.sizes = '(min-width: 900px) 65vw, 100vw';
  img.src = src;
}
function showStills() {
  slots.slice(1).forEach((s) => {
    const img = $<HTMLImageElement>('img', s);
    if (!img.hasAttribute('src')) setStill(img, fault);
    if (img.dataset.src!.includes('capacitor')) still = img;
  });
}
async function load() {
  if (asked) return;
  asked = true;
  try {
    if (!window.WebGL2RenderingContext) throw new Error('WebGL 2 unavailable');
    const [s, p] = await Promise.all([import('../scene/stage'), import('../scene/poses')]);
    Vector3 = s.Vector3;
    poses = p.poses;
    const small = !wide.matches;
    const made = s.createStage(canvas, small ? { samples: 36, shadow: 1024, maxRatio: 1.75 } : { samples: 64, shadow: 2048, maxRatio: 1.5 });
    view = { cam: new Vector3(), at: new Vector3(), fov: 20, explode: 0, mark: {}, box: { x: 0, y: 0, size: 1 }, yaw: 0 };
    from = poseOf('capacitor');
    canvas.addEventListener('webglcontextlost', () => {
      stage = undefined;
      line.parentElement!.classList.remove('on');
      root.classList.remove('live');
      showStills();
    });
    stage = made;
    measure();
    before = '';
  } catch {
    showStills();
  }
  wake();
}
(['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'] as const).forEach((e) => addEventListener(e, load, { once: true, passive: true }));
if (scrollY > 0) load();

type Shot = { cam: import('three').Vector3; at: import('three').Vector3; fov: number; explode: number };
const poseOf = (name: PoseName): Shot => {
  const p = poses[name];
  return { cam: new Vector3(...p.cam), at: new Vector3(...p.at), fov: p.fov, explode: p.explode };
};
const blend = (a: Shot, b: Shot, k: number): Shot => ({
  cam: a.cam.clone().lerp(b.cam, k), at: a.at.clone().lerp(b.at, k), fov: mix(a.fov, b.fov, k), explode: mix(a.explode, b.explode, k),
});
/* Moving from one fault to another starts at the place where the camera is now. */
let from: Shot | undefined;
let since = -1e4;
let target: Part = 'capacitor';
const faultShot = (now: number) => blend(from!, poseOf(target), calm.matches ? 1 : ramp(now - since, 0, 700));
function tweenFrom() {
  if (stage) from = faultShot(performance.now());
  since = performance.now();
  target = fault;
}

let boxes: Box[] = [];
let width = 0;
function measure() {
  const o = canvas.getBoundingClientRect();
  width = o.width;
  boxes = slots.map((s, i) => {
    const r = s.getBoundingClientRect();
    const small = Math.min(r.width, r.height);
    const size = i === 2 ? Math.min(Math.max(r.width, r.height), small * 1.3) : small;
    return { x: r.left - o.left + (r.width - size) / 2, y: r.top - o.top + (r.height - size) / 2, size };
  });
  stage?.resize(o.width, o.height);
}
new ResizeObserver(() => { measure(); wake(); }).observe(pin);
document.fonts.ready.then(() => { measure(); wake(); });

/* Turn the unit by dragging it sideways. Vertical swipes still scroll the page. */
let yaw = 0;
let spin = 0;
let drag: { id: number; x: number; yaw: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!stage || !e.isPrimary || e.button || chapter < 0) return;
  drag = { id: e.pointerId, x: e.clientX, yaw };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  const turned = drag.yaw + ((e.clientX - drag.x) / width) * 5;
  const limit = [9, 0.7, 0.22][chapter];
  yaw = clamp(turned, -limit, limit);
  wake();
});
const drop = () => { drag = null; if (chapter) yaw = 0; wake(); };
canvas.addEventListener('pointerup', drop);
canvas.addEventListener('pointercancel', drop);

let chapter = -1;
function setChapter(next: number) {
  if (next === chapter && next !== destination) return;
  chapter = next;
  chapters.forEach((c, i) => { c.inert = i !== next; });
  if (next) yaw = 0;
  if (next === destination) {
    destination = null;
    $(next === 1 ? '#parts-heading' : '#fault-title').focus({ preventScroll: true });
  }
  if (next && !stage) showStills();
}

const weights: Partial<Record<Part, number>> = {};
let p = -1;
let last = 0;
let rest = 0;
let frame = 0;
let before = '';
function tick(now: number) {
  frame = 0;
  const dt = Math.min(50, now - last || 16);
  last = now;
  const soft = (from: number, to: number, speed: number) => (calm.matches || Math.abs(to - from) < 0.0004 ? to : mix(from, to, 1 - Math.exp(-dt / speed)));

  const area = story.getBoundingClientRect();
  const goal = clamp(-area.top / Math.max(1, area.height - pin.offsetHeight));
  p = p < 0 ? goal : soft(p, goal, 90);
  let a = ramp(p, ...OPEN);
  let b = ramp(p, ...CLOSER);
  if (calm.matches) [a, b] = [Math.round(a), Math.round(b)];
  const through = clamp((p - PARTS[0]) / (PARTS[1] - PARTS[0]), 0, 0.999);
  const bookTop = book.getBoundingClientRect().top;
  const after = clamp((innerHeight - area.bottom) / Math.max(1, bookTop - area.bottom + innerHeight * 0.5));
  setTemperature(104 - 12 * a - 4 * through - 4 * b - 10 * after);
  setChapter(b > 0.6 ? 2 : a > 0.3 ? 1 : 0);

  const active = chapter === 1 ? (hovered ?? (rows[Math.floor(through * rows.length)].dataset.part as Part)) : null;
  rows.forEach((r) => r.classList.toggle('on', r.dataset.part === active));
  $('.deg').style.transform = wide.matches ? `translateX(${(a * 8).toFixed(2)}vw)` : `translateY(${(a * 52).toFixed(1)}px)`;

  let moving = Math.abs(goal - p) > 0;
  if (stage && area.bottom > 0 && !document.hidden) {
    spin = soft(spin, yaw, 110);
    const turning = Math.abs(spin - yaw) > 0.0004;
    const shot = blend(blend(poseOf('closed'), poseOf('parts'), a), faultShot(now), b);
    Object.assign(view, shot);
    const [x, y, z] = boxes;
    const lerpBox = (m: Box, n: Box, k: number) => ({ x: mix(m.x, n.x, k), y: mix(m.y, n.y, k), size: mix(m.size, n.size, k) });
    view.box = lerpBox(lerpBox(x, y, a), z, b);
    view.yaw = spin;
    const lit = chapter === 2 ? fault : active;
    let glowing = false;
    faults.forEach(({ part }) => {
      const to = part === lit ? 1 : 0;
      weights[part] = soft(weights[part] ?? 0, to, 90);
      if (Math.abs(weights[part]! - to) > 0.002) glowing = true;
      else weights[part] = to;
    });
    view.mark = weights;
    const key = [pin.clientHeight, p, spin, ...Object.values(weights), view.cam.x, view.cam.y, view.fov, ...Object.values(view.box), width].join();
    moving ||= turning || glowing || now - since < 720;
    if (key !== before) {
      before = key;
      rest = now;
      stage.draw(view);
      if (!root.classList.contains('live')) root.classList.add('live');
      drawLine(active);
      moving = true;
    } else if (!drag) {
      // A slow GPU can spend seconds refining a single frame. Keep the live pass usable.
      if (now - rest <= 90) moving = true;
      else if (now - rest < 1500) moving = stage.refine() || moving;
    }
  }
  if (moving) wake();
}
function drawLine(active: Part | null) {
  const row = active && wide.matches && rows.find((r) => r.dataset.part === active);
  line.parentElement!.classList.toggle('on', !!row);
  if (!row) return;
  const o = pin.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const [x, y] = stage!.project(active!);
  const put = (k: string, v: number) => line.setAttribute(k, v.toFixed(1));
  put('x1', r.right - o.left + 12);
  put('y1', r.top - o.top + r.height / 2);
  put('x2', x);
  put('y2', y + canvas.offsetTop);
}
function wake() {
  frame ||= requestAnimationFrame(tick);
}
setChapter(0);
addEventListener('scroll', wake, { passive: true });
document.addEventListener('visibilitychange', wake);
calm.addEventListener('change', wake);
canvas.addEventListener('lostpointercapture', drop);
addEventListener('resize', wake, { passive: true });
wake();
