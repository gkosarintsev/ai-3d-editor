import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Footprints,
  Layers,
  ListChecks,
  Sun,
  X,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  ITERATIONS,
  IterationLevel,
  LIGHTING_CONFIGS,
  LightingMode,
} from '../palace/architecture';
import { FLOOR_LEVELS } from '../palace/buildingLayout';
import type { ViewMode } from '../palace/PalaceViewport';

interface ControlDockProps {
  iteration: IterationLevel;
  onIterationChange: (level: IterationLevel) => void;
  cameraPreset: CameraPresetId;
  onCameraPresetChange: (id: CameraPresetId) => void;
  lightingMode: LightingMode;
  onLightingModeChange: (mode: LightingMode) => void;
  wireframe: boolean;
  onWireframeToggle: () => void;
  viewMode: ViewMode;
  onViewModeToggle: () => void;
  activeFloorIndex: number;
  onSelectFloor: (floorIndex: number) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  showRoadmap: boolean;
  onToggleRoadmap: () => void;
}

const LIGHTING_ORDER: LightingMode[] = ['daylight', 'golden', 'dusk'];

export function ControlDock({
  iteration,
  onIterationChange,
  cameraPreset,
  onCameraPresetChange,
  lightingMode,
  onLightingModeChange,
  wireframe,
  onWireframeToggle,
  viewMode,
  onViewModeToggle,
  activeFloorIndex,
  onSelectFloor,
  collapsed,
  onToggleCollapse,
  showRoadmap,
  onToggleRoadmap,
}: ControlDockProps) {
  const activeSpec = ITERATIONS.find((item) => item.level === iteration) || ITERATIONS[4];
  const isPedestrian = viewMode === 'pedestrian';
  const activeFloor = FLOOR_LEVELS[activeFloorIndex] || FLOOR_LEVELS[0];

  return (
    <>
      {/* Minimal Architectural Title Badge & Mode Toggle (Top-Left, unobtrusive) */}
      <header className="pointer-events-none fixed top-4 left-4 z-20 flex flex-wrap items-start gap-2.5">
        <div className="pointer-events-auto rounded-xl border border-white/15 bg-[#12161f]/90 px-4 py-2.5 shadow-lg">
          <h1 className="font-display text-xl font-bold tracking-tight text-stone-100 leading-tight">
            Букингемский дворец
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-300">
            <span className="font-mono-num text-amber-300">
              {isPedestrian ? activeFloor.shortLabel : activeSpec.shortLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isPedestrian ? activeFloor.label : activeSpec.title}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onViewModeToggle}
          aria-pressed={isPedestrian}
          data-testid="toggle-pedestrian-btn"
          className={`pointer-events-auto flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
            isPedestrian
              ? 'border-amber-400 bg-amber-400 text-[#12161f] hover:bg-amber-300'
              : 'border-white/15 bg-[#12161f]/90 text-stone-100 hover:bg-[#1c2330] hover:text-white'
          }`}
        >
          {isPedestrian ? (
            <>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Обзор (Орбита)</span>
            </>
          ) : (
            <>
              <Footprints className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>Пешеход (FPS)</span>
            </>
          )}
        </button>

        {!isPedestrian && (
          <button
            type="button"
            onClick={onToggleRoadmap}
            aria-expanded={showRoadmap}
            aria-label="План итераций детализации"
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#12161f]/90 px-3.5 py-2.5 text-xs font-medium text-stone-200 shadow-lg transition-colors hover:bg-[#1c2330] hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
          >
            <ListChecks className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>План итераций</span>
          </button>
        )}
      </header>

      {/* Center FPS Crosshair Reticle (only in Pedestrian FPS mode) */}
      {isPedestrian && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
        >
          <div className="relative h-5 w-5">
            <span className="absolute top-1/2 left-0 h-[1.5px] w-1.5 -translate-y-1/2 bg-white/80" />
            <span className="absolute top-1/2 right-0 h-[1.5px] w-1.5 -translate-y-1/2 bg-white/80" />
            <span className="absolute top-0 left-1/2 h-1.5 w-[1.5px] -translate-x-1/2 bg-white/80" />
            <span className="absolute bottom-0 left-1/2 h-1.5 w-[1.5px] -translate-x-1/2 bg-white/80" />
          </div>
        </div>
      )}

      {/* Collapsible Iteration Roadmap Sheet (only visible when requested in Orbit mode) */}
      {showRoadmap && !isPedestrian && (
        <aside
          aria-label="План итераций разработки"
          className="fixed top-20 left-4 z-30 w-[min(420px,calc(100vw-32px))] rounded-2xl border border-white/15 bg-[#12161f]/95 p-4 text-stone-100 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div>
              <h2 className="text-sm font-semibold text-stone-100">
                Итеративная детализация дворца
              </h2>
              <p className="text-xs text-stone-400">
                Переключайте уровни для проверки геометрии и проработки
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleRoadmap}
              aria-label="Закрыть план итераций"
              className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {ITERATIONS.map((spec) => {
              const active = spec.level === iteration;
              const included = spec.level <= iteration;
              return (
                <button
                  key={spec.level}
                  type="button"
                  onClick={() => onIterationChange(spec.level)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-amber-400/60 bg-amber-500/15'
                      : included
                        ? 'border-white/12 bg-white/5 hover:bg-white/10'
                        : 'border-white/8 bg-transparent opacity-70 hover:opacity-100 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-100">
                      {spec.level}. {spec.title}
                    </span>
                    <span className="font-mono-num text-[11px] text-amber-300">
                      {active ? 'Активна' : included ? 'Включена' : 'Следующая'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-300">{spec.summary}</p>
                  <ul className="mt-2 space-y-0.5 text-[11px] text-stone-400">
                    {spec.elements.map((el) => (
                      <li key={el}>— {el}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Bottom Dock: FPS Floor Switcher + Controls in Pedestrian Mode OR Full Dock in Orbit Mode */}
      {isPedestrian ? (
        <div className="fixed bottom-4 left-1/2 z-20 w-[min(920px,96vw)] -translate-x-1/2">
          <nav
            aria-label="Управление пешехода и выбор этажа"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#12161f]/95 px-3 py-2 shadow-2xl"
          >
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="pr-1 text-[11px] font-medium text-stone-400 whitespace-nowrap shrink-0">
                Перекрытие:
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
                {FLOOR_LEVELS.map((fl) => {
                  const active = fl.index === activeFloorIndex;
                  return (
                    <button
                      key={fl.index}
                      type="button"
                      onClick={() => onSelectFloor(fl.index)}
                      aria-pressed={active}
                      data-floor-btn={fl.index + 1}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        active
                          ? 'bg-amber-400 text-[#12161f] font-semibold'
                          : 'text-stone-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="font-mono-num">{fl.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              <span className="hidden sm:inline font-mono-num text-[11px] text-amber-300/90 whitespace-nowrap">
                {activeFloor.elevationLabel}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden md:inline text-[11px] text-stone-300 whitespace-nowrap">
                WASD ход · Shift бег ×3 · Пробел прыжок · E/Q этажи · Мышь обзор · V выход
              </span>
              <button
                type="button"
                onClick={onWireframeToggle}
                aria-pressed={wireframe}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  wireframe
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-white/12 bg-white/5 text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                Сетка
              </button>
            </div>
          </nav>
        </div>
      ) : (
        <div className="fixed bottom-4 left-1/2 z-20 w-[min(1080px,96vw)] -translate-x-1/2">
          {/* Collapse / Expand Handle */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Показать панель управления' : 'Скрыть панель управления'}
              className={`flex items-center gap-1.5 border border-white/15 bg-[#12161f]/95 px-3.5 py-1 text-[11px] font-medium text-stone-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 ${
                collapsed ? 'rounded-xl shadow-lg' : 'rounded-t-xl border-b-0'
              }`}
            >
              {collapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Показать панель</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Скрыть панель</span>
                </>
              )}
            </button>
          </div>

          {/* Main Compact Dock Body */}
          {!collapsed && (
            <nav
              aria-label="Управление 3D-сценой"
              className="rounded-2xl border border-white/15 bg-[#12161f]/95 p-2.5 shadow-2xl"
            >
              <div className="flex flex-col gap-2">
                {/* Row 1: Development Iterations + Lighting + Wireframe */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <span className="flex items-center gap-1 pr-1 text-[11px] font-medium text-stone-400 whitespace-nowrap shrink-0">
                      <Layers className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span>Итерация:</span>
                    </span>
                    <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
                      {ITERATIONS.map((spec) => {
                        const active = spec.level === iteration;
                        return (
                          <button
                            key={spec.level}
                            type="button"
                            onClick={() => onIterationChange(spec.level)}
                            aria-pressed={active}
                            aria-label={`Итерация ${spec.level}: ${spec.title}`}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                              active
                                ? 'bg-amber-400 text-[#12161f] font-semibold'
                                : 'text-stone-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <span className="font-mono-num">{spec.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-stone-400 whitespace-nowrap shrink-0">
                      <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    </span>
                    <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
                      {LIGHTING_ORDER.map((mode) => {
                        const active = lightingMode === mode;
                        const cfg = LIGHTING_CONFIGS[mode];
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onLightingModeChange(mode)}
                            aria-pressed={active}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                              active
                                ? 'bg-stone-100 text-[#12161f] font-semibold'
                                : 'text-stone-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {cfg.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={onWireframeToggle}
                      aria-pressed={wireframe}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        wireframe
                          ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                          : 'border-white/12 bg-white/5 text-stone-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      Сетка
                    </button>
                  </div>
                </div>

                {/* Row 2: Camera Presets + Current Iteration Caption */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <span className="flex items-center gap-1 pr-1 text-[11px] font-medium text-stone-400 whitespace-nowrap shrink-0">
                      <Camera className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span>Ракурс:</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {CAMERA_PRESETS.map((preset) => {
                        const active = cameraPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onCameraPresetChange(preset.id)}
                            aria-pressed={active}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'text-stone-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <span className="hidden lg:inline text-[11px] text-stone-400 truncate max-w-[260px]">
                    {activeSpec.title} · ЛКМ вращение · Колесо зум
                  </span>
                </div>
              </div>
            </nav>
          )}
        </div>
      )}
    </>
  );
}
