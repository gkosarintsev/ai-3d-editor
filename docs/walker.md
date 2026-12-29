# Пешеход в просмотрщике (walker)

В `viewer/index.html` есть два режима пешехода:

1. **Raycast-режим** (сцены без `viewer.walk.colliders`, например `scene-001`):
   движение по WASD, земля и стены определяются рейкастами по мешам GLB.
   Этот путь оставлен без изменений.
2. **Collider-режим** (сцены с `viewer.walk.colliders`, например `scene-002`):
   движение считается общим солвером `viewer/walk-collision.js` по данным
   `colliders.json`. Он не зависит от имён узлов GLB (в экспортированном GLB
   имена теряются) и повторяет логику `stepPedestrian()` из
   `docs/buckingham-palace-3d/src/palace/pedestrian.ts`.

## Подключение в `scene.json`

```json
"viewer": {
  "hideGrid": true,
  "defaultCamera": { "position": [52, 74, 224], "target": [-4, 8, 22] },
  "walk": {
    "colliders": "./colliders.json"
  }
}
```

`viewer.walk.colliders` — путь относительно `scene.json`. После загрузки
`scene.json` просмотрщик читает файл, парсит его через `parseWalkColliders()`
и сохраняет в `walkColliders`. Если файл не загрузился, просмотрщик
предупреждает в консоли и остаётся в raycast-режиме.

Дополнительно можно переопределить точку старта: `"spawn": { "x": 0, "y": 0.095, "z": 22, "yaw": 0 }`.

## Формат `colliders.json`

```jsonc
{
  "version": 1,
  "player": {
    "radius": 0.42, "height": 1.75, "eyeHeight": 1.65,
    "walkSpeed": 5.4, "sprintSpeed": 16.2, "jumpSpeed": 6.2,
    "gravity": 18.0, "stepUpMax": 0.62
  },
  "bounds": { "minX": -220, "maxX": 220, "minZ": -240, "maxZ": 240 },
  "spawn": { "x": 0, "y": 0.095, "z": 22, "yaw": 0 },
  "floorLevels": [{ "index": 0, "label": "1 этаж ...", "slabTopY": 0.08 }],
  "colliders": {
    "walls":     [[minX, minY, minZ, maxX, maxY, maxZ]],  // AABB
    "floors":    [[minX, minY, minZ, maxX, maxY, maxZ]],  // AABB, верх = опора
    "ceilings":  [[minX, minY, minZ, maxX, maxY, maxZ]],  // AABB, низ = потолок
    "obstacles": [[cx, cz, halfX, halfZ, angleY, minY, maxY]] // OBB в XZ (rotation.y = angleY)
  }
}
```

- `walls` — стены и стеклянные коллизии окон; `floors` — перекрытия, ступени,
  террасы, мощение; `ceilings` — потолки/крыши.
- `obstacles` — внешние объекты (ограда, ворота, пилоны, будки, охрана,
  болларды, фонари, гейтхаусы, автомобили, автобус, Мемориал Виктории,
  топиарии, стволы деревьев, садовые стены, отдельно стоящие колонны).
  Верхняя грань OBB считается опорой (по ней можно подняться, если перепад
  не больше `stepUpMax`), боковые грани — препятствием на высоте тела.
- OBB: локальные оси повёрнуты на `angleY`; локальная точка `(lx, lz)`
  переходит в мир как
  `wx = cx + lx*cos(angle) + lz*sin(angle)`,
  `wz = cz - lx*sin(angle) + lz*cos(angle)` (совпадает с Three.js `rotation.y`).

## Физика (`stepWalker`)

- Состояние: `x`, `y` (высота ступней), `z`, `vy`, `yaw`, `grounded`.
  `yaw = 0` смотрит вдоль `-Z`; `forward = (-sin yaw, 0, -cos yaw)`.
- В просмотрщике `walkerYaw` имеет другую конвенцию (`0` смотрит вдоль `+Z`):
  `sourceYaw = viewerYaw + Math.PI`.
- Горизонтальное движение разбивается на подшаги `<= 0.22 м` (спринт не
  проскакивает тонкие стены). На каждом подшаге круг игрока радиуса `radius`
  выталкивается из всех `walls` и `obstacles`, вертикальный интервал которых
  пересекает `[nextY + stepUpMax, nextY + height - 0.1]`.
- Вертикально: прыжок только с земли, гравитация, ограничение потолком
  (`ceilings` + `floors`, `nextY + height <= ceilingY`), поиск опоры
  (`floors` + верхушки `obstacles`, не выше `footY + stepUpMax`), приземление.
- Границы мира задаются `bounds`; камера ставится в `y + eyeHeight`.

## Управление

- Кнопка «Пешеход» — вход в режим; для сцены с коллайдерами игрок появляется
  в `spawn` (парадный двор перед Центральной аркой) лицом к дворцу.
- `W/A/S/D` — ходьба, `Shift` — бег (×3), `Space` — прыжок, мышь (после клика
  по сцене) — обзор, `Esc` — отпустить мышь. Кнопка «Пешеход» повторно или
  переключение сцены выключает режим.

## Регенерация и проверка (scene-002)

```powershell
cd C:\Temp\005\tools\buckingham-export
npm run export -- C:\Temp\005\scenes\scene-002   # scene.glb, textures, colliders.json
npm run verify                                   # 31 сценарий коллизий
cd C:\Temp\005
python .\scripts\generate_scene.py .\scenes\scene-002
python .\scripts\validate_scene.py .\scenes\scene-002
```

Исходный проект `docs/buckingham-palace-3d` не изменяется: экспортёр читает
его генераторы и `buildPedestrianColliders()` напрямую.
