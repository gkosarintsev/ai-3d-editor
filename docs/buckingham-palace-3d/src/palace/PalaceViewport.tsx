import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  IterationLevel,
  LIGHTING_CONFIGS,
  LightingMode,
  isLayerEnabled,
} from './architecture';
import { createPalaceTextures } from './textures';
import { createPalaceMaterials } from './materials';
import { buildPalaceStructure } from './builders/palaceStructure';
import { buildForecourtAndMemorial } from './builders/forecourtAndMemorial';
import { buildPalaceEnvironment } from './builders/environment';
import {
  PLAYER_EYE_HEIGHT,
  PedestrianColliders,
  PedestrianState,
  buildPedestrianColliders,
  createInitialPedestrianState,
  stepPedestrian,
  teleportPedestrianToFloor,
} from './pedestrian';

export type ViewMode = 'orbit' | 'pedestrian';

interface PalaceViewportProps {
  iteration: IterationLevel;
  cameraPreset: CameraPresetId;
  lightingMode: LightingMode;
  wireframe: boolean;
  viewMode: ViewMode;
  floorRequest: { index: number; nonce: number } | null;
  onFloorChange: (floorIndex: number) => void;
  onViewModeChange: (mode: ViewMode) => void;
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export function PalaceViewport({
  iteration,
  cameraPreset,
  lightingMode,
  wireframe,
  viewMode,
  floorRequest,
  onFloorChange,
  onViewModeChange,
}: PalaceViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const propsRef = useRef({
    iteration,
    cameraPreset,
    lightingMode,
    wireframe,
    viewMode,
    onFloorChange,
    onViewModeChange,
  });
  propsRef.current = {
    iteration,
    cameraPreset,
    lightingMode,
    wireframe,
    viewMode,
    onFloorChange,
    onViewModeChange,
  };

  const syncSceneRef = useRef<{
    applyIteration: (lvl: IterationLevel) => void;
    applyLighting: (mode: LightingMode) => void;
    applyCameraPreset: (id: CameraPresetId) => void;
    applyWireframe: (enabled: boolean) => void;
    applyViewMode: (mode: ViewMode) => void;
    teleportToFloor: (floorIndex: number) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LIGHTING_CONFIGS.daylight.exposure;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'palace-canvas');

    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initLightCfg = LIGHTING_CONFIGS[propsRef.current.lightingMode];
    scene.background = new THREE.Color(initLightCfg.skyHorizonColor);
    scene.fog = new THREE.FogExp2(initLightCfg.fogColor, initLightCfg.fogDensity);

    // Mandatory Studio Environment Map via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.45;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Procedural Gradient Sky Dome (matches horizon fog cleanly)
    const skyUniforms = {
      topColor: { value: new THREE.Color(initLightCfg.skyTopColor) },
      bottomColor: { value: new THREE.Color(initLightCfg.skyHorizonColor) },
    };
    const skyGeo = new THREE.SphereGeometry(520, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          float t = pow(max(h, 0.0), 0.55);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // Camera & OrbitControls
    const initialPreset =
      CAMERA_PRESETS.find((p) => p.id === propsRef.current.cameraPreset) || CAMERA_PRESETS[0];
    const camera = new THREE.PerspectiveCamera(initialPreset.fov, width / height, 1.2, 950);
    camera.position.set(...initialPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.488;
    controls.minDistance = 14;
    controls.maxDistance = 300;
    controls.update();

    // Lighting Rig: Warm Directional Key Light + Cool Sky/Ground Hemisphere Fill + Rim Light
    const sunLight = new THREE.DirectionalLight(initLightCfg.sunColor, initLightCfg.sunIntensity);
    sunLight.position.set(...initLightCfg.sunPosition);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 420;
    sunLight.shadow.camera.left = -165;
    sunLight.shadow.camera.right = 165;
    sunLight.shadow.camera.top = 165;
    sunLight.shadow.camera.bottom = -165;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    sunLight.target.position.set(-12, 8, -24);
    scene.add(sunLight, sunLight.target);

    const hemiLight = new THREE.HemisphereLight(
      initLightCfg.hemiSkyColor,
      initLightCfg.hemiGroundColor,
      initLightCfg.hemiIntensity * 0.65
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xcfe0f5, 0.32);
    rimLight.position.set(-70, 48, -140);
    scene.add(rimLight);

    // Soft interior architectural bounce light active only in FPS Pedestrian mode
    const pedestrianLight = new THREE.PointLight(0xfff1d6, 0, 56, 0.55);
    scene.add(pedestrianLight);

    // Build Procedural Textures, PBR Materials, and Buckingham Palace Architectural Iterations
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createPalaceTextures(maxAniso);
    const materials = createPalaceMaterials(textures, isSoftwareGl);

    const structure = buildPalaceStructure(materials);
    const forecourt = buildForecourtAndMemorial(materials);
    const environment = buildPalaceEnvironment(materials);

    scene.add(
      environment.baseGroundGroup,
      structure.root,
      forecourt.iter4Group,
      environment.iter5Group
    );

    // Pedestrian FPS State & Colliders
    const colliders: PedestrianColliders = buildPedestrianColliders();
    let pedState: PedestrianState = createInitialPedestrianState();
    let lastReportedFloor = pedState.currentFloorIndex;
    const keysDown = new Set<string>();
    let dragLooking = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    // Camera Transition State (Orbit Mode)
    let camTransitionActive = false;
    let camTransitionElapsed = 0;
    const camTransitionDuration = isSoftwareGl ? 0.55 : 0.95;
    const startPos = new THREE.Vector3();
    const startLook = new THREE.Vector3();
    let startFov = initialPreset.fov;
    let targetFov = initialPreset.fov;
    let arcPeakBoost = 0;
    _targetPos.set(...initialPreset.position);
    _targetLook.set(...initialPreset.target);

    const cancelTransition = () => {
      camTransitionActive = false;
    };
    controls.addEventListener('start', cancelTransition);

    const applyIteration = (lvl: IterationLevel) => {
      structure.iter1Group.visible = isLayerEnabled(lvl, 1);
      structure.iter2Group.visible = isLayerEnabled(lvl, 2);
      structure.iter3Group.visible = isLayerEnabled(lvl, 3);
      forecourt.iter4Group.visible = isLayerEnabled(lvl, 4);
      environment.iter5Group.visible = isLayerEnabled(lvl, 5);
      materials.applyIterationMode(lvl);
      renderer.render(scene, camera);
    };

    const applyLighting = (mode: LightingMode) => {
      const cfg = LIGHTING_CONFIGS[mode];
      sunLight.color.set(cfg.sunColor);
      sunLight.intensity = cfg.sunIntensity * 0.75;
      sunLight.position.set(...cfg.sunPosition);
      hemiLight.color.set(cfg.hemiSkyColor);
      hemiLight.groundColor.set(cfg.hemiGroundColor);
      hemiLight.intensity = cfg.hemiIntensity * 0.62;
      rimLight.intensity = mode === 'dusk' ? 0.14 : 0.32;
      scene.environmentIntensity = mode === 'dusk' ? 0.14 : mode === 'golden' ? 0.36 : 0.45;
      skyUniforms.topColor.value.set(cfg.skyTopColor);
      skyUniforms.bottomColor.value.set(cfg.skyHorizonColor);
      (scene.background as THREE.Color).set(cfg.skyHorizonColor);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(cfg.fogColor);
        scene.fog.density = cfg.fogDensity;
      }
      renderer.toneMappingExposure = cfg.exposure * 0.92;
      materials.applyLightingMode(mode);
      renderer.render(scene, camera);
    };

    const applyCameraPreset = (id: CameraPresetId) => {
      if (propsRef.current.viewMode === 'pedestrian') return;
      const preset = CAMERA_PRESETS.find((p) => p.id === id);
      if (!preset) return;
      startPos.copy(camera.position);
      startLook.copy(controls.target);
      startFov = camera.fov;
      _targetPos.set(...preset.position);
      _targetLook.set(...preset.target);
      targetFov = preset.fov;
      const crossesPalace =
        (startPos.z > -10 && _targetPos.z < -85) ||
        (startPos.z < -85 && _targetPos.z > -10);
      arcPeakBoost = crossesPalace && startPos.y < 100 && _targetPos.y < 100 ? 52 : 8;
      camTransitionElapsed = 0;
      camTransitionActive = true;
    };

    const applyWireframe = (enabled: boolean) => {
      materials.setWireframe(enabled);
      renderer.render(scene, camera);
    };

    let lastPosAttr = '';
    const syncPedestrianCamera = () => {
      camera.position.set(pedState.x, pedState.y + PLAYER_EYE_HEIGHT, pedState.z);
      camera.rotation.set(pedState.pitch, pedState.yaw, 0, 'YXZ');
      pedestrianLight.position.set(pedState.x, pedState.y + PLAYER_EYE_HEIGHT + 0.5, pedState.z);
      const nextAttr = `${pedState.x.toFixed(1)},${pedState.y.toFixed(2)},${pedState.z.toFixed(1)}`;
      if (nextAttr !== lastPosAttr) {
        lastPosAttr = nextAttr;
        renderer.domElement.dataset.playerPos = nextAttr;
      }
    };

    const teleportToFloor = (floorIdx: number) => {
      pedState = teleportPedestrianToFloor(pedState, floorIdx, colliders);
      if (pedState.currentFloorIndex !== lastReportedFloor) {
        lastReportedFloor = pedState.currentFloorIndex;
        propsRef.current.onFloorChange(pedState.currentFloorIndex);
      }
      if (propsRef.current.viewMode === 'pedestrian') {
        syncPedestrianCamera();
        renderer.render(scene, camera);
      }
    };

    const applyViewMode = (mode: ViewMode) => {
      if (mode === 'pedestrian') {
        camTransitionActive = false;
        controls.enabled = false;
        camera.near = 0.28;
        camera.fov = 62;
        camera.updateProjectionMatrix();
        pedestrianLight.intensity = 3.2;
        syncPedestrianCamera();
        propsRef.current.onFloorChange(pedState.currentFloorIndex);
        renderer.render(scene, camera);
      } else {
        if (document.pointerLockElement === renderer.domElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore pointer lock exit errors in restricted frames
          }
        }
        dragLooking = false;
        keysDown.clear();
        pedestrianLight.intensity = 0;
        camera.rotation.order = 'XYZ';
        camera.near = 1.2;
        const preset =
          CAMERA_PRESETS.find((p) => p.id === propsRef.current.cameraPreset) || CAMERA_PRESETS[0];
        camera.fov = preset.fov;
        camera.position.set(...preset.position);
        controls.target.set(...preset.target);
        camera.updateProjectionMatrix();
        controls.enabled = true;
        controls.update();
        renderer.render(scene, camera);
      }
    };

    syncSceneRef.current = {
      applyIteration,
      applyLighting,
      applyCameraPreset,
      applyWireframe,
      applyViewMode,
      teleportToFloor,
    };

    // Apply initial props
    applyIteration(propsRef.current.iteration);
    applyLighting(propsRef.current.lightingMode);
    applyWireframe(propsRef.current.wireframe);
    if (propsRef.current.viewMode === 'pedestrian') {
      applyViewMode('pedestrian');
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // FPS Input Event Listeners (Pointer Lock + Drag-Look Fallback + WASD/Arrows/Space/Shift/E/Q)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyV') {
        propsRef.current.onViewModeChange(
          propsRef.current.viewMode === 'pedestrian' ? 'orbit' : 'pedestrian'
        );
        return;
      }
      if (propsRef.current.viewMode !== 'pedestrian') return;

      if (e.code === 'Tab') {
        e.preventDefault();
        propsRef.current.onViewModeChange('orbit');
        return;
      }
      if (e.code === 'Escape' && document.pointerLockElement !== renderer.domElement) {
        propsRef.current.onViewModeChange('orbit');
        return;
      }
      if (e.code === 'KeyE' || e.code === 'PageUp') {
        e.preventDefault();
        teleportToFloor(pedState.currentFloorIndex + 1);
        return;
      }
      if (e.code === 'KeyQ' || e.code === 'PageDown') {
        e.preventDefault();
        teleportToFloor(pedState.currentFloorIndex - 1);
        return;
      }
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      keysDown.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const onBlur = () => {
      keysDown.clear();
      dragLooking = false;
    };

    const onCanvasMouseDown = (e: MouseEvent) => {
      if (propsRef.current.viewMode !== 'pedestrian') return;
      if (e.button === 0) {
        dragLooking = true;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        if (document.pointerLockElement !== renderer.domElement) {
          try {
            const p = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | void;
            if (p && typeof (p as Promise<void>).catch === 'function') {
              (p as Promise<void>).catch(() => {});
            }
          } catch {
            // Pointer lock may be blocked in sandboxed iframes; drag-look remains active
          }
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (propsRef.current.viewMode !== 'pedestrian') return;
      let dx = 0;
      let dy = 0;
      if (document.pointerLockElement === renderer.domElement) {
        dx = e.movementX;
        dy = e.movementY;
        if (Math.abs(dx) > 160 || Math.abs(dy) > 160) return;
      } else if (dragLooking) {
        dx = e.clientX - lastMouseX;
        dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      } else {
        return;
      }
      const sensitivity = 0.0024;
      pedState = {
        ...pedState,
        yaw: pedState.yaw - dx * sensitivity,
        pitch: Math.max(-1.42, Math.min(1.42, pedState.pitch - dy * sensitivity)),
      };
    };

    const onMouseUp = () => {
      dragLooking = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    renderer.domElement.addEventListener('mousedown', onCanvasMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Paced Animation Loop
    const startMs = performance.now();
    let lastMs = startMs;
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastMs) / 1000, 0.3);
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;

      if (structure.iter3Group.visible) {
        structure.updateFlag(elapsed);
      }
      if (forecourt.iter4Group.visible) {
        forecourt.updateFountains(elapsed);
      }

      if (propsRef.current.viewMode === 'pedestrian') {
        const fwd =
          (keysDown.has('KeyW') || keysDown.has('ArrowUp') ? 1 : 0) -
          (keysDown.has('KeyS') || keysDown.has('ArrowDown') ? 1 : 0);
        const strafe =
          (keysDown.has('KeyD') || keysDown.has('ArrowRight') ? 1 : 0) -
          (keysDown.has('KeyA') || keysDown.has('ArrowLeft') ? 1 : 0);
        const sprint = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
        const jump = keysDown.has('Space');

        pedState = stepPedestrian(
          pedState,
          { forward: fwd, strafe, sprint, jump },
          Math.max(dt, 0.016),
          colliders
        );
        if (pedState.currentFloorIndex !== lastReportedFloor) {
          lastReportedFloor = pedState.currentFloorIndex;
          propsRef.current.onFloorChange(pedState.currentFloorIndex);
        }
        syncPedestrianCamera();
      } else {
        if (camTransitionActive) {
          camTransitionElapsed += dt;
          const u = Math.min(camTransitionElapsed / camTransitionDuration, 1);
          const eased = 1 - Math.pow(1 - u, 3);
          camera.position.lerpVectors(startPos, _targetPos, eased);
          camera.position.y += Math.sin(u * Math.PI) * arcPeakBoost;
          controls.target.lerpVectors(startLook, _targetLook, eased);
          const nextFov = THREE.MathUtils.lerp(startFov, targetFov, eased);
          if (Math.abs(camera.fov - nextFov) > 0.02) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }
          if (u >= 1) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            camera.fov = targetFov;
            camera.updateProjectionMatrix();
            camTransitionActive = false;
          }
        }
        controls.update();
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      renderer.domElement.removeEventListener('mousedown', onCanvasMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', cancelTransition);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      controls.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      envTarget.dispose();
      structure.dispose();
      forecourt.dispose();
      environment.dispose();
      materials.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    syncSceneRef.current?.applyIteration(iteration);
  }, [iteration]);

  useEffect(() => {
    syncSceneRef.current?.applyLighting(lightingMode);
  }, [lightingMode]);

  useEffect(() => {
    syncSceneRef.current?.applyCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    syncSceneRef.current?.applyWireframe(wireframe);
  }, [wireframe]);

  useEffect(() => {
    syncSceneRef.current?.applyViewMode(viewMode);
  }, [viewMode]);

  useEffect(() => {
    if (floorRequest) {
      syncSceneRef.current?.teleportToFloor(floorRequest.index);
    }
  }, [floorRequest]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#18202c]">
      <div ref={mountRef} className="h-full w-full" />
      {contextLost && (
        <div
          role="status"
          className="absolute inset-0 flex items-center justify-center bg-[#12161e] text-stone-200"
        >
          <p className="text-sm font-medium">Восстановление 3D-контекста WebGL…</p>
        </div>
      )}
    </div>
  );
}
