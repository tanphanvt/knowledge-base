## PTSC Sáng kiến — design system conventions

Real compiled components from the PTSC innovation-management app (quản lý sáng kiến cải tiến). **UI language is Vietnamese** — write labels, buttons, and copy in Vietnamese.

### Setup — almost nothing to wrap
Components read their design tokens from CSS custom properties in `:root`, shipped via `styles.css`. There is **no theme provider** — just ensure `styles.css` is loaded (it pulls the tokens, the Exo 2 + Roboto Mono webfonts, and all component styles). Mount `ToastContainer` once near the app root if you use toasts.

One exception: **`ImageUploader` must be inside BOTH `DialogProvider` and `ImageEditorProvider`** — it opens the confirm dialog before deleting an image and the crop editor before uploading one, and throws outside either. Both ship on the same global — wrap the app root, or just the subtree that uses it:

```tsx
const { DialogProvider, ImageEditorProvider, ImageUploader } = window.PtscUI;
<DialogProvider>
  <ImageEditorProvider>
    <ImageUploader … />
  </ImageEditorProvider>
</DialogProvider>
```

Every other component is standalone.

### Styling idiom — semantic classes + CSS-variable tokens (not utility soup)
Compose the shipped component, then style your own layout glue with the design tokens. Three reliable tools, in order of preference:

1. **Component classes** — always present, this DS's real vocabulary:
   `.btn` + `.btn-primary\|-ghost\|-outline\|-spark\|-danger` + `.btn-sm\|-lg`; `.badge` (+ `data-status="DRAFT"…` for workflow colors) and `.badge-square`; `.skct` (mono code chip); `.avatar` + `.avatar-sm\|-md\|-lg\|-xl`; `.card` + `.card-pad` + `.card-flat`; `.table` + `.table-wrap`; `.input`/`.textarea`/`.select` + `.field-label`; `.bar-row`/`.bar-track`/`.bar-fill`; `.timeline`/`.tl-step`/`.tl-dot`/`.tl-label`; `.bignum`; `.eyebrow`; `.display`; `.mono`; `.dim`; `.faint`; `.rule`; `.action-panel`/`.action-primary`/`.action-terminal`.
2. **CSS-variable tokens** — all defined in `:root`, use in inline `style` or your own CSS:
   colors `var(--color-navy \| navy-deep \| ochre \| forest \| rust \| amber \| ink \| ink-mute \| ink-faint \| paper \| paper-deep \| card \| card-alt \| rule \| rule-soft)`; fonts `var(--font-display)` / `var(--font-mono)`; radii `var(--radius-sm\|md\|lg\|full)`; shadows `var(--shadow-card\|modal)`.
3. **Tailwind v4 theme utilities** map onto the same tokens (`text-navy`, `bg-paper`, `text-ink-mute`, `text-ochre`, `text-forest`, `bg-forest-tint`, `border-rule`, plus layout `flex`/`gap-*`/`grid`). **Caveat:** `styles.css` is pre-compiled and contains only the utilities the source app already used — an arbitrary new utility may not resolve. When unsure, reach for a component class or a `var(--token)` inline style instead.

**Palette intent:** navy = primary/brand · ochre = innovation "spark" (SKCT codes, highlights) · forest = success · rust = error/danger · amber = warning. Neutral white paper backgrounds (`paper` #ffffff, recessed `paper-deep` #f3f4f6); ink text hierarchy (`ink` → `ink-mute` → `ink-faint`). Default density is compact.

### Where the truth lives
- `styles.css` and its `@import` closure — authoritative token + class definitions; read it before styling.
- `components/<group>/<Name>/<Name>.prompt.md` (usage + example JSX) and `<Name>.d.ts` (props contract) per component.

### Idiomatic build snippet
```tsx
// Components load on window.PtscUI (the root _ds_bundle.js global).
const { Button, StatusBadge } = window.PtscUI;

function ProposalHeader() {
  return (
    <div className="card card-pad" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ flex: 1 }}>
        <div className="eyebrow">Ý tưởng cải tiến</div>
        <h2 className="display" style={{ fontSize: 20, margin: '4px 0 0' }}>
          Tối ưu quy trình bảo trì <span className="skct">OPR-26-001</span>
        </h2>
      </div>
      <StatusBadge status="IMPLEMENTING" />
      <Button variant="spark" icon="send">Gửi duyệt</Button>
    </div>
  );
}
```
