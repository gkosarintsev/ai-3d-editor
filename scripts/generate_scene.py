import argparse
import json
import math
from pathlib import Path

try:
    import bpy  # type: ignore
except Exception:  # pragma: no cover - allows validation without Blender/bpy
    bpy = None


# -----------------------------
# Scene/data helpers
# -----------------------------

def load_scene(scene_dir: Path) -> dict:
    with open(scene_dir / "scene.json", "r", encoding="utf-8") as f:
        return json.load(f)


def ensure_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


# -----------------------------
# Geometry helpers
# -----------------------------

def distance_to_polyline(x: float, z: float, path: list) -> float:
    best = float("inf")
    px, pz = float(x), float(z)
    for i in range(len(path) - 1):
        x1, z1 = float(path[i][0]), float(path[i][1])
        x2, z2 = float(path[i + 1][0]), float(path[i + 1][1])
        vx, vz = x2 - x1, z2 - z1
        wx, wz = px - x1, pz - z1
        c2 = vx * vx + vz * vz
        t = 0.0 if c2 <= 1e-9 else clamp((wx * vx + wz * vz) / c2, 0.0, 1.0)
        cx, cz = x1 + vx * t, z1 + vz * t
        best = min(best, math.dist((px, pz), (cx, cz)))
    return best


def project_to_polyline(x: float, z: float, path: list) -> dict | None:
    best = None
    px, pz = float(x), float(z)
    total = 0.0
    seg_starts = []
    for i in range(len(path) - 1):
        seg_starts.append(total)
        x1, z1 = float(path[i][0]), float(path[i][1])
        x2, z2 = float(path[i + 1][0]), float(path[i + 1][1])
        total += math.dist((x1, z1), (x2, z2))
    seg_starts.append(total)

    for i in range(len(path) - 1):
        x1, z1 = float(path[i][0]), float(path[i][1])
        x2, z2 = float(path[i + 1][0]), float(path[i + 1][1])
        vx, vz = x2 - x1, z2 - z1
        seg_len = math.sqrt(vx * vx + vz * vz)
        if seg_len <= 1e-9:
            continue
        wx, wz = px - x1, pz - z1
        t = clamp((wx * vx + wz * vz) / (seg_len * seg_len), 0.0, 1.0)
        cx, cz = x1 + vx * t, z1 + vz * t
        d = math.dist((px, pz), (cx, cz))
        s = seg_starts[i] + t * seg_len
        tx, tz = vx / seg_len, vz / seg_len
        nx, nz = -tz, tx
        if best is None or d < best["dist"]:
            best = {
                "dist": d,
                "s": s,
                "t_seg": t,
                "seg": i,
                "point": (cx, cz),
                "tangent": (tx, tz),
                "normal": (nx, nz),
                "length": total,
            }
    return best


def catmull_rom_point(p0, p1, p2, p3, t: float):
    t2 = t * t
    t3 = t2 * t
    x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    return (x, z)


def resample_smooth_path(path: list, step: float = 2.0) -> list[tuple[float, float]]:
    pts = [(float(p[0]), float(p[1])) for p in path]
    if len(pts) < 2:
        return pts
    if len(pts) == 2:
        a, b = pts
        d = math.dist(a, b)
        n = max(2, int(math.ceil(d / step)) + 1)
        return [(a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)) for i in range(n)]

    ext = [pts[0], *pts, pts[-1]]
    dense = []
    for i in range(len(ext) - 3):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        seg_len = math.dist(p1, p2)
        n = max(1, int(math.ceil(seg_len / max(step, 0.5))))
        for j in range(n):
            t = j / n
            dense.append(catmull_rom_point(p0, p1, p2, p3, t))
    dense.append(pts[-1])

    # arc-length resample for uniform spacing
    cum = [0.0]
    for i in range(1, len(dense)):
        cum.append(cum[-1] + math.dist(dense[i - 1], dense[i]))
    total = cum[-1]
    if total <= 1e-9:
        return [pts[0], pts[-1]]
    n = max(2, int(math.ceil(total / step)) + 1)
    out = []
    for k in range(n):
        s = total * k / (n - 1)
        # find segment
        j = 1
        while j < len(cum) and cum[j] < s:
            j += 1
        if j >= len(cum):
            out.append(dense[-1])
            continue
        s0, s1 = cum[j - 1], cum[j]
        t = 0.0 if s1 - s0 <= 1e-9 else (s - s0) / (s1 - s0)
        a, b = dense[j - 1], dense[j]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


# -----------------------------
# Terrain / hydrology
# -----------------------------

def modifier_delta(mod: dict, x: float, z: float) -> float:
    mtype = mod.get("type")
    op = mod.get("operation", "add")
    falloff = mod.get("falloff", "smooth")

    if mtype in ("mountain", "valley", "terrain_modifier"):
        if "path" in mod and mod.get("path"):
            d = distance_to_polyline(x, z, mod["path"])
            radius = float(mod.get("width", mod.get("radius", 20)) / 2.0)
        else:
            cx, cz = mod.get("center", [0, 0])
            radius = float(mod.get("radius", 50))
            d = math.dist((x, z), (float(cx), float(cz)))

        if d >= radius or radius <= 0:
            delta = 0.0
        else:
            t = 1.0 - d / radius
            if falloff == "linear":
                w = t
            elif falloff == "step":
                w = 1.0
            else:
                w = smoothstep(t)
            h = float(mod.get("height", 0.0))
            if mtype == "valley" and h > 0:
                h = -h
            delta = h * w
    else:
        return 0.0

    if op == "subtract":
        return -abs(delta)
    if op == "replace":
        return delta
    return delta


def river_carve(x: float, z: float, river: dict, scene: dict | None = None) -> tuple[float, bool]:
    """Return (height_delta, is_river_bed). Bed is below water; banks/floodplain stay above water."""
    path = river.get("path", [])
    if len(path) < 2:
        return 0.0, False
    width = float(river.get("width", 10.0))
    depth = float(river.get("depth", 2.0))
    params = river.get("parameters", {}) or {}
    bank_slope = float(params.get("bankSlope", 1.5))
    floodplain_width = float(params.get("floodplainWidth", max(8.0, width * 0.8)))
    floodplain_height = float(params.get("floodplainHeight", 0.8))
    wl = water_level_for_scene(scene) if scene else -0.15
    min_bank = wl + floodplain_height  # terrain outside river channel must be >= this

    half = width / 2.0
    bank = half * bank_slope
    d = distance_to_polyline(x, z, path)

    if d <= half:
        t = d / max(half, 1e-6)
        return -(depth * (0.85 + 0.15 * t * t)), True

    if d <= half + bank:
        # bank rises from river edge up to floodplain level
        t = (d - half) / max(bank, 1e-6)
        s = smoothstep(t)
        # at t=0 (river edge) target near wl+0.2; at t=1 target min_bank above natural
        return None, False  # handled in base_terrain_height with floodplain logic

    if d <= half + bank + floodplain_width:
        return None, False

    return 0.0, False


def base_terrain_height(x: float, z: float, scene: dict) -> float:
    ground = scene.get("ground", {})
    city = scene.get("cityforge", {})
    terrain_cfg = city.get("terrain", {})
    natural = float(ground.get("y", 0.0))
    for mod in terrain_cfg.get("modifiers", []):
        natural += modifier_delta(mod, x, z)

    wl = water_level_for_scene(scene)
    rivers = city.get("hydrology", {}).get("rivers", [])

    # nearest river influence
    best = None  # (distance, river)
    for river in rivers:
        path = river.get("path", [])
        if len(path) < 2:
            continue
        d = distance_to_polyline(x, z, path)
        if best is None or d < best[0]:
            best = (d, river)

    if best is None:
        return max(natural, wl + 0.5)

    d, river = best
    width = float(river.get("width", 10.0))
    depth = float(river.get("depth", 2.0))
    params = river.get("parameters", {}) or {}
    bank_slope = float(params.get("bankSlope", 1.8))
    floodplain_width = float(params.get("floodplainWidth", max(12.0, width * 1.2)))
    floodplain_height = float(params.get("floodplainHeight", 0.8))
    half = width / 2.0
    bank = half * bank_slope

    if d <= half:
        # river bed below water
        t = d / max(half, 1e-6)
        bed = wl - depth * (0.35 + 0.65 * (1.0 - t * t * 0.25))
        return bed

    # Outside river: gentle slopes from river edge up to surrounding terrain. No dam/rim.
    min_h = wl + 0.5
    edge_h = wl + max(0.3, floodplain_height)         # just above water at river edge
    bank_end = half + bank
    fp_end = bank_end + floodplain_width
    bank_top = edge_h + 1.2
    fp_top = bank_top + 1.5                           # highest point of floodplain
    surround_min = fp_top + 0.8                       # surrounding terrain must be above floodplain
    surround_h = max(natural, surround_min)

    if d <= bank_end:
        t = (d - half) / max(bank, 1e-6)
        h = edge_h + smoothstep(t) * (bank_top - edge_h)
    elif d <= fp_end:
        t = (d - bank_end) / max(floodplain_width, 1e-6)
        h = bank_top + smoothstep(t) * (fp_top - bank_top)
    else:
        # gentle rise from floodplain edge to surrounding terrain
        t = clamp((d - fp_end) / 12.0, 0.0, 1.0)
        h = fp_top + smoothstep(t) * (surround_h - fp_top)

    if d <= fp_end:
        return max(min_h, h)
    return max(min_h, h)


# -----------------------------
# Roads / bridges
# -----------------------------

def get_road_segments(scene: dict) -> list[dict]:
    return scene.get("cityforge", {}).get("networks", {}).get("roads", {}).get("segments", [])


def get_imports(scene: dict) -> list[dict]:
    return scene.get("imports", []) or []


def import_scene_glbs(scene_dir: Path, scene: dict) -> int:
    """Import externally-generated GLB models for scenes that are not rebuilt by bpy."""
    imported = 0
    for item in get_imports(scene):
        if item.get("type", "glb") != "glb":
            continue
        src = scene_dir / str(item.get("src", ""))
        if not src.exists():
            raise FileNotFoundError(f"Imported GLB not found: {src}")
        bpy.ops.import_scene.gltf(filepath=str(src))
        imported += 1
        print("IMPORTED:", src)
    return imported


def get_bridges(scene: dict) -> list[dict]:
    return scene.get("cityforge", {}).get("structures", {}).get("bridges", [])


def build_road_profiles(scene: dict) -> list[dict]:
    profiles = []
    for seg in get_road_segments(scene):
        raw_path = seg.get("path", [])
        if len(raw_path) < 2:
            continue
        # accept [x,z] or [x,y,z]
        pts2 = [(float(p[0]), float(p[1])) for p in raw_path]
        smooth = resample_smooth_path(pts2, step=1.5)
        prof_cfg = seg.get("terrainProfile", {}) or {}
        smooth_window = int(prof_cfg.get("smoothWindow", 4))
        max_grade = float(prof_cfg.get("maxGrade", 0.12))
        embankment = float(prof_cfg.get("embankment", 0.6))
        width = float(seg.get("width", 6.0))

        wl = water_level_for_scene(scene)
        min_road_y = wl + 0.5  # keep road deck above water
        # sample base terrain
        ys = [max(base_terrain_height(x, z, scene) + embankment, min_road_y) for x, z in smooth]
        # moving average smoothing
        if smooth_window > 0 and len(ys) > 2:
            sm = []
            for i in range(len(ys)):
                a = max(0, i - smooth_window)
                b = min(len(ys), i + smooth_window + 1)
                sm.append(sum(ys[a:b]) / (b - a))
            ys = [max(v, min_road_y) for v in sm]
        # grade limit pass forward/backward
        cum = [0.0]
        for i in range(1, len(smooth)):
            cum.append(cum[-1] + math.dist(smooth[i - 1], smooth[i]))
        for i in range(1, len(ys)):
            ds = max(1e-6, cum[i] - cum[i - 1])
            max_dy = max_grade * ds
            ys[i] = clamp(ys[i], ys[i - 1] - max_dy, ys[i - 1] + max_dy)
            ys[i] = max(ys[i], min_road_y)
        for i in range(len(ys) - 2, -1, -1):
            ds = max(1e-6, cum[i + 1] - cum[i])
            max_dy = max_grade * ds
            ys[i] = clamp(ys[i], ys[i + 1] - max_dy, ys[i + 1] + max_dy)
            ys[i] = max(ys[i], min_road_y)

        samples = []
        for i, (p, y) in enumerate(zip(smooth, ys)):
            samples.append({
                "x": p[0], "z": p[1], "y": y, "s": cum[i],
                "tangent": tangent_at(smooth, i),
            })
        profiles.append({
            "id": seg.get("id", f"road_{len(profiles)}"),
            "segment": seg,
            "path": smooth,
            "samples": samples,
            "length": cum[-1],
            "width": width,
            "embankment": embankment,
        })
    return profiles


def tangent_at(path: list[tuple[float, float]], i: int) -> tuple[float, float]:
    if len(path) < 2:
        return (1.0, 0.0)
    if i == 0:
        dx, dz = path[1][0] - path[0][0], path[1][1] - path[0][1]
    elif i == len(path) - 1:
        dx, dz = path[-1][0] - path[-2][0], path[-1][1] - path[-2][1]
    else:
        dx, dz = path[i + 1][0] - path[i - 1][0], path[i + 1][1] - path[i - 1][1]
    l = math.sqrt(dx * dx + dz * dz) or 1.0
    return (dx / l, dz / l)


def road_height_at(profile: dict, s: float) -> float:
    samples = profile["samples"]
    if not samples:
        return 0.0
    if s <= samples[0]["s"]:
        return samples[0]["y"]
    if s >= samples[-1]["s"]:
        return samples[-1]["y"]
    for i in range(1, len(samples)):
        a, b = samples[i - 1], samples[i]
        if s <= b["s"]:
            t = (s - a["s"]) / max(1e-6, b["s"] - a["s"])
            return a["y"] + (b["y"] - a["y"]) * t
    return samples[-1]["y"]


def bridge_intervals(scene: dict, profiles: list[dict]) -> list[dict]:
    # explicit bridges from structures
    out = []
    bridges = get_bridges(scene)
    for br in bridges:
        span = br.get("span", {}) or {}
        start = span.get("start")
        end = span.get("end")
        road_refs = br.get("roadRefs") or []
        clearance = float(span.get("clearance", 4.0))
        deck_thickness = float(span.get("deckThickness", 0.5))
        piers = br.get("piers", {}) or {}
        railings = bool(br.get("railings", True))
        for profile in profiles:
            if road_refs and profile["id"] not in road_refs:
                continue
            if start and end:
                p0 = project_to_polyline(float(start[0]), float(start[1]), profile["path"])
                p1 = project_to_polyline(float(end[0]), float(end[1]), profile["path"])
                if not p0 or not p1:
                    continue
                s0, s1 = sorted([p0["s"], p1["s"]])
                # extend a bit
                s0 = max(0.0, s0 - 2.0)
                s1 = min(profile["length"], s1 + 2.0)
                out.append({
                    "bridge": br,
                    "profile_id": profile["id"],
                    "s0": s0,
                    "s1": s1,
                    "clearance": clearance,
                    "deck_thickness": deck_thickness,
                    "piers": piers,
                    "railings": railings,
                })
    return out


def is_on_bridge(profile_id: str, s: float, intervals: list[dict]) -> dict | None:
    for iv in intervals:
        if iv["profile_id"] == profile_id and iv["s0"] <= s <= iv["s1"]:
            return iv
    return None


def water_level_for_scene(scene: dict) -> float:
    # Keep in sync with build_river
    return float(scene.get("ground", {}).get("y", 0.0)) - 0.15


def apply_bridge_clearances(scene: dict, profiles: list[dict], intervals: list[dict]) -> None:
    """Raise road profile over bridge spans so deck clears water/terrain, then re-limit grades."""
    wl = water_level_for_scene(scene)
    for iv in intervals:
        profile = next((p for p in profiles if p["id"] == iv["profile_id"]), None)
        if profile is None:
            continue
        samples = profile["samples"]
        if len(samples) < 2:
            continue
        clearance = float(iv.get("clearance", 4.0))
        ramp = 20.0  # approach ramp length in meters
        max_grade = float(profile["segment"].get("terrainProfile", {}).get("maxGrade", 0.12))

        required = []
        for s in samples:
            base = base_terrain_height(s["x"], s["z"], scene)
            min_deck = max(wl + clearance, base + 1.5)  # 1.5m over terrain as safety on banks
            required.append(min_deck - 0.05)

        # raise inside span and ramps
        for i, s in enumerate(samples):
            ds0 = s["s"] - iv["s0"]
            ds1 = iv["s1"] - s["s"]
            if ds0 < -ramp or ds1 < -ramp:
                continue
            if ds0 >= 0 and ds1 >= 0:
                w = 1.0
            elif ds0 < 0:
                w = smoothstep(1.0 - (-ds0 / ramp))
            else:
                w = smoothstep(1.0 - (-ds1 / ramp))
            target = max(s["y"], required[i])
            s["y"] = s["y"] + (target - s["y"]) * w

        # enforce hard minimum inside span
        for i, s in enumerate(samples):
            if iv["s0"] <= s["s"] <= iv["s1"]:
                s["y"] = max(s["y"], required[i])
            s["y"] = max(s["y"], wl + 0.5)

        # smooth affected region
        idxs = [i for i, s in enumerate(samples) if iv["s0"] - ramp - 5 <= s["s"] <= iv["s1"] + ramp + 5]
        for _ in range(6):
            vals = [samples[i]["y"] for i in idxs]
            for k, idx in enumerate(idxs):
                a = max(0, k - 1)
                b = min(len(vals), k + 2)
                sm = sum(vals[a:b]) / (b - a)
                srec = samples[idx]
                if iv["s0"] <= srec["s"] <= iv["s1"]:
                    srec["y"] = max(sm, required[idx])
                else:
                    srec["y"] = max(sm, wl + 0.5)

        # re-apply grade limits over whole profile, preserving minima
        mins = [wl + 0.5 for _ in samples]
        for i, s in enumerate(samples):
            if iv["s0"] <= s["s"] <= iv["s1"]:
                mins[i] = max(mins[i], required[i])
        for i in range(1, len(samples)):
            ds = max(1e-6, samples[i]["s"] - samples[i - 1]["s"])
            max_dy = max_grade * ds
            samples[i]["y"] = clamp(samples[i]["y"], samples[i - 1]["y"] - max_dy, samples[i - 1]["y"] + max_dy)
            samples[i]["y"] = max(samples[i]["y"], mins[i])
        for i in range(len(samples) - 2, -1, -1):
            ds = max(1e-6, samples[i + 1]["s"] - samples[i]["s"])
            max_dy = max_grade * ds
            samples[i]["y"] = clamp(samples[i]["y"], samples[i + 1]["y"] - max_dy, samples[i + 1]["y"] + max_dy)
            samples[i]["y"] = max(samples[i]["y"], mins[i])
        # final hard pass inside bridge
        for i, s in enumerate(samples):
            if iv["s0"] <= s["s"] <= iv["s1"]:
                s["y"] = max(s["y"], required[i])


def nearest_road_info(x: float, z: float, profiles: list[dict], intervals: list[dict]) -> dict | None:
    best = None
    for p in profiles:
        proj = project_to_polyline(x, z, p["path"])
        if not proj:
            continue
        road_y = road_height_at(p, proj["s"])
        iv = is_on_bridge(p["id"], proj["s"], intervals)
        info = {**proj, "profile": p, "road_y": road_y, "bridge": iv}
        if best is None or info["dist"] < best["dist"]:
            best = info
    return best


def apply_road_preleveling(x: float, z: float, natural_h: float, profiles: list[dict], intervals: list[dict]) -> float:
    """003-inspired pre-leveling: flatten terrain under road, blend to natural, skip bridge spans."""
    info = nearest_road_info(x, z, profiles, intervals)
    if not info:
        return natural_h
    profile = info["profile"]
    width = float(profile["width"])
    hw = width / 2.0
    shoulder = 1.5
    blend = 6.0
    d = info["dist"]
    road_y = info["road_y"]
    if d >= hw + shoulder + blend:
        return natural_h
    if info["bridge"] is not None:
        # don't fill under bridge deck; keep terrain natural
        return natural_h
    if d <= hw:
        return road_y
    if d <= hw + shoulder:
        t = (d - hw) / max(1e-6, shoulder)
        return road_y - t * 0.15
    t = (d - (hw + shoulder)) / max(1e-6, blend)
    w = smoothstep(t)
    edge = road_y - 0.15
    return edge * (1.0 - w) + natural_h * w


# -----------------------------
# Mesh builders
# -----------------------------

def build_terrain(scene: dict, road_profiles: list[dict], bridge_intervals_all: list[dict], building_pads: list[dict] | None = None) -> bpy.types.Object:
    ground = scene.get("ground", {})
    city = scene.get("cityforge", {})
    terrain_cfg = city.get("terrain", {})
    base = terrain_cfg.get("base", {})
    resolution = float(base.get("resolution", 2.0))
    size = float(ground.get("size", 512))
    half = size / 2.0

    nx = int(size / resolution) + 1
    nz = int(size / resolution) + 1

    building_pads = building_pads or []
    heights = [[0.0] * nz for _ in range(nx)]
    for ix in range(nx):
        x = -half + ix * resolution
        for iz in range(nz):
            z = -half + iz * resolution
            h = base_terrain_height(x, z, scene)
            h = apply_road_preleveling(x, z, h, road_profiles, bridge_intervals_all)
            h = apply_building_pads(x, z, h, building_pads)
            heights[ix][iz] = h

    faces = []
    bverts = []
    for ix in range(nx):
        x = -half + ix * resolution
        for iz in range(nz):
            z = -half + iz * resolution
            bverts.append((x, z, heights[ix][iz]))  # Blender: X=sceneX, Y=sceneZ, Z=sceneY(up)
    for ix in range(nx - 1):
        for iz in range(nz - 1):
            a = ix * nz + iz
            b = (ix + 1) * nz + iz
            c = (ix + 1) * nz + (iz + 1)
            d = ix * nz + (iz + 1)
            faces.append((a, b, c, d))

    mesh = bpy.data.meshes.new("TerrainMesh")
    mesh.from_pydata(bverts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Terrain", mesh)
    bpy.context.collection.objects.link(obj)

    mat = bpy.data.materials.new(name="TerrainMaterial")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        gc = hex_to_rgb(scene.get("ground", {}).get("color", "#4b7038"))
        bsdf.inputs["Base Color"].default_value = (gc[0] * 0.9, gc[1] * 1.15, gc[2] * 0.85, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.95
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_river(scene: dict) -> list[bpy.types.Object]:
    city = scene.get("cityforge", {})
    rivers = city.get("hydrology", {}).get("rivers", [])
    objs = []
    for river in rivers:
        path = river.get("path", [])
        if len(path) < 2:
            continue
        width = float(river.get("width", 10.0))
        water_level = float(scene.get("ground", {}).get("y", 0.0)) - 0.15
        verts = []
        faces = []
        half = width / 2.0
        for i, p in enumerate(path):
            x, z = float(p[0]), float(p[1])
            if i < len(path) - 1:
                nxp, nzp = float(path[i + 1][0]), float(path[i + 1][1])
                tx, tz = nxp - x, nzp - z
            else:
                pxp, pzp = float(path[i - 1][0]), float(path[i - 1][1])
                tx, tz = x - pxp, z - pzp
            tl = math.sqrt(tx * tx + tz * tz) or 1.0
            tx, tz = tx / tl, tz / tl
            nxn, nzn = -tz, tx
            verts.append((x + nxn * half, z + nzn * half, water_level))
            verts.append((x - nxn * half, z - nzn * half, water_level))
            if i > 0:
                b = len(verts) - 4
                faces.append((b, b + 1, b + 3, b + 2))

        mesh = bpy.data.meshes.new(f"River_{river.get('id','river')}")
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(f"River_{river.get('id','river')}", mesh)
        bpy.context.collection.objects.link(obj)

        mat = bpy.data.materials.new(name=f"Water_{river.get('id','river')}")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.12, 0.32, 0.45, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.08
            if "IOR" in bsdf.inputs:
                bsdf.inputs["IOR"].default_value = 1.333
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 0.85
        if hasattr(mat, 'blend_method'):
            mat.blend_method = 'BLEND'
        obj.data.materials.append(mat)
        for p in obj.data.polygons:
            p.use_smooth = True
        objs.append(obj)
    return objs


def build_roads(scene: dict, road_profiles: list[dict], bridge_intervals_all: list[dict]) -> list[bpy.types.Object]:
    objs = []
    for profile in road_profiles:
        samples = profile["samples"]
        if len(samples) < 2:
            continue
        width = float(profile["width"])
        hw = width / 2.0
        verts = []
        faces = []
        uvs = []
        deck_thickness = 0.25

        def add_ribbon(samples_subset: list[dict], name: str, y_offset: float = 0.05):
            if len(samples_subset) < 2:
                return None
            v = []
            f = []
            for i, s in enumerate(samples_subset):
                tx, tz = s["tangent"]
                nxn, nzn = -tz, tx
                x, z, y = s["x"], s["z"], s["y"] + y_offset
                v.append((x + nxn * hw, z + nzn * hw, y))
                v.append((x - nxn * hw, z - nzn * hw, y))
                if i > 0:
                    b = len(v) - 4
                    f.append((b, b + 1, b + 3, b + 2))
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(v, [], f)
            mesh.update()
            obj = bpy.data.objects.new(name, mesh)
            bpy.context.collection.objects.link(obj)
            return obj

        # split by bridge intervals: road on ground vs bridge deck is drawn separately
        # include boundary samples to avoid visible gaps between road and bridge deck
        current = []
        prev_on_bridge = False
        for i, s in enumerate(samples):
            on_bridge = is_on_bridge(profile["id"], s["s"], bridge_intervals_all) is not None
            if not on_bridge:
                if prev_on_bridge and current == [] and i > 0:
                    # include last bridge sample as overlap
                    current.append(samples[i - 1])
                current.append(s)
            else:
                if not prev_on_bridge and current:
                    # include first bridge sample as overlap
                    current.append(s)
                    obj = add_ribbon(current, f"Road_{profile['id']}_{len(objs)}")
                    if obj:
                        objs.append(obj)
                    current = []
                elif current:
                    obj = add_ribbon(current, f"Road_{profile['id']}_{len(objs)}")
                    if obj:
                        objs.append(obj)
                    current = []
            prev_on_bridge = on_bridge
        if len(current) >= 2:
            obj = add_ribbon(current, f"Road_{profile['id']}_{len(objs)}")
            if obj:
                objs.append(obj)

    # material (supports per-segment color from scene.json, e.g. red Mall road)
    seg_colors = {s.get("id"): s.get("color") for s in scene.get("cityforge", {}).get("networks", {}).get("roads", {}).get("segments", [])}
    mats = {}
    default_mat = bpy.data.materials.new(name="RoadMaterial")
    default_mat.use_nodes = True
    bsdf = default_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.18, 0.18, 0.20, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.85
    for obj in objs:
        if obj.name.startswith("Road_"):
            # name format: Road_<segment_id>_<index> (segment_id may contain underscores)
            rest = obj.name[len("Road_"):]
            seg_id = rest.rsplit("_", 1)[0] if "_" in rest else rest
            c = seg_colors.get(seg_id)
            mat = default_mat
            if c:
                if c not in mats:
                    m = bpy.data.materials.new(name=f"RoadMaterial_{seg_id}")
                    m.use_nodes = True
                    b = m.node_tree.nodes.get("Principled BSDF")
                    if b:
                        b.inputs["Base Color"].default_value = (*hex_to_rgb(c), 1.0)
                        b.inputs["Roughness"].default_value = 0.85
                    mats[c] = m
                mat = mats[c]
            obj.data.materials.append(mat)
            for p in obj.data.polygons:
                p.use_smooth = False
    return objs


def build_bridges(scene: dict, road_profiles: list[dict], bridge_intervals_all: list[dict]) -> list[bpy.types.Object]:
    objs = []
    deck_mat = bpy.data.materials.new(name="BridgeDeckMaterial")
    deck_mat.use_nodes = True
    bsdf = deck_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.35, 0.34, 0.33, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.7

    pier_mat = bpy.data.materials.new(name="BridgePierMaterial")
    pier_mat.use_nodes = True
    bsdf = pier_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.45, 0.45, 0.46, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.8

    rail_mat = bpy.data.materials.new(name="BridgeRailMaterial")
    rail_mat.use_nodes = True
    bsdf = rail_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.15, 0.15, 0.16, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.5

    for iv in bridge_intervals_all:
        profile = next((p for p in road_profiles if p["id"] == iv["profile_id"]), None)
        if profile is None:
            continue
        samples = [s for s in profile["samples"] if iv["s0"] - 1e-6 <= s["s"] <= iv["s1"] + 1e-6]
        if len(samples) < 2:
            continue
        hw = profile["width"] / 2.0
        deck_th = float(iv.get("deck_thickness", 0.5))

        # deck ribbon (top surface)
        verts = []
        faces = []
        for i, s in enumerate(samples):
            tx, tz = s["tangent"]
            nxn, nzn = -tz, tx
            x, z, y = s["x"], s["z"], s["y"] + 0.05
            verts.append((x + nxn * hw, z + nzn * hw, y))
            verts.append((x - nxn * hw, z - nzn * hw, y))
            if i > 0:
                b = len(verts) - 4
                faces.append((b, b + 1, b + 3, b + 2))
        mesh = bpy.data.meshes.new(f"BridgeDeck_{iv['bridge'].get('id','bridge')}")
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(deck_mat)
        for p in obj.data.polygons:
            p.use_smooth = False
        objs.append(obj)

        # piers
        piers_cfg = iv.get("piers", {}) or {}
        every = float(piers_cfg.get("every", 18))
        pw = float(piers_cfg.get("width", 1.2))
        pd = float(piers_cfg.get("depth", 1.2))
        max_h = float(piers_cfg.get("maxHeight", 30))
        s = iv["s0"] + every / 2
        pier_idx = 0
        while s <= iv["s1"] - 1e-6:
            xz_proj = None
            # interpolate point on path
            for i in range(1, len(samples)):
                a, b = samples[i - 1], samples[i]
                if s <= b["s"] or i == len(samples) - 1:
                    t = clamp((s - a["s"]) / max(1e-6, b["s"] - a["s"]), 0.0, 1.0)
                    x = a["x"] + (b["x"] - a["x"]) * t
                    z = a["z"] + (b["z"] - a["z"]) * t
                    y = a["y"] + (b["y"] - a["y"]) * t
                    xz_proj = (x, z, y)
                    break
            if xz_proj is not None:
                x, z, deck_y = xz_proj
                ground_y = base_terrain_height(x, z, scene)
                pier_h = deck_y - ground_y
                if 0.5 < pier_h < max_h:
                    pier = _add_box(
                        f"BridgePier_{iv['bridge'].get('id','bridge')}_{pier_idx}",
                        (x, z, ground_y + pier_h / 2 - deck_th / 2),
                        (pw, pd, pier_h),
                        material=pier_mat,
                    )
                    objs.append(pier)
                    pier_idx += 1
            s += every

        # railings
        if iv.get("railings", True):
            for side in (-1, 1):
                rv = []
                rf = []
                for i, sp in enumerate(samples):
                    tx, tz = sp["tangent"]
                    nxn, nzn = -tz, tx
                    x = sp["x"] + nxn * hw * side
                    z = sp["z"] + nzn * hw * side
                    y0 = sp["y"] + 0.05
                    y1 = y0 + 1.0
                    rv.append((x, z, y0))
                    rv.append((x, z, y1))
                    if i > 0:
                        b = len(rv) - 4
                        rf.append((b, b + 1, b + 3, b + 2))
                rmesh = bpy.data.meshes.new(f"BridgeRail_{iv['bridge'].get('id','bridge')}_{'L' if side<0 else 'R'}")
                rmesh.from_pydata(rv, [], rf)
                rmesh.update()
                robj = bpy.data.objects.new(rmesh.name, rmesh)
                bpy.context.collection.objects.link(robj)
                robj.data.materials.append(rail_mat)
                objs.append(robj)

    return objs


# -----------------------------
# Buildings
# -----------------------------

def _rotate_xz(x: float, z: float, yaw_deg: float) -> tuple[float, float]:
    a = math.radians(yaw_deg)
    ca, sa = math.cos(a), math.sin(a)
    return (x * ca - z * sa, x * sa + z * ca)


def _building_footprint(b: dict) -> list[tuple[float, float]]:
    if b.get("footprint"):
        return [(float(p["x"]), float(p["z"])) for p in b["footprint"]]
    w = float(b.get("width", 12.0))
    l = float(b.get("length", 20.0))
    px = float(b.get("position", {}).get("x", 0.0))
    pz = float(b.get("position", {}).get("z", 0.0))
    yaw = float(b.get("rotation", 0.0))
    hw, hl = w / 2.0, l / 2.0
    local = [(-hw, -hl), (hw, -hl), (hw, hl), (-hw, hl)]
    out = []
    for x, z in local:
        rx, rz = _rotate_xz(x, z, yaw)
        out.append((px + rx, pz + rz))
    return out


def _terrain_height_at_footprint(fp: list[tuple[float, float]], scene: dict) -> float:
    xs = [p[0] for p in fp]
    zs = [p[1] for p in fp]
    cx = sum(xs) / len(xs)
    cz = sum(zs) / len(zs)
    samples = [(cx, cz)] + fp
    return max(base_terrain_height(x, z, scene) for x, z in samples)


def _add_box(name: str, location: tuple[float, float, float], scale: tuple[float, float, float], rotation=(0, 0, 0), material=None):
    # Fast path: direct mesh creation (no bpy.ops) for scenes with many boxes.
    import bmesh
    from mathutils import Euler, Matrix
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = scale
    mat = (
        Matrix.Translation(location)
        @ Euler(rotation, 'XYZ').to_matrix().to_4x4()
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    return obj


def build_residential_multistory(b: dict, scene: dict) -> list[bpy.types.Object]:
    objs = []
    fp = _building_footprint(b)
    if len(fp) < 4:
        return objs
    n = len(fp)
    floors = int(b.get("floorsCount", 1))
    floor_h = float(b.get("floorHeight", 3.0))
    base_y = float(b.get("baseY", _terrain_height_at_footprint(fp, scene)))
    total_h = floors * floor_h
    wall_color = hex_to_rgb(b.get("wallColor", "#c8ccd2"))
    params = b.get("params", {}) or {}

    # Materials
    wall_mat = bpy.data.materials.new(name=f"Mat_{b.get('id','bld')}")
    wall_mat.use_nodes = True
    bsdf = wall_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*wall_color, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.75

    slab_mat = bpy.data.materials.new(name=f"Slab_{b.get('id','bld')}")
    slab_mat.use_nodes = True
    sbsdf = slab_mat.node_tree.nodes.get("Principled BSDF")
    if sbsdf:
        sbsdf.inputs["Base Color"].default_value = (0.72, 0.72, 0.74, 1.0)
        sbsdf.inputs["Roughness"].default_value = 0.85

    stair_mat = bpy.data.materials.new(name=f"Stair_{b.get('id','bld')}")
    stair_mat.use_nodes = True
    stbsdf = stair_mat.node_tree.nodes.get("Principled BSDF")
    if stbsdf:
        stbsdf.inputs["Base Color"].default_value = (0.55, 0.55, 0.58, 1.0)
        stbsdf.inputs["Roughness"].default_value = 0.8

    door_mat = bpy.data.materials.new(name=f"Door_{b.get('id','bld')}")
    door_mat.use_nodes = True
    dbsdf = door_mat.node_tree.nodes.get("Principled BSDF")
    if dbsdf:
        dbsdf.inputs["Base Color"].default_value = (0.2, 0.16, 0.12, 1.0)
        dbsdf.inputs["Roughness"].default_value = 0.6

    window_mat = bpy.data.materials.new(name=f"Win_{b.get('id','bld')}")
    window_mat.use_nodes = True
    wbsdf = window_mat.node_tree.nodes.get("Principled BSDF")
    if wbsdf:
        wbsdf.inputs["Base Color"].default_value = (0.45, 0.62, 0.78, 1.0)
        wbsdf.inputs["Roughness"].default_value = 0.05
        if "Alpha" in wbsdf.inputs:
            wbsdf.inputs["Alpha"].default_value = 0.25
        if "Transmission Weight" in wbsdf.inputs:
            wbsdf.inputs["Transmission Weight"].default_value = 0.6
        if "IOR" in wbsdf.inputs:
            wbsdf.inputs["IOR"].default_value = 1.45
    if hasattr(window_mat, "blend_method"):
        window_mat.blend_method = 'BLEND'
    if hasattr(window_mat, "shadow_method"):
        window_mat.shadow_method = 'HASHED'

    # Building local frame from footprint (assume rectangle in order)
    p0, p1, p3 = fp[0], fp[1], fp[3]
    vx, vz = p1[0] - p0[0], p1[1] - p0[1]
    ux, uz = p3[0] - p0[0], p3[1] - p0[1]
    len_x = math.sqrt(vx * vx + vz * vz) or 1.0
    len_z = math.sqrt(ux * ux + uz * uz) or 1.0
    tx_x, tx_z = vx / len_x, vz / len_x  # local +X along edge 0
    tz_x, tz_z = ux / len_z, uz / len_z  # local +Z along edge 3->0
    origin = p0

    def to_world(lx: float, lz: float, y: float) -> tuple[float, float, float]:
        return (origin[0] + tx_x * lx + tz_x * lz, origin[1] + tx_z * lx + tz_z * lz, y)

    def to_world_rot() -> tuple[float, float, float]:
        return (0.0, 0.0, math.atan2(tx_z, tx_x))

    # Entrance and stairs config (in local coords: x along width/edge0, z along length)
    ent = params.get("entrance", {}) or {}
    ent_edge = int(ent.get("edge", 0))
    ent_offset = float(ent.get("offset", 2.0))
    ent_w = float(ent.get("width", 1.4))
    ent_h = float(ent.get("height", 2.4))

    stairs = params.get("stairs", {}) or {}
    st_off_x = float(stairs.get("offset", 6.0))
    st_off_z = float(stairs.get("offsetZ", 1.0))
    st_w = float(stairs.get("openingWidth", stairs.get("width", 2.6)))
    st_l = float(stairs.get("openingLength", stairs.get("length", 4.6)))
    st_w = min(st_w, len_x - 1.0)
    st_l = min(st_l, len_z - 1.0)
    st_off_x = clamp(st_off_x, 0.2, max(0.2, len_x - st_w - 0.2))
    st_off_z = clamp(st_off_z, 0.2, max(0.2, len_z - st_l - 0.2))

    elev = params.get("elevator", {}) or {}
    el_off_x = float(elev.get("offset", 11.5))
    el_off_z = float(elev.get("offsetZ", 1.0))
    el_w = float(elev.get("width", 2.4))
    el_l = float(elev.get("length", 2.4))
    el_dw = float(elev.get("doorWidth", 1.1))
    el_dh = float(elev.get("doorHeight", 2.2))
    el_w = min(el_w, len_x - 1.0)
    el_l = min(el_l, len_z - 1.0)
    el_off_x = clamp(el_off_x, 0.2, max(0.2, len_x - el_w - 0.2))
    el_off_z = clamp(el_off_z, 0.2, max(0.2, len_z - el_l - 0.2))
    has_elevator = bool(params.get("elevator"))

    win_spacing = float(params.get("windowSpacing", 3.0))
    win_w = float(params.get("windowWidth", 1.2))
    win_h = float(params.get("windowHeight", 1.6))
    sill = float(params.get("sillHeight", 0.9))

    # Walls: build per edge, split for door/window openings
    wall_th = 0.25
    for i in range(n):
        j = (i + 1) % n
        x1, z1 = fp[i]
        x2, z2 = fp[j]
        dx, dz = x2 - x1, z2 - z1
        edge_len = math.sqrt(dx * dx + dz * dz)
        if edge_len < 1e-6:
            continue
        etx, etz = dx / edge_len, dz / edge_len
        enx, enz = -etz, etx
        rot = (0, 0, math.atan2(etz, etx))

        # door opening on selected edge at ground floor
        openings = []
        door_openings = []
        window_openings = []
        if i == ent_edge:
            door_op = {"y0": base_y, "y1": base_y + ent_h, "d0": ent_offset, "d1": ent_offset + ent_w}
            openings.append(door_op)
            door_openings.append(door_op)

        # window openings
        count = max(1, int(edge_len // win_spacing))
        margin = (edge_len - count * win_spacing) / 2.0 + win_spacing / 2.0
        for f in range(floors):
            wy0 = base_y + f * floor_h + sill
            wy1 = wy0 + win_h
            if wy1 > base_y + total_h - 0.2:
                continue
            for k in range(count):
                d = margin + k * win_spacing
                if i == ent_edge and f == 0 and ent_offset - 0.4 <= d <= ent_offset + ent_w + 0.4:
                    continue
                wop = {"y0": wy0, "y1": wy1, "d0": d - win_w / 2, "d1": d + win_w / 2}
                openings.append(wop)
                window_openings.append(wop)

        # Build wall panels around openings by vertical/horizontal splits
        panels = [(base_y, base_y + total_h, 0.0, edge_len)]
        for op in openings:
            new_panels = []
            for y0, y1, d0, d1 in panels:
                # split by opening: left, right, above, below
                od0, od1 = max(d0, op["d0"]), min(d1, op["d1"])
                oy0, oy1 = max(y0, op["y0"]), min(y1, op["y1"])
                if od1 <= od0 or oy1 <= oy0:
                    new_panels.append((y0, y1, d0, d1))
                    continue
                if d0 < od0:
                    new_panels.append((y0, y1, d0, od0))
                if od1 < d1:
                    new_panels.append((y0, y1, od1, d1))
                if y0 < oy0:
                    new_panels.append((y0, oy0, od0, od1))
                if oy1 < y1:
                    new_panels.append((oy1, y1, od0, od1))
            panels = new_panels

        for y0, y1, d0, d1 in panels:
            pw = d1 - d0
            ph = y1 - y0
            if pw <= 0.05 or ph <= 0.05:
                continue
            cx = x1 + etx * (d0 + pw / 2) + enx * 0.0
            cz = z1 + etz * (d0 + pw / 2) + enz * 0.0
            cy = (y0 + y1) / 2
            objs.append(_add_box(f"Wall_{b.get('id','bld')}_{i}", (cx, cz, cy), (pw, wall_th, ph), rot, wall_mat))

        # door panel (open)
        for op in door_openings:
            od0, od1 = max(0.0, op["d0"]), min(edge_len, op["d1"])
            oy0, oy1 = op["y0"], op["y1"]
            pw = od1 - od0
            ph = oy1 - oy0
            if pw > 0 and ph > 0:
                leaf_w = pw * 0.95
                leaf_t = 0.08
                leaf_h = ph * 0.98
                hinge_d = od0 + (pw - leaf_w) / 2
                # Open inward by 90 degrees around hinge on the left side
                hinge_x = x1 + etx * hinge_d
                hinge_z = z1 + etz * hinge_d
                inward_x, inward_z = enx, enz  # en is interior normal; door opens inward, seated at hinge
                cx = hinge_x + inward_x * (leaf_w / 2)
                cz = hinge_z + inward_z * (leaf_w / 2)
                cy = (oy0 + oy1) / 2
                door_rot = (0, 0, math.atan2(inward_z, inward_x))
                objs.append(_add_box(f"Door_{b.get('id','bld')}", (cx, cz, cy), (leaf_w, leaf_t, leaf_h), door_rot, door_mat))
                # door frame seated into wall opening (never detached)
                frame_t = 0.08
                frame_w = 0.1
                fcx = x1 + etx * ((od0 + od1) / 2)
                fcz = z1 + etz * ((od0 + od1) / 2)
                for side_d in (od0 + frame_w / 2, od1 - frame_w / 2):
                    fx = x1 + etx * side_d
                    fz = z1 + etz * side_d
                    objs.append(_add_box(f"DoorFrame_{b.get('id','bld')}", (fx, fz, (oy0 + oy1) / 2),
                                         (frame_w, wall_th + 0.04, ph), rot, door_mat))
                objs.append(_add_box(f"DoorFrame_{b.get('id','bld')}", (fcx, fcz, oy1 - frame_w / 2),
                                     (pw, wall_th + 0.04, frame_w), rot, door_mat))

        # window glass seated inside each wall opening
        for wi, op in enumerate(window_openings):
            od0, od1 = max(0.0, op["d0"]), min(edge_len, op["d1"])
            oy0, oy1 = op["y0"], op["y1"]
            pw = od1 - od0
            ph = oy1 - oy0
            if pw <= 0.05 or ph <= 0.05:
                continue
            gx = x1 + etx * ((od0 + od1) / 2)
            gz = z1 + etz * ((od0 + od1) / 2)
            gy = (oy0 + oy1) / 2
            objs.append(_add_box(f"Win_{b.get('id','bld')}_{i}_{wi}", (gx, gz, gy),
                                 (pw - 0.06, 0.06, ph - 0.06), rot, window_mat))
            # thin frame around glass seated into wall
            ft = 0.07
            for sd in (od0 + ft / 2, od1 - ft / 2):
                objs.append(_add_box(f"WinFrame_{b.get('id','bld')}_{i}_{wi}",
                                     (x1 + etx * sd, z1 + etz * sd, gy),
                                     (ft, wall_th + 0.02, ph), rot, slab_mat))
            for sy in (oy0 + ft / 2, oy1 - ft / 2):
                objs.append(_add_box(f"WinFrame_{b.get('id','bld')}_{i}_{wi}",
                                     (gx, gz, sy), (pw, wall_th + 0.02, ft), rot, slab_mat))

    def subtract_opening(rects, ox0, oz0, ox1, oz1):
        out = []
        for rx0, rz0, rx1, rz1 in rects:
            ix0, iz0 = max(rx0, ox0), max(rz0, oz0)
            ix1, iz1 = min(rx1, ox1), min(rz1, oz1)
            if ix1 <= ix0 or iz1 <= iz0:
                out.append((rx0, rz0, rx1, rz1))
                continue
            if rz0 < iz0:
                out.append((rx0, rz0, rx1, iz0))
            if iz1 < rz1:
                out.append((rx0, iz1, rx1, rz1))
            if rx0 < ix0:
                out.append((rx0, iz0, ix0, iz1))
            if ix1 < rx1:
                out.append((ix1, iz0, rx1, iz1))
        return out

    # Floor slabs with stair/elevator openings
    slab_th = 0.2
    for f in range(1, floors):
        sy = base_y + f * floor_h
        rects = [(0.0, 0.0, len_x, len_z)]
        rects = subtract_opening(rects, st_off_x, st_off_z, st_off_x + st_w, st_off_z + st_l)
        if has_elevator:
            rects = subtract_opening(rects, el_off_x, el_off_z, el_off_x + el_w, el_off_z + el_l)
        for ri, (rx0, rz0, rx1, rz1) in enumerate(rects):
            rw = rx1 - rx0
            rl = rz1 - rz0
            if rw <= 0.05 or rl <= 0.05:
                continue
            cx_l = rx0 + rw / 2
            cz_l = rz0 + rl / 2
            wx, wz, wy = to_world(cx_l, cz_l, sy - slab_th / 2)
            objs.append(_add_box(f"Slab_{b.get('id','bld')}_{f}_{ri}", (wx, wz, wy), (rw, rl, slab_th), to_world_rot(), slab_mat))

    # Ground floor slab
    g_rects = [(0.0, 0.0, len_x, len_z)]
    if has_elevator:
        g_rects = subtract_opening(g_rects, el_off_x, el_off_z, el_off_x + el_w, el_off_z + el_l)
    for ri, (rx0, rz0, rx1, rz1) in enumerate(g_rects):
        rw = rx1 - rx0
        rl = rz1 - rz0
        if rw <= 0.05 or rl <= 0.05:
            continue
        wx, wz, wy = to_world(rx0 + rw / 2, rz0 + rl / 2, base_y + 0.02)
        # slightly larger than walls so foundation reads as a plinth, still overlapping wall base
        objs.append(_add_box(f"SlabBase_{b.get('id','bld')}_{ri}", (wx, wz, wy), (rw + 0.24, rl + 0.24, 0.4), to_world_rot(), slab_mat))

    # Stair flights between floors
    steps_per_flight = 10
    step_h = floor_h / steps_per_flight
    step_d = st_l / steps_per_flight
    for f in range(floors - 1):
        y0 = base_y + f * floor_h
        for s in range(steps_per_flight):
            sy = y0 + s * step_h + step_h / 2
            sz_local = st_off_z + s * step_d + step_d / 2
            sx_local = st_off_x + st_w / 2
            wx, wz, wy = to_world(sx_local, sz_local, sy)
            objs.append(_add_box(
                f"Stair_{b.get('id','bld')}_{f}_{s}",
                (wx, wz, wy),
                (st_w - 0.04, step_d, step_h),
                to_world_rot(),
                stair_mat,
            ))

    # Elevator
    if has_elevator:
        elev_mat = bpy.data.materials.new(name=f"Elev_{b.get('id','bld')}")
        elev_mat.use_nodes = True
        ebsdf = elev_mat.node_tree.nodes.get("Principled BSDF")
        if ebsdf:
            ebsdf.inputs["Base Color"].default_value = (0.6, 0.62, 0.65, 1.0)
            ebsdf.inputs["Roughness"].default_value = 0.5
            if "Metallic" in ebsdf.inputs:
                ebsdf.inputs["Metallic"].default_value = 0.3

        elev_door_mat = bpy.data.materials.new(name=f"ElevDoor_{b.get('id','bld')}")
        elev_door_mat.use_nodes = True
        edbsdf = elev_door_mat.node_tree.nodes.get("Principled BSDF")
        if edbsdf:
            edbsdf.inputs["Base Color"].default_value = (0.45, 0.48, 0.52, 1.0)
            edbsdf.inputs["Roughness"].default_value = 0.35
            if "Metallic" in edbsdf.inputs:
                edbsdf.inputs["Metallic"].default_value = 0.5

        # Shaft walls (3 sides, door on +Z side)
        shaft_h = floors * floor_h
        wall_t = 0.12
        # back wall (-Z)
        wx, wz, wy = to_world(el_off_x + el_w / 2, el_off_z - wall_t / 2, base_y + shaft_h / 2)
        objs.append(_add_box(f"ElevShaft_{b.get('id','bld')}_back", (wx, wz, wy), (el_w + wall_t * 2, wall_t, shaft_h), to_world_rot(), elev_mat))
        # left wall
        wx, wz, wy = to_world(el_off_x - wall_t / 2, el_off_z + el_l / 2, base_y + shaft_h / 2)
        objs.append(_add_box(f"ElevShaft_{b.get('id','bld')}_left", (wx, wz, wy), (wall_t, el_l, shaft_h), to_world_rot(), elev_mat))
        # right wall
        wx, wz, wy = to_world(el_off_x + el_w + wall_t / 2, el_off_z + el_l / 2, base_y + shaft_h / 2)
        objs.append(_add_box(f"ElevShaft_{b.get('id','bld')}_right", (wx, wz, wy), (wall_t, el_l, shaft_h), to_world_rot(), elev_mat))
        # front wall (+Z) with door openings at each floor - build as panels
        for f in range(floors):
            fy0 = base_y + f * floor_h
            fy1 = fy0 + floor_h
            door_y0 = fy0
            door_y1 = fy0 + el_dh
            door_x0 = el_off_x + (el_w - el_dw) / 2
            door_x1 = door_x0 + el_dw
            # panels around door: left, right, top
            panels = []
            if door_x0 > el_off_x:
                panels.append((el_off_x, door_x0, fy0, fy1))
            if door_x1 < el_off_x + el_w:
                panels.append((door_x1, el_off_x + el_w, fy0, fy1))
            if door_y1 < fy1:
                panels.append((door_x0, door_x1, door_y1, fy1))
            for pi, (px0, px1, py0, py1) in enumerate(panels):
                pw, ph = px1 - px0, py1 - py0
                if pw <= 0.02 or ph <= 0.02:
                    continue
                wx, wz, wy = to_world(px0 + pw / 2, el_off_z + el_l + wall_t / 2, py0 + ph / 2)
                objs.append(_add_box(f"ElevShaft_{b.get('id','bld')}_front_{f}_{pi}", (wx, wz, wy), (pw, wall_t, ph), to_world_rot(), elev_mat))

            # floor door (closed)
            wx, wz, wy = to_world((door_x0 + door_x1) / 2, el_off_z + el_l + wall_t / 2, (door_y0 + door_y1) / 2)
            objs.append(_add_box(f"ElevatorDoor_{b.get('id','bld')}_{f}", (wx, wz, wy), (el_dw - 0.04, wall_t * 0.6, el_dh - 0.04), to_world_rot(), elev_door_mat))

        # Cabin (at floor 0 initially)
        cab_w = el_w - 0.15
        cab_l = el_l - 0.15
        cab_h = floor_h - 0.1
        cab_x = el_off_x + el_w / 2
        cab_z = el_off_z + el_l / 2
        cab_y = base_y + cab_h / 2
        # cabin floor
        wx, wz, wy = to_world(cab_x, cab_z, base_y + 0.05)
        objs.append(_add_box(f"ElevatorCabin_{b.get('id','bld')}_floor", (wx, wz, wy), (cab_w, cab_l, 0.1), to_world_rot(), elev_mat))
        # cabin ceiling
        wx, wz, wy = to_world(cab_x, cab_z, base_y + cab_h - 0.05)
        objs.append(_add_box(f"ElevatorCabin_{b.get('id','bld')}_ceil", (wx, wz, wy), (cab_w, cab_l, 0.1), to_world_rot(), elev_mat))
        # cabin back wall
        wx, wz, wy = to_world(cab_x, el_off_z + 0.08, base_y + cab_h / 2)
        objs.append(_add_box(f"ElevatorCabin_{b.get('id','bld')}_back", (wx, wz, wy), (cab_w, 0.08, cab_h), to_world_rot(), elev_mat))
        # cabin side walls
        wx, wz, wy = to_world(el_off_x + 0.08, cab_z, base_y + cab_h / 2)
        objs.append(_add_box(f"ElevatorCabin_{b.get('id','bld')}_left", (wx, wz, wy), (0.08, cab_l, cab_h), to_world_rot(), elev_mat))
        wx, wz, wy = to_world(el_off_x + el_w - 0.08, cab_z, base_y + cab_h / 2)
        objs.append(_add_box(f"ElevatorCabin_{b.get('id','bld')}_right", (wx, wz, wy), (0.08, cab_l, cab_h), to_world_rot(), elev_mat))
        # cabin door (front, closed initially)
        door_x0 = el_off_x + (el_w - el_dw) / 2
        door_x1 = door_x0 + el_dw
        wx, wz, wy = to_world((door_x0 + door_x1) / 2, el_off_z + el_l - 0.08, base_y + el_dh / 2)
        objs.append(_add_box(f"ElevatorCabin_{b.get('id','bld')}_door", (wx, wz, wy), (el_dw - 0.06, 0.06, el_dh - 0.04), to_world_rot(), elev_door_mat))

    # Roof
    roof = b.get("roof", {}) or {}
    roof_type = roof.get("type", "flat")
    parapet = float(roof.get("parapet", 0.4))
    roof_h = base_y + total_h
    if roof_type == "flat":
        # overlap wall top by 0.08 m so roof is never detached
        rv = [(x, z, roof_h - 0.08) for x, z in fp] + [(x, z, roof_h + parapet) for x, z in fp]
        rf = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            rf.append((i, j, j + n, i + n))
        rmesh = bpy.data.meshes.new(f"Roof_{b.get('id','bld')}")
        rmesh.from_pydata(rv, [], rf)
        rmesh.update()
        robj = bpy.data.objects.new(rmesh.name, rmesh)
        bpy.context.collection.objects.link(robj)
        rmat = bpy.data.materials.new(name=f"RoofMat_{b.get('id','bld')}")
        rmat.use_nodes = True
        rbsdf = rmat.node_tree.nodes.get("Principled BSDF")
        if rbsdf:
            rbsdf.inputs["Base Color"].default_value = (0.28, 0.28, 0.3, 1.0)
            rbsdf.inputs["Roughness"].default_value = 0.9
        robj.data.materials.append(rmat)
        objs.append(robj)

    return objs


def hex_to_rgb(hex_color) -> tuple[float, float, float]:
    if isinstance(hex_color, int):
        hex_color = f"#{hex_color:06x}"
    h = str(hex_color).lstrip('#')
    if len(h) != 6:
        return (0.8, 0.8, 0.8)
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (r, g, b)


def point_in_poly(x: float, z: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > z) != (zj > z)) and (x < (xj - xi) * (z - zi) / ((zj - zi) or 1e-9) + xi):
            inside = not inside
        j = i
    return inside


def dist_to_poly_boundary(x: float, z: float, poly: list[tuple[float, float]]) -> float:
    # positive outside distance to polygon edge; 0 inside
    if point_in_poly(x, z, poly):
        return 0.0
    best = float('inf')
    for i in range(len(poly)):
        x1, z1 = poly[i]
        x2, z2 = poly[(i + 1) % len(poly)]
        vx, vz = x2 - x1, z2 - z1
        wx, wz = x - x1, z - z1
        c2 = vx * vx + vz * vz
        t = 0.0 if c2 <= 1e-9 else clamp((wx * vx + wz * vz) / c2, 0.0, 1.0)
        cx, cz = x1 + vx * t, z1 + vz * t
        best = min(best, math.dist((x, z), (cx, cz)))
    return best


def build_building_pads(scene: dict) -> list[dict]:
    pads = []
    for b in scene.get("buildings", []):
        fp = _building_footprint(b)
        if len(fp) < 3:
            continue
        base_y = float(b.get("baseY", _terrain_height_at_footprint(fp, scene)))
        pads.append({
            "id": b.get("id"),
            "footprint": fp,
            "base_y": base_y,
            "blend": float(b.get("padBlend", 3.0)),
        })
    return pads


def apply_building_pads(x: float, z: float, h: float, pads: list[dict]) -> float:
    for pad in pads:
        fp = pad["footprint"]
        base_y = pad["base_y"]
        blend = max(0.5, float(pad["blend"]))
        if point_in_poly(x, z, fp):
            return base_y
        d = dist_to_poly_boundary(x, z, fp)
        if d < blend:
            t = smoothstep(d / blend)
            return base_y * (1 - t) + h * t
    return h


def build_palace_facade(b: dict, scene: dict) -> list[bpy.types.Object]:
    """Procedural palace facade block (East Front / Central Pavilion style).
    Params (all optional): arches[], windows{rows,cols,width,height,sillY,spacingX,spacingY},
    corniceHeight, plinthHeight, materialColor, accentColor.
    arches: [{x, width, height, depth?}] in local X offsets from building center.
    """
    import math
    objs = []
    bid = b.get("id", "palace")
    pos = b.get("position", {"x": 0, "z": 0})
    x0 = float(pos.get("x", 0))
    z0 = float(pos.get("z", 0))
    width = float(b.get("width", 40))
    length = float(b.get("length", 12))
    floors = int(b.get("floorsCount", 3))
    fh = float(b.get("floorHeight", 4.0))
    rot = float(b.get("rotation", 0))
    wall_h = floors * fh
    plinth_h = float(b.get("params", {}).get("plinthHeight", 0.6))
    cornice_h = float(b.get("params", {}).get("corniceHeight", 0.5))
    base_y = float(pos.get("y", 0))
    wall_color = hex_to_rgb(b.get("wallColor", "#d8d2c8"))
    accent_color = hex_to_rgb(b.get("params", {}).get("accentColor", "#cfc7ba"))
    # Wall material
    mat_wall = bpy.data.materials.new(name=f"Mat_{bid}_wall")
    mat_wall.use_nodes = True
    bsdf = mat_wall.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*wall_color, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.7
    # Accent material (columns/arches)
    mat_accent = bpy.data.materials.new(name=f"Mat_{bid}_accent")
    mat_accent.use_nodes = True
    bsdf2 = mat_accent.node_tree.nodes.get("Principled BSDF")
    if bsdf2:
        bsdf2.inputs["Base Color"].default_value = (*accent_color, 1.0)
        bsdf2.inputs["Roughness"].default_value = 0.65
    # Dark material (arch recesses)
    mat_dark = bpy.data.materials.new(name=f"Mat_{bid}_dark")
    mat_dark.use_nodes = True
    bsdf3 = mat_dark.node_tree.nodes.get("Principled BSDF")
    if bsdf3:
        bsdf3.inputs["Base Color"].default_value = (0.15, 0.15, 0.16, 1.0)
        bsdf3.inputs["Roughness"].default_value = 0.4
    # Glass material (windows)
    mat_glass = bpy.data.materials.new(name=f"Mat_{bid}_glass")
    mat_glass.use_nodes = True
    bsdf4 = mat_glass.node_tree.nodes.get("Principled BSDF")
    if bsdf4:
        bsdf4.inputs["Base Color"].default_value = (0.22, 0.30, 0.40, 1.0)
        bsdf4.inputs["Roughness"].default_value = 0.15
        if "Alpha" in bsdf4.inputs:
            bsdf4.inputs["Alpha"].default_value = 0.85
        if "Transmission Weight" in bsdf4.inputs:
            bsdf4.inputs["Transmission Weight"].default_value = 0.05
        if "IOR" in bsdf4.inputs:
            bsdf4.inputs["IOR"].default_value = 1.45

    def place(name, loc_local, scale, material, rot_local=(0,0,0)):
        # local coords: x along width, y along length(depth), z up
        lx, ly, lz = loc_local
        rx, ry = _rotate_xz(lx, ly, rot)
        o = _add_box(name, (x0 + rx, z0 + ry, base_y + lz), scale, rotation=(0,0,math.radians(rot)), material=material)
        objs.append(o)
        return o

    # plinth
    place(f"{bid}_plinth", (0, 0, plinth_h/2), (width/2, length/2, plinth_h/2), mat_accent)
    # main body
    body_h = wall_h
    place(f"{bid}_body", (0, 0, plinth_h + body_h/2), (width/2, length/2, body_h/2), mat_wall)
    # cornice
    place(f"{bid}_cornice", (0, 0, plinth_h + body_h + cornice_h/2), (width/2 + 0.2, length/2 + 0.2, cornice_h/2), mat_accent)

    params = b.get("params", {}) or {}
    # optional mansard/slate roof (as in Buckingham Palace reference)
    roof = params.get("roof") or {}
    roof_h = float(roof.get("height", 0) or 0)
    if roof_h > 0:
        roof_color = hex_to_rgb(roof.get("color", "#38424d"))
        mat_roof = bpy.data.materials.new(name=f"Mat_{bid}_roof")
        mat_roof.use_nodes = True
        bsdf_r = mat_roof.node_tree.nodes.get("Principled BSDF")
        if bsdf_r:
            bsdf_r.inputs["Base Color"].default_value = (*roof_color, 1.0)
            bsdf_r.inputs["Roughness"].default_value = 0.55
        roof_y = plinth_h + body_h + cornice_h
        # lower overhanging mansard tier + upper flattened cap (contiguous, no floating gap)
        place(f"{bid}_roof_lower", (0, 0, roof_y + roof_h * 0.25), (width/2 + 0.35, length/2 + 0.35, roof_h * 0.25), mat_roof)
        place(f"{bid}_roof_upper", (0, 0, roof_y + roof_h * 0.75), (width/2 - 0.6, length/2 - 0.6, roof_h * 0.25), mat_roof)
    # arches (ground openings)
    arches = params.get("arches", []) or []
    for i, arch in enumerate(arches):
        ax = float(arch.get("x", 0))
        aw = float(arch.get("width", 3.0))
        ah = float(arch.get("height", 4.2))
        ad = float(arch.get("depth", length/2 + 0.3))
        # opening as dark recess on front face (negative visual): place a dark box slightly protruding
        place(f"{bid}_arch_{i}", (ax, length/2 - 0.05, plinth_h + ah/2), (aw/2, 0.15, ah/2), mat_dark)
        # arch top lintel accent
        place(f"{bid}_archlintel_{i}", (ax, length/2 + 0.05, plinth_h + ah + 0.15), (aw/2 + 0.2, 0.15, 0.15), mat_accent)

    # windows grid
    win = params.get("windows", {}) or {}
    rows = int(win.get("rows", max(0, floors-1)))
    cols = int(win.get("cols", max(1, int(width/4))))
    ww = float(win.get("width", 1.4))
    wh = float(win.get("height", 2.0))
    sill0 = float(win.get("sillY", plinth_h + fh + 1.0))
    spacing_x = float(win.get("spacingX", width / (cols + 1)))
    spacing_y = float(win.get("spacingY", fh))
    start_x = - (cols - 1) * spacing_x / 2
    for r in range(rows):
        for c in range(cols):
            wx = start_x + c * spacing_x
            wy = length/2 + 0.06
            wz = sill0 + r * spacing_y + wh/2
            # skip windows that overlap arches on ground level
            if r == 0 and any(abs(wx - float(a.get("x",0))) < (float(a.get("width",3))/2 + ww/2) for a in arches):
                continue
            place(f"{bid}_win_{r}_{c}", (wx, wy, wz), (ww/2, 0.05, wh/2), mat_glass)

    # simple columns/pilasters
    for i, col in enumerate(params.get("columns", []) or []):
        cxp = float(col.get("x", 0))
        cy_off = float(col.get("yOffset", length/2 + 0.25))
        cr = float(col.get("radius", 0.35))
        ch = float(col.get("height", body_h))
        place(f"{bid}_col_{i}", (cxp, cy_off, plinth_h + ch/2), (cr, cr, ch/2), mat_accent)

    return objs


def _make_simple_material(name: str, color=(0.5, 0.5, 0.5), roughness=0.7, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = metallic
    return mat


def build_landscape_objects(scene: dict) -> list[bpy.types.Object]:
    """Build simple procedural meshes for landscapeObjects declared in building params."""
    import math
    objs: list[bpy.types.Object] = []

    mat_metal = _make_simple_material("Mat_land_metal", (0.35, 0.35, 0.38), 0.45, 0.2)
    mat_concrete = _make_simple_material("Mat_land_concrete", (0.62, 0.62, 0.60), 0.85, 0.0)
    mat_wood = _make_simple_material("Mat_land_wood", (0.45, 0.30, 0.18), 0.8, 0.0)
    mat_green = _make_simple_material("Mat_land_green", (0.18, 0.35, 0.16), 0.9, 0.0)
    mat_glass = _make_simple_material("Mat_land_glass", (0.65, 0.78, 0.88), 0.1, 0.0)

    def add_box(name, loc, scale, rot_deg=(0, 0, 0), material=None):
        o = _add_box(name, loc, scale, rotation=tuple(math.radians(v) for v in rot_deg), material=material)
        objs.append(o)
        return o

    def add_cyl(name, loc, radius, depth, rot_deg=(0, 0, 0), material=None):
        bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc,
                                            rotation=tuple(math.radians(v) for v in rot_deg))
        o = bpy.context.active_object
        o.name = name
        if material:
            o.data.materials.append(material)
        bpy.ops.object.shade_smooth()
        objs.append(o)
        return o

    def add_cone(name, loc, radius1, depth, rot_deg=(0, 0, 0), material=None):
        bpy.ops.mesh.primitive_cone_add(radius1=radius1, depth=depth, location=loc,
                                        rotation=tuple(math.radians(v) for v in rot_deg))
        o = bpy.context.active_object
        o.name = name
        if material:
            o.data.materials.append(material)
        bpy.ops.object.shade_smooth()
        objs.append(o)
        return o

    def add_sphere(name, loc, radius, material=None):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc)
        o = bpy.context.active_object
        o.name = name
        if material:
            o.data.materials.append(material)
        bpy.ops.object.shade_smooth()
        objs.append(o)
        return o

    for b in scene.get("buildings", []):
        params = b.get("params", {}) or {}
        los = params.get("landscapeObjects", []) or []
        for lo in los:
            oid = lo.get("id", "obj")
            model = lo.get("model", "concrete_pillar")
            pos = lo.get("position", {}) or {}
            rot = lo.get("rotation", {}) or {}
            x = float(pos.get("x", 0))
            y = float(pos.get("y", 0))
            z = float(pos.get("z", 0))
            rx = float(rot.get("x", 0))
            ry = float(rot.get("y", 0))
            rz = float(rot.get("z", 0))
            name = f"LO_{b.get('id','b')}_{oid}"

            if model == "lamp_post":
                add_cyl(name + "_pole", (x, z, y + 1.5), 0.06, 3.0, material=mat_metal)
                add_cyl(name + "_head", (x, z, y + 3.1), 0.18, 0.2, material=mat_metal)
                add_sphere(name + "_bulb", (x, z, y + 2.95), 0.12, material=mat_glass)
            elif model == "tree":
                add_cyl(name + "_trunk", (x, z, y + 2.2), 0.38, 4.4, material=mat_wood)
                add_cone(name + "_canopy", (x, z, y + 6.0), 2.8, 5.6, material=mat_green)
                add_cone(name + "_canopy2", (x, z, y + 8.2), 2.0, 4.0, material=mat_green)
                add_sphere(name + "_crown", (x, z, y + 9.6), 1.4, material=mat_green)
            elif model == "bench":
                add_box(name + "_seat", (x, z, y + 0.45), (0.9, 0.35, 0.06), rot_deg=(rx, rz, ry), material=mat_wood)
                add_box(name + "_back", (x, z - 0.28, y + 0.85), (0.9, 0.05, 0.35), rot_deg=(rx, rz, ry), material=mat_wood)
                add_box(name + "_leg1", (x - 0.7, z, y + 0.22), (0.05, 0.3, 0.22), rot_deg=(rx, rz, ry), material=mat_metal)
                add_box(name + "_leg2", (x + 0.7, z, y + 0.22), (0.05, 0.3, 0.22), rot_deg=(rx, rz, ry), material=mat_metal)
            elif model == "concrete_pillar":
                add_box(name, (x, z, y + 0.9), (0.25, 0.25, 0.9), rot_deg=(rx, rz, ry), material=mat_concrete)
            elif model == "bollard":
                add_cyl(name, (x, z, y + 0.45), 0.12, 0.9, material=mat_metal)
            elif model == "vent":
                add_box(name, (x, z, y + 0.35), (0.4, 0.4, 0.35), rot_deg=(rx, rz, ry), material=mat_metal)
            elif model == "ac_unit":
                add_box(name, (x, z, y + 0.4), (0.6, 0.35, 0.4), rot_deg=(rx, rz, ry), material=mat_metal)
            elif model == "barrier":
                add_box(name, (x, z, y + 0.45), (1.0, 0.25, 0.45), rot_deg=(rx, rz, ry), material=mat_concrete)
            elif model == "container":
                add_box(name, (x, z, y + 1.2), (1.2, 2.5, 1.2), rot_deg=(rx, rz, ry), material=mat_metal)
            elif model == "antenna":
                add_cyl(name + "_mast", (x, z, y + 2.0), 0.05, 4.0, material=mat_metal)
                add_box(name + "_base", (x, z, y + 0.2), (0.3, 0.3, 0.2), material=mat_concrete)
            elif model == "water_tank":
                add_cyl(name, (x, z, y + 0.9), 0.7, 1.8, material=mat_metal)
            elif model == "wire_spool":
                add_cyl(name, (x, z, y + 0.5), 0.6, 1.0, material=mat_wood)
            elif model == "market_stall":
                add_box(name + "_base", (x, z, y + 0.5), (1.2, 0.8, 0.5), rot_deg=(rx, rz, ry), material=mat_wood)
                add_box(name + "_roof", (x, z, y + 2.1), (1.3, 0.9, 0.05), rot_deg=(rx, rz, ry), material=mat_metal)
                add_cyl(name + "_p1", (x - 1.0, z - 0.6, y + 1.3), 0.05, 1.6, material=mat_metal)
                add_cyl(name + "_p2", (x + 1.0, z - 0.6, y + 1.3), 0.05, 1.6, material=mat_metal)
                add_cyl(name + "_p3", (x - 1.0, z + 0.6, y + 1.3), 0.05, 1.6, material=mat_metal)
                add_cyl(name + "_p4", (x + 1.0, z + 0.6, y + 1.3), 0.05, 1.6, material=mat_metal)
            elif model == "av_pad":
                add_box(name, (x, z, y + 0.05), (1.5, 1.5, 0.05), rot_deg=(rx, rz, ry), material=mat_concrete)
            else:
                # fallback simple marker
                add_box(name, (x, z, y + 0.5), (0.3, 0.3, 0.5), rot_deg=(rx, rz, ry), material=mat_concrete)

    print(f"[landscapeObjects] built {len(objs)} mesh objects")
    return objs


def build_buildings(scene: dict) -> list[bpy.types.Object]:
    objs = []
    for b in scene.get("buildings", []):
        btype = b.get("buildingType", "residential_multistory")
        if btype == "residential_multistory":
            objs.extend(build_residential_multistory(b, scene))
        elif btype in ("palace_facade", "palace_block"):
            objs.extend(build_palace_facade(b, scene))
        else:
            print(f"[buildings] unsupported buildingType={btype}, skipping {b.get('id')}")
    return objs


# -----------------------------
# Camera / render / export
# -----------------------------

def setup_camera_and_light(scene: dict) -> None:
    preview = scene.get("preview", {}) or {}
    city = scene.get("cityforge", {})
    bounds = city.get("world", {}).get("bounds", {})
    bmin = bounds.get("min", [-256, -256, -40])
    bmax = bounds.get("max", [256, 256, 120])
    cx = (bmin[0] + bmax[0]) / 2
    cy = (bmin[1] + bmax[1]) / 2
    cz = (bmin[2] + bmax[2]) / 2

    cam_cfg = preview.get("camera", {}) or {}
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    bpy.context.collection.objects.link(cam)
    if cam_cfg:
        cam.location = tuple(cam_cfg.get("position", [cx + 360, cy - 320, cz + 240]))
        target = tuple(cam_cfg.get("target", [cx, cy, cz]))
        cam_data.lens = float(cam_cfg.get("lens", 50.0))
    else:
        cam.location = (cx + 360, cy - 320, cz + 240)
        target = (cx, cy, cz)
    direction = (target[0] - cam.location.x, target[1] - cam.location.y, target[2] - cam.location.z)
    import mathutils
    vec = mathutils.Vector(direction).normalized()
    cam.rotation_euler = vec.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam

    sun_cfg = preview.get("sun", {}) or {}
    sun_data = bpy.data.lights.new("Sun", type='SUN')
    sun_data.energy = float(sun_cfg.get("energy", 3.0))
    sun = bpy.data.objects.new("Sun", sun_data)
    bpy.context.collection.objects.link(sun)
    sun_rot = sun_cfg.get("rotation", [55, -20, 35])
    sun.rotation_euler = tuple(math.radians(float(v)) for v in sun_rot)

    fill_cfg = preview.get("fill", {}) or {}
    fill = bpy.data.lights.new("Fill", type='AREA')
    fill.energy = float(fill_cfg.get("energy", 500.0))
    if hasattr(fill, "size"):
        fill.size = float(fill_cfg.get("size", 250.0))
    fill_obj = bpy.data.objects.new("Fill", fill)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.location = tuple(fill_cfg.get("location", [cx - 200, cy + 200, cz + 180]))
    fill_rot = fill_cfg.get("rotation", [60, 0, -135])
    fill_obj.rotation_euler = tuple(math.radians(float(v)) for v in fill_rot)

    world_color = preview.get("worldColor")
    if world_color:
        world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
        bpy.context.scene.world = world
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        if bg:
            r, g, b = hex_to_rgb(world_color)
            bg.inputs["Color"].default_value = (r, g, b, 1.0)
            bg.inputs["Strength"].default_value = 1.0


def export_glb(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        use_selection=False,
        export_apply=True,
        export_yup=True,
    )


def render_preview(path: Path, scene_data: dict | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    preview = (scene_data or {}).get("preview", {}) or {}
    engine = preview.get("engine", "BLENDER_WORKBENCH")
    try:
        scene.render.engine = engine
    except TypeError:
        print(f"[render] engine {engine} unavailable, falling back to BLENDER_EEVEE")
        scene.render.engine = 'BLENDER_EEVEE'
    res = preview.get("resolution", [1600, 900])
    scene.render.resolution_x = int(res[0])
    scene.render.resolution_y = int(res[1])
    scene.render.resolution_percentage = 100
    samples = preview.get("samples")
    if samples and hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = int(samples)
    scene.render.filepath = str(path)
    scene.render.image_settings.file_format = 'PNG'
    if hasattr(scene, 'display_settings'):
        scene.display_settings.display_device = 'sRGB'
    bpy.ops.render.render(write_still=True)


def save_blend(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path))


# -----------------------------
# Main
# -----------------------------

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("scene_dir", type=Path, help="Path to scene directory containing scene.json")
    ap.add_argument("--no-render", action="store_true")
    args = ap.parse_args()

    scene_dir = args.scene_dir.resolve()
    data = load_scene(scene_dir)

    imports = get_imports(data)
    if imports:
        clear_scene()
        imported = import_scene_glbs(scene_dir, data)
        setup_camera_and_light(data)
        save_blend(scene_dir / "scene.blend")
        if not args.no_render:
            render_preview(scene_dir / "render.png", data)
        print("SCENE:", scene_dir)
        print("IMPORTED_MODELS:", imported)
        print("OBJECTS:", len(bpy.data.objects))
        print("GLB (source, untouched):", scene_dir / "scene.glb")
        print("BLEND:", scene_dir / "scene.blend")
        print("RENDER:", scene_dir / "render.png")
        return

    clear_scene()

    road_profiles = build_road_profiles(data)
    bridge_intervals_all = bridge_intervals(data, road_profiles)
    apply_bridge_clearances(data, road_profiles, bridge_intervals_all)
    building_pads = build_building_pads(data)

    terrain = build_terrain(data, road_profiles, bridge_intervals_all, building_pads)
    terrain.name = "Terrain"
    rivers = build_river(data)
    roads = build_roads(data, road_profiles, bridge_intervals_all)
    bridges = build_bridges(data, road_profiles, bridge_intervals_all)
    buildings = build_buildings(data)
    landscape = build_landscape_objects(data)

    # --- Simple AABB collider collection for palace_facade + landscape objects ---
    # Format matches viewer/walk-collision.json expectations:
    #   walls: AABB boxes [minX,minY,minZ,maxX,maxY,maxZ]
    #   obstacles: boxes [cx,cz,halfX,halfZ,angleY,minY,maxY] (angleY=0 for axis-aligned)
    import json, math
    # Path is already imported at module level (from pathlib import Path)

    def box_from_object(obj) -> list | None:
        """Return [minX,minY,minZ,maxX,maxY,maxZ] for an object's world AABB, or None."""
        try:
            me = obj.data
            if not me:
                return None
            mat = obj.matrix_world
            verts = [mat @ v.co for v in me.vertices]
            xs = [v.x for v in verts]; ys = [v.y for v in verts]; zs = [v.z for v in verts]
            return [min(xs), min(ys), min(zs), max(xs), max(ys), max(zs)]
        except Exception:
            return None

    def simple_aabb_for_palace(data: dict, out_path: Path, landscape_objs: list | None = None):
        walls = []
        obstacles = []
        for b in data.get("cityforge", {}).get("instances", []) + data.get("buildings", []):
            btype = b.get("buildingType", "")
            if btype != "palace_facade":
                continue
            pos = b.get("position", {"x":0,"z":0})
            width = float(b.get("width", 40))
            length = float(b.get("length", 12))
            floors = int(b.get("floorsCount", 3))
            fh = float(b.get("floorHeight", 4.0))
            rot = float(b.get("rotation", 0))
            base_y = float(pos.get("y", 0))
            plinth_h = float(b.get("params", {}).get("plinthHeight", 0.6))
            cornice_h = float(b.get("params", {}).get("corniceHeight", 0.5))
            wall_h = floors * fh
            hw = width / 2
            hl = length / 2
            cx = float(pos.get("x", 0))
            cz = float(pos.get("z", 0))
            # Main body wall AABB
            walls.append([cx - hw - 1, base_y, cz - hl - 1, cx + hw + 1, base_y + wall_h + 1, cz + hl + 1])
            # Columns as obstacles
            for col in b.get("params", {}).get("columns", []) or []:
                cxp = float(col.get("x", 0))
                cr = float(col.get("radius", 0.35))
                ch = float(col.get("height", wall_h))
                obstacles.append([cx + cxp, cz + length/2 + 0.25, cr, cr, 0, base_y + plinth_h, base_y + plinth_h + ch])
            # Cornice
            cw = width + 2
            ch_c = cornice_h
            walls.append([cx - cw/2 - 1, base_y + wall_h + plinth_h, cz - hl - 1, cx + cw/2 + 1, base_y + wall_h + plinth_h + ch_c, cz + hl + 1])

        # Landscape objects as obstacles (from JSON positions, simple AABB approximation)
        for b in data.get("cityforge", {}).get("instances", []) + data.get("buildings", []):
            params = b.get("params", {}) or {}
            for lo in params.get("landscapeObjects", []) or []:
                pos = lo.get("position", {}) or {}
                x = float(pos.get("x", 0))
                y = float(pos.get("y", 0))
                z = float(pos.get("z", 0))
                model = lo.get("model", "concrete_pillar")
                # approximate sizes per model (halfX, halfZ, minY, maxY)
                sizes = {
                    "lamp_post": (0.2, 0.2, 0.0, 3.2),
                    "tree": (0.8, 0.8, 0.0, 4.5),
                    "bench": (1.0, 0.45, 0.0, 1.2),
                    "concrete_pillar": (0.3, 0.3, 0.0, 1.8),
                    "bollard": (0.15, 0.15, 0.0, 0.9),
                    "vent": (0.45, 0.45, 0.0, 0.7),
                    "ac_unit": (0.65, 0.4, 0.0, 0.8),
                    "barrier": (1.1, 0.3, 0.0, 0.9),
                    "container": (1.3, 2.6, 0.0, 2.4),
                    "antenna": (0.35, 0.35, 0.0, 4.2),
                    "water_tank": (0.75, 0.75, 0.0, 1.8),
                    "wire_spool": (0.65, 0.65, 0.0, 1.0),
                    "market_stall": (1.4, 1.0, 0.0, 2.4),
                    "av_pad": (1.6, 1.6, 0.0, 0.1),
                }
                hx, hz, miny, maxy = sizes.get(model, (0.4, 0.4, 0.0, 1.0))
                obstacles.append([x, z, hx, hz, 0, y + miny, y + maxy])

        colliders = {"walls": walls, "obstacles": obstacles}
        if walls or obstacles:
            out_path.write_text(json.dumps(colliders, indent=2, ensure_ascii=False), encoding="utf-8")
            print(f"Wrote AABB colliders: {out_path}  (walls={len(walls)}, obstacles={len(obstacles)})")
        else:
            # Don't overwrite existing colliders (e.g. scene-002 hand-authored) with empty data;
            # also no need to create empty colliders for raycast-only scenes.
            print(f"[colliders] no palace_facade/landscape colliders to write for {out_path.parent.name}")

    out_collider = Path(scene_dir) / "colliders.json"
    simple_aabb_for_palace(data, out_collider, landscape)

    setup_camera_and_light(data)

    save_blend(scene_dir / "scene.blend")
    export_glb(scene_dir / "scene.glb")
    if not args.no_render:
        render_preview(scene_dir / "render.png", data)

    print("SCENE:", scene_dir)
    print("ROAD_PROFILES:", len(road_profiles))
    print("BRIDGE_INTERVALS:", len(bridge_intervals_all))
    print("OBJECTS:", ", ".join(o.name for o in bpy.data.objects))
    print("GLB:", scene_dir / "scene.glb")
    print("BLEND:", scene_dir / "scene.blend")
    print("RENDER:", scene_dir / "render.png")


if __name__ == "__main__":
    main()
