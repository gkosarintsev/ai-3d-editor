# AGENTS.md — пайплайн разработки городских сцен (C:\Temp\005)

## Цель

Разработка городских сцен идёт поэтапно: LLM/агент не пишет один монолитный скрипт, а обновляет структурированные данные сцены и запускает генераторы слоёв. Результат каждого этапа проверяется в лёгком Three.js просмотрщике.

## Формат данных сцены

Базовый формат — JSON по схемам из `src/levels/`:

- `src/levels/level-v4.schema.json` — основной brief v4 (`kind: cityforge`, `schemaVersion: 4`)
- `src/levels/level-common.schema.json` — общие определения (`terrain`, `hydrology`, `networks`, `structures`, `instances`, и т.д.)

Каждая сцена хранится в своей директории с номером:

```text
scenes/
  index.json                  # манифест сцен для просмотрщика
  scene-001/
    scene.json                # описание сцены (v4/cityforge)
    scene.blend               # исходная сцена Blender (генерируется)
    scene.glb                 # экспорт для Three.js просмотрщика (генерируется)
    render.png                # контрольный рендер/превью (генерируется)
  scene-002/
    ...
```

`scenes/index.json` — источник списка сцен для `viewer/index.html`. При добавлении новой сцены нужно добавить запись в манифест.

## Системный подход: слои генерации

Общее состояние сцены фиксируется в `scenes/scene-XXX/scene.json`. Генерация идёт слоями, каждый слой меняет только свою область.

### Этап 0 — Схема сцены (`scene.json`)
- Единая система координат: `1 unit = 1 meter`.
- `cityforge.world.coordinateSystem`: local, right-handed, up = `Y`.
- В `scene.json` задаются: границы мира, ground, terrain modifiers, hydrology, networks, structures, instances, generator stages.
- Любое изменение сначала отражается в данных, затем прогоняется нужный генератор.

### Этап 1 — Ландшафт и водоёмы (`scripts/generate_scene.py`, слой terrain+hydrology)
- Базовый heightfield из `cityforge.terrain.base`.
- Модификаторы `mountain` / `valley` / `terrain_modifier` применяются последовательно.
- Реки из `cityforge.hydrology.rivers` вырезают русло по polyline path, с шириной/глубиной/уклоном берега.
- Материалы: земля/вода задаются базовыми PBR/Workbench-параметрами.
- Результат: `scene.blend`, `scene.glb`, `render.png`.

### Этап 2 — Транспортный каркас (`scripts/generate_scene.py`, слой roads+bridges)
- Дороги из `cityforge.networks.roads.segments`: путь задаётся кривой по точкам (`path`), сглаживается Catmull-Rom сплайном, затем семплируется по поверхности.
- Профиль трассы следует рельефу (`terrainProfile.mode=follow`), сглаживается окном и ограничивается уклоном (`maxGrade`).
- Pre-leveling (как в 003): территория под дорогой выравнивается до профиля трассы, есть обочина и плавный blend к природному рельефу; на пролётах мостов pre-leveling не засыпает terrain.
- Мосты из `cityforge.structures.bridges`: deck по интервалу трассы, опоры (`piers.every/width/depth`), перила.
- Результат пересобирается в тот же `scene.glb/.blend/render.png`.

### Этап 3 — Здания и застройка (`scripts/generate_scene.py`, слой buildings)
- Здания описываются в top-level `buildings[]` (v4-совместимый формат) с `buildingType` и параметрами.
- Поддержан тип `residential_multistory`: `floorsCount`, `floorHeight`, `width`, `length`, `position`, `rotation`, `wallColor`, `roof`, `params.window*` и др.
- Для каждого типа дома может быть свой набор параметров; неизвестные типы пропускаются с warning.
- Здание ставится на terrain (baseY по footprint), генерируются корпус, окна, крыша, межэтажные перекрытия, лестничные проёмы, лестничные марши и дверной проём на первом этаже.
- `isEnterable` помечает возможность входа; внутренняя проходимость/игровая логика — следующий этап.

### Этап 4 — Детали и пропы (`props.py`, план)
- Фонари, деревья, ограждения, малая архитектура после проверки геометрии.
- Не менять ландшафт/дороги на этом этапе.

### Этап 5 — Экспорт и контроль (`export.py` / `generate_scene.py`)
- Экспорт `.glb` для просмотрщика (glTF, Y-up).
- Сохранение `.blend`.
- Контрольный рендер `render.png` с фиксированной камерой.
- При проблемах — проверять стыки берег/мост/дорога, нормали, scale.

## Текущая реализация

Реализовано:

- `scenes/scene-001/scene.json` — сцена 001 в формате v4/cityforge: неровный ландшафт, река с поймой, кривая трасса по холмам, мост с опорами.
- `scripts/generate_scene.py` — bpy-генератор: читает `scene.json`, строит terrain, вырезает river, строит дорогу по кривой с pre-leveling, создаёт мост/deck/пирсы/перила, строит здания по `buildingType`, экспортирует `scene.glb`, сохраняет `scene.blend`, рендерит `render.png`.
- `scripts/validate_scene.py` — проверка корректности сцены по правилам (без bpy).
- `viewer/index.html` — Three.js просмотрщик сцен по `scenes/index.json`.

## Правила корректности и валидация

Перед/после генерации запускать:

```powershell
cd C:\Temp\005
python .\scripts\validate_scene.py .\scenes\scene-001
```

Ключевые правила (`scripts/validate_scene.py`):

- `schema.*` — базовая структура v4/cityforge (`kind`, `schemaVersion`, обязательные блоки `cityforge.*`).
- `manifest.missing` — сцена должна быть зарегистрирована в `scenes/index.json`.
- `road.grade` — уклон дороги не превышает `terrainProfile.maxGrade` (с небольшим допуском).
- `road.underwater` — дорожное полотно вне моста не должно быть ниже уровня воды.
- `bridge.clearance_water` — deck моста должен иметь заданный `clearance` над уровнем воды.
- `bridge.pier_height` — опоры моста не должны превышать `piers.maxHeight`; слишком короткие/отрицательные опоры дают warning.
- `river.geometry/width/depth` — река имеет валидный путь и положительные параметры.
- `terrain.above_water` — уровень воды реки ниже всей остальной поверхности: любая точка terrain вне русла реки должна быть выше `water_level`; пойма формируется как пологие склоны от берега к окружающей местности, без дамб/валов.
- `terrain.above_floodplain` — вся окружающая местность за пределами поймы должна быть выше уровня поймы.
- `artifacts.missing` — предупреждение, если `.glb/.blend/.png` не сгенерированы.

Генератор обязан учитывать эти правила: `apply_bridge_clearances()` поднимает профиль моста/подходов над водой и terrain, затем повторно ограничивает уклон.

## Команды

### Генерация сцены (Blender/bpy)

Из `C:\Temp\005`:

```powershell
python .\scripts\generate_scene.py .\scenes\scene-001
```

Опционально без рендера превью:

```powershell
python .\scripts\generate_scene.py .\scenes\scene-001 --no-render
```

### Запуск просмотрщика Three.js

Нужен локальный HTTP-сервер (ES modules и fetch не работают надёжно через `file://`):

```powershell
cd C:\Temp\005
python -m http.server 8000
```

Открыть в браузере:

- `http://localhost:8000/viewer/`

Просмотрщик читает `http://localhost:8000/scenes/index.json` и загружает `scene.glb` выбранной сцены.

## Как добавить новую сцену

1. Создать директорию `scenes/scene-NNN/`.
2. Создать `scenes/scene-NNN/scene.json` по формату `src/levels/level-v4.schema.json` (+ common defs).
3. Добавить запись в `scenes/index.json`:
   ```json
   {
     "id": "scene-NNN",
     "name": "Название сцены",
     "path": "./scene-NNN/scene.json",
     "glb": "./scene-NNN/scene.glb",
     "preview": "./scene-NNN/render.png"
   }
   ```
4. Сгенерировать артефакты:
   ```powershell
   python .\scripts\generate_scene.py .\scenes\scene-NNN
   ```
5. Проверить сцену в просмотрщике.

## Правила для агентов

- Не переписывать весь пайплайн одним большим скриптом; изменять конкретный слой.
- Сначала обновлять `scene.json`, потом запускать генератор.
- Сохранять совместимость путей: `scene.json`, `scene.glb`, `scene.blend`, `render.png` внутри `scenes/scene-NNN/`.
- Для новых возможностей расширять формат данных осторожно, опираясь на `level-v4.schema.json` / `level-common.schema.json`.
- После генерации проверять GLB в `viewer/index.html` и контрольный `render.png`.
- Не удалять существующие сцены/артефакты без явного запроса пользователя.
