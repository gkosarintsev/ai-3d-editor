# Buckingham Palace GLB exporter

Exports the procedural Three.js model from `docs/buckingham-palace-3d` to
`scenes/scene-002/scene.glb`, dumps the generated PBR textures as PNGs to
`scenes/scene-002/textures`, and writes walker collision data to
`scenes/scene-002/colliders.json`.

## Walker colliders

`colliders.ts` produces `colliders.json` for the viewer pedestrian mode
(`viewer.walk.colliders` in `scene.json`):

- `walls` / `floors` / `ceilings` — exact palace architecture colliders from
  `buildPedestrianColliders()` in `docs/buckingham-palace-3d/src/palace/pedestrian.ts`
  (façade walls with arches and portals, interior partitions and doorways, window
  glass, slabs, staircases, terraces, ground paving, forecourt fence spans).
- `obstacles` — oriented boxes extracted from the procedural forecourt/garden
  scene graph: fence plinths and rails, open gate leaves and closed side gates,
  gate piers, sentry boxes, guards, bollards, lamp posts, gatehouses, parked
  royal cars, bus, road cars, Victoria Memorial steps/pool/plinth/statues,
  topiary shrubs, tree trunks, perimeter garden walls, plus free-standing palace
  columns/posts (King's Portico, Bow colonnade, Screen Wing portals, veranda
  posts, King's Gallery portico).

The viewer `viewer/walk-collision.js` solver mirrors `stepPedestrian()` from the
source project (circle-vs-AABB/OBB sliding, step-up, support floors, ceiling
head-bonk, jump/gravity, bounds); player constants live in `colliders.json`.

Verification (ports the source pedestrian tests and adds object collision
scenarios):

```powershell
cd C:\Temp\005\tools\buckingham-export
npm run verify
```

See `docs/walker.md` for the viewer contract and conventions.

The exporter runs the original builders headlessly in Node. `@napi-rs/canvas`
provides the Canvas2D API used by `textures.ts`; a small `FileReader`/`document`
shim lets Three's `GLTFExporter` embed the canvas textures into the binary GLB.

```powershell
cd C:\Temp\005\tools\buckingham-export
npm install
npm run export
```

Optional output directory:

```powershell
npm run export -- C:\Temp\005\scenes\scene-002
```

After the GLB and textures are exported, build the Blender artifacts:

```powershell
cd C:\Temp\005
python .\scripts\generate_scene.py .\scenes\scene-002
python .\scripts\validate_scene.py .\scenes\scene-002
```

`scene.glb` is the canonical exported artifact. The Blender step imports it to
produce `scene.blend` and `render.png`; it does not re-export the GLB.
