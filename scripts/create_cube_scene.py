import bpy
import math
from pathlib import Path

BASE = Path(r"C:\Temp\005")
SCENE_DIR = BASE / "scene"
RENDERS_DIR = BASE / "renders"
SCRIPTS_DIR = BASE / "scripts"

for d in [SCENE_DIR, RENDERS_DIR, SCRIPTS_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# Fresh scene
bpy.ops.wm.read_factory_settings(use_empty=True)

# Cube
bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, 0))
cube = bpy.context.active_object
cube.name = "Cube"

# Material for visibility
mat = bpy.data.materials.new(name="CubeMaterial")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
if bsdf:
    bsdf.inputs["Base Color"].default_value = (0.2, 0.45, 0.8, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.4
if cube.data.materials:
    cube.data.materials[0] = mat
else:
    cube.data.materials.append(mat)

# Camera
cam_data = bpy.data.cameras.new(name="Camera")
cam_obj = bpy.data.objects.new("Camera", cam_data)
bpy.context.collection.objects.link(cam_obj)
cam_obj.location = (4.5, -4.5, 3.5)
cam_obj.rotation_euler = (math.radians(60), 0, math.radians(45))
bpy.context.scene.camera = cam_obj

# Light
light_data = bpy.data.lights.new(name="KeyLight", type='SUN')
light_data.energy = 3.0
light_obj = bpy.data.objects.new(name="KeyLight", object_data=light_data)
bpy.context.collection.objects.link(light_obj)
light_obj.rotation_euler = (math.radians(50), math.radians(-30), math.radians(20))

fill_data = bpy.data.lights.new(name="FillLight", type='AREA')
fill_data.energy = 200
fill_obj = bpy.data.objects.new(name="FillLight", object_data=fill_data)
bpy.context.collection.objects.link(fill_obj)
fill_obj.location = (-3, 2, 3)
fill_obj.rotation_euler = (math.radians(70), 0, math.radians(-45))

# Render settings
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.filepath = str(RENDERS_DIR / "cube_render.png")
scene.render.image_settings.file_format = 'PNG'

# Save blend
blend_path = SCENE_DIR / "cube_scene.blend"
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

# Render
bpy.ops.render.render(write_still=True)

print("BLEND:" + str(blend_path))
print("RENDER:" + str(scene.render.filepath))
print("OBJECTS:" + ",".join(o.name for o in bpy.data.objects))
