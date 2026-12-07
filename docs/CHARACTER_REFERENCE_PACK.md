# Character reference pack (1.92.0)

Engine: `analysis/pulseframe_analysis/charpack.py`. Screen: `src/PackTab.tsx`. Panels are priced and queued by `refgen` (the same confirmation, budget and Local First guards).

## Flow

Asset studio, choose a character, **Reference pack**: pick the master picture, confirm it shows only this character, tick what it shows, approve the design of unseen parts, choose any change, approve. Then choose sheets or panels, see the price, generate, approve or retry each panel, and put approved panels on a sheet.

## What is kept

`item.pack` holds the master (with a design number), the approved panels, contact sheets and the history of replaced ones. The character's files are not changed.

## Limits

- The app does not look at the picture: the person says how many people are in it and what it shows. Only pictures shared by two characters in the library are detected.
- Approved panels are not yet routed to shots.
- Vocal panels are approximate mouth shapes, not timed lip-sync.
- No cancel button for a batch in this tab.
- Tested with a stand-in provider only: an imported portrait, an imported character sheet, a character made in the app, and a ProducerOne-style package with a cast lineup. No real model has drawn a panel.
- The in-app guide and its screenshots do not cover this tab yet.
