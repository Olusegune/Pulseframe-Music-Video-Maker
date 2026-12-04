# Stage 4: ProducerOne import and portable projects

Status: **step 1 is in ProducerOne pull request 151; step 2 is built; step 3 is built.** Baseline: Pulseframe 1.64.0; ProducerOne `origin/main` as read on 2026-12-04.

## The goal

Bring a ProducerOne production into a Pulseframe project, knowing which picture belongs to which asset and whether it was approved, and move a project to another computer without losing anything.

## What happens today

| Fact | Where (ProducerOne unless said) |
|---|---|
| The exported manifest has `format`, `version`, `status`, `project` (a title), `analysis`, `plannedSheets`, `shots`, `jobs`, `audit`, `sceneCoverage`, `compiledAt` | `buildProductionZip` in `src/App.tsx` |
| The published contract requires `schemaVersion`, `mode`, `projectId` and `entries`, none of which are written | `contracts/production-one-package.schema.json` |
| Pictures are stored as `Approved References/NN_<file name>`, and the manifest does not say which asset each is | `src-tauri/src/lib.rs` |
| `Manifests/asset_ledger.csv` records each picture by its path on the exporting computer | `buildProductionZip` |
| Pulseframe only accepts a manifest with `schema_version`, `project` and `assets`, so this package is refused | Pulseframe `producer_import.py`, `_is_manifest` |

So an adapter written today would have to guess the asset from a file name. We will not guess.

The ledger also puts the exporter's folder names (which can include their user name) into a package meant to be shared.

## Design

### 1. Fix the export (ProducerOne)

- Add `schemaVersion: 2`, `mode`, `projectId` and `entries` to the manifest, keeping the fields it has.
- Each entry: `id`, `assetId`, `name`, `type`, `relativePath` (the path inside the ZIP), `sha256`, `size`, `approved`, `stale`, `required`.
- `assetId` and `type` are new in the contract; the schema and `packageContract.ts` are updated with them.
- The ledger records the path inside the ZIP, never a local path.
- Validate the manifest with `validatePackageContract` before the ZIP is reported as made.
- Keep one real exported package as a fixture, copied into Pulseframe's tests, so the two apps are tested against the same file.

`projectId` must stay the same when the project is renamed. ProducerOne's current project id is made from the title, so a stored random id is needed.

### 2. A versioned adapter (Pulseframe)

- A new module reads `format: "production-one-package"` and turns it into what `producer_import.apply` already takes. No second import path or library.
- It names the schema versions it reads and refuses others with a plain message.
- A package without `entries` (made before the fix) is refused with the advice to export it again.
- Assets are matched by `projectId` and `assetId`, so importing again updates instead of duplicating.
- A new picture is a new revision. Pinned shots keep theirs.
- Fields Pulseframe does not understand are kept in `assets/producer/`.

| ProducerOne state | In Pulseframe |
|---|---|
| approved and not stale | the item's picture |
| not approved, or stale | listed in the import report, not used |

### 3. Portable projects

`packer.py` already packs a project folder. What is missing is proof: a test that packs a project with revisions, pins and views, unpacks it elsewhere, and resolves every pinned picture. Fix whatever that finds. Anything a project points to outside its folder is listed before packing.

### What step 2 does

- Only assets are imported: no shots, song, choreography or Production Bible.
- A new project is made from the home screen (it still needs a song). An open project is updated from the Asset studio.
- A re-import replaces ProducerOne's name, description and never rules on the item; pictures added in Pulseframe stay.
- The fixture in the tests is the exporter's own sample, whose picture is not a real image, so the accepting path is tested with packages built in the test.

### What step 3 found

- Revisions, pins, views and queued pictures already survived a move.
- The packed `project.json` held full folder paths of the song and package; they are now cut to file names.
- Installed fonts and pictures outside the folder do not travel. They are listed in the message **after** packing, not before: the file is complete either way.

## Safety rules (a package comes from someone else)

- Keep the existing ZIP limits (size, file count, no path leaving the folder), and delete the temporary folder afterwards.
- Every `relativePath` goes through `safe.inside`; ids through a fixed pattern before becoming part of a name.
- Size and SHA-256 must match, and a picture must open as a picture. A mismatch refuses that entry and says so.
- Text from the package is length-limited, never run, never used as a path.
- No network access and nothing billable during import.

`rafter` is still deferred to the end of the whole effort, as agreed.

## Build order

1. ProducerOne: export fix, tests and a fixture (its own repository and pull request).
2. Pulseframe: adapter and import report, against that fixture.
3. Pulseframe: pack and unpack proof and fixes.

## Decisions for you

1. **Change ProducerOne?** Default: yes, as step 1 in its own pull request. Without it there is nothing safe to import.
2. **Unapproved pictures.** Default: report them and do not import them. The alternative is to import them as candidates you can approve.
3. **Old packages without `entries`.** Default: refuse and ask for a new export. The alternative is to import the pictures unmatched for you to assign by hand.

## Not in this stage

Proportions and lighting studies (stage 5), the resolved shot direction plan (stage 6), and any link between the two apps while they run.
