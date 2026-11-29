import * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { type CatPose, makeCat } from "@/landing/stage/cat";
import { catUrl, leagueOf } from "@/landing/stage/cat-url";
import { tokenColor, tokenValue } from "@/landing/stage/palette";
import { makeKit } from "@/landing/stage/props";
import { OPEN_HEIGHT, SHUT, openTo } from "@/landing/stage/cat-life";
import { openHeight } from "@/landing/book/book-data";
import { LEAVE_EVENT, type Leave } from "@/app-shell/walk-off";
import { walkedTo } from "@/app-shell/walk-off";
import { sophiaLook } from "./sophia-look";
import { type SpotState, chapterKey, lessonKey, seeded, specialKey, towerPlan } from "./tower-plan";

// One download of the kit (blender/tower/export.py), of Arandu, of the landing's props (the lessons' books), and of
// Sophia and her theme kit (blender/sophia) for every tower on the page.
let models: Promise<[GLTF, GLTF, GLTF, GLTF, GLTF]> | null = null;
const load = (catAt: string) => {
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("/draco/"));
  // shortcut: the first tower's cat model serves the page; a page has one league.
  return (models ??= Promise.all([
    loader.loadAsync("/models/tower.glb"),
    loader.loadAsync(catAt),
    loader.loadAsync("/models/props.glb"),
    loader.loadAsync("/models/sophia.glb"),
    loader.loadAsync("/models/sophia-kit.glb"),
  ]));
};

/** Starts the tower's downloads ahead, for a page with `league`: on the way here they load while Arandu walks off. */
export const preloadTower = (league: string | null) => load(catUrl(league));

// The kit's measures, in metres, as in blender/tower/build.py. The GLB is Y-up: a bay's front faces +Z.
const BAY = 1.5;
/** A chalkboard's storey is lower: its posts are the kit's, cut to this (m). */
const TITLE_BAY = 0.8;
const HOUSES = ["HouseBox", "HouseWide", "HouseBarrel"];
const SIDES = ["SidePlatform", "SideLadder", "SideBasket", "SideBed"];
const FRONTS = ["FrontBowl", "FrontStep"];
/** A house's chalkboard: its face, wide and tall (blender/tower/build.py's SIGNS). */
const FACE = [0.6, 0.36] as const;
/** Where the pompom hangs at the book's end: under the last floor. */
const BOLINHA = [-0.2, -0.06, 0.5] as const;
/** The foot's spot: the book's end, where Arandu stands once every chapter is done. */
const END = "end";
/** What the foot's chalkboard says: the semester's next book, which a tap on it opens; the experience done, when there
 *  is no next book; or what is left to reach the end. */
const END_DONE = "Parabéns!\nVocê concluiu a experiência Arandu";
const endNext = (name: string) => `Próximo livro\n${name}`;
/** Picked, the next book's board comes to the camera: it fills this share of the stage's width, and the zoom eases in
 *  at this rate (1/s). */
const BOARD_FILL = 0.85;
const ZOOM_RATE = 5;
const endTodo = (chapters: number) => `Fim do livro\nTermine ${chapters === 1 ? "o capítulo" : `os ${chapters} capítulos`}`;
/** The book's end, celebrated: how long he hops for joy on the foot (s), how many hops, how many bits of confetti fall
 *  over it, and how long his walk off along the floor takes (s). */
const PARTY = 2.4;
const CONFETTI = 90;
const HOPS = 4;
const WALK_OUT = 2.4;
/** At the scroll's end the foot's floor sits this far (m) over the screen's bottom: no empty stage under the tower. */
/** Room left over the roof (m) when the camera starts. */
const ROOF_ROOM = 0.3;
const FOOT_ROOM = 0.75; // room under it for the ring's ways (tower.tsx)

/** A lesson is a book standing on its spot, this tall (m), its cover to the storey's front, the chapter's theme on it. */
const BOOK = 0.36;
/**
 * What a chapter is about, short enough to read on a cover: its text without the syllabus's number, up to its first
 * full stop, bracket or colon ("1. Tipos de variáveis aleatórias. Noções de…" is "Tipos de variáveis aleatórias").
 */
const theme = (text: string) => text.replace(/^\s*\d+[.)]\s*/, "").split(/[.(:;]/)[0]!.trim();
/** How far a book turns from its storey's front (rad), its spine to the camera's side. */
const TURN = -0.45;
/** The covers of each chapter's books, in turn: a storey's lessons read as one chapter. No violet: that one is done's. */
const COVERS = ["chart-2", "chart-3", "chart-4", "chart-5"];
/** What is done turns violet: a lesson's book and the spot it stands on, and a finished chapter's whole storey. */
const DONE_COVER = "violet-500";
/** What a special lesson's book says, on an amber cover: it is not built yet, so it reads as locked. */
const SPECIAL = "Especial";
const SPECIAL_COVER = "amber-500";
/** A chapter not reached yet is grey, its storeys and its books, and only its chalkboard reads. */
const LOCKED_COVER = "ink-400";
/** The kit's violets a house takes its chapter's colour in, by how bright: its walls, and its darker plush trim. */
const TINTED: Record<string, number> = { TowerHouse: 0.85, TowerPlush: 0.5 };
/** A house's chalkboard: the chalk of its chapter's number and of its theme, by what the person can do there. */
const CHALK: Record<SpotState, [caption: string, title: string]> = {
  open: ["amber-300", "cream-50"],
  done: ["amber-400", "amber-200"],
  locked: ["ink-500", "ink-400"],
};
const TEXTURE = 1280; // pixels a metre of sign

/** Metres of tower the screen shows across, at least, and from top to bottom, at least. */
const ACROSS = 2.5;
const DOWN = 3;
const FOV = 30;
/**
 * How far above its floor a storey is looked at, and how far above that the camera rides (a share of its distance).
 * Low on the storey: the card of what the person picked covers the bottom of the stage, so the storey stands over it.
 */
const EYE = 0.25;
const LIFT = 0.2;
/** How far over a floor Arandu is, about, on his way from house to house: what the page follows on his way down. */
const PERCH = 0.1;
/**
 * Sophia on the tower: a little small, so her head clears the side spot over her perch, turned this much (rad) in toward
 * the middle; her chapter's thing beside her, no taller than this (m); and her place on the foot at the end, between
 * the trophy and Arandu, in front of the posts.
 */
const SOPHIA_SEAT = { scale: 0.7, turn: 0.35 };
const SOPHIA_THING = 0.26;
/**
 * Her answers to a tap: the hop's length (s) and height (m), the purr's and the play bow's lengths (s), and how long she
 * looks at you after, squinting (s).
 */
const SOPHIA_HOP = { time: 0.7, height: 0.12, purr: 2.4, stretch: 1.8, glad: 1.6 };
const SOPHIA_FOOT = { x: -0.3, y: 0.05, z: 0.55 }; // y: the foot's plush base (blender/tower/build.py BASE)
/** How far in front of a house's door he lands, on its floor, before he goes in. */
const DOORSTEP = 0.38;
/** On a shelf he lands this far (m) in from the book standing on its seat, toward the tower's middle. */
const SHELF_IN = 0.1;
/** His settling in (s): walking in from the doorstep, turning round on the cushion, and lying down. */
const WALK_IN = 0.85;
const ROUND = 1.5;
const LIE_DOWN = 0.7;
const SETTLED = WALK_IN + ROUND + LIE_DOWN;
const smooth = (e: number) => e * e * (3 - 2 * e);
/** His way in takes this long at most (seconds), however far down he sits, and a hop no longer or shorter than these. */
const WAY_IN = 4.5;
const HOP = [0.16, 0.42] as const;
/** An opened lesson's book: how far before the camera it opens (m), how long it flies and opens (s), how far (rad) each
 *  half stands off lying flat open, and where its origin, the spine's foot, sits shut, a share of its height left. */
const OPEN_AT = 1.6;
const FLY = 0.7;
const SPREAD = 0.6;
const LEAN = 0.06;
const SHUT_LEFT = 0.35;

export type TowerBook = {
  /** The same book always grows the same tower. */
  seed: number;
  chapters: { text: string; state: SpotState; lessons: SpotState[] }[];
  /** The key of the lesson Arandu sits on; null at the book's end. */
  at: string | null;
  /** The person's career (its slug): what Sophia wears and stands with on each chapter (sophia-look.ts). */
  career: string | null;
  /** The semester's next book (its name), once this one is done: its chalkboard on the foot opens it. */
  next: string | null;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * A book's path as a cat tower, stacked from the kit. A storey is a chapter: its house on the floor, under a low storey
 * with its chalkboard, and its three lessons on the spots round it, each a book in the chapter's colour with the chapter's theme on
 * its cover, all facing the same way. A special lesson takes a storey of its own. The page's scroll moves the camera
 * straight down the tower, which stands still, so no post ever comes between a storey and the eye (`track` holds one element per storey, and its scroll offset
 * says which one is looked at). Arandu comes in from the left of the screen onto the roof and hops down from house to
 * house to the one of the chapter the person is on, where he lies in the door looking out, and the page follows him
 * unless the person takes it. A tap on a spot, its book or its sign reports its key to onPick, and on nothing null. `box`
 * gets the stage's height and a storey's, in pixels, as --stage and --bay, and the open book's height as --open.
 * Returns select (the spot that stands out, with a line round it: Arandu's, to begin with), open (a lesson's book flies
 * to the camera and opens, and onOpened reports it once open, for the page to lay its pages over it; null shuts it and
 * sends it home, reported as null) and stop.
 */
export async function runTower(
  { box, stage, track }: { box: HTMLElement; stage: HTMLElement; track: HTMLElement },
  book: TowerBook,
  onPick: (key: string | null) => void,
  onOpened: (key: string | null) => void,
  /** The book was just done: the scene celebrates its end. */
  celebrate = false,
) {
  // The signs and the books print in the page's display font: wait for it, or they print in a fallback.
  const league = leagueOf(box);
  const [[kit, catModel, propsModel, sophiaModel, sophiaKit]] = await Promise.all([load(catUrl(league)), document.fonts.ready]);
  const props = makeKit(propsModel);
  const scroller = scrollParent(box);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = stage.appendChild(document.createElement("canvas"));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(tokenColor("cream-100"), tokenColor("ink-700"), 1.5));
  // The key and fill lights go round with the camera: the side the person sees is always the lit one.
  const key = new THREE.DirectionalLight(tokenColor("cream-50"), 1.9);
  const fill = new THREE.DirectionalLight(tokenColor("cream-100"), 0.6);
  scene.add(key, key.target, fill, fill.target);

  const piece = (name: string) => {
    const o = kit.scene.getObjectByName(name);
    if (!o) throw new Error(`tower.glb has no ${name}`);
    return o;
  };
  const place = (name: string, parent: THREE.Object3D) => {
    const o = piece(name).clone();
    parent.add(o);
    return o;
  };

  // A house's chalkboard, written in chalk: its chapter's number over the chapter's theme, the theme on up to three
  // lines and shrunk to fit them. `text` is the two, a line apart. Shared by every board that reads the same.
  const owned: { dispose(): void }[] = [];
  const faces = new Map<string, THREE.Material>();
  const face = (text: string, state: SpotState) => {
    const id = `${text}|${state}`;
    const known = faces.get(id);
    if (known) return known;
    const [caption = "", title = ""] = text.split("\n");
    const [captionInk, titleInk] = CHALK[state];
    const g = document.createElement("canvas").getContext("2d");
    if (!g) throw new Error("No 2D canvas for the tower's chalkboards");
    const w = (g.canvas.width = Math.round(FACE[0] * TEXTURE));
    const h = (g.canvas.height = Math.round(FACE[1] * TEXTURE));
    g.fillStyle = tokenValue("ink-850");
    g.fillRect(0, 0, w, h);
    // Old chalk rubbed off: faint smudges over the board.
    const dust = seeded(text.length * 31 + h);
    g.fillStyle = tokenValue("cream-50");
    for (let k = 0; k < 26; k++) {
      g.globalAlpha = 0.025 + dust() * 0.035;
      g.beginPath();
      g.ellipse(dust() * w, dust() * h, w * (0.05 + dust() * 0.12), h * (0.02 + dust() * 0.05), dust() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 0.92; // chalk never covers the board quite
    const font = tokenValue("font-display");
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = tokenValue(captionInk);
    g.font = `700 ${h * 0.12}px ${font}`;
    g.fillText(caption.toUpperCase(), w / 2, h * 0.2);
    // The theme: the biggest size its words wrap at in three lines or fewer.
    g.fillStyle = tokenValue(titleInk);
    const words = title.split(" ");
    let size = h * 0.2;
    let lines: string[] = [];
    for (; size > h * 0.08; size *= 0.92) {
      g.font = `600 ${size}px ${font}`;
      lines = [];
      for (const word of words) {
        const last = lines[lines.length - 1];
        if (last !== undefined && g.measureText(`${last} ${word}`).width <= w * 0.86) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
      }
      if (lines.length <= 3 && lines.every((line) => g.measureText(line).width <= w * 0.86)) break;
    }
    lines.forEach((line, k) => g.fillText(line, w / 2, h * 0.6 + (k - (lines.length - 1) / 2) * size * 1.18));
    const map = new THREE.CanvasTexture(g.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false; // glTF UVs put v = 0 at the top of the image
    map.anisotropy = 4;
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
    owned.push(map, material);
    faces.set(id, material);
    return material;
  };

  // A chapter's storey wears its colour where the kit is violet, its plush texture kept; the black and the cream stay.
  const tints = new Map<string, THREE.Material>();
  const tint = (part: THREE.Object3D, token: string) =>
    part.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const base = o.material as THREE.MeshStandardMaterial;
      const shade = TINTED[base.name];
      if (shade === undefined) return;
      const id = `${token}|${base.name}`;
      let m = tints.get(id);
      if (!m) {
        const own = base.clone();
        own.color.copy(tokenColor(token)).multiplyScalar(shade);
        owned.push(own);
        tints.set(id, (m = own));
      }
      o.material = m;
    });

  // The tower. The first storey's floor is at y = 0; every storey faces the camera, some mirrored.
  const bays = towerPlan(book.chapters.length);
  const random = seeded(book.seed);
  const last: Record<string, string> = {};
  const pick = (kind: string, options: string[]) => {
    const rest = options.filter((name) => name !== last[kind]); // never the variant this kind used last
    return (last[kind] = rest[Math.floor(random() * rest.length)]!);
  };
  const tower = new THREE.Group();
  scene.add(tower);
  const seats = new Map<string, { at: THREE.Vector3; bay: number }>();
  const signs = new Map<string, THREE.Object3D>();
  const modules = new Map<string, THREE.Object3D>();
  const targets: THREE.Object3D[] = [];
  /** The foot's chalkboard when it opens the next book: picked, the camera zooms to it. */
  let endSign: THREE.Object3D | null = null;
  /** A spot: a house with a sign, or a lesson with a book standing on it. `cover` is its chapter's colour. */
  const spots: { key: string; module: THREE.Object3D; name: string; index: number; text: string; state: SpotState; cover?: string; shut?: boolean }[] = [];
  const shut = (c: number) => book.chapters[c]?.state === "locked";
  const coverOf = (c: number) =>
    shut(c) ? LOCKED_COVER : book.chapters[c]?.state === "done" ? DONE_COVER : COVERS[c % COVERS.length]!;

  // Each storey's height, and its floor's, from the top: a storey's posts rise from its floor to the one over it.
  const heights = bays.map((storey) => ("title" in storey ? TITLE_BAY : BAY));
  const floors = heights.map((_, i) => -heights.slice(1, i + 1).reduce((a, b) => a + b, 0));
  const n = floors.length;
  /** The floor's height at a storey's place in the scroll (u, fractional): between two floors, part way. */
  const floorAt = (u: number) => {
    if (n === 0) return 0;
    if (u <= 0) return floors[0]! - u * heights[0]!;
    if (u >= n - 1) return floors[n - 1]! - (u - (n - 1)) * BAY;
    const i = Math.floor(u);
    return floors[i]! + (floors[i + 1]! - floors[i]!) * (u - i);
  };
  /** The other way round: where in the scroll a height is. */
  const storeyAt = (y: number) => {
    if (n === 0 || y >= floors[0]!) return n ? (floors[0]! - y) / heights[0]! : 0;
    for (let i = 0; i < n - 1; i++) if (y >= floors[i + 1]!) return i + (floors[i]! - y) / (floors[i]! - floors[i + 1]!);
    return n - 1 + (floors[n - 1]! - y) / BAY;
  };
  /** The roof's height, over the first storey: where Arandu lands. */
  const roofY = heights[0] ?? BAY;
  /** Where each chapter's chalkboard stands: the middle of its storey's floor. */
  const titles = new Map<string, number>();

  /** Every chapter is done: the book's end is reached, and Arandu waits on its foot. */
  const finished = book.chapters.length > 0 && book.chapters.every((chapter) => chapter.state === "done");
  const perches = new Map<number, THREE.Object3D>();
  let bay = tower;
  bays.forEach((storey, i) => {
    bay = new THREE.Group();
    bay.position.y = floors[i]!;
    if (random() < 0.5) bay.scale.x = -1;
    tower.add(bay);
    const spot = (key: string, name: string, parent: THREE.Object3D, text: string, state: SpotState, cover?: string, closed?: boolean) =>
      spots.push({ key, module: place(name, parent), name, index: i, text, state, cover, shut: closed });

    // The foot stands on the floor in a board's place, its posts up to the last chapter's floor.
    if ("end" in storey) spot(END, "Foot", bay, "", finished ? "done" : "locked");
    else place("Board", bay);
    place("Posts", bay).scale.y = heights[i]! / BAY;
    if ("end" in storey) {
      tint(bay, finished ? DONE_COVER : LOCKED_COVER);
      place("Bolinha", bay).position.set(BOLINHA[0], BAY + BOLINHA[1], BOLINHA[2]);
      const sign = place("Chalkboard", tower);
      sign.position.set(0, floors[i]!, 0);
      const next = finished ? book.next : null;
      const said = next
        ? face(endNext(next), "open")
        : face(finished ? END_DONE : endTodo(book.chapters.length), finished ? "done" : "locked");
      sign.traverse((o) => {
        if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === "TowerSign") o.material = said;
      });
      if (next) {
        // The next book's board is a sign like a chapter's: it grows when picked, and a tap on it opens the book.
        sign.userData.spot = END;
        signs.set(END, sign);
        endSign = sign;
        targets.push(sign);
      }
      return;
    }
    if ("title" in storey) {
      titles.set(chapterKey(storey.title), i);
      tint(bay, coverOf(storey.title));
      return;
    }
    if ("special" in storey) {
      spot(specialKey(storey.special), "Hammock", bay, SPECIAL, "locked", SPECIAL_COVER);
      return;
    }
    const c = storey.chapter;
    const chapter = book.chapters[c];
    const right = new THREE.Group(); // a side module is built for the left post: mirrored, it hangs on the right
    right.scale.x = -1;
    bay.add(right);
    const done: THREE.Object3D[] = [];
    [pick("side", SIDES), pick("side", SIDES), pick("front", FRONTS)].forEach((name, n) => {
      // A locked chapter's books are blank and cannot be taken: what it holds shows once it opens.
      const text = shut(c) ? "" : theme(chapter?.text ?? "");
      const state = chapter?.lessons[n] ?? "locked";
      spot(lessonKey(c, n + 1), name, n === 1 ? right : bay, text, state, state === "done" ? DONE_COVER : coverOf(c), shut(c));
      if (state === "done") done.push(spots.at(-1)!.module);
    });
    // Sophia's own perch (sophias, below), once the chapter opens: a long step out on the free side, across the door
    // from the front lesson's, so she and her thing hide neither Arandu nor a book.
    if (chapter && chapter.state !== "locked") perches.set(c, place("SophiaPerch", right));
    spot(chapterKey(c), pick("house", HOUSES), bay, `Capítulo ${c + 1}\n${theme(chapter?.text ?? "")}`, chapter?.state ?? "locked", coverOf(c));
    tint(bay, coverOf(c));
    for (const part of done) tint(part, DONE_COVER);
  });
  // A board roofs the first storey; the tower stands on its foot (above), the pompom hung under the last floor.
  const roof = tower.children[0];
  if (roof) {
    const top = place("Board", roof);
    top.position.y = roofY;
    tint(top, coverOf(0));
  }

  // The floor the tower stands on, the Quarto's: wide, and fading into the night round it, so it shows no edge.
  const ground = floors[n - 1] ?? 0;
  const fadeOut = document.createElement("canvas").getContext("2d");
  if (!fadeOut) throw new Error("No 2D canvas for the tower's floor");
  fadeOut.canvas.width = fadeOut.canvas.height = 256;
  const fade = fadeOut.createRadialGradient(128, 128, 0, 128, 128, 128);
  fade.addColorStop(0.3, tokenValue("cream-50")); // the alpha map reads light as solid, dark as clear
  fade.addColorStop(1, tokenValue("ink-950"));
  fadeOut.fillStyle = fade;
  fadeOut.fillRect(0, 0, 256, 256);
  const fadeMap = new THREE.CanvasTexture(fadeOut.canvas);
  const floorShape = new THREE.PlaneGeometry(16, 16);
  const floorPaint = new THREE.MeshStandardMaterial({ color: tokenColor("ink-900"), roughness: 0.95, alphaMap: fadeMap, transparent: true, depthWrite: false });
  owned.push(fadeMap, floorShape, floorPaint);
  const floor = new THREE.Mesh(floorShape, floorPaint);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, ground - 0.002, 1);
  scene.add(floor);

  // The book done: a trophy on the foot, in front of its posts.
  if (finished) {
    const cup = props.make("Trophy");
    cup.scale.setScalar(1.8);
    cup.position.set(-0.6, ground + 0.05, 0.55);
    cup.rotation.y = 0.35;
    tower.add(cup);
  }

  // The book just done: confetti in the app's colours falls over the foot while he hops, each bit turning as it goes.
  const confetti =
    celebrate && finished && !reduce
      ? new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.055), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CONFETTI)
      : null;
  const bits = new Float32Array(CONFETTI * 6); // x, y, z, fall speed, spin, phase
  const bit = new THREE.Object3D();
  if (confetti) {
    const colors = ["amber-300", "violet-300", "cream-50", "error"].map((token) => tokenColor(token));
    const toss = seeded(book.seed + 1);
    for (let k = 0; k < CONFETTI; k++) {
      bits.set([(toss() - 0.5) * 2.2, ground + 2 + toss() * 1.8, -0.3 + toss() * 1.2, 0.45 + toss() * 0.5, 2 + toss() * 5, toss() * 6.28], k * 6);
      confetti.setColorAt(k, colors[k % colors.length]!);
    }
    owned.push(confetti.geometry, confetti.material as THREE.Material);
    scene.add(confetti);
  }
  /** Moves the confetti down, swaying and turning; once every bit lies on the floor it goes. */
  const fall = (dt: number, t: number) => {
    if (!confetti?.visible) return;
    let up = false;
    for (let k = 0; k < CONFETTI; k++) {
      const o = k * 6;
      const y = (bits[o + 1] = bits[o + 1]! - bits[o + 3]! * dt);
      if (y > ground) up = true;
      bit.position.set(bits[o]! + Math.sin(t * 2 + bits[o + 5]!) * 0.08, Math.max(y, ground + 0.004), bits[o + 2]!);
      bit.rotation.set(t * bits[o + 4]!, bits[o + 5]!, t * bits[o + 4]! * 0.6);
      bit.updateMatrix();
      confetti.setMatrixAt(k, bit.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
    if (!up) confetti.visible = false;
  };
  tower.updateMatrixWorld(true);

  // A lesson's book: the landing's grand book in its chapter's cover (violet once done), scaled to BOOK. Locked, it is
  // dark.
  const grand = props.size("BookGrand");
  const scale = BOOK / grand.y;
  const volume = (title: string, cover: string, state: SpotState) => {
    const v = props.book("BookGrand", { cover, band: "cream-50" }, title);
    v.scale.setScalar(scale);
    v.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.material.userData.print) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if (state === "locked") m.color.setScalar(0.45);
    });
    return v;
  };

  const volumes = new Map<string, THREE.Object3D>();
  // Each spot's seat, and what stands for it: a book on a lesson, and for a house its chapter's chalkboard, on the low
  // storey over it. Neither is ever mirrored: a book turns its cover to the front, and a chalkboard faces the camera.
  for (const { key, module, name, index, text, state, cover, shut: closed } of spots) {
    const seat = module.getObjectByName(`${name}Seat`);
    if (!seat) throw new Error(`tower.glb's ${name} has no seat`);
    const at = seat.getWorldPosition(new THREE.Vector3());
    seats.set(key, { at, bay: index });
    if (!HOUSES.includes(name)) {
      if (!cover) continue;
      const v = volume(text, cover, state);
      v.position.copy(at);
      v.rotation.y = -Math.PI / 2 + TURN; // a little turned: its spine shows, so it reads as a book
      tower.add(v);
      if (closed) continue;
      module.userData.spot = key;
      targets.push(module);
      v.userData.spot = key;
      targets.push(v);
      modules.set(key, v);
      volumes.set(key, v);
      continue;
    }
    const over = titles.get(key);
    if (over === undefined) continue;
    const sign = place("Chalkboard", tower);
    sign.position.set(0, floors[over]!, 0);
    sign.traverse((o) => {
      if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === "TowerSign") o.material = face(text, state);
    });
    signs.set(key, sign);
    modules.set(key, module);
    module.userData.spot = key;
    sign.userData.spot = key;
    targets.push(module, sign);
  }
  const turning = [...signs.values()];


  // The picked spot stands out: its sign grows, and a line goes round its model (the model again, a little fatter,
  // seen from inside: only its rim shows past the model itself).
  const line = new THREE.MeshBasicMaterial({ color: tokenColor("amber-400"), side: THREE.BackSide });
  line.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed += normalize(normal) * 0.014;");
  };
  owned.push(line);
  const rims: THREE.Mesh[] = [];
  let hot: THREE.Object3D | null = null;
  // The zoom to the next book's board: where its face is (measured when it is picked), and how far in the camera is.
  const zoomAt = new THREE.Vector3();
  const zoomBox = new THREE.Box3();
  let zoomWant = 0;
  let zoom = 0;
  const mark = (spot: string | null) => {
    hot = (spot && signs.get(spot)) || null;
    zoomWant = spot === END && endSign ? 1 : 0;
    if (zoomWant && endSign) {
      endSign.updateWorldMatrix(true, true);
      zoomBox.setFromObject(endSign).getCenter(zoomAt);
    }
    for (const rim of rims) rim.removeFromParent();
    rims.length = 0;
    const meshes: THREE.Mesh[] = [];
    (spot ? modules.get(spot) : undefined)?.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    for (const mesh of meshes) {
      const rim = new THREE.Mesh(mesh.geometry, line);
      mesh.add(rim);
      rims.push(rim);
    }
  };
  mark(book.at);

  // Arandu lies awake in the door of the house of the chapter the person is on, looking out at whoever looks at that
  // storey; with the book done, in its last chapter's.
  const cat = makeCat({ ...catModel, scene: clone(catModel.scene) as THREE.Group }, "ink-400");
  cat.wear(league);
  const open = book.chapters.findIndex((chapter) => chapter.state === "open");
  const mine = open < 0 ? book.chapters.length - 1 : open;
  const home = seats.get(finished ? END : chapterKey(mine)) ?? { at: new THREE.Vector3(), bay: 0 };
  const facing = -Math.PI / 2;
  scene.add(cat.root);

  // Sophia, dressed for the person's career (sophia-look.ts), so the theme reads at a glance: on her own perch on each
  // chapter once it opens, with the chapter's thing of the career beside her; and at the end, on the foot by
  // Arandu, to finish the book with him. A locked chapter waits for her.
  tower.updateMatrixWorld(true);
  const seatSophia = (at: THREE.Vector3, look: ReturnType<typeof sophiaLook>) => {
    const sophia = makeCat({ ...sophiaModel, scene: clone(sophiaModel.scene) as THREE.Group }, "ink-400");
    sophia.wear(look.wear);
    sophia.root.position.copy(at);
    sophia.root.scale.setScalar(SOPHIA_SEAT.scale);
    // Facing out, turned a little in toward the tower's middle.
    sophia.yaw.rotation.y = -Math.PI / 2 - Math.sign(at.x) * SOPHIA_SEAT.turn;
    tower.add(sophia.root);
    return sophia;
  };
  const sophias = book.chapters.flatMap((_, c) => {
    const perch = perches.get(c);
    if (!perch) return [];
    const look = sophiaLook(book.career, c);
    const mark = (name: string) => tower.worldToLocal((perch.getObjectByName(name) ?? perch).getWorldPosition(new THREE.Vector3()));
    const at = mark("SophiaPerchSeat");
    const thing = sophiaKit.scene.getObjectByName(look.item)?.clone();
    if (thing) {
      const tall = new THREE.Box3().setFromObject(thing).getSize(new THREE.Vector3()).y;
      thing.scale.setScalar(Math.min(1, SOPHIA_THING / tall));
      thing.position.copy(mark("SophiaPerchThing"));
      tower.add(thing);
    }
    return [seatSophia(at, look)];
  });
  if (finished) sophias.push(seatSophia(new THREE.Vector3(SOPHIA_FOOT.x, (floors[n - 1] ?? 0) + SOPHIA_FOOT.y, SOPHIA_FOOT.z), sophiaLook(book.career, 0)));
  // Tapped, she turns to look at the person and answers, each tap the next way round (react): she purrs, eyes shut,
  // hearts rising; she hops on the spot; she stretches in a play bow. Then she squints, pleased, and sits again.
  const sophiaPoses = sophias.map((): CatPose => ({ sit: 1, leap: 0, air: 0, stride: 0, tap: 0, lids: 0, ears: 0, hold: 0, lie: 0, look: null, stretch: 0 }));
  const sophiaSeats = sophias.map((sophia) => sophia.root.position.clone());
  const moods = sophias.map(() => ({ want: false, glad: 0, purr: 0, stretch: 0, next: 0 }));
  const pose: CatPose = { sit: 1, leap: 0, air: 0, stride: 0, tap: 0, lids: 0, ears: 0, hold: 0, lie: 0, rest: reduce ? 1 : 0, look: null };

  /** Each chapter's doorstep, from the top down: the floor in front of its house's door, where he lands to go in. */
  const doorsteps = book.chapters.flatMap((_, c) => {
    const house = seats.get(chapterKey(c));
    if (!house) return [];
    return [house.at.clone().add(new THREE.Vector3(0, 0, DOORSTEP))];
  });

  /** On his way down into chapter c he lands on its shelves, as a cat goes down a tower: the side one nearest him, then
   *  the front one, both between the floor above and the house's. */
  const shelvesOf = (c: number, from: THREE.Vector3) => {
    const sides = [1, 2].flatMap((l) => seats.get(lessonKey(c, l))?.at ?? []);
    sides.sort((a, b) => Math.abs(a.x - from.x) - Math.abs(b.x - from.x));
    return [sides[0], seats.get(lessonKey(c, 3))?.at].flatMap((at) => (at ? [at.clone().setX(at.x - Math.sign(at.x) * SHELF_IN)] : []));
  };

  // His way in: from off the screen, on the left, onto the roof, then down each chapter's shelves to its doorstep, down
  // to his own. `leg` is the hop he is on, from way[leg] to way[leg + 1], and `along` how far through it; with reduced
  // motion he is home. He comes in by the side across from the one he left the last screen by: from the study, on the right.
  const inFrom = walkedTo(location.pathname) === "right" ? 2.6 : -2.6;
  const way = [new THREE.Vector3(inFrom, roofY + 1.3, 0.4), new THREE.Vector3(0, roofY + 0.06, 0.1)];
  for (let c = 0; c <= mine && c < doorsteps.length; c++) way.push(...shelvesOf(c, way[way.length - 1]!), doorsteps[c]!);
  // With the book done he goes on past the last house, down to the foot.
  if (finished) way.push(home.at.clone());
  const hop = clamp(WAY_IN / (way.length - 1), HOP[0], HOP[1]);
  let leg = reduce ? way.length - 1 : 0;
  let along = 0;
  // Then he settles in, as a cat does: walks in through the door, turns round once and a half on the cushion, and lies
  // down looking out. `settle` is how far into that he is (s).
  const door = finished ? home.at : (doorsteps[mine] ?? home.at);
  const inward = Math.atan2(door.z - home.at.z, home.at.x - door.x);
  let settle = reduce ? SETTLED : 0;
  /** Set while he leaves: called once he is off the screen. */
  let gone: (() => void) | null = null;
  /** He leaves the foot walking along the floor, not hopping up the tower. */
  let walking = false;
  /** The book just done: how long he has left hopping for joy on the foot (s); 0 when there is nothing to celebrate. With
   *  reduced motion he does not hop: the chalkboard says it. */
  let party = celebrate && finished && !reduce ? PARTY : 0;
  /** His bubble while he leaves, over his head and kept on the screen. */
  const bubble = stage.querySelector<HTMLElement>("[data-say]");
  // The app keeps a page it left as it was: the line from his last way out may still be up.
  if (bubble) delete bubble.dataset.on;
  const head = new THREE.Vector3();
  /** The page follows him down until the person moves it themselves. */
  let following = !reduce;
  const letGo = () => {
    following = false;
  };
  cat.root.position.copy(reduce ? home.at : way[0]!);
  cat.yaw.rotation.y = facing;

  // The scroll's gear: a storey of the track is a storey of the tower, as tall on the page as it is drawn.
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
  const lowest = Math.max(0, bays.length - 1);
  let top = 0;
  let step = 1;
  let distance = 1;
  let first = 0; // where the camera starts: the roof just under the stage's top, however tall the screen
  let bottom = lowest; // where it ends: the foot on the screen's bottom
  const measure = () => {
    const width = stage.clientWidth;
    const height = scroller.clientHeight;
    if (!width || !height) return;
    const down = Math.max(ACROSS / (width / height), DOWN);
    step = (BAY * height) / down;
    distance = down / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    bottom = clamp(storeyAt((floors[n - 1] ?? 0) + down / 2 - FOOT_ROOM - EYE), 0, lowest);
    // A tall screen would show sky over the roof; a short one starts over the first storey. A tower that fits stays put.
    first = Math.min(storeyAt(roofY + ROOF_ROOM - down / 2 - EYE), bottom);
    // The track ends there too (caminho.module.css), so no scroll is left that moves nothing.
    box.style.setProperty("--end-cut", String((lowest - bottom) * step));
    box.style.setProperty("--stage", String(height));
    box.style.setProperty("--bay", String(step));
    box.style.setProperty("--open", String(openHeight(width, height)));
    top = track.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  // A lesson's book, opened: an open copy (the landing's BookOpen) flies from its spot to before the camera, turning
  // its cover to you, and opens; shut, it flies back and the book on the spot shows again. `t` runs 0 to FLY + SPREAD.
  type Opened = { key: string; volume: THREE.Object3D; copy: THREE.Object3D; from: THREE.Vector3; fromQ: THREE.Quaternion; t: number; going: 1 | -1 };
  let opened: Opened | null = null;
  const facingYou = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const flat = new THREE.Quaternion();
  const toward = new THREE.Quaternion();
  const there = new THREE.Vector3();
  const shelve = (o: Opened) => {
    o.copy.removeFromParent();
    o.volume.visible = true;
  };
  const openBook = (key: string | null) => {
    if (opened && opened.key !== key) {
      // Another book, or none: this one goes home, at once if another takes its place.
      if (key) {
        shelve(opened);
        opened = null;
      } else opened.going = -1;
    }
    const volume = key ? volumes.get(key) : undefined;
    if (!key || !volume || opened) {
      if (opened && opened.key === key) opened.going = 1; // the same book again: it stays open
      return;
    }
    const copy = props.open(volume);
    const fromQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), volume.rotation.y + Math.PI);
    // Its origin is the spine's foot, the shelved book's is its middle: it starts where the shelved one stands.
    const from = volume.position.clone().add(new THREE.Vector3(-SHUT_LEFT * BOOK, 0, 0).applyQuaternion(facingYou.clone().invert()).applyQuaternion(fromQ));
    volume.visible = false;
    scene.add(copy);
    opened = { key, volume, copy, from, fromQ, t: 0, going: 1 };
  };
  const showOpened = (dt: number) => {
    const o = opened;
    if (!o) return;
    const end = FLY + SPREAD;
    const was = o.t;
    o.t = reduce ? (o.going > 0 ? end : 0) : clamp(o.t + dt * o.going, 0, end);
    if (o.t === 0 && o.going < 0) {
      shelve(o);
      opened = null;
      onOpened(null);
      return;
    }
    if (o.t === end && was < end) onOpened(o.key);
    if (o.going < 0 && was === end) onOpened(null);
    const fly = smooth(clamp(o.t / FLY, 0, 1));
    const spread = smooth(clamp((o.t - FLY) / SPREAD, 0, 1));
    // As tall on the screen as the page's pages over it (book-data's openHeight).
    const tall = (openHeight(stage.clientWidth, stage.clientHeight) / stage.clientHeight) * 2 * OPEN_AT * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const s1 = tall / OPEN_HEIGHT;
    camera.localToWorld(there.set(-SHUT_LEFT * tall * (1 - spread), -tall / 2, -OPEN_AT));
    o.copy.position.lerpVectors(o.from, there, fly);
    o.copy.position.y += 0.15 * tall * Math.sin(Math.PI * fly);
    toward.slerpQuaternions(facingYou, flat, spread).premultiply(camera.quaternion);
    o.copy.quaternion.slerpQuaternions(o.fromQ, toward, fly);
    o.copy.scale.setScalar(BOOK / OPEN_HEIGHT + (s1 - BOOK / OPEN_HEIGHT) * fly);
    openTo(o.copy, SHUT + (LEAN - SHUT) * spread);
  };

  const start = performance.now();
  let before = start;
  let frame = 0;
  const draw = () => {
    const now = performance.now();
    const dt = Math.min((now - before) / 1000, 0.05);
    before = now;

    if (leg < way.length - 1) {
      along += dt / (walking ? WALK_OUT : hop);
      if (along >= 1) {
        along = 0;
        leg++;
      }
      const a = way[leg]!;
      const b = way[leg + 1];
      if (b) {
        // A straight line from one spot to the next, and an arc over it; in the air he faces the way he goes.
        const e = along * along * (3 - 2 * along);
        const w = walking ? along : e; // a walk keeps its pace; a hop eases in and out, in an arc
        cat.root.position.set(a.x + (b.x - a.x) * w, a.y + (b.y - a.y) * w + (walking ? 0 : Math.sin(Math.PI * along) * 0.32), a.z + (b.z - a.z) * w);
        cat.yaw.rotation.y = Math.atan2(a.z - b.z, b.x - a.x);
        pose.leap = walking ? 0 : along;
        pose.air = walking ? 0 : Math.sin(Math.PI * along);
        if (walking) pose.stride += dt * 1.6;
        pose.sit = pose.rest = 0;
      } else if (gone) {
        // Off the screen: the app goes on.
        gone();
        gone = null;
      } else {
        cat.root.position.copy(a);
        pose.leap = pose.air = 0;
      }
      if (following) scroller.scrollTop = top + clamp(storeyAt(cat.root.position.y - PERCH), 0, bottom) * step;
    } else if (party > 0) {
      // On the foot, the book done: he hops for joy, his line over him, then sits; the ways on are the page's (tower.tsx).
      if (bubble && bubble.dataset.on === undefined) {
        bubble.textContent = "Livro concluído!";
        bubble.dataset.on = "";
      }
      party = Math.max(0, party - dt);
      const k = (((PARTY - party) / PARTY) * HOPS) % 1;
      cat.root.position.copy(home.at);
      cat.root.position.y += Math.sin(Math.PI * k) * 0.22;
      cat.yaw.rotation.y = facing;
      pose.leap = k;
      pose.air = Math.sin(Math.PI * k);
      pose.sit = pose.rest = 0;
      if (party === 0) {
        cat.root.position.copy(home.at);
        pose.leap = pose.air = 0;
        pose.sit = 1;
        settle = SETTLED;
      }
    } else if (settle < SETTLED) {
      settle = Math.min(SETTLED, settle + dt);
      if (settle < WALK_IN) {
        const e = smooth(settle / WALK_IN);
        cat.root.position.lerpVectors(door, home.at, e);
        cat.yaw.rotation.y = inward;
        pose.stride += dt * 1.6;
      } else if (settle < WALK_IN + ROUND) {
        // Round on the spot, in small steps, until he faces the door.
        cat.root.position.copy(home.at);
        cat.yaw.rotation.y = inward + 3 * Math.PI * smooth((settle - WALK_IN) / ROUND);
        pose.stride += dt * 1.3;
      } else {
        // He sits, then lies down.
        const e = (settle - WALK_IN - ROUND) / LIE_DOWN;
        cat.yaw.rotation.y = facing;
        pose.sit = Math.min(1, e * 2.5);
        pose.rest = smooth(e);
      }
    }

    fall(dt, (now - start) / 1000);
    const u = clamp((scroller.scrollTop - top) / step, first, bottom);
    const y = EYE + floorAt(u);
    zoom = reduce ? zoomWant : zoom + (zoomWant - zoom) * Math.min(1, dt * ZOOM_RATE);
    if (zoom < 1e-3) {
      camera.position.set(0, y + LIFT * distance, distance);
      camera.lookAt(0, y, 0);
    } else {
      // Straight before the board, as near as makes its face BOARD_FILL of the stage's width.
      const e = smooth(zoom);
      const near = FACE[0] / BOARD_FILL / 2 / (Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * camera.aspect);
      camera.position.set(
        zoomAt.x * e,
        y + LIFT * distance + (zoomAt.y - y - LIFT * distance) * e,
        distance + (zoomAt.z + near - distance) * e,
      );
      camera.lookAt(zoomAt.x * e, y + (zoomAt.y - y) * e, zoomAt.z * e);
    }
    camera.updateMatrixWorld();
    showOpened(dt);
    key.target.position.set(0, y, 0);
    key.position.set(-0.8, y + 1.6, 2);
    fill.target.position.set(0, y, 0);
    fill.position.set(1.6, y + 0.3, 1.2);
    for (let i = 0; i < turning.length; i++) {
      const sign = turning[i]!;
      sign.scale.setScalar(sign === hot && sign !== endSign ? 1.3 : 1); // the next book's board is zoomed to instead
    }
    cat.update(pose, dt, (now - start) / 1000);
    for (let i = 0; i < sophias.length; i++) {
      const sophia = sophias[i]!;
      // Zoomed to the next book's board, she would stand between it and the camera: she steps out of sight.
      sophia.root.visible = zoom < 0.05;
      const p = sophiaPoses[i]!;
      const h = moods[i]!;
      const seat = sophiaSeats[i]!;
      if (h.want && p.sit < 0.1) {
        h.want = false;
        p.leap = 1e-4;
      }
      if (p.leap > 0) p.leap = p.leap + dt / SOPHIA_HOP.time >= 1 ? 0 : p.leap + dt / SOPHIA_HOP.time;
      const l = p.leap;
      const u = smooth(clamp((l - 0.38) / 0.4, 0, 1));
      p.air = l > 0 ? smooth(clamp(l / 0.1, 0, 1)) * (1 - smooth(clamp((l - 0.9) / 0.1, 0, 1))) : 0;
      p.sit += ((h.want || l > 0 ? 0 : 1) - p.sit) * Math.min(1, dt * 6);
      if (h.stretch > 0) h.stretch = h.stretch + dt / SOPHIA_HOP.stretch >= 1 ? 0 : h.stretch + dt / SOPHIA_HOP.stretch;
      p.stretch = h.stretch;
      h.purr = Math.max(0, h.purr - dt);
      h.glad = Math.max(0, h.glad - dt);
      p.lids += ((h.purr > 0 ? 0.9 : h.glad > 0 && l === 0 ? 0.6 : 0) - p.lids) * Math.min(1, dt * 8);
      p.look = h.glad > 0 || h.want || l > 0 ? camera.position : null;
      // Purring, she trembles.
      sophia.root.position.set(seat.x + (h.purr > 0 ? Math.sin(now * 0.095) * 0.003 : 0), seat.y + (l > 0 ? SOPHIA_HOP.height * 4 * u * (1 - u) : 0), seat.z);
      sophia.update(p, dt, (now - start) / 1000 + i * 1.7);
    }
    if (bubble?.dataset.on !== undefined) {
      head.copy(cat.root.position).setY(cat.root.position.y + 0.45).project(camera);
      const half = bubble.offsetWidth / 2 + 8;
      const x = clamp(((head.x + 1) / 2) * stage.clientWidth, half, stage.clientWidth - half);
      const y = clamp(((1 - head.y) / 2) * stage.clientHeight, bubble.offsetHeight + 16, stage.clientHeight);
      bubble.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    }
    renderer.render(scene, camera);
  };
  const loop = () => {
    draw();
    frame = requestAnimationFrame(loop);
  };

  measure();
  // The page opens at the top, where he comes in; with reduced motion, on his storey.
  scroller.scrollTop = reduce ? top + home.bay * step : 0;
  const observer = new ResizeObserver(() => {
    measure();
    if (reduce) draw();
  });
  observer.observe(scroller);
  observer.observe(track);
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) scroller.addEventListener(type, letGo, { passive: true });
  // With reduced motion Arandu holds his pose, and the tower is drawn again only when the page moves.
  if (reduce) {
    draw();
    scroller.addEventListener("scroll", draw, { passive: true });
  } else loop();

  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const aim = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    point.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(point, camera);
  };
  const under = (e: MouseEvent): string | null => {
    aim(e);
    for (let o = ray.intersectObjects(targets, true)[0]?.object ?? null; o; o = o.parent) {
      if (typeof o.userData.spot === "string") return o.userData.spot;
    }
    return null;
  };
  // While a book is open, a tap off its pages only shuts it (the page does that, tower.tsx): it picks nothing.
  /** The Sophia under the pointer, if any. */
  const sophiaUnder = (e: MouseEvent) => {
    aim(e);
    return sophias.findIndex((sophia) => ray.intersectObject(sophia.root, true).length > 0);
  };
  const sophiaHead = new THREE.Vector3();
  /** A heart rising from Sophia's head, over the canvas; gone when its animation ends. */
  const heart = (i: number) => {
    const sophia = sophias[i];
    if (!sophia) return;
    sophia.mouth.getWorldPosition(sophiaHead).project(camera);
    const s = document.createElement("span");
    s.dataset.float = "heart";
    s.className = "type-body-lg";
    s.textContent = "♥";
    const spread = (Math.random() - 0.5) * 24;
    s.style.translate = `${(((sophiaHead.x + 1) / 2) * stage.clientWidth + spread).toFixed(1)}px ${(((1 - sophiaHead.y) / 2) * stage.clientHeight - 24).toFixed(1)}px`;
    s.addEventListener("animationend", () => s.remove());
    stage.append(s);
  };
  const react = (i: number) => {
    const h = moods[i];
    if (!h || reduce || h.want || h.purr > 0 || h.stretch > 0 || (sophiaPoses[i]?.leap ?? 0) > 0) return;
    const way = h.next++ % 3;
    h.glad = SOPHIA_HOP.glad;
    if (way === 0) {
      h.purr = SOPHIA_HOP.purr;
      h.glad += SOPHIA_HOP.purr;
      for (let n = 0; n < 4; n++) setTimeout(() => heart(i), n * 180);
    } else if (way === 1) h.want = true;
    else h.stretch = 1e-4;
  };
  const onClick = (e: MouseEvent) => {
    if (opened) return;
    const sophia = sophiaUnder(e);
    if (sophia >= 0) react(sophia);
    else onPick(under(e));
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse") canvas.toggleAttribute("data-hot", under(e) !== null || sophiaUnder(e) >= 0);
  };
  canvas.addEventListener("click", onClick);
  canvas.addEventListener("pointermove", onMove);

  // The app goes back to the Quarto: from wherever he is, he hops out of the door and up the doorsteps above him to the
  // roof, and leaps off it to the left, the page following him up.
  const onLeave = (e: Event) => {
    e.preventDefault();
    const { go, say, side } = (e as CustomEvent<Leave>).detail;
    const off = side === "left" ? -2.6 : 2.6; // off the screen, on the side of the way tapped
    if (bubble) {
      bubble.textContent = say;
      bubble.dataset.on = "";
    }
    if (reduce || gone) {
      go();
      return;
    }
    const here = cat.root.position.clone();
    party = 0;
    leg = 0;
    along = 0;
    settle = SETTLED; // done, or cut short: he is on his way out
    following = true;
    gone = go;
    // From the foot he walks off along the floor.
    if (finished) {
      walking = true;
      way.splice(0, way.length, here, new THREE.Vector3(off, here.y, here.z));
      return;
    }
    // His own doorstep first when he is in or by his house, then every one above him, the nearest first.
    const up = doorsteps.filter((d, c) => d.y > here.y + 0.05 || (c === mine && here.distanceTo(d) > 0.05));
    up.sort((a, b) => a.y - b.y);
    way.splice(0, way.length, here, ...up, new THREE.Vector3(0, roofY + 0.06, 0.1), new THREE.Vector3(off, roofY + 1.3, 0.4));
  };
  addEventListener(LEAVE_EVENT, onLeave);

  return {
    /** The spot that stands out: the one the person picked. */
    select(spot: string | null) {
      mark(spot);
      if (reduce) draw();
    },
    /** A lesson's book opens before the camera; null, or a spot with no book, shuts the open one. */
    open(spot: string | null) {
      openBook(spot);
      if (reduce) draw();
    },
    stop() {
      removeEventListener(LEAVE_EVENT, onLeave);
      cancelAnimationFrame(frame);
      observer.disconnect();
      scroller.removeEventListener("scroll", draw);
      for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) scroller.removeEventListener(type, letGo);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("pointermove", onMove);
      owned.forEach((o) => o.dispose());
      props.dispose();
      cat.dispose();
      for (const sophia of sophias) sophia.dispose();
      renderer.dispose();
      // dispose() keeps the canvas's WebGL context; the browser holds only a few at once.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

/** The element whose scroll moves `el`: the app's tabs scroll inside their own box, not the window. */
function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return document.documentElement;
}
