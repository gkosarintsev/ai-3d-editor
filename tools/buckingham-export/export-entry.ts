import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, CanvasElement, ImageData as NapiImageData } from '@napi-rs/canvas';

import { createPalaceTextures } from '../../docs/buckingham-palace-3d/src/palace/textures';
import { createPalaceMaterials } from '../../docs/buckingham-palace-3d/src/palace/materials';
import { buildPalaceStructure } from '../../docs/buckingham-palace-3d/src/palace/builders/palaceStructure';
import { buildForecourtAndMemorial } from '../../docs/buckingham-palace-3d/src/palace/builders/forecourtAndMemorial';
import { buildPalaceEnvironment } from '../../docs/buckingham-palace-3d/src/palace/builders/environment';
import { buildSceneColliders } from './colliders';

// Minimal DOM / browser shims for Three.js CanvasTexture + GLTFExporter in Node.
const g = globalThis as any;
g.document = {
  createElement(tag: string) {
    if (tag === 'canvas') return createCanvas(1, 1);
    throw new Error(`Unsupported element: ${tag}`);
  },
};
g.HTMLCanvasElement = CanvasElement;
g.ImageData = NapiImageData;
g.FileReader = class FileReaderShim {
  result: ArrayBuffer | string | null = null;
  onloadend: null | (() => void) = null;
  onerror: null | ((e: unknown) => void) = null;
  readAsArrayBuffer(blob: Blob) {
    blob.arrayBuffer().then(
      (buf) => {
        this.result = buf;
        this.onloadend?.();
      },
      (e) => this.onerror?.(e)
    );
  }
  readAsDataURL(blob: Blob) {
    blob.arrayBuffer().then(
      (buf) => {
        const mime = blob.type || 'application/octet-stream';
        this.result = `data:${mime};base64,${Buffer.from(buf).toString('base64')}`;
        this.onloadend?.();
      },
      (e) => this.onerror?.(e)
    );
  }
};

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const outDir = path.resolve(process.argv[2] || path.join(repoRoot, 'scenes', 'scene-002'));
const outGlb = path.join(outDir, 'scene.glb');
const outColliders = path.join(outDir, 'colliders.json');
const texDir = path.join(outDir, 'textures');

const TEXTURE_FILES: Record<string, string> = {
  portlandAlbedo: 'portland_albedo.png',
  portlandBump: 'portland_bump.png',
  rusticatedBump: 'rusticated_bump.png',
  slateAlbedo: 'slate_albedo.png',
  slateBump: 'slate_bump.png',
  gravelAlbedo: 'gravel_albedo.png',
  gravelBump: 'gravel_bump.png',
  mallAsphaltAlbedo: 'mall_asphalt_albedo.png',
  roadTarmacAlbedo: 'road_tarmac_albedo.png',
  flowerbedAlbedo: 'flowerbed_albedo.png',
  lawnAlbedo: 'lawn_albedo.png',
  royalStandardAlbedo: 'royal_standard_albedo.png',
  contactShadowAlpha: 'contact_shadow_alpha.png',
};

function countTypes(root: THREE.Object3D) {
  let meshes = 0;
  let instanced = 0;
  let triangles = 0;
  root.traverse((o: any) => {
    if (o.isMesh) meshes++;
    if (o.isInstancedMesh) instanced++;
    const geo = o.geometry as THREE.BufferGeometry | undefined;
    if (geo) {
      if (geo.index) triangles += geo.index.count / 3;
      else if (geo.attributes.position) triangles += geo.attributes.position.count / 3;
    }
  });
  return { meshes, instanced, triangles };
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(texDir, { recursive: true });

  const textures = createPalaceTextures(8);

  // napi-rs canvases expose a prototype `data` method; Three's GLTFExporter
  // mistakes that for DataTexture pixel data. Hide it so the canvas path is used.
  for (const value of Object.values(textures) as any[]) {
    if (value && value.isTexture && value.image) value.image.data = undefined;
  }

  // Save the generated procedural PBR texture set next to the GLB as PNGs.
  const textureManifest: Record<string, any> = {};
  for (const [key, file] of Object.entries(TEXTURE_FILES)) {
    const tex = (textures as any)[key] as THREE.Texture;
    const image = tex.image as any;
    if (!image || typeof image.toBuffer !== 'function') continue;
    fs.writeFileSync(path.join(texDir, file), image.toBuffer('image/png'));
    textureManifest[key] = {
      file: `./textures/${file}`,
      width: image.width,
      height: image.height,
      colorSpace: tex.colorSpace,
      repeat: [tex.repeat.x, tex.repeat.y],
    };
  }
  fs.writeFileSync(
    path.join(texDir, 'manifest.json'),
    JSON.stringify({ source: 'docs/buckingham-palace-3d/src/palace/textures.ts', textures: textureManifest }, null, 2) + '\n'
  );

  const materials = createPalaceMaterials(textures, false);
  materials.applyIterationMode(5);

  const structure = buildPalaceStructure(materials);
  const forecourt = buildForecourtAndMemorial(materials);
  const environment = buildPalaceEnvironment(materials);

  structure.root.name = 'BuckinghamPalace_Structure';
  forecourt.iter4Group.name = 'BuckinghamPalace_ForecourtMemorial';
  environment.baseGroundGroup.name = 'BuckinghamPalace_BaseGround';
  environment.iter5Group.name = 'BuckinghamPalace_GardensMall';

  const scene = new THREE.Scene();
  scene.name = 'BuckinghamPalace';
  scene.userData = {
    source: 'docs/buckingham-palace-3d',
    generator: 'tools/buckingham-export',
    iterations: [1, 2, 3, 4, 5],
    units: 'meters',
  };
  scene.add(
    environment.baseGroundGroup,
    structure.root,
    forecourt.iter4Group,
    environment.iter5Group
  );
  scene.updateMatrixWorld(true);

  const stats = countTypes(scene);
  console.log(
    `meshes=${stats.meshes} instanced=${stats.instanced} triangles=${Math.round(stats.triangles).toLocaleString()}`
  );

  const exporter = new GLTFExporter();
  const result: any = await new Promise((resolve, reject) => {
    exporter.parse(scene, resolve, reject, {
      binary: true,
      maxTextureSize: 1024,
      onlyVisible: true,
      copyright: 'Buckingham Palace 3D — procedural architectural model',
    });
  });
  const buf = Buffer.from(result as ArrayBuffer);
  fs.writeFileSync(outGlb, buf);
  console.log(`GLB: ${outGlb} (${(buf.length / 1024 / 1024).toFixed(2)} MiB)`);
  console.log(`Textures: ${Object.keys(textureManifest).length} -> ${texDir}`);

  // Walker collision data: palace architecture from the source pedestrian colliders
  // + obstacles extracted from the procedural scene graph.
  const colliderData = buildSceneColliders({ forecourt, environment, materials });
  fs.writeFileSync(outColliders, JSON.stringify(colliderData));
  const c = colliderData.colliders;
  console.log(
    `Colliders: walls=${c.walls.length} floors=${c.floors.length} ceilings=${c.ceilings.length} obstacles=${c.obstacles.length} -> ${outColliders} (${(fs.statSync(outColliders).size / 1024).toFixed(1)} KiB)`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
