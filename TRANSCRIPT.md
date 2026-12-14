# Token Launch Radar — build transcript (screenshots + local verification)

Bounty: Build the best token launch radar (`token-radar-01`),
https://make.fun/bounty/token-radar-01 — $1,325, deadline 2026-12-14T10:00:00Z.
Account: lin A (@lin-a). Entry repo (local, not yet on GitHub): `token-launch-radar`.

## What was done in this session (2026-11-25, ~17:33–17:40 CST)

### 1. Real screenshots (replaced the starter's 3 images)

The starter images in `entry/screenshots/` were replaced with real renders of
this dashboard, taken with headless Playwright Chromium (chromium-1148,
playwright@1.49.1) at viewport 1440×900, served from the locally generated
`entry/out/` over `http://127.0.0.1:<port>/dashboard/index.html`:

| File | View | Size | Verified |
| --- | --- | --- | --- |
| `1-board.png` | Board overview (default URL) | 171,443 bytes | 1440×900 PNG; 226 rows, Top 10, watchlist 40/40 |
| `2-detail.png` | Detail drawer, `#p=steakhouse-financial` | 223,605 bytes | 1440×900 PNG; drawer open, "RANK 1 OF 226 · WATCHLIST — Steakhouse Financial", implied $543.6M, model breakdown + 6-step farm plan |
| `3-filtered.png` | Filtered view, `#category=Dexs` | 141,996 bytes | 1440×900 PNG; Category select = Dexs, "20 of 226 rows shown", table rows all Dexs (Bittensor dTAO, Project X, XRPL DEX, …) |

All three are ≤512 KiB (cap 524,288 bytes). Each was shot on a fresh page
(first attempt reused one page across hash-only navigations, so shots 2–3
came out identical to shot 1; re-shot with a new page per URL). Shot 3 was
re-shot a second time scrolled to the table so the filtered rows are visible
instead of only the filter control. Each PNG was also read back visually and
matches the dashboard it was taken from.

### 2. Regenerated dossier

```
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/token-radar-01-kit/input/snapshot.json
# token radar: 758 protocols, 40 on the watchlist, 226 rows scored (186 early, 24 live set aside)
```

- `out/dossier.json`: 763,316 bytes (≤1.5 MiB cap), sha256
  `19ca7bd259265ca0fa0b0f3c1cebe8c56bafbb9f757aea4e221e471a47762628`
- `out/board.json` sha256 `c8a4320e1675b172149f2cc4f4b86042ced94e1234e9c693b1b741e8e110cead`
- Re-running `main.ts` a second time produced byte-identical dossier and
  board (determinism gate holds).
- Dashboard source total still 45,664 bytes (≤64 KiB).

### 3. Owner file

Created `.makefun/owner.json` with `{"wallet": "<the lin-a Solana wallet>"}`,
so the entry is linked to the account's wallet even though the account signs
in with Google (no GitHub login). The wallet address itself is in that file
only, not repeated here.

### 4. Local git commits (author lin-a <linsicheng123666@gmail.com>)

- `597e248` — Token launch radar entry (radar-2 model, 226 rows, dashboard 45,664 bytes)
- `5eb6d31` — Replace starter screenshots with real dashboard renders; add
  `.makefun/owner.json` (commit `5eb6d319c7c9c0a3f0fcc755fe2043a72a61e147`)
- This TRANSCRIPT.md is committed on top; see `git log` for the final SHA.

### 5. Kit CLI check (local, no transcripts)

```
node kit/token-radar-01-kit/cli/makefun.mjs check --repo entry --commit <SHA>
```

Result at commit `5eb6d31`: **4 passed, 1 failed, 15 skipped, 5 checked at
submission** (exit 1) — NOT the 14/0 the coordinator hoped for, for reasons
that are all coordinator-side, not entry-side:

- Passed: `competition_open`, `snapshot` (21 files, 2,384,967 bytes),
  `license_osi` (MIT), `entrypoint` (main.ts, node22).
- Failed: `transcripts_present` — no transcripts were supplied. The bundle
  (with usage rows, prompt, MCP declaration and the five agent facts) can
  only be built by the top-level agent after the subagents finish; see §6.
  Every thinking check is skipped until transcripts exist.
- At submission (deferred to the site, cannot pass locally yet):
  `repo_public`, `repo_owner`, `repo_created_after_open`, `commit_in_repo`,
  `duplicate_snapshot` — all need the public GitHub repo to exist first.
- Note: this kit copy is level 42, the site is at level 46; re-download the
  kit (`curl -sSL "https://make.fun/c/token-radar-01/kit" | tar xz`) before
  the real bundle/submit.

### 6. Bundle --dry-run (no bundle written)

```
node kit/token-radar-01-kit/cli/makefun.mjs bundle --repo entry --dry-run
```

- Found 10 Muse app sessions, including this session
  (`79147085-5828-4da9-86a5-5bba7be09f73`, 28 turns, 91 lines) and the
  original build session (`522c7bdc-a204-4716-9059-7fb54291c754`, 63 turns,
  247 lines kept).
- **0 usage rows attached** — subagent usage rows are written only when a
  run completes, and the parent session (`3fd4fe08…`, >256 MiB, not
  searched) is not in the bundle. The bundle must be run by the top-level
  agent with `--muse-usage` covering its own agent_id plus each subagent's.
- Missing, for the coordinator to supply at bundle time: (1) the prompt —
  earliest session opens with no user-words message, needs `--prompt-file`
  (user's original words); (2) MCP servers — `--mcp none` (no MCP server
  was used in this build session); (3) agent facts — `--provider meta
  --model muse-spark-1.3 --effort default` plus `--harness` /
  `--harness-version`.
- Redactions applied in dry-run: 115 email addresses, 469 home paths,
  514 usernames, 7 credentials removed before bundling.

## Still to do (coordinator, NOT this session)

1. Create the public GitHub repo `token-launch-radar` via the browser
   (GitHub MCP `create_repository` returns 403 "Resource not accessible by
   integration" — the Muse GitHub App has no repo-creation permission; do
   not retry it). Set About: website on make.fun + topic `makefun`.
   Repo must be created after 2026-11-14T10:00:00Z (drand anchor / kit
   `init` note in the check output applies to source-bundle history).
2. Push the local commits to it and re-run `makefun check` on the pushed SHA.
3. Run the real `bundle` from the top-level agent (see §6), then `check`
   with `--transcripts`, then `submit` (wallet signing, user present).
4. Do NOT submit from this subagent session.
