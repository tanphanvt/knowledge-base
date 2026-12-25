---
sidebar_position: 2
---

# Search finds nothing

## Symptom

The search box returns no results for a phrase you know is on a page.

## Steps

1. **Confirm the page built.** Open it directly:

   ```text
   https://tanphanvt.github.io/knowledge-base/docs/<folder>/<file-name>
   ```

   A 404 means the file is not in `docs/`, or the build skipped it. Fix that
   first.

2. **Wait for the deploy.** The search index is rebuilt with the site, so a
   page that is live but not yet searchable is normally seconds behind.

3. **Check your browser cached the old index.** Hard-reload, or open the site
   in a private window. The index file is content-hashed, so a correct deploy
   normally forces a fresh download.

4. **Search a distinctive word** rather than a common one. Stop words are
   filtered out, so a query of only `the`, `and`, or `how` may return nothing
   even when the content exists.

5. **Check that the page is indexed.** Search runs over `docs/`. A page
   outside that tree is not indexed, and `indexBlog: false` in
   `docusaurus.config.js` keeps blog content out of the index.

## Verify

Press **Ctrl+K** (**Cmd+K** on macOS), type a phrase unique to the page, and
see it listed.

## Rebuild the index locally

```bash
npm run build
npm run serve
```

Then search on `http://localhost:3000/knowledge-base/`. If it works locally but
not live, the deploy did not publish — see
[Site not updating](site-not-updating.md).