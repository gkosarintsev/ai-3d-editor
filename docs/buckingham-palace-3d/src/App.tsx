import { useCallback, useEffect, useState } from 'react';
import {
  CameraPresetId,
  IterationLevel,
  LightingMode,
} from './palace/architecture';
import { PalaceViewport, ViewMode } from './palace/PalaceViewport';
import { ControlDock } from './components/ControlDock';

export default function App() {
  const [iteration, setIteration] = useState<IterationLevel>(5);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('mall_approach');
  const [lightingMode, setLightingMode] = useState<LightingMode>('daylight');
  const [wireframe, setWireframe] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('orbit');
  const [activeFloorIndex, setActiveFloorIndex] = useState(0);
  const [floorRequest, setFloorRequest] = useState<{ index: number; nonce: number } | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showRoadmap, setShowRoadmap] = useState(false);

  const handleSelectFloor = useCallback((floorIndex: number) => {
    setFloorRequest((prev) => ({ index: floorIndex, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleViewModeToggle = useCallback(() => {
    setViewMode((prev) => (prev === 'orbit' ? 'pedestrian' : 'orbit'));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key === 'h' || event.key === 'H' || event.key === 'р' || event.key === 'Р') {
        setDockCollapsed((prev) => !prev);
      } else if (['1', '2', '3', '4', '5'].includes(event.key)) {
        if (viewMode === 'pedestrian') {
          const idx = Number(event.key) - 1;
          if (idx >= 0 && idx <= 3) {
            handleSelectFloor(idx);
          }
        } else {
          setIteration(Number(event.key) as IterationLevel);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, handleSelectFloor]);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#12161f]"
      data-iteration={iteration}
      data-camera-preset={cameraPreset}
      data-lighting={lightingMode}
      data-view-mode={viewMode}
      data-floor={activeFloorIndex + 1}
    >
      <PalaceViewport
        iteration={iteration}
        cameraPreset={cameraPreset}
        lightingMode={lightingMode}
        wireframe={wireframe}
        viewMode={viewMode}
        floorRequest={floorRequest}
        onFloorChange={setActiveFloorIndex}
        onViewModeChange={setViewMode}
      />

      <ControlDock
        iteration={iteration}
        onIterationChange={setIteration}
        cameraPreset={cameraPreset}
        onCameraPresetChange={setCameraPreset}
        lightingMode={lightingMode}
        onLightingModeChange={setLightingMode}
        wireframe={wireframe}
        onWireframeToggle={() => setWireframe((prev) => !prev)}
        viewMode={viewMode}
        onViewModeToggle={handleViewModeToggle}
        activeFloorIndex={activeFloorIndex}
        onSelectFloor={handleSelectFloor}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        showRoadmap={showRoadmap}
        onToggleRoadmap={() => setShowRoadmap((prev) => !prev)}
      />
    </main>
  );
}
