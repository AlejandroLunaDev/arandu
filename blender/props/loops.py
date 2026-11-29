"""The bottom nav's current place, alive: loops of renders packed into sprite strips, as swim.py packs the fish.

- toss: the graduation cap (Você) thrown up as at a graduation, one full turn in the air, back on its line.
- shine: the league's laurel, two gold branches as the old still icon drew them, a light running up its leaves.

1. Inside Blender (for example through the Blender MCP) it renders the frames to blender/props/renders/<loop>/:
       import runpy; runpy.run_path("<repo>/blender/props/loops.py", run_name="__main__")
2. Outside Blender, with Pillow, it packs them into apps/web/public/img/nav/<loop>.webp:
       python -I blender/props/loops.py

Each strip is FRAMES cells side by side, cropped to the union of every frame so nothing jumps, its subject standing on
the cell's bottom as the still icon does.
"""

import math
import os
import runpy

try:
    import bpy
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Matrix, Vector
except ImportError:  # packing, outside Blender
    bpy = None

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.normpath(os.path.join(HERE, "..", "..", "apps", "web"))
# loop: frames, cell height (px, twice the most the nav shows it at)
LOOPS = {"toss": (18, 128), "shine": (20, 96)}
HOP = 0.2  # how high the cap flies (m): about its own width
MARGIN = 0.015  # of the frame, around the union of the frames


def out(loop):
    return os.path.join(HERE, "renders", loop)


def crop(cam, objs, poses):
    """Crop the render to the union of the objects over every pose (each a function setting the scene)."""
    scene = bpy.context.scene
    lo, hi = [1.0, 1.0], [0.0, 0.0]
    for pose in poses:
        pose()
        bpy.context.view_layer.update()
        for o in objs:
            for v in o.data.vertices:
                s = world_to_camera_view(scene, cam, o.matrix_world @ v.co)
                lo = [min(lo[0], s.x), min(lo[1], s.y)]
                hi = [max(hi[0], s.x), max(hi[1], s.y)]
    r = scene.render
    r.border_min_x, r.border_max_x = max(0.0, lo[0] - MARGIN), min(1.0, hi[0] + MARGIN)
    r.border_min_y, r.border_max_y = max(0.0, lo[1] - MARGIN), min(1.0, hi[1] + MARGIN)


def render(loop, poses):
    r = bpy.context.scene.render
    os.makedirs(out(loop), exist_ok=True)
    for f, pose in enumerate(poses):
        pose()
        r.filepath = os.path.join(out(loop), "%02d.png" % f)
        bpy.ops.render.render(write_still=True)
    print("Loops: rendered %d frames of %s" % (len(poses), loop))


def toss(cap, cam):
    """Up in a parabola, a full turn about its axis and a tip back to show its board, then down on its line."""
    frames = LOOPS["toss"][0]
    rest = cap.matrix_world.copy()

    def at(t):
        def pose():
            ease = t * t * (3 - 2 * t)
            lift = Matrix.Translation((0, 0, HOP * 4 * t * (1 - t)))
            turn = Matrix.Rotation(-2 * math.pi * ease, 4, "Z") @ Matrix.Rotation(0.45 * math.sin(math.pi * t), 4, "X")
            cap.matrix_world = Matrix.Translation(rest.translation) @ lift @ turn @ rest.to_3x3().to_4x4()

        return pose

    poses = [at(f / (frames - 1)) for f in range(frames)]
    # Stand back, the cap low in the picture, so its flight stays in.
    centre = rest.translation + Vector((0, 0, 0.05 + HOP / 2))
    cam.location = centre + (cam.location - rest.translation).normalized() * (cam.location - rest.translation).length * 2.0
    cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
    try:
        crop(cam, [cap], poses)
        render("toss", poses)
    finally:
        cap.matrix_world = rest


def laurel():
    """The laurel icon in gold: two branches of broad oval leaves curving up from the bottom to an open top, the leaves in
    pairs along each stem and one at its tip, lying flat for a view from above (the worn Sábio wreath, seen so, showed its
    leaves edge on, a ring of spikes)."""
    import bmesh

    gold = bpy.data.materials.new("LaurelGold")
    gold.use_nodes = True
    bsdf = next(n for n in gold.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.78, 0.55, 0.18, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.85
    bsdf.inputs["Roughness"].default_value = 0.32
    bm = bmesh.new()
    radius, length, width = 0.05, 0.017, 0.0078  # the wreath's, and each leaf's

    def leaf(at, d, size=1.0):
        verts = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=1.0)["verts"]
        m = (Matrix.Translation(at + d * length * size * 0.48) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, "Z")
             @ Matrix.Diagonal((length * size / 2, width * size / 2, 0.0016, 1.0)))
        bmesh.ops.transform(bm, matrix=m, verts=verts)

    lo, hi, pairs = 0.22, 2.5, 7  # from just off the bottom to about 30 degrees short of the top
    for side in (-1, 1):
        def at(phi):
            return Vector((side * radius * math.sin(phi), -radius * math.cos(phi), 0.0))

        def up(phi):  # the stem's direction there, growing upward
            return Vector((side * math.cos(phi), math.sin(phi), 0.0))

        steps = 40
        for k in range(steps):  # the stem: a thin tube along the arc
            a, b = at(lo + (hi - lo) * k / steps), at(lo + (hi - lo) * (k + 1) / steps)
            rot = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
            bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.0011, radius2=0.0011, depth=(b - a).length * 1.05,
                                  matrix=Matrix.Translation((a + b) / 2) @ rot)
        for k in range(pairs):
            phi = lo + (hi - lo) * (k + 0.4) / pairs
            for s in (1, -1):
                leaf(at(phi), (Matrix.Rotation(s * side * 0.75, 3, "Z") @ up(phi)).normalized(), 0.85 + 0.15 * k / pairs)
        leaf(at(hi), up(hi), 1.0)
    me = bpy.data.meshes.new("Laurel")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(gold)
    for poly in me.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new("Laurel", me)
    bpy.context.scene.collection.objects.link(obj)
    return [obj]


def shine(leaves):
    """A band of warm light runs up the leaves, from the bottom of the picture to its top: emission on their gold,
    by each point's height in the picture (world Y, from above)."""
    frames = LOOPS["shine"][0]
    ys = [(l.matrix_world @ v.co).y for l in leaves for v in l.data.vertices]
    lo, hi = min(ys), max(ys)
    gold = leaves[0].data.materials[0]
    nt = gold.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    xyz = nt.nodes.new("ShaderNodeSeparateXYZ")
    height = nt.nodes.new("ShaderNodeMapRange")
    height.inputs["From Min"].default_value, height.inputs["From Max"].default_value = lo, hi
    sweep = nt.nodes.new("ShaderNodeValue")
    off = nt.nodes.new("ShaderNodeMath")
    off.operation = "SUBTRACT"
    near = nt.nodes.new("ShaderNodeMath")
    near.operation = "ABSOLUTE"
    band = nt.nodes.new("ShaderNodeMapRange")  # strongest on the band's line, none an eighth of the wreath away
    band.inputs["From Min"].default_value, band.inputs["From Max"].default_value = 0.0, 0.12
    band.inputs["To Min"].default_value, band.inputs["To Max"].default_value = 2.6, 0.0
    band.interpolation_type = "SMOOTHSTEP"
    nt.links.new(geo.outputs["Position"], xyz.inputs[0])
    nt.links.new(xyz.outputs["Y"], height.inputs["Value"])
    nt.links.new(height.outputs["Result"], off.inputs[0])
    nt.links.new(sweep.outputs[0], off.inputs[1])
    nt.links.new(off.outputs[0], near.inputs[0])
    nt.links.new(near.outputs[0], band.inputs["Value"])
    nt.links.new(band.outputs["Result"], bsdf.inputs["Emission Strength"])
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.7, 0.25, 1.0)

    def at(t):
        def pose():
            sweep.outputs[0].default_value = -0.25 + 1.5 * t

        return pose

    try:
        render("shine", [at(f / frames) for f in range(frames)])
    finally:
        for leaf in leaves:
            me = leaf.data
            bpy.data.objects.remove(leaf)
            bpy.data.meshes.remove(me)
        bpy.data.materials.remove(gold)


def shoot(file, objs):
    cam = bpy.context.scene.camera
    if file == "grad-cap":
        toss(objs[0], cam)
    else:
        shine(objs)


def pack():
    from PIL import Image

    for loop, (frames, cell_h) in LOOPS.items():
        ims = [Image.open(os.path.join(out(loop), "%02d.png" % f)).convert("RGBA") for f in range(frames)]
        boxes = [im.getchannel("A").getbbox() for im in ims]
        box = (min(b[0] for b in boxes) - 4, min(b[1] for b in boxes) - 4, max(b[2] for b in boxes) + 4, max(b[3] for b in boxes))
        w = round((box[2] - box[0]) * cell_h / (box[3] - box[1]))
        strip = Image.new("RGBA", (w * frames, cell_h))
        for i, im in enumerate(ims):
            strip.paste(im.crop(box).resize((w, cell_h), Image.LANCZOS), (i * w, 0))
        path = os.path.join(WEB, "public", "img", "nav", loop + ".webp")
        strip.save(path, quality=86, method=6)
        print("Loops: wrote %s (%d cells of %dx%d, %d KB)" % (path, frames, w, cell_h, os.path.getsize(path) // 1024))


if __name__ == "__main__":
    if bpy:
        shots = runpy.run_path(os.path.join(HERE, "render.py"))
        leaves = laurel()
        shots["SHOTS"]["grad-cap"] = (["GradCap"], shots["FRONT"])
        shots["SHOTS"]["laurel"] = ([o.name for o in leaves], Vector((0.0, -0.0001, 1.0)))
        shots["render_all"](only=["grad-cap", "laurel"], shoot=shoot)
    else:
        pack()
