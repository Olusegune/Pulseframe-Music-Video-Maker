# Stage 2: asset revisions, shot pinning and reference roles

Status: **defaults accepted (see Decisions); steps 1 to 5 are done.** Baseline: 1.62.0 (`9e4df7f`). The table below describes 1.62.0.

## The goal

Replacing a picture must never silently change what an approved shot is made from. Every take should be able to say which pictures it was given.

This stage adds no new library and no new queue. It extends `library.py`, which stays the one place a shot's references come from.

## What happens today

| Behaviour | Where | Effect |
|---|---|---|
| A library item holds only a list of file paths | `library.py` | No history, no hashes, no "approved" version |
| Shots are assigned item ids | `library.shot_items` | Replacing an item's picture changes every shot that uses it |
| References are looked up when a job is **sent**, not when it is queued | `render.py` | A picture swapped while a job waits is the one sent |
| A job records no list of what it was given | `render.py` | A finished take cannot say which pictures made it |
| Adding a character picture in Materials copies over `assets/refs/character_<name>.<ext>` | `add_reference` in `lib.rs` | **The old picture is destroyed** |
| Importing a file reuses an existing file with the same name and size | `import_reference` in `lib.rs` | A different picture of equal size is silently ignored |

The last two lose or confuse the user's files, so they are fixed first.

Step 1 fixed those two, and two found while testing them: a package picture with the same file name as an earlier one was skipped, and a picture chosen on the Pictures step was swapped back to the older Materials picture on the next open.

## Design

### 1. Pictures are never overwritten

A picture that belongs to a revision is stored once, named by its content:

    assets/revisions/<sha256>.<ext>

Identical content is stored once. Nothing in this stage deletes from that folder.

`add_reference` and `import_reference` stop copying over, or reusing, a file whose content differs.

### 2. Items gain revisions, and keep `files`

```json
{
  "id": "c_1a2b3c4d", "kind": "character", "name": "Ada",
  "files": ["assets/revisions/9f…e1.png"],
  "current": "r_02",
  "revisions": [
    {"id": "r_01", "state": "archived", "at": 1796000000,
     "files": [{"path": "assets/revisions/4c…07.png", "sha256": "4c…07", "role": "identity"}],
     "source": {"how": "imported"}, "depends_on": []},
    {"id": "r_02", "state": "approved", "at": 1796100000,
     "files": [{"path": "assets/revisions/9f…e1.png", "sha256": "9f…e1", "role": "identity"}],
     "source": {"how": "generated", "job": "…", "model": "…", "inputs": ["c_1a2b3c4d@r_01"]},
     "depends_on": []}
  ]
}
```

- `id` of the item never changes, so existing assignments keep working.
- `files` keeps its working names, and the current revision holds a stored copy of the same content (`from` names the working file). Every existing reader keeps working.
- Only pictures are versioned; video and sound references are not.
- A revision's pictures never change after it is made. A new picture is a new revision.
- States: `candidate`, `approved`, `rejected`, `archived`. `current` always names an approved revision, or is absent.
- Today's "use this picture" (`refgen.use`, `refgen.own`) becomes: make a revision, approve it, make it current.
- Documents such as written specs stay on the item and are not versioned in this stage.

### 3. Shots pin revisions

In `shots.json`, beside the existing `approved` and `locked`:

```json
{"S03-02": {"approved": "job…", "pins": {"c_1a2b3c4d": "r_01"}}}
```

- A shot is pinned **when you approve its keyframe or its take**, to the revisions that job recorded.
- A shot with no pin follows the current revision, as today.
- `reference_files` is the only resolver: pinned revision if there is one, otherwise current.
- Pin changes go through the shot history, so Undo covers them.
- Unapproving does not remove pins. "Follow the latest" removes them, on one shot or a selection.

### 4. Jobs record what they were given

At queue time each job stores the revisions it will use, and sends exactly those:

```json
"refs_used": [{"item": "c_1a2b3c4d", "rev": "r_02", "role": "identity", "sha256": "9f…e1"}]
```

References a model cannot take are recorded as dropped, as the preview already reports them.

### 5. Staleness is worked out, not stored

- A shot is **behind** when a pin differs from the item's current revision.
- A revision is **stale** when something in `depends_on` is no longer current, for example an outfit view made from an older body.

Storing neither means they cannot disagree with the data.

### 6. Showing the affected shots

When a current revision changes, one sheet lists the shots pinned to the older one, with old and new pictures side by side. The choices are:

- **Keep** (the default): pins and footage stay as they are.
- **Adopt** for chosen shots: the pin moves. Existing keyframes, takes and approvals stay, and are marked "made with an earlier picture".

Nothing is rendered by this sheet. A re-render goes through the normal queue and price confirmation.

### 7. Reference roles

`identity`, `face`, `body`, `wardrobe`, `expression`, `pose`, `location`, `composition`, or none for older pictures.

- The role chooses the wording sent with the picture. A pose picture says: use only the pose, not the face, clothes or drawing style.
- The role sets the send order, so identity is kept when a model takes fewer pictures. A picture with no role counts as identity.
- A role is kept on the item for each picture (`roles`), and a job records the roles it was queued with.
- **Limit:** most models read a reference through wording alone. Roles make the instruction clear but cannot force a model to obey it.

## Older projects

| Case | Behaviour |
|---|---|
| First open | Each item with a picture gets one approved revision from its current files. Files are copied, originals stay where they are |
| Shots already approved | Pinned to that first revision and marked **assumed**, because the pictures actually used were never recorded |
| Opened again in 1.62.0 or earlier | The old app ignores the new fields and reads `files` |
| An old app, or Materials, changes `files` | On the next open the difference becomes a new revision. Pinned shots do not move |
| A referenced file is missing | Reported by name. The shot is not silently given the current picture instead |
| Unknown fields | Kept |

`sync_legacy` currently assigns `files` directly, so it has to create a revision instead.

## Safety rules

- Paths in `revisions` are checked with `safe.inside` on every read, since a project file can come from someone else.
- Revision ids and hashes are checked against a fixed pattern before they become part of a path.
- A hash that does not match its file is reported, and the file is not sent.
- Writes use the project lock and the existing replace-in-one-step write.
- No new network access and no new paid path.
- Removing a library item keeps its revision files, and Undo restores it with its history.

`rafter` has not been run for this design, as agreed: it waits until the whole effort is finished.

## Build order

Each step is a reviewable pull request.

1. **Stop losing pictures.** Fix `add_reference` and `import_reference`.
2. **Revisions.** Data, migration, `refgen.use` and `own`, with old-project fixtures.
3. **Records and pins.** `refs_used`, pinning on approval, the resolver, Undo.
4. **Affected shots.** The sheet, adopt and follow-latest, history of an item.
5. **Roles.** Choosing them, wording, send order.

## How we will know it works

All with fixtures and stand-in providers, with no paid calls.

- Replace a character's picture: an approved shot still sends the old one, an unapproved shot sends the new one.
- Replace a picture while a job is queued: the job sends what it recorded.
- Adopt on one shot: only that shot's pin moves, and no keyframe, take or approval is removed.
- Add a picture with the same name, and one with the same size: both originals survive.
- A 1.62.0 project opens, saves, reopens in 1.62.0, and reopens in the new version with its pins intact.
- A project packed and unpacked elsewhere resolves every pinned revision.
- A project file with a path outside its folder is refused.

## Not in this stage

Asset Studio screens, generating separate views, sheet assembly, ProducerOne import, proportions, and revisions of written specs.

## Decisions for you

Each has a default I would build unless you say otherwise.

1. **When is a shot pinned?** Default: on approving its keyframe or its take. The alternative, pinning only when you ask, leaves the original problem in place for anyone who never asks.
2. **Removing an item that approved shots are pinned to.** Default: warn with the list of shots, then let those shots keep using their pinned pictures. The alternative is to remove it everywhere, as today.
3. **Existing approved shots.** Default: pin them to today's pictures, marked "assumed". The alternative is to leave them unpinned until approved again.
