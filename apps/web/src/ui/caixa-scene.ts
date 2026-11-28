import type { CaixaContents } from "@arandu/contracts";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { tokenColor, tokenValue } from "@/landing/stage/palette";

export type CaixaTier = "caixa_comum" | "caixa_media" | "caixa_premium";

/** Each tier's model in caixas.glb (blender/props/build.py), and its box's width there in metres (CAIXAS). */
const MODEL: Record<CaixaTier, { name: string; width: number }> = {
  caixa_comum: { name: "CaixaComum", width: 0.15 },
  caixa_media: { name: "CaixaMedia", width: 0.18 },
  caixa_premium: { name: "CaixaPremium", width: 0.21 },
};
/** The top of the box's body under its lid, in box widths (build.py caixa). */
const RIM = 0.78 * 0.8;

let model: Promise<GLTF> | undefined;
const load = () => (model ??= new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("/draco/")).loadAsync("/models/caixas.glb"));

/** A prop turned to show itself best: the book its pages, not only its cover. */
const POSE: Record<string, readonly [number, number, number]> = { BookThick: [0.35, 0.95, -0.2] };
/** What comes out of an open caixa, in this order: the prop each prize is and how many, when the caixa held it. */
const PRIZES: readonly (readonly [string, (c: CaixaContents) => number])[] = [
  ["Fish", (c) => c.peixinhos],
  ["Paw", (c) => c.currency],
  ["Heart", (c) => c.vidas],
  ["BookThick", (c) => c.sabedoria],
  ["Marcador", (c) => (c.marcador ? 1 : 0)],
  ["PlantPot", (c) => (c.roomItem ? 1 : 0)],
];

// The timeline, in seconds. On arrival it drops in and lands with a bounce. Opened, it shakes harder and harder
// (BUILD), then bursts: a flash, the lid flies off, a beam of light rises from it. Each prize then rises up the beam to
// the middle, big, with how many (RISE, then HOLD), and flies to its place in the row above (MOVE) as the next comes.
const DROP = 0.45;
const IDLE_SHAKE = 0.45;
const IDLE_EVERY = 2.2;
const BUILD = 0.75;
const FIRST = 0.35;
const RISE = 0.45;
const HOLD = 0.6;
const MOVE = 0.4;
const STEP = 1.05;
const LID_FLIGHT = 0.7;

/** Where things stand, in box widths: the middle a prize is shown in, its size there, and the row the prizes end in. */
const STAGE = new THREE.Vector3(0, 1.45, 0.7);
const BIG = 0.78;
const ROW = 2.0;
/** Once all are out, the row comes down to rest just over the open box, and how long that takes. */
const RESTED = 1.25;
const REST = 0.5;
const SMALL = 0.3;
const SPARKS = 140;
const GRAVITY = -2.6;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (u: number) => 1 - (1 - u) ** 3;
const easeInOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const easeBack = (u: number) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
/** A bounce that dies out: the squash of a landing or a burst. */
const ring = (s: number, rate: number, freq: number) => (s < 0 ? 0 : Math.exp(-s * rate) * Math.cos(s * freq));

/** A soft round glow and a four-pointed star, drawn once on canvases in the tokens' colours. */
function canvasTexture(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 128, h = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) draw(g, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const radial = (g: CanvasRenderingContext2D, r: number, inner: string) => {
  const gradient = g.createRadialGradient(r, r, 0, r, r, r);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, "transparent");
  return gradient;
};

/**
 * The beam: an open cone of light, brightest at its foot and fading up, soft at its edges as a shaft of light is, with
 * faint streaks running up it.
 */
const BEAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vFacing;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
    gl_Position = projectionMatrix * view;
  }
`;
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying float vFacing;
  void main() {
    float rise = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.06, vUv.y);
    float streak = 0.75 + 0.25 * sin(vUv.x * 50.0 + uTime * 0.7) * sin(vUv.y * 9.0 - uTime * 4.0);
    gl_FragColor = vec4(uColor, pow(vFacing, 2.2) * rise * streak * uOpacity);
  }
`;
/** The flash: white from the middle of the canvas, gone before its edges, for a blink. */
const FLASH_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const FLASH_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vAt;
  void main() { gl_FragColor = vec4(uColor, uOpacity * (1.0 - smoothstep(0.0, 0.95, length(vAt)))); }
`;

type Prize = { holder: THREE.Group; label: THREE.Sprite; slot: number; size: number; start: number; burst: boolean };

/**
 * A caixa in its own canvas, from caixas.glb, filling `host`: it drops in, then shakes now and then; a tap on it calls
 * onTap. open(contents, onShown) plays its opening (see the timeline above) and then calls onShown. With reduced motion
 * it stands still and opens at once onto its prizes. stop() frees the GPU and takes the canvas away.
 */
export async function runCaixa(host: HTMLElement, tier: CaixaTier, onReady: () => void, onTap: () => void) {
  const gltf = await load();
  const canvas = host.appendChild(document.createElement("canvas"));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  // A room's reflections for the gold and the gems, under the same neutral light as the cat.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.5;
  scene.add(new THREE.HemisphereLight(tokenColor("cream-100"), tokenColor("ink-900"), 0.9));
  const key = new THREE.DirectionalLight(tokenColor("cream-50"), 1.4);
  key.position.set(1.2, 2, 2);
  scene.add(key);

  // The box, a box width across whatever its tier, its base at the origin, its front to the camera.
  const { name, width } = MODEL[tier];
  const source = gltf.scene.getObjectByName(name);
  if (!source) throw new Error(`caixas.glb has no ${name}`);
  const caixa = source.clone();
  caixa.position.set(0, 0, 0);
  caixa.scale.setScalar(1 / width);
  const root = new THREE.Group();
  root.add(caixa);
  scene.add(root);
  const lid = caixa.getObjectByName(`${name}Lid`);
  const lidY = lid?.position.y ?? 0;
  const lidZ = lid?.position.z ?? 0;
  // Its dark inside glows once it bursts: its own copy of the material, so no other caixa lights up.
  const inside: THREE.MeshStandardMaterial[] = [];
  caixa.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.name === "CaixaInside") {
      o.material = o.material.clone();
      o.material.emissive = tokenColor("amber-300");
      o.material.emissiveIntensity = 0;
      inside.push(o.material);
    }
  });

  const gold = tokenColor("amber-300");
  const white = tokenColor("cream-50");
  const lamp = new THREE.PointLight(gold, 0, 4);
  lamp.position.set(0, RIM + 0.3, 0.5);
  scene.add(lamp);

  const additive = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true } as const;
  const glowMap = canvasTexture((g, w) => {
    g.fillStyle = radial(g, w / 2, tokenValue("cream-50"));
    g.fillRect(0, 0, w, w);
  });
  const starMap = canvasTexture((g, w) => {
    const r = w / 2;
    g.fillStyle = radial(g, r * 0.45, tokenValue("cream-50"));
    g.fillRect(0, 0, w, w);
    g.fillStyle = tokenValue("cream-50");
    g.beginPath();
    g.ellipse(r, r, r * 0.07, r * 0.95, 0, 0, Math.PI * 2);
    g.ellipse(r, r, r * 0.95, r * 0.07, 0, 0, Math.PI * 2);
    g.fill();
  });

  // The light out of the open box: a glow at its mouth, and two beams, a wide gold one round a narrow white core.
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: gold, opacity: 0, ...additive }));
  glow.position.set(0, RIM + 0.05, 0.1);
  const beamGeometry = new THREE.CylinderGeometry(0.62, 0.34, 2.8, 48, 1, true).translate(0, 1.4, 0);
  const beamMaterial = (color: THREE.Color) =>
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uOpacity: { value: 0 }, uTime: { value: 0 } },
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      side: THREE.DoubleSide,
      ...additive,
    });
  const beam = new THREE.Mesh(beamGeometry, beamMaterial(gold));
  const core = new THREE.Mesh(beamGeometry, beamMaterial(white));
  core.scale.set(0.45, 1, 0.45);
  const beams = new THREE.Group();
  beams.add(beam, core);
  beams.position.y = RIM - 0.04;
  beams.visible = false;
  // The shock wave on the floor: dust when it lands, light when it bursts.
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: white, opacity: 0, side: THREE.DoubleSide, ...additive }));
  wave.rotation.x = -Math.PI / 2;
  wave.position.y = 0.01;
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms: { uColor: { value: white }, uOpacity: { value: 0 } }, vertexShader: FLASH_VERTEX, fragmentShader: FLASH_FRAGMENT, depthTest: false, ...additive }),
  );
  flash.frustumCulled = false;
  flash.renderOrder = 10;
  scene.add(glow, beams, wave, flash);

  // The sparks: one pool, moved in place every frame; each fades by its colour, as they add up to light. A burst
  // spark flies out and falls; a twinkle drifts up round the light and the prizes.
  const at = new Float32Array(SPARKS * 3);
  const speed = new Float32Array(SPARKS * 3);
  const shade = new Float32Array(SPARKS * 3);
  const tint = new Float32Array(SPARKS * 3);
  const life = new Float32Array(SPARKS);
  const span = new Float32Array(SPARKS);
  const falls = new Uint8Array(SPARKS);
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  sparkGeometry.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ map: starMap, size: 0.15, vertexColors: true, ...additive }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  const tints = [white, gold, tokenColor("amber-400")];
  let nextSpark = 0;
  const spark = (i: number, burst: boolean, x: number, y: number, z: number, power: number) => {
    const j = i * 3;
    const c = tints[i % tints.length]!;
    tint[j] = c.r;
    tint[j + 1] = c.g;
    tint[j + 2] = c.b;
    falls[i] = burst ? 1 : 0;
    if (burst) {
      const a = Math.random() * Math.PI * 2;
      const out = power * (0.4 + Math.random() * 0.6);
      at[j] = x;
      at[j + 1] = y;
      at[j + 2] = z;
      speed[j] = Math.cos(a) * out * 1.3;
      speed[j + 1] = power * 0.8 + Math.abs(Math.sin(a)) * out * 1.6;
      speed[j + 2] = Math.sin(a) * out * 0.6;
      span[i] = 0.7 + Math.random() * 0.7;
    } else {
      at[j] = (Math.random() - 0.5) * 1.2;
      at[j + 1] = RIM + Math.random() * 1.8;
      at[j + 2] = (Math.random() - 0.5) * 0.6;
      speed[j] = 0;
      speed[j + 1] = 0.2 + Math.random() * 0.25;
      speed[j + 2] = 0;
      span[i] = 0.5 + Math.random() * 0.9;
    }
    life[i] = span[i]!;
  };
  const burstAt = (count: number, x: number, y: number, z: number, power: number) => {
    for (let k = 0; k < count; k++) {
      spark(nextSpark, true, x, y, z, power);
      nextSpark = (nextSpark + 1) % SPARKS;
    }
  };

  // Framed on the box low, the prize shown in the middle and the row above, the box seen a little from above.
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  // Room left round all of it, the box's front edge and the row's top, so nothing touches the canvas's edges.
  const aim = new THREE.Vector3(0, 1.05, 0);
  const eye = new THREE.Vector3(0, aim.y + 0.9, 5);
  camera.position.copy(eye);
  camera.lookAt(aim);
  const resize = () => {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  let prizes: Prize[] = [];
  const labels: THREE.SpriteMaterial[] = [];
  let openedAt = -1;
  let restAt = Infinity;
  let doneAt = Infinity;
  let shown: (() => void) | null = null;
  let burst = false;
  let landed = reduce;
  let waveAt = -9;

  const onPointer = () => {
    if (openedAt < 0) onTap();
  };
  host.addEventListener("pointerdown", onPointer);

  const start = performance.now();
  let last = start;
  let frame = 0;
  let ready = false;

  const draw = () => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const t = (now - start) / 1000;
    // Reduced motion skips straight to the end of the opening.
    const since = openedAt < 0 ? -1 : reduce ? 99 : t - openedAt;
    const burstSince = since - BUILD;

    // The arrival: a drop from above and a squashing bounce on landing, with dust.
    const fall = reduce ? 1 : clamp(t / DROP);
    root.position.y = 3 * (1 - fall * fall);
    if (!landed && fall === 1) {
      landed = true;
      waveAt = t;
    }
    let squash = reduce ? 0 : 0.16 * ring(t - DROP, 7, 24);
    let shake = 0;
    if (since < 0) {
      const phase = (t - DROP) % IDLE_EVERY;
      if (!reduce && t > DROP + 1 && phase < IDLE_SHAKE) shake = 0.08 * (1 - phase / IDLE_SHAKE);
    } else if (burstSince < 0) {
      // Building up: harder and harder, squashing down as if holding its breath.
      const u = since / BUILD;
      shake = 0.03 + 0.12 * u * u;
      squash = 0.1 * u;
    } else squash = -0.14 * ring(burstSince, 6, 22);
    root.rotation.z = shake * Math.sin(t * 46);
    root.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);

    // The burst: the lid flies up and away spinning, the light comes on with a flash, the camera takes the blow.
    if (burstSince >= 0 && !burst) {
      burst = true;
      waveAt = t;
      beams.visible = true;
      if (!reduce) burstAt(70, 0, RIM + 0.1, 0.1, 2.2);
    }
    const flight = clamp(burstSince / LID_FLIGHT);
    if (lid) {
      lid.visible = flight < 1;
      lid.position.y = lidY + width * 3.6 * easeOut(flight);
      lid.position.z = lidZ - width * 0.8 * flight;
      lid.rotation.x = -4.5 * flight;
    }
    const lit = clamp(burstSince / 0.2);
    const flare = lit * (1 + 1.8 * Math.exp(-Math.max(0, burstSince) * 3.5));
    const breathe = 1 + 0.06 * Math.sin(t * 2.6);
    lamp.intensity = (burstSince < 0 && since >= 0 ? 0.6 * (since / BUILD) : 2.2 * flare) * breathe;
    for (const m of inside) m.emissiveIntensity = 2.5 * lit;
    glow.material.opacity = 0.7 * lit;
    glow.scale.setScalar(1.3 * flare * breathe);
    beams.scale.set(1, easeOut(clamp(burstSince / 0.3)), 1);
    beam.material.uniforms.uOpacity!.value = 0.55 * flare * breathe;
    core.material.uniforms.uOpacity!.value = 0.75 * flare * breathe;
    beam.material.uniforms.uTime!.value = t;
    core.material.uniforms.uTime!.value = t;
    flash.material.uniforms.uOpacity!.value = reduce || burstSince < 0 ? 0 : 0.85 * Math.exp(-burstSince * 9);
    const blow = burstSince < 0 ? 0 : Math.exp(-burstSince * 5);
    camera.fov = 30 - (since >= 0 && burstSince < 0 ? 1.5 * (since / BUILD) : 1.5 + 3 * blow) * (since >= 0 ? 1 : 0);
    camera.position.set(eye.x + 0.05 * blow * Math.sin(t * 70), eye.y + 0.04 * blow * Math.cos(t * 63), eye.z);
    camera.updateProjectionMatrix();

    const w = (t - waveAt) / 0.6;
    wave.material.opacity = w >= 0 && w < 1 ? (burst ? 0.7 : 0.35) * (1 - w) : 0;
    wave.scale.setScalar(0.35 + (burst ? 0.75 : 0.55) * easeOut(clamp(w)));

    // Each prize rises up the beam to the middle, spinning, big, with how many; then it flies to its place in the row.
    for (let i = 0; i < prizes.length; i++) {
      const prize = prizes[i]!;
      const s = since - prize.start;
      const up = clamp(s / RISE);
      const away = clamp((s - RISE - HOLD) / MOVE);
      const e = easeOut(up);
      const m = easeInOut(away);
      prize.holder.visible = s >= 0;
      const sx = STAGE.x * e;
      const sy = RIM + (STAGE.y - RIM) * e;
      const sz = STAGE.z * e;
      const floating = away === 1 ? 0.035 * Math.sin(t * 2.2 + i) : 0;
      const row = ROW + (RESTED - ROW) * easeInOut(clamp((since - restAt) / REST));
      prize.holder.position.set(sx + (prize.slot - sx) * m, sy + (row - sy) * m + floating, sz * (1 - m));
      prize.holder.scale.setScalar(prize.size * (BIG * Math.max(0.05, easeBack(up)) * (1 - m) + SMALL * m));
      prize.holder.rotation.y = (1 - e) * Math.PI * 3 + 0.35 * Math.sin(t * 1.6 + i);
      if (up === 1 && !prize.burst) {
        prize.burst = true;
        if (!reduce) burstAt(26, STAGE.x, STAGE.y, STAGE.z, 1.3);
      }
      const label = prize.label.material;
      label.opacity = reduce ? 0 : clamp((up - 0.6) / 0.4) * (1 - clamp(away * 3));
      prize.label.position.set(STAGE.x, STAGE.y - BIG * 0.6, STAGE.z + 0.1);
    }

    if (burst && !reduce) {
      for (let i = 0; i < SPARKS; i++) {
        const j = i * 3;
        life[i] = life[i]! - dt;
        if (life[i]! <= 0) spark(i, false, 0, 0, 0, 0);
        if (falls[i]) speed[j + 1] = speed[j + 1]! + GRAVITY * dt;
        at[j] = at[j]! + speed[j]! * dt;
        at[j + 1] = at[j + 1]! + speed[j + 1]! * dt;
        at[j + 2] = at[j + 2]! + speed[j + 2]! * dt;
        const fade = Math.sin(Math.PI * clamp(life[i]! / span[i]!));
        shade[j] = tint[j]! * fade;
        shade[j + 1] = tint[j + 1]! * fade;
        shade[j + 2] = tint[j + 2]! * fade;
      }
      sparkGeometry.attributes.position!.needsUpdate = true;
      sparkGeometry.attributes.color!.needsUpdate = true;
    }

    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady();
    }
    if (shown && since >= doneAt) {
      const done = shown;
      shown = null;
      done();
    }
    if (!reduce || shown) frame = requestAnimationFrame(draw);
  };
  draw();

  return {
    open(contents: CaixaContents, onShown: () => void) {
      if (openedAt >= 0) return;
      const held = PRIZES.filter(([, count]) => count(contents) > 0);
      const gap = Math.min(0.5, 2.1 / Math.max(1, held.length));
      const font = tokenValue("font-display");
      prizes = held.map(([prop, count], i) => {
        const node = gltf.scene.getObjectByName(prop)?.clone() ?? new THREE.Group();
        node.position.set(0, 0, 0);
        node.rotation.set(...(POSE[prop] ?? [0, 0, 0]));
        // Turned about its own middle, one unit across at most: BIG and SMALL size it.
        const box = new THREE.Box3().setFromObject(node);
        node.position.sub(box.getCenter(new THREE.Vector3()));
        const largest = Math.max(...box.getSize(new THREE.Vector3()).toArray(), 1e-3);
        const holder = new THREE.Group();
        holder.add(node);
        holder.visible = false;
        // How many, under it while it is shown: the display face, light on a dark edge.
        const map = canvasTexture(
          (g, w, h) => {
            g.font = `800 ${h * 0.7}px ${font}`;
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.lineJoin = "round";
            g.lineWidth = h * 0.14;
            g.strokeStyle = tokenValue("ink-950");
            g.fillStyle = tokenValue("cream-50");
            g.strokeText(`+${count(contents)}`, w / 2, h / 2);
            g.fillText(`+${count(contents)}`, w / 2, h / 2);
          },
          256,
          96,
        );
        const material = new THREE.SpriteMaterial({ map, opacity: 0, transparent: true, depthWrite: false });
        labels.push(material);
        const label = new THREE.Sprite(material);
        label.scale.set(0.8, 0.3, 1);
        label.renderOrder = 5;
        scene.add(holder, label);
        const slot = (i - (held.length - 1) / 2) * gap;
        return { holder, label, slot, size: Math.min(1, (gap * 0.85) / SMALL) / largest, start: BUILD + FIRST + i * STEP, burst: false };
      });
      openedAt = (performance.now() - start) / 1000;
      restAt = reduce ? 0 : BUILD + FIRST + Math.max(0, held.length - 1) * STEP + RISE + HOLD + MOVE;
      doneAt = reduce ? 0 : restAt + REST;
      shown = onShown;
      if (reduce) draw();
    },
    stop() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointerdown", onPointer);
      for (const m of inside) m.dispose();
      for (const m of labels) {
        m.map?.dispose();
        m.dispose();
      }
      glowMap.dispose();
      starMap.dispose();
      glow.material.dispose();
      beamGeometry.dispose();
      beam.material.dispose();
      core.material.dispose();
      wave.geometry.dispose();
      wave.material.dispose();
      flash.geometry.dispose();
      flash.material.dispose();
      sparks.material.dispose();
      sparkGeometry.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      // dispose() keeps the canvas's WebGL context; the browser holds only a few at once.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
