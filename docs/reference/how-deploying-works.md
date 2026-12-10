---
sidebar_position: 2
---

# How deploying works

You push to `main`. Nothing else to run.

## The pipeline

`.github/workflows/deploy.yml` runs on every push to `main`:

1. `npm ci` installs the exact dependencies from `package-lock.json`
2. `npm run build` produces `build/`
3. The build is uploaded as a Pages artifact
4. `actions/deploy-pages` publishes it

So a push becomes a live page in about a minute.

Pull requests run `.github/workflows/test-deploy.yml`, which builds the site
but publishes nothing. A failing build there means your change would break
the site.

## What is published

Only the contents of `build/`. GitHub Pages is set to **GitHub Actions**
publishing, so no branch holds built files and no generated output lands in
your source history.

## When a build fails

The previous good version stays live. Nothing breaks for readers; your change
simply does not appear. Find the reason with:

```bash
gh run list --limit 5
gh run view <id> --log
```

See [Site not updating](../troubleshooting/site-not-updating.md).

## Why not `npm run deploy`

That script is Docusaurus' helper for a different publishing method: build
output committed to a `gh-pages` branch. Two attempts to use it here failed,
so this site moved to Actions. The script still exists in `package.json`;
don't use it.

## Reference

- [Deployment | Docusaurus](https://docusaurus.io/docs/deployment)
- [Deploying with GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)