# Здания (buildings)

Здания описываются в top-level массиве `buildings[]` в `scene.json`. Генерация выполняется `scripts/generate_scene.py` (слой buildings).

## Формат (residential_multistory)

```json
{
  "buildings": [
    {
      "id": "bld_res_01",
      "name": "Жилой дом 01",
      "buildingType": "residential_multistory",
      "isEnterable": true,
      "floorsCount": 5,
      "floorHeight": 3.2,
      "width": 18,
      "length": 32,
      "position": { "x": -140, "z": 90 },
      "rotation": 15,
      "foundation": "terrain",
      "wallColor": "#c8ccd2",
      "roof": { "type": "flat", "parapet": 0.6 },
      "params": {
        "windowSpacing": 3.0,
        "windowWidth": 1.2,
        "windowHeight": 1.6,
        "sillHeight": 0.9,
        "entrance": { "edge": 0, "offset": 2.0, "width": 1.4, "height": 2.4 },
        "stairs": { "edge": 0, "offset": 6.0, "offsetZ": 1.0, "openingWidth": 2.6, "openingLength": 4.6 }
      }
    }
  ]
}
```

## Параметры

- `buildingType` — тип здания. Сейчас поддержан `residential_multistory`. Для каждого типа может быть свой набор параметров.
- `floorsCount` — количество этажей.
- `floorHeight` — высота этажа, м.
- `width`, `length` — размеры плана, м.
- `position.x/z`, `rotation` — размещение и поворот (градусы) на карте.
- `baseY` — опционально; если не задан, здание ставится на terrain по footprint.
- `roof.type` — тип крыши (`flat`), `parapet` — высота парапета.
- `params.window*` — шаг/размеры/подоконник окон.
- `params.entrance` — дверной проём на первом этаже: `edge` (индекс грани footprint), `offset`, `width`, `height`.
- `params.stairs` — лестничный проём и марш: `offset`/`offsetZ` в локальных координатах здания, `openingWidth/openingLength`.

## Что генерируется

- Наружные стены с дверным проёмом на первом этаже.
- Межэтажные перекрытия с лестничными проёмами.
- Лестничные марши между этажами.
- Окна, крыша/парапет.

`isEnterable=true` означает, что здание предназначено для входа; внутренняя игровая проходимость — следующий этап.