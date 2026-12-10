---
sidebar_position: 1
---

# Adding a page

## When to use this

You have knowledge someone else needs, and you want it on the site.

## Steps

1. **Get the source.**

   ```bash
   git clone https://github.com/tanphanvt/knowledge-base.git
   cd knowledge-base
   npm install
   ```

2. **Pick a folder.** Folders are sidebar categories:

   | Folder | Holds |
   | --- | --- |
   | `docs/getting-started/` | Orientation and conventions |
   | `docs/how-to/` | One recipe per page |
   | `docs/reference/` | Commands, settings, lookups |
   | `docs/troubleshooting/` | One symptom per page |

   Add a new folder when none of these fits. Give it a `_category_.json`
   file so it has a readable name and a place in the sidebar:

   ```json
   {
     "label": "Runbooks",
     "position": 5,
     "link": {
       "type": "generated-index",
       "title": "Runbooks",
       "description": "Step-by-step procedures for live systems."
     }
   }
   ```

   A folder without that file still builds: it takes its name from the folder
   and sorts by position, last if none is set.

3. **Create the file.** Use `.md` or `.mdx`, with front matter on top:

   ```mdx
   ---
   sidebar_position: 2
   sidebar_label: Short sidebar name
   ---

   # Page title

   ## When to use this

   ...
   ```

   **Use `.mdx`, not `.md`, for any page with a `:::` block.** Docusaurus
   parses `.md` as CommonMark, and CommonMark has no directives. A `.md` page
   builds without an error and prints the markers as text.

   Write the title of an admonition in brackets:

   ```mdx
   :::caution[Validate before use]
   Check every command against your own versions before you run it.
   :::
   ```

   This site sets `future: { v4: true }` in `docusaurus.config.js`. That flag
   turns off the older `:::caution Validate before use` form, which also
   renders as literal text. Neither mistake fails the build, so open the
   rendered page to check it.

4. **Link related pages** with a path relative to the file, such as
   `[site commands](../reference/site-commands.md)`. A broken link fails the
   build, so typos surface before anything goes live.

5. **Preview it.**

   ```bash
   npm start
   ```

   Open http://localhost:3000/knowledge-base/ and check the page, the sidebar
   position, and that search finds it (search uses the live build).

6. **Push.**

   ```bash
   git checkout -b add-runbook-page
   git add -A
   git commit -m "Add runbook for deploys"
   git push -u origin add-runbook-page
   ```

   Open a pull request. Once it merges to `main`, the site updates by itself
   in about a minute.

## Verify

The new page appears at
`https://tanphanvt.github.io/knowledge-base/docs/<folder>/<file-name>`, and a
word from it comes back when you search.

## Note on `npm run deploy`

The `deploy` script in `package.json` is Docusaurus' built-in helper for
`gh-pages` branch publishing. **This site does not use that method.** It
deploys through GitHub Actions, and publishing that way from here has failed
more than once. Use push and merge; see
[How deploying works](../reference/how-deploying-works.md).