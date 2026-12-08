# Bug register

Found in 1.109.0, Windows 11. Fixed entries are fixed in 1.109.1 on `stabilization/1.109`. Every fixed entry had a failing test first, except STAB-03, which was confirmed by reading the code (the retry command took no confirmation).

## Fixed

| ID | Severity | Steps | Expected | Actual | Cause | Commit | Regression test |
|---|---|---|---|---|---|---|---|
| STAB-01 | High (data loss) | Damage or lock `jobs.json`, then queue or let the renderer save | Refuse, keep the file | Read as empty and written over; ids of paid renders lost. Clean up could also see every take as unused | One reader returned "empty" for any error | `c122086` | test_stab_queue |
| STAB-02 | High (double spend) | A send takes minutes; a second renderer starts | The send is left alone | Marked "uncertain", offering to send it again | Recovery ignored who was sending | `c122086` | test_stab_queue |
| STAB-03 | High (consent) | Press Retry, Try again or Send again | Price shown, then a yes | A paid render was queued at once | `resolve_job` had no spend gate | `dc09baf` | retry.dom test, spendgate, two Rust tests |
| STAB-04 | High (double spend, data loss) | Back up while a render waits, let it finish, restore | No second send; history kept | Sent and charged again; record rolled back; an old overnight run could restart | The render record was restored like ordinary state | `0f433bb` | test_stab_restore |
| STAB-05 | High (unasked spend) | Open a `.pulse` that holds waiting renders | Nothing sent | The renderer starts on open and sends them with the opener's keys | Packages carried the queue as it was | `0f433bb` | test_stab_restore |
| STAB-06 | Medium | Open a damaged or unsafe `.pulse` | Clear message, nothing left | Half a project left in the projects folder; raw errors | Files written straight into place | `0f433bb` | test_stab_restore |
| STAB-07 | High (data loss) | Damage `shots.json`, `keyframes.json` or `project.json`, then change anything | Refuse | Written over; automatic backups of the damaged state pushed good ones out | Writers treat unreadable as empty | `b90c65a` | test_stab_damaged |
| STAB-12 | Medium (test isolation) | Run the engine tests with `ELEVENLABS_KEY` set | No test can see it | The key stayed in the environment (network was still blocked) | The test setup listed provider name prefixes | this branch | test_stab_isolation |
| STAB-08 | Medium (double spend) | Copy a project folder with waiting renders and open the copy | Nothing sent from the copy | The copy sent them again | A waiting render did not remember where it was queued | this branch | test_stab_copied |
| STAB-10 | Medium (data loss) | Damage a project file, then use an action that saves without the project lock | Refuse | Written over | The check lived only in the lock | this branch | test_stab_writers, one Rust test |

## Open

| ID | Severity | Finding | Why it is open | Suggested disposition |
|---|---|---|---|---|
| STAB-09 | Low | Windows smaller than 1100x700 logical (for example 1366x768 at 150%) are not supported; the player covers the left rail | Below the app's minimum window size | Accept and document |
| STAB-11 | Low | Many engine commands are handed every provider key, not only the one they need | No leak shown; narrowing it touches many commands | Accept for now |
| S-04 | Medium | Engine packages install without hashes (from SECURITY_REVIEW.md) | Open before this pass | Owner's decision |
| S-05 | Low | The asset protocol can read the whole home folder if the screen were ever compromised | Open before this pass | Owner's decision |
| S-12 | Info | The installer is not code-signed | Needs a certificate | Owner's decision |

Known limit of STAB-08: renders already waiting when the app was upgraded do not remember their folder, so a copy made of those can still send them. Moving or renaming a project folder also parks its waiting renders; Retry sends them after showing the price.
