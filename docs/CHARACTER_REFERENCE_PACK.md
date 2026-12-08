# Character reference pack (1.92.0)

Engine: `analysis/pulseframe_analysis/charpack.py`. Screen: `src/PackTab.tsx`. Panels are priced and queued by `refgen` (the same confirmation, budget and Local First guards).

## Flow

Asset studio, choose a character, **Reference pack**: pick the master picture, confirm it shows only this character, tick what it shows, approve the design of unseen parts, choose any change, approve. Then choose sheets or panels, see the price, generate, approve or retry each panel, and put approved panels on a sheet.

## What is kept

`item.pack` holds the master (with a design number), the approved panels, contact sheets and the history of replaced ones. Approving a panel does not change the character’s files. **Use for shots** explicitly adds an approved, current panel to the existing versioned references with a semantic role. Remove from shot references reverses that addition; earlier queued jobs keep their recorded revisions.

## Limits

- The app does not look at the picture: the person says how many people are in it and what it shows. Only pictures shared by two characters in the library are detected.
- Shot routing is explicit, not automatic semantic matching. Model input limits still apply; inspect the shot input preview for omitted references. If an earlier approved panel was already published, it stays a reference until explicitly removed in the asset Overview/Details. Replacing a pack panel does not silently replace it in existing shots.
- Vocal panels are approximate mouth shapes, not timed lip-sync.
- **Stop pending panels** cancels only waiting, unclaimed jobs for this character. Jobs being prepared or submitted can still finish and incur charges.
- Image quality remains tested with a stand-in provider only: an imported portrait, an imported character sheet, a character made in the app, and a ProducerOne-style package with a cast lineup. No real model has drawn a panel.
- The in-app guide and its screenshots do not cover this tab yet.

## Hardening branch (December 8, 2026)

Master/panel comparison and locally drawn contact-sheet labels are available. New masters store a content hash; new jobs record the applied design context and refuse a changed source picture before submission. Pack estimates carry a stale-design/input/price signature, rechecked before queuing. Older records remain readable without pretending their missing provenance is verified.

New shot jobs record the pack design context alongside existing reference revisions. A changed master or applied look/proportions can mark a take as using an earlier design in the existing shot browser. Nothing is regenerated or unapproved automatically.
