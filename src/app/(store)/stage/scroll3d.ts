// Scroll-driven 3D scenes for the product pages, rendered with three.js.
//
//  - Rack: the drying rack opens its arms notch by notch, the thermal cover comes
//    down over it, then soft heat rises from it.
//  - Salad maker: a cucumber and a carrot drop into the feed tube and slices fly
//    out of the chute into a bowl; then the 7 discs orbit the machine and a tap
//    on one installs it and shows the cut it makes.
//
// The salad maker itself is the owner's cut-out photo standing in the 3D scene
// (as on the hero stage); the rack, discs, vegetables and bowl are modelled.

import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Shape,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createHob, HOB_D, HOB_KNOBS, HOB_SUPPORT_Y, HOB_T, HOB_W } from "./hob3d";

export type ScrollHandle = { setProgress(p: number): void; dispose(): void };

const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
/** 0→1 while p moves from a to b. */
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

function radialTexture(inner: string, outer: string, size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const UP = new Vector3(0, 1, 0);
/** A round tube between two points. */
function tube(a: Vector3, b: Vector3, r: number, mat: MeshStandardMaterial, seg = 12) {
  const d = new Vector3().subVectors(b, a);
  const m = new Mesh(new CylinderGeometry(r, r, d.length(), seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.copy(new Quaternion().setFromUnitVectors(UP, d.normalize()));
  return m;
}

/** Shared renderer, lights, floor, sizing and a render loop that sleeps off screen. */
function base(canvas: HTMLCanvasElement, container: HTMLElement, accentHex: string) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const phone = Math.min(window.innerWidth, window.innerHeight) < 600;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.6;

  const accent = new Color(accentHex);
  scene.add(new AmbientLight(0xffffff, 0.25));
  const key = new DirectionalLight(0xffe6cf, 2.2);
  key.position.set(-3, 6, 5);
  scene.add(key);
  const rim = new DirectionalLight(accent, 1.6);
  rim.position.set(4, 4, -5);
  scene.add(rim);

  const a255 = (v: number) => (v * 255) | 0;
  const pool = new Mesh(
    new PlaneGeometry(6, 6),
    new MeshBasicMaterial({
      map: radialTexture(`rgba(${a255(accent.r)},${a255(accent.g)},${a255(accent.b)},0.5)`, "rgba(0,0,0,0)"),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.005;
  scene.add(pool);
  const ring = new Mesh(new TorusGeometry(1.75, 0.012, 8, 160), new MeshBasicMaterial({ color: accent, toneMapped: false }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);

  const camera = new PerspectiveCamera(34, 1, 0.1, 50);

  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let raf = 0;
  let running = false;
  let tick: (dt: number, t: number) => void = () => {};
  let last = performance.now();
  let t = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    tick(dt, t);
    renderer.render(scene, camera);
  };
  const start = () => {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };
  let visible = false;
  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !document.hidden) start();
      else stop();
    },
    { rootMargin: "120px 0px" },
  );
  io.observe(container);
  const onVis = () => (document.hidden || !visible ? stop() : start());
  document.addEventListener("visibilitychange", onVis);

  return {
    renderer,
    scene,
    camera,
    accent,
    pool,
    setTick(fn: typeof tick) {
      tick = fn;
    },
    /** Fits a box of the given half-width and half-height (world units) in view. */
    distanceFor(halfW: number, halfH: number) {
      const v = MathUtils.degToRad(camera.fov / 2);
      const hFov = Math.atan(Math.tan(v) * camera.aspect);
      return Math.max(halfH / Math.tan(v), halfW / Math.tan(hFov));
    },
    dispose() {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      scene.traverse((obj) => {
        const m = obj as Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as MeshBasicMaterial | MeshBasicMaterial[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
          x.map?.dispose();
          x.dispose();
        });
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 41. The rack opens its arms, the thermal cover comes down, heat rises.
// ---------------------------------------------------------------------------

const HEAT_VERT = /* glsl */ `
  uniform float uT;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.x += sin(p.y * 5.0 + uT * 2.2) * 0.05 * uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const HEAT_FRAG = /* glsl */ `
  uniform float uT;
  uniform float uI;
  uniform float uSeed;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    // thin wavy strands drifting upwards
    float wave = sin(vUv.x * 16.0 + uSeed + sin(vUv.y * 7.0 - uT * 2.6 + uSeed) * 1.4);
    float line = smoothstep(0.7, 1.0, wave);
    float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float fade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
    float a = line * edge * fade * uI * 0.4;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

export function createRackScene(o: { canvas: HTMLCanvasElement; container: HTMLElement; accent: string; onReady(): void }): ScrollHandle {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera } = b;

  const steel = new MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.22, metalness: 1 });
  const dark = new MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.5, metalness: 0.2 });

  const rack = new Group();
  scene.add(rack);

  const HW = 0.7; // half width of the body
  const HD = 0.28; // half depth
  const TOP = 1.05;
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

  // top frame: two side rails and the inner drying rods
  rack.add(tube(v(-HW, TOP, -HD), v(HW, TOP, -HD), 0.02, steel));
  rack.add(tube(v(-HW, TOP, HD), v(HW, TOP, HD), 0.02, steel));
  for (let i = 1; i < 7; i++) {
    const z = -HD + (i / 7) * HD * 2;
    rack.add(tube(v(-HW, TOP, z), v(HW, TOP, z), 0.011, steel, 8));
  }
  for (const s of [-1, 1]) {
    const cap = new Mesh(new BoxGeometry(0.07, 0.07, HD * 2 + 0.08), dark);
    cap.position.set(s * HW, TOP, 0);
    rack.add(cap);
  }
  // X legs and feet
  for (const z of [-HD + 0.03, HD - 0.03]) {
    rack.add(tube(v(-0.44, TOP - 0.03, z), v(0.34, 0.03, z), 0.017, steel));
    rack.add(tube(v(0.44, TOP - 0.03, z), v(-0.34, 0.03, z), 0.017, steel));
  }
  for (const s of [-1, 1]) {
    const foot = new Mesh(new BoxGeometry(0.06, 0.05, HD * 2 + 0.04), dark);
    foot.position.set(s * 0.34, 0.025, 0);
    rack.add(foot);
  }

  // the two arms, hinged at the ends of the body
  const ARM = 0.56;
  const arms: { pivot: Group; s: number }[] = [];
  for (const s of [-1, 1]) {
    const pivot = new Group();
    pivot.position.set(s * HW, TOP, 0);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const z = -HD + (i / (n - 1)) * HD * 2;
      pivot.add(tube(v(0, 0, z), v(s * ARM, 0, z), i === 0 || i === n - 1 ? 0.017 : 0.011, steel, 8));
    }
    const end = new Mesh(new BoxGeometry(0.05, 0.05, HD * 2 + 0.06), dark);
    end.position.set(s * ARM, 0, 0);
    pivot.add(end);
    rack.add(pivot);
    arms.push({ pivot, s });
  }
  const CLOSED = -1.5;
  const OPEN = 0.42;

  // thermal cover: a soft silver box with gentle wrinkles
  const cover = new Group();
  const coverMat = new MeshPhysicalMaterial({
    color: 0xb4c2cd,
    metalness: 0.55,
    roughness: 0.36,
    side: DoubleSide,
    transparent: true,
    opacity: 0,
    emissive: new Color(0xff6a1a),
    emissiveIntensity: 0,
  });
  const CW = HW + 0.08;
  const CD = HD + 0.07;
  const CTOP = TOP + 0.05;
  const CBOT = 0.3;
  const wrinkle = (g: PlaneGeometry, amp: number) => {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(y * 26 + x * 3) * amp + Math.sin(x * 9) * amp * 0.6);
    }
    g.computeVertexNormals();
    return g;
  };
  const sideH = CTOP - CBOT;
  const front = new Mesh(wrinkle(new PlaneGeometry(CW * 2, sideH, 24, 24), 0.008), coverMat);
  front.position.set(0, CBOT + sideH / 2, CD);
  const back = front.clone();
  back.position.z = -CD;
  const left = new Mesh(wrinkle(new PlaneGeometry(CD * 2, sideH, 12, 24), 0.006), coverMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(-CW, CBOT + sideH / 2, 0);
  const right = left.clone();
  right.position.x = CW;
  const top = new Mesh(wrinkle(new PlaneGeometry(CW * 2, CD * 2, 24, 12), 0.004), coverMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = CTOP;
  cover.add(front, back, left, right, top);
  scene.add(cover);

  // heat: wavy ribbons rising off the cover
  const heat: ShaderMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new ShaderMaterial({
      vertexShader: HEAT_VERT,
      fragmentShader: HEAT_FRAG,
      uniforms: { uT: { value: 0 }, uI: { value: 0 }, uSeed: { value: i * 1.7 }, uColor: { value: new Color(0xffa060) } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    const g = new PlaneGeometry(CW * 2 * 0.95, 1.3, 12, 24);
    g.translate(0, 0.65, 0);
    const ribbon = new Mesh(g, m);
    ribbon.position.set(0, CTOP + 0.02, -CD + (i / 3) * CD * 2);
    scene.add(ribbon);
    heat.push(m);
  }
  const glow = new Mesh(
    new PlaneGeometry(2.6, 2.6),
    new MeshBasicMaterial({ map: radialTexture("rgba(255,120,40,0.9)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.02;
  scene.add(glow);

  let target = 0;
  let p = 0;
  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);

    // 1. arms open in three notches
    const f = span(p, 0.04, 0.4) * 3;
    const notch = Math.min(3, Math.floor(f) + ease(Math.min(1, (f % 1) / 0.55))) / 3;
    // 2. they fold back down as the cover comes on (as on the real rack)
    const fold = ease(span(p, 0.44, 0.56));
    const ang = MathUtils.lerp(CLOSED, OPEN, notch) * (1 - fold) + CLOSED * fold;
    for (const a of arms) a.pivot.rotation.z = a.s * ang;

    const drop = ease(span(p, 0.48, 0.72));
    cover.position.y = (1 - drop) * 1.7;
    coverMat.opacity = Math.min(1, span(p, 0.46, 0.54));
    coverMat.depthWrite = coverMat.opacity > 0.98;
    cover.visible = coverMat.opacity > 0.001;

    // 3. heat
    const warm = ease(span(p, 0.74, 0.88));
    coverMat.emissiveIntensity = warm * (0.16 + Math.sin(t * 2.2) * 0.04);
    for (const m of heat) {
      m.uniforms.uT.value = t;
      m.uniforms.uI.value = warm;
    }
    (glow.material as MeshBasicMaterial).opacity = warm * 0.8;

    // camera circles a little as the story goes on
    const az = MathUtils.lerp(0.55, -0.35, ease(p));
    const el = MathUtils.lerp(0.32, 0.42, ease(p));
    const dist = b.distanceFor(1.42, 1.0);
    const lookY = 0.75;
    camera.position.set(Math.sin(az) * Math.cos(el) * dist, lookY + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(0, lookY, 0);
    rack.rotation.y = Math.sin(t * 0.4) * 0.03;
  });

  requestAnimationFrame(() => o.onReady());
  return {
    setProgress(v) {
      target = clamp01(v);
    },
    dispose: b.dispose,
  };
}

// ---------------------------------------------------------------------------
// 42 + 43. Vegetables go in, slices fly into the bowl; the 7 discs orbit.
// ---------------------------------------------------------------------------

export type DiscInfo = { name: string };

/** The 7 cuts, in the order the discs sit on the wheel. */
export const DISCS: DiscInfo[] = [
  { name: "شرائح" },
  { name: "شرائح مموّجة" },
  { name: "بشر ناعم" },
  { name: "بشر خشن" },
  { name: "جوليان رفيع" },
  { name: "جوليان سميك" },
  { name: "مكعبات" },
];

/** Blade outline for each disc. */
function bladeShape(kind: number): Shape {
  const s = new Shape();
  const r = 0.44;
  if (kind === 2 || kind === 3) {
    // graters: a steel half-moon full of holes, finer or coarser
    s.absarc(0, 0, r, Math.PI * 0.05, Math.PI * 0.95, false);
    s.lineTo(0, 0.02);
    s.closePath();
    const n = kind === 2 ? 15 : 9;
    const hr = kind === 2 ? 0.024 : 0.042;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.15 + 0.7 * (i / (n - 1)));
      const rr = i % 2 ? 0.29 : 0.17;
      const h = new Path();
      h.absarc(Math.cos(a) * rr, Math.sin(a) * rr, hr, 0, TAU, true);
      s.holes.push(h);
    }
    return s;
  }
  s.moveTo(-r * 0.92, 0.04);
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const x = -r * 0.92 + (i / steps) * r * 1.84;
    let y = 0.04;
    if (kind === 1) y += Math.sin(i * 0.9) * 0.025; // wavy
    if (kind === 4) y += i % 2 ? 0.025 : 0; // fine julienne
    if (kind === 5) y += i % 4 < 2 ? 0.035 : 0; // thick julienne
    s.lineTo(x, y);
  }
  s.absarc(0, 0.04, r * 0.92, 0, Math.PI, false);
  return s;
}

function crinkleShape(r: number) {
  const s = new Shape();
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (1 + Math.sin(a * 12) * 0.08);
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}

type Piece = { start: Vector3; end: Vector3; rot: Vector3; spin: Vector3; lift: number };

export function createSaladScene(o: {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  accent: string;
  photos: Record<string, { src: string; aspect: number }>;
  color: string;
  onReady(): void;
  onPick(i: number | null): void;
}): ScrollHandle & { setColor(k: string): void } {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera, renderer } = b;
  const loader = new TextureLoader();

  // ---- the machine (owner's cut-out photo) ----
  const H = 2.9;
  const textures: Record<string, Texture> = {};
  const loadTex = (k: string) => {
    if (!textures[k] && o.photos[k]) {
      const t = loader.load(o.photos[k].src, () => {
        if (!readyOnce) {
          readyOnce = true;
          requestAnimationFrame(() => o.onReady());
        }
      });
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      textures[k] = t;
    }
    return textures[k];
  };
  let readyOnce = false;
  const firstKey = o.photos[o.color] ? o.color : Object.keys(o.photos)[0];
  const aspect0 = o.photos[firstKey].aspect;
  const W = H * aspect0;
  const MX = 0.42; // machine centre x
  const photoMat = new MeshBasicMaterial({ map: loadTex(firstKey), alphaTest: 0.5, toneMapped: false });
  const machine = new Mesh(new PlaneGeometry(W, H), photoMat);
  machine.position.set(MX, H / 2, 0);
  scene.add(machine);
  const shadow = new Mesh(
    new PlaneGeometry(W * 1.5, 0.8),
    new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.8)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(MX, 0.01, 0.05);
  scene.add(shadow);
  // points on the photo (measured on the owner's picture)
  const onPhoto = (u: number, vv: number, z = 0) => new Vector3(MX - W / 2 + u * W, vv * H, z);
  const TUBE = onPhoto(0.715, 0.985);
  const CHUTE = onPhoto(0.07, 0.46, 0.12);
  const LID = onPhoto(0.45, 0.7, 0.25);

  // ---- bowl ----
  const BOWL = new Vector3(MX - W / 2 - 0.22, 0, 0.8);
  const prof: Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    prof.push(new Vector2(0.18 + Math.sin(a) * 0.5, 0.02 + (1 - Math.cos(a)) * 0.4));
  }
  prof.push(new Vector2(0.7, 0.43), new Vector2(0.66, 0.43));
  for (let i = 16; i >= 0; i--) {
    const a = (i / 16) * (Math.PI / 2);
    prof.push(new Vector2(0.16 + Math.sin(a) * 0.48, 0.05 + (1 - Math.cos(a)) * 0.38));
  }
  const bowl = new Mesh(
    new LatheGeometry(prof, 64),
    new MeshPhysicalMaterial({ color: 0xf3ede4, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side: DoubleSide }),
  );
  bowl.position.copy(BOWL);
  scene.add(bowl);
  const pileAt = (i: number, n: number, seed: number) => {
    const a = i * 2.39996 + seed;
    const rr = 0.42 * Math.sqrt((i + 0.5) / n);
    return new Vector3(BOWL.x + Math.cos(a) * rr, BOWL.y + 0.1 + (i / n) * 0.2 + Math.sin(i * 7.1) * 0.02, BOWL.z + Math.sin(a) * rr * 0.9);
  };

  // ---- whole vegetables, just behind the photo so the tube swallows them ----
  const cucMat = [
    new MeshStandardMaterial({ color: 0x2f6b1f, roughness: 0.5 }),
    new MeshStandardMaterial({ color: 0xc9e39a, roughness: 0.6 }),
    new MeshStandardMaterial({ color: 0xc9e39a, roughness: 0.6 }),
  ];
  const carMat = new MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.55 });
  const cucumber = new Mesh(new CylinderGeometry(0.1, 0.1, 0.9, 24), cucMat);
  const carrot = new Group();
  const carBody = new Mesh(new ConeGeometry(0.09, 0.85, 24), carMat);
  carBody.rotation.x = Math.PI; // tip down, into the tube
  carrot.add(carBody);
  const leaf = new Mesh(new ConeGeometry(0.06, 0.22, 8), new MeshStandardMaterial({ color: 0x3f9b2b, roughness: 0.6 }));
  leaf.position.y = 0.53;
  carrot.add(leaf);
  scene.add(cucumber, carrot);

  // ---- slices made while scrolling ----
  const N = 16;
  const makePieces = (n: number, seed: number): Piece[] =>
    Array.from({ length: n }, (_, i) => ({
      start: CHUTE.clone(),
      end: pileAt(i, n, seed),
      rot: new Vector3(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
      spin: new Vector3(MathUtils.randFloat(4, 9), MathUtils.randFloat(2, 6), MathUtils.randFloat(-4, 4)),
      lift: MathUtils.randFloat(0.35, 0.7),
    }));
  const cucSlices = new InstancedMesh(new CylinderGeometry(0.085, 0.085, 0.016, 20), cucMat, N);
  const carSlices = new InstancedMesh(new CylinderGeometry(0.06, 0.06, 0.018, 16), carMat, N);
  const cucP = makePieces(N, 0);
  const carP = makePieces(N, 1.3).map((x, i) => ({ ...x, end: pileAt(i + 0.5, N, 2.1).add(new Vector3(0, 0.03, 0)) }));
  scene.add(cucSlices, carSlices);

  const tmp = new Object3D();
  /** Where a piece is at t (0 = leaving the chute, 1 = resting in the bowl). */
  const place = (pc: Piece, k: number, scale: number) => {
    const e = ease(k);
    tmp.position.lerpVectors(pc.start, pc.end, k);
    tmp.position.y += Math.sin(k * Math.PI) * pc.lift;
    tmp.rotation.set(pc.rot.x + pc.spin.x * (1 - e), pc.rot.y + pc.spin.y * (1 - e), pc.rot.z * e);
    tmp.scale.setScalar(scale);
    tmp.updateMatrix();
  };
  const hide = () => {
    tmp.scale.setScalar(0);
    tmp.updateMatrix();
  };

  // ---- 43. the seven discs ----
  const blue = new MeshPhysicalMaterial({ color: 0x1d5fb4, roughness: 0.28, metalness: 0.15, clearcoat: 0.8 });
  const steel = new MeshStandardMaterial({ color: 0xe3e6ea, roughness: 0.16, metalness: 1 });
  const darkSteel = new MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.3, metalness: 1 });
  const black = new MeshStandardMaterial({ color: 0x141414, roughness: 0.45, metalness: 0.2 });
  const hitMat = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const discs: { g: Group; inner: Group; hit: Mesh }[] = [];
  const wheel = new Group();
  scene.add(wheel);
  DISCS.forEach((_, i) => {
    const g = new Group();
    const inner = new Group();
    g.add(inner);
    if (i === 6) {
      // dicing grid
      const gb = new Mesh(new BoxGeometry(0.8, 0.12, 0.6), black);
      inner.add(gb);
      const teeth = new InstancedMesh(new BoxGeometry(0.11, 0.12, 0.09), black, 20);
      let n = 0;
      for (let x = 0; x < 5; x++)
        for (let z = 0; z < 4; z++) {
          tmp.position.set(-0.3 + x * 0.15, 0.11, -0.2 + z * 0.13);
          tmp.rotation.set(0, 0, 0);
          tmp.scale.setScalar(1);
          tmp.updateMatrix();
          teeth.setMatrixAt(n++, tmp.matrix);
        }
      inner.add(teeth);
    } else {
      inner.add(new Mesh(new CylinderGeometry(0.52, 0.52, 0.07, 64), blue));
      inner.add(new Mesh(new CylinderGeometry(0.1, 0.1, 0.12, 24), darkSteel));
      const blade = new Mesh(
        new ExtrudeGeometry(bladeShape(i), { depth: 0.018, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 24 }),
        steel,
      );
      blade.rotation.x = -Math.PI / 2;
      blade.position.y = 0.045;
      inner.add(blade);
    }
    inner.rotation.x = 1.15; // show the blade face to the camera
    const hit = new Mesh(new CircleGeometry(0.75, 16), hitMat);
    hit.userData.i = i;
    g.add(hit);
    g.scale.setScalar(0);
    wheel.add(g);
    discs.push({ g, inner, hit });
  });

  // pieces for each disc's cut
  const cutGeo: BufferGeometry[] = [
    new CylinderGeometry(0.085, 0.085, 0.016, 20),
    new ExtrudeGeometry(crinkleShape(0.065), { depth: 0.018, bevelEnabled: false }),
    new BoxGeometry(0.012, 0.012, 0.16),
    new BoxGeometry(0.026, 0.02, 0.2),
    new BoxGeometry(0.022, 0.022, 0.26),
    new BoxGeometry(0.045, 0.045, 0.3),
    new BoxGeometry(0.075, 0.075, 0.075),
  ];
  const tomato = new MeshStandardMaterial({ color: 0xd8342a, roughness: 0.5 });
  const paleCuc = new MeshStandardMaterial({ color: 0xb6d77d, roughness: 0.6 });
  const cutMat = [cucMat, carMat, carMat, carMat, carMat, paleCuc, tomato];
  const CN = [22, 22, 60, 44, 40, 26, 34];
  const cuts = cutGeo.map((g, i) => {
    const m = new InstancedMesh(g, cutMat[i] as MeshStandardMaterial, CN[i]);
    m.visible = false;
    scene.add(m);
    return { mesh: m, pieces: makePieces(CN[i], i * 0.7) };
  });

  // ---- interaction ----
  let target = 0;
  let p = 0;
  let picked: number | null = null;
  let pickT = 0; // seconds since the pick
  let prevPicked: number | null = null;
  let prevT = 0;
  const ray = new Raycaster();
  const ndc = new Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.7) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(discs.map((d) => d.hit))[0];
    if (!hit) return;
    const i = hit.object.userData.i as number;
    if (i === picked) return;
    prevPicked = picked;
    prevT = 0;
    picked = i;
    pickT = 0;
    o.onPick(i);
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);

  const orbitPos = new Vector3();
  const slot = (i: number, t: number, out: Vector3) => {
    const a = (i / DISCS.length) * TAU + t * 0.35;
    out.set(MX + Math.sin(a) * 1.2, 1.55 + Math.sin(a * 2 + t) * 0.08, Math.cos(a) * 0.9);
    return out;
  };

  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);
    if (p < 0.66 && picked !== null) {
      picked = null;
      prevPicked = null;
      o.onPick(null);
    }
    if (picked !== null) pickT += dt;
    if (prevPicked !== null) prevT += dt;

    // vegetables go in: cucumber first, then carrot
    const c1 = ease(span(p, 0.06, 0.4));
    const c2 = ease(span(p, 0.32, 0.64));
    cucumber.position.set(TUBE.x - 0.05, TUBE.y + 0.55 - c1 * 1.5 + (1 - span(p, 0, 0.08)) * 0.5, -0.22);
    cucumber.rotation.z = (1 - c1) * 0.25;
    cucumber.visible = c1 < 0.999;
    carrot.position.set(TUBE.x + 0.06, TUBE.y + 0.62 - c2 * 1.5 + (1 - span(p, 0.2, 0.32)) * 0.6, -0.24);
    carrot.rotation.z = (1 - c2) * -0.3;
    carrot.visible = c2 < 0.999 && p > 0.18;

    // slices fly out of the chute into the bowl
    const pickedFade = picked !== null ? 1 - clamp01(pickT / 0.5) : 1;
    const sliceRun = (mesh: InstancedMesh, pcs: Piece[], a: number, z: number) => {
      pcs.forEach((pc, i) => {
        const k = (p - (a + (i / N) * (z - a))) / 0.07;
        if (k <= 0 || pickedFade <= 0) hide();
        else place(pc, clamp01(k), pickedFade * 1.5);
        mesh.setMatrixAt(i, tmp.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    sliceRun(cucSlices, cucP, 0.16, 0.42);
    sliceRun(carSlices, carP, 0.42, 0.66);

    // the disc wheel
    const show = ease(span(p, 0.68, 0.8));
    wheel.visible = show > 0.001;
    discs.forEach((d, i) => {
      slot(i, t, orbitPos);
      let s = show * 0.52;
      if (i === picked) {
        // fly into the machine and shrink in
        const k = ease(clamp01(pickT / 0.8));
        d.g.position.lerpVectors(orbitPos, LID, k);
        d.g.position.y += Math.sin(k * Math.PI) * 0.5;
        s *= 1 - k * 0.75;
        d.inner.rotation.y += dt * (2 + k * 14);
        d.g.visible = k < 1;
      } else if (i === prevPicked) {
        const k = ease(clamp01(prevT / 0.7));
        d.g.position.lerpVectors(LID, orbitPos, k);
        s *= 0.25 + k * 0.75;
        d.g.visible = true;
        if (k >= 1) prevPicked = null;
      } else {
        d.g.position.copy(orbitPos);
        d.inner.rotation.y += dt * 0.8;
        d.g.visible = true;
      }
      d.g.scale.setScalar(s);
      d.hit.lookAt(camera.position);
    });

    // the cut the chosen disc makes
    cuts.forEach((c, ci) => {
      const on = ci === picked;
      c.mesh.visible = on;
      if (!on) return;
      const n = c.pieces.length;
      c.pieces.forEach((pc, i) => {
        const k = (pickT - 0.7 - (i / n) * 1.3) / 0.55;
        if (k <= 0) hide();
        else place(pc, clamp01(k), 1.4);
        c.mesh.setMatrixAt(i, tmp.matrix);
      });
      c.mesh.instanceMatrix.needsUpdate = true;
    });

    // camera: front on, easing a little lower as the bowl fills
    const CX = 0.04;
    const dist = b.distanceFor(1.38, 1.75);
    const az = -0.1 + Math.sin(t * 0.25) * 0.04;
    camera.position.set(CX + Math.sin(az) * dist, 1.45 + dist * (0.16 + ease(span(p, 0.2, 0.6)) * 0.08), Math.cos(az) * dist);
    camera.lookAt(CX, 1.3, 0);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    setColor(k) {
      const tex = loadTex(k);
      if (tex) {
        photoMat.map = tex;
        photoMat.needsUpdate = true;
      }
    },
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      Object.values(textures).forEach((t) => t.dispose());
      b.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Vacuum: it glides over the rug and the crumbs fly up the tube into the clear
// tank; then the 2500W ring lights up and the tools orbit it.
// ---------------------------------------------------------------------------

function textTexture(text: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.font = "900 120px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = 30;
  g.fillStyle = color;
  g.fillText(text, 256, 84);
  g.shadowBlur = 0;
  g.fillStyle = "#fff";
  g.globalAlpha = 0.85;
  g.fillText(text, 256, 84);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Heads the customer can try on the vacuum (0 = the floor brush already on it in the photo). */
export const VAC_HEADS = ["فرشاة الأرضيات", "فرشاة الكنب", "رأس الزوايا"];

export function createVacuumScene(o: {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  accent: string;
  onReady(): void;
  onPick(i: number): void;
}): ScrollHandle & { pick(i: number): void } {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera, renderer } = b;
  renderer.localClippingEnabled = true;
  // hides the floor brush of the photo while another head is on
  const cut = new Plane(new Vector3(0, 1, 0), 0);

  // rug
  const rug = new Mesh(new CircleGeometry(2.3, 72), new MeshStandardMaterial({ color: 0x3b312a, roughness: 1, metalness: 0 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.012;
  rug.scale.set(1.25, 0.75, 1);
  scene.add(rug);

  // the vacuum (owner's cut-out photo)
  const H = 3.2;
  const ASPECT = 322 / 1273;
  const W = H * ASPECT;
  const tex = new TextureLoader().load("/product/vacuum/cut-700.webp", () => requestAnimationFrame(() => o.onReady()));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const vac = new Group();
  const cardMat = new MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false });
  const card = new Mesh(new PlaneGeometry(W, H), cardMat);
  card.position.y = H / 2;
  vac.add(card);
  const sh = new Mesh(
    new PlaneGeometry(W * 1.6, 0.45),
    new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.6)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  vac.add(sh);
  scene.add(vac);
  const onCard = (u: number, v: number, out: Vector3) => out.set(-W / 2 + u * W, v * H, 0.04).applyMatrix4(vac.matrixWorld);

  // crumbs on the rug
  const N = 46;
  const crumbGeo = new BoxGeometry(0.045, 0.03, 0.04);
  const crumbs = new InstancedMesh(crumbGeo, new MeshStandardMaterial({ color: 0xe0c08f, roughness: 0.8 }), N);
  const seeds = Array.from({ length: N }, (_, i) => ({
    x: -0.95 + (i / (N - 1)) * 1.9 + MathUtils.randFloatSpread(0.06),
    z: MathUtils.randFloat(-0.05, 0.3),
    r: new Vector3(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
    s: MathUtils.randFloat(0.7, 1.4),
  }));
  scene.add(crumbs);
  // what has reached the tank
  const tank = new InstancedMesh(crumbGeo, new MeshStandardMaterial({ color: 0xa08055, roughness: 0.9 }), N);
  scene.add(tank);

  // 2500W ring + label
  const ringMat = new MeshBasicMaterial({ color: b.accent, toneMapped: false, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const ring = new Mesh(new TorusGeometry(0.9, 0.02, 10, 140), ringMat);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);
  const ring2 = new Mesh(new TorusGeometry(1.25, 0.01, 8, 140), ringMat);
  ring2.rotation.x = Math.PI / 2;
  scene.add(ring2);
  const label = new Mesh(
    new PlaneGeometry(1.6, 0.5),
    new MeshBasicMaterial({ map: textTexture("2500W", "#ff5a2a"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  );
  scene.add(label);

  // the tools that come in the box. Each head hangs from y = 0 (where it fits the tube).
  const black = new MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.45, metalness: 0.2 });
  const red = new MeshStandardMaterial({ color: 0xd42a2a, roughness: 0.35 });
  const tools: Group[] = [];
  const hits: Mesh[] = [];
  const hitMat = new MeshBasicMaterial({ visible: false });
  {
    const brush = new Group();
    const neck = new Mesh(new CylinderGeometry(0.055, 0.06, 0.2, 20), black);
    neck.position.y = -0.1;
    const head = new Mesh(new BoxGeometry(0.3, 0.09, 0.12), black);
    head.position.y = -0.245;
    const btn = new Mesh(new BoxGeometry(0.05, 0.035, 0.03), red);
    btn.position.set(0, -0.12, 0.06);
    const bristles = new Mesh(new BoxGeometry(0.26, 0.03, 0.09), new MeshStandardMaterial({ color: 0x3a3a3a, roughness: 1 }));
    bristles.position.y = -0.3;
    brush.add(neck, head, btn, bristles);
    const crevice = new Group();
    const cn = new Mesh(new CylinderGeometry(0.055, 0.05, 0.16, 20), black);
    cn.position.y = -0.08;
    const blade = new Mesh(new BoxGeometry(0.08, 0.5, 0.035), black);
    blade.position.y = -0.41;
    const tip = new Mesh(new BoxGeometry(0.06, 0.05, 0.03), black);
    tip.position.y = -0.68;
    tip.rotation.z = 0.5;
    crevice.add(cn, blade, tip);
    const holder = new Group();
    const back = new Mesh(new BoxGeometry(0.34, 0.08, 0.03), black);
    holder.add(back);
    for (let i = 0; i < 3; i++) {
      const clip = new Mesh(new BoxGeometry(0.07, 0.07, 0.07), black);
      clip.position.set(-0.11 + i * 0.11, 0, 0.05);
      holder.add(clip);
    }
    tools.push(brush, crevice, holder);
    tools.forEach((t, i) => {
      t.scale.setScalar(0);
      // a generous invisible target so a finger can hit it
      if (i < 2) {
        const h = new Mesh(new BoxGeometry(0.42, i === 1 ? 0.8 : 0.42, 0.3), hitMat);
        h.position.y = i === 1 ? -0.36 : -0.18;
        h.userData.i = i + 1;
        t.add(h);
        hits.push(h);
      }
      scene.add(t);
    });
  }
  // how far each head hangs below the tube, so the vacuum stands on it
  const REACH = [0, 0.315, 0.7];
  const TUBE_U = 85.5 / 177;
  const TUBE_V = 0.118;

  let picked = 0;
  const att = [0, 0, 0]; // 0 = orbiting, 1 = on the vacuum (heads 1, 2)
  const pick = (i: number) => {
    if (i === picked || i < 0 || i >= VAC_HEADS.length) return;
    picked = i;
    o.onPick(i);
  };
  const ray = new Raycaster();
  const ndc = new Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.74) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hits)[0];
    if (hit) pick(hit.object.userData.i === picked ? 0 : (hit.object.userData.i as number));
    else if (ray.intersectObject(card)[0] && picked) pick(0);
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);
  const orbit = new Vector3();
  const mount = new Vector3();
  const up = new Vector3();
  let lift = 0;
  let clipped = false;

  let target = 0;
  let p = 0;
  const tmp = new Object3D();
  const a = new Vector3();
  const bpt = new Vector3();
  const mouth = new Vector3();
  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);

    // 1. glide over the rug (left to right), leaning like in use
    const glide = ease(span(p, 0.04, 0.56));
    const back = ease(span(p, 0.6, 0.74));
    const vx = MathUtils.lerp(-0.95, 0.95, glide) * (1 - back);
    if (p < 0.7 && picked) pick(0);
    for (let i = 1; i < att.length; i++) att[i] = MathUtils.clamp(att[i] + (picked === i ? dt : -dt) / 0.7, 0, 1);
    const on = picked ? ease(att[picked]) : 0;
    lift += ((picked ? (REACH[picked] - TUBE_V * H) * on : 0) - lift) * Math.min(1, dt * 8);
    vac.position.set(vx, lift, 0);
    vac.rotation.z = (glide > 0 && glide < 1 ? -0.1 : -0.1 * (1 - back)) + Math.sin(t * 3) * 0.006;
    vac.updateMatrixWorld();
    // the floor brush comes off as soon as another head is on its way
    const anyOn = att[1] > 0.12 || att[2] > 0.12;
    if (anyOn !== clipped) {
      clipped = anyOn;
      cardMat.clippingPlanes = anyOn ? [cut] : null;
      cardMat.needsUpdate = true;
    }
    onCard(TUBE_U, TUBE_V, mount);
    up.set(0, 1, 0).applyQuaternion(vac.quaternion);
    cut.setFromNormalAndCoplanarPoint(up, mount);
    onCard(0.5, 0.04, mouth);

    // 2. crumbs fly into the nozzle, up the tube, into the tank
    let inTank = 0;
    seeds.forEach((sd, i) => {
      // driven by how far it has travelled, so crumbs stay in the tank on the way back
      const s = clamp01((MathUtils.lerp(-0.95, 0.95, glide) - sd.x + 0.32) / 0.42);
      if (s <= 0) {
        tmp.position.set(sd.x, 0.03, sd.z);
        tmp.rotation.set(sd.r.x, sd.r.y, sd.r.z);
        tmp.scale.setScalar(sd.s);
      } else if (s < 1) {
        if (s < 0.3) {
          const k = s / 0.3;
          a.set(sd.x, 0.03, sd.z);
          tmp.position.lerpVectors(a, mouth, ease(k));
          tmp.position.y += Math.sin(k * Math.PI) * 0.12;
        } else {
          const k = (s - 0.3) / 0.7;
          onCard(0.5, 0.06 + k * 0.6, bpt);
          tmp.position.copy(bpt);
          tmp.position.x += Math.sin(k * 30 + i) * 0.03;
        }
        tmp.rotation.set(sd.r.x + s * 20, sd.r.y + s * 14, 0);
        tmp.scale.setScalar(sd.s * 0.8);
      } else {
        tmp.scale.setScalar(0);
        inTank++;
      }
      tmp.updateMatrix();
      crumbs.setMatrixAt(i, tmp.matrix);
    });
    crumbs.instanceMatrix.needsUpdate = true;
    // the clear tank fills from the bottom (both sides of the red handle)
    for (let i = 0; i < N; i++) {
      if (i < inTank) {
        const row = Math.floor(i / 3);
        onCard(0.64 + ((i % 3) - 1) * 0.03, 0.645 + row * 0.009, tmp.position);
        tmp.position.z += 0.01;
        tmp.rotation.set(i, i * 2, 0);
        tmp.scale.setScalar(0.45);
      } else tmp.scale.setScalar(0);
      tmp.updateMatrix();
      tank.setMatrixAt(i, tmp.matrix);
    }
    tank.instanceMatrix.needsUpdate = true;

    // 3. power ring and tools
    const power = ease(span(p, 0.76, 0.9));
    ringMat.opacity = power * (0.65 + Math.sin(t * 4) * 0.25);
    ring.position.set(vx, 0.06, 0);
    ring2.position.set(vx, 0.06, 0);
    ring.scale.setScalar(0.7 + power * 0.3 + Math.sin(t * 2) * 0.03);
    ring2.scale.setScalar(0.6 + power * 0.4);
    const lm = label.material as MeshBasicMaterial;
    // on tall phone screens the try-on buttons sit where the label would be
    lm.opacity = o.container.clientHeight > o.container.clientWidth * 1.2 ? 0 : power;
    label.position.set(vx, H + 0.25 + (1 - power) * 0.3, 0.1);
    tools.forEach((tool, i) => {
      const ang = (i / tools.length) * TAU + t * 0.5;
      orbit.set(vx + Math.sin(ang) * 1.05, 1.1 + i * 0.35 + Math.sin(t + i) * 0.06 + 0.25, Math.cos(ang) * 0.6);
      const k = i < 2 ? ease(att[i + 1]) : 0;
      tool.position.lerpVectors(orbit, mount, k);
      // on its way in it also rises a little, like it is being lifted onto the tube
      tool.position.y += Math.sin(k * Math.PI) * 0.35;
      tool.rotation.set(0.3 * (1 - k), (t * 0.8 + i) * (1 - k), MathUtils.lerp(0.2, vac.rotation.z, k));
      tool.scale.setScalar(power * MathUtils.lerp(1.7, 1, k));
    });

    // while trying the heads on, pull back so the whole vacuum fits between the buttons and the buy bar
    const tall = o.container.clientHeight > o.container.clientWidth * 1.2;
    const back2 = tall ? power : 0;
    const dist = b.distanceFor(1.38, 1.85) * (1 + 0.55 * back2);
    camera.position.set(Math.sin(t * 0.2) * 0.15, 1.75 + dist * 0.16, dist);
    camera.lookAt(0, 1.55 + 0.5 * back2, 0);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    pick,
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      b.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// The air fryer (person 2026-12-09): its own move. The touch screen lights up,
// the basket slides out, fries drop in, it slides back and hot air swirls round
// while the window glows, then the basket comes out golden and steaming and the
// 18 programs circle the fryer (tap one).
// ---------------------------------------------------------------------------

/** The 18 programs as food pictures with their name (person 2026-12-09: food instead of numbers, no emojis). */
const FRY_PROGRAMS = ["بطاطا", "دجاج", "سمك", "روبيان", "ستيك", "بيتزا", "كيك", "خضار", "بيض", "نقانق", "خبز", "كباب", "دونات", "ذرة", "بسكويت", "فطر", "جزر", "تفاح"];

type G2 = CanvasRenderingContext2D;
const fillPath = (g: G2, color: string, draw: () => void, stroke?: string) => {
  g.beginPath();
  draw();
  g.fillStyle = color;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 3;
    g.stroke();
  }
};
/** simple flat food pictures, drawn in a 100 x 100 box at (0,0) */
const FOOD_ART: ((g: G2) => void)[] = [
  // fries
  (g) => {
    ["#f6c445", "#f0b330", "#f7cf5c", "#eeb032", "#f6c445"].forEach((c, i) => fillPath(g, c, () => g.roundRect(24 + i * 11, 10 + (i % 2) * 8, 9, 50, 3)));
    fillPath(g, "#e03b2f", () => {
      g.moveTo(18, 44);
      g.lineTo(82, 44);
      g.lineTo(74, 94);
      g.lineTo(26, 94);
      g.closePath();
    });
  },
  // drumstick
  (g) => {
    fillPath(g, "#f3efe6", () => g.roundRect(14, 66, 30, 10, 5));
    fillPath(g, "#f3efe6", () => g.arc(14, 64, 8, 0, TAU));
    fillPath(g, "#f3efe6", () => g.arc(14, 80, 8, 0, TAU));
    fillPath(g, "#c8742c", () => g.ellipse(62, 46, 34, 27, -0.6, 0, TAU));
    fillPath(g, "#e09a46", () => g.ellipse(56, 38, 16, 9, -0.6, 0, TAU));
  },
  // fish
  (g) => {
    fillPath(g, "#5aa8d8", () => g.ellipse(46, 50, 36, 20, 0, 0, TAU));
    fillPath(g, "#3d8cc0", () => {
      g.moveTo(78, 50);
      g.lineTo(98, 30);
      g.lineTo(98, 70);
      g.closePath();
    });
    fillPath(g, "#fff", () => g.arc(24, 45, 6, 0, TAU));
    fillPath(g, "#1a1a1a", () => g.arc(24, 45, 3, 0, TAU));
  },
  // shrimp
  (g) => {
    g.lineCap = "round";
    g.strokeStyle = "#f2774a";
    g.lineWidth = 22;
    g.beginPath();
    g.arc(50, 50, 28, Math.PI * 0.85, Math.PI * 2.25);
    g.stroke();
    fillPath(g, "#f2774a", () => {
      g.moveTo(22, 64);
      g.lineTo(6, 82);
      g.lineTo(30, 80);
      g.closePath();
    });
    g.strokeStyle = "#ffb08c";
    g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (1.15 + i * 0.25);
      g.beginPath();
      g.moveTo(50 + Math.cos(a) * 18, 50 + Math.sin(a) * 18);
      g.lineTo(50 + Math.cos(a) * 38, 50 + Math.sin(a) * 38);
      g.stroke();
    }
  },
  // steak
  (g) => {
    fillPath(g, "#9c2b25", () => {
      g.moveTo(14, 40);
      g.bezierCurveTo(20, 10, 80, 12, 88, 38);
      g.bezierCurveTo(96, 70, 70, 90, 46, 84);
      g.bezierCurveTo(20, 80, 8, 60, 14, 40);
    });
    fillPath(g, "#f1e3d3", () => g.ellipse(36, 50, 10, 7, 0.3, 0, TAU));
    g.strokeStyle = "#5e1612";
    g.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(44 + i * 12, 30);
      g.lineTo(60 + i * 12, 72);
      g.stroke();
    }
  },
  // pizza slice
  (g) => {
    fillPath(g, "#f2c25a", () => {
      g.moveTo(50, 94);
      g.lineTo(12, 18);
      g.quadraticCurveTo(50, 2, 88, 18);
      g.closePath();
    });
    fillPath(g, "#c98a36", () => {
      g.moveTo(12, 18);
      g.quadraticCurveTo(50, 2, 88, 18);
      g.lineTo(84, 26);
      g.quadraticCurveTo(50, 12, 16, 26);
      g.closePath();
    });
    [[40, 36], [60, 40], [50, 60], [36, 52]].forEach(([x, y]) => fillPath(g, "#d13b2f", () => g.arc(x, y, 6, 0, TAU)));
  },
  // cupcake
  (g) => {
    fillPath(g, "#f2a7c0", () => {
      g.arc(50, 46, 30, Math.PI, 0);
      g.closePath();
    });
    fillPath(g, "#f7c3d4", () => g.arc(50, 22, 12, 0, TAU));
    fillPath(g, "#d93b4a", () => g.arc(50, 10, 6, 0, TAU));
    fillPath(g, "#c98a36", () => {
      g.moveTo(22, 48);
      g.lineTo(78, 48);
      g.lineTo(70, 92);
      g.lineTo(30, 92);
      g.closePath();
    });
  },
  // broccoli
  (g) => {
    fillPath(g, "#9fc95a", () => g.roundRect(42, 50, 16, 44, 6));
    [[30, 42, 18], [50, 30, 20], [70, 42, 18], [50, 50, 16]].forEach(([x, y, r]) => fillPath(g, "#3f9a3a", () => g.arc(x, y, r, 0, TAU)));
  },
  // fried egg
  (g) => {
    fillPath(g, "#ffffff", () => {
      g.moveTo(20, 50);
      g.bezierCurveTo(10, 20, 50, 6, 70, 18);
      g.bezierCurveTo(96, 30, 96, 70, 70, 84);
      g.bezierCurveTo(44, 98, 26, 80, 20, 50);
    });
    fillPath(g, "#f6b72c", () => g.arc(54, 50, 16, 0, TAU));
  },
  // sausages
  (g) => {
    g.lineCap = "round";
    ["#b5502f", "#c8643a"].forEach((c, i) => {
      g.strokeStyle = c;
      g.lineWidth = 20;
      g.beginPath();
      g.moveTo(16, 36 + i * 30);
      g.quadraticCurveTo(50, 22 + i * 30, 84, 36 + i * 30);
      g.stroke();
    });
  },
  // bread loaf
  (g) => {
    fillPath(g, "#d89a4a", () => {
      g.moveTo(10, 80);
      g.lineTo(10, 46);
      g.bezierCurveTo(10, 14, 90, 14, 90, 46);
      g.lineTo(90, 80);
      g.closePath();
    });
    g.strokeStyle = "#a56a26";
    g.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(30 + i * 18, 30);
      g.lineTo(38 + i * 18, 46);
      g.stroke();
    }
  },
  // kebab skewer
  (g) => {
    g.strokeStyle = "#cfcfd4";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(10, 90);
    g.lineTo(92, 8);
    g.stroke();
    ["#8f2f22", "#e0462f", "#8f2f22", "#4f9a3a", "#8f2f22"].forEach((c, i) => fillPath(g, c, () => g.roundRect(18 + i * 13, 58 - i * 13, 18, 18, 5)));
  },
  // donut
  (g) => {
    fillPath(g, "#d18b3c", () => g.arc(50, 50, 38, 0, TAU));
    fillPath(g, "#f28bb0", () => g.arc(50, 47, 32, 0, TAU));
    g.globalCompositeOperation = "destination-out";
    fillPath(g, "#000", () => g.arc(50, 50, 12, 0, TAU));
    g.globalCompositeOperation = "source-over";
  },
  // corn
  (g) => {
    fillPath(g, "#5aa83a", () => {
      g.moveTo(50, 96);
      g.quadraticCurveTo(14, 60, 30, 26);
      g.quadraticCurveTo(40, 70, 50, 96);
    });
    fillPath(g, "#f5cc3a", () => g.ellipse(52, 44, 16, 38, 0, 0, TAU));
    fillPath(g, "#4a9a30", () => {
      g.moveTo(50, 96);
      g.quadraticCurveTo(86, 60, 72, 30);
      g.quadraticCurveTo(62, 70, 50, 96);
    });
  },
  // cookie
  (g) => {
    fillPath(g, "#d9a25a", () => g.arc(50, 50, 38, 0, TAU));
    [[36, 36], [60, 32], [64, 58], [40, 64], [52, 48]].forEach(([x, y]) => fillPath(g, "#4a2a16", () => g.arc(x, y, 5, 0, TAU)));
  },
  // mushroom
  (g) => {
    fillPath(g, "#efe4d2", () => g.roundRect(38, 48, 24, 42, 8));
    fillPath(g, "#b8743e", () => {
      g.arc(50, 52, 40, Math.PI, 0);
      g.closePath();
    });
    [[34, 34], [56, 26], [66, 42]].forEach(([x, y]) => fillPath(g, "#e8cfa8", () => g.arc(x, y, 5, 0, TAU)));
  },
  // carrot
  (g) => {
    fillPath(g, "#f08a24", () => {
      g.moveTo(30, 22);
      g.lineTo(62, 30);
      g.lineTo(26, 94);
      g.closePath();
    });
    fillPath(g, "#3f9a3a", () => g.ellipse(52, 14, 6, 14, 0.6, 0, TAU));
    fillPath(g, "#4fae3f", () => g.ellipse(40, 12, 6, 13, -0.2, 0, TAU));
  },
  // apple
  (g) => {
    fillPath(g, "#d83a34", () => {
      g.moveTo(50, 30);
      g.bezierCurveTo(20, 10, 4, 50, 22, 78);
      g.bezierCurveTo(34, 96, 46, 88, 50, 86);
      g.bezierCurveTo(54, 88, 66, 96, 78, 78);
      g.bezierCurveTo(96, 50, 80, 10, 50, 30);
    });
    g.strokeStyle = "#5a3a1a";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(50, 30);
    g.lineTo(54, 12);
    g.stroke();
    fillPath(g, "#4fae3f", () => g.ellipse(64, 16, 10, 5, -0.4, 0, TAU));
  },
];

function tileTexture(i: number, accent: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 192;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.roundRect(8, 8, 176, 176, 36);
  const bg = g.createLinearGradient(0, 0, 192, 192);
  bg.addColorStop(0, "rgba(44,33,26,0.97)");
  bg.addColorStop(1, "rgba(12,10,9,0.97)");
  g.fillStyle = bg;
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = accent;
  g.stroke();
  g.save();
  g.translate(56, 22);
  g.scale(0.8, 0.8);
  FOOD_ART[i](g);
  g.restore();
  g.font = "800 30px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.direction = "rtl";
  g.fillStyle = "#fff";
  g.fillText(FRY_PROGRAMS[i], 96, 150);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createFryerScene(o: { canvas: HTMLCanvasElement; container: HTMLElement; accent: string; onReady(): void }): ScrollHandle {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera, renderer } = b;

  // the fryer: the owner's cut-out photo, with its drawer cut out as its own piece
  const H = 2.4;
  const ASPECT = 599 / 660;
  const W = H * ASPECT;
  const tex = new TextureLoader().load("/product/fryer/cut-700.webp", () => requestAnimationFrame(() => o.onReady()));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const fryer = new Group();
  scene.add(fryer);
  const card = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false }));
  card.position.y = H / 2;
  fryer.add(card);
  const sh = new Mesh(new PlaneGeometry(W * 1.5, 0.7), new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.65)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  fryer.add(sh);
  /** a point on the photo: u from the left, v from the bottom */
  const at = (u: number, v: number, z = 0) => new Vector3(-W / 2 + u * W, v * H, z);

  // drawer: same photo, only the part from the seam down
  const DU = 480 / 599;
  const DV = 1 - 375 / 660;
  const dW = W * DU;
  const dH = H * DV;
  const dGeo = new PlaneGeometry(dW, dH);
  const uv = dGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * DU, uv.getY(i) * DV);
  const dCenter = at(DU / 2, DV / 2);
  // the dark opening left behind (glows warm while it cooks)
  const hole = new Mesh(new PlaneGeometry(dW * 0.94, dH * 0.9), new MeshBasicMaterial({ map: radialTexture("#3a1c0a", "#070605"), toneMapped: false }));
  hole.position.copy(dCenter).setZ(0.004);
  hole.visible = false;
  fryer.add(hole);
  const drawer = new Group();
  fryer.add(drawer);
  const face = new Mesh(dGeo, new MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false }));
  face.position.z = 0.012;
  drawer.add(face);
  // warm glow in the window
  const glowMat = new MeshBasicMaterial({ map: radialTexture("rgba(255,150,50,1)", "rgba(255,90,20,0)"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const glow = new Mesh(new PlaneGeometry(W * 0.62, H * 0.34), glowMat);
  glow.position.set(-W / 2 + (195 / 599) * W - dCenter.x, H * (1 - 475 / 660) - dCenter.y, 0.02);
  drawer.add(glow);

  // the basket behind the drawer front, open at the top
  const BD = 1.05;
  const bW = dW * 0.86;
  const bH = dH * 0.9;
  const dark = new MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.55, metalness: 0.25 });
  const inner = new MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.8, metalness: 0.1 });
  const basket = new Group();
  const floor = new Mesh(new BoxGeometry(bW, 0.03, BD), inner);
  floor.position.y = -bH / 2;
  const wl = new Mesh(new BoxGeometry(0.035, bH, BD), dark);
  wl.position.x = -bW / 2;
  const wr = wl.clone();
  wr.position.x = bW / 2;
  const wb = new Mesh(new BoxGeometry(bW, bH, 0.035), dark);
  wb.position.z = -BD / 2;
  const rim = new Mesh(new BoxGeometry(bW + 0.05, 0.04, 0.05), new MeshStandardMaterial({ color: 0x0f0f10, roughness: 0.4 }));
  rim.position.set(0, bH / 2, -BD / 2);
  basket.add(floor, wl, wr, wb, rim);
  // its rim sits just above the drawer front, so the food inside shows
  basket.position.set(0, dH / 2 + 0.03 - bH / 2, -BD / 2);
  drawer.add(basket);
  drawer.position.copy(dCenter);

  // fries: fall into the basket, then turn golden
  const N = 22;
  const raw = new Color(0xf3dfa0);
  const gold = new Color(0xd98a2b);
  const fryMat = new MeshStandardMaterial({ color: raw.clone(), roughness: 0.6, emissive: 0x6a2a00, emissiveIntensity: 0 });
  const fries = new InstancedMesh(new BoxGeometry(0.06, 0.06, 0.4), fryMat, N);
  const fs = Array.from({ length: N }, (_, i) => ({
    x: MathUtils.randFloatSpread(bW * 0.72),
    z: MathUtils.randFloat(-BD * 0.4, BD * 0.4),
    y: bH / 2 - 0.16 + (i % 4) * 0.06,
    ry: MathUtils.randFloatSpread(1.4),
    rz: MathUtils.randFloatSpread(0.3),
    d: (i / N) * 0.55,
  }));
  basket.add(fries);

  // steam over the cooked fries
  const steamTex = radialTexture("rgba(255,255,255,0.55)", "rgba(255,255,255,0)");
  const steam = Array.from({ length: 9 }, (_, i) => {
    const m = new Mesh(new PlaneGeometry(0.45, 0.45), new MeshBasicMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
    m.userData = { x: MathUtils.randFloatSpread(bW * 0.6), z: MathUtils.randFloatSpread(BD * 0.5), off: i / 9 };
    basket.add(m);
    return m;
  });

  // hot air: sparks circle the fryer and rise, then fall back down the front
  const AIR = 90;
  const airMat = new MeshBasicMaterial({ color: new Color(0xff9a3c), toneMapped: false, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const air = new InstancedMesh(sparkGeometry(), airMat, AIR);
  const airSeeds = Array.from({ length: AIR }, (_, i) => ({ ph: (i / AIR) * TAU, off: Math.random(), sp: MathUtils.randFloat(0.25, 0.4), s: MathUtils.randFloat(0.6, 1.3) }));
  scene.add(air);

  // touch screen: rings ripple out from a finger tap on the display, then 200°C floats up
  const tapMat = new MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const taps = [0, 1, 2].map(() => {
    const m = new Mesh(new TorusGeometry(0.12, 0.012, 8, 48), tapMat);
    m.position.copy(at(0.33, 0.6, 0.03));
    fryer.add(m);
    return m;
  });
  const temp = new Mesh(new PlaneGeometry(1.3, 0.4), new MeshBasicMaterial({ map: textTexture("200°C", "#ff7a2a"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  scene.add(temp);
  const big = new Mesh(new PlaneGeometry(1.4, 0.44), new MeshBasicMaterial({ map: textTexture("18", "#ff7a2a"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  scene.add(big);

  // the 18 programs circle the fryer at the end; tap one to bring it forward
  const accentCss = `#${b.accent.getHexString()}`;
  const tiles = FRY_PROGRAMS.map((_, i) => {
    const m = new Mesh(new PlaneGeometry(0.56, 0.56), new MeshBasicMaterial({ map: tileTexture(i, accentCss), transparent: true, depthWrite: false, toneMapped: false }));
    m.userData.i = i;
    m.renderOrder = 2;
    scene.add(m);
    return m;
  });
  let chosen = -1;
  let chosenAt = 0;
  const ray = new Raycaster();
  const ndc = new Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.82) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(tiles)[0];
    if (hit) {
      chosen = hit.object.userData.i as number;
      chosenAt = clock;
    }
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);

  let target = 0;
  let p = 0;
  let clock = 0;
  const tmp = new Object3D();
  const dir = new Vector3(-0.42, -0.16, 1).normalize();
  const front = new Vector3();
  b.setTick((dt, t) => {
    clock = t;
    p += (target - p) * Math.min(1, dt * 6);

    // 1. touch screen
    const touch = 1 - span(p, 0.16, 0.24);
    taps.forEach((m, i) => {
      const k = (t * 0.7 + i / 3) % 1;
      m.scale.setScalar(0.4 + k * 2.2);
      m.visible = touch > 0.01;
    });
    tapMat.opacity = 0.7 * touch * (0.6 + 0.4 * Math.sin(t * 3));
    const tempOn = ease(span(p, 0.02, 0.12)) * (1 - span(p, 0.2, 0.26)) + ease(span(p, 0.6, 0.66)) * (1 - span(p, 0.78, 0.82));
    (temp.material as MeshBasicMaterial).opacity = tempOn;
    temp.position.copy(at(0.33, 1.02 + 0.1 * tempOn, 0.1));

    // 2. basket out, fries in, basket back; 4. out again, golden
    const out1 = ease(span(p, 0.18, 0.3)) * (1 - ease(span(p, 0.5, 0.6)));
    const out2 = ease(span(p, 0.8, 0.9));
    const slide = Math.max(out1, out2) * 0.95;
    drawer.position.copy(dCenter).addScaledVector(dir, slide);
    hole.visible = slide > 0.01;
    const drop = span(p, 0.28, 0.5);
    const cook = ease(span(p, 0.6, 0.8));
    fryMat.color.copy(raw).lerp(gold, cook);
    fryMat.emissiveIntensity = cook * 0.35;
    fs.forEach((f, i) => {
      const k = ease(clamp01((drop - f.d) / 0.35));
      tmp.position.set(f.x, f.y + (1 - k) * 1.6, f.z);
      tmp.rotation.set(0.05 + (1 - k) * 2, f.ry + (1 - k) * 3, f.rz);
      tmp.scale.setScalar(k > 0 ? 1 : 0);
      tmp.updateMatrix();
      fries.setMatrixAt(i, tmp.matrix);
    });
    fries.instanceMatrix.needsUpdate = true;
    steam.forEach((m) => {
      const k = (m.userData.off + t * 0.35) % 1;
      m.position.set(m.userData.x + Math.sin(t + m.userData.off * 9) * 0.05, bH / 2 + k * 1.2, m.userData.z);
      m.scale.setScalar(0.6 + k * 1.2);
      m.quaternion.copy(camera.quaternion);
      (m.material as MeshBasicMaterial).opacity = out2 * Math.sin(k * Math.PI) * 0.75;
    });

    // 3. hot air swirls around while the window glows
    const hot = ease(span(p, 0.58, 0.66)) * (1 - ease(span(p, 0.8, 0.88)));
    airMat.opacity = hot * 0.9;
    airSeeds.forEach((q, i) => {
      const k = (q.off + t * q.sp) % 1;
      const a = q.ph + t * 2.4 + k * 2;
      const r = 1.3 + Math.sin(k * TAU + i) * 0.12;
      // a loop: up the back, over the top, down the front
      const y = 0.25 + (Math.sin(a * 0.5 + k * TAU) * 0.5 + 0.5) * (H + 0.3);
      tmp.position.set(Math.sin(a) * r, y, Math.cos(a) * r * 0.55);
      tmp.scale.setScalar(q.s * hot);
      tmp.updateMatrix();
      air.setMatrixAt(i, tmp.matrix);
    });
    air.instanceMatrix.needsUpdate = true;
    glowMat.opacity = Math.max(hot, out2 * 0.4) * (0.75 + Math.sin(t * 5) * 0.15);

    // 5. the 18 programs
    const ringOn = ease(span(p, 0.84, 0.96));
    const bm = big.material as MeshBasicMaterial;
    // on tall phone screens the «المس أي برنامج» hint sits there instead
    bm.opacity = o.container.clientHeight > o.container.clientWidth * 1.2 ? 0 : ringOn;
    big.position.set(0, H + 0.35 + (1 - ringOn) * 0.3, 0.2);
    if (chosen >= 0 && t - chosenAt > 2.2) chosen = -1;
    tiles.forEach((m, i) => {
      // two rings of 9 so the food pictures never pile on each other
      const row = i % 2;
      const a = ((i >> 1) / 9) * TAU + row * (TAU / 18) + t * (row ? -0.2 : 0.22);
      const pick = chosen === i ? ease(Math.min(1, (t - chosenAt) / 0.4)) * (1 - ease(clamp01((t - chosenAt - 1.6) / 0.6))) : 0;
      front.set(Math.sin(a) * (row ? 2.05 : 1.85), (row ? 0.75 : 1.95) + Math.sin(a * 2 + t) * 0.08, Math.cos(a) * 1.2);
      m.position.copy(front);
      m.position.lerp(at(0.4, 0.62, 1.6), pick);
      m.quaternion.copy(camera.quaternion);
      m.scale.setScalar(ringOn * (0.9 + 0.2 * (Math.cos(a) * 0.5 + 0.5)) * (1 + pick * 1.6));
      m.visible = ringOn > 0.01;
    });

    // looks down a little more while the basket is out, to see the food in it
    const dist = b.distanceFor(2.2, 1.7);
    camera.position.set(Math.sin(t * 0.25) * 0.2, 1.3 + dist * (0.26 + slide * 0.22), dist);
    camera.lookAt(0, 1.15 - slide * 0.15, 0);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      b.dispose();
    },
  };
}

/** small low-poly sphere for the hot-air sparks */
function sparkGeometry() {
  return new CircleGeometry(0.03, 10);
}

// ---------------------------------------------------------------------------
// The slow juicer (person 2026-12-09): its own move. An orange, a lemon and a
// pomegranate drop into the top, the screw turns slowly and the chamber fills,
// juice pours from the spout into a glass, then pick a fruit to change the juice.
// ---------------------------------------------------------------------------

/** The fruits the person's text names, in the order of the try buttons. */
export const JUICE_FRUITS = ["برتقال", "ليمون", "رمان"];
const JUICE_COLORS = [0xff961c, 0xf2d43c, 0xb0142c];

export function createJuicerScene(o: {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  accent: string;
  onReady(): void;
  onPick(i: number): void;
}): ScrollHandle & { pick(i: number): void } {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera, renderer } = b;

  // the juicer: the owner's cut-out photo
  const H = 3.0;
  const W = H * (334 / 656);
  const tex = new TextureLoader().load("/product/juicer/cut-700.webp", () => requestAnimationFrame(() => o.onReady()));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const card = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false }));
  card.position.y = H / 2;
  scene.add(card);
  const sh = new Mesh(new PlaneGeometry(W * 1.7, 0.6), new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.65)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  scene.add(sh);
  /** a point on the photo: u from the left, v from the bottom */
  const at = (u: number, v: number, z = 0) => new Vector3(-W / 2 + u * W, v * H, z);
  const mouth = at(0.47, 0.99, 0.05);
  const spout = at(0.06, 0.465, 0.06);

  const juice = new Color(JUICE_COLORS[0]);
  const juiceWant = new Color(JUICE_COLORS[0]);

  // the fruits: orange, lemon (a little long) and pomegranate (with its crown)
  const fruit = (i: number) => {
    const g = new Group();
    const body = new Mesh(new SphereGeometry(i === 1 ? 0.15 : 0.18, 28, 20), new MeshStandardMaterial({ color: [0xff8a1a, 0xf2d33a, 0xa8122a][i], roughness: i === 2 ? 0.35 : 0.6, metalness: 0 }));
    if (i === 1) body.scale.set(1, 1, 1.35);
    g.add(body);
    if (i === 2) {
      const crown = new Mesh(new CylinderGeometry(0.035, 0.05, 0.07, 6), new MeshStandardMaterial({ color: 0x7a0c1c, roughness: 0.5 }));
      crown.position.y = 0.19;
      g.add(crown);
    } else {
      const leaf = new Mesh(new SphereGeometry(0.05, 10, 6), new MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.6 }));
      leaf.scale.set(1.6, 0.35, 0.8);
      leaf.position.set(0.04, i === 1 ? 0.15 : 0.18, 0);
      g.add(leaf);
    }
    g.scale.setScalar(0);
    scene.add(g);
    return g;
  };
  const fruits = [0, 1, 2].map(fruit);
  // big invisible targets so a finger can pick a fruit in the last part
  const hitMat = new MeshBasicMaterial({ visible: false });
  fruits.forEach((f, i) => {
    const h = new Mesh(new SphereGeometry(0.38, 8, 6), hitMat);
    h.userData.i = i;
    f.add(h);
  });

  // the slow screw inside the clear chamber: a glowing helix turning slowly
  const pts: Vector3[] = [];
  for (let i = 0; i <= 80; i++) {
    const k = i / 80;
    pts.push(new Vector3(Math.sin(k * TAU * 3) * 0.22, k * 0.5, Math.cos(k * TAU * 3) * 0.22));
  }
  const screwMat = new MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const screw = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 160, 0.018, 8, false), screwMat);
  screw.position.copy(at(0.46, 0.51, 0.12));
  scene.add(screw);
  // juice level in the chamber
  const levelMat = new MeshBasicMaterial({ color: juice, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const level = new Mesh(new PlaneGeometry(W * 0.44, 1), levelMat);
  scene.add(level);

  // the glass under the spout
  const gx = spout.x - 0.12;
  const gz = 0.45;
  const GR = 0.21;
  const GH = 0.72;
  const glassMat = new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22, clearcoat: 1, side: DoubleSide, depthWrite: false });
  const glass = new Mesh(new CylinderGeometry(GR, GR * 0.88, GH, 40, 1, true), glassMat);
  glass.position.set(gx, GH / 2 + 0.01, gz);
  scene.add(glass);
  const glassRim = new Mesh(new TorusGeometry(GR, 0.008, 8, 48), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  glassRim.rotation.x = Math.PI / 2;
  glassRim.position.set(gx, GH + 0.01, gz);
  scene.add(glassRim);
  const glassBase = new Mesh(new CylinderGeometry(GR * 0.88, GR * 0.88, 0.04, 40), glassMat);
  glassBase.position.set(gx, 0.03, gz);
  scene.add(glassBase);
  const fillMat = new MeshStandardMaterial({ color: juice, roughness: 0.2, metalness: 0, emissive: juice, emissiveIntensity: 0.25, transparent: true, opacity: 0.92 });
  const fill = new Mesh(new CylinderGeometry(GR * 0.94, GR * 0.84, 1, 40), fillMat);
  scene.add(fill);
  // the stream from the spout
  const streamMat = new MeshStandardMaterial({ color: juice, roughness: 0.15, emissive: juice, emissiveIntensity: 0.3, transparent: true, opacity: 0.95 });
  const stream = new Mesh(new CylinderGeometry(0.022, 0.03, 1, 12), streamMat);
  scene.add(stream);
  // a few drops splash off the stream
  const DROPS = 18;
  const dropMesh = new InstancedMesh(new SphereGeometry(0.022, 8, 6), streamMat, DROPS);
  scene.add(dropMesh);

  let picked = 0;
  const pick = (i: number) => {
    if (i === picked || i < 0 || i >= JUICE_FRUITS.length) return;
    picked = i;
    juiceWant.setHex(JUICE_COLORS[i]);
    pop = 0;
    o.onPick(i);
  };
  let pop = 1;
  const ray = new Raycaster();
  const ndc = new Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.8) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(fruits, true).find((h) => h.object.userData.i !== undefined);
    if (hit) pick(hit.object.userData.i as number);
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);

  let target = 0;
  let p = 0;
  const tmp = new Object3D();
  const sky = new Vector3();
  const orbit = new Vector3();
  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);
    juice.lerp(juiceWant, Math.min(1, dt * 4));
    levelMat.color.copy(juice);
    fillMat.color.copy(juice);
    fillMat.emissive.copy(juice);
    streamMat.color.copy(juice);
    streamMat.emissive.copy(juice);
    pop = Math.min(1, pop + dt / 0.6);

    // 1. the fruits drop into the top one by one; 4. they circle the juicer to be picked
    const ring = ease(span(p, 0.8, 0.92));
    fruits.forEach((f, i) => {
      const k = span(p, 0.05 + i * 0.08, 0.17 + i * 0.08);
      sky.set(mouth.x + (i - 1) * 0.25, mouth.y + 0.6, 0.3);
      const a = (i / 3) * TAU + t * 0.45;
      orbit.set(Math.sin(a) * 1.3, 2.0 + Math.sin(t * 1.2 + i) * 0.1, Math.cos(a) * 0.75 + 0.2);
      if (ring > 0) {
        f.position.copy(orbit);
        const bump = picked === i ? 1 + 0.35 * Math.sin(pop * Math.PI) + 0.15 : 1;
        f.scale.setScalar(ring * 1.1 * bump);
        f.rotation.set(0.3, t * 0.8 + i, 0);
      } else if (k <= 0 || k >= 1) {
        f.scale.setScalar(0);
      } else {
        const e = k * k;
        f.position.lerpVectors(sky, mouth, e);
        f.rotation.set(k * 4, k * 6, 0);
        // shrinks as it goes into the chute
        f.scale.setScalar(Math.min(1, k * 6) * (1 - span(k, 0.85, 1)) * 1.4);
      }
    });

    // 2. the screw turns slowly, the chamber fills
    const squeeze = ease(span(p, 0.3, 0.4)) * (1 - ease(span(p, 0.86, 0.95)) * 0.6);
    screwMat.opacity = squeeze * 0.85;
    screw.rotation.y = t * 0.9;
    const lv = ease(span(p, 0.32, 0.58)) * 0.75;
    levelMat.opacity = lv > 0.01 ? 0.45 : 0;
    level.scale.y = Math.max(0.001, lv * 0.38);
    level.position.copy(at(0.46, 0.505, 0.1)).setY(0.505 * H + (lv * 0.38) / 2);

    // 3. juice pours from the spout into the glass
    const pour = span(p, 0.56, 0.84);
    const flowing = pour > 0 && p < 0.97 ? Math.min(1, pour * 8) : 0;
    const filled = ease(pour) * 0.85 + (p >= 0.84 ? 0.85 - ease(pour) * 0.85 : 0);
    const fh = Math.max(0.001, GH * filled);
    fill.visible = filled > 0.01;
    fill.scale.y = fh;
    fill.position.set(gx, 0.05 + fh / 2, gz);
    const top = 0.05 + fh;
    const from = new Vector3(spout.x - 0.03, spout.y - 0.04, gz * 0.35);
    const to = new Vector3(gx, top, gz);
    const len = from.distanceTo(to);
    stream.visible = flowing > 0.02;
    stream.scale.set(flowing, len, flowing);
    stream.position.lerpVectors(from, to, 0.5);
    stream.quaternion.setFromUnitVectors(UP, new Vector3().subVectors(from, to).normalize());
    for (let i = 0; i < DROPS; i++) {
      const k = (i / DROPS + t * 1.4) % 1;
      const a = i * 2.39;
      tmp.position.set(gx + Math.cos(a) * k * 0.25, top + Math.sin(k * Math.PI) * 0.18, gz + Math.sin(a) * k * 0.2);
      tmp.scale.setScalar(flowing * (1 - k) * (flowing > 0.02 ? 1 : 0));
      tmp.updateMatrix();
      dropMesh.setMatrixAt(i, tmp.matrix);
    }
    dropMesh.instanceMatrix.needsUpdate = true;

    const tall = o.container.clientHeight > o.container.clientWidth * 1.2;
    const dist = b.distanceFor(1.6, 2.15) * (tall ? 1.1 : 1);
    camera.position.set(Math.sin(t * 0.25) * 0.2, 1.45 + dist * 0.18, dist);
    camera.lookAt(0, tall ? 1.7 : 1.55, 0);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    pick,
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      b.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// The single electric cooker (person 2026-12-09): its own move. The glass top
// glows red ring by ring, heat rises with 3200W, a pan comes down and the food
// sizzles with steam, then the pan lifts and a shine sweeps the clean glass.
// Tap the cooker at the end to switch it on and off.
// ---------------------------------------------------------------------------

/** concentric red coil rings, used for the glowing cooking zone */
function coilTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, "rgba(255,60,20,0.95)");
  grd.addColorStop(0.75, "rgba(230,30,10,0.85)");
  grd.addColorStop(0.92, "rgba(180,20,10,0.35)");
  grd.addColorStop(1, "rgba(120,10,5,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(255,170,90,0.55)";
  for (let r = 14; r < 118; r += 11) {
    g.lineWidth = 3;
    g.beginPath();
    g.arc(128, 128, r, 0, Math.PI * 2);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const SHINE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uX;
  uniform float uI;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uMap, vUv);
    if (c.a < 0.5) discard;
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    float d = vUv.x + vUv.y * 0.55 - uX;
    float band = exp(-d * d * 260.0) + 0.35 * exp(-(d + 0.06) * (d + 0.06) * 900.0);
    float a = band * uI * (1.0 - smoothstep(0.25, 0.6, lum)) * 0.6;
    gl_FragColor = vec4(vec3(1.0) * a, a);
  }
`;

export function createCookerScene(o: { canvas: HTMLCanvasElement; container: HTMLElement; accent: string; onReady(): void }): ScrollHandle {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera, renderer } = b;

  // the cooker: owner's cut-out photo, tilted to face the camera that looks down like the photo
  const W = 3.4;
  const H = W * (491 / 803);
  const TH = MathUtils.degToRad(40);
  const tex = new TextureLoader().load("/product/cooker/cut-700.webp", () => requestAnimationFrame(() => o.onReady()));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const cook = new Group();
  cook.rotation.x = -TH;
  cook.position.set(0, (H / 2) * Math.cos(TH), 0);
  scene.add(cook);
  // the photo does not hide what stands on it: the pan sits ON the glass, never half inside it (person 2026-12-09)
  const card = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false, depthWrite: false }));
  card.renderOrder = -1;
  cook.add(card);
  const sh = new Mesh(new PlaneGeometry(W * 1.25, H * 0.9), new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.6)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(0, 0.015, -0.2);
  scene.add(sh);
  /** card-local point from photo pixels (803 x 491) */
  const px = (x: number, y: number, z = 0) => new Vector3((x / 803 - 0.5) * W, (0.5 - y / 491) * H, z);
  const ZONE = px(328, 185);
  const RX = (212 / 803) * W;
  const RY = (140 / 491) * H;

  // 1. the cooking zone glows, ring by ring from the middle
  const coilMat = new MeshBasicMaterial({ map: coilTexture(), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const coil = new Mesh(new PlaneGeometry(RX * 1.86, RY * 1.86), coilMat);
  coil.position.copy(ZONE).setZ(0.01);
  cook.add(coil);
  const halo = new Mesh(new PlaneGeometry(RX * 3.2, RY * 3.2), new MeshBasicMaterial({ map: radialTexture("rgba(255,70,30,0.55)", "rgba(255,40,10,0)"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.position.copy(ZONE).setZ(0.012);
  cook.add(halo);
  // the red display reads 3200
  const disp = new Mesh(new PlaneGeometry((112 / 803) * W, (34 / 491) * H), new MeshBasicMaterial({ map: textTexture("3200", "#ff2a1a"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  disp.position.copy(px(637, 186, 0.012));
  cook.add(disp);
  const dispBack = new Mesh(new PlaneGeometry((108 / 803) * W, (32 / 491) * H), new MeshBasicMaterial({ color: 0x120404, transparent: true, opacity: 0, depthWrite: false }));
  dispBack.position.copy(px(637, 186, 0.011));
  cook.add(dispBack);

  // 2. heat rises off the glass; 3200W floats up
  const heat: ShaderMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new ShaderMaterial({
      vertexShader: HEAT_VERT,
      fragmentShader: HEAT_FRAG,
      uniforms: { uT: { value: 0 }, uI: { value: 0 }, uSeed: { value: i * 2.1 }, uColor: { value: new Color(0xff7a40) } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    const g = new PlaneGeometry(RX * 1.7, 1.5, 12, 24);
    g.translate(0, 0.75, 0);
    const ribbon = new Mesh(g, m);
    scene.add(ribbon);
    ribbon.userData.k = i;
    heat.push(m);
  }
  const ribbons = scene.children.filter((c) => c.userData.k !== undefined) as Mesh[];
  const watt = new Mesh(new PlaneGeometry(1.7, 0.53), new MeshBasicMaterial({ map: textTexture("3200W", "#ff5a2a"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  scene.add(watt);

  // 3. a pan comes down onto the glass, food sizzles, steam rises
  const pan = new Group();
  const panR = RX * 0.86;
  const steel = new MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.35, metalness: 0.7 });
  const inside = new MeshStandardMaterial({ color: 0x151516, roughness: 0.6, metalness: 0.4 });
  const wall = new Mesh(new CylinderGeometry(panR, panR * 0.9, 0.22, 64, 1, true), steel);
  wall.position.y = 0.11;
  const floor = new Mesh(new CircleGeometry(panR * 0.9, 64), inside);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.02;
  const lip = new Mesh(new TorusGeometry(panR, 0.022, 10, 64), new MeshStandardMaterial({ color: 0x6b6b70, roughness: 0.25, metalness: 0.9 }));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.22;
  const handle = new Mesh(new BoxGeometry(0.85, 0.06, 0.1), new MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }));
  handle.position.set(-panR - 0.42, 0.2, 0);
  handle.rotation.z = -0.12;
  const wallIn = new Mesh(new CylinderGeometry(panR * 0.98, panR * 0.88, 0.21, 64, 1, true), inside);
  (wallIn.material as MeshStandardMaterial).side = DoubleSide;
  wallIn.position.y = 0.11;
  pan.add(wall, wallIn, floor, lip, handle);
  pan.visible = false;
  scene.add(pan);
  const FOOD = 26;
  const foodCols = [0xe5482f, 0x4caf50, 0xf2c037, 0xff8a3d, 0x8bc34a];
  const food = new InstancedMesh(new BoxGeometry(0.09, 0.07, 0.09), new MeshStandardMaterial({ roughness: 0.55 }), FOOD);
  const fseed = Array.from({ length: FOOD }, (_, i) => {
    const a = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * panR * 0.75;
    food.setColorAt(i, new Color(foodCols[i % foodCols.length]));
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, ph: Math.random() * TAU, sp: MathUtils.randFloat(5, 9), ry: Math.random() * TAU };
  });
  pan.add(food);
  const steamTex = radialTexture("rgba(255,255,255,0.5)", "rgba(255,255,255,0)");
  const steam = Array.from({ length: 10 }, (_, i) => {
    const m = new Mesh(new PlaneGeometry(0.6, 0.6), new MeshBasicMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
    m.userData = { x: MathUtils.randFloatSpread(panR), z: MathUtils.randFloatSpread(panR * 0.8), off: i / 10 };
    scene.add(m);
    return m;
  });

  // 4. a shine sweeps the clean glass
  const shineMat = new ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: SHINE_FRAG,
    uniforms: { uMap: { value: tex }, uX: { value: -1 }, uI: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const shine = new Mesh(new PlaneGeometry(W, H), shineMat);
  shine.position.z = 0.014;
  cook.add(shine);

  // tap the cooker at the end to switch it off / on
  let on = 1;
  let onT = 1;
  const ray = new Raycaster();
  const ndc = new Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.84) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(card)[0]) onT = onT ? 0 : 1;
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);

  let target = 0;
  let p = 0;
  const tmp = new Object3D();
  const zoneW = new Vector3();
  const normal = new Vector3();
  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);
    if (p < 0.8) onT = 1;
    on += (onT - on) * Math.min(1, dt * 5);
    cook.updateMatrixWorld();
    zoneW.copy(ZONE).applyMatrix4(cook.matrixWorld);
    normal.set(0, Math.sin(TH), Math.cos(TH));

    // 1. glow: grows out from the middle, pulses gently
    const glow = ease(span(p, 0.03, 0.26)) * on;
    coilMat.opacity = glow * (0.85 + Math.sin(t * 3) * 0.08);
    coil.scale.setScalar(0.25 + 0.75 * ease(span(p, 0.03, 0.22)));
    (halo.material as MeshBasicMaterial).opacity = glow * 0.9;
    const dOn = ease(span(p, 0.05, 0.12)) * on;
    (disp.material as MeshBasicMaterial).opacity = dOn;
    (dispBack.material as MeshBasicMaterial).opacity = dOn;

    // 2. heat + 3200W
    const hot = ease(span(p, 0.28, 0.4)) * (1 - 0.6 * ease(span(p, 0.55, 0.65))) * on;
    heat.forEach((m) => {
      m.uniforms.uT.value = t;
      m.uniforms.uI.value = hot * 1.4;
    });
    ribbons.forEach((r, i) => {
      r.position.set(zoneW.x + (i - 1) * 0.12, zoneW.y + 0.02, zoneW.z + (i - 1) * 0.15);
      r.quaternion.copy(camera.quaternion);
    });
    const wm = watt.material as MeshBasicMaterial;
    wm.opacity = ease(span(p, 0.3, 0.38)) * (1 - ease(span(p, 0.52, 0.58)));
    watt.position.set(zoneW.x + 0.2, zoneW.y + 1.55 + wm.opacity * 0.15, zoneW.z);
    watt.quaternion.copy(camera.quaternion);

    // 3. the pan: down, sizzle, up
    const down1 = ease(span(p, 0.56, 0.66));
    const up1 = ease(span(p, 0.82, 0.9));
    const panIn = down1 * (1 - up1);
    pan.visible = panIn > 0.001;
    pan.position.copy(zoneW).addScaledVector(normal, 0.02);
    pan.position.y += (1 - down1) * 1.8 + up1 * 1.8;
    pan.position.x += (1 - panIn) * 0.6;
    pan.rotation.set(0, 0, (1 - panIn) * 0.25);
    pan.scale.setScalar(Math.min(1, panIn * 3));
    const sizzle = ease(span(p, 0.64, 0.7)) * (1 - up1);
    fseed.forEach((f, i) => {
      const hop = Math.max(0, Math.sin(t * f.sp + f.ph)) * 0.12 * sizzle;
      tmp.position.set(f.x, 0.06 + hop, f.z);
      tmp.rotation.set(hop * 8, f.ry + t * sizzle, 0);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      food.setMatrixAt(i, tmp.matrix);
    });
    food.instanceMatrix.needsUpdate = true;
    steam.forEach((m) => {
      const k = (m.userData.off + t * 0.4) % 1;
      m.position.set(pan.position.x + m.userData.x + Math.sin(t + m.userData.off * 7) * 0.08, pan.position.y + 0.2 + k * 1.6, pan.position.z + m.userData.z);
      m.scale.setScalar(0.6 + k * 1.4);
      m.quaternion.copy(camera.quaternion);
      (m.material as MeshBasicMaterial).opacity = sizzle * Math.sin(k * Math.PI) * 0.7;
    });

    // 4. shine sweep across the clean glass (repeats while you stay)
    const clean = ease(span(p, 0.88, 0.96));
    shineMat.uniforms.uI.value = clean;
    shineMat.uniforms.uX.value = -0.4 + ((t * 0.45) % 1) * 2.2;

    const tall = o.container.clientHeight > o.container.clientWidth * 1.2;
    const dist = b.distanceFor(W * 0.56, 1.45) * (tall ? 1.05 : 1);
    camera.position.set(Math.sin(t * 0.25) * 0.25, 0.75 + Math.sin(TH) * dist, Math.cos(TH) * dist);
    camera.lookAt(0, tall ? 0.95 : 0.75, 0);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      b.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// The Pro Max meat mincer (person 2026-12-09): its own move. The motor starts
// with 2000W and the speed dial turns, meat drops into the steel tray and the
// pusher presses it down, mince pours out of the plate into a bowl (coarse,
// then fine when the fine plate clicks on), then pick meat, bulgur or kibbeh
// and the coarse or fine plate.
// ---------------------------------------------------------------------------

export const MINCE_FOODS = ["لحمة", "برغل", "كبة"];
export const MINCE_PLATES = ["خشن", "ناعم"];
/** [tray cube, mince] colours per food; kibbeh mixes meat and bulgur */
const MINCE_COLORS: [number[], number][] = [
  [[0xa8202c, 0xb52a33, 0x9c1c28], 0xc9505a],
  [[0xd2ad6e, 0xdcb879, 0xc9a262], 0xd9b77e],
  [[0xa8202c, 0xd2ad6e, 0xb52a33], 0xb9705f],
];

/** a cutting plate: steel disc with holes (fine = many small, coarse = 8 wide slots) */
function plateTexture(fine: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createLinearGradient(0, 0, 256, 256);
  grd.addColorStop(0, "#f1f1f3");
  grd.addColorStop(0.5, "#a9abb0");
  grd.addColorStop(1, "#e4e5e8");
  g.fillStyle = grd;
  g.beginPath();
  g.arc(128, 128, 126, 0, TAU);
  g.fill();
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.arc(128, 128, 14, 0, TAU);
  g.fill();
  if (fine) {
    for (let ring = 1; ring <= 4; ring++) {
      const r = 18 + ring * 22;
      const n = ring * 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + ring;
        g.beginPath();
        g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 7, 0, TAU);
        g.fill();
      }
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.save();
      g.translate(128, 128);
      g.rotate(a);
      g.beginPath();
      g.moveTo(30, -9);
      g.lineTo(104, -20);
      g.arc(104, 0, 20, -Math.PI / 2, Math.PI / 2);
      g.lineTo(30, 9);
      g.closePath();
      g.fill();
      g.restore();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function createMincerScene(o: {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  accent: string;
  onReady(): void;
  onPick(food: number, plate: number): void;
}): ScrollHandle & { pickFood(i: number): void; pickPlate(i: number): void } {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera, renderer } = b;

  // the mincer: the owner's cut-out photo standing up (side view); the tray is modelled on top
  const W = 3.4;
  const H = W * (402 / 630);
  const tex = new TextureLoader().load("/product/mincer/cut-700.webp", () => requestAnimationFrame(() => o.onReady()));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const m = new Group();
  m.position.x = 0.5;
  scene.add(m);
  const card = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false }));
  card.position.y = H / 2;
  m.add(card);
  const sh = new Mesh(new PlaneGeometry(W * 1.2, 0.7), new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.65)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(0.25, 0.02, 0);
  m.add(sh);
  /** a point on the photo (630 x 402 pixels) in the group */
  const px = (x: number, y: number, z = 0) => new Vector3((x / 630 - 0.5) * W, (1 - y / 402) * H, z);
  const NECK = px(135, 0);
  const PLATE = px(6, 162, 0.02);
  const DIAL = px(522, 147, 0.02);

  const steelMat = new MeshStandardMaterial({ color: 0xd9dadd, roughness: 0.28, metalness: 0.92, side: DoubleSide });

  // the steel tray on top of the neck (open box, slightly wider at the top)
  const tray = new Group();
  const TW = 1.08; // half width at the top
  const TD = 0.5; // depth scale
  const TH = 0.3;
  const trayWall = new Mesh(new CylinderGeometry(TW * Math.SQRT2, TW * 0.9 * Math.SQRT2, TH, 4, 1, true), steelMat);
  trayWall.rotation.y = Math.PI / 4;
  trayWall.position.y = TH / 2;
  const trayFloor = new Mesh(new BoxGeometry(TW * 1.8, 0.03, TW * 1.8), new MeshStandardMaterial({ color: 0x9a9ca1, roughness: 0.35, metalness: 0.9 }));
  trayFloor.position.y = 0.015;
  tray.add(trayWall, trayFloor);
  tray.scale.set(1, 1, TD);
  tray.position.set(NECK.x + 0.48, H + 0.005, 0);
  m.add(tray);
  const trayLip = new Mesh(new TorusGeometry(1, 0.02, 6, 4), steelMat);
  trayLip.rotation.set(Math.PI / 2, 0, Math.PI / 4);
  trayLip.scale.set(TW * Math.SQRT2, TW * Math.SQRT2 * TD, 1);
  trayLip.position.set(tray.position.x, H + TH + 0.005, 0);
  m.add(trayLip);

  // the black pusher (stomper) that presses the meat into the neck
  const pusher = new Group();
  const blackMat = new MeshStandardMaterial({ color: 0x141416, roughness: 0.45, metalness: 0.1 });
  const shaft = new Mesh(new CylinderGeometry(0.15, 0.13, 0.7, 28), blackMat);
  shaft.position.y = 0.35;
  const cap = new Mesh(new CylinderGeometry(0.2, 0.2, 0.09, 28), blackMat);
  cap.position.y = 0.74;
  const knob = new Mesh(new SphereGeometry(0.13, 20, 12), blackMat);
  knob.scale.y = 0.55;
  knob.position.y = 0.8;
  pusher.add(shaft, cap, knob);
  m.add(pusher);

  // the food in the tray: cubes (meat or bulgur)
  const CUBES = 22;
  const cubes = new InstancedMesh(new BoxGeometry(0.15, 0.13, 0.15), new MeshStandardMaterial({ roughness: 0.55, metalness: 0 }), CUBES);
  const cseed = Array.from({ length: CUBES }, (_, i) => ({
    x: tray.position.x + MathUtils.randFloat(-0.85, 0.85),
    z: MathUtils.randFloat(-0.32, 0.32),
    ph: Math.random() * TAU,
    ry: Math.random() * TAU,
    drop: (i % 11) * 0.012,
    spd: MathUtils.randFloat(0.22, 0.4),
  }));
  m.add(cubes);

  // the motor: an accent ring around the speed dial, its pointer turns; 2000W floats up
  const dialR = (50 / 630) * W;
  const dialRing = new Mesh(new TorusGeometry(dialR, 0.018, 8, 64), new MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0, toneMapped: false }));
  dialRing.position.copy(DIAL);
  m.add(dialRing);
  const pulse = new Mesh(new TorusGeometry(dialR, 0.012, 6, 64), new MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
  pulse.position.copy(DIAL);
  m.add(pulse);
  const pointer = new Mesh(new BoxGeometry(dialR * 0.95, 0.035, 0.01), new MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0, toneMapped: false }));
  pointer.geometry.translate(dialR * 0.45, 0, 0);
  pointer.position.copy(DIAL).setZ(0.03);
  m.add(pointer);
  const watt = new Mesh(new PlaneGeometry(1.7, 0.53), new MeshBasicMaterial({ map: textTexture("2000W", "#ffffff"), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  scene.add(watt);

  // the bowl under the plate
  const bowlPts: Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    bowlPts.push(new Vector2(0.18 + Math.sin(a) * 0.42, 0.3 - Math.cos(a) * 0.3));
  }
  const bowlMat = new MeshStandardMaterial({ color: 0xf4f1ec, roughness: 0.25, metalness: 0, side: DoubleSide });
  const bowl = new Mesh(new LatheGeometry(bowlPts, 48), bowlMat);
  const BX = PLATE.x - 0.42;
  const BZ = 0.42;
  bowl.position.set(BX, 0, BZ);
  m.add(bowl);
  // the mound of mince in the bowl
  const moundMat = new MeshStandardMaterial({ color: MINCE_COLORS[0][1], roughness: 0.75, metalness: 0 });
  const mound = new Mesh(new SphereGeometry(0.5, 32, 16, 0, TAU, 0, Math.PI / 2), moundMat);
  mound.position.set(BX, 0.2, BZ);
  m.add(mound);

  // the strands of mince coming out of the plate and falling into the bowl
  const STR = 70;
  const strandMat = new MeshStandardMaterial({ color: MINCE_COLORS[0][1], roughness: 0.7, metalness: 0 });
  const strands = new InstancedMesh(new CylinderGeometry(1, 1, 1, 7), strandMat, STR);
  const sseed = Array.from({ length: STR }, (_, i) => ({ off: i / STR, dx: MathUtils.randFloatSpread(0.16), dz: MathUtils.randFloatSpread(0.16), w: Math.random() * TAU, l: MathUtils.randFloat(0.14, 0.24) }));
  m.add(strands);

  // the two plates on the counter in front: coarse and fine (the one in use lifts and glows)
  const plates = [false, true].map((fine, i) => {
    const g = new Group();
    const disc = new Mesh(new CircleGeometry(0.3, 48), new MeshStandardMaterial({ map: plateTexture(fine), alphaTest: 0.5, roughness: 0.3, metalness: 0.85, side: DoubleSide }));
    disc.userData.i = i;
    g.add(disc);
    const edge = new Mesh(new TorusGeometry(0.3, 0.014, 8, 48), steelMat);
    g.add(edge);
    const glow = new Mesh(new TorusGeometry(0.36, 0.012, 8, 64), new MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0, toneMapped: false }));
    g.add(glow);
    g.userData.glow = glow;
    const hit = new Mesh(new CircleGeometry(0.45, 12), new MeshBasicMaterial({ visible: false }));
    hit.userData.i = i;
    g.add(hit);
    g.scale.setScalar(0);
    m.add(g);
    return g;
  });

  const cubeCols = MINCE_COLORS[0][0].map((c) => new Color(c));
  const minceWant = new Color(MINCE_COLORS[0][1]);
  let food = 0;
  let plate = 0;
  let plateUser = false;
  let swap = 1;
  const applyCubes = () => {
    for (let i = 0; i < CUBES; i++) cubes.setColorAt(i, cubeCols[i % 3].set(MINCE_COLORS[food][0][i % 3]));
    if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
  };
  applyCubes();
  const pickFood = (i: number) => {
    if (i === food || i < 0 || i >= MINCE_FOODS.length) return;
    food = i;
    minceWant.setHex(MINCE_COLORS[i][1]);
    applyCubes();
    swap = 0;
    o.onPick(food, plate);
  };
  const pickPlate = (i: number) => {
    plateUser = true;
    if (i === plate || i < 0 || i > 1) return;
    plate = i;
    swap = 0;
    o.onPick(food, plate);
  };

  const ray = new Raycaster();
  const ndc = new Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.8) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(plates, true).find((h) => h.object.userData.i !== undefined);
    if (hit) pickPlate(hit.object.userData.i as number);
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);

  let target = 0;
  let p = 0;
  const tmp = new Object3D();
  const wW = new Vector3();
  let thick = 0.034;
  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);
    swap = Math.min(1, swap + dt / 0.6);
    strandMat.color.lerp(minceWant, Math.min(1, dt * 4));
    moundMat.color.copy(strandMat.color);

    // 1. the motor starts: dial ring lights, the pointer turns through the speeds, 2000W
    const power = ease(span(p, 0.03, 0.14));
    const run = p > 0.08 ? 1 : 0;
    (dialRing.material as MeshBasicMaterial).opacity = power;
    (pointer.material as MeshBasicMaterial).opacity = power;
    pointer.rotation.z = Math.PI * 0.75 - ease(span(p, 0.05, 0.22)) * Math.PI * 1.1;
    const pk = (t * 0.9) % 1;
    pulse.scale.setScalar(1 + pk * 1.6);
    (pulse.material as MeshBasicMaterial).opacity = power * (1 - pk) * 0.8 * (1 - ease(span(p, 0.3, 0.4)));
    // a soft hum: the machine shivers while it runs
    m.position.y = run * Math.sin(t * 70) * 0.0035;
    const wm = watt.material as MeshBasicMaterial;
    wm.opacity = ease(span(p, 0.06, 0.14)) * (1 - ease(span(p, 0.25, 0.3)));
    wW.copy(DIAL).add(m.position);
    watt.position.set(0, H + 1.25 + wm.opacity * 0.15, 0.3);
    watt.quaternion.copy(camera.quaternion);

    // 2. meat drops into the tray, the pusher comes down and presses it
    const fill = span(p, 0.28, 0.42);
    const grind = p > 0.48 ? 1 : 0;
    for (let i = 0; i < CUBES; i++) {
      const s = cseed[i];
      const k = ease(span(fill, s.drop * 4, s.drop * 4 + 0.5));
      let x = s.x;
      let z = s.z;
      let y = H + 0.1 + (1 - k) * 1.6 + (i % 3) * 0.04;
      let sc = k > 0 ? (food === 1 ? 0.62 : 1) : 0;
      if (grind) {
        // each cube slides to the neck, sinks in, then a new one falls in its place
        const c = (s.ph / TAU + t * s.spd * 0.35) % 1;
        const go = ease(span(c, 0.55, 1));
        x = MathUtils.lerp(s.x, NECK.x, go);
        z = MathUtils.lerp(s.z, 0, go);
        y = H + 0.1 - go * 0.2 + (1 - ease(span(c, 0, 0.12))) * 0.6;
        sc *= (1 - span(c, 0.85, 1)) * Math.min(1, c * 8);
      }
      tmp.position.set(x, y, z);
      tmp.rotation.set(s.ph * 0.3, s.ry + (grind ? t * 0.3 : 0), 0);
      tmp.scale.setScalar(sc);
      tmp.updateMatrix();
      cubes.setMatrixAt(i, tmp.matrix);
    }
    cubes.instanceMatrix.needsUpdate = true;
    const push = ease(span(p, 0.4, 0.5));
    pusher.visible = p > 0.36;
    pusher.position.set(NECK.x, H + 0.02 + (1 - push) * 1.1 + (grind ? Math.sin(t * 2.4) * 0.07 : 0), 0);
    pusher.scale.setScalar(Math.min(1, span(p, 0.36, 0.4) * 1.2 + 0.0001));

    // 3. mince pours from the plate into the bowl; the fine plate clicks on half way
    const pour = span(p, 0.5, 0.82);
    const flowing = pour > 0 ? Math.min(1, pour * 10) : 0;
    if (!plateUser) plate = p >= 0.68 ? 1 : 0;
    const wantThick = plate ? 0.022 : 0.036;
    thick += (wantThick - thick) * Math.min(1, dt * 5);
    for (let i = 0; i < STR; i++) {
      const s = sseed[i];
      const k = (s.off + t * 0.55) % 1;
      const fall = k * k;
      tmp.position.set(PLATE.x - 0.08 - k * 0.32 + s.dx * k, PLATE.y - 0.05 - fall * (PLATE.y - 0.35) + Math.sin(t * 3 + s.w) * 0.01, PLATE.z + 0.08 + s.dz * k + k * (BZ - 0.1));
      tmp.rotation.set(Math.sin(s.w + t) * 0.3, 0, (1 - k) * 1.2 + Math.sin(s.w) * 0.3);
      tmp.scale.set(thick, s.l, thick);
      tmp.scale.multiplyScalar(flowing > 0.02 ? 1 : 0);
      tmp.updateMatrix();
      strands.setMatrixAt(i, tmp.matrix);
    }
    strands.instanceMatrix.needsUpdate = true;
    const heap = ease(span(p, 0.52, 0.85));
    mound.visible = heap > 0.01;
    mound.scale.set(0.3 + heap * 0.62, 0.05 + heap * 0.75, 0.3 + heap * 0.62);

    // 4. the plates on the counter: pick coarse or fine
    const show = ease(span(p, 0.56, 0.66));
    plates.forEach((g, i) => {
      const on = plate === i;
      const bump = on ? 1 + 0.25 * Math.sin(swap * Math.PI) : 1;
      g.scale.setScalar(show * (on ? 1.08 : 0.92) * bump);
      g.position.set(0.15 + i * 0.85, 0.32 + (on ? 0.12 + Math.sin(t * 2) * 0.03 : 0), 0.95);
      g.rotation.set(-0.35, 0, on ? t * 0.5 : 0);
      (g.userData.glow.material as MeshBasicMaterial).opacity = on ? show : 0;
    });

    const tall = o.container.clientHeight > o.container.clientWidth * 1.2;
    const dist = b.distanceFor(2.6, 1.8) * (tall ? 1.04 : 1);
    camera.position.set(Math.sin(t * 0.25) * 0.2, 1.5 + dist * 0.27, dist);
    camera.lookAt(0, tall ? 1.6 : 1.4, 0);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    pickFood,
    pickPlate,
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      b.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// The 4-burner gas hob (person 2026-12-11): the knobs turn and the burners light one by
// one with a click of sparks, the camera comes close to a brass burner on its cast-iron
// support, a pot and a pan come down and cook, then everything turns off and you can
// light any burner yourself with a tap.
// ---------------------------------------------------------------------------

export function createHobScene(o: { canvas: HTMLCanvasElement; container: HTMLElement; accent: string; onReady(): void }): ScrollHandle {
  const b = base(o.canvas, o.container, o.accent);
  const { scene, camera } = b;
  const hob = createHob();
  scene.add(hob.group);
  const sh = new Mesh(new PlaneGeometry(HOB_W * 1.3, HOB_D * 1.4), new MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.6)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = -0.17;
  scene.add(sh);
  hob.group.position.y = 0.16;
  b.pool.position.y = -0.16;
  requestAnimationFrame(() => o.onReady());

  const ORDER = [2, 0, 1, 3]; // which burner each knob lights (front-left first, like turning them left to right)
  const at = (i: number) => new Vector3(hob.burners[i][0], 0.16 + HOB_T, hob.burners[i][1]);

  // ignition sparks: a few white-blue dots jump off the igniter pin when a burner lights
  const sparkMat = new MeshBasicMaterial({ color: 0xcfe2ff, toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const sparks = new InstancedMesh(new SphereGeometry(0.018, 6, 4), sparkMat, 4 * 8);
  sparks.frustumCulled = false;
  const sseed = Array.from({ length: 32 }, () => ({ a: Math.random() * TAU, v: MathUtils.randFloat(0.4, 0.9), up: MathUtils.randFloat(0.5, 1.2) }));
  scene.add(sparks);

  // a pot (front-left) and a pan (back-right) come down and cook
  const potMat = new MeshStandardMaterial({ color: 0xd9dbde, roughness: 0.22, metalness: 1 });
  const panMat = new MeshStandardMaterial({ color: 0x202022, roughness: 0.4, metalness: 0.6 });
  const pot = new Group();
  const potWall = new Mesh(new CylinderGeometry(0.42, 0.4, 0.5, 48, 1, true), potMat);
  potWall.position.y = 0.25;
  (potWall.material as MeshStandardMaterial).side = DoubleSide;
  const potBase = new Mesh(new CircleGeometry(0.4, 48), potMat);
  potBase.rotation.x = Math.PI / 2;
  const potLid = new Mesh(new SphereGeometry(0.43, 48, 12, 0, TAU, 0, 0.5), potMat);
  potLid.position.y = 0.5 - 0.43 * Math.cos(0.5);
  const knobTop = new Mesh(new SphereGeometry(0.05, 16, 10), panMat);
  knobTop.position.y = 0.58;
  const ears = [-1, 1].map((s) => {
    const e = new Mesh(new TorusGeometry(0.07, 0.016, 8, 16, Math.PI), potMat);
    e.position.set(s * 0.44, 0.4, 0);
    e.rotation.set(0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    return e;
  });
  pot.add(potWall, potBase, potLid, knobTop, ...ears);
  pot.visible = false;
  scene.add(pot);
  const pan = new Group();
  const panWall = new Mesh(new CylinderGeometry(0.46, 0.4, 0.12, 48, 1, true), panMat);
  panWall.position.y = 0.06;
  (panWall.material as MeshStandardMaterial).side = DoubleSide;
  const panFloor = new Mesh(new CircleGeometry(0.4, 48), panMat);
  panFloor.rotation.x = -Math.PI / 2;
  panFloor.position.y = 0.012;
  const panHandle = new Mesh(new BoxGeometry(0.75, 0.05, 0.09), new MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }));
  panHandle.position.set(0.82, 0.1, 0);
  panHandle.rotation.z = 0.12;
  pan.add(panWall, panFloor, panHandle);
  // a few vegetables sizzling in the pan
  const FOOD = 18;
  const food = new InstancedMesh(new BoxGeometry(0.07, 0.05, 0.07), new MeshStandardMaterial({ roughness: 0.55 }), FOOD);
  const foodCols = [0xe5482f, 0x4caf50, 0xf2c037, 0xff8a3d];
  const fseed = Array.from({ length: FOOD }, (_, i) => {
    const a = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * 0.3;
    food.setColorAt(i, new Color(foodCols[i % foodCols.length]));
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, ph: Math.random() * TAU, sp: MathUtils.randFloat(5, 9), ry: Math.random() * TAU };
  });
  pan.add(food);
  pan.visible = false;
  scene.add(pan);
  const steamTex = radialTexture("rgba(255,255,255,0.5)", "rgba(255,255,255,0)");
  const steam = Array.from({ length: 12 }, (_, i) => {
    const m = new Mesh(new PlaneGeometry(0.5, 0.5), new MeshBasicMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
    m.userData = { x: MathUtils.randFloatSpread(0.4), z: MathUtils.randFloatSpread(0.3), off: i / 12, pot: i % 2 === 0 };
    scene.add(m);
    return m;
  });

  // "4 safety sensors": a blue ring pulses out over the glass at the end
  const pulse = new Mesh(new TorusGeometry(1, 0.02, 8, 96), new MeshBasicMaterial({ color: 0x4d8dff, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, blending: AdditiveBlending }));
  pulse.rotation.x = Math.PI / 2;
  pulse.position.y = 0.16 + HOB_T + 0.01;
  scene.add(pulse);

  // tap a burner or its knob at the end to light it or turn it off
  const user = [0, 0, 0, 0];
  const userT = [0, 0, 0, 0];
  const ray = new Raycaster();
  const ndc = new Vector2();
  const plane = new Plane(new Vector3(0, 1, 0), -(0.16 + HOB_T));
  const hit = new Vector3();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    down = null;
    if (p < 0.9) return;
    const r = o.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    let best = -1;
    let bd = 0.6;
    hob.burners.forEach(([x, z], i) => {
      const d = Math.hypot(hit.x - x, hit.z - z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    HOB_KNOBS.forEach(([x, z], k) => {
      const d = Math.hypot(hit.x - x, hit.z - z) * 2;
      if (d < bd) {
        bd = d;
        best = ORDER[k];
      }
    });
    if (best >= 0) userT[best] = userT[best] ? 0 : 1;
  };
  o.container.addEventListener("pointerdown", onDown);
  o.container.addEventListener("pointerup", onUp);

  let target = 0;
  let p = 0;
  const tmp = new Object3D();
  const look = new Vector3();
  const camPos = new Vector3();
  b.setTick((dt, t) => {
    p += (target - p) * Math.min(1, dt * 6);
    if (p < 0.88) userT.fill(0);

    // 1. light the burners one by one (each knob turns, a click of sparks, the flame grows)
    //    4. near the end they all go out again, in the same order
    const off = (k: number) => ease(span(p, 0.8 + k * 0.02, 0.83 + k * 0.02));
    for (let k = 0; k < 4; k++) {
      const s = 0.02 + k * 0.055;
      const turn = ease(span(p, s, s + 0.03));
      const lit = ease(span(p, s + 0.025, s + 0.06)) * (1 - off(k));
      const bi = ORDER[k];
      user[bi] += (userT[bi] - user[bi]) * Math.min(1, dt * 6);
      hob.flame[bi] = Math.max(lit, user[bi]);
      hob.knobs[k].rotation.y = -Math.max(turn * (1 - off(k)), user[bi]) * 1.4;
      // sparks while the knob is pressed
      const sp = span(p, s + 0.015, s + 0.045);
      const live = sp > 0 && sp < 1 ? 1 : 0;
      const c = at(bi);
      for (let j = 0; j < 8; j++) {
        const q = sseed[k * 8 + j];
        const kk = (t * 3 * q.v + j / 8) % 1;
        tmp.position.set(c.x + 0.21 + Math.cos(q.a) * kk * 0.18, c.y + 0.12 + kk * q.up * 0.25, c.z + 0.2 + Math.sin(q.a) * kk * 0.18);
        tmp.scale.setScalar(live * (1 - kk));
        tmp.updateMatrix();
        sparks.setMatrixAt(k * 8 + j, tmp.matrix);
      }
    }
    sparks.instanceMatrix.needsUpdate = true;
    hob.update(t);

    // 3. the pot and the pan: down, cook, up
    const d1 = ease(span(p, 0.5, 0.58));
    const u1 = ease(span(p, 0.74, 0.8));
    const potIn = d1 * (1 - u1);
    const pc = at(2);
    pot.visible = potIn > 0.001;
    pot.position.set(pc.x, pc.y + HOB_SUPPORT_Y + (1 - d1) * 1.6 + u1 * 1.6, pc.z);
    pot.scale.setScalar(Math.min(1, potIn * 3));
    const d2 = ease(span(p, 0.54, 0.62));
    const panIn = d2 * (1 - u1);
    const nc = at(1);
    pan.visible = panIn > 0.001;
    pan.position.set(nc.x, nc.y + HOB_SUPPORT_Y + (1 - d2) * 1.6 + u1 * 1.6, nc.z);
    pan.scale.setScalar(Math.min(1, panIn * 3));
    const cook = ease(span(p, 0.6, 0.65)) * (1 - u1);
    fseed.forEach((f, i) => {
      const hop = Math.max(0, Math.sin(t * f.sp + f.ph)) * 0.1 * cook;
      tmp.position.set(f.x, 0.045 + hop, f.z);
      tmp.rotation.set(hop * 8, f.ry + t * cook, 0);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      food.setMatrixAt(i, tmp.matrix);
    });
    food.instanceMatrix.needsUpdate = true;
    steam.forEach((m) => {
      const k = (m.userData.off + t * 0.35) % 1;
      const src = m.userData.pot ? pot : pan;
      m.position.set(src.position.x + m.userData.x + Math.sin(t + m.userData.off * 7) * 0.08, src.position.y + (m.userData.pot ? 0.6 : 0.15) + k * 1.4, src.position.z + m.userData.z);
      m.scale.setScalar(0.6 + k * 1.4);
      m.quaternion.copy(camera.quaternion);
      (m.material as MeshBasicMaterial).opacity = cook * Math.sin(k * Math.PI) * 0.6;
    });

    // 4. safety: a ring pulses out over the glass
    const safe = ease(span(p, 0.86, 0.9)) * (1 - ease(span(p, 0.97, 1)) * 0.5);
    const k = (t * 0.5) % 1;
    pulse.scale.setScalar(0.4 + k * 2.2);
    (pulse.material as MeshBasicMaterial).opacity = safe * (1 - k) * 0.8;

    // camera: looks down at the whole hob, comes close to the front-left burner, then back out
    const tall = o.container.clientHeight > o.container.clientWidth * 1.2;
    const dist = b.distanceFor(HOB_W * 0.53, HOB_D * 0.5) * (tall ? 0.95 : 1.1);
    const close = ease(span(p, 0.27, 0.34)) * (1 - ease(span(p, 0.44, 0.5)));
    const fl = at(2);
    const el = MathUtils.degToRad(MathUtils.lerp(52, 36, close));
    const d = MathUtils.lerp(dist, 2.4, close);
    look.set(MathUtils.lerp(0, fl.x, close), MathUtils.lerp(0.25, fl.y + 0.15, close), MathUtils.lerp(0.1, fl.z, close));
    camPos.set(look.x + Math.sin(t * 0.25) * 0.2 + close * 0.6, look.y + Math.sin(el) * d, look.z + Math.cos(el) * d);
    camera.position.copy(camPos);
    camera.lookAt(look);
  });

  return {
    setProgress(v) {
      target = clamp01(v);
    },
    dispose() {
      o.container.removeEventListener("pointerdown", onDown);
      o.container.removeEventListener("pointerup", onUp);
      b.dispose();
    },
  };
}
