// Real 3D devices, for frames with a --depth: each phone or tablet frame is drawn by three.js (MIT) as a device with
// true thickness (an iPhone 17 Pro is 8.75 mm deep on 71.9 mm wide; a tablet about 6 mm on 165 mm), built like one:
// black glass around the capture on its screen, and a matte body with a flat band around its sides. It is
// posed exactly where the frame's CSS puts it: flat, or tilted by its `transform` (perspective(…) rotateY(…)…). The
// DOM frame stays in place, hidden, so layout, bounds checks and callouts still see it; a canvas over the card draws
// the device. The body takes `--device-body`, white by default.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {depthOf} from './devices';

const roundedRect = (w: number, h: number, r: number) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
};

/** Depth as a share of the short side: an iPhone 17 Pro (8.75 mm on 71.9 mm), a tablet about 6 mm on 165 mm. */
const DEPTH = {phone: 8.75 / 71.9, tablet: 6.1 / 165};

/**
 * The frame's CSS transform, split into its perspective distance and its rotation. Read from the computed transform, so
 * it works however the theme wrote it (a layer, a variable, inline): perspective(d) followed by rotations leaves the
 * rotation in the top three rows and -1/d × m33 in m34.
 */
function pose(front: HTMLElement): {perspective: number; rotation: DOMMatrix} {
  const value = getComputedStyle(front).transform;
  const m = new DOMMatrix(value === 'none' ? undefined : value);
  const perspective = m.m34 ? -m.m33 / m.m34 : 1600;
  return {perspective, rotation: new DOMMatrix([m.m11, m.m12, m.m13, 0, m.m21, m.m22, m.m23, 0, m.m31, m.m32, m.m33, 0, 0, 0, 0, 1])};
}

/** The body's color: --device-body, else white. */
function bodyColor(front: HTMLElement): THREE.Color {
  const style = getComputedStyle(front);
  const own = style.getPropertyValue('--device-body').trim();
  const color = new THREE.Color();
  try { color.setStyle(own || '#f4f4f6', THREE.SRGBColorSpace); } catch { color.set(0xf4f4f6); }
  return color;
}

/** A CSS string value (`"models/phone.glb"`, `url(models/phone.glb)` or bare), without its quotes; '' when unset. */
const cssString = (value: string) => value.trim().replace(/^url\((.*)\)$/, '$1').replace(/^(["'])(.*)\1$/, '$2').trim();

/** Models load once per card, however many devices use them. */
const models = new Map<string, Promise<GLTF>>();
function loadModel(file: string): Promise<GLTF> {
  // Paths are relative to store-listing/, the page's parent folder.
  const url = new URL(file, new URL('../', location.href)).href;
  if (!models.has(url)) models.set(url, new GLTFLoader().loadAsync(url).catch(error => {
    throw new Error(`The device model ${file} didn't load (${error?.message || error}). It is a path in store-listing/, to a .glb or a .gltf with its files beside it.`);
  }));
  return models.get(url)!;
}

/**
 * A theme's own device, from `--device-model` (a .glb or .gltf in the app's store-listing/): its screen, the part whose
 * node or material is named in `--device-screen` (or has "screen" in its name), shows the capture, mapped straight across
 * its face, and the model is scaled and placed so that screen covers the frame's screen exactly. The model faces +z
 * with its top up (turned around if its screen faces the other way). Returns what to dispose.
 */
async function placeModel(device: THREE.Group, file: string, named: string, texture: THREE.Texture, sw: number, sh: number): Promise<() => void> {
  const gltf = await loadModel(file);
  const model = gltf.scene.clone(true);
  const pattern = named ? new RegExp(named.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : /screen/i;
  const screens: THREE.Mesh[] = [];
  model.traverse(node => {
    if (!(node as THREE.Mesh).isMesh) return;
    const mesh = node as THREE.Mesh, names = [mesh.name, mesh.parent?.name || '', ...[mesh.material].flat().map(m => (m as THREE.Material).name)];
    if (names.some(name => pattern.test(name))) screens.push(mesh);
  });
  if (!screens.length) throw new Error(`The device model ${file} has no part named like "${named || 'screen'}" for the capture. Name its screen with --device-screen: "…" (a node or material name).`);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3(), whole = new THREE.Box3().setFromObject(model);
  for (const mesh of screens) box.union(new THREE.Box3().setFromObject(mesh));
  // A model whose screen faces -z is turned around.
  if (box.getCenter(new THREE.Vector3()).z < whole.getCenter(new THREE.Vector3()).z) {
    model.rotateY(Math.PI);
    model.updateMatrixWorld(true);
    box.makeEmpty();
    for (const mesh of screens) box.union(new THREE.Box3().setFromObject(mesh));
  }
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  // The capture on the screen, mapped across its face (whatever the model's own texture coordinates).
  const owned: {dispose(): void}[] = [];
  const material = new THREE.MeshBasicMaterial({map: texture, toneMapped: false});
  owned.push(material);
  const point = new THREE.Vector3();
  for (const mesh of screens) {
    const geometry = mesh.geometry.clone(), position = geometry.attributes.position;
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      uv[i * 2] = (point.x - box.min.x) / size.x;
      uv[i * 2 + 1] = (point.y - box.min.y) / size.y;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.geometry = geometry;
    mesh.material = material;
    owned.push(geometry);
  }
  // Scale so the screen covers the frame's screen (the wider fit, so no capture shows past it), centred on it, its face
  // at the frame's plane.
  const scale = Math.max(sw / size.x, sh / size.y);
  const holder = new THREE.Group();
  holder.add(model);
  holder.scale.setScalar(scale);
  holder.position.set(-centre.x * scale, -centre.y * scale, -box.max.z * scale);
  device.add(holder);
  return () => { for (const item of owned) item.dispose(); };
}

/**
 * Draws `front` (a .device) as a 3D device `amount` times as thick as the real one, on a 2D canvas over `main`, disposing
 * its WebGL context immediately.
 */
export async function renderDevice(main: HTMLElement, front: HTMLElement, amount = 1): Promise<HTMLCanvasElement> {
  const style = getComputedStyle(front);
  const cardW = main.clientWidth, cardH = main.clientHeight;
  const W = front.offsetWidth, H = front.offsetHeight;
  const bezel = parseFloat(style.paddingLeft) || 0, radius = parseFloat(style.borderTopLeftRadius) || 0;
  const cx = front.offsetLeft + W / 2, cy = front.offsetTop + H / 2;
  const tablet = front.classList.contains('device-frame-tablet');
  const short = Math.min(W, H), thickness = (tablet ? DEPTH.tablet : DEPTH.phone) * amount;
  const {perspective, rotation} = pose(front);

  const glCanvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true});
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  let envRT: THREE.WebGLRenderTarget | null = null;
  let body: THREE.ExtrudeGeometry | null = null;
  let face: THREE.MeshStandardMaterial | null = null;
  let edge: THREE.MeshStandardMaterial | null = null;
  let screenGeo: THREE.ShapeGeometry | null = null;
  let screenMat: THREE.MeshBasicMaterial | null = null;
  let texture: THREE.Texture | null = null;
  let releaseModel: (() => void) | null = null;

  try {
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(cardW, cardH, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();
    // Soft studio light from the room, a key light from the upper left in front, so the face is bright and the edge
    // turning away a soft gray, with a fill from the right.
    envRT = pmrem.fromScene(room, .04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = .8;
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-1.4, 1.1, 1.3);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xffffff, .7);
    fill.position.set(1.5, .3, .6);
    scene.add(fill);

    // CSS perspective sits at the frame's centre, so the camera looks straight at it from `perspective` px away, and a
    // view offset moves that centre to where the frame is on the card. One unit is one CSS pixel.
    const camera = new THREE.PerspectiveCamera(2 * Math.atan(cardH / 2 / perspective) * 180 / Math.PI, cardW / cardH, 10, perspective * 4);
    camera.position.set(0, 0, perspective);
    camera.setViewOffset(cardW, cardH, cardW / 2 - cx, cardH / 2 - cy, cardW, cardH);

    const device = new THREE.Group();
    // CSS's y axis points down, three's up: conjugate the rotation by a y flip.
    const m = rotation;
    device.matrixAutoUpdate = false;
    device.matrix.set(m.m11, -m.m21, m.m31, 0, -m.m12, m.m22, -m.m32, 0, m.m13, -m.m23, m.m33, 0, 0, 0, 0, 1);
    scene.add(device);

    // The capture, for the screen.
    const img = front.querySelector<HTMLImageElement>('.screen img')!;
    texture = await new THREE.TextureLoader().loadAsync(img.currentSrc || img.src);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const sw = W - 2 * bezel, sh = H - 2 * bezel;

    const own = cssString(style.getPropertyValue('--device-model')).replace(/^none$/i, '');
    if (own) releaseModel = await placeModel(device, own, cssString(style.getPropertyValue('--device-screen')), texture, sw, sh);
    else {
      // The body: the frame's outline extruded backwards, its edge rounded by a bevel. Its front face is the CSS frame's
      // plane (z = 0), so the outline lands exactly where the frame's does.
      const depth = short * thickness, round = Math.min(depth * .12, short * .012);
      body = new THREE.ExtrudeGeometry(roundedRect(W - 2 * round, H - 2 * round, Math.max(1, radius - round)), {
        depth: Math.max(1, depth - 2 * round), bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelSegments: 16, curveSegments: 48,
      });
      body.translate(0, 0, -depth + round);
      // Built like a phone: black glass on the front (the bezel around the screen), and the body color around the sides,
      // matte, so it shades softly as the edge turns away from the light and nothing glares.
      const color = bodyColor(front);
      face = new THREE.MeshStandardMaterial({color: 0x0a0a0c, roughness: .45, metalness: 0});
      edge = new THREE.MeshStandardMaterial({color, roughness: .7, metalness: 0});
      const shell = new THREE.Mesh(body, [face, edge]);
      device.add(shell);

      // The screen: the capture on a rounded rectangle just in front of the face, unlit so it keeps its colors.
      const plane = (z: number) => {
        const shape = new THREE.ShapeGeometry(roundedRect(sw, sh, Math.max(1, radius - bezel)), 48);
        const uv = shape.attributes.uv, pos = shape.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / sw + .5, pos.getY(i) / sh + .5);
        shape.translate(0, 0, z);
        return shape;
      };
      screenGeo = plane(.6);
      screenMat = new THREE.MeshBasicMaterial({map: texture, toneMapped: false});
      device.add(new THREE.Mesh(screenGeo, screenMat));
    }

    renderer.render(scene, camera);

    // Copy to a plain 2D canvas and free the WebGL context so strips of cards never hit the browser's context cap.
    const output = document.createElement('canvas');
    output.className = 'device-3d';
    output.dataset.deviceCanvasIndex = front.dataset.deviceIndex;
    output.width = glCanvas.width;
    output.height = glCanvas.height;
    Object.assign(output.style, {position: 'absolute', left: '0', top: '0', width: `${cardW}px`, height: `${cardH}px`,
      zIndex: style.zIndex === 'auto' ? '2' : style.zIndex, pointerEvents: 'none'});
    output.getContext('2d')!.drawImage(glCanvas, 0, 0);
    main.append(output);
    front.style.visibility = 'hidden';
    return output;
  } finally {
    body?.dispose();
    face?.dispose();
    edge?.dispose();
    screenGeo?.dispose();
    screenMat?.dispose();
    texture?.dispose();
    releaseModel?.();
    envRT?.dispose();
    pmrem.dispose();
    room.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/** These frames as 3D devices, each as thick as its --depth says. Returns each frame's drawing. */
export async function renderDevices(main: HTMLElement, fronts: HTMLElement[]): Promise<Map<HTMLElement, HTMLCanvasElement>> {
  const drawn = new Map<HTMLElement, HTMLCanvasElement>();
  for (const front of fronts) drawn.set(front, await renderDevice(main, front, depthOf(front)));
  return drawn;
}
