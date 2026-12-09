---
sidebar_position: 1
---

# Adding a page

1. **Create a file.** Add a Markdown (`.md` or `.mdx`) file anywhere under
   `docs/`. Folders become sidebar categories, so group related pages
   together.

2. **Set the title and order.** Front matter at the top of the file
   controls how the page appears:

   ```mdx
   ---
   sidebar_position: 2 # order inside the category
   sidebar_label: Short sidebar name
   ---
   ```

3. **Link it.** Link to pages with a path relative to the file, for example
   `[my page](../folder/my-page.md)`. Broken links fail the build, so typos
   are caught before deploy.

4. **Preview locally.**

   ```bash
   npm start # dev server with live reload
   ```

   Or test the exact production output:

   ```bash
   npm run build && npm run serve
   ```

5. **Publish.** Commit and push to your repository, then deploy to GitHub
   Pages with `npm run deploy` (see the project README for the one-time
   setup).