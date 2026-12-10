# design-sync notes — PTSC Sáng kiến (frontend)

Repo-specific gotchas for future syncs. Append, don't rewrite.

## Shape & entry
- **Package shape, no Storybook.** `frontend/` is a Vite **app**, not a published library — no `dist/` entry, no `main`/`module`/`exports`, and npm won't self-install `node_modules/frontend`.
- Because of that, synth-from-src can't anchor `PKG_DIR` (it would look in `node_modules/frontend`). We instead use a **custom bundle entry**: `.design-sync/ds-entry.tsx` (committed) re-exports the scoped components (list under **Scope**); `prebuild.sh` copies it to `frontend/.ds-entry.tsx` and `cfg.entry`/`--entry` points there. Walking up from `frontend/.ds-entry.tsx` resolves `PKG_DIR = frontend`.
- `cfg.globalName = "PtscUI"` (pkg name "frontend" is in the converter's GENERIC_PKG set, so the namespace must be explicit).

## Build inputs are generated — run prebuild first
- **Always run `bash .design-sync/prebuild.sh` before the converter** (it's `cfg.buildCmd`). It (1) writes the Tailwind entry wrapper, (2) compiles the full stylesheet, (3) prepends the Google Fonts `@import`, (4) copies the custom entry into `frontend/`.
- Outputs are gitignored: `frontend/.ds-tw-entry.css`, `frontend/.ds-compiled-tw.css`, `frontend/.ds-compiled.css`, `frontend/.ds-entry.tsx`.

## CSS / Tailwind v4
- Styling is **Tailwind v4 via `@tailwindcss/vite`** — there is no pre-compiled stylesheet in the repo, so we compile one with `@tailwindcss/cli@4.2.2` (installed into `.ds-sync/`, NOT a repo dep).
- The design system is built almost entirely on **semantic component classes** (`.btn`, `.badge`, `.card`, `.avatar`, `.skct`, `.tl-*`, status `data-status="…"` selectors) defined in `frontend/src/styles/globals.css` `@layer components`, plus `@theme` tokens. A few components also use raw utilities (`flex`, `gap-2`, `text-ink-mute`, `bg-forest-tint`, `text-[22px]`), so the compile MUST content-scan `src/` — handled by `@source "./src/**/*.{ts,tsx}"` in the wrapper.
- `cfg.cssEntry = ".ds-compiled.css"` (frontend-relative; bounded to PKG_DIR).
- **Token-classification hygiene runs POST-compile** (`.design-sync/postprocess-css.mjs`, invoked by `prebuild.sh` on `.ds-compiled-tw.css` before the font prepend). Tailwind/Lightning CSS strips ALL comments and re-synthesizes `@theme` tokens into `:root`, so the claude.ai/design design-system-check `/* @kind … */` annotations CANNOT live in globals.css source — they must be injected on the compiled CSS. The converter appends `.ds-compiled.css` verbatim (`minify:false`), so they survive into `_ds_bundle.css`. The script does two things: (1) injects `/* @kind font\|spacing\|other */` on the 30 name/value-unclassifiable tokens the check flags (KIND map in the script — Tailwind tree-shakes unused `@theme` tokens, so the map lists only what actually ships; absent names are skipped+logged); (2) strips the Tailwind-generated `--tw-space-y-reverse`/`--tw-divide-y-reverse` gap vars (inline their constant 0, drop decl + orphaned `@property`) so the check doesn't read them as theme tokens — render is byte-identical. **If the check flags new tokens on a future sync, edit the KIND map**, don't add comments to globals.css (they won't survive). Component-local `.action-terminal` vars were renamed `--accent`→`--at-accent` / `--accent-wash`→`--at-accent-wash` at SOURCE in globals.css (those are real source; the class name `.action-terminal` is unchanged, so `conventions.md` stays valid).

## Fonts — REMOTE (tradeoff, see Re-sync risks)
- App loads **Exo 2** (display+body, 200–900 ital) + **Roboto Mono** (SKCT codes) from Google Fonts via a `<link>` in `frontend/index.html`. No local font files, no `@font-face`.
- ⚠️ **2026-08-25: the mono family drifted and nobody noticed for a week.** The app swapped JetBrains Mono → Roboto Mono on 2026-08-17 (JetBrains' zero has a dot inside, misread as 8/@ in print), but `prebuild.sh`'s `FONTS=` line still `@import`ed JetBrains Mono. Result: the shipped CSS said `--font-mono: "Roboto Mono"` while the only font actually loaded was JetBrains — so every SKCT/NV code in every generated design fell back to a system mono, and **no check catches this** (`[FONT_REMOTE]` only proves *a* font-host import exists, not that it serves the families the CSS names). **On every sync, diff `prebuild.sh`'s `FONTS=` against the `<link href>` in `frontend/index.html`** — they must name the same families.
- prebuild prepends the same Google Fonts `@import url(...)` to the compiled CSS, so families load at runtime (`[FONT_REMOTE]`, not `[FONT_MISSING]`). Fallback chain is `system-ui, -apple-system, sans-serif` if the design environment's CSP blocks the font CDN.

## Component coupling
- Most components have only **leaf** runtime deps: `@/lib/utils/cn` (clsx+tailwind-merge), `@/lib/utils/avatar`, `Icons`, `@/stores/toastStore` (zustand). `@/features/*` imports are all `import type` (erased by esbuild).
- **StatusBadge** & **StatusMultiSelect** import `@/lib/constants/status-meta`, which imports `getMilestoneWorkflowSteps` from the `@/features/proposals` **barrel**. The function itself lives in `features/proposals/lib/proposal-timeline.ts` (type-only imports). esbuild should tree-shake the barrel down to that leaf module; watch bundle size / init errors if not.
- **Dialog** system (`components/ui/dialog/`) is imperative (`useDialog()` hook + `DialogProvider`) — excluded from cards (no declarative component to render as a static card).

## Scope
- **34 components** (2026-08-04: expanded from 24). Original 24: Avatar, AvatarStack, BarRow, Button, DropdownShell, KpiCell, MemberRoleBadge, ModalShell, Pagination, SKCTBadge, ScopeKindBadge, SelectChip, Skeleton\{Block,Text,Avatar,Card,Table,List,Kpi}, StatusBadge, StatusMultiSelect, ToastContainer, TrendChart, ProgressRing. Added 2026-08-04: BottomSheet, FormGroup, ImageUploader, MatchBadge, MultiSelectChip, ProgressRail, RelatedPeopleList, ResponsiveTable, Segmented, Sparkline.
- Icons.tsx deliberately excluded per user scope; still bundled transitively as a dependency.
- Still NOT synced (candidates for a later run): `dialog/` system (imperative), `railPhases.ts` (helper, not a component).

## Adding a component to the scope — the full checklist (2026-08-04)
Adding one means editing FOUR things together, or the build silently ships something wrong:
1. `.design-sync/ds-entry.tsx` — the `export { X } from './src/components/ui/X'` line.
2. `cfg.componentSrcMap` — the src path (used for docs/prompt synthesis).
3. `cfg.dtsPropsFor` — hand-written props body. **Do this for every new component**: props interfaces here are local (not exported), and generic components (`Segmented<T extends string>`, `ResponsiveTable<T>`) emit an unresolved `T` that fails the `.d.ts` parse. Narrow generics to `string` / `any` with a JSDoc saying so.
4. `.design-sync/previews/X.tsx` — else it ships the floor card.

### esbuild + tsconfig `paths` does NOT do directory-index resolution
`ImageUploader` imports `@/components/ui/dialog` (a directory with `index.ts`). Vite resolves it; esbuild, when the path came from a `paths` mapping, tries to read the directory as a file and dies with `Cannot read file …: is a directory`. Fix = an explicit mapping in `.design-sync/tsconfig.ds.json` (same trick as `@/features/proposals`):
`"@/components/ui/dialog": ["./src/components/ui/dialog/index.ts"]`. Any future directory-import inside a synced component needs its own line.
**It happened again 2026-08-25**: the image-editor feature landed and `ImageUploader` picked up `@/components/ui/image-editor` → build died with the identical `is a directory` error. Added `"@/components/ui/image-editor": ["./src/components/ui/image-editor/index.ts"]`. Expect this on any sync that follows a feature adding a barrel dir under `components/ui` — it is a **build-stopper**, not a warn.

### DialogProvider: exported for previews, deliberately NOT `cfg.provider`
`ImageUploader` calls `useDialog()` at render and throws outside `DialogProvider`. Two ways to fix it; we chose the second on purpose:
- `cfg.provider` (global wrapper) — **rejected**: provider config is preview-affecting, so it clears EVERY grade and forces a full re-grade of all 34 components.
- `ds-entry.tsx` re-exports `DialogProvider`, `cfg.componentSrcMap.DialogProvider = null` (in the bundle, never carded), and `previews/ImageUploader.tsx` wraps itself. Grades of the other 33 carried forward untouched. Keep it this way unless a second component needs the same context.

### ImageEditorProvider — the SAME treatment, added 2026-08-25
`ImageUploader` now also calls `useImageEditor()` (crop-before-upload) and threw `useImageEditorContext must be used inside <ImageEditorProvider>` → `[RENDER] root empty`. Fixed the identical way: `ds-entry.tsx` re-exports `ImageEditorProvider`, `cfg.componentSrcMap.ImageEditorProvider = null`, and `previews/ImageUploader.tsx` nests `<DialogProvider><ImageEditorProvider>…`. Again **not** `cfg.provider` — that is preview-affecting config and would have cleared all 34 grades to fix one component. `ImageUploader` is the only component needing either provider; if a second one ever does, re-weigh `cfg.provider` **once**, at a moment when a full re-grade is affordable. `conventions.md` was updated in the same run — it had told the design agent `DialogProvider` alone was enough, which crashes.

## Preview authoring gotchas found 2026-08-04
- **Data-URI SVG: don't pre-escape.** Writing `%23003d7c` inside a template that then goes through `encodeURIComponent` double-encodes (`%25`) and the image renders blank with no error. Write real `#` / `url(#g)` and let `encodeURIComponent` do it.
- **Tables need `className="table"`.** `ResponsiveTable` only supplies `.table-wrap`; the row/header skin is the app's separate `.table` class in globals.css. Without it the table renders cramped with centered headers — passes every automated check, looks wrong to a human. Don't wrap it in `.card` too (double border).
- `[GRID_OVERFLOW]` fired on FormGroup + MatchBadge (460px-wide form fields / labelled rows) → `cardMode: "column"`. Anything laying out a ~400px+ row will trip this.
- `BottomSheet` reuses ModalShell's fixed-inset backdrop → same `transform: translateZ(0)` wrapper trick as ModalShell, in a 360x460 phone frame, plus `cardMode: single`.
- `ResponsiveTable` cards render at desktop width, so only the `.table` half is visible in a card — the `<900px` card list is `shell:hidden` and can't be forced (viewport-based breakpoint, not container). Say so in the story comment instead of chasing it.

## Preview authoring (folded from wave learnings)
- Previews import from the package name `'frontend'` → mapped to `window.PtscUI`. Each named export is a function component = one card cell.
- **Tailwind constraint:** only utility classes already present somewhere in `frontend/src` are compiled into the shipped CSS. For preview wrapper layout/sizing, use inline `style={{}}` or grep-confirmed classes. Confirmed-safe sizes seen in src: `h-6/7/8/9/10/11`, matching `w-`, `ring-2`. NOT compiled: `h-12/14`, `w-12/14`, `ml-2`, negative margins.
- `SkeletonBlock` renders 0px without an explicit size — pass `style={{ height, width }}` (it spreads `{...props}`).
- `ToastContainer` reads the Zustand `useToastStore`; the preview seeds the **same** bundled instance via `useToastStore.setState(...)` (re-exported on the global from `ds-entry.tsx`). Overlay/fixed → `cfg.overrides.ToastContainer cardMode:single`.
- `ModalShell` is a fixed-inset backdrop → `cfg.overrides.ModalShell cardMode:single` + viewport.
- `BarRow`, `TrendChart` are wide → `cfg.overrides cardMode:column`.
- Dropdown components (`DropdownShell`, `SelectChip`, `StatusMultiSelect`) only render the closed trigger chip statically; the open popover is interaction-driven (not previewable).

## Known render warns
- **Avatar** `xs` and `sm` both map to `avatar-sm` in source `SIZE_CLASS` → render identically by design (not a defect). If a "variants render identically" warn ever fires on Avatar, it's expected.
- **`[FONT_REMOTE]`** naming `"Exo 2", "Roboto Mono"` — expected (remote Google Fonts `@import`). It said `"JetBrains Mono"` before 2026-08-25; if it ever names a family that isn't in `frontend/index.html`, that's the drift described under Fonts, not a benign warn.
- **`[TOKENS_MISSING]`** for `--color-secondary`, `--color-tertiary`, `--color-on-error-container`, `--color-on-primary-container` — these are referenced only by the Dialog/Choice CSS rules in globals.css (the `dialog/` system is excluded from sync) and aren't defined in `@theme` even in the app. None of the 24 synced components use them. Non-blocking, expected.

## Hand-written `dtsPropsFor` does NOT track source — audit it every sync (2026-08-25)
`cfg.dtsPropsFor` is the contract the design agent codes against, and it is hand-written, so it silently rots while the source moves on. Three of the 34 were wrong by 2026-08-25 — all three would have made the agent emit code that renders wrong or crashes:
- **`Button.variant`** advertised `'secondary'`. There is no such member in the source `Variant` union and no `.btn-secondary` class anywhere — `variant="secondary"` renders a bare `.btn` with no skin. Pure fiction, probably never true.
- **`MemberRoleBadge.role`** still listed `STANDING_SECRETARY` / `OBSERVER`, **gỡ hẳn 2026-08-17**. `MemberRole` is now exactly `'SECRETARY' \| 'MEMBER'` (`features/councils/api/councilsApi.ts`), and the contract also omitted `null` — which is the Chủ tịch/Phó Chủ tịch case that renders NOTHING. An agent reading the old contract would fall back to `'MEMBER'`, which is precisely the bug AGENTS.md warns about (Chủ tịch tự nhận phiếu chấm).
- **`ProgressRail`** was missing `'skipped'` from both `RailPhaseState` and `RailStepState`.

**The check** (cheap, do it every sync): for each `dtsPropsFor` entry containing a string-literal union, grep the union's real definition in source and compare member-for-member. The unions in scope today: `Button.variant/size`, `Avatar.size`, `ScopeKindBadge.kind` (`ScopeKind`), `MatchBadge.label` (`MatchLabel`, from `api.gen.ts`), `MemberRoleBadge.role` (`MemberRole`), `ProgressRail` (`RailPhaseState`/`RailStepState`/`BadgeTone`). Editing `dtsPropsFor` does **not** clear grades (it isn't preview-affecting) — verified 2026-08-25, `pendingGrade` stayed empty — so this audit is free.

## Re-sync risks
- **The claude.ai/design project has now been deleted twice** (2026-07-19, 2026-08-04). Budget for a full re-establishment on any run: `get_project` 404 → `list_projects` → create + re-pin → incremental path. Everything else (previews, grades, config) survives in the repo + local cache, so the cost is upload time, not re-authoring.
- **`.design-sync/.cache/review/*.grade.json` is gitignored** — it is what makes a re-sync cheap. Lose the machine (or run from a fresh clone) with no remote `_ds_sync.json` and all 34 components need re-grading from the sheets by hand.
- **`conventions.md` claims are build-checked, not code-checked.** The "no provider to wrap" line was silently made false by adding ImageUploader; it was caught only because the header was re-validated against the fresh build. Re-run that check whenever the scope changes — a wrong header makes the design agent write code that crashes. **It went false a second time on 2026-08-25** (the `DialogProvider`-only wrap, and the font name) — and note *how* it was caught: grepping every class/token/component name against the fresh `_ds_bundle.css`/`_ds_bundle.js` proves the **names exist**, but it does NOT prove a prose claim like "one provider is enough". For claims of that shape the only real check is the render: **if a component needs a provider, its preview must be the thing that tells you** — a `[RENDER] root empty` is the header's smoke alarm. Read the render check before trusting the header.
- **Fonts are remote**, not shipped — every design renders Exo 2 / Roboto Mono only if the runtime allows the Google Fonts CDN; else system-ui fallback. Shipping woff2 + `@font-face` (cfg.extraFonts) is the higher-fidelity follow-up, and it would also kill the family-drift class of bug entirely (see Fonts).
- **`prebuild.sh` hardcodes the font families** and `conventions.md` names them in prose — two copies of a fact that lives in `frontend/index.html`. Both drifted by 2026-08-25. Re-check both against index.html each sync until the fonts are shipped locally.
- **`dtsPropsFor` is 34 hand-written contracts with no test.** Three were stale on 2026-08-25 and nothing in the pipeline flagged them — the render check passes happily on a wrong `.d.ts`. The literal-union audit is the only defense; it is listed above and costs minutes.
- **Compiled CSS is regenerated each build** from live `globals.css` + utility scan — a globals.css change is picked up automatically by prebuild, but the utility set depends on what `src/**` uses at sync time.
- **Custom entry is hand-maintained**: adding/removing a `components/ui` component means editing `.design-sync/ds-entry.tsx` AND `cfg.componentSrcMap` together.
- **Target project can vanish**: happened 2026-07-19 (see "Target project" below). If `get_project` 404s on the pinned id, don't panic — `list_projects`, then create a fresh project (user confirms name), re-pin `projectId` in `config.json`, and this becomes the **incremental path** (fresh empty target) for that one run.

## Sync 2026-08-25 — project SURVIVED; local cache did not (atomic path)
- **`get_project` returned 200 for the first time on a re-sync.** `e048706e-f848-4c71-8856-44858e17602c` was intact with all 178 files. Still `get_project` FIRST — two of three re-syncs so far hit a 404 — but the project vanishing is no longer a certainty to plan around.
- **The inverse failure happened instead: the whole local working set was gone** (`.ds-sync/`, `ds-bundle/`, `.design-sync/.cache/` — all gitignored, all empty). This is exactly the case the old notes feared ("all 34 need re-grading by hand") — and it **did not cost anything**, because the remote `_ds_sync.json` was there: `verify: 34 verified-by-upload, 0 changed`. **The two caches are redundant on purpose**; you only re-grade from scratch when the project AND the local cache are gone at the same time. Rebuilding the local side cost ~2 min: `cp -r` the staged scripts, `npm i esbuild ts-morph @types/react playwright@1.61.0 @tailwindcss/cli@4.2.2` in `.ds-sync/`, `bash .design-sync/prebuild.sh`. **`@tailwindcss/cli` is easy to forget** — it is not in the skill's `npm i` line but `prebuild.sh` hard-fails without it (it does print the exact fix).
- Upload was the **atomic path** (pinned + non-empty): 178 files, `upload.deletePaths` empty, 4 components changed (`Button`, `ImageUploader`, `MemberRoleBadge`, `ProgressRail` — three of them `.d.ts`-only). `list_files` after upload confirmed 178.
- Playwright cache on this box now holds chromium-1217/1223/1228/1234; `playwright@1.61.0` still pins **1228**, so the render check runs with no download. (Cache path is `~/Library/Caches/ms-playwright/`, NOT `~/.cache/` — the skill's line is Linux.)
- ⚠️ **`cd` inside a Bash call persists across calls in this harness** — a `cd ds-bundle` earlier in the run made `finalize_plan --localDir ./ds-bundle` resolve to `ds-bundle/ds-bundle` and fail. Pass `localDir` as an **absolute** path.

## Target project — re-established AGAIN 2026-08-04 (deleted a second time)
- **2026-08-04:** the pinned project `48563138-c990-44d4-aedf-679862f01374` returned **404** and `list_projects` was empty again — the exact same failure as 2026-07-19. **This is now a recurring pattern, not a one-off: always `get_project` FIRST on a re-sync and expect a possible 404.** Fresh project **"PTSC STI – Design System"** = `projectId e048706e-f848-4c71-8856-44858e17602c`, pinned in config.json.
- Because the target was fresh+empty, the run took the **incremental path** (one `finalize_plan` up front, batches pushed as they were verified: 24 carried-forward components + base files, then the 10 new ones, then the close-out full re-upload). Managed surface is now **178 files for 34 components** (`components/**` 136 + `_preview/**` 34 + `_vendor/**` 2 + README/styles.css/_ds_bundle.\{js,css} + `_ds_needs_recompile` + `_ds_sync.json`). Verified by `list_files` after upload.
- Grades survived the project's death: they live in the gitignored local `.design-sync/.cache/review/`, so all 24 old components printed `carried forward` (0 cleared) even with no remote anchor. If that cache is ever lost too, everything must be re-graded from the sheets.
- Next re-sync: pinned + non-empty → **atomic path**, deletes verbatim from `.sync-diff.json` `upload.deletePaths`. (Held true on 2026-08-25; `deletePaths` was empty.)

## Target project — re-established 2026-07-19 (old one was deleted; superseded above)
- **2026-07-19:** the previously-pinned project **PTSC STI** (`99ee63ae-8b0a-4fd9-832d-526e58ca5617`) returned **404** and `list_projects` came back empty (old project deleted; account had zero design projects). A **fresh** project **"PTSC STI – Design System"** (`projectId 48563138-c990-44d4-aedf-679862f01374`) was created and pinned in `config.json`. This run went the **incremental path** (fresh empty target) and uploaded exactly the 128 managed files below.
- **The new project is DS-ONLY — NOT shared.** Unlike the old one, it holds only this component DS. The old project's foreign screen-design artifacts (`meeting-*`, `task-*`, `handoff`, `export`, `_dropin`, …) **died with project `99ee63ae`** — design-sync neither manages nor restores them. So the previous "do NOT delete foreign files / expect ~60 unfamiliar root files" caution **no longer applies**; a re-sync's `list_files` should show only our managed surface.
- **Next re-sync is atomic again**: the project is now pinned + non-empty, so deletes come **verbatim from `.sync-diff.json` `upload.deletePaths`** (never hand-derive from `list_files`). Reconciliation is clean because the project is DS-only.
- Managed surface = `components/**`, `_preview/**`, `_vendor/**`, `_ds_bundle.{js,css}`, `styles.css`, `README.md`, `_ds_sync.json`, `_ds_needs_recompile` (**128 files for 24 components**). The 2026-07-19 re-establishment uploaded exactly these.

## Render check (playwright) — macOS cache path
- Skill §4.1 says `ls ~/.cache/ms-playwright/`; on this macOS box the cache is at `~/Library/Caches/ms-playwright/` (had chromium-1208/1217/1223/1228). `.ds-sync/node_modules/playwright@1.61.0` pins chromium **1228** → matches cache, render check runs without a fresh ~200MB install. Check the Library path before assuming playwright is missing.
