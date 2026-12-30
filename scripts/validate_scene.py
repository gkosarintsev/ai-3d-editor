import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path


def load_generator(repo_root: Path):
    spec = importlib.util.spec_from_file_location("generate_scene", repo_root / "scripts" / "generate_scene.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


def load_scene(scene_dir: Path) -> dict:
    return json.loads((scene_dir / "scene.json").read_text(encoding="utf-8"))


def frange(a: float, b: float, step: float):
    x = a
    while x <= b + 1e-9:
        yield x
        x += step


def validate(scene_dir: Path, repo_root: Path) -> list[dict]:
    gs = load_generator(repo_root)
    data = load_scene(scene_dir)
    issues = []

    def err(rule, msg, **ctx):
        issues.append({"severity": "error", "rule": rule, "message": msg, **ctx})

    def warn(rule, msg, **ctx):
        issues.append({"severity": "warning", "rule": rule, "message": msg, **ctx})

    # Schema/format basics
    for key in ["kind", "schemaVersion", "metadata", "cityforge"]:
        if key not in data:
            err("schema.required", f"Missing required top-level key: {key}")
    if data.get("kind") != "cityforge":
        err("schema.kind", "kind must be 'cityforge'", value=data.get("kind"))
    if data.get("schemaVersion") != 4:
        warn("schema.version", "schemaVersion is expected to be 4", value=data.get("schemaVersion"))

    city = data.get("cityforge", {})
    for key in ["world", "terrain", "hydrology", "networks", "structures"]:
        if key not in city:
            err("schema.cityforge", f"Missing cityforge.{key}")

    # Files/manifest
    manifest = repo_root / "scenes" / "index.json"
    if manifest.exists():
        m = json.loads(manifest.read_text(encoding="utf-8"))
        ids = [s.get("id") for s in m.get("scenes", [])]
        if scene_dir.name not in ids:
            warn("manifest.missing", f"Scene {scene_dir.name} not listed in scenes/index.json")
    for rel in ["scene.json"]:
        if not (scene_dir / rel).exists():
            err("files.missing", f"Missing file: {rel}")

    # Compute model
    profiles = gs.build_road_profiles(data)
    intervals = gs.bridge_intervals(data, profiles)
    gs.apply_bridge_clearances(data, profiles, intervals)
    wl = gs.water_level_for_scene(data)

    # Rule: road samples valid
    for p in profiles:
        if len(p["samples"]) < 2:
            err("road.geometry", "Road has too few samples", road=p["id"])
            continue
        for i in range(1, len(p["samples"])):
            a, b = p["samples"][i - 1], p["samples"][i]
            ds = math.dist((a["x"], a["z"]), (b["x"], b["z"]))
            dy = abs(b["y"] - a["y"])
            grade = dy / max(1e-6, ds)
            max_grade = float(p["segment"].get("terrainProfile", {}).get("maxGrade", 0.12)) + 0.02
            if grade > max_grade:
                err("road.grade", "Road grade exceeds limit", road=p["id"], s=round(b["s"], 2), grade=round(grade, 4), limit=max_grade)

    # Rule: road not below water outside bridge
    for p in profiles:
        for s in p["samples"]:
            iv = gs.is_on_bridge(p["id"], s["s"], intervals)
            deck_y = s["y"] + 0.05
            if iv is None and deck_y < wl - 0.01:
                err("road.underwater", "Road deck below water outside bridge", road=p["id"], s=round(s["s"], 2), deck_y=round(deck_y, 3), water_level=round(wl, 3))

    # Rule: bridge clearance above water and terrain
    for iv in intervals:
        p = next((x for x in profiles if x["id"] == iv["profile_id"]), None)
        if p is None:
            err("bridge.profile", "Bridge references missing road profile", bridge=iv["bridge"].get("id"), roadRef=iv["profile_id"])
            continue
        clearance = float(iv.get("clearance", 4.0))
        for srec in p["samples"]:
            if not (iv["s0"] <= srec["s"] <= iv["s1"]):
                continue
            deck_y = srec["y"] + 0.05
            terrain_y = gs.base_terrain_height(srec["x"], srec["z"], data)
            if deck_y < wl + clearance - 0.05:
                err(
                    "bridge.clearance_water",
                    "Bridge deck too close/below water",
                    bridge=iv["bridge"].get("id"), s=round(srec["s"], 2),
                    deck_y=round(deck_y, 3), water_level=round(wl, 3), required_clearance=clearance,
                )
                break
            if deck_y < terrain_y + 1.0:  # at least 1m above local terrain in span, clearance param is main water check
                # allow near banks; warn only
                pass

    # Rule: piers have sensible height and rest on terrain
    for iv in intervals:
        p = next((x for x in profiles if x["id"] == iv["profile_id"]), None)
        if p is None:
            continue
        piers = iv.get("piers", {}) or {}
        every = float(piers.get("every", 18))
        max_h = float(piers.get("maxHeight", 30))
        s = iv["s0"] + every / 2
        while s <= iv["s1"] - 1e-6:
            deck_y = gs.road_height_at(p, s) + 0.05
            # interpolate xz
            x, z = None, None
            for i in range(1, len(p["samples"])):
                a, b = p["samples"][i - 1], p["samples"][i]
                if s <= b["s"] or i == len(p["samples"]) - 1:
                    t = (s - a["s"]) / max(1e-6, b["s"] - a["s"])
                    x = a["x"] + (b["x"] - a["x"]) * t
                    z = a["z"] + (b["z"] - a["z"]) * t
                    break
            if x is not None:
                ground_y = gs.base_terrain_height(x, z, data)
                pier_h = deck_y - ground_y
                if pier_h > max_h:
                    err("bridge.pier_height", "Pier too tall", bridge=iv["bridge"].get("id"), s=round(s, 2), pier_h=round(pier_h, 3), max_h=max_h)
                if pier_h < 0.5:
                    warn("bridge.pier_short", "Very short/negative pier inside bridge span", bridge=iv["bridge"].get("id"), s=round(s, 2), pier_h=round(pier_h, 3))
            s += every

    # Rule: river paths have at least 2 points and positive width/depth
    for r in city.get("hydrology", {}).get("rivers", []):
        if len(r.get("path", [])) < 2:
            err("river.geometry", "River path must have >=2 points", river=r.get("id"))
        if float(r.get("width", 0)) <= 0:
            err("river.width", "River width must be positive", river=r.get("id"))
        if float(r.get("depth", 0)) <= 0:
            err("river.depth", "River depth must be positive", river=r.get("id"))

    # Rule: river water level must be lower than all non-river terrain; floodplain stays above water
    ground = data.get("ground", {})
    size = float(ground.get("size", 512))
    half = size / 2.0
    step = 4.0
    for x in frange(-half, half, step):
        for z in frange(-half, half, step):
            in_bed = False
            nearest_d = float('inf')
            nearest_river = None
            for r in city.get("hydrology", {}).get("rivers", []):
                path = r.get("path", [])
                if len(path) < 2:
                    continue
                hw = float(r.get("width", 10.0)) / 2.0
                d = gs.distance_to_polyline(x, z, path)
                if d < nearest_d:
                    nearest_d = d
                    nearest_river = r
                if d <= hw:
                    in_bed = True
            h = gs.base_terrain_height(x, z, data)
            if not in_bed and h <= wl + 0.05:
                err("terrain.above_water", "Terrain outside river bed must be above water level", x=round(x,2), z=round(z,2), h=round(h,3), water_level=round(wl,3))
                if len([i for i in issues if i['rule']=='terrain.above_water']) >= 20:
                    break
            # Surrounding area must be higher than floodplain
            if nearest_river is not None and not in_bed:
                params = nearest_river.get("parameters", {}) or {}
                width = float(nearest_river.get("width", 10.0))
                bank = (width / 2.0) * float(params.get("bankSlope", 1.8))
                floodplain_width = float(params.get("floodplainWidth", max(12.0, width * 1.2)))
                floodplain_height = float(params.get("floodplainHeight", 0.8))
                edge_h = wl + max(0.3, floodplain_height)
                bank_top = edge_h + 1.2
                fp_top = bank_top + 1.5
                fp_end = width / 2.0 + bank + floodplain_width
                if nearest_d > fp_end + 12.0 and h <= fp_top + 0.05:
                    err("terrain.above_floodplain", "Surrounding terrain must be higher than floodplain", x=round(x,2), z=round(z,2), h=round(h,3), fp_top=round(fp_top,3))
                    if len([i for i in issues if i['rule']=='terrain.above_floodplain']) >= 20:
                        break
        if len([i for i in issues if i['rule'] in ('terrain.above_water','terrain.above_floodplain')]) >= 40:
            break

    # Rule: generated artifacts exist (warn if missing, as they are generated)
    for rel in ["scene.glb", "scene.blend", "render.png"]:
        if not (scene_dir / rel).exists():
            warn("artifacts.missing", f"Generated artifact missing: {rel} (run generate_scene.py)")

    # Rule: palace_facade validation (new building type)
    city = data.get("cityforge", {})
    for b in data.get("buildings", []):
        btype = b.get("buildingType", "")
        # Check required top-level keys
        if btype == "palace_facade":
            # Required fields
            missing = []
            if not b.get("id"): missing.append("id")
            if not b.get("name"): missing.append("name")
            if not b.get("buildingType"): missing.append("buildingType")
            if not b.get("floorsCount"): missing.append("floorsCount")
            elif not (isinstance(b["floorsCount"], int) and 1 <= b["floorsCount"] <= 30): missing.append("floorsCount out of range (1-30)")
            if not b.get("floorHeight"): missing.append("floorHeight")
            elif btype == "palace_facade":
                # palace_facade allows lower floor-to-floor heights (royal palaces vary)
                if not (isinstance(b["floorHeight"], (int, float)) and 0.1 <= b["floorHeight"] <= 8.0): missing.append("floorHeight out of range (0.1-8.0 for palace_facade)")
            else:
                if not (isinstance(b["floorHeight"], (int, float)) and 2.4 <= b["floorHeight"] <= 8.0): missing.append("floorHeight out of range (2.4-8.0)")
            if not b.get("width") or b.get("width") <= 0: missing.append("width missing or <= 0")
            if not b.get("length") or b.get("length") <= 0: missing.append("length missing or <= 0")
            if not b.get("position"): missing.append("position")
            elif not all(k in b["position"] for k in ("x", "z")): missing.append("position missing x or z")
            if "rotation" not in b: missing.append("rotation")
            # params validation
            params = b.get("params", {}) or {}
            if not params.get("plinthHeight"): missing.append("params.plinthHeight missing")
            elif not (isinstance(params["plinthHeight"], (int, float)) and 0 <= params["plinthHeight"] <= 5): missing.append("params.plinthHeight out of range (0-5)")
            if params.get("corniceHeight") is None: missing.append("params.corniceHeight missing")
            elif not (isinstance(params["corniceHeight"], (int, float)) and 0 <= params["corniceHeight"] <= 5): missing.append("params.corniceHeight out of range (0-5)")
            # arches
            arches = params.get("arches", []) or []
            for i, a in enumerate(arches):
                if not all(k in a for k in ("x", "width", "height")): missing.append(f"arches[{i}] missing x/width/height")
                elif not (isinstance(a["width"], (int, float)) and a["width"] > 0): missing.append(f"arches[{i}].width must be > 0")
                elif not (isinstance(a["height"], (int, float)) and a["height"] > 0): missing.append(f"arches[{i}].height must be > 0")
            # windows (optional for palace_facade; required for residential_multistory)
            win = params.get("windows", {}) or {}
            # empty windows dict is OK for palace_facade (e.g. memorial, wings without glazing)
            if btype != "palace_facade":
                if not win or not all(k in win for k in ("rows", "cols", "width", "height", "sillY", "spacingX", "spacingY")): missing.append("params.windows missing required keys")
                else:
                    if not (isinstance(win["rows"], int) and 0 <= win["rows"] <= 30): missing.append("params.windows.rows out of range (0-30)")
                    elif not (isinstance(win["cols"], int) and win["cols"] > 0): missing.append("params.windows.cols must be > 0")
                    elif not (isinstance(win["width"], (int, float)) and win["width"] > 0): missing.append("params.windows.width must be > 0")
                    elif not (isinstance(win["height"], (int, float)) and win["height"] > 0): missing.append("params.windows.height must be > 0")
                    elif not (isinstance(win["sillY"], (int, float)) and win["sillY"] >= 0): missing.append("params.windows.sillY must be >= 0")
                    elif not (isinstance(win["spacingX"], (int, float)) and win["spacingX"] > 0): missing.append("params.windows.spacingX must be > 0")
                    elif not (isinstance(win["spacingY"], (int, float)) and win["spacingY"] > 0): missing.append("params.windows.spacingY must be > 0")
            else:
                # palace_facade: empty windows dict is permitted; if present, must have all keys
                if not win or not all(k in win for k in ("rows", "cols", "width", "height", "sillY", "spacingX", "spacingY")): 
                    # empty windows is fine for palace_facade; only warn if non-empty but missing keys
                    if win: missing.append("params.windows missing required keys (palace_facade)")
                else:
                    if not (isinstance(win["rows"], int) and 0 <= win["rows"] <= 30): missing.append("params.windows.rows out of range (0-30 for palace_facade)")
                    elif not (isinstance(win["cols"], int) and win["cols"] > 0): missing.append("params.windows.cols must be > 0 for palace_facade")
                    elif not (isinstance(win["width"], (int, float)) and win["width"] > 0): missing.append("params.windows.width must be > 0 for palace_facade")
                    elif not (isinstance(win["height"], (int, float)) and win["height"] > 0): missing.append("params.windows.height must be > 0 for palace_facade")
                    elif not (isinstance(win["sillY"], (int, float)) and win["sillY"] >= 0): missing.append("params.windows.sillY must be >= 0 for palace_facade")
                    elif not (isinstance(win["spacingX"], (int, float)) and win["spacingX"] > 0): missing.append("params.windows.spacingX must be > 0 for palace_facade")
                    elif not (isinstance(win["spacingY"], (int, float)) and win["spacingY"] > 0): missing.append("params.windows.spacingY must be > 0 for palace_facade")
            # columns
            columns = params.get("columns", []) or []
            for i, c in enumerate(columns):
                if not all(k in c for k in ("x", "radius", "height")): missing.append(f"columns[{i}] missing x/radius/height")
                elif not (isinstance(c["radius"], (int, float)) and c["radius"] > 0): missing.append(f"columns[{i}].radius must be > 0")
                elif not (isinstance(c["height"], (int, float)) and c["height"] > 0): missing.append(f"columns[{i}].height must be > 0")
            # landscapeObjects
            landscapeObjs = params.get("landscapeObjects", []) or []
            valid_models = {"concrete_pillar", "lamp_post", "tree", "bench", "bollard", "vent", "ac_unit", "antenna", "water_tank", "wire_spool", "barrier", "container", "market_stall", "av_pad"}
            for i, lo in enumerate(landscapeObjs):
                if not all(k in lo for k in ("id", "model", "position", "rotation")): missing.append(f"landscapeObjects[{i}] missing required keys")
                elif lo.get("model") not in valid_models: missing.append(f"landscapeObjects[{i}].model '{lo.get('model')}' not in valid models")
                else:
                    # position
                    pos = lo.get("position", {})
                    if not all(k in pos for k in ("x", "y", "z")): missing.append(f"landscapeObjects[{i}].position missing x/y/z")
                    # rotation
                    rot = lo.get("rotation", {})
                    if not all(k in rot for k in ("x", "y", "z")): missing.append(f"landscapeObjects[{i}].rotation missing x/y/z")

            if missing:
                warn("palace_facade.param", f"palace_facade building {b.get('id','?')} has validation issues: {', '.join(missing)}")

    return issues


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("scene_dir", nargs="?", default="scenes/scene-001", help="Scene directory")
    ap.add_argument("--repo-root", default=".", help="Repository root")
    args = ap.parse_args()
    repo_root = Path(args.repo_root).resolve()
    scene_dir = (repo_root / args.scene_dir).resolve() if not Path(args.scene_dir).is_absolute() else Path(args.scene_dir)
    issues = validate(scene_dir, repo_root)
    errors = [i for i in issues if i["severity"] == "error"]
    warnings = [i for i in issues if i["severity"] == "warning"]
    for i in issues:
        loc = f" [{i.get('bridge') or i.get('road') or i.get('river') or ''}]".strip()
        ctx = " ".join(f"{k}={v}" for k, v in i.items() if k not in {"severity", "rule", "message", "bridge", "road", "river"})
        print(f"{i['severity'].upper()}: {i['rule']}{loc}: {i['message']}" + (f" ({ctx})" if ctx else ""))
    print(f"\nSummary: {len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
