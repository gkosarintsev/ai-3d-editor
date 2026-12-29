# City Scene Pipeline (005)

Рабочая директория для поэтапной генерации городских сцен в формате v4/cityforge (`src/levels/level-v4.schema.json`, `src/levels/level-common.schema.json`) с использованием Blender/bpy и просмотра результата в Three.js.

## Структура

```text
scenes/
  index.json                  # манифест сцен для viewer
  scene-001/
    scene.json                # описание сцены
    scene.blend               # Blender-сцена (генерируется)
    scene.glb                 # экспорт для Three.js (генерируется)
    render.png                # контрольный рендер (генерируется)
scripts/
  generate_scene.py           # генератор сцены (terrain/river/roads/bridges/buildings)
  validate_scene.py           # проверки корректности сцены
viewer/
  index.html                  # Three.js просмотрщик сцен
docs/                         # инструкции по дорогам/мостам/рекам
AGENTS.md                     # пайплайн и правила для агентов
```

## Запуск Three.js просмотрщика

Просмотрщик нужно открывать через локальный HTTP-сервер (из-за ES modules и `fetch`).

Из директории проекта:

```powershell
python -m http.server 8000
```

Затем открыть в браузере:

- http://localhost:8000/viewer/

Просмотрщик читает `scenes/index.json` и загружает `scene.glb` выбранной сцены.

В интерфейсе доступны режимы: `Обзор`, `Сверху`, `Внутри дома`, `Пешеход` (управление как в шутере: клик для захвата мыши, `WASD` — ходьба, `Space` — прыжок, `Shift` — бег, `Esc` — освободить мышь), `Этаж ↑/↓`, `Стены: непрозр./прозрачн.`, `Сквозь всё`, `Сброс вида`. Горячие клавиши вне режима пешехода: `PageUp`/`PageDown` — вверх/вниз на этаж.

## Генерация сцены

```powershell
cd C:\Temp\005
python .\scripts\generate_scene.py .\scenes\scene-001
```

## Валидация сцены

```powershell
cd C:\Temp\005
python .\scripts\validate_scene.py .\scenes\scene-001
```

## Документация

- [AGENTS.md](AGENTS.md) — пайплайн и правила.
- [docs/roads.md](docs/roads.md) — дороги.
- [docs/bridges.md](docs/bridges.md) — мосты.
- [docs/rivers.md](docs/rivers.md) — реки и пойма.
- [docs/walker.md](docs/walker.md) — режим пешехода и коллизии (`colliders.json`, `viewer/walk-collision.js`).
