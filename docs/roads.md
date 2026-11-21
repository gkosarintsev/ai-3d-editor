# Дороги (roads)

Дороги описываются в `scene.json` в блоке `cityforge.networks.roads.segments`. Генерация выполняется `scripts/generate_scene.py` (этап roads+bridges).

## Формат

```json
{
  "cityforge": {
    "networks": {
      "roads": {
        "nodes": [],
        "segments": [
          {
            "id": "road_main",
            "from": "n_start",
            "to": "n_end",
            "type": "arterial",
            "layer": "ground",
            "width": 8,
            "followTerrain": true,
            "terrainProfile": {
              "mode": "follow",
              "sampleStep": 2,
              "smoothWindow": 4,
              "maxGrade": 0.12,
              "embankment": 0.6
            },
            "path": [
              [-220, -180],
              [-170, -150],
              [-120, -110]
            ]
          }
        ],
        "junctions": []
      }
    }
  }
}
```

## Поля

- `id` — уникальный идентификатор дороги, используется мостами (`roadRefs`).
- `path` — массив точек `[x, z]` в метрах. Это опорные точки кривой, не ломаная из прямых углов.
- `width` — ширина полотна, м.
- `followTerrain` — дорога следует поверхности рельефа.
- `terrainProfile`:
  - `sampleStep` — шаг семплирования по пути, м.
  - `smoothWindow` — окно сглаживания высот профиля.
  - `maxGrade` — максимальный уклон (доля, например `0.12` = 12%).
  - `embankment` — надсыпка полотна над terrain, м.

## Как генерируется

1. Опорные точки `path` сглаживаются Catmull-Rom сплайном и ресемплируются по длине.
2. Профиль высоты семплируется по terrain, сглаживается и ограничивается `maxGrade`.
3. Pre-leveling (как в 003): terrain под дорогой выравнивается до профиля дороги, добавляются обочина и плавный blend к природному рельефу.
4. На участках мостов (`structures.bridges`) pre-leveling не засыпает terrain, а дорожное полотно генерируется как bridge deck.

## Правила валидации

- `road.grade` — уклон не превышает `maxGrade` (с небольшим допуском).
- `road.underwater` — полотно дороги вне моста не должно быть ниже уровня воды.

## Команды

```powershell
cd C:\Temp\005
python .\scripts\validate_scene.py .\scenes\scene-001
python .\scripts\generate_scene.py .\scenes\scene-001
```
