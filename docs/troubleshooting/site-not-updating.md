---
sidebar_position: 1
---

# Site not updating

## Symptom

You merged or pushed to `main`, and
[the live site](https://tanphanvt.github.io/knowledge-base/) still shows the
old version.

## Steps

1. **Check whether a deploy ran.**

   ```bash
   gh run list --limit 5
   ```

   Look for `Deploy to GitHub Pages` against your commit.

2. **Read the failure, if there is one.**

   ```bash
   gh run view <run-id> --log
   ```

   The usual cause is a broken link or a Markdown syntax error. The build
   stops, the previous version stays live, and readers see nothing wrong.

3. **Reproduce it locally before you fix it.**

   ```bash
   npm run build
   ```

   The error names the file and the problem. Broken links are reported as
   `Target resolved to a nonexistent location`.

4. **Fix, commit, push.** The workflow runs again on its own.

5. **Still stale after a green run?** GitHub Pages can lag a minute or two
   behind. Check the deployment state:

   ```bash
   gh api repos/tanphanvt/knowledge-base/pages/deployments --jq '.[-1] | {created_at, status}'
   ```

   Then reload with the cache bypassed, to rule out your browser.

## Verify

`gh run list` shows `success` for your commit, and the page reflects the
change.

## If the deploy job itself failed

Publishing needs the Pages permission on the workflow token. The workflow
declares it:

```yaml
permissions:
  pages: write
  id-token: write
```

If Settings → Pages shows a publishing source other than **GitHub Actions**,
switch it back; a manual change there stops every later deploy.