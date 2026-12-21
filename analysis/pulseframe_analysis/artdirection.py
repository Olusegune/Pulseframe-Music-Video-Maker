"""Art direction catalog: pick what kind of film this is (Anime, 2D Cartoon, Stylized 3D) and one of its looks, once, for the whole project.

Each look is a short description of how the picture is drawn. Choosing one sets the project look (`look.style`, one of the ids in styles.json) and writes the description into the Style Bible's
"Also" note, so every keyframe and video prompt that follows starts from it. Nothing already made is changed or remade: `impact` (stylebible.py) still tells you what no longer matches.
Choosing "live" only clears the record; the look and the note stay as they are.

Recorded in `project.json` as `look.art = {mode, look, set}`. Free and local; nothing here sends or charges anything.

  python -m pulseframe_analysis.stylebible art_options <project>
  python -m pulseframe_analysis.stylebible art_get <project>
  python -m pulseframe_analysis.stylebible art_set <project> --data '{"mode": "anime", "look": "Mecha"}'
"""
from __future__ import annotations

import re
import time

from .projectlock import writes

MODES = ("live", "anime", "cartoon", "3d")
NAMES = {"live": "Live action or other", "anime": "Anime", "cartoon": "2D Cartoon", "3d": "Stylized 3D"}
NOTE_TAG = "[Art direction]"
NOTE_LIMIT = 400

ANIME = {
    "Classic Cel": "Clean contours, two painted shadow values, saturated skies",
    "Cinematic": "Delicate rim light, painted clouds, layered atmospheric depth",
    "Shonen Action": "Angular silhouettes, tapered speed strokes, fiery contrast",
    "Dark Fantasy": "Engraved details, cool moonlight, heavy shadow masses",
    "Seinen Ink": "Natural proportions, fine crosshatching, muted earth tones",
    "Supernatural": "Violet energy spill, sharp electric contours, luminous edges",
    "Mecha": "Hard surface panel lines, mechanical highlights, precise perspective",
    "Cyberpunk": "Neon reflections, wet surfaces, magenta and cyan separation",
    "Samurai Ink": "Dry brush edges, spare negative space, single vermilion accent",
    "Martial Arts": "Readable silhouettes, clean arcs, earthy outdoor palette",
    "Retro Cel": "Analog grain, warm painted skies, crisp cel shadow edges",
    "Expressive Motion": "Elastic lines of action, flying accents, asymmetrical shapes",
    "Watercolor": "Granulated pigment, soft washes and reserved whites",
    "3D Cel": "Sculpted volumes, graphic terminators, drawn contour lines",
    "Hybrid 2D/3D": "Drawn foreground characters, dimensional backgrounds, lens depth",
    "Afrofuturist": "Indigo shadows, intricate gold geometry and radiant metal accents",
}
CARTOON = {
    "Rubber Hose": "flexible curved limbs, rhythmic bends",
    "Golden Age": "broad theatrical silhouettes, painted backgrounds",
    "Classic Cel": "clean ink and two-tone cel shadows",
    "Vintage Technicolor": "saturated primaries and soft grain",
    "Bold Graphic": "heavy contours and simple graphic fills",
    "Geometric": "angular forms and sharply blocked shadows",
    "Rounded Family": "soft silhouettes and inviting warm colors",
    "Contemporary Sitcom": "restrained gestures and dry reaction poses",
    "Preschool": "large friendly shapes and gentle contrast",
    "Educational": "clear staging and readable gestures",
    "Storybook": "hand-painted edges and layered gouache",
    "Crayon and Chalk": "waxy marks and paper grain",
    "Watercolor": "granulated washes and reserved whites",
    "Ink and Wash": "expressive brush lines, sparse color",
    "Paper Cutout": "layered paper edges and shallow shadows",
    "Sketchbook": "lively pencil contours and construction lines",
    "Superhero": "heroic diagonals and dynamic perspective",
    "Comic Book": "halftone shadows, graphic ink accents",
    "Fantasy Adventure": "ornamental linework and painted scenery",
    "Science Fiction": "graphic technology shapes and luminous accents",
    "African Folktale": "textile rhythms and earth-pigment colors",
    "Afrofuturist": "geometric silhouettes and indigo gold contrast",
    "Mid-Century Modern": "abstract backgrounds and flat color blocks",
    "Minimalist Vector": "economical lines and simple color planes",
}
LOOKS = {"anime": ANIME, "cartoon": CARTOON}

# Which style in styles.json each look uses (the one the pictures and the Style Bible are written in). A look not listed takes the mode's own style.
DEFAULT_STYLE = {"anime": "anime", "cartoon": "digital-2d"}
STYLE_FOR = {
    "anime": {"Watercolor": "painterly", "3D Cel": "cel-shaded-3d", "Hybrid 2D/3D": "2-5d", "Afrofuturist": "afrofuturist", "Retro Cel": "hand-drawn-2d"},
    "cartoon": {"Rubber Hose": "rubber-hose", "Golden Age": "hand-drawn-2d", "Classic Cel": "hand-drawn-2d", "Vintage Technicolor": "hand-drawn-2d", "Sketchbook": "hand-drawn-2d",
                "Bold Graphic": "western-tv", "Geometric": "western-tv", "Rounded Family": "western-tv", "Contemporary Sitcom": "western-tv",
                "Storybook": "painterly", "Crayon and Chalk": "painterly", "Watercolor": "painterly", "Ink and Wash": "painterly",
                "Paper Cutout": "cutout", "Comic Book": "motion-comic", "Afrofuturist": "afrofuturist", "Mid-Century Modern": "limited"},
}
# Stylized 3D: the 3D styles that exist in styles.json, in the order they are offered.
LOOKS_3D = ("stylized-3d", "feature-3d", "cel-shaded-3d", "low-poly")


def _styles() -> dict:
    from . import render
    return render.styles()


def _looks_3d() -> dict:
    """{look name: (style id, one line of its words)} for the 3D styles present in styles.json."""
    styles = _styles()
    out = {}
    for sid in LOOKS_3D:
        s = styles.get(sid)
        if isinstance(s, dict) and s.get("name"):
            words = str(s.get("description") or s.get("prompt") or "").split(". ")[0].strip(" .")
            out[s["name"]] = (sid, words)
    return out


def _style_of(mode: str, look: str) -> str:
    return STYLE_FOR.get(mode, {}).get(look) or DEFAULT_STYLE[mode]


def options() -> dict:
    """For the picker: the modes, and each mode's looks with their words. `n` is the look's place in the list, which is also the number of its sample picture (public/animation/<mode>/<n>.webp; Stylized 3D has none)."""
    looks = {m: [{"n": i, "name": n, "words": w} for i, (n, w) in enumerate(LOOKS[m].items())] for m in ("anime", "cartoon")}
    looks["3d"] = [{"n": i, "name": n, "words": w} for i, (n, (_, w)) in enumerate(_looks_3d().items())]
    return {"modes": [{"id": m, "name": NAMES[m]} for m in MODES], "looks": looks}


def _project(d: str) -> dict:
    from .stylebible import _project as p
    return p(d)


def get(d: str) -> dict:
    """What this project was set up as: {mode, look, words, name}. A project with nothing chosen is 'live' (the ordinary looks), so every older project reads the same as before."""
    look = _project(d).get("look")
    rec = (look.get("art") if isinstance(look, dict) else None) or {}
    mode, name = rec.get("mode"), rec.get("look")
    if mode == "3d" and name in _looks_3d():
        return {"mode": mode, "look": name, "words": _looks_3d()[name][1], "name": NAMES[mode]}
    if mode in LOOKS and name in LOOKS[mode]:
        return {"mode": mode, "look": name, "words": LOOKS[mode][name], "name": NAMES[mode]}
    return {"mode": "live", "look": None, "words": "", "name": NAMES["live"]}


def _note(old: str, mode: str | None, look: str | None, words: str) -> str:
    """The Style Bible 'Also' note with our line replaced (or removed when mode is None); the user's own words are left as they were."""
    kept = re.sub(r"\s*\[Art direction\][^\[]*", "", old or "").strip()
    if mode is None:
        return kept
    return (kept + " " + NOTE_TAG + " " + look + ": " + words).strip()


@writes
def set_art(d: str, mode: str, look: str | None = None) -> dict:
    """Choose Anime, 2D Cartoon, Stylized 3D (and a look) for the whole project, or 'live' to clear the choice.
    Sets the project look and writes the look's words into the Style Bible. Never touches a picture or take already made; the result carries `impact` so the screen can say what no longer matches."""
    from . import stylebible
    if mode not in MODES:
        raise SystemExit("Choose Anime, 2D Cartoon, Stylized 3D, or neither.")
    project = _project(d)
    lk = project.get("look") if isinstance(project.get("look"), dict) else {"style": "auto"}
    if mode == "live":
        lk.pop("art", None)
        project["look"] = lk
        stylebible._write(d, project)                                       # noqa: SLF001
        return {**get(d), "note": "The look and the notes already written stay as they are; change them in Art direction.", "impact": stylebible.impact(d)}
    if mode == "3d":
        found = _looks_3d()
        look = look or next(iter(found), None)
        if look not in found:
            raise SystemExit("Choose one of the looks listed for Stylized 3D.")
        style_id, words = found[look]
    else:
        look = look or next(iter(LOOKS[mode]))
        if look not in LOOKS[mode]:
            raise SystemExit("Choose one of the looks listed for " + NAMES[mode] + ".")
        style_id, words = _style_of(mode, look), LOOKS[mode][look]
    if style_id not in _styles():
        raise SystemExit("That look is not in the library.")
    bible = dict(lk.get("bible") or {})
    note = _note(str(bible.get("notes") or ""), mode, look, words)
    if len(note) > NOTE_LIMIT:
        raise SystemExit("Shorten the Also note in Art direction first.")
    bible["notes"] = note
    lk["bible"] = bible
    lk["style"] = style_id
    lk["art"] = {"mode": mode, "look": look, "set": int(time.time())}
    project["look"] = lk
    stylebible._write(d, project)                                           # noqa: SLF001
    return {**get(d), "style": style_id, "note": "", "impact": stylebible.impact(d)}
