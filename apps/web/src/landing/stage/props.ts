import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MOTTO } from "../copy";
import { tokenColor, tokenValue } from "./palette";

// The room props from public/models/props.glb (built by blender/props/build.py). Units are metres,
// Y is up and every prop faces +Z, toward the camera. Each root node is one prop, its origin where
// the room places it: the centre of the base, or the centre of the plank's top for the shelves.

export type BookName = "Book" | "BookTall" | "BookSlim" | "BookThick" | "BookShort" | "BookPaperback" | "BookGrand";
export type PropName =
  | BookName
  | "ShelfLarge"
  | "ShelfMedium"
  | "ShelfSmall"
  | "LampClassic"
  | "LampDesk"
  | "LampMushroom"
  | "LampPendant"
  | "PlantPot"
  | "PlantFloor"
  | "YarnBall"
  | "Ball"
  | "BookPompom"
  | "BookOpen"
  | "Desk"
  | "Notebook"
  | "ChairGamer"
  | "Sofa"
  | "PaperBin"
  | "PaperBall"
  | "PaperBallSmall"
  | "PaperBallLarge"
  | "PencilAmber"
  | "PencilViolet"
  | "Trophy"
  | "GradCap"
  | "PencilCup"
  | "Mug"
  | "NeonSign"
  | "NeonApp"
  | "NeonDemo"
  | "StringLights"
  | "StringLightsShort"
  | "Rug"
  | "EndTable"
  | "FarolSantander"
  | "FrameTall"
  | "FrameSquare"
  | "Tv"
  | "SideTable"
  | "GithubPlaque"
  | "MottoSign"
  | "Carimbo"
  | "PictureLight"
  | "WallSconce"
  | "GlobeSconce"
  | "LedBar"
  | "Moon";

/** A book's dress: the token names of its cover and of its print (title and bands). */
export type BookLook = { cover: string; band: string };

type V3 = [number, number, number];

/**
 * A collider in its prop's frame, in metres: a box by its half sizes, a ball, or an upright
 * cylinder, centred on `at`, made of a material `density` kilograms a cubic metre.
 */
/** `bounce` is the share of its speed it keeps off whatever it hits; most props barely bounce. */
export type Shape = { at: V3; density: number; bounce?: number } & (
  { kind: "box"; half: V3 } | { kind: "ball"; r: number } | { kind: "cylinder"; r: number; half: number }
);

/** Every shelf is this deep and hangs with its back on the wall: the wall is this far behind its middle. */
export const WALL = 0.17;

const PLANK = 0.05;
const SHELF_LENGTH: Partial<Record<PropName, number>> = { ShelfLarge: 1.6, ShelfMedium: 1.0, ShelfSmall: 0.55 };

const cylinder = (r: number, y0: number, y1: number, density: number): Shape => ({
  kind: "cylinder",
  r,
  half: (y1 - y0) / 2,
  at: [0, (y0 + y1) / 2, 0],
  density,
});

/** A box from y0 to y1, half widths hx and hz, centred on x, z. */
const box = (hx: number, y0: number, y1: number, hz: number, density: number, x = 0, z = 0): Shape => ({
  kind: "box",
  half: [hx, (y1 - y0) / 2, hz],
  at: [x, (y0 + y1) / 2, z],
  density,
});

/** A crumpled sheet, as build.py crumples it: a light ball, a little lumpy (r m across, its bottom at 0). */
const paper = (r: number): Shape => ({ kind: "ball", r: r * 0.92, at: [0, r * 0.85, 0], density: 60, bounce: 0.3 });

/** The heights (m) of the desk's top and the sofa's seat cushions, as build.py makes them. */
export const DESK_TOP = 0.98;
export const SOFA_SEAT = 0.61;
/** The top of the round side table beside the sofa (build.py, SIDE_TABLE). */
export const SIDE_TABLE_TOP = 0.55;
/** The height (m) of the small round table's top (build.py, END_TABLE). */
export const END_TABLE_TOP = 0.52;

// The colliders of the props that are not books or shelves, measured from blender/props/build.py.
// They follow each mesh closely enough to stand, tip and roll like it; the heavy parts are the bases.
const SHAPES: Partial<Record<PropName, Shape[]>> = {
  LampMushroom: [cylinder(0.088, 0, 0.026, 2400), cylinder(0.016, 0.026, 0.19, 900), cylinder(0.14, 0.19, 0.3, 120)],
  LampClassic: [cylinder(0.084, 0, 0.19, 1300), cylinder(0.008, 0.19, 0.25, 900), cylinder(0.15, 0.25, 0.41, 80)],
  LampDesk: [
    cylinder(0.08, 0, 0.028, 2400),
    { kind: "box", half: [0.07, 0.13, 0.012], at: [0.02, 0.16, 0], density: 400 },
    { kind: "ball", r: 0.05, at: [0.1, 0.25, 0], density: 300 },
  ],
  LampPendant: [cylinder(0.19, -0.18, 0, 300)],
  PlantPot: [cylinder(0.097, 0, 0.155, 1100)],
  YarnBall: [{ kind: "ball", r: 0.1, at: [0, 0.1, 0], density: 120, bounce: 0.55 }],
  Ball: [{ kind: "ball", r: 0.045, at: [0, 0.045, 0], density: 250 }],
  // The desk's things: they tip, fall and roll off it.
  // The pencil cup is hollow, a floor and four walls, so its pencils stand in it and spill out of it.
  PencilCup: [
    box(0.05, 0, 0.008, 0.05, 1800),
    ...[-1, 1].flatMap((s) => [box(0.05, 0.008, 0.13, 0.004, 1800, 0, s * 0.046), box(0.004, 0.008, 0.13, 0.05, 1800, s * 0.046)]),
  ],
  PencilAmber: [box(0.0065, 0, 0.226, 0.0065, 600)],
  PencilViolet: [box(0.0065, 0, 0.206, 0.0065, 600)],
  Trophy: [box(0.055, 0, 0.055, 0.055, 2200), cylinder(0.01, 0.055, 0.15, 400), cylinder(0.058, 0.15, 0.24, 250)],
  GradCap: [cylinder(0.1, 0, 0.074, 250), cylinder(0.17, 0.074, 0.086, 150)],
  PaperBall: [paper(0.06)],
  PaperBallSmall: [paper(0.048)],
  PaperBallLarge: [paper(0.072)],
  // The furniture and what never moves (the full mug, the notebook): fixed, shaped close to their meshes,
  // so what falls lands on a seat, a desk top or an arm, never on the air of a bounding box.
  Desk: [
    box(0.85, DESK_TOP - 0.045, DESK_TOP, 0.39, 0),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.0225, 0, DESK_TOP - 0.045, 0.0225, 0, sx * 0.77, sz * 0.32))),
  ],
  // Its top, a column for its three legs, and the low board across the back of its top.
  SideTable: [
    cylinder(0.45, SIDE_TABLE_TOP - 0.035, SIDE_TABLE_TOP, 0),
    cylinder(0.08, 0, SIDE_TABLE_TOP - 0.035, 0),
    box(0.4, SIDE_TABLE_TOP, SIDE_TABLE_TOP + 0.16, 0.009, 0, 0, -0.06),
  ],
  // The small round table: its top and its column.
  EndTable: [cylinder(0.2, END_TABLE_TOP - 0.03, END_TABLE_TOP, 0), cylinder(0.03, 0, END_TABLE_TOP - 0.03, 0)],
  Sofa: [
    box(1.17, 0.105, 0.415, 0.535, 0),
    ...[-1, 1].flatMap((sx) => [
      box(0.495, 0.4, SOFA_SEAT, 0.47, 0, sx * 0.507, 0.05),
      box(0.48, 0.6, 1.18, 0.13, 0, sx * 0.507, -0.33),
      box(0.105, 0.24, 0.86, 0.535, 0, sx * 1.235),
    ]),
    box(1.05, 0.34, 0.9, 0.1, 0, 0, -0.44),
  ],
  ChairGamer: [
    cylinder(0.3, 0.02, 0.11, 0),
    cylinder(0.04, 0.11, 0.55, 0),
    box(0.34, 0.55, 0.7, 0.31, 0),
    box(0.33, 0.62, 1.8, 0.08, 0, 0, -0.48),
    ...[-1, 1].map((sx) => box(0.05, 0.82, 0.865, 0.17, 0, sx * 0.38, -0.01)),
  ],
  // Hollow, as build.py's wire bin is: a floor and four walls, so what falls in lies at the bottom. The bin
  // flares from 0.14 to 0.18; straight walls at 0.16 take in what is dropped over nearly all of its rim.
  PaperBin: [
    cylinder(0.15, 0, 0.006, 0),
    box(0.01, 0, 0.4, 0.17, 0, 0.16),
    box(0.01, 0, 0.4, 0.17, 0, -0.16),
    box(0.17, 0, 0.4, 0.01, 0, 0, 0.16),
    box(0.17, 0, 0.4, 0.01, 0, 0, -0.16),
  ],
  Mug: [cylinder(0.049, 0, 0.105, 0)],
  Notebook: [box(0.24, 0, 0.02, 0.165, 0), box(0.24, 0.02, 0.32, 0.012, 0, 0, -0.19)],
};

export type Kit = {
  make(name: PropName): THREE.Object3D;
  /** A book with a degree course for title, written down its spine and across its covers. */
  book(name: BookName, look: BookLook, career: string): THREE.Object3D;
  /** Gives a dressed book a new title, on the same cover; its old print is freed. */
  retitle(book: THREE.Object3D, career: string): void;
  /** A book that opens (BookOpen), in the cover and spine of a dressed book. */
  open(book: THREE.Object3D): THREE.Object3D;
  /** Puts an open copy back in the cover and spine its dressed book wears now. */
  wear(open: THREE.Object3D, book: THREE.Object3D): void;
  /** Width (x), height (y) and depth (z) of a prop, in metres. */
  size(name: PropName): THREE.Vector3;
  /**
   * A finished book's library stamp, inked in green, laid on the dressed book (its own frame, the Carimbo's
   * proportions): "CONCLUÍDO" across its front cover, or a round seal low on its spine, for the shelf.
   */
  imprint(book: THREE.Object3D, on: "cover" | "spine"): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  /** The GitHub plaque with words burnt into its face instead of the mark: the Quarto's league. Not a link. */
  plaque(text: string): THREE.Object3D;
  /**
   * The wash an LED bar paints on the wall under its shelf: a unit square, scaled to the bar's length and the wash's
   * height, brightest along its top edge. Painted, not lit: a real light per bar slowed phones down.
   */
  wash(): THREE.Mesh;
  /** The colliders of a prop. A shelf's is its plank alone. */
  shapes(name: PropName): Shape[];
  tick(time: number): void;
  dispose(): void;
};


// The plant's vertices carry "_sway": 0 at the pot, 1 at the vine tips.
const SWAY_HEAD = /* glsl */ `
attribute float sway;
uniform float uTime;
`;
const SWAY_BODY = /* glsl */ `
transformed.x += sway * 0.03 * sin(uTime * 1.3 + position.y * 4.0);
transformed.z += sway * 0.015 * sin(uTime * 0.9 + position.x * 5.0);
`;

/** The materials that glow at night: their token color and how bright. */
const GLOW: Record<string, [string, number]> = {
  NeonTube: ["cream-50", 2.2],
  NeonBorder: ["error", 2.6],
  StringBulb: ["amber-200", 1.8],
  SconceGlass: ["amber-100", 1.1],
  LedDiffuser: ["violet-300", 2],
  Moon: ["amber-200", 0.9],
};
/** The screens give their own light and take none: no lamp leaves a spot on a screen that is on. */
const SCREENS: Record<string, string> = { TvScreen: "violet-950" };
/** What the notebook's screen shows from across the room: a capture of the portfolio it opens. */
const NOTEBOOK_SHOT = "/img/portfolio.webp";
/** How much a finished book's stamp carries its own light (Kit.imprint). */
const STAMP_GLOW = 0.9;
/** The LED bars' wash on the wall (Kit.wash): its texture's side (px) and how strongly it adds its violet. */
const WASH_TEXTURE = 64;
const WASH_STRENGTH = 0.32;
/** How much the photos carry their own light, so they read in the dark room. */
const FRAME_GLOW = 0.35;
/** The frames' pictures: Wikimedia Commons photos of universities, credited when the camera closes in on them (stage.tsx). */
export const FRAME_PHOTOS: Record<string, string> = { FrameTall: "/img/frames/usp.webp", FrameSquare: "/img/frames/ufscar.webp" };

/** GitHub's mark (Octicons, MIT), drawn on the plaque that links to Arandu's code. */
const GITHUB_MARK =
  "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z";
/** How many pixels a metre of the wooden signs' faces gets. */
const FACE_PPM = 1900;

/** A wooden sign's face, width by height (m): the wood, and what draw burns light into it. */
function woodFace(width: number, height: number, draw: (g: CanvasRenderingContext2D, w: number, h: number, font: string) => void) {
  const canvas = document.createElement("canvas");
  const w = (canvas.width = Math.round(width * FACE_PPM));
  const h = (canvas.height = Math.round(height * FACE_PPM));
  const g = canvas.getContext("2d");
  if (!g) throw new Error("No 2D canvas for a sign");
  g.fillStyle = tokenValue("amber-700");
  g.fillRect(0, 0, w, h);
  g.fillStyle = tokenValue("cream-100");
  g.textBaseline = "middle";
  draw(g, w, h, tokenValue("font-display"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
  return map;
}

/** The faces of the wooden signs (build.py, less each board's edge): the GitHub plaque and the motto's sign. */
const FACES: Record<string, () => THREE.Texture> = {
  PlaqueArt: () =>
    woodFace(0.336, 0.126, (g, w, h) => {
      // Only GitHub's mark, centred: words this small would not read from across the room.
      const mark = h * 0.78;
      g.translate((w - mark) / 2, (h - mark) / 2);
      g.scale(mark / 16, mark / 16);
      g.fill(new Path2D(GITHUB_MARK));
    }),
  // The motto in two lines, as large as the board allows.
  SignArt: () =>
    woodFace(0.716, 0.196, (g, w, h, font) => {
      const words = MOTTO.split(" ");
      const lines = [words.slice(0, 4).join(" "), words.slice(4).join(" ")];
      g.textAlign = "center";
      g.font = `600 ${h * 0.3}px ${font}`;
      const fit = Math.min(1, (w * 0.88) / Math.max(...lines.map((l) => g.measureText(l).width)));
      g.font = `600 ${h * 0.3 * fit}px ${font}`;
      lines.forEach((line, k) => g.fillText(line, w / 2, h * (0.34 + 0.34 * k)));
    }),
};

export function makeKit(gltf: GLTF): Kit {
  const protos = new Map<string, THREE.Object3D>();
  for (const child of gltf.scene.children) protos.set(child.name, child);

  const owned: Array<THREE.Material | THREE.Texture | THREE.BufferGeometry> = [];
  const time = { value: 0 };

  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    // Lamps are built switched off: the landing lights them.
    if (m.name === "LampBulb") {
      m.color.copy(tokenColor("amber-300"));
      m.emissive.copy(tokenColor("amber-300"));
      m.emissiveIntensity = 1.4;
    }
    if (m.name === "LampShadeInner") {
      m.emissive.copy(tokenColor("amber-200"));
      m.emissiveIntensity = 0.7;
    }
    // What glows in the room at night is built dark too: the neon's tubes, the fairy lights' bulbs.
    // The coffee's steam is a faint veil.
    const glow = GLOW[m.name];
    if (glow) {
      m.color.copy(tokenColor(glow[0]));
      m.emissive.copy(tokenColor(glow[0]));
      m.emissiveIntensity = glow[1];
    }
    const screen = SCREENS[m.name];
    if (screen) owned.push((o.material = new THREE.MeshBasicMaterial({ name: m.name, color: tokenColor(screen) })));
    if (m.name === "NotebookScreen") {
      const map = new THREE.TextureLoader().load(NOTEBOOK_SHOT);
      map.colorSpace = THREE.SRGBColorSpace;
      map.flipY = false;
      owned.push(map, (o.material = new THREE.MeshBasicMaterial({ name: m.name, map })));
    }
    if (m.name === "FrameArt") {
      let root: THREE.Object3D = o;
      while (root.parent && root.parent !== gltf.scene) root = root.parent;
      const photo = FRAME_PHOTOS[root.name];
      if (photo) {
        const map = new THREE.TextureLoader().load(photo);
        map.colorSpace = THREE.SRGBColorSpace;
        map.flipY = false;
        owned.push(
          map,
          (o.material = new THREE.MeshStandardMaterial({
            name: m.name,
            map,
            roughness: 0.8,
            emissive: tokenColor("cream-50"),
            emissiveMap: map,
            emissiveIntensity: FRAME_GLOW,
          })),
        );
      }
    }
    const face = FACES[m.name];
    if (face) {
      const map = face();
      // Its own light, so it reads in the dark room; the GitHub plaque's rises under the pointer (run-stage).
      owned.push(
        map,
        (o.material = new THREE.MeshStandardMaterial({
          name: m.name,
          map,
          roughness: 0.7,
          emissive: tokenColor("cream-50"),
          emissiveMap: map,
          emissiveIntensity: FRAME_GLOW,
        })),
      );
    }
    if (m.name === "Steam") Object.assign(m, { transparent: true, opacity: 0.2, depthWrite: false });
    const sway = o.geometry.getAttribute("_sway");
    if (sway) {
      o.geometry.setAttribute("sway", sway);
      if (!m.userData.sways) {
        m.userData.sways = true;
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = time;
          shader.vertexShader = shader.vertexShader
            .replace("#include <common>", `#include <common>\n${SWAY_HEAD}`)
            .replace("#include <begin_vertex>", `#include <begin_vertex>\n${SWAY_BODY}`);
        };
        m.customProgramCacheKey = () => "arandu-sway";
      }
    }
  });

  const proto = (name: string) => {
    const p = protos.get(name);
    if (!p) throw new Error(`props.glb has no ${name}`);
    return p;
  };

  const boxes = new Map<string, THREE.Box3>();
  const box = (name: PropName) => {
    let b = boxes.get(name);
    if (!b) {
      const p = proto(name);
      const saved = p.position.clone();
      p.position.set(0, 0, 0);
      p.updateMatrixWorld(true);
      b = new THREE.Box3().setFromObject(p);
      p.position.copy(saved);
      boxes.set(name, b);
    }
    return b;
  };
  const sizes = new Map<string, THREE.Vector3>();
  const size = (name: PropName) => {
    let s = sizes.get(name);
    if (!s) sizes.set(name, (s = box(name).getSize(new THREE.Vector3())));
    return s;
  };

  // Each copy keeps the name of its prop, so the rooms can give it its colliders.
  const make = (name: PropName) => {
    const o = proto(name).clone();
    o.position.set(0, 0, 0);
    o.userData.prop = name;
    return o;
  };

  const shapes = (name: PropName): Shape[] => {
    const length = SHELF_LENGTH[name];
    if (length) return [{ kind: "box", half: [length / 2, PLANK / 2, WALL], at: [0, -PLANK / 2, 0], density: 0 }];
    const listed = SHAPES[name];
    if (listed) return listed;
    const s = size(name);
    return [{ kind: "box", half: [s.x / 2, s.y / 2, s.z / 2], at: [0, s.y / 2, 0], density: 550 }];
  };

  // A book's print, drawn on a canvas as tall as TEXTURE_HEIGHT and as wide as the face's proportions
  // ask, filled with the cover color. glTF UVs put v = 0 at the top of the image: the top of the
  // canvas is the top of the book.
  const TEXTURE_HEIGHT = 512;
  const paint = (cover: string, width: number, height: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const canvas = document.createElement("canvas");
    canvas.height = TEXTURE_HEIGHT;
    canvas.width = Math.max(8, Math.round((TEXTURE_HEIGHT * width) / height));
    const g = canvas.getContext("2d");
    if (!g) throw new Error("No 2D canvas for the book textures");
    g.fillStyle = cover;
    g.fillRect(0, 0, canvas.width, canvas.height);
    draw(g, canvas.width, canvas.height);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    map.anisotropy = 4;
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
    material.userData.print = true;
    owned.push(map, material);
    return material;
  };

  // Writes text centred on the canvas origin, in the display font, shrunk to fit maxWidth.
  const write = (g: CanvasRenderingContext2D, text: string, size: number, maxWidth: number) => {
    const font = tokenValue("font-display");
    g.font = `600 ${size}px ${font}`;
    const fit = Math.min(size, (size * maxWidth) / g.measureText(text).width);
    g.font = `600 ${fit}px ${font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 0, 0);
  };

  // A title too long for one line down the spine (it would shrink past reading) breaks at the space nearest its
  // middle, on two.
  const spineLines = (g: CanvasRenderingContext2D, text: string, size: number, length: number) => {
    g.font = `600 ${size}px ${tokenValue("font-display")}`;
    if (g.measureText(text).width <= length * 1.4 || !text.includes(" ")) return [text];
    const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
    const at = spaces.reduce((best, i) => (Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2) ? i : best));
    return [text.slice(0, at), text.slice(at + 1)];
  };

  // Each book gets its own spine and covers: no two carry the same title and proportions.
  const dress = (name: BookName, look: BookLook, career: string) => {
    const s = size(name);
    const cover = tokenValue(look.cover);
    const print = tokenValue(look.band);
    // The spine wraps round the book's rounded corners: about 1.45 times its thickness. u runs across
    // it, left to right seen from the front; the title reads down it, as on a real spine, as tall as
    // the front of the spine allows and as long as the space between its bands.
    const spine = paint(cover, s.x * 1.45, s.y, (g, w, h) => {
      g.fillStyle = print;
      g.fillRect(0, h * 0.09, w, h * 0.035);
      g.fillRect(0, h * 0.83, w, h * 0.035);
      g.translate(w / 2, h * 0.47);
      g.rotate(Math.PI / 2);
      const lines = spineLines(g, career, w * 0.56, h * 0.66);
      const size = lines.length === 1 ? w * 0.56 : w * 0.36;
      lines.forEach((line, i) => {
        g.save();
        g.translate(0, (i - (lines.length - 1) / 2) * size * 1.08);
        write(g, line, size, h * 0.66);
        g.restore();
      });
    });
    // Both covers map their flat part, from the spine's edge to the fore-edge, onto the full image.
    // The board edges sample its top-right corner, which stays plain.
    const covers = paint(cover, s.z * 0.88, s.y, (g, w, h) => {
      g.fillStyle = print;
      if (name === "BookGrand") {
        // Arandu's own books: their one word large across the cover, in a thin frame.
        g.strokeStyle = print;
        g.lineWidth = w * 0.012;
        g.strokeRect(w * 0.08, h * 0.06, w * 0.84, h * 0.88);
        g.translate(w / 2, h * 0.5);
        // A title of several words that would shrink past reading on one line goes on two (the tower's chapters).
        const lines = spineLines(g, career, w * 0.3, w * 0.53);
        const size = lines.length === 1 ? w * 0.3 : w * 0.2;
        lines.forEach((line, i) => {
          g.save();
          g.translate(0, (i - (lines.length - 1) / 2) * size * 1.15);
          write(g, line, size, w * 0.74);
          g.restore();
        });
        return;
      }
      g.fillRect(w * 0.12, h * 0.14, w * 0.76, h * 0.01);
      g.fillRect(w * 0.12, h * 0.46, w * 0.76, h * 0.01);
      g.translate(w / 2, h * 0.3);
      // A long title goes on two lines, so a book held up close (shelf-scene.ts) can be read.
      const lines = spineLines(g, career, w * 0.17, w * 0.76);
      const size = lines.length === 1 ? w * 0.17 : w * 0.12;
      lines.forEach((line, i) => {
        g.save();
        g.translate(0, (i - (lines.length - 1) / 2) * size * 1.15);
        write(g, line, size, w * 0.76);
        g.restore();
      });
    });
    // Named as the blanks' materials, so an open copy of the book can wear them too.
    spine.name = "BookSpine";
    covers.name = "BookCover";
    return { spine, covers };
  };

  // The stamp's two marks, drawn once in the palette's green (done, not an error), worn a little as ink is: rubber never
  // inks evenly.
  const stamps = new Map<"cover" | "spine", THREE.CanvasTexture>();
  const stampArt = (on: "cover" | "spine") => {
    let map = stamps.get(on);
    if (map) return map;
    const canvas = document.createElement("canvas");
    canvas.width = on === "cover" ? 600 : 256;
    canvas.height = on === "cover" ? 250 : 256;
    const g = canvas.getContext("2d");
    if (!g) throw new Error("No 2D canvas for the stamp");
    const w = canvas.width;
    const h = canvas.height;
    g.strokeStyle = g.fillStyle = tokenValue("success");
    g.lineCap = g.lineJoin = "round";
    if (on === "cover") {
      g.lineWidth = 14;
      g.beginPath();
      g.roundRect(10, 10, w - 20, h - 20, 22);
      g.stroke();
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(30, 30, w - 60, h - 60, 12);
      g.stroke();
      g.translate(w / 2, h / 2 + 4);
      write(g, "CONCLUÍDO", 118, w - 110);
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      g.lineWidth = 18;
      g.beginPath();
      g.arc(w / 2, h / 2, 112, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 5;
      g.beginPath();
      g.arc(w / 2, h / 2, 86, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 24;
      g.beginPath();
      g.moveTo(78, 132);
      g.lineTo(114, 168);
      g.lineTo(180, 94);
      g.stroke();
    }
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < (w * h) / 160; i++) {
      g.globalAlpha = Math.random() * 0.8;
      g.beginPath();
      g.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 2.4, 0, Math.PI * 2);
      g.fill();
    }
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    owned.push(map);
    stamps.set(on, map);
    return map;
  };
  // Laid just off the face, in the book's own frame: its front cover faces +X (held up, it turns to the camera), its
  // spine +Z (on the shelf). On the cover, under the title, tilted as a stamp lands; on the spine, under its low band.
  const imprint = (book: THREE.Object3D, on: "cover" | "spine") => {
    const b = box(book.userData.prop as PropName);
    const tall = b.max.y - b.min.y;
    const map = stampArt(on);
    // It carries a little of its own light, so it reads on a dark shelf.
    const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: tokenColor("success"), emissiveIntensity: STAMP_GLOW, transparent: true, depthWrite: false, roughness: 0.9 });
    if (on === "spine") {
      const side = Math.min((b.max.x - b.min.x) * 0.8, tall * 0.13);
      owned.push(material);
      const seal = new THREE.Mesh(new THREE.PlaneGeometry(side, side), material);
      seal.position.set((b.min.x + b.max.x) / 2, b.min.y + tall * 0.068, b.max.z + 0.0008);
      return seal;
    }
    const width = (b.max.z - b.min.z) * 0.72;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.42), material);
    mark.position.set(b.max.x + 0.0008, b.min.y + tall * 0.34, (b.min.z + b.max.z) / 2);
    mark.rotation.set(0, Math.PI / 2, 0);
    mark.rotateZ(0.16);
    return mark;
  };

  const clothe = (o: THREE.Object3D, d: { spine: THREE.Material; covers: THREE.Material }) =>
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return;
      if (m.material.name === "BookCover") m.material = d.covers;
      if (m.material.name === "BookSpine") m.material = d.spine;
    });

  const book = (name: BookName, look: BookLook, career: string) => {
    const o = make(name);
    clothe(o, dress(name, look, career));
    Object.assign(o.userData, { look, career });
    return o;
  };

  const free = (m: THREE.Material) => {
    const map = (m as THREE.MeshStandardMaterial).map;
    for (const x of [m, map]) {
      const at = x ? owned.indexOf(x) : -1;
      if (at < 0) continue;
      owned.splice(at, 1);
      x?.dispose();
    }
  };

  const retitle = (o: THREE.Object3D, career: string) => {
    const old = new Set<THREE.Material>();
    o.traverse((m) => {
      if (m instanceof THREE.Mesh && m.material.userData.print) old.add(m.material);
    });
    clothe(o, dress(o.userData.prop as BookName, o.userData.look as BookLook, career));
    o.userData.career = career;
    old.forEach(free);
  };

  const wear = (open: THREE.Object3D, dressed: THREE.Object3D) => {
    const worn = new Map<string, THREE.Material>();
    dressed.traverse((m) => {
      if (m instanceof THREE.Mesh) worn.set(m.material.name, m.material);
    });
    open.traverse((m) => {
      if (m instanceof THREE.Mesh) m.material = worn.get(m.material.name) ?? m.material;
    });
  };

  const plaque = (text: string) => {
    const o = make("GithubPlaque");
    const map = woodFace(0.336, 0.126, (g, w, h, font) => {
      g.textAlign = "center";
      g.font = `600 ${h * 0.56}px ${font}`;
      const fit = Math.min(1, (w * 0.86) / g.measureText(text).width);
      g.font = `600 ${h * 0.56 * fit}px ${font}`;
      g.fillText(text, w / 2, h * 0.54);
    });
    const face = new THREE.MeshStandardMaterial({
      name: "PlaqueArt",
      map,
      roughness: 0.7,
      emissive: tokenColor("cream-50"),
      emissiveMap: map,
      emissiveIntensity: FRAME_GLOW,
    });
    owned.push(map, face);
    o.traverse((m) => {
      if (m instanceof THREE.Mesh && m.material.name === "PlaqueArt") m.material = face;
    });
    o.userData.text = text;
    return o;
  };

  // One texture, material and square for every wash: down from the bar it fades out, and toward the bar's ends too.
  let washing: { geometry: THREE.PlaneGeometry; material: THREE.MeshBasicMaterial } | null = null;
  const wash = () => {
    if (!washing) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = WASH_TEXTURE;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("No 2D canvas for a shelf's wash");
      const lit = tokenValue("cream-50");
      const down = g.createLinearGradient(0, 0, 0, WASH_TEXTURE);
      down.addColorStop(0, lit);
      down.addColorStop(1, "transparent");
      g.fillStyle = down;
      g.fillRect(0, 0, WASH_TEXTURE, WASH_TEXTURE);
      const across = g.createLinearGradient(0, 0, WASH_TEXTURE, 0);
      across.addColorStop(0, "transparent");
      across.addColorStop(0.2, lit);
      across.addColorStop(0.8, lit);
      across.addColorStop(1, "transparent");
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = across;
      g.fillRect(0, 0, WASH_TEXTURE, WASH_TEXTURE);
      const map = new THREE.CanvasTexture(canvas);
      const material = new THREE.MeshBasicMaterial({
        color: tokenColor("violet-200"),
        map,
        transparent: true,
        opacity: WASH_STRENGTH,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const geometry = new THREE.PlaneGeometry(1, 1);
      owned.push(map, material, geometry);
      washing = { geometry, material };
    }
    return new THREE.Mesh(washing.geometry, washing.material);
  };

  const open = (dressed: THREE.Object3D) => {
    const o = make("BookOpen");
    wear(o, dressed);
    return o;
  };

  return {
    make,
    book,
    retitle,
    open,
    wear,
    size,
    imprint,
    plaque,
    wash,
    shapes,
    tick(t) {
      time.value = t;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
    },
  };
}
