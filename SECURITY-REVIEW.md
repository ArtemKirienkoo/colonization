# Security review summary

## Scope and status

This report summarizes the multiplayer security findings from the review of modified-client attacks and the fixes made in the working tree. All findings listed below have been addressed in the reviewed code. This does not constitute a complete audit of the application or its dependencies.

## Findings

| # | Severity | Finding | Affected area | Resolution |
|---|----------|---------|---------------|------------|
| 1 | 🟠 HIGH | Reconnect identity and host status could be claimed using client-supplied identifiers. | `src/main/server-unified.js` — reconnect and game-state handlers | Reconnect now requires a cryptographically random room token. The server resolves player identity and host role from that token, then rotates it after reconnect. |
| 2 | 🟡 MEDIUM | Untrusted room/player names could reach HTML rendering paths. | `src/main/server-unified.js`, `src/ui/splash.html` | Server-side display-name normalization rejects markup delimiters and control characters; room names are HTML-escaped before rendering in the room list. |
| 3 | 🟠 HIGH | Development-card hands could be disclosed to other players. | `src/main/server-unified.js` — development-card synchronization | Card hands are now sent only to the owning socket, including when synchronizing after reconnect. |
| 4 | 🟠 HIGH | Account operations could trust a client-provided player ID, allowing account impersonation. | `src/main/server-unified.js` — account, friends, and presence handlers | The server authenticates these operations with a random session token and derives the account ID from the server-side token mapping. Only token hashes are persisted. |
| 5 | 🟠 HIGH | A client could submit a board layout and influence shared game state. | `src/main/server-unified.js`, `src/ui/index.html`, `src/ui/splash.html` | The server generates the board and ignores client-provided map data; the clients no longer send a board when starting or restarting a game. |
| 6 | 🟡 MEDIUM | Victory-point synchronization exposed opponents’ hidden VP development cards through their total score, including in reconnect snapshots. | `src/main/server-unified.js` — `checkVictory`, reconnect, and game-state synchronization | The server keeps full totals for authoritative victory checks but sends each player their own full score and only public VP totals for opponents. |

## Validation performed

- `node --check` passed for `src/main/server-unified.js` and `src/ui/multiplayer.js`.
- Both inline scripts in `src/ui/index.html` parsed successfully with Acorn.
- `git diff --check` passed.
- A focused runtime test verified that the VP-card owner receives their full total, opponents receive only the public score, and the server retains the full total for victory evaluation.
- Earlier implementation checks included 100 generated-board constraint runs and Socket.IO smoke tests for reconnect authorization and private card synchronization.

## Limitations

The account-session persistence path was not exercised against a live MongoDB instance. The checks above validate the listed fixes, not the absence of every possible vulnerability.
