# Knowledge Base

A static knowledge base built with [Docusaurus](https://docusaurus.io),
published to GitHub Pages.

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Dev server with live reload at http://localhost:3000 |
| `npm run build` | Production build into `build/` |
| `npm run serve` | Serve the built site locally |
| `npm run deploy` | Build and push `build/` to the `gh-pages` branch |

## Add content

Put Markdown files under `docs/`. Folders become sidebar categories;
`sidebar_position` in front matter sets the order. The in-site guide
`docs/guides/adding-a-page.md` walks through it.

## GitHub Pages: one-time setup

1. The repository already exists: `tanphanvt/knowledge-base` (public).

2. **The config is already set for that address** in `docusaurus.config.js`:
   - `url`: `https://tanphanvt.github.io`
   - `baseUrl`: `/knowledge-base/`
   - `organizationName`: `tanphanvt`
   - `projectName`: `knowledge-base`

   If you rename the repository, update `baseUrl` and `projectName` to the
   new name. For a user site (repository named `tanphanvt.github.io`), use
   `url: 'https://tanphanvt.github.io'` and `baseUrl: '/'` instead.

3. **Push the source:**

   ```bash
   git init
   git add -A
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/tanphanvt/knowledge-base.git
   git push -u origin main
   ```

4. **Deploy:**

   ```bash
   npm run deploy
   ```

   This builds the site and pushes `build/` to the `gh-pages` branch.
   It uses your git credentials (SSH key), or set `USESSH=true`,
   `GIT_USER`, and `GITPASS` (personal access token) for token auth.

5. **Enable Pages:** repository **Settings → Pages → Build and deployment →
   Source: Deploy from a branch → `gh-pages`**.

The site then appears at `https://tanphanvt.github.io/knowledge-base/`.
After the first deploy, re-run `npm run deploy` (or wire the same command
into a GitHub Action) to publish updates.