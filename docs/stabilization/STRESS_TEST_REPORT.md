# Stress test report

2026-12-08. Intel i5-10400F, 32 GB, Windows 11. Synthetic projects (`scripts/stress_test.py`, seed 7): 10 shots a scene, 4 takes a shot in mixed states, 67 assets with 2 to 4 pictures each. No network, keys or provider calls.

## Engine (each time is a new engine process, as in the app)

| Action | 50 shots cold / warm | 200 shots | 600 shots |
|---|---|---|---|
| Open (storyboard) | 3.03 / 0.62 s | 3.13 / 0.68 s | 9.92 / 1.10 s |
| Asset browser | 0.21 / 0.21 s | 0.23 / 0.31 s | 0.24 / 0.23 s |
| Select a shot's references | 0.21 / 0.21 s | 0.23 / 0.22 s | 0.24 / 0.24 s |
| Lock a shot | 0.15 / 0.13 s | 0.18 / 0.17 s | 0.17 / 0.17 s |
| Backup | 0.14 / 0.12 s | 0.19 / 0.16 s | 0.19 / 0.15 s |
| Pack `.pulse` | 1.00 s | 2.55 s | 6.09 s |
| Open `.pulse` | 0.87 s | 1.29 s | 1.78 s |
| Peak memory, any action | 40 MB | 42 MB | 46 MB |

The cold open includes making thumbnails the first time.

## Queue record at 600 shots (2400 jobs, 3.2 MB)

Saving one job change: 115 ms. Refresh: 13 ms. Claim: 13 ms. Each change rewrites the whole record; a render makes a handful of changes, so this was not treated as a bottleneck. No temporary files were left. Memory did not grow over 25 further opens in one process.

## Screen (browser preview with a stand-in backend: drawing only)

| Shots | Open Studio | Select shot, median / worst | Open Assets | Memory after 8 reopens |
|---|---|---|---|---|
| 50 | 1051 ms | 149 / 453 ms | 98 ms | 31 to 50 MB |
| 200 | 977 ms | 188 / 411 ms | 107 ms | 32 to 31 MB |
| 600 | 1009 ms | 150 / 319 ms | 111 ms | 38 to 43 MB |

No page errors. The timeline draws only the cards in view.

## Proposed budgets (to be agreed by the owner)

At 600 shots on this computer: first open under 15 s, later opens under 2 s, selecting or changing a shot under 0.5 s, packing under 15 s, no steady memory growth. All measurements above are inside these.

## Not measured

Export of a large film with real media, the installed app's own start-up and memory, process clean-up after closing the installed app, and a slow or nearly full drive.
