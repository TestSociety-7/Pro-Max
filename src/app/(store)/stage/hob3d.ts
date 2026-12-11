// The 4-burner built-in gas hob (person 2026-12-11), modelled in three.js from the person's
// photo: black glass top, four square cast-iron pan supports, brass burner heads with a
// double crown of blue flames, and four brass knobs in a row at the front.
//
// Used by the hero stage (scene.ts) and the scroll story (scroll3d.ts).

import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
} from "three";

const TAU = Math.PI * 2;

/** Top plate size (world units). x = width, z = depth (front is +z). */
export const HOB_W = 3.4;
export const HOB_D = 2.15;
export const HOB_T = 0.07;
/** Burner centres on the glass (x, z), like the photo: two on the left, two on the right. */
export const HOB_BURNERS: [number, number][] = [
  [-1.06, -0.5],
  [1.0, -0.52],
  [-1.08, 0.36],
  [1.12, 0.2],
];
/** Knob centres (x, z): a row at the front, right of the middle. */
export const HOB_KNOBS: [number, number][] = [
  [-0.32, 0.84],
  [0.15, 0.84],
  [0.62, 0.84],
  [1.09, 0.84],
];
/** Height of the pan supports' top (where a pot sits), above the glass. */
export const HOB_SUPPORT_Y = 0.27;

const FLAME_VERT = /* glsl */ `
  varying float vH;
  void main() {
    vH = uv.y;
    vec4 p = instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;
const FLAME_FRAG = /* glsl */ `
  uniform float uI;
  varying float vH;
  void main() {
    // pale cyan at the root, deep blue towards the tip, fading out at the very top
    vec3 root = vec3(0.35, 0.7, 1.0);
    vec3 tip = vec3(0.08, 0.25, 1.0);
    vec3 c = mix(root, tip, smoothstep(0.0, 0.7, vH));
    float a = (1.0 - smoothstep(0.55, 1.0, vH)) * uI;
    gl_FragColor = vec4(c * a * 1.25, a);
  }
`;

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(90,150,255,0.0)");
  grd.addColorStop(0.32, "rgba(60,120,255,0.0)");
  grd.addColorStop(0.42, "rgba(70,140,255,0.75)");
  grd.addColorStop(0.55, "rgba(40,90,255,0.25)");
  grd.addColorStop(1, "rgba(20,40,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function logoTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.font = "600 64px Georgia, 'Times New Roman', serif";
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillStyle = "#c9a45a";
  g.fillText("Pro Max", 12, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export type HobModel = {
  group: Group;
  /** each knob's group (turn it with rotation.y) */
  knobs: Group[];
  /** burner centres in the hob's local space, at the flame height */
  burners: [number, number][];
  /** 0 = off, 1 = full flame, per burner */
  flame: number[];
  /** call every frame */
  update(t: number): void;
};

export function createHob(): HobModel {
  const group = new Group();

  // ---- materials ------------------------------------------------------
  const glass = new MeshPhysicalMaterial({ color: 0x060607, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, reflectivity: 0.35, envMapIntensity: 0.35 });
  const iron = new MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.72, metalness: 0.45 });
  const brass = new MeshStandardMaterial({ color: 0xd4ad5a, roughness: 0.26, metalness: 1 });
  const brassDark = new MeshStandardMaterial({ color: 0x9a7638, roughness: 0.38, metalness: 1 });
  const steel = new MeshStandardMaterial({ color: 0x5c5e62, roughness: 0.45, metalness: 0.9, envMapIntensity: 0.6 });
  const black = new MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.3, metalness: 0.3 });

  // ---- glass top ------------------------------------------------------
  const top = new Mesh(new BoxGeometry(HOB_W, HOB_T, HOB_D), glass);
  top.position.y = HOB_T / 2;
  group.add(top);
  const under = new Mesh(new BoxGeometry(HOB_W - 0.3, 0.16, HOB_D - 0.3), black);
  under.position.y = -0.08;
  group.add(under);
  const logo = new Mesh(new PlaneGeometry(0.72, 0.18), new MeshBasicMaterial({ map: logoTexture(), transparent: true, depthWrite: false }));
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(-1.12, HOB_T + 0.002, 0.93);
  group.add(logo);

  // ---- pan supports (cast iron) + burners -----------------------------
  const S = 0.9; // support square side
  const bar = 0.07;
  for (const [bx, bz] of HOB_BURNERS) {
    const g = new Group();
    g.position.set(bx, HOB_T, bz);
    // the square frame with low feet
    for (let k = 0; k < 4; k++) {
      const side = new Mesh(new BoxGeometry(S, 0.09, bar), iron);
      side.position.y = 0.075;
      const a = (k * Math.PI) / 2;
      side.position.x = Math.sin(a) * (S / 2 - bar / 2);
      side.position.z = Math.cos(a) * (S / 2 - bar / 2);
      side.rotation.y = a;
      g.add(side);
      // raised corner tab
      const ca = a + Math.PI / 4;
      const tab = new Mesh(new BoxGeometry(0.1, 0.2, 0.1), iron);
      tab.position.set(Math.sin(ca) * (S / 2 - 0.05) * Math.SQRT2, 0.12, Math.cos(ca) * (S / 2 - 0.05) * Math.SQRT2);
      tab.rotation.y = ca;
      g.add(tab);
      // a finger from the middle of each side reaching in towards the flame, top flat for the pot
      const finger = new Mesh(new BoxGeometry(0.06, 0.07, 0.3), iron);
      finger.position.set(Math.sin(a) * (S / 2 - 0.2), HOB_SUPPORT_Y - 0.035, Math.cos(a) * (S / 2 - 0.2));
      finger.rotation.y = a;
      g.add(finger);
      const post = new Mesh(new BoxGeometry(0.06, HOB_SUPPORT_Y - 0.1, 0.06), iron);
      post.position.set(Math.sin(a) * (S / 2 - bar / 2), 0.12 + (HOB_SUPPORT_Y - 0.1) / 2 - 0.02, Math.cos(a) * (S / 2 - bar / 2));
      g.add(post);
    }
    // burner: steel bowl, brass outer crown, dark gap, brass inner cap
    const bowl = new Mesh(new CylinderGeometry(0.33, 0.36, 0.02, 48), steel);
    bowl.position.y = 0.01;
    const crown = new Mesh(new CylinderGeometry(0.27, 0.29, 0.07, 48, 1, true), brass);
    crown.position.y = 0.055;
    (crown.material as MeshStandardMaterial).side = DoubleSide;
    const ring = new Mesh(new TorusGeometry(0.27, 0.014, 8, 48), brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    const disc = new Mesh(new CylinderGeometry(0.255, 0.255, 0.012, 48), black);
    disc.position.y = 0.085;
    const inner = new Mesh(new CylinderGeometry(0.12, 0.13, 0.07, 32), brassDark);
    inner.position.y = 0.11;
    const cap = new Mesh(new CylinderGeometry(0.095, 0.115, 0.03, 32), brass);
    cap.position.y = 0.155;
    const pin = new Mesh(new CylinderGeometry(0.012, 0.012, 0.12, 8), steel);
    pin.position.set(0.21, 0.07, 0.2);
    g.add(bowl, crown, ring, disc, inner, cap, pin);
    group.add(g);
  }

  // ---- knobs (brass with black top and a gold mark) --------------------
  const knobs: Group[] = [];
  for (const [kx, kz] of HOB_KNOBS) {
    const holder = new Group();
    holder.position.set(kx, HOB_T, kz);
    const knob = new Group();
    const body = new Mesh(new CylinderGeometry(0.13, 0.135, 0.15, 48), brass);
    body.position.y = 0.09;
    const band = new Mesh(new CylinderGeometry(0.138, 0.138, 0.03, 48), black);
    band.position.y = 0.07;
    const face = new Mesh(new CylinderGeometry(0.112, 0.112, 0.012, 48), black);
    face.position.y = 0.17;
    const rim = new Mesh(new TorusGeometry(0.104, 0.006, 6, 48), brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.177;
    const mark = new Mesh(new BoxGeometry(0.012, 0.006, 0.08), brass);
    mark.position.set(0, 0.178, -0.04);
    const base = new Mesh(new CylinderGeometry(0.15, 0.15, 0.01, 48), black);
    base.position.y = 0.005;
    knob.add(body, band, face, rim, mark);
    holder.add(base, knob);
    group.add(holder);
    knobs.push(knob);
  }

  // ---- flames ---------------------------------------------------------
  const OUT = 40;
  const IN = 16;
  const flameGeo = new PlaneGeometry(0.036, 0.13, 1, 4);
  flameGeo.translate(0, 0.065, 0);
  // taper each tongue to a point at the top
  const pos = flameGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 0.13;
    pos.setX(i, pos.getX(i) * (1 - y * 0.85));
  }
  const flameMats: ShaderMaterial[] = [];
  const flames: { mesh: InstancedMesh; seeds: { a: number; r: number; ph: number; sp: number; h: number; tilt: number }[] }[] = [];
  const glowTex = glowTexture();
  const glows: Mesh[] = [];
  HOB_BURNERS.forEach(([bx, bz]) => {
    const mat = new ShaderMaterial({
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      uniforms: { uI: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    flameMats.push(mat);
    const mesh = new InstancedMesh(flameGeo, mat, OUT + IN);
    mesh.position.set(bx, HOB_T, bz);
    mesh.frustumCulled = false;
    const seeds = Array.from({ length: OUT + IN }, (_, i) => {
      const outer = i < OUT;
      const n = outer ? OUT : IN;
      const k = outer ? i : i - OUT;
      return { a: (k / n) * TAU, r: outer ? 0.29 : 0.135, ph: Math.random() * TAU, sp: 10 + Math.random() * 8, h: outer ? 1 : 0.75, tilt: outer ? 0.55 : 0.45 };
    });
    group.add(mesh);
    flames.push({ mesh, seeds });
    const glow = new Mesh(new PlaneGeometry(1.0, 1.0), new MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false, color: new Color(0x6aa0ff) }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(bx, HOB_T + 0.1, bz);
    group.add(glow);
    glows.push(glow);
  });

  const flame = HOB_BURNERS.map(() => 0);
  const tmp = new Object3D();
  return {
    group,
    knobs,
    burners: HOB_BURNERS,
    flame,
    update(t: number) {
      flames.forEach(({ mesh, seeds }, b) => {
        const v = flame[b];
        flameMats[b].uniforms.uI.value = v;
        (glows[b].material as MeshBasicMaterial).opacity = v * 0.9;
        mesh.visible = v > 0.002;
        if (!mesh.visible) return;
        seeds.forEach((s, i) => {
          const fl = 0.8 + Math.sin(t * s.sp + s.ph) * 0.12 + Math.sin(t * 23 + s.ph * 3) * 0.08;
          tmp.position.set(Math.cos(s.a) * s.r, 0.08 + (s.h < 1 ? 0.08 : 0), Math.sin(s.a) * s.r);
          // each tongue leans outwards, faces out from the centre
          tmp.rotation.set(0, -s.a + Math.PI / 2, 0);
          tmp.rotateX(-s.tilt);
          tmp.scale.set(1, s.h * fl * (0.35 + 0.65 * v), 1);
          tmp.updateMatrix();
          mesh.setMatrixAt(i, tmp.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      });
    },
  };
}
