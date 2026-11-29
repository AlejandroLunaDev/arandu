"""Build the league's 35 NPC cats, one breed each, and render each one's avatar.

Run it inside Blender, for example through the Blender MCP:
    import runpy; ns = runpy.run_path("<repo>/blender/npcs/build.py"); ns["render_all"]()

Every NPC is built by Arandu's own script (../arandu/build.py), as Sophia is (../sophia/build.py): his face, eyes and
skeleton, with the breed's proportions and coat. Short-haired breeds take Sophia's finer head and rounder body;
long-haired ones keep his cheek ruff, ear tufts and plumes. None is a long-haired black cat (Arandu) or a brown tabby
with lynx points (Sophia). Each avatar is a portrait of the head and chest from the front, a little to one side,
on a transparent ground: renders/<slug>.png, which the web takes as public/img/npcs/<slug>.webp.
"""

import importlib.util
import itertools
import math
import os

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ARANDU = os.path.join(HERE, "..", "arandu", "build.py")
RENDERS = os.path.join(HERE, "renders")
_fresh = itertools.count()


def srgb(hex_color):
    h = hex_color.lstrip("#")
    return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4)) + (1.0,)


# ---------------------------------------------------------------- the eyes

EYES = {  # mid, low (lit, under the pupil), top (shaded, under the lid)
    "blue": ("#A9D3EE", "#D2EAF7", "#7FAED3"),
    "aqua": ("#8FD6CB", "#C2EDE6", "#5FB3A8"),
    "green": ("#9CCB5C", "#C9E48F", "#6E9E3A"),
    "gold": ("#F2C94C", "#F8DE8A", "#C9A02A"),
    "copper": ("#E58A3A", "#F2B06A", "#B8621E"),
    "amber": ("#F2B53C", "#F8CB62", "#D99A32"),
}

# ---------------------------------------------------------------- the breeds
# slug: the NPC (its nickname is the slug in Title Case); breed and sex for the design; hair: short or long; face:
# fine (Sophia's) or flat (Arandu's); size: head width against Sophia's; ears: height and width (m); coat: the
# pattern and its colours; eyes; nose and ear insides.

BREEDS = [
    dict(slug="coruja-noturna", breed="Azul Russo", sex="M", hair="short", face="fine", ears=(0.15, 0.13), eyes="green",
         coat=dict(kind="solid", base="#7C8794", top="#6A7480", low="#94A0AC"), nose="#5E6670"),
    dict(slug="lapis-veloz", breed="Abissínio", sex="M", hair="short", face="fine", ears=(0.17, 0.14), eyes="gold",
         coat=dict(kind="ticked", base="#C8814A", top="#9E5E30", low="#E6B98A", dark="#6B3E1F"), nose="#C9675A"),
    dict(slug="marca-texto", breed="Laranja sem raça definida", sex="M", hair="short", face="fine", size=1.06, eyes="gold",
         coat=dict(kind="tabby", base="#E8A257", top="#D98A3D", low="#F6D9B0", dark="#B8611F", white="#FBF4E6", whites=("chest", "belly", "paws")),
         nose="#E08A86"),
    dict(slug="nota-dez", breed="Siamês", sex="F", hair="short", face="wedge", size=0.92, ears=(0.18, 0.15), eyes="blue",
         coat=dict(kind="point", base="#EFE4CF", top="#E2D3B8", low="#F6EFE2", dark="#4A3426"), nose="#4A3426"),
    dict(slug="cafe-e-livros", breed="Burmês", sex="M", hair="short", face="fine", size=1.04, eyes="gold",
         coat=dict(kind="solid", base="#5C3F2C", top="#4D3424", low="#76563F"), nose="#3E2A1F"),
    dict(slug="pergunta-boa", breed="Scottish Fold", sex="F", hair="short", face="round", size=1.06, ears=(0.07, 0.1), eyes="copper",
         coat=dict(kind="tabby", base="#C9CDD2", top="#B4B9BF", low="#E8EAEC", dark="#3E4248", white="#F4F4F2", whites=("muzzle", "chest")),
         nose="#C98A8E"),
    dict(slug="caderno-azul", breed="British Shorthair", sex="M", hair="short", face="round", size=1.12, ears=(0.12, 0.13), eyes="copper",
         coat=dict(kind="solid", base="#8A929C", top="#7A828C", low="#A0A8B1"), nose="#6A717A"),
    dict(slug="leitora-voraz", breed="Ragdoll", sex="F", hair="long", face="fine", size=1.04, eyes="blue",
         coat=dict(kind="point", base="#F1EADF", top="#E4DACB", low="#FAF6EF", dark="#4E3A2D", white="#FBF8F2", whites=("chest", "belly", "paws")),
         nose="#D9A0A6"),
    dict(slug="rascunho", breed="Frajola sem raça definida", sex="M", hair="short", face="fine", size=1.04, eyes="green",
         coat=dict(kind="solid", base="#1E1E22", top="#18181B", low="#2A2A2F", white="#F6F3EC", whites=("blaze", "muzzle", "chest", "belly", "paws")),
         nose="#E3A1A8"),
    dict(slug="ideia-fixa", breed="Bengal", sex="M", hair="short", face="fine", ears=(0.13, 0.12), eyes="green",
         coat=dict(kind="spotted", base="#D9A559", top="#C98F43", low="#F3E3C2", dark="#3D2A1A", mid="#8C5A2B", rosettes=True), nose="#B5674F"),
    dict(slug="sublinhado", breed="Persa", sex="F", hair="long", face="flat", size=1.1, ears=(0.09, 0.11), eyes="copper",
         coat=dict(kind="solid", base="#F4F1EA", top="#ECE7DD", low="#FBF9F4"), nose="#E7A3AB"),
    dict(slug="ponto-e-virgula", breed="Tricolor sem raça definida", sex="F", hair="short", face="fine", eyes="green",
         coat=dict(kind="calico", base="#F6F1E6", top="#F1EADC", low="#FBF8F1", patch="#E0913F", dark="#2B2622"), nose="#E6A0A6"),
    dict(slug="fichamento", breed="Maine Coon", sex="M", hair="long", face="fine", size=1.14, ears=(0.17, 0.14), eyes="gold",
         coat=dict(kind="classic", base="#A9ABAA", top="#8F9190", low="#E3E1DB", dark="#2E2C2A", white="#F3F0E8", whites=("muzzle", "chest", "paws")),
         nose="#8C5E54"),
    dict(slug="biblioteca-viva", breed="Norueguês da Floresta", sex="F", hair="long", face="fine", size=1.06, ears=(0.15, 0.13), eyes="green",
         coat=dict(kind="tortie", base="#3A3029", top="#2F2722", low="#5A4A3E", patch="#D9944A", cream="#E9C99A", white="#F5F1E8", whites=("muzzle", "chest", "belly", "paws")),
         nose="#B97C70"),
    dict(slug="regua-e-compasso", breed="Sphynx", sex="M", hair="none", face="wedge", size=0.94, ears=(0.2, 0.17), eyes="green",
         coat=dict(kind="skin", base="#E9BFAE", top="#DDAD9A", low="#F2D3C6", dark="#9A8C8A"), nose="#D9968A"),
    dict(slug="mapa-mental", breed="Sagrado da Birmânia", sex="F", hair="long", face="fine", size=1.04, eyes="blue",
         coat=dict(kind="point", base="#EFE2C8", top="#E6D4B4", low="#F8F0E0", dark="#4E3A2D", white="#FBF8F2", whites=("paws",)), nose="#4E3A2D"),
    dict(slug="post-it-amarelo", breed="Angorá Turco", sex="F", hair="long", face="wedge", size=0.96, ears=(0.16, 0.14), eyes="amber",
         coat=dict(kind="solid", base="#F7F4EC", top="#F0ECE2", low="#FCFAF6"), nose="#EAA6AE"),
    dict(slug="prova-surpresa", breed="Savannah", sex="M", hair="short", face="wedge", ears=(0.21, 0.17), eyes="gold",
         coat=dict(kind="spotted", base="#D6B377", top="#C69E5F", low="#F2E6CC", dark="#2E2219"), nose="#A8614D"),
    dict(slug="borracha-fiel", breed="Siberiano", sex="F", hair="long", face="round", size=1.08, ears=(0.13, 0.13), eyes="green",
         coat=dict(kind="tabby", base="#D3A867", top="#B98D4D", low="#F1DDB8", dark="#6A4A26", white="#F7F1E4", whites=("muzzle", "chest")),
         nose="#C47A66"),
    dict(slug="clipe-dourado", breed="Mau Egípcio", sex="F", hair="short", face="fine", ears=(0.16, 0.14), eyes="green",
         coat=dict(kind="spotted", base="#C8CACB", top="#B5B8BA", low="#ECEDEC", dark="#2C2D30"), nose="#C9858C"),
    dict(slug="estojo-cheio", breed="Exótico de pelo curto", sex="M", hair="short", face="flat", size=1.12, ears=(0.09, 0.11), eyes="copper",
         coat=dict(kind="solid", base="#EBCB9A", top="#E2BB84", low="#F5E2C4"), nose="#E3A291"),
    dict(slug="resumo-bom", breed="Devon Rex", sex="F", hair="short", face="wedge", size=0.9, ears=(0.2, 0.19), eyes="gold",
         coat=dict(kind="solid", base="#B8ABBA", top="#A898AB", low="#D2C8D3"), nose="#B08494"),
    dict(slug="lupa-curiosa", breed="Oriental de pelo curto", sex="M", hair="short", face="wedge", size=0.9, ears=(0.21, 0.18), eyes="green",
         coat=dict(kind="solid", base="#8A5A3C", top="#7A4D31", low="#A1715A"), nose="#6E4330"),
    dict(slug="giz-de-cera", breed="Van Turco", sex="F", hair="long", face="fine", eyes="amber",
         coat=dict(kind="van", base="#F7F3EA", top="#F2ECDF", low="#FBF9F3", patch="#D9853A"), nose="#E8A3A9"),
    dict(slug="tinta-fresca", breed="Himalaio", sex="F", hair="long", face="flat", size=1.08, ears=(0.09, 0.11), eyes="blue",
         coat=dict(kind="point", base="#F0E8DA", top="#E6DCCB", low="#F8F4EC", dark="#4F5868"), nose="#4F5868"),
    dict(slug="folha-pautada", breed="American Shorthair", sex="M", hair="short", face="round", size=1.08, eyes="green",
         coat=dict(kind="classic", base="#C4C7C9", top="#B0B3B5", low="#E6E7E6", dark="#24252A"), nose="#B97F80"),
    dict(slug="atlas-aberto", breed="Bobtail Japonês", sex="M", hair="short", face="fine", ears=(0.16, 0.14), eyes="gold",
         coat=dict(kind="van", base="#F7F3EA", top="#F2ECDF", low="#FBF9F3", patch="#D9853A", second="#2B2622", spread=True), nose="#E8A3A9"),
    dict(slug="eureka", breed="Ocicat", sex="M", hair="short", face="fine", size=1.04, eyes="amber",
         coat=dict(kind="spotted", base="#E2C9A2", top="#D3B68A", low="#F4EAD8", dark="#6A4128"), nose="#B5735E"),
    dict(slug="dever-de-casa", breed="Tonquinês", sex="F", hair="short", face="fine", eyes="aqua",
         coat=dict(kind="point", base="#C9A983", top="#B9976F", low="#DCC3A3", dark="#6E4E36", soft=True), nose="#6E4E36"),
    dict(slug="marcador-roxo", breed="Balinês", sex="F", hair="long", face="wedge", size=0.94, ears=(0.18, 0.15), eyes="blue",
         coat=dict(kind="point", base="#F3EDE6", top="#EAE2D8", low="#FAF7F2", dark="#7E6F86"), nose="#8E7A90"),
    dict(slug="lousa-limpa", breed="Persa Chinchila", sex="F", hair="long", face="flat", size=1.08, ears=(0.09, 0.11), eyes="green",
         coat=dict(kind="shaded", base="#F2F2F0", top="#9EA2A6", low="#FAFAF8"), nose="#E09AA2"),
    dict(slug="apontador", breed="Cornish Rex", sex="M", hair="short", face="wedge", size=0.9, ears=(0.2, 0.17), eyes="gold",
         coat=dict(kind="solid", base="#EAD7B8", top="#DFC7A2", low="#F4EAD8", white="#FAF6EE", whites=("muzzle", "chest", "belly", "paws")),
         nose="#E2A39A"),
    dict(slug="glossario", breed="Somali", sex="F", hair="long", face="fine", ears=(0.17, 0.15), eyes="green",
         coat=dict(kind="ticked", base="#C9773F", top="#A05A2A", low="#E9BB8A", dark="#5E3418"), nose="#C46A5A"),
    dict(slug="grifo-verde", breed="Korat", sex="M", hair="short", face="round", size=1.02, ears=(0.15, 0.14), eyes="green",
         coat=dict(kind="shaded", base="#9AA3AD", top="#7F8892", low="#B6BEC6"), nose="#6C737B"),
    dict(slug="hora-do-estudo", breed="Escaminha sem raça definida", sex="F", hair="short", face="fine", eyes="amber",
         coat=dict(kind="tortie", base="#2B2420", top="#231D1A", low="#3D332D", patch="#C9783A", cream="#E2B27A"), nose="#5A443A"),
]


# ---------------------------------------------------------------- the cat


def fresh():
    """A fresh copy of Arandu's script, whose settings one breed can change without touching his or another's."""
    spec = importlib.util.spec_from_file_location("npc_cat_%d" % next(_fresh), ARANDU)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def make(breed):
    """Arandu's script set up for one breed: call its build()."""
    m = fresh()
    smooth, mix = m.smooth, m.mix
    m.NAME = m.COLL = "Npc"
    m.BODY_TRIS = 22000  # a coat's patches are vertex colours: a finer surface keeps them crisp
    eye = [srgb(c) for c in EYES[breed["eyes"]]]
    m.AMBER, m.AMBER_LOW, m.AMBER_TOP = eye
    c = {k: (srgb(v) if isinstance(v, str) and v.startswith("#") else v) for k, v in breed["coat"].items()}
    m.NOSE = srgb(breed["nose"])
    m.EAR_IN = srgb("#E9AEB5") if breed["hair"] != "none" else srgb("#E3A99A")
    m.FUR = c.get("dark", c["top"])  # the lids: a darker line round the eyes
    m.WHISKER = srgb("#F4EFE6") if sum(c["base"][:3]) < 1.2 else srgb("#B8B4AE")

    k = breed.get("size", 1.0)
    face = breed["face"]
    long_hair = breed["hair"] == "long"
    # never narrower than 0.145: the eyes are the same size on every cat and would stand out of a narrower head
    width = max(0.145, {"fine": 0.150, "round": 0.158, "flat": 0.160, "wedge": 0.145}[face] * k)
    m.HEAD_R = (0.128 * min(k, 1.04), width, 0.132 * min(k, 1.06))
    m.EAR_H, m.EAR_W = breed.get("ears", (0.15, 0.13))
    if face == "wedge":  # a longer, finer muzzle
        m.BUMPS = [(Vector((1, 0, -0.30)).normalized(), 0.022, 0.24), (Vector((1, 0, -0.75)).normalized(), 0.005, 0.14)]
    elif face == "flat":  # a short nose, full cheeks
        m.BUMPS = [(Vector((1, 0, -0.34)).normalized(), 0.008, 0.32), (Vector((1, 0.24, -0.40)).normalized(), 0.010, 0.17),
                   (Vector((1, -0.24, -0.40)).normalized(), 0.010, 0.17)]
    else:
        m.BUMPS = [(Vector((1, 0, -0.32)).normalized(), 0.014, 0.27), (Vector((1, 0.2, -0.40)).normalized(), 0.007, 0.14),
                   (Vector((1, -0.2, -0.40)).normalized(), 0.007, 0.14), (Vector((1, 0, -0.75)).normalized(), 0.006, 0.14)]

    arandu_head = m.head_offset

    def head_offset(n):
        """Flat faces are his; fine, round and wedge ones are Sophia's, narrowing to the chin."""
        if face == "flat":
            return arandu_head(n)
        a, b, cz = m.HEAD_R
        p = Vector((a * n.x, b * n.y, cz * n.z))
        if n.x > 0:
            p.x *= 1 - 0.05 * smooth(0.35, 1.0, n.x)
        if n.z > 0.55:
            p.z -= 0.012 * smooth(0.55, 1.0, n.z)
        cheeks = 0.06 if face == "round" else 0.02
        p.y *= 1 + cheeks * smooth(0.25, 0.85, abs(n.y)) * math.exp(-((n.z + 0.25) / 0.35) ** 2)
        p.y *= 1 - (0.2 if face == "wedge" else 0.14) * smooth(0.1, 0.8, n.x) * smooth(0.0, -0.7, n.z)
        for d, height, spread in m.BUMPS:
            ang = math.acos(max(-1.0, min(1.0, n.dot(d))))
            p += n * height * math.exp(-((ang / spread) ** 2))
        return p

    m.head_offset = head_offset

    # Ears sit where Arandu's and Sophia's do, never taller than 1.1 head widths, and narrow enough to keep
    # Sophia's 12 mm between them: on a narrow head, bigger ears cross the middle or stand out of the silhouette.
    base, up, fwd, across, out = m.ear_layout(1)
    m.EAR_H = min(m.EAR_H, 1.1 * width)
    m.EAR_W = min(m.EAR_W, 2 * (abs(base.y) - 0.012) / abs(across.y))

    if long_hair:
        def shape_head(shape):
            """Long hair: a cheek ruff of five short, wide tufts (his three long points read as fins without the
            web's fur shells), and his ear tip tufts."""
            shape.add("head", m.sphere_grid(64, 40, lambda th, ph: m.head_point(m.unit(th, ph))))
            for side in (1, -1):
                for beta, length in ((-0.05, 0.03), (-0.28, 0.04), (-0.5, 0.045), (-0.72, 0.04), (-0.92, 0.032)):
                    n = Vector((0.18, side * math.cos(beta), math.sin(beta))).normalized()
                    flow = Vector((-0.3, side * math.cos(beta), math.sin(beta) - 0.35))
                    shape.add("head", m.tuft(m.head_point(n), m.head_normal(n), flow, length, 0.04,
                                             flat=0.6, lift=0.6, flat_axis=Vector((1, 0, 0))))
                tag = "L" if side > 0 else "R"
                shape.add("ear" + tag, m.ear_shell(side))
                base, up, fwd, across, out = m.ear_layout(side)
                tip = base + up * (m.EAR_H * 0.93) + out * 0.007
                shape.add("ear" + tag, m.tuft(tip, up, up + out * 0.3, 0.03, 0.012, flat=0.6, lift=0.8, flat_axis=fwd))

        m.shape_head = shape_head
    else:
        def shape_head(shape):
            """Short hair: no cheek ruff and no ear tufts (Sophia's)."""
            shape.add("head", m.sphere_grid(64, 40, lambda th, ph: m.head_point(m.unit(th, ph))))
            for side, tag in ((1, "L"), (-1, "R")):
                shape.add("ear" + tag, m.ear_shell(side))

        belly = ((-0.03, 0, 0.165), (0.155, 0.128, 0.108))

        def tail_radius(t):
            return (0.02 + 0.012 * math.sin(math.pi * (0.1 + 0.8 * t))) * (1 - 0.55 * smooth(0.6, 1.0, t))

        def shape_body(shape):
            """Sophia's body: no long-hair tufts, round in the middle."""
            hips, chest = (Vector(v) for v in m.SPINE)
            ts = [i / 30 for i in range(31)]
            shape.add("body", m.sweep([hips.lerp(chest, t) for t in ts], [0.118 + 0.006 * smooth(0.0, 0.6, t) for t in ts]))
            shape.add("body", m.ellipsoid(*belly))
            shape.add("body", m.ellipsoid(*m.NECK))
            for s in (1, -1):
                y = 0.062 * s
                shape.add("body", m.sweep([Vector((0.10 + 0.012 * t, y, 0.15 - 0.115 * t)) for t in (i / 7 for i in range(8))], [0.036] * 8))
                shape.add("body", m.ellipsoid((0.124, y, 0.026), (0.046, 0.038, 0.027)))
                y = 0.074 * s
                shape.add("body", m.ellipsoid((-0.125, y, 0.155), (0.076, 0.056, 0.086)))
                shape.add("body", m.sweep([Vector((-0.14 + 0.005 * t, y, 0.09 - 0.05 * t)) for t in (i / 5 for i in range(6))], [0.034] * 6))
                shape.add("body", m.ellipsoid((-0.112, y, 0.026), (0.054, 0.039, 0.027)))
            ts = [i / 40 for i in range(41)]
            shape.add("body", m.sweep([m.bezier(m.TAIL_CTRL, t) for t in ts], [tail_radius(t) for t in ts]))

        m.shape_head, m.shape_body, m.tail_radius = shape_head, shape_body, tail_radius

    arandu_fused = m.fused_mesh

    def fused_mesh(coll, shape):
        """His fused surface, every edge longer than 12 mm split, so a coat's patches have vertices to land on."""
        body = arandu_fused(coll, shape)
        bm = bmesh.new()
        bm.from_mesh(body.data)
        for _ in range(4):
            edges = [e for e in bm.edges if e.calc_length() > 0.012]
            if not edges:
                break
            bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1)
            bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(body.data)
        bm.free()
        return body

    m.fused_mesh = fused_mesh
    m.coat = coat_for(m, c)
    return m


# ---------------------------------------------------------------- the coats


def stripe(x, period, width, smooth):
    s = 0.5 + 0.5 * math.cos(2 * math.pi * x / period)
    return smooth(1 - width, 1 - width * 0.35, s)


def noise(p, f):
    """A cheap smooth field in -1..1: patches of a tortoiseshell or a calico."""
    return 0.6 * math.sin(p.x * f + 1.3 + math.sin(p.z * f * 0.7)) * math.sin(p.y * f * 1.37 + 0.7) * math.sin(p.z * f * 0.83 + 2.1 + p.x * 9) \
        + 0.4 * math.sin(p.x * f * 2.1 + p.z * f * 1.7) * math.sin(p.y * f * 2.3 + 1.1)


def coat_for(m, c):
    """The coat function Arandu's script paints the vertices with: coat(p, n, head, inside)."""
    smooth, mix = m.smooth, m.mix
    kind = c["kind"]
    whites = c.get("whites", ())

    def base(p, n, hn, head):
        up = n.z if head < 0.5 else hn.z
        return mix(mix(c["low"], c["base"], smooth(-0.7, 0.0, up)), c["top"], smooth(0.2, 0.9, up))

    def on_tail(p):
        t, dist = min(((t, (p - q).length) for t, q in m.TAIL_SAMPLES), key=lambda x: x[1])
        return t, smooth(0.06, 0.035, dist) * smooth(-0.17, -0.21, p.x)

    def tabby_head(hn):
        crown = stripe(hn.y + 0.06 * hn.x, 0.16, 0.34, smooth) * smooth(0.3, 0.5, hn.z)
        cheek = stripe(hn.z + 0.08, 0.11, 0.3, smooth) * smooth(0.55, 0.72, abs(hn.y)) * smooth(0.12, -0.02, hn.z) * smooth(-0.4, -0.2, hn.z)
        return max(crown, cheek) * (1 - smooth(0.6, 0.85, hn.x) * smooth(0.1, -0.2, hn.z))

    def white_share(p, n, hn, head):
        w = 0.0
        if "muzzle" in whites:
            w = max(w, head * (smooth(0.74, 0.86, hn.dot(Vector((1, 0, -0.42)).normalized())) + smooth(-0.35, -0.6, hn.z) * smooth(0.0, 0.4, hn.x)))
        if "blaze" in whites:  # an inverted V up the face to between the eyes
            w = max(w, head * smooth(0.5, 0.7, hn.x) * smooth(0.12, 0.04, abs(hn.y) - 0.5 * max(0.0, -hn.z) + 0.25 * max(0.0, hn.z)))
        if "chest" in whites:
            w = max(w, (1 - head) * smooth(0.3, 0.7, n.x) * smooth(0.07, 0.11, p.x) * smooth(0.10, 0.16, p.z))
        if "belly" in whites:
            w = max(w, (1 - head) * smooth(-0.3, -0.65, n.z))
        if "paws" in whites:
            w = max(w, smooth(0.05, 0.025, p.z))
        return min(1.0, w)

    def coat(p, n, _head, inside):
        # The head's share by shape, not by the skin's weights: the heat weighting leaves some breeds' heads unweighted.
        d = p - m.HEAD_C
        a, b, cz = m.HEAD_R
        head = smooth(1.3, 1.08, Vector((d.x / a, d.y / b, d.z / cz)).length) * smooth(0.1, 0.16, p.x)
        hn = d.normalized()
        on_ear = p.z > m.HEAD_C.z + m.HEAD_R[2] * 0.93 and p.x > 0.05
        col = base(p, n, hn, head)
        t, tail = on_tail(p)
        legs = smooth(0.13, 0.10, p.z)
        if kind in ("tabby", "classic"):
            if kind == "tabby":
                sides = stripe(p.x + 0.006 * math.sin(p.z * 40 + p.y * 25), 0.056, 0.4, smooth)
            else:  # classic: a bull's-eye on each flank
                sides = stripe(math.hypot(p.x + 0.04, p.z - 0.16) + 0.004 * math.sin(p.y * 30), 0.05, 0.42, smooth)
            sides *= smooth(-0.35, 0.2, n.z) * (1 - legs) * (1 - tail)
            ring = stripe(p.z, 0.03, 0.36, smooth) * legs * smooth(0.6, 0.2, n.x) * (1 - tail)
            rings = max(stripe(t, 1 / 7, 0.35, smooth), smooth(0.86, 0.92, t)) * tail
            dark = max(sides, ring, rings) * (1 - head) + tabby_head(hn) * head
            col = mix(col, c["dark"], dark)
        elif kind == "ticked":
            col = mix(col, c["dark"], (smooth(0.4, 0.95, n.z) * 0.35 * (1 - head)) + smooth(0.88, 0.95, t) * tail)
            col = mix(col, c["dark"], tabby_head(hn) * head * 0.45)
        elif kind == "spotted":
            f = 70
            s = math.cos(p.x * f + 0.7 * math.sin(p.z * f * 0.6)) * math.cos(p.y * f * 1.1 + 0.6 * math.sin(p.x * f * 0.5)) * math.cos(p.z * f * 0.9)
            body = (1 - head) * (1 - tail) * smooth(-0.6, -0.2, n.z)
            if c.get("rosettes"):
                col = mix(col, c["mid"], smooth(0.25, 0.4, s) * body)
                col = mix(col, c["dark"], smooth(0.3, 0.42, s) * smooth(0.62, 0.5, s) * body)
            else:
                col = mix(col, c["dark"], smooth(0.38, 0.52, s) * body)
            col = mix(col, c["dark"], max(stripe(t, 1 / 7, 0.3, smooth), smooth(0.86, 0.92, t)) * tail)
            col = mix(col, c["dark"], tabby_head(hn) * head * 0.85)
        elif kind == "point":
            mask = smooth(0.1, 0.55, hn.x) * smooth(0.95, 0.65, abs(hn.y)) * smooth(0.9, 0.5, hn.z)
            if c.get("soft"):
                mask = max(mask * 0.9, head * 0.25)
            point = max(mask * head, 1.0 if on_ear else 0.0, legs * (1 - head) * 0.9, tail)
            col = mix(col, c["dark"], point)
        elif kind == "calico" or kind == "tortie":
            a = noise(p, 38)
            if kind == "calico":
                col = mix(col, c["patch"], smooth(0.15, 0.3, a) * smooth(-0.5, 0.2, n.z if head < 0.5 else hn.z + 0.3))
                col = mix(col, c["dark"], smooth(-0.18, -0.32, a) * smooth(-0.3, 0.4, n.z if head < 0.5 else hn.z + 0.4))
            else:
                col = mix(col, c["patch"], smooth(0.05, 0.25, a))
                col = mix(col, c["cream"], smooth(0.45, 0.6, a) * 0.8)
        elif kind == "van":
            cap = head * smooth(0.25, 0.5, hn.z) * smooth(0.75, 0.45, hn.x) * (1 - smooth(0.06, 0.0, abs(hn.y)) * 0.9)
            patch = max(cap, 1.0 if on_ear else 0.0, tail)
            col = mix(col, c["patch"], patch)
            if c.get("second"):
                col = mix(col, c["second"], smooth(0.35, 0.5, noise(p, 30)) * (1 - head) * smooth(-0.1, 0.5, n.z))
                col = mix(col, c["patch"], smooth(-0.35, -0.5, noise(p, 30)) * (1 - head) * smooth(-0.1, 0.5, n.z))
        elif kind == "shaded":
            col = mix(c["base"], c["top"], smooth(0.1, 0.9, n.z if head < 0.5 else hn.z) * 0.8)
            col = mix(col, c["low"], smooth(0.0, -0.6, n.z if head < 0.5 else hn.z))
        elif kind == "skin":
            col = mix(col, c["dark"], smooth(0.3, 0.6, noise(p, 25)) * 0.35 * (1 - head))
        if on_ear and kind not in ("point", "van"):
            col = mix(col, c["top"], 0.6)
        if whites:
            col = mix(col, c["white"], white_share(p, n, hn, head))
        return mix(col, m.EAR_IN, inside)

    return coat


# ---------------------------------------------------------------- the portrait


def studio():
    """A camera on the head and chest, a warm key, a cool fill and the brand's violet rim, on a transparent ground."""
    scene = bpy.context.scene
    coll = bpy.data.collections.get("NpcStudio") or bpy.data.collections.new("NpcStudio")
    if coll.name not in scene.collection.children:
        scene.collection.children.link(coll)
    for o in list(coll.objects):
        bpy.data.objects.remove(o)
    target = Vector((0.24, 0.0, 0.39))
    cam = bpy.data.objects.new("NpcCam", bpy.data.cameras.new("NpcCam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 0.5
    cam.location = target + Vector((1.6, 0.26, 0.06))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    coll.objects.link(cam)
    for name, kind, energy, color, at in (
        ("NpcKey", "AREA", 70, "#FFF1DE", (1.0, 0.7, 1.0)),
        ("NpcFill", "AREA", 10, "#DCE3FF", (0.9, -0.9, 0.4)),
        ("NpcRim", "AREA", 90, "#9B72CF", (-0.6, -0.3, 0.9)),
    ):
        light = bpy.data.objects.new(name, bpy.data.lights.new(name, kind))
        light.data.energy = energy
        light.data.color = srgb(color)[:3]
        light.data.size = 0.6
        light.location = target + Vector(at)
        light.rotation_euler = (target - light.location).to_track_quat("-Z", "Y").to_euler()
        coll.objects.link(light)
    return cam


def render(breed, size=512):
    """Build one breed and render its avatar to renders/<slug>.png."""
    m = make(breed)
    m.build()
    mat = bpy.data.materials.get("NpcFur")
    bsdf = next(nd for nd in mat.node_tree.nodes if nd.type == "BSDF_PRINCIPLED")
    if "Sheen Weight" in bsdf.inputs and breed["hair"] != "none":  # a velvet sheen: fur, not plastic
        # less on a dark coat, which the sheen would grey
        bsdf.inputs["Sheen Weight"].default_value = 0.35 * min(1.0, 0.25 + 2 * sum(srgb(breed["coat"]["base"])[:3]) / 3)
        bsdf.inputs["Sheen Roughness"].default_value = 0.45
    scene = bpy.context.scene
    cam = studio()
    keep = {"Npc", "NpcStudio"}
    hidden = [c for c in scene.collection.children if c.name not in keep and not c.hide_render]
    loose = [o for o in scene.collection.objects if not o.hide_render]
    for x in hidden + loose:
        x.hide_render = True
    old = (scene.camera, scene.render.resolution_x, scene.render.resolution_y, scene.render.filepath, scene.render.film_transparent)
    try:
        scene.camera = cam
        scene.render.resolution_x = scene.render.resolution_y = size
        scene.render.film_transparent = True
        os.makedirs(RENDERS, exist_ok=True)
        out = os.path.join(RENDERS, breed["slug"] + ".png")
        scene.render.filepath = out
        bpy.ops.render.render(write_still=True)
    finally:
        scene.camera, scene.render.resolution_x, scene.render.resolution_y, scene.render.filepath, scene.render.film_transparent = old
        for x in hidden + loose:
            x.hide_render = False
    return out


def render_all(only=None):
    for breed in BREEDS:
        if only is None or breed["slug"] in only:
            render(breed)
    print("NPCs: %d avatars in %s" % (len(BREEDS) if only is None else len(only), RENDERS))
