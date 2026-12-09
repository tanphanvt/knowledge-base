# Knowledge Base

A static knowledge base built with [Docusaurus](https://docusaurus.io),
published to GitHub Pages by GitHub Actions.

**Live site:** <https://tanphanvt.github.io/knowledge-base/>
**Repository:** <https://github.com/tanphanvt/knowledge-base>

## Everyday workflow

Edit content, then push. The Action builds and publishes automatically —
there is no deploy command to run and no `gh-pages` branch to manage.

```bash
cd /home/deck/knowledge-base
# edit files under docs/
git add -A
git commit -m "add runbook for deploys"
git push
```

The site updates in about a minute. Watch a run:

```bash
gh run list --limit 3          # recent runs
gh run watch                   # follow the latest one
```

If a run fails, the site keeps serving the last good build.

## Local commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies (already done) |
| `npm start` | Dev server with live reload at http://localhost:3000 |
| `npm run build` | Production build into `build/` |
| `npm run serve` | Serve the built site locally |

Check a change the same way CI does before pushing:

```bash
npm run build
```

Broken links fail the build, so typos are caught before they go live.

## Add content

Put Markdown (`.md` or `.mdx`) files under `docs/`. Folders become sidebar
categories; `sidebar_position` in front matter sets the order. The in-site
guide at `docs/guides/adding-a-page` walks through it.

Site settings live in `docusaurus.config.js`: title, tagline, navbar,
footer, and the `url` / `baseUrl` pair that must match where the site is
served.

## How deploying works

`.github/workflows/deploy.yml` runs on every push to `main`:

1. `npm ci` then `npm run build`
2. Uploads `build/` as a Pages artifact
3. `actions/deploy-pages@v4` publishes it

`.github/workflows/test-deploy.yml` builds pull requests without deploying,
so a broken change is caught before merge.

GitHub Pages is configured for **Actions** publishing (Settings → Pages →
Source: GitHub Actions). No branch holds the built files.

## Renaming or moving the site

Change all four together in `docusaurus.config.js`:

| Field | Value |
| --- | --- |
| `url` | `https://tanphanvt.github.io` |
| `baseUrl` | `/<repo-name>/` — must match the repository name |
| `organizationName` | `tanphanvt` |
| `projectName` | the repository name |

For a user site (repository named `tanphanvt.github.io`), use
`url: 'https://tanphanvt.github.io'` and `baseUrl: '/'`.

A custom domain needs a `CNAME` file in `static/`, DNS records at your
registrar, and `baseUrl: '/'`.