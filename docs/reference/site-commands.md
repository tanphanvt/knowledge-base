---
sidebar_position: 1
---

# Commands

Run these from the repository root.

| Command | Does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm start` | Dev server with live reload at `http://localhost:3000/knowledge-base/` |
| `npm run build` | Production build into `build/` |
| `npm run serve` | Serve the built site locally |

`npm start` reloads as you edit and reports broken links. `npm run build` is
the strict check: it stops on a broken link, exactly as CI does.

## Repository and site

| Thing | Value |
| --- | --- |
| Source | https://github.com/tanphanvt/knowledge-base |
| Live site | https://tanphanvt.github.io/knowledge-base/ |
| Default branch | `main` |
| Publishing | GitHub Actions workflow |

## GitHub CLI

Handy when working from a terminal.

```bash
gh run list --limit 5    # recent deploys
gh run watch             # follow the newest run
gh run view <id> --log   # full log for a failed run
```