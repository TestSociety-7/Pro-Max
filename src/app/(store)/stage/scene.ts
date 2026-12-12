// Cinematic product stage, rendered with three.js.
//
// Honest by design: the two Pro Max units are the owner's own photos (cut out
// from their backgrounds) standing on a real-time 3D turntable. The four blade
// discs, the dicing grid and the vegetable slices around them are modelled in 3D
// after the accessories shown in the owner's photos. Nothing is presented as a
// 3D scan of the machine itself.

import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Fog,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Shape,
  SphereGeometry,
  SpotLight,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type StageColor = { key: string; src: string; aspect: number };

export type StageHandle = {
  focus(key: string): void;
  setScrollProgress(p: number): void;
  zoomTo(z: number): void;
  dispose(): void;
};

type Opts = {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  colors: StageColor[];
  accent: string;
  /** salad maker (default), the vacuum (one tall unit, a swirl of light pulled down instead of discs)
   *  or the air fryer (hot air spiralling up out of it, crispy fries floating around) */
  kind?: "salad" | "vacuum" | "fryer" | "juicer" | "cooker" | "mincer" | "hob";
  onReady(): void;
};

const TAU = Math.PI * 2;

/** Products shown as a 360° turn rendered in Blender (36 pictures per size), with a soft floor glow. */
const TURNS: Partial<Record<NonNullable<Opts["kind"]>, { dir: string; glow: string }>> = {
  hob: { dir: "hob", glow: "rgba(60,120,255,0.22)" },
  cooker: { dir: "cooker", glow: "rgba(255,60,30,0.22)" },
  fryer: { dir: "fryer", glow: "rgba(255,150,60,0.2)" },
  juicer: { dir: "juicer", glow: "rgba(255,140,30,0.2)" },
  mincer: { dir: "mincer", glow: "rgba(255,90,80,0.18)" },
  vacuum: { dir: "vacuum", glow: "rgba(255,40,40,0.18)" },
  // the salad maker has one set per colour: salad/black, salad/beige
  salad: { dir: "salad", glow: "rgba(255,120,40,0.16)" },
};

// Colour pour: the new colour runs down over the product from the top, with a
// wavy, dripping edge and a bright wet line, instead of an instant swap.
const POUR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const POUR_FRAG = /* glsl */ `
  uniform sampler2D uFrom;
  uniform sampler2D uTo;
  // the next angle of a 360° turn and how far towards it (blends the pictures so turning is smooth)
  uniform sampler2D uFromN;
  uniform sampler2D uToN;
  uniform float uMix;
  uniform float uP;
  uniform float uB;
  uniform float uT;
  uniform vec3 uGlow;
  varying vec2 vUv;
  void main() {
    // the liquid front moves from the top (uv.y = 1) to the bottom, with drips
    float drip = pow(max(0.0, sin(vUv.x * 21.0 + 1.3)), 6.0) * 0.07 + pow(max(0.0, sin(vUv.x * 9.0 + 4.0)), 8.0) * 0.1;
    float waveEdge = sin(vUv.x * 13.0 + uT * 3.0) * 0.012;
    float front = 1.0 - uP * 1.3 + waveEdge - drip * smoothstep(0.0, 0.25, uP) * (1.0 - uP);
    float poured = smoothstep(front - 0.008, front + 0.008, vUv.y);
    vec4 a = mix(texture2D(uFrom, vUv), texture2D(uFromN, vUv), uMix);
    vec4 b = mix(texture2D(uTo, vUv), texture2D(uToN, vUv), uMix);
    vec4 c = mix(a, b, poured);
    if (c.a < 0.04) discard;
    // a glossy wet line right at the front while it runs
    float line = (1.0 - smoothstep(0.0, 0.03, abs(vUv.y - front))) * step(0.001, uP) * step(uP, 0.999);
    vec3 col = c.rgb * uB + uGlow * line * 0.6 + vec3(1.0) * line * 0.25;
    gl_FragColor = vec4(col, c.a);
    #include <colorspace_fragment>
  }
`;

function radialTexture(inner: string, outer: string, size = 256) {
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

/** Blade outline for the four disc types seen in the photos. */
function bladeShape(kind: number): Shape {
  const s = new Shape();
  const r = 0.44;
  if (kind === 2) {
    // grater: a steel half-moon plate full of holes
    s.absarc(0, 0, r, Math.PI * 0.05, Math.PI * 0.95, false);
    s.lineTo(0, 0.02);
    s.closePath();
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.15 + 0.7 * (i / 10));
      const rr = i % 2 ? 0.28 : 0.17;
      const h = new Path();
      h.absarc(Math.cos(a) * rr, Math.sin(a) * rr, 0.035, 0, TAU, true);
      s.holes.push(h);
    }
    return s;
  }
  // slicing / wavy / julienne blades: a crescent with a different cutting edge
  s.moveTo(-r * 0.92, 0.04);
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const x = -r * 0.92 + (i / steps) * r * 1.84;
    let y = 0.04;
    if (kind === 1) y += Math.sin(i * 0.9) * 0.025; // wavy
    if (kind === 3) y += i % 4 < 2 ? 0.03 : 0; // julienne teeth
    s.lineTo(x, y);
  }
  s.absarc(0, 0.04, r * 0.92, 0, Math.PI, false);
  return s;
}

export async function createStage(o: Opts): Promise<StageHandle> {
  const { canvas, container } = o;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  // phones: a lighter pixel ratio keeps the page smooth (person 2026-12-11: no lag)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(window.innerWidth, window.innerHeight) < 600 ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  scene.fog = new Fog(0x060505, 10, 24);

  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const lookAt = new Vector3(0, 1.75, 0);

  const accent = new Color(o.accent);

  // ---- lights ----------------------------------------------------------
  scene.add(new AmbientLight(0xffffff, 0.18));
  const key = new SpotLight(accent, 140, 30, MathUtils.degToRad(32), 0.6, 1.6);
  key.position.set(-5, 8, 4);
  key.target.position.set(0, 1, 0);
  scene.add(key, key.target);
  const rim = new DirectionalLight(0xfff1e0, 1.4);
  rim.position.set(4, 5, -6);
  scene.add(rim);
  const fill = new DirectionalLight(0x8fb4ff, 0.35);
  fill.position.set(5, 2, 6);
  scene.add(fill);

  // ---- floor + light pool ---------------------------------------------
  const floor = new Mesh(
    new CircleGeometry(16, 64),
    new MeshStandardMaterial({ color: 0x0a0908, roughness: 0.42, metalness: 0.35 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const pool = new Mesh(
    new PlaneGeometry(10, 10),
    new MeshBasicMaterial({
      map: radialTexture(`rgba(${(accent.r * 255) | 0},${(accent.g * 255) | 0},${(accent.b * 255) | 0},0.55)`, "rgba(0,0,0,0)"),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.01;
  scene.add(pool);

  // ---- turntable ------------------------------------------------------
  const table = new Group();
  scene.add(table);

  const podium = new Mesh(
    new CylinderGeometry(2.55, 2.7, 0.42, 128, 1),
    new MeshPhysicalMaterial({ color: 0x141211, roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12 }),
  );
  podium.position.y = 0.21;
  table.add(podium);

  const ring = new Mesh(new TorusGeometry(2.56, 0.018, 12, 200), new MeshBasicMaterial({ color: accent, toneMapped: false }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.42;
  table.add(ring);

  const groove = new Mesh(
    new TorusGeometry(1.9, 0.008, 8, 160),
    new MeshBasicMaterial({ color: 0x3a332d, toneMapped: false }),
  );
  groove.rotation.x = Math.PI / 2;
  groove.position.y = 0.425;
  table.add(groove);

  // ---- products (owner photos on billboards that orbit with the table) --
  const loader = new TextureLoader();
  const carousel = new Group();
  carousel.position.y = 0.42;
  scene.add(carousel);

  const shadowTex = radialTexture("rgba(0,0,0,0.75)", "rgba(0,0,0,0)");
  const products: { key: string; holder: Object3D; card: Mesh; mat: ShaderMaterial; shadow: Mesh; show: number; from: number; pour: number }[] = [];
  const VAC = o.kind === "vacuum";
  const FRY = o.kind === "fryer";
  const JUICE = o.kind === "juicer";
  const COOK = o.kind === "cooker";
  const MINCE = o.kind === "mincer";
  const HOB = o.kind === "hob";
  const SALAD_TURN = (!o.kind || o.kind === "salad") && !!TURNS.salad;
  const R = VAC || FRY || JUICE || COOK || MINCE || HOB || SALAD_TURN ? 0 : 1.18;
  const H = VAC ? 4.3 : FRY ? 3.9 : JUICE ? 4.4 : COOK ? 3.8 : MINCE ? 3.6 : HOB ? 3.3 : SALAD_TURN ? 4 : 3.05;

  const textures = await Promise.all(
    o.colors.map(
      (c) =>
        new Promise<Texture>((resolve, reject) =>
          loader.load(
            c.src,
            (t) => {
              t.colorSpace = SRGBColorSpace;
              t.anisotropy = renderer.capabilities.getMaxAnisotropy();
              resolve(t);
            },
            undefined,
            reject,
          ),
        ),
    ),
  );

  o.colors.forEach((c, i) => {
    const holder = new Object3D();
    const a = (i / o.colors.length) * TAU;
    holder.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    const mat = new ShaderMaterial({
      vertexShader: POUR_VERT,
      fragmentShader: POUR_FRAG,
      uniforms: {
        uFrom: { value: textures[i] },
        uTo: { value: textures[i] },
        uFromN: { value: textures[i] },
        uToN: { value: textures[i] },
        uMix: { value: 0 },
        uP: { value: 0 },
        uB: { value: 1 },
        uT: { value: 0 },
        uGlow: { value: accent.clone() },
      },
      transparent: true,
      side: DoubleSide,
    });
    const card = new Mesh(new PlaneGeometry(H * c.aspect, H), mat);
    card.position.y = H / 2 - 0.02;
    holder.add(card);
    const shadow = new Mesh(
      new PlaneGeometry(H * c.aspect * 1.25, 0.7),
      new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    holder.add(shadow);
    carousel.add(holder);
    products.push({ key: c.key, holder, card, mat, shadow, show: i, from: i, pour: 1 });
  });

  // ---- blade discs (modelled) -----------------------------------------
  const blue = new MeshPhysicalMaterial({ color: 0x1d5fb4, roughness: 0.28, metalness: 0.15, clearcoat: 0.8 });
  const steel = new MeshStandardMaterial({ color: 0xe3e6ea, roughness: 0.16, metalness: 1 });
  const darkSteel = new MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.3, metalness: 1 });
  const discs: { g: Group; orbit: number; speed: number; tilt: number; y: number; spin: number }[] = [];
  const orbitGroup = new Group();
  scene.add(orbitGroup);
  for (let i = 0; i < 4; i++) {
    const g = new Group();
    const body = new Mesh(new CylinderGeometry(0.52, 0.52, 0.07, 72), blue);
    g.add(body);
    const hub = new Mesh(new CylinderGeometry(0.1, 0.1, 0.12, 32), darkSteel);
    g.add(hub);
    const notch = new Mesh(new CylinderGeometry(0.09, 0.09, 0.09, 32), new MeshBasicMaterial({ color: 0x0b1a2e }));
    notch.position.set(0.3, 0.005, 0.1);
    g.add(notch);
    const blade = new Mesh(new ExtrudeGeometry(bladeShape(i), { depth: 0.018, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 32 }), steel);
    blade.rotation.x = -Math.PI / 2;
    blade.position.y = 0.045;
    g.add(blade);
    g.scale.setScalar(0.62);
    orbitGroup.add(g);
    discs.push({ g, orbit: (i / 4) * TAU + 0.4, speed: 0.6 + i * 0.12, tilt: 0.9 + (i % 2) * 0.35, y: 1.3 + (i % 2) * 1.5, spin: i % 2 ? 1 : -1 });
  }

  // dicing grid
  const grid = new Group();
  const gridBase = new Mesh(new BoxGeometry(0.7, 0.12, 0.5), new MeshStandardMaterial({ color: 0x111111, roughness: 0.45, metalness: 0.2 }));
  grid.add(gridBase);
  const tooth = new BoxGeometry(0.1, 0.12, 0.08);
  const teeth = new InstancedMesh(tooth, gridBase.material as MeshStandardMaterial, 20);
  const tmp = new Object3D();
  let n = 0;
  for (let x = 0; x < 5; x++)
    for (let z = 0; z < 4; z++) {
      tmp.position.set(-0.26 + x * 0.13, 0.11, -0.17 + z * 0.115);
      tmp.updateMatrix();
      teeth.setMatrixAt(n++, tmp.matrix);
    }
  grid.add(teeth);
  grid.scale.setScalar(0.75);
  orbitGroup.add(grid);

  // ---- floating vegetable slices ---------------------------------------
  const veg: { mesh: InstancedMesh; seeds: { p: Vector3; r: Vector3; s: number; v: number }[] }[] = [];
  const vegDefs: [THREE_Geo, number, number][] = [
    [new CylinderGeometry(0.13, 0.13, 0.02, 28), 0x7cb342, 6], // cucumber
    [new BoxGeometry(0.035, 0.035, 0.32), 0xff7a1a, 6], // carrot julienne
    [new CylinderGeometry(0.11, 0.11, 0.025, 24), 0xd32f2f, 4], // tomato
  ];
  type THREE_Geo = CylinderGeometry | BoxGeometry | TorusGeometry;
  for (const [geo, color, count] of vegDefs) {
    const mesh = new InstancedMesh(geo, new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0 }), count);
    const seeds = Array.from({ length: count }, () => ({
      p: new Vector3(MathUtils.randFloatSpread(12), MathUtils.randFloat(0.2, 6), MathUtils.randFloat(-8, -2.5)),
      r: new Vector3(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
      s: MathUtils.randFloat(0.7, 1.3),
      v: MathUtils.randFloat(0.08, 0.22),
    }));
    scene.add(mesh);
    veg.push({ mesh, seeds });
  }

  // ---- vacuum: no discs or slices; a cyclone of light spirals down into the nozzle
  const swirl = VAC && !TURNS.vacuum ? new InstancedMesh(new SphereGeometry(0.035, 8, 6), new MeshBasicMaterial({ color: accent, toneMapped: false, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }), 70) : null;
  const swirlSeeds = Array.from({ length: 70 }, (_, i) => ({ ph: (i / 70) * TAU * 5, off: Math.random(), sp: MathUtils.randFloat(0.12, 0.2), s: MathUtils.randFloat(0.5, 1.3) }));
  if (VAC && swirl) {
    orbitGroup.visible = false;
    for (const v of veg) v.mesh.visible = false;
    scene.add(swirl!);
  }

  // ---- air fryer: warm air rises out of it in a widening spiral, crispy fries drift around
  const heat = FRY && !TURNS.fryer
    ? new InstancedMesh(new SphereGeometry(0.032, 8, 6), new MeshBasicMaterial({ color: new Color(0xffa046), toneMapped: false, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }), 80)
    : null;
  const heatSeeds = Array.from({ length: 80 }, (_, i) => ({ ph: (i / 80) * TAU * 3, off: Math.random(), sp: MathUtils.randFloat(0.1, 0.17), s: MathUtils.randFloat(0.5, 1.3) }));
  if (FRY && !TURNS.fryer) {
    orbitGroup.visible = false;
    for (const v of veg) v.mesh.visible = false;
    scene.add(heat!);
    // golden fries instead of salad slices (FRY only)
    const fryMesh = new InstancedMesh(new BoxGeometry(0.075, 0.075, 0.5), new MeshStandardMaterial({ color: 0xf0b24a, roughness: 0.55, metalness: 0, emissive: 0x5a2a00, emissiveIntensity: 0.25 }), 14);
    const seeds = Array.from({ length: 14 }, () => ({
      p: new Vector3(MathUtils.randFloatSpread(11), MathUtils.randFloat(0.2, 6), MathUtils.randFloat(-7, -2.2)),
      r: new Vector3(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
      s: MathUtils.randFloat(0.7, 1.25),
      v: MathUtils.randFloat(0.08, 0.2),
    }));
    scene.add(fryMesh);
    veg.push({ mesh: fryMesh, seeds });
  }

  // ---- slow juicer: drops of juice circle it and fall back like a fountain, citrus slices drift around
  const drops = JUICE && !TURNS.juicer
    ? new InstancedMesh(new SphereGeometry(0.045, 10, 8), new MeshStandardMaterial({ color: 0xff9a1f, roughness: 0.15, metalness: 0, emissive: 0x7a3300, emissiveIntensity: 0.35, transparent: true, opacity: 0.92 }), 60)
    : null;
  const dropSeeds = Array.from({ length: 60 }, (_, i) => ({ ph: (i / 60) * TAU, off: Math.random(), sp: MathUtils.randFloat(0.18, 0.3), s: MathUtils.randFloat(0.5, 1.2), r: MathUtils.randFloat(1.1, 1.6) }));
  if (JUICE && !TURNS.juicer) {
    orbitGroup.visible = false;
    for (const v of veg) v.mesh.visible = false;
    scene.add(drops!);
    const citrus: [number, number, number][] = [
      [0xff8a1a, 0.15, 7], // orange slices
      [0xf2d33a, 0.12, 6], // lemon slices
    ];
    for (const [color, r, count] of citrus) {
      const mesh = new InstancedMesh(new CylinderGeometry(r, r, 0.035, 28), new MeshStandardMaterial({ color, roughness: 0.4, metalness: 0, emissive: color, emissiveIntensity: 0.12 }), count);
      const seeds = Array.from({ length: count }, () => ({
        p: new Vector3(MathUtils.randFloatSpread(11), MathUtils.randFloat(0.2, 6), MathUtils.randFloat(-7, -2.2)),
        r: new Vector3(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
        s: MathUtils.randFloat(0.8, 1.3),
        v: MathUtils.randFloat(0.08, 0.2),
      }));
      scene.add(mesh);
      veg.push({ mesh, seeds });
    }
    // pomegranate seeds
    const seedMesh = new InstancedMesh(new SphereGeometry(0.05, 10, 8), new MeshStandardMaterial({ color: 0xb3122a, roughness: 0.2, emissive: 0x4a0010, emissiveIntensity: 0.3 }), 12);
    const ps = Array.from({ length: 12 }, () => ({
      p: new Vector3(MathUtils.randFloatSpread(10), MathUtils.randFloat(0.2, 6), MathUtils.randFloat(-6, -2)),
      r: new Vector3(0, 0, 0),
      s: MathUtils.randFloat(0.8, 1.4),
      v: MathUtils.randFloat(0.1, 0.22),
    }));
    scene.add(seedMesh);
    veg.push({ mesh: seedMesh, seeds: ps });
  }

  // ---- electric cooker: red embers float up off the glass, a hot red halo glows under it
  const embers = COOK && !TURNS.cooker
    ? new InstancedMesh(new SphereGeometry(0.03, 8, 6), new MeshBasicMaterial({ color: new Color(0xff4a1f), toneMapped: false, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }), 70)
    : null;
  const emberSeeds = Array.from({ length: 70 }, () => ({ x: MathUtils.randFloatSpread(2.6), z: MathUtils.randFloatSpread(1.4), off: Math.random(), sp: MathUtils.randFloat(0.12, 0.25), s: MathUtils.randFloat(0.5, 1.4), w: Math.random() * TAU }));
  if (COOK && !TURNS.cooker) {
    orbitGroup.visible = false;
    for (const v of veg) v.mesh.visible = false;
    scene.add(embers!);
    const halo = new Mesh(new PlaneGeometry(5, 5), new MeshBasicMaterial({ map: radialTexture("rgba(255,50,20,0.55)", "rgba(255,30,10,0)"), transparent: true, depthWrite: false, blending: AdditiveBlending }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.44;
    scene.add(halo);
  }

  // ---- gas hob (person 2026-12-11): a real-looking 360° turn rendered in Blender (36 pictures);
  //      the picture on the card follows the turntable, so dragging turns the hob
  const TURN = TURNS[o.kind ?? "salad"];
  // one set of 36 pictures, or one per colour for the salad maker (the colour buttons swap the set)
  const turnSets: Texture[][] = [];
  let turnSet = 0;
  let turnPrev = 0;
  if (TURN) {
    orbitGroup.visible = false;
    for (const v of veg) v.mesh.visible = false;
    if (SALAD_TURN) products.slice(1).forEach((p) => (p.holder.visible = false));
    const size = Math.min(window.innerWidth, window.innerHeight) < 600 ? "700" : "1000";
    const dirs = SALAD_TURN ? o.colors.map((c) => `${TURN.dir}/${c.key}`) : [TURN.dir];
    for (const dir of dirs) {
      const set: Texture[] = [];
      for (let i = 0; i < 36; i++) {
        const tx = loader.load(`/product/${dir}/turn/${size}/t${String(i).padStart(2, "0")}.webp`, () => {
          tx.colorSpace = SRGBColorSpace;
          tx.anisotropy = renderer.capabilities.getMaxAnisotropy();
          renderer.initTexture(tx);
          tx.userData.ok = true;
        });
        tx.colorSpace = SRGBColorSpace;
        set.push(tx);
      }
      turnSets.push(set);
    }
    const glow = new Mesh(new PlaneGeometry(5.5, 5.5), new MeshBasicMaterial({ map: radialTexture(TURN.glow, "rgba(0,0,0,0)"), transparent: true, depthWrite: false, blending: AdditiveBlending }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.44;
    scene.add(glow);
  }

  // ---- meat mincer: mince strands spiral in towards it like they are pulled into the grinder,
  //      meat cubes and bulgur grains drift around (its own move)
  const mince = MINCE && !TURNS.mincer
    ? new InstancedMesh(new CylinderGeometry(0.03, 0.03, 0.16, 8), new MeshStandardMaterial({ color: 0xc8505a, roughness: 0.6, metalness: 0, emissive: 0x3a0a0e, emissiveIntensity: 0.25 }), 90)
    : null;
  const minceSeeds = Array.from({ length: 90 }, (_, i) => ({ ph: (i / 90) * TAU * 4, off: Math.random(), sp: MathUtils.randFloat(0.1, 0.18), s: MathUtils.randFloat(0.6, 1.3), y: MathUtils.randFloat(0.2, 1), w: Math.random() * TAU }));
  if (MINCE && !TURNS.mincer) {
    orbitGroup.visible = false;
    for (const v of veg) v.mesh.visible = false;
    scene.add(mince!);
    const cubes: [number, number, number][] = [
      [0xb02a34, 0.16, 10], // meat cubes
      [0xd9b67c, 0.07, 22], // bulgur grains
    ];
    for (const [color, r, count] of cubes) {
      const mesh = new InstancedMesh(new BoxGeometry(r, r * 0.85, r), new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, emissive: color, emissiveIntensity: 0.1 }), count);
      const seeds = Array.from({ length: count }, () => ({
        p: new Vector3(MathUtils.randFloatSpread(11), MathUtils.randFloat(0.2, 6), MathUtils.randFloat(-7, -2.2)),
        r: new Vector3(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU),
        s: MathUtils.randFloat(0.8, 1.3),
        v: MathUtils.randFloat(0.08, 0.2),
      }));
      scene.add(mesh);
      veg.push({ mesh, seeds });
    }
    const glow = new Mesh(new PlaneGeometry(5, 5), new MeshBasicMaterial({ map: radialTexture("rgba(255,255,255,0.28)", "rgba(255,255,255,0)"), transparent: true, depthWrite: false, blending: AdditiveBlending }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.44;
    scene.add(glow);
  }

  // ---- interaction state ---------------------------------------------
  let tableAngle = 0;
  let spinVel = 0.22; // rad/s idle spin
  let target: number | null = null;
  let scroll = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let dragging = false;
  let lastX = 0;

  // pinch with two fingers (or ctrl + wheel / trackpad pinch) to zoom in on the product,
  // double-tap to zoom in or back out; while zoomed in, one finger also tilts the view up/down
  const pts = new Map<number, { x: number; y: number }>();
  let zoomT = 1;
  let zoom = 1;
  let elev = 0;
  let pinch0 = 0;
  let zoom0 = 1;
  let lastY = 0;
  let downAt = { x: 0, y: 0, t: 0 };
  let lastTap = 0;
  const ZMAX = 2.6;
  const setZoom = (z: number) => {
    zoomT = MathUtils.clamp(z, 1, ZMAX);
    if (zoomT <= 1.02) elev = 0;
    // zoomed in: one finger turns the product in every direction instead of scrolling the page
    container.style.touchAction = zoomT > 1.02 ? "none" : "";
    container.dataset.zoomed = zoomT > 1.02 ? "1" : "";
    container.dispatchEvent(new CustomEvent("stage:zoom", { detail: zoomT }));
  };
  const spread = () => {
    const [a, b] = [...pts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onDown = (e: PointerEvent) => {
    // let the colour buttons receive their own clicks
    if ((e.target as Element | null)?.closest("button, a")) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    container.setPointerCapture?.(e.pointerId);
    if (pts.size === 2) {
      dragging = false;
      pinch0 = spread();
      zoom0 = zoomT;
      return;
    }
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    target = null;
  };
  const onMove = (e: PointerEvent) => {
    const r = container.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) {
      if (pinch0 > 0) setZoom(zoom0 * (spread() / pinch0));
      return;
    }
    if (dragging) {
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      tableAngle += dx * 0.008;
      spinVel = dx * 0.5;
      if (zoomT > 1.02) {
        elev = MathUtils.clamp(elev + (e.clientY - lastY) * 0.006, -0.5, 0.9);
      }
      lastY = e.clientY;
    }
  };
  const onUp = (e: PointerEvent) => {
    const had = pts.delete(e.pointerId);
    if (pts.size === 1) {
      // one finger left after a pinch: carry on turning from where it is
      const [p] = [...pts.values()];
      lastX = p.x;
      lastY = p.y;
      dragging = true;
      return;
    }
    dragging = false;
    if (!had || e.type === "pointercancel") return;
    // a quick tap that did not move: two of them in a row zoom in / out
    const now = performance.now();
    if (now - downAt.t < 260 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 10) {
      if (now - lastTap < 320) {
        setZoom(zoomT > 1.02 ? 1 : 2);
        lastTap = 0;
      } else lastTap = now;
    }
  };
  const onWheel = (e: WheelEvent) => {
    // only a pinch on a trackpad (or ctrl + wheel) zooms; plain scrolling still scrolls the page
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(zoomT * Math.exp(-e.deltaY * 0.01));
  };
  container.addEventListener("pointerdown", onDown);
  container.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  // ---- sizing ---------------------------------------------------------
  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep both units in frame on tall phone screens
    camera.fov = w / h < 0.8 ? 40 : 30;
    // On desktop the headline sits on the right (RTL), so frame the stage left of centre.
    // Phones stack the buy card below the stage, so keep the product centred there.
    if (w / h > 1.2 && window.innerWidth >= 960) camera.setViewOffset(w, h, w * 0.2, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---- loop -----------------------------------------------------------
  let raf = 0;
  let running = false;
  let last = performance.now();
  let t = 0;
  const camPos = new Vector3();

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    if (target !== null) {
      const d = target - tableAngle;
      tableAngle += d * Math.min(1, dt * 3.2);
      if (Math.abs(d) < 0.002) {
        target = null;
        spinVel = 0;
      }
    } else if (!dragging) {
      spinVel += ((zoomT > 1.02 ? 0 : 0.22) - spinVel) * Math.min(1, dt * (zoomT > 1.02 ? 3 : 0.8));
      tableAngle += spinVel * dt;
    }

    table.rotation.y = tableAngle;
    carousel.rotation.y = tableAngle;

    // camera: gentle drift + pointer parallax + scroll dolly
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 2.5);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 2.5);
    const aspect = camera.aspect;
    const dist = (aspect < 0.8 ? 11.5 : 12.2) * (VAC ? 0.9 : FRY ? 0.82 : JUICE ? 0.88 : COOK ? 0.86 : MINCE ? 0.86 : HOB ? 0.86 : 1);
    camPos.set(
      Math.sin(t * 0.12) * 0.5 + pointer.x * 0.7,
      2.1 + scroll * 2.2 - pointer.y * 0.35,
      dist - scroll * 2.4,
    );
    lookAt.set(0, (VAC ? 2.25 : FRY ? 1.95 : JUICE ? 2.2 : COOK ? 1.75 : MINCE ? 1.75 : HOB ? 1.75 : 1.75) + scroll * 0.6, 0);
    // zoom: move towards the product at the front of the turntable
    zoom += (zoomT - zoom) * Math.min(1, dt * 6);
    if (zoom > 1.001) {
      const k = (zoom - 1) / (ZMAX - 1);
      lookAt.set(0, MathUtils.lerp(lookAt.y, 1.55, k), R * 0.75 * Math.min(1, k * 1.6));
      camPos.sub(lookAt).divideScalar(zoom);
      camPos.y += elev * 2.2;
      camPos.add(lookAt);
    }
    camera.position.copy(camPos);
    camera.lookAt(lookAt);

    // billboards face the camera; the one in front is brighter
    for (const p of products) {
      const wp = p.holder.getWorldPosition(new Vector3());
      p.card.lookAt(camera.position.x, wp.y + H / 2, camera.position.z);
      p.card.rotateY(Math.sin(t * 0.7 + wp.x) * 0.06);
      const front = R ? MathUtils.clamp((wp.z + R) / (2 * R), 0, 1) : 1;
      p.mat.uniforms.uB.value = 0.42 + 0.58 * front;
      // colour pour in progress
      if (p.pour < 1) {
        p.pour = Math.min(1, p.pour + dt / 1.6);
        if (p.pour >= 1) {
          p.from = p.show;
          p.mat.uniforms.uFrom.value = textures[p.show];
        }
      }
      p.mat.uniforms.uP.value = p.pour >= 1 ? 0 : p.pour;
      p.mat.uniforms.uT.value = t;
      // the two units differ a little in width: ease between them while pouring
      const ar = MathUtils.lerp(o.colors[p.from].aspect, o.colors[p.show].aspect, p.pour) / o.colors[products.indexOf(p)].aspect;
      const sc = 0.86 + 0.14 * front;
      p.card.scale.set(sc * ar, sc, 1);
    }

    // orbiting discs
    discs.forEach((d, i) => {
      const a = d.orbit - t * 0.18 * d.speed;
      const rr = (camera.aspect > 1.2 ? 3.3 : 3.9) + Math.sin(t * 0.4 + i) * 0.25;
      d.g.position.set(Math.sin(a) * rr, d.y + Math.sin(t * 0.9 + i * 1.7) * 0.18, Math.cos(a) * rr * 0.85);
      d.g.rotation.set(d.tilt, a, 0);
      d.g.rotateY(t * 1.6 * d.spin);
    });
    const ga = Math.PI * 1.15 - t * 0.14;
    grid.position.set(Math.sin(ga) * 3.1, 0.9 + Math.sin(t * 0.8) * 0.12, Math.cos(ga) * 2.2);
    grid.rotation.set(0.5, t * 0.6, 0.2);

    // vacuum cyclone: each spark slides down a tightening spiral into the floor nozzle
    if (swirl) {
      swirlSeeds.forEach((q, i) => {
        const k = (q.off + t * q.sp) % 1; // 0 = top, 1 = at the nozzle
        const r = 1.5 * (1 - k) + 0.15;
        const a = q.ph + k * 9 + t * 0.6;
        tmp.position.set(Math.sin(a) * r, 0.5 + (1 - k) * 4.2, Math.cos(a) * r * 0.8);
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(q.s * (0.4 + Math.sin(k * Math.PI) * 0.9));
        tmp.updateMatrix();
        swirl.setMatrixAt(i, tmp.matrix);
      });
      swirl.instanceMatrix.needsUpdate = true;
    }

    // air fryer: sparks leave the top and climb a widening spiral, like hot air
    if (heat) {
      heatSeeds.forEach((q, i) => {
        const k = (q.off + t * q.sp) % 1; // 0 = top of the fryer, 1 = high above
        const r = 0.35 + k * 1.6;
        const a = q.ph + k * 7 - t * 0.7;
        tmp.position.set(Math.sin(a) * r, 0.42 + H * 0.95 + k * 3.2, Math.cos(a) * r * 0.8);
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(q.s * Math.sin(k * Math.PI) * 1.2);
        tmp.updateMatrix();
        heat.setMatrixAt(i, tmp.matrix);
      });
      heat.instanceMatrix.needsUpdate = true;
    }

    // cooker: embers drift up from the top and fade
    if (embers) {
      emberSeeds.forEach((q, i) => {
        const k = (q.off + t * q.sp) % 1;
        tmp.position.set(q.x + Math.sin(t * 1.3 + q.w) * 0.15 * k, 0.42 + H * 0.75 + k * 3.4, q.z);
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(q.s * Math.sin(k * Math.PI) * 1.2);
        tmp.updateMatrix();
        embers.setMatrixAt(i, tmp.matrix);
      });
      embers.instanceMatrix.needsUpdate = true;
    }

    // gas hob: show the picture for the turntable's angle (the card itself always faces the camera)
    if (TURN && products[0]) {
      const p0 = products[0];
      const set = turnSets[turnSet];
      const n = set.length;
      // exact position between two rendered angles: show both, blended
      let f = ((-tableAngle / TAU) % 1) * n;
      f = ((f % n) + n) % n;
      const k = Math.floor(f) % n;
      const k2 = (k + 1) % n;
      const u = p0.mat.uniforms;
      const pick = (s: Texture[], i: number) => (s[i].userData.ok ? s[i] : null);
      const tx = pick(set, k);
      const tx2 = pick(set, k2) ?? tx;
      const fx = pick(turnSets[turnPrev], k);
      const fx2 = pick(turnSets[turnPrev], k2) ?? fx;
      if (tx && tx2) {
        u.uMix.value = f - Math.floor(f);
        if (p0.pour < 1 && fx && fx2) {
          // colour change: the new colour pours over the same angle
          u.uFrom.value = fx;
          u.uFromN.value = fx2;
        } else {
          u.uFrom.value = tx;
          u.uFromN.value = tx2;
        }
        u.uTo.value = tx;
        u.uToN.value = tx2;
      }
    }

    // mincer: strands spiral in from wide to the machine and shrink, like being pulled into the grinder
    if (mince) {
      minceSeeds.forEach((q, i) => {
        const k = (q.off + t * q.sp) % 1; // 0 = far out, 1 = at the machine
        const r = 0.5 + (1 - k) * 2.4;
        const a = q.ph - k * 5 - t * 0.35;
        tmp.position.set(Math.sin(a) * r, 0.5 + q.y * H * 0.9 + Math.sin(t * 1.1 + q.w) * 0.1, Math.cos(a) * r * 0.75);
        tmp.rotation.set(Math.sin(t + q.w) * 0.6, a, Math.PI / 2 + Math.sin(t * 1.4 + q.w) * 0.8);
        tmp.scale.setScalar(q.s * Math.min(1, Math.sin(k * Math.PI) * 2.2));
        tmp.updateMatrix();
        mince.setMatrixAt(i, tmp.matrix);
      });
      mince.instanceMatrix.needsUpdate = true;
    }

    // juicer: drops rise around it and fall back in an arc
    if (drops) {
      dropSeeds.forEach((q, i) => {
        const k = (q.off + t * q.sp) % 1;
        const a = q.ph + t * 0.5;
        const r = q.r * (0.6 + k * 0.5);
        const y = 0.6 + Math.sin(k * Math.PI) * 4.2;
        tmp.position.set(Math.sin(a) * r, y, Math.cos(a) * r * 0.75);
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(q.s * Math.min(1, Math.sin(k * Math.PI) * 3));
        tmp.updateMatrix();
        drops.setMatrixAt(i, tmp.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
    }

    // drifting slices
    for (const v of veg) {
      v.seeds.forEach((s, i) => {
        s.p.y += s.v * dt;
        if (s.p.y > 6.5) s.p.y = -0.2;
        s.r.x += dt * 0.6;
        s.r.y += dt * 0.4;
        tmp.position.copy(s.p);
        tmp.rotation.set(s.r.x, s.r.y, s.r.z);
        tmp.scale.setScalar(s.s);
        tmp.updateMatrix();
        v.mesh.setMatrixAt(i, tmp.matrix);
      });
      v.mesh.instanceMatrix.needsUpdate = true;
    }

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

  const io = new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop()), { threshold: 0.01 });
  io.observe(container);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);

  // first frame, then reveal
  renderer.render(scene, camera);
  start();
  requestAnimationFrame(() => o.onReady());

  return {
    focus(key) {
      const want = o.colors.findIndex((c) => c.key === key);
      if (want < 0) return;
      if (SALAD_TURN) {
        const p0 = products[0];
        if (want !== turnSet) {
          turnPrev = turnSet;
          turnSet = want;
          p0.from = turnPrev;
          p0.show = want;
          p0.pour = 0;
        }
        return;
      }
      // the unit nearest the front gets the chosen colour poured over it; the
      // other unit takes the other colour the same way (no turntable spin)
      let nearest = products[0];
      let best = -Infinity;
      for (const p of products) {
        const z = p.holder.getWorldPosition(new Vector3()).z;
        if (z > best) {
          best = z;
          nearest = p;
        }
      }
      if (nearest.show !== want) {
        const others = products.filter((p) => p !== nearest);
        const rest = o.colors.map((_, i) => i).filter((i) => i !== want);
        const assign = (p: (typeof products)[number], idx: number) => {
          if (p.show === idx) return;
          // a pour already running finishes instantly before the next one
          if (p.pour < 1) p.mat.uniforms.uFrom.value = textures[p.show];
          p.from = p.pour < 1 ? p.show : p.from;
          p.show = idx;
          p.pour = 0;
          p.mat.uniforms.uTo.value = textures[idx];
        };
        assign(nearest, want);
        others.forEach((p, j) => assign(p, rest[j % Math.max(1, rest.length)] ?? want));
      }
      // keep that unit facing the customer
      const i = products.indexOf(nearest);
      const base = -(i / o.colors.length) * TAU;
      let goal = base + Math.round((tableAngle - base) / TAU) * TAU;
      if (goal - tableAngle > Math.PI) goal -= TAU;
      if (tableAngle - goal > Math.PI) goal += TAU;
      target = goal + 0.5;
    },
    zoomTo(z) {
      setZoom(z);
    },
    setScrollProgress(p) {
      scroll = MathUtils.clamp(p, 0, 1);
    },
    dispose() {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      scene.traverse((obj) => {
        const m = obj as Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as MeshBasicMaterial | MeshBasicMaterial[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
          x.map?.dispose();
          x.dispose();
        });
      });
      textures.forEach((x) => x.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
