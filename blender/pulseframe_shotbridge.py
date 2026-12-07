"""PULSEFRAME Shot Bridge: writes a shot's rough animation from Blender as a .shotbridge package.

One file. Install it with Edit > Preferences > Add-ons > Install from Disk, then use the PULSEFRAME tab in the 3D viewport's side panel (N).
It reads your scene, renders a small preview with Workbench, and writes one ZIP. It uses no network and changes nothing in your scene that it does not put back.
Format: docs/shotbridge/README.md. PULSEFRAME checks every package again when it opens it.
"""
bl_info = {
    "name": "PULSEFRAME Shot Bridge",
    "author": "PULSEFRAME",
    "version": (1, 0, 0),
    "blender": (4, 4, 0),
    "location": "3D Viewport > Sidebar > PULSEFRAME",
    "description": "Export a shot's rough animation, camera and cues to PULSEFRAME",
    "category": "Import-Export",
}

import hashlib
import json
import os
import re
import tempfile
import uuid
import zipfile
from fractions import Fraction

import bpy

TOOL = "PULSEFRAME Shot Bridge 1.0"
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
ROLES = ("character", "wardrobe", "prop", "set")
MAX_FRAMES = 7200
PREVIEW_EDGE = 1280          # the long side of the preview: it is a plan, not the picture


def preview_size(scene) -> tuple[int, int]:
    r = scene.render
    w, h = r.resolution_x * r.resolution_percentage / 100, r.resolution_y * r.resolution_percentage / 100
    k = min(1.0, PREVIEW_EDGE / max(w, h))
    return max(64, int(w * k) // 2 * 2), max(64, int(h * k) // 2 * 2)          # H.264 needs even sides


def cuts(scene) -> list[int]:
    """Frames inside the range where a timeline marker switches to another camera."""
    bound = sorted((m for m in scene.timeline_markers if m.camera), key=lambda m: m.frame)
    current = camera_of(scene)
    out = []
    for m in bound:
        if scene.frame_start < m.frame <= scene.frame_end and m.camera != current:
            out.append(m.frame)
            current = m.camera
    return out


def camera_of(scene):
    """The camera of the first frame, chosen as Blender chooses it: the last camera marker at or before it, else the earliest camera marker, else the scene's camera."""
    bound = sorted((m for m in scene.timeline_markers if m.camera), key=lambda m: m.frame)
    if not bound:
        return scene.camera
    return ([m for m in bound if m.frame <= scene.frame_start] or bound[:1])[-1].camera


def check(scene, shot_id: str) -> list[str]:
    """What stops an export. Empty means it can be written."""
    out = []
    if not ID.fullmatch(shot_id or "") or ".." in (shot_id or ""):
        out.append("Type the shot id from PULSEFRAME, such as S01-04.")
    cam = camera_of(scene)
    if cam is None or cam.type != "CAMERA":
        out.append("The scene has no active camera.")
    elif cam.data.type != "PERSP":
        out.append("The camera must be a perspective camera.")
    found = cuts(scene)
    if found:
        out.append(f"The range has a camera cut at frame {', '.join(map(str, found[:5]))}. Export each side of the cut as its own package: set the range to end before it.")
    count = scene.frame_end - scene.frame_start + 1
    if scene.frame_step != 1:
        out.append("Set the frame step to 1.")
    if not 1 <= count <= MAX_FRAMES:
        out.append(f"The range must be 1 to {MAX_FRAMES} frames.")
    for o in scene.objects:
        asset = o.get("pf_asset_id")
        if asset and (not ID.fullmatch(str(asset)) or o.get("pf_role") not in ROLES):
            out.append(f"{o.name} has an asset tag that cannot be used. Tag it again or remove the tag.")
    return out


def _fraction(value: float) -> dict:
    whole = round(value * 1.001)
    if whole != round(value) or abs(value - round(value)) > 0.005:
        if abs(value - whole * 1000 / 1001) < 1e-4:          # 23.976, 29.97, 59.94: Blender holds the 1.001 only roughly
            return {"num": whole * 1000, "den": 1001}
    f = Fraction(value).limit_denominator(1000)
    return {"num": f.numerator, "den": f.denominator}


def _entry(path: str, name: str) -> dict:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        while block := f.read(1 << 20):
            digest.update(block)
    return {"file": name, "sha256": digest.hexdigest(), "size": os.path.getsize(path)}


class _Restore:
    """Remembers settings changed for the preview and puts every one back."""

    def __init__(self):
        self.old = []

    def set(self, owner, name, value):
        self.old.append((owner, name, getattr(owner, name)))
        setattr(owner, name, value)

    def undo(self):
        for owner, name, value in reversed(self.old):
            try:
                setattr(owner, name, value)
            except (AttributeError, TypeError, ValueError):
                pass          # a setting that only exists for the other kind of output


def render_preview(scene, video: str, stills: list[tuple[int, str]]) -> tuple[int, int]:
    width, height = preview_size(scene)
    r, keep = scene.render, _Restore()
    frame = scene.frame_current
    try:
        keep.set(r, "engine", "BLENDER_WORKBENCH")
        keep.set(r, "resolution_x", width)
        keep.set(r, "resolution_y", height)
        keep.set(r, "resolution_percentage", 100)
        keep.set(r, "use_file_extension", False)
        keep.set(r, "use_sequencer", False)
        keep.set(r, "use_compositing", False)
        keep.set(r, "use_stamp", False)
        keep.set(r, "use_border", False)
        keep.set(r, "filepath", r.filepath)
        image = r.image_settings
        if hasattr(image, "media_type"):          # Blender 5: still pictures and video are chosen first
            keep.set(image, "media_type", "IMAGE")
        keep.set(image, "file_format", "PNG")
        keep.set(image, "color_mode", "RGB")
        for at, path in stills:
            scene.frame_set(at)
            r.filepath = path
            bpy.ops.render.render(write_still=True, scene=scene.name)
        if hasattr(image, "media_type"):
            image.media_type = "VIDEO"
        image.file_format = "FFMPEG"
        ff = r.ffmpeg
        for name, value in (("format", "MPEG4"), ("codec", "H264"), ("constant_rate_factor", "MEDIUM"), ("audio_codec", "NONE")):
            keep.set(ff, name, value)
        r.filepath = video
        bpy.ops.render.render(animation=True, scene=scene.name)
    finally:
        keep.undo()
        scene.frame_set(frame)
    return width, height


def camera_rows(scene, cam) -> list[dict]:
    rows, frame = [], scene.frame_current
    try:
        for at in range(scene.frame_start, scene.frame_end + 1):
            scene.frame_set(at)
            seen = cam.evaluated_get(bpy.context.evaluated_depsgraph_get())          # after constraints, parents and drivers
            matrix = seen.matrix_world
            rows.append({"frame": at, "matrix": [round(matrix[i][j], 6) for i in range(4) for j in range(4)],
                         "focalLengthMm": round(seen.data.lens, 4)})
    finally:
        scene.frame_set(frame)
    return rows


def export(scene, path: str, shot_id: str, shot_name: str = "", song_start: float = 0.0, song_title: str = "", with_stills: bool = True) -> dict:
    """Write the package. Raises ValueError with the reasons when it cannot be. -> the manifest."""
    problems = check(scene, shot_id)
    if problems:
        raise ValueError(" ".join(problems))
    cam = camera_of(scene)
    start, end = scene.frame_start, scene.frame_end
    path = os.path.abspath(path)
    with tempfile.TemporaryDirectory(prefix="pf_shotbridge_") as tmp:
        video = os.path.join(tmp, "preview.mp4")
        stills = []
        if with_stills:
            stills = [(start, os.path.join(tmp, "first.png"))] + ([(end, os.path.join(tmp, "last.png"))] if end != start else [])
        width, height = render_preview(scene, video, stills)
        if not os.path.isfile(video) or not os.path.getsize(video):
            raise ValueError("Blender did not write the preview video.")
        r = scene.render
        manifest = {
            "format": "pulseframe-shotbridge", "schemaVersion": 1, "packageId": uuid.uuid4().hex,
            "shot": {"id": shot_id, **({"name": shot_name.strip()[:120]} if shot_name.strip() else {})},
            "createdBy": {"tool": TOOL, "blenderVersion": bpy.app.version_string.split()[0]},
            "video": _entry(video, "preview.mp4"),
            "resolution": {"width": width, "height": height, "pixelAspect": _fraction(r.pixel_aspect_x / r.pixel_aspect_y)},
            "frameRate": _fraction(r.fps / r.fps_base),
            "frames": {"start": start, "end": end},
            "song": {"startSeconds": round(float(song_start), 3), **({"title": song_title.strip()[:200]} if song_title.strip() else {})},
            "camera": {"name": cam.name[:80], "sensorWidthMm": round(cam.data.sensor_width, 4), "frames": camera_rows(scene, cam)},
            "assignments": [{"objectName": o.name[:120], "assetId": str(o["pf_asset_id"]), "role": o["pf_role"]}
                            for o in scene.objects if o.get("pf_asset_id")][:200],
            "cues": [{"frame": m.frame, "text": m.name.strip()[:200]} for m in sorted(scene.timeline_markers, key=lambda m: m.frame)
                     if not m.camera and start <= m.frame <= end and m.name.strip()][:500],
            "stills": [{**_entry(p, f"stills/{os.path.basename(p)}"), "frame": at} for at, p in stills],
        }
        part = path + ".part"
        try:
            with zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("manifest.json", json.dumps(manifest, indent=1))
                z.write(video, "preview.mp4", zipfile.ZIP_STORED)
                for _, p in stills:
                    z.write(p, f"stills/{os.path.basename(p)}", zipfile.ZIP_STORED)
            os.replace(part, path)
        finally:
            if os.path.exists(part):
                os.remove(part)
    return manifest


class PF_Settings(bpy.types.PropertyGroup):
    shot_id: bpy.props.StringProperty(name="Shot id", description="As PULSEFRAME shows it, such as S01-04")
    shot_name: bpy.props.StringProperty(name="Name")
    song_start: bpy.props.FloatProperty(name="Starts in the song at (s)", min=0, max=14400, precision=3)
    song_title: bpy.props.StringProperty(name="Song")
    stills: bpy.props.BoolProperty(name="Include first and last frame", default=True)
    asset_id: bpy.props.StringProperty(name="Asset", description="The asset's id or a short name; PULSEFRAME lets you match it when you attach")
    role: bpy.props.EnumProperty(name="Is a", items=[(r, r.title(), "") for r in ROLES])


class PF_OT_tag(bpy.types.Operator):
    bl_idname = "pulseframe.tag"
    bl_label = "Tag selected"
    bl_options = {"REGISTER", "UNDO"}
    clear: bpy.props.BoolProperty(default=False)

    def execute(self, context):
        s = context.scene.pulseframe
        asset = re.sub(r"[^A-Za-z0-9._-]+", "-", s.asset_id.strip()).strip("-._")[:64]
        if not self.clear and not asset:
            self.report({"ERROR"}, "Type an asset id or name first.")
            return {"CANCELLED"}
        for o in context.selected_objects:
            for key in ("pf_asset_id", "pf_role"):
                if key in o:
                    del o[key]
            if not self.clear:
                o["pf_asset_id"], o["pf_role"] = asset, s.role
        self.report({"INFO"}, f"{'Cleared' if self.clear else 'Tagged'} {len(context.selected_objects)} object(s).")
        return {"FINISHED"}


class PF_OT_check(bpy.types.Operator):
    bl_idname = "pulseframe.check"
    bl_label = "Check"

    def execute(self, context):
        problems = check(context.scene, context.scene.pulseframe.shot_id)
        for p in problems:
            self.report({"ERROR"}, p)
        if not problems:
            self.report({"INFO"}, "Ready to export.")
        return {"CANCELLED"} if problems else {"FINISHED"}


class PF_OT_export(bpy.types.Operator):
    bl_idname = "pulseframe.export"
    bl_label = "Export for PULSEFRAME"
    filepath: bpy.props.StringProperty(subtype="FILE_PATH")
    filter_glob: bpy.props.StringProperty(default="*.shotbridge", options={"HIDDEN"})

    def invoke(self, context, event):
        problems = check(context.scene, context.scene.pulseframe.shot_id)
        if problems:
            self.report({"ERROR"}, " ".join(problems))
            return {"CANCELLED"}
        self.filepath = f"{context.scene.pulseframe.shot_id}.shotbridge"
        context.window_manager.fileselect_add(self)
        return {"RUNNING_MODAL"}

    def execute(self, context):
        s = context.scene.pulseframe
        path = self.filepath if self.filepath.lower().endswith(".shotbridge") else self.filepath + ".shotbridge"
        try:
            export(context.scene, bpy.path.abspath(path), s.shot_id, s.shot_name, s.song_start, s.song_title, s.stills)
        except (ValueError, OSError, RuntimeError) as e:
            self.report({"ERROR"}, str(e))
            return {"CANCELLED"}
        self.report({"INFO"}, f"Written: {path}")
        return {"FINISHED"}


class PF_PT_panel(bpy.types.Panel):
    bl_label = "Shot Bridge"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "PULSEFRAME"

    def draw(self, context):
        layout, scene = self.layout, context.scene
        s = scene.pulseframe
        col = layout.column()
        col.prop(s, "shot_id")
        col.prop(s, "shot_name")
        col.prop(s, "song_title")
        col.prop(s, "song_start")
        col.prop(scene, "camera")
        row = col.row(align=True)
        row.prop(scene, "frame_start")
        row.prop(scene, "frame_end")
        col.label(text="Timeline markers become cues.")
        box = layout.box()
        box.label(text="Say what the selected objects stand for")
        box.prop(s, "asset_id")
        box.prop(s, "role")
        row = box.row(align=True)
        row.operator("pulseframe.tag").clear = False
        row.operator("pulseframe.tag", text="Clear").clear = True
        layout.prop(s, "stills")
        layout.operator("pulseframe.check")
        layout.operator("pulseframe.export")


CLASSES = (PF_Settings, PF_OT_tag, PF_OT_check, PF_OT_export, PF_PT_panel)


def register():
    for c in CLASSES:
        bpy.utils.register_class(c)
    bpy.types.Scene.pulseframe = bpy.props.PointerProperty(type=PF_Settings)


def unregister():
    del bpy.types.Scene.pulseframe
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)
