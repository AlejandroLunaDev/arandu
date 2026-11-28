"""Build Sophia, key Arandu's clips on her and write public/models/sophia.glb.

Run it inside Blender, for example through the Blender MCP:
    import runpy; runpy.run_path("<repo>/blender/sophia/export.py", run_name="__main__")

She has his skeleton, so his clips (../arandu/animate.py) and his writer (../arandu/export.py) fit her as they are; her
materials are Sophia<Part> where his are Arandu<Part>.
"""

import os
import runpy

HERE = os.path.dirname(os.path.abspath(__file__))
ARANDU = os.path.join(HERE, "..", "arandu")
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "apps", "web", "public", "models", "sophia.glb"))


def export():
    arm, mesh = runpy.run_path(os.path.join(HERE, "build.py"))["build"]()
    runpy.run_path(os.path.join(ARANDU, "animate.py"))["animate"](arm)
    return runpy.run_path(os.path.join(ARANDU, "export.py"))["write"](arm, mesh, OUT)


if __name__ == "__main__":
    export()
