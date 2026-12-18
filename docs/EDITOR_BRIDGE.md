# Editor bridge

What PULSEFRAME hands to an editor, and what has really been imported.

| File | Made by | For |
|---|---|---|
| `.xml` (Final Cut Pro XML, xmeml) | `editor_export.py` | Premiere Pro and DaVinci Resolve |
| `.otio` (OpenTimelineIO) | `editor_bridge.py` | DaVinci Resolve and other OTIO tools |
| `.edl`, `.srt`, `markers.csv` | `editor_export.py`, `editor_bridge.py` | any editor: the cuts, captions, markers |
| `import.jsx` and lists | `editor_export.py` | After Effects |
| Portable package folder | `editor_bridge.py` | moving a project to another computer |

No proprietary format is invented. OTIO is written to its published schema (`Timeline.1`, `Stack.1`, `Track.1`, `Clip.2`, `Gap.1`, `ExternalReference.1`, `Marker.2`). Every file is read back after it is written (`validate`): missing media, a clip longer than its source, overlapping clips, mixed frame rates, a damaged package copy.

## What was imported for real (18 Dec 2026)
| Editor | Result |
|---|---|
| OpenTimelineIO 0.18.1 (the reference library) | Read both timelines: names, cut points, media references, tracks. |
| DaVinci Resolve Studio 21.2.1 | Both `.otio` files and the portable folder imported through the scripting call into a scratch project. Cuts landed at the right frames (36 and 24 frames at 24 fps), picture and sound tracks were present, markers arrived at the right frames with their colours, and the media was online from the package's own `media/` folder after the original files were removed. The Final Cut XML imported its first timeline (the finished film). The scratch project was deleted. |
| Premiere Pro | Not tried: it is not installed here. The XML is the standard Final Cut Pro XML that Premiere documents importing. |
| After Effects | Not tried: its program file was not found in the installed folder, so the script could not be run. |

## Things learned
- Resolve returns nothing for an `.otio` whose clips use a `file:///C:/...` or `file://localhost/...` address on Windows. A plain path, or a path relative to the `.otio`, imports. The files therefore use plain paths.
- Through the scripting call, Resolve imported only the first sequence of the XML. The two OTIO files import one timeline each.
- A portable package keeps media beside the timelines and uses relative paths, so moving the folder does not break the links. The Final Cut XML stays path-absolute (the format needs it), so it is not part of the package.

## Not done
Final Cut Pro X (`.fcpxml`), AAF and Premiere's own project file are not written: they were not asked for here and could not be tested on this computer.
