# Asset studio and direction: where each acceptance criterion is checked

All engine tests are in `analysis/tests/`. No test calls a paid model: providers and the AI brain are stand-ins. A passing test shows the app behaves as described; it does not show how well a real model follows the words.

| Criterion | Checked by | Limits |
|---|---|---|
| Create and approve characters, outfits, props and places | `test_asset_acceptance.py`, `test_refgen_cards.py` | Approval is tested on generated pictures, not once for each kind |
| Extra views keep identity and reference bindings | `test_item_views.py` | |
| ProducerOne assets keep IDs and revisions | `test_productionone.py` | Proportion and skin profiles are not in ProducerOne's package yet |
| Updates identify affected shots without overwriting footage | `test_shot_pins.py`, `test_asset_revisions.py` | |
| Art style and body proportions stay independent | `test_asset_acceptance.py` | |
| A fast song with restrained grief gets no unasked dancing | `test_performance_director.py` | |
| Camera changes do not change ownership or occupancy | `test_asset_acceptance.py` | Places only; contact and support are not recorded |
| No photographic pores on stylised materials | `test_cleanimage.py` | |
| Missing visual review is never visual approval | `test_review.py`, `test_review_performance.py` | |
| Portable projects reopen with their media | `test_asset_acceptance.py` | Copy on one computer, not a second computer |
| Old projects, custom prompts and performance modes still work | `test_asset_revisions.py`, `test_anatomy.py`, `test_promptwriter.py`, `test_performance_director.py` | |

Not built from the original request: lighting studies, the ProducerOne export of profiles, a film-wide list of shots made with an earlier shape, and prompts built from the resolved shot direction.
