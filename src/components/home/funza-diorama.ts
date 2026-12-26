import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

export type FunzaDiorama = {
  setScroll: (progress: number) => void;
  setPointer: (x: number, y: number) => void;
  resize: () => void;
  dispose: () => void;
};

type CameraKey = {
  t: number;
  position: THREE.Vector3;
  look: THREE.Vector3;
};

const FLOOR_Y = -0.89;
const DESK_UNDERSIDE_Y = -0.26;
const DESK_X = 0.65;
const DESK_WIDTH = 5.2;
const DESK_DEPTH = 2.8;
const DESK_Z = 0.05;
const GLOBE_FACING = -2.44;

const CAMERA_KEYS: CameraKey[] = [
  { t: 0, position: new THREE.Vector3(-0.18, 1.72, 6.45), look: new THREE.Vector3(1.05, 0.42, -0.1) },
  { t: 0.28, position: new THREE.Vector3(0.55, 1.85, 3.55), look: new THREE.Vector3(1.18, 0.28, 0.1) },
  { t: 0.55, position: new THREE.Vector3(-0.85, 1.72, 5.55), look: new THREE.Vector3(-0.35, 0.85, -0.45) },
  { t: 0.78, position: new THREE.Vector3(-0.05, 2.25, 6.15), look: new THREE.Vector3(0.25, 0.72, -0.45) },
  { t: 1, position: new THREE.Vector3(-0.2, 2.7, 6.55), look: new THREE.Vector3(0.2, 0.55, -0.35) },
];

function lerpKeys(progress: number) {
  const t = THREE.MathUtils.clamp(progress, 0, 1);
  let index = 0;
  while (index < CAMERA_KEYS.length - 2 && CAMERA_KEYS[index + 1].t < t) index += 1;
  const from = CAMERA_KEYS[index];
  const to = CAMERA_KEYS[index + 1];
  const span = Math.max(0.0001, to.t - from.t);
  const local = THREE.MathUtils.smoothstep((t - from.t) / span, 0, 1);
  return {
    position: from.position.clone().lerp(to.position, local),
    look: from.look.clone().lerp(to.look, local),
  };
}

function makeWoodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#1a120c";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i += 1) {
    ctx.strokeStyle = `rgba(${70 + (i % 40)}, ${42 + (i % 20)}, ${22}, ${0.08 + (i % 5) * 0.02})`;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y = (i / 90) * 512;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(140, y + 8, 320, y - 10, 512, y + 4);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.4, 1.6);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLightWoodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#d7b483";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i += 1) {
    ctx.strokeStyle = `rgba(${150 + (i % 30)}, ${110 + (i % 20)}, ${70}, ${0.08 + (i % 4) * 0.02})`;
    ctx.lineWidth = 1 + (i % 2);
    ctx.beginPath();
    const y = (i / 70) * 512;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + 6, 340, y - 8, 512, y + 3);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3.2, 2.2);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeCoverTexture(title: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 704;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#0b1f4d";
  ctx.fillRect(0, 0, 512, 704);
  ctx.strokeStyle = "#f5c542";
  ctx.lineWidth = 6;
  ctx.strokeRect(30, 30, 452, 644);
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 46, 420, 612);
  ctx.fillStyle = "#f5c542";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.translate(256, 330);
  ctx.scale(1, 1.7);
  ctx.font = "italic 700 82px Georgia, 'Times New Roman', serif";
  ctx.fillText(title, 0, 0, 410);
  ctx.restore();
  ctx.fillRect(166, 438, 180, 4);
  ctx.save();
  ctx.translate(256, 500);
  ctx.scale(1, 1.6);
  ctx.font = "600 30px Georgia, serif";
  ctx.fillText("FUNZA", 0, 0);
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makePageTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 704;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#f3ead8";
  ctx.fillRect(0, 0, 512, 704);
  ctx.fillStyle = "rgba(90, 70, 40, 0.18)";
  for (let y = 78; y < 640; y += 28) {
    ctx.fillRect(48, y, 416, 2);
  }
  ctx.strokeStyle = "rgba(29, 107, 255, 0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(360, 210, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(29, 107, 255, 0.18)";
  ctx.fillRect(48, 42, 180, 10);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createWritingSurface() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 704;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.center.set(0.5, 0.5);
  texture.rotation = Math.PI;
  return { canvas, ctx, texture };
}

function paintWriting(ctx: CanvasRenderingContext2D, progress: number) {
  ctx.fillStyle = "#f3ead8";
  ctx.fillRect(0, 0, 512, 704);
  ctx.fillStyle = "rgba(90, 70, 40, 0.16)";
  for (let y = 96; y < 640; y += 36) {
    ctx.fillRect(52, y, 408, 2);
  }

  const lines = [
    { text: "FUNZA", y: 276, size: 92 },
    { text: "comprendre", y: 358, size: 44 },
  ].map((line) => {
    ctx.font = `700 ${line.size}px Georgia, serif`;
    const width = ctx.measureText(line.text).width;
    return { ...line, x: (512 - width) / 2, width };
  });
  const total = lines.reduce((sum, line) => sum + line.width, 0);
  let remaining = THREE.MathUtils.clamp(progress, 0, 1) * total;
  let pen = { x: lines[0].x, y: lines[0].y };

  lines.forEach((line) => {
    ctx.font = `700 ${line.size}px Georgia, serif`;
    const take = Math.min(line.width, Math.max(0, remaining));
    if (take > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(line.x - 2, line.y - line.size, take + 4, line.size + 18);
      ctx.clip();
      ctx.fillStyle = "#06183f";
      ctx.fillText(line.text, line.x, line.y);
      ctx.restore();
      pen = { x: line.x + take, y: line.y };
    }
    remaining -= line.width;
  });

  return pen;
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const outer = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const inner = outer + Math.PI / 5;
    const ox = cx + Math.cos(outer) * radius;
    const oy = cy + Math.sin(outer) * radius;
    const ix = cx + Math.cos(inner) * radius * 0.4;
    const iy = cy + Math.sin(inner) * radius * 0.4;
    if (i === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fill();
}

function makeDrcFlagTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#007fff";
  ctx.fillRect(0, 0, 640, 480);
  ctx.save();
  ctx.translate(320, 240);
  ctx.rotate(-Math.atan2(480, 640));
  ctx.fillStyle = "#f7d618";
  ctx.fillRect(-520, -58, 1040, 116);
  ctx.fillStyle = "#ce1021";
  ctx.fillRect(-520, -34, 1040, 68);
  ctx.restore();
  ctx.fillStyle = "#f7d618";
  ctx.strokeStyle = "#c9a40f";
  ctx.lineWidth = 3;
  drawStar(ctx, 132, 118, 82);
  ctx.stroke();
  ctx.fillStyle = "#fff4b0";
  drawStar(ctx, 132, 118, 58);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const BOOK_COLORS = [0x5c3a24, 0x1e2f4d, 0x6b2d2d, 0x2c4636, 0xd8c7a4, 0x3d2a22, 0x8a6840, 0x243044, 0x4a3428, 0x6e5438, 0x2a2420, 0xcbb892];

type BookInstance = {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rz: number;
  ry: number;
  color: number;
};

function addLibraryBay(
  parent: THREE.Group,
  wood: THREE.Material,
  gold: THREE.Material,
  books: BookInstance[],
  x: number,
  z: number,
  width: number,
  height: number,
  rows: number,
  rotY = 0,
) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  parent.add(group);

  const depth = 0.5;
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.07), wood);
  back.position.set(0, height / 2, -depth / 2);
  back.receiveShadow = true;
  group.add(back);

  [-1, 1].forEach((side) => {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.09, height, depth), wood);
    stile.position.set(side * (width / 2), height / 2, 0);
    stile.castShadow = true;
    group.add(stile);
  });

  const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.06, depth + 0.04), wood);
  crown.position.set(0, height + 0.02, 0.01);
  group.add(crown);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.14, depth + 0.08), wood);
  plinth.position.set(0, 0.07, 0.01);
  group.add(plinth);

  for (let row = 0; row < rows; row += 1) {
    const y = 0.2 + row * ((height - 0.36) / rows);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.04, depth - 0.05), wood);
    plank.position.set(0, y, 0);
    plank.receiveShadow = true;
    group.add(plank);

    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.22, 0.01, 0.03),
      new THREE.MeshBasicMaterial({ color: 0xffd7a0, transparent: true, opacity: 0.42 }),
    );
    glow.position.set(0, y + 0.028, depth / 2 - 0.1);
    group.add(glow);

    const usable = width - 0.26;
    let cursor = -usable / 2;
    let index = 0;
    while (cursor < usable / 2 - 0.07) {
      const lean = index % 11 === 10;
      const stack = !lean && index % 13 === 12;
      if (stack) {
        for (let layer = 0; layer < 3; layer += 1) {
          const local = new THREE.Vector3(cursor + 0.12, y + 0.05 + layer * 0.035, 0.02);
          local.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
          books.push({
            x: x + local.x,
            y: local.y,
            z: z + local.z,
            sx: 0.24,
            sy: 0.03,
            sz: 0.18,
            rz: 0,
            ry: rotY,
            color: BOOK_COLORS[(index + row + layer) % BOOK_COLORS.length],
          });
        }
        cursor += 0.28;
        index += 1;
        continue;
      }

      const tomeWidth = lean ? 0.15 : 0.055 + ((index + row) % 4) * 0.016;
      const tomeHeight = 0.32 + ((index * 5 + row * 2) % 6) * 0.022;
      const local = new THREE.Vector3(cursor + tomeWidth / 2, y + 0.025 + tomeHeight / 2, 0.03);
      local.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      books.push({
        x: x + local.x,
        y: local.y,
        z: z + local.z,
        sx: tomeWidth,
        sy: tomeHeight,
        sz: 0.2,
        rz: lean ? -0.32 : 0,
        ry: rotY,
        color: BOOK_COLORS[(index + row * 3) % BOOK_COLORS.length],
      });
      cursor += tomeWidth + 0.01;
      index += 1;
    }
  }
}

function addSconce(parent: THREE.Group, gold: THREE.Material, x: number, y: number, z: number) {
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8), gold);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(x, y, z);
  parent.add(arm);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), gold);
  cup.position.set(x, y - 0.02, z + 0.1);
  parent.add(cup);
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
  );
  flame.position.set(x, y + 0.03, z + 0.1);
  parent.add(flame);
}

function buildLibrary(scene: THREE.Scene, wood: THREE.Material, gold: THREE.Material) {
  const library = new THREE.Group();
  library.position.y = FLOOR_Y;
  scene.add(library);

  const books: BookInstance[] = [];
  addLibraryBay(library, wood, gold, books, -3.55, -2.22, 1.85, 2.35, 5);
  addLibraryBay(library, wood, gold, books, -0.15, -2.38, 2.05, 2.45, 5);
  addLibraryBay(library, wood, gold, books, 2.05, -2.28, 2.15, 2.45, 5);
  addLibraryBay(library, wood, gold, books, 4.05, -2.18, 1.55, 2.35, 5);
  addLibraryBay(library, wood, gold, books, -4.7, -1.05, 1.45, 2.25, 5, 0.62);
  addLibraryBay(library, wood, gold, books, 4.85, -1.05, 1.45, 2.25, 5, -0.62);

  for (let i = 0; i < 42; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.15, 0.04), wood);
    slat.position.set(-4.3 + i * 0.21, 3.05, -2.48);
    library.add(slat);
  }

  const doorway = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 2.15, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.8 }),
  );
  doorway.position.set(-1.85, 1.15, -2.28);
  library.add(doorway);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.85 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0.1, 3.85, -0.4);
  library.add(ceiling);

  [-2.4, -0.6, 1.2, 3.0].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 2.4), wood);
    rail.position.set(x, 3.72, -0.6);
    library.add(rail);
    const spot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4efe6, emissive: 0xfff4dc, emissiveIntensity: 0.8 }),
    );
    spot.position.set(x, 3.64, -0.2);
    library.add(spot);
  });

  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 32),
    new THREE.MeshStandardMaterial({ color: 0x1c2744, roughness: 0.9 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-3.0, 0.01, 0.55);
  library.add(rug);

  const fabric = new THREE.MeshStandardMaterial({ color: 0x1a2748, roughness: 0.78, metalness: 0.04 });
  [-3.4, -2.55].forEach((x, index) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, 0.55);
    chair.rotation.y = index === 0 ? 0.45 : -0.4;
    library.add(chair);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.58), fabric);
    seat.position.y = 0.28;
    seat.castShadow = true;
    chair.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.16), fabric);
    back.position.set(0, 0.58, -0.24);
    chair.add(back);
    [-0.28, 0.28].forEach((side) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.5), fabric);
      arm.position.set(side, 0.42, 0);
      chair.add(arm);
    });
  });

  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 20), wood);
  table.position.set(-2.97, 0.38, 0.55);
  library.add(table);
  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.34, 12), wood);
  tableLeg.position.set(-2.97, 0.18, 0.55);
  library.add(tableLeg);

  const plant = new THREE.Group();
  plant.position.set(-4.0, 0, 0.15);
  library.add(plant);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.18, 0.38, 16),
    new THREE.MeshStandardMaterial({ color: 0xd9d3c8, roughness: 0.7 }),
  );
  pot.position.y = 0.19;
  plant.add(pot);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 0.7, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.8 }),
  );
  trunk.position.y = 0.7;
  plant.add(trunk);
  [
    [0, 1.15, 0, 0.28],
    [0.18, 1.28, 0.08, 0.22],
    [-0.16, 1.22, -0.06, 0.24],
    [0.08, 1.42, -0.1, 0.2],
    [-0.1, 1.38, 0.12, 0.18],
  ].forEach(([x, y, z, r]) => {
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.7 }),
    );
    leaf.position.set(x, y, z);
    leaf.scale.set(1, 0.7, 1);
    plant.add(leaf);
  });

  const dummy = new THREE.Object3D();
  const tomeMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.06 }),
    books.length,
  );
  tomeMesh.castShadow = true;
  tomeMesh.receiveShadow = true;
  const color = new THREE.Color();
  books.forEach((book, index) => {
    dummy.position.set(book.x, book.y, book.z);
    dummy.rotation.set(0, book.ry, book.rz);
    dummy.scale.set(book.sx, book.sy, book.sz);
    dummy.updateMatrix();
    tomeMesh.setMatrixAt(index, dummy.matrix);
    tomeMesh.setColorAt(index, color.setHex(book.color));
  });
  tomeMesh.instanceMatrix.needsUpdate = true;
  if (tomeMesh.instanceColor) tomeMesh.instanceColor.needsUpdate = true;
  library.add(tomeMesh);

  const warm = new THREE.PointLight(0xffd2a0, 2.8, 9, 1.6);
  warm.position.set(0.3, 2.5, -1.15);
  scene.add(warm);
  const leftWarm = new THREE.PointLight(0xffc98a, 1.8, 6, 1.7);
  leftWarm.position.set(-3.2, 2.1, -1.1);
  scene.add(leftWarm);
  const rightWarm = new THREE.PointLight(0xffc98a, 1.8, 6, 1.7);
  rightWarm.position.set(3.2, 2.1, -1.1);
  scene.add(rightWarm);
}

type LonLat = [number, number];

const CONTINENTS: LonLat[][] = [
  // Afrique
  [[-17, 15], [-17, 21], [-13, 27], [-9, 32], [-6, 35.8], [3, 37], [10, 37], [11, 33], [15, 32], [20, 31], [25, 31.5], [32, 31], [34, 27], [37, 22], [39, 16], [43, 12], [51, 11.5], [48, 5], [41, -2], [40, -10], [40, -15], [35, -22], [33, -26], [30, -31], [25, -34], [20, -35], [18, -32], [15, -27], [12, -18], [13, -12], [12, -5], [9, -1], [9, 4], [5, 6], [-2, 5], [-8, 4.5], [-13, 8], [-15, 11]],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -16]],
  // Europe
  [[-9, 37], [-9, 43], [-1, 46], [-4, 48], [2, 51], [5, 53], [8, 54], [8, 57], [5, 62], [10, 64], [15, 69], [25, 71], [30, 70], [40, 67], [42, 62], [30, 60], [28, 55], [22, 55], [14, 54], [13, 47], [18, 45], [20, 40], [24, 38], [26, 41], [29, 41], [27, 37], [23, 36], [18, 40], [16, 38], [13, 41], [8, 44], [3, 43], [-2, 37]],
  // Grande-Bretagne
  [[-6, 50], [2, 51], [0, 54], [-2, 57], [-5, 59], [-6, 56], [-3, 54], [-5, 52]],
  // Islande
  [[-24, 65], [-14, 64], [-14, 66], [-22, 66.5]],
  // Asie
  [[26, 41], [36, 36], [35, 32], [34, 28], [39, 21], [43, 13], [52, 16], [58, 22], [56, 26], [50, 30], [57, 26], [62, 25], [67, 24], [72, 21], [77, 8], [80, 13], [80, 16], [87, 22], [92, 22], [98, 16], [98, 8], [104, 1], [103, 10], [109, 12], [106, 20], [110, 21], [117, 23], [122, 30], [121, 37], [126, 39], [129, 35], [130, 42], [135, 44], [141, 52], [136, 54], [143, 59], [155, 59], [162, 60], [163, 57], [170, 60], [180, 65], [180, 70], [160, 70], [140, 73], [113, 74], [100, 78], [80, 73], [68, 72], [60, 69], [50, 68], [42, 66], [40, 67], [42, 62], [30, 60], [28, 55], [40, 48], [50, 45], [48, 40], [40, 41]],
  // Japon
  [[130, 31], [132, 34], [136, 35], [140, 36], [141, 41], [140, 42], [137, 38], [133, 35]],
  // Sumatra, Bornéo, Nouvelle-Guinée
  [[95, 5], [98, 4], [106, -6], [104, -6], [100, -2]],
  [[109, 1], [112, 3], [117, 7], [119, 1], [116, -4], [110, -3]],
  [[131, -1], [138, -2], [147, -6], [150, -10], [141, -9], [137, -5]],
  // Australie, Nouvelle-Zélande
  [[114, -22], [114, -34], [118, -35], [124, -33], [131, -31], [138, -35], [141, -38], [147, -38], [150, -37], [153, -31], [153, -25], [146, -19], [142, -11], [136, -12], [136, -15], [130, -12], [125, -14], [122, -18]],
  [[172, -35], [178, -38], [174, -41], [168, -46], [171, -44]],
  // Amérique du Nord
  [[-168, 66], [-162, 70], [-140, 70], [-128, 70], [-110, 68], [-95, 72], [-82, 68], [-80, 63], [-94, 59], [-90, 56], [-82, 52], [-78, 58], [-70, 60], [-64, 60], [-56, 52], [-60, 47], [-66, 44], [-70, 42], [-74, 40], [-76, 35], [-80, 32], [-81, 25], [-83, 29], [-89, 30], [-94, 29], [-97, 26], [-97, 21], [-91, 19], [-87, 21], [-88, 16], [-83, 15], [-83, 10], [-79, 9], [-80, 7], [-85, 10], [-92, 14], [-96, 16], [-105, 20], [-110, 24], [-112, 30], [-115, 30], [-110, 23], [-117, 32], [-121, 35], [-124, 40], [-124, 46], [-123, 49], [-130, 55], [-138, 59], [-150, 61], [-158, 58], [-165, 60], [-162, 63]],
  // Groenland
  [[-55, 60], [-43, 60], [-22, 70], [-20, 77], [-30, 83], [-55, 82], [-68, 77], [-58, 75], [-52, 69]],
  // Amérique du Sud
  [[-80, 9], [-75, 11], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-44, -2], [-35, -5], [-35, -9], [-39, -15], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-62, -39], [-65, -42], [-66, -47], [-69, -51], [-68, -55], [-72, -53], [-74, -46], [-73, -37], [-71, -30], [-70, -18], [-76, -14], [-81, -6], [-80, -1], [-78, 2], [-77, 7]],
  // Antarctique
  [[-180, -70], [-120, -73], [-60, -64], [-30, -77], [0, -70], [60, -67], [120, -66], [180, -70], [180, -90], [-180, -90]],
];

const DRC_OUTLINE: LonLat[] = [[12.2, -6], [13, -4.6], [16, -3.5], [18, 3.5], [19, 5], [24, 5], [27.5, 5], [31, 2], [29.5, -1], [29, -4.5], [30.5, -8], [28.5, -9], [29, -13], [27, -12], [23, -11], [22, -13], [20, -7], [16, -7]];

function makeGlobeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { width, height } = canvas;
  const toXY = ([lon, lat]: LonLat): [number, number] => [((lon + 180) / 360) * width, ((90 - lat) / 180) * height];
  const trace = (shape: LonLat[]) => {
    ctx.beginPath();
    shape.forEach((point, index) => {
      const [x, y] = toXY(point);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };

  const ocean = ctx.createLinearGradient(0, 0, 0, height);
  ocean.addColorStop(0, "#14508f");
  ocean.addColorStop(0.5, "#2a7cc7");
  ocean.addColorStop(1, "#14508f");
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 30) {
    const [x] = toXY([lon, 0]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = toXY([0, lat]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.lineJoin = "round";
  CONTINENTS.forEach((shape) => {
    trace(shape);
    ctx.fillStyle = "#4f9d5d";
    ctx.fill();
    ctx.strokeStyle = "#e9dcb4";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  trace(DRC_OUTLINE);
  ctx.fillStyle = "#f5c542";
  ctx.fill();
  ctx.strokeStyle = "#8a5a00";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function mountFunzaDiorama(
  canvas: HTMLCanvasElement,
  options: { reducedMotion: boolean },
): FunzaDiorama {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0xcbb89a, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xd8c4a4, 0.018);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.copy(CAMERA_KEYS[0].position);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.4, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const woodMap = makeWoodTexture();
  const lightWoodMap = makeLightWoodTexture();
  const pageMap = makePageTexture();
  const globeMap = makeGlobeTexture();
  const flagMap = makeDrcFlagTexture();
  const writing = createWritingSurface();
  if (writing.ctx) paintWriting(writing.ctx, 0);

  const wood = new THREE.MeshStandardMaterial({
    color: 0x3a2416,
    map: woodMap ?? undefined,
    roughness: 0.62,
    metalness: 0.08,
  });
  const walnut = new THREE.MeshStandardMaterial({
    color: 0xf0d2a4,
    map: lightWoodMap ?? undefined,
    roughness: 0.5,
    metalness: 0.03,
  });
  const navy = new THREE.MeshStandardMaterial({
    color: 0x0b1f4d,
    roughness: 0.38,
    metalness: 0.22,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    roughness: 0.28,
    metalness: 0.82,
    emissive: 0x6a4a08,
    emissiveIntensity: 0.08,
  });
  const page = new THREE.MeshStandardMaterial({
    color: 0xe4d3b4,
    map: pageMap ?? undefined,
    roughness: 0.86,
    metalness: 0.02,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x07101f,
    roughness: 0.28,
    metalness: 0.48,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe6d3b4,
    roughness: 0.86,
    metalness: 0.02,
  });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 72), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  scene.add(floor);

  const woodFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshStandardMaterial({
      color: 0xf3d7ad,
      map: lightWoodMap ?? undefined,
      roughness: 0.46,
      metalness: 0.03,
    }),
  );
  woodFloor.rotation.x = -Math.PI / 2;
  woodFloor.position.set(0.2, FLOOR_Y + 0.005, -0.4);
  woodFloor.receiveShadow = true;
  scene.add(woodFloor);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), wallMat);
  wall.position.set(0.4, 2.4, -2.62);
  wall.receiveShadow = true;
  scene.add(wall);

  const paneling = new THREE.Mesh(new THREE.BoxGeometry(10.2, 3.7, 0.08), walnut);
  paneling.position.set(0.15, FLOOR_Y + 1.85, -2.56);
  paneling.receiveShadow = true;
  scene.add(paneling);

  const flagStand = new THREE.Group();
  const flagLift = -0.15 - FLOOR_Y;
  flagStand.position.set(3.65, FLOOR_Y + 0.03, -0.78);
  flagStand.rotation.y = -0.18;
  scene.add(flagStand);
  const flagBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.06, 16), gold);
  flagStand.add(flagBase);
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.52 + flagLift, 10), gold);
  flagPole.position.y = (1.52 + flagLift) / 2;
  flagStand.add(flagPole);
  const flagFinial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), gold);
  flagFinial.position.y = 1.55 + flagLift;
  flagStand.add(flagFinial);
  const flagGeometry = new THREE.PlaneGeometry(1.28, 0.86, 24, 14);
  const flagCloth = new THREE.Mesh(
    flagGeometry,
    new THREE.MeshBasicMaterial({
      map: flagMap ?? undefined,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  flagCloth.position.set(0.66, 1.12 + flagLift, 0.02);
  flagStand.add(flagCloth);
  const flagRest = Float32Array.from(flagGeometry.attributes.position.array);
  const flagLight = new THREE.PointLight(0xffffff, 2.8, 5, 1.5);
  flagLight.position.set(3.75, 1.28, 0.15);
  scene.add(flagLight);

  buildLibrary(scene, walnut, gold);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(DESK_WIDTH, 0.12, DESK_DEPTH), wood);
  desk.position.set(DESK_X, -0.2, DESK_Z);
  desk.castShadow = true;
  desk.receiveShadow = true;
  scene.add(desk);

  const deskEdge = new THREE.Mesh(new THREE.BoxGeometry(DESK_WIDTH + 0.02, 0.03, DESK_DEPTH + 0.02), gold);
  deskEdge.position.set(DESK_X, -0.13, DESK_Z);
  scene.add(deskEdge);

  const legHeight = DESK_UNDERSIDE_Y - FLOOR_Y;
  const legX = DESK_WIDTH / 2 - 0.2;
  const legZ = DESK_DEPTH / 2 - 0.2;
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, legHeight, 0.14), wood);
      leg.position.set(DESK_X + sx * legX, FLOOR_Y + legHeight / 2, DESK_Z + sz * legZ);
      leg.castShadow = true;
      leg.receiveShadow = true;
      scene.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.17), gold);
      foot.position.set(DESK_X + sx * legX, FLOOR_Y + 0.015, DESK_Z + sz * legZ);
      scene.add(foot);
    });
  });
  [
    { w: legX * 2, d: 0.05, x: DESK_X, z: DESK_Z + legZ },
    { w: legX * 2, d: 0.05, x: DESK_X, z: DESK_Z - legZ },
    { w: 0.05, d: legZ * 2, x: DESK_X + legX, z: DESK_Z },
    { w: 0.05, d: legZ * 2, x: DESK_X - legX, z: DESK_Z },
  ].forEach(({ w, d, x, z }) => {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), wood);
    apron.position.set(x, DESK_UNDERSIDE_Y - 0.08, z);
    apron.castShadow = true;
    scene.add(apron);
  });

  const book = new THREE.Group();
  book.position.set(1.05, 0.02, 0.2);
  book.rotation.y = -0.08;
  book.scale.setScalar(0.88);
  scene.add(book);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 1.92), navy);
  spine.position.y = 0.08;
  spine.castShadow = true;
  book.add(spine);

  const leftHalf = new THREE.Group();
  leftHalf.position.set(-0.06, 0.08, 0);
  leftHalf.rotation.z = -0.4;
  book.add(leftHalf);
  const rightHalf = new THREE.Group();
  rightHalf.position.set(0.06, 0.08, 0);
  rightHalf.rotation.z = 0.4;
  book.add(rightHalf);

  const leftCover = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 1.9), navy);
  leftCover.position.set(-0.71, -0.02, 0);
  leftCover.castShadow = true;
  leftHalf.add(leftCover);
  const rightCover = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 1.9), navy);
  rightCover.position.set(0.71, -0.02, 0);
  rightCover.castShadow = true;
  rightHalf.add(rightCover);

  const leftPages = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 1.78), page);
  leftPages.position.set(-0.68, 0.04, 0);
  leftPages.castShadow = true;
  leftHalf.add(leftPages);
  const writeMat = new THREE.MeshBasicMaterial({
    map: writing.texture,
    side: THREE.DoubleSide,
  });
  const rightPages = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 1.78), page);
  rightPages.position.set(0.68, 0.04, 0);
  rightPages.castShadow = true;
  rightHalf.add(rightPages);

  const writePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.62), writeMat);
  writePlane.rotation.x = -Math.PI / 2;
  writePlane.rotation.z = Math.PI / 2;
  writePlane.position.set(0.68, 0.084, 0);
  rightHalf.add(writePlane);

  const leftGold = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.012, 1.92), gold);
  leftGold.position.set(-0.71, -0.05, 0);
  leftHalf.add(leftGold);
  const rightGold = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.012, 1.92), gold);
  rightGold.position.set(0.71, -0.05, 0);
  rightHalf.add(rightGold);

  const bookmark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.72), gold);
  bookmark.position.set(0.18, 0.16, 0.42);
  bookmark.rotation.z = 0.08;
  book.add(bookmark);

  const stack = new THREE.Group();
  stack.position.set(-0.68, -0.08, 0.72);
  scene.add(stack);
  const stackColors = [0x1d6bff, 0x0c7c8c, 0x0b1f4d];
  const coverMap = makeCoverTexture("APPRENDRE");
  stackColors.forEach((color, index) => {
    const volume = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.09, 0.98),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.12 }),
    );
    volume.position.set(index * 0.03, index * 0.1, index * -0.02);
    volume.rotation.y = -0.18 + index * 0.05;
    volume.castShadow = true;
    stack.add(volume);
    if (index === stackColors.length - 1) {
      const cover = new THREE.Mesh(
        new THREE.PlaneGeometry(0.7, 0.96),
        new THREE.MeshStandardMaterial({
          map: coverMap ?? undefined,
          roughness: 0.4,
          metalness: 0.1,
          emissive: 0xffffff,
          emissiveIntensity: 0.06,
        }),
      );
      cover.rotation.x = -Math.PI / 2;
      cover.position.y = 0.0455;
      volume.add(cover);
    }
  });

  const globe = new THREE.Group();
  globe.position.set(2.95, -0.1, 0.7);
  globe.scale.setScalar(1.3);
  scene.add(globe);
  const globeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.06, 20), gold);
  globe.add(globeStand);
  const globeArc = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.015, 8, 32, Math.PI), gold);
  globeArc.rotation.y = Math.PI / 2;
  globeArc.position.y = 0.28;
  globe.add(globeArc);
  const globeSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 32, 24),
    new THREE.MeshStandardMaterial({
      map: globeMap ?? undefined,
      roughness: 0.45,
      metalness: 0.12,
    }),
  );
  globeSphere.position.y = 0.3;
  globeSphere.rotation.y = GLOBE_FACING;
  globeSphere.castShadow = true;
  globe.add(globeSphere);

  const bic = new THREE.Group();
  rightHalf.add(bic);
  const bicTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.018, 0.07, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9dee8, metalness: 0.7, roughness: 0.25 }),
  );
  bicTip.rotation.x = Math.PI;
  bicTip.position.y = 0.035;
  bic.add(bicTip);
  const bicBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.02, 0.62, 12),
    new THREE.MeshStandardMaterial({
      color: 0xc5dcff,
      transparent: true,
      opacity: 0.92,
      roughness: 0.16,
      metalness: 0.08,
    }),
  );
  bicBarrel.position.y = 0.38;
  bic.add(bicBarrel);
  const bicInk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35 }),
  );
  bicInk.position.y = 0.34;
  bic.add(bicInk);
  const bicCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.16, 12),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.15 }),
  );
  bicCap.position.y = 0.74;
  bic.add(bicCap);
  bic.rotation.z = -0.72;
  bic.rotation.x = 0.28;
  bic.scale.setScalar(1.28);
  bic.position.set(0.72, 0.11, 0.08);

  const lamp = new THREE.Group();
  lamp.position.set(1.92, -0.12, -0.62);
  scene.add(lamp);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.06, 24), gold);
  lampBase.castShadow = true;
  lamp.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.92, 12), gold);
  lampStem.position.y = 0.48;
  lamp.add(lampStem);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 10), gold);
  lampArm.rotation.z = Math.PI / 2.4;
  lampArm.position.set(-0.22, 0.9, 0.08);
  lamp.add(lampArm);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.26, 24, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      roughness: 0.35,
      metalness: 0.55,
      side: THREE.DoubleSide,
      emissive: 0xf5c542,
      emissiveIntensity: 0.16,
    }),
  );
  shade.position.set(-0.46, 0.86, 0.12);
  shade.rotation.z = 0.55;
  lamp.add(shade);

  const shaft = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 2.4, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shaft.position.set(1.15, 0.55, -0.15);
  shaft.rotation.z = 0.35;
  scene.add(shaft);

  const pages: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i += 1) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), page);
    sheet.position.set(1.15 + i * 0.16, 1.05 + (i % 3) * 0.06, -0.85 + (i % 2) * 0.18);
    sheet.rotation.set(-0.4 + i * 0.08, 0.3 - i * 0.1, 0.2);
    pages.push(sheet);
    scene.add(sheet);
  }

  const orbColors = [0x1d6bff, 0xf5c542, 0x0c7c8c, 0xffffff];
  const orbs = orbColors.map((color, index) => {
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.11, 1),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.5,
        roughness: 0.2,
        metalness: 0.35,
      }),
    );
    orb.userData.phase = index * 1.4;
    scene.add(orb);
    return orb;
  });

  const particleCount = options.reducedMotion ? 90 : 520;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i += 1) {
    particlePositions[i * 3] = (Math.random() - 0.5) * 10;
    particlePositions[i * 3 + 1] = Math.random() * 4.4;
    particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 8;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
  const particles = new THREE.Points(
    particleGeometry,
    new THREE.PointsMaterial({
      color: 0xf5c542,
      size: 0.02,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    }),
  );
  scene.add(particles);

  scene.add(new THREE.AmbientLight(0xfff1dc, 0.55));
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xc4a06a, 0.7));

  const key = new THREE.SpotLight(0xffe2b0, 12, 16, 0.5, 0.42, 1.1);
  key.position.set(1.55, 3.5, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.target.position.set(1.15, 0, 0);
  scene.add(key);
  scene.add(key.target);

  const lampLight = new THREE.PointLight(0xffd27a, 3, 6, 1.6);
  lampLight.position.set(1.48, 0.78, -0.42);
  scene.add(lampLight);

  const windowLight = new THREE.PointLight(0xfff1dc, 2.4, 8, 1.6);
  windowLight.position.set(-1.85, 2.4, -1.2);
  scene.add(windowLight);

  const fill = new THREE.PointLight(0x1d6bff, 2.2, 8, 1.8);
  fill.position.set(-2.2, 1.4, 1.8);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xf5c542, 0.5);
  rim.position.set(-2, 2.4, -3);
  scene.add(rim);

  let scroll = 0;
  let pointerX = 0;
  let pointerY = 0;
  let smoothScroll = 0;
  let smoothX = 0;
  let smoothY = 0;
  let frame = 0;
  let running = true;
  let lastWrite = -1;
  const clock = new THREE.Clock();
  const look = new THREE.Vector3();

  const resize = () => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const mobile = width < 768;
    camera.aspect = width / Math.max(1, height);
    camera.fov = mobile ? 48 : 38;
    camera.updateProjectionMatrix();
    const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.3 : 1.75);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    bloom.setSize(width, height);
    bloom.strength = mobile ? 0.11 : 0.18;
  };

  const tick = () => {
    if (!running) return;
    frame = window.requestAnimationFrame(tick);
    const elapsed = clock.getElapsedTime();

    smoothScroll += (scroll - smoothScroll) * 0.055;
    smoothX += (pointerX - smoothX) * 0.05;
    smoothY += (pointerY - smoothY) * 0.05;

    const shot = lerpKeys(smoothScroll);
    const mobile = camera.aspect < 0.85;
    camera.position.set(
      shot.position.x + smoothX * (mobile ? 0.16 : 0.4),
      shot.position.y + (mobile ? 0.12 : 0) - smoothY * 0.16,
      shot.position.z + (mobile ? 1.45 : 0),
    );
    look.copy(shot.look);
    look.x += smoothX * 0.12 + (mobile ? 0.74 : 0);
    look.y += -smoothY * 0.08 - (mobile ? 0.42 : 0);
    camera.lookAt(look);

    const cycle = options.reducedMotion ? 1 : (elapsed % 9) / 9;
    const writeProgress = options.reducedMotion
      ? 1
      : cycle < 0.72
        ? cycle / 0.72
        : cycle < 0.88
          ? 1
          : 1 - (cycle - 0.88) / 0.12;
    if (writing.ctx && Math.abs(writeProgress - lastWrite) > 0.008) {
      const pen = paintWriting(writing.ctx, writeProgress);
      writing.texture.needsUpdate = true;
      lastWrite = writeProgress;
      const u = pen.x / 512;
      const v = pen.y / 704;
      bic.position.set(0.68 + (v - 0.5) * 1.62, 0.11, (0.5 - u) * 1.22);
    }
    bic.visible = writeProgress > 0.02 || options.reducedMotion;
    bic.position.y = 0.11 + (options.reducedMotion ? 0 : Math.sin(elapsed * 14) * 0.005);
    writePlane.visible = true;

    if (!options.reducedMotion) {
      book.position.y = 0.02 + Math.sin(elapsed * 0.8) * 0.022;
      book.rotation.y = -0.08 + Math.sin(elapsed * 0.25) * 0.025;
      leftHalf.rotation.z = -0.4;
      rightHalf.rotation.z = 0.4;
      globeSphere.rotation.y = GLOBE_FACING + Math.sin(elapsed * 0.2) * 0.6;
      pages.forEach((sheet, index) => {
        sheet.position.y = 1.05 + (index % 3) * 0.06 + Math.sin(elapsed * 0.9 + index) * 0.04;
        sheet.rotation.z = 0.2 + Math.sin(elapsed * 0.6 + index) * 0.12;
      });
      orbs.forEach((orb, index) => {
        const radius = 1.2 + smoothScroll * 0.6;
        const angle = elapsed * 0.35 + orb.userData.phase;
        orb.position.set(1.05 + Math.cos(angle) * radius, 1.42 + Math.sin(elapsed + index) * 0.12, Math.sin(angle) * radius * 0.55);
        orb.rotation.y += 0.02;
        orb.visible = smoothScroll > 0.16;
      });
      const positions = particleGeometry.getAttribute("position");
      for (let i = 0; i < particleCount; i += 1) {
        const y = positions.getY(i) + 0.0026;
        positions.setY(i, y > 4.4 ? 0 : y);
      }
      positions.needsUpdate = true;
      lampLight.intensity = 2.85 + Math.sin(elapsed * 7) * 0.14;
      shaft.material.opacity = 0.055 + Math.sin(elapsed * 1.4) * 0.015;
      const flagPositions = flagGeometry.attributes.position;
      for (let i = 0; i < flagPositions.count; i += 1) {
        const x = flagRest[i * 3];
        const y = flagRest[i * 3 + 1];
        const hoist = (x + 0.64) / 1.28;
        const wave = Math.sin(x * 7.2 + elapsed * 5.4) * 0.08 * hoist + Math.sin(y * 6 + elapsed * 3.6) * 0.03 * hoist;
        flagPositions.setZ(i, wave);
      }
      flagPositions.needsUpdate = true;
      flagGeometry.computeVertexNormals();
    } else {
      leftHalf.rotation.z = -0.4;
      rightHalf.rotation.z = 0.4;
      writePlane.visible = true;
      if (writing.ctx) {
        paintWriting(writing.ctx, 1);
        writing.texture.needsUpdate = true;
      }
      bic.position.set(1.12, 0.11, 0.02);
      orbs.forEach((orb) => {
        orb.visible = true;
      });
    }

    composer.render();
  };

  const onVisibility = () => {
    if (document.hidden) {
      running = false;
      window.cancelAnimationFrame(frame);
    } else if (!running) {
      running = true;
      clock.getDelta();
      tick();
    }
  };

  resize();
  tick();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);

  return {
    setScroll(progress) {
      scroll = THREE.MathUtils.clamp(progress, 0, 1);
    },
    setPointer(x, y) {
      pointerX = THREE.MathUtils.clamp(x, -1, 1);
      pointerY = THREE.MathUtils.clamp(y, -1, 1);
    },
    resize,
    dispose() {
      running = false;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else if (material) material.dispose();
      });
      woodMap?.dispose();
      lightWoodMap?.dispose();
      pageMap?.dispose();
      globeMap?.dispose();
      flagMap?.dispose();
      coverMap?.dispose();
      writing.texture.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
