# ADR-0010: Frontend forms via React Hook Form + zod (no manual `useState`)

- **Status:** Accepted
- **Date:** 2026-05-21 · **Đồng bộ code:** 2026-09-02
- **Deciders:** Tech lead (sau audit T7 + FE-M4 + CC-M11)
- **Liên quan:** (audit nội bộ 2026-05-21 — report không còn trong repo), [ADR-0003 TanStack + Zustand](0003-tanstack-zustand-separation.md)

## Context

Project setup `react-hook-form ^7` + `zod` + `@hookform/resolvers ^5` trong `package.json` (nay `react-hook-form ^7.57` · `zod ^4.4` · `@hookform/resolvers ^5.4`). Audit 2026-05-21 phát hiện (snapshot lúc đó — nay đã trả hết):

- **Only 1 file** uses `useForm`: [`login.tsx`](../../frontend/src/app/routes/login.tsx)
- **0 imports** of `zod` across `frontend/src/`
- **0 imports** of `@hookform/resolvers`
- Mọi forms khác (create proposal, edit proposal, implementation plan) dùng manual `useState` + manual validation:

```tsx
// create.tsx (audit FE-H1)
const [title, setTitle] = useState('');
const [description, setDescription] = useState('');
const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

function validate() {
  const e: Partial<Record<string, string>> = {};
  if (!title.trim()) e.title = 'Tên là bắt buộc';
  if (title.length > 200) e.title = 'Tên quá dài';
  // ... 30+ lines of manual validation ...
  setErrors(e);
  return Object.keys(e).length === 0;
}

async function handleSubmit() {
  if (!validate()) return;
  // ... submit ...
}
```

**Problems:**
1. **Validation logic duplicated** per form — no schema reuse
2. **FE↔BE schema drift** — Pydantic schema BE side ≠ FE validation
3. **No automatic field-level error display** — manually map `errors[field]`
4. **No `aria-invalid` for a11y** — manually add
5. **Re-render every keystroke** — manual `useState` triggers full re-render
6. **Login page** (the one using RHF) doesn't even validate email format pattern — manual gap (audit CC-M11)
7. **Dead deps in bundle** — `zod` + `@hookform/resolvers` ship ~50 KB but never used

## Decision

**All forms use React Hook Form + zod resolver. No manual `useState` validation pattern.**

### Hiện trạng 2026-09-02

- 23 file dùng `react-hook-form`. **11 form** có schema zod + `zodResolver` (sửa Ý tưởng, tạo Nhiệm vụ, FM05/FM06, quên/đổi mật khẩu, báo sự cố, ý kiến tham mưu…); **12 form** còn lại dùng RHF với luật built-in `register('x', { required, maxLength, pattern })` (login, các dialog admin, FM09/FM10, hồ sơ kết thúc, modal quyết định) — hợp lệ theo mục DO «built-in RHF rules nếu không cần zod conditional».
- Schema zod khai **ngay trong file form** (không có thư mục `schemas/`); `mode: 'onBlur'` ở 6 form, `onTouched` ở `useDecisionModalForm`.
- **Ngoại lệ có chủ đích:** wizard tạo Ý tưởng ([`useCreateProposalForm.ts`](../../frontend/src/features/proposals/components/create-steps/useCreateProposalForm.ts)) giữ state thủ công (`useState<FormState>`) vì nó gánh 5 bước + staging tệp/ảnh bìa + tự lưu nháp + kiểm trùng; luật đầu vào (độ dài tiêu đề, trần tiền…) tách ra `lib/inputRules.ts` dùng chung với schema zod của màn sửa nên hai cửa không trôi nhau. Không dùng `FormProvider`/`useFormContext` (0 call-site).
- Không có component `Field` dùng chung — nhãn/lỗi dùng class `field-label` + `<p role="alert">` tại chỗ.

### Pattern

```tsx
// vd: frontend/src/app/routes/proposals/$id.edit.tsx (rút gọn)
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const generalInfoSchema = z.object({
  title: z
    .string()
    .min(1, 'Tên ý tưởng là bắt buộc')
    .max(200, 'Tên ý tưởng tối đa 200 ký tự')
    .trim(),
  description: z.string().max(2000, 'Mô tả tối đa 2000 ký tự').optional(),
  department_id: z.number().int().positive('Vui lòng chọn đơn vị'),
  domain_id: z.number().int().positive('Vui lòng chọn lĩnh vực'),
});

type GeneralInfoFormData = z.infer<typeof generalInfoSchema>;

export function StepGeneralInfo({ defaultValues, onNext }: StepGeneralInfoProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<GeneralInfoFormData>({
    resolver: zodResolver(generalInfoSchema),
    defaultValues,
    mode: 'onBlur',  // validate on blur for better UX
  });

  return (
    <form onSubmit={handleSubmit(onNext)}>
      <Field label="Tên ý tưởng" error={errors.title?.message}>
        <input
          {...register('title')}
          aria-invalid={errors.title ? 'true' : 'false'}
        />
      </Field>

      <Field label="Mô tả" error={errors.description?.message}>
        <textarea
          {...register('description')}
          aria-invalid={errors.description ? 'true' : 'false'}
        />
      </Field>

      {/* ... */}

      <Button type="submit" disabled={isSubmitting}>
        Tiếp tục
      </Button>
    </form>
  );
}
```

### Schema organization

Schema nằm **cùng file** với form dùng nó (một form một schema, không barrel `schemas/`); kiểu form suy từ `z.infer<typeof schema>`. Luật nhập dùng ở nhiều cửa (tiêu đề, tóm tắt, tiền) đặt ở `features/proposals/lib/inputRules.ts` và được cả schema zod lẫn wizard nhập tay tham chiếu.

### Multi-step forms

Wizard tạo Ý tưởng KHÔNG chạy trên RHF (xem «Hiện trạng» ở trên). Nếu dựng wizard mới bằng RHF thì dùng `FormProvider` + `useFormContext()` cho từng bước và gộp schema bằng `.extend()` (zod 4) — nhưng cân nhắc trước: wizard hiện tại rời RHF vì vòng đời tệp/nháp không khớp mô hình «một form một submit».

### Form components abstraction

Chưa dựng (tuỳ chọn). Nếu làm, wrapper thống nhất nhãn + lỗi có thể trông như sau:

```tsx
// frontend/src/components/form/Field.tsx
export function Field({ label, error, children, required }: FieldProps) {
  return (
    <label className="block mb-3">
      <span className="text-sm font-medium">
        {label} {required && <span className="text-rust">*</span>}
      </span>
      {children}
      {error && <p className="text-xs text-rust mt-1" role="alert">{error}</p>}
    </label>
  );
}
```

## Conventions

### DO

- Define `zod` schema per form
- Use `zodResolver(schema)` in `useForm`
- Read errors via `formState.errors`
- Set `aria-invalid` for a11y
- `register('field', { ... })` — built-in RHF rules nếu không cần zod conditional
- `mode: 'onBlur'` cho UX cân bằng (không validate trên mỗi keystroke nhưng có error sau khi user rời field)
- `defaultValues` để hydrate edit forms from server data

### DON'T

- Manual `useState` cho field values
- Manual `setErrors` validation
- Inline error rendering with `{errors[field] && <p>{errors[field]}</p>}` — use `<Field>` wrapper
- Submit handler without `handleSubmit(onSubmit)` wrap

### Schema authoring

- **Mirror BE Pydantic schema** for consistency. Kiểu payload lấy từ `src/types/api.gen.ts` (`pnpm gen:api`); schema zod chỉ mô tả luật nhập, không lặp lại kiểu
- **Vietnamese error messages** theo từng luật (`.min(1, 'Bắt buộc')`, `.email('Email không hợp lệ')`) — zod 4 gộp `required_error`/`invalid_type_error` vào tham số `error`, repo không dùng hai tên cũ
- **Cross-field validation** via `.refine()` hoặc `superRefine`

## Alternatives Considered

### A1: Formik

- Older library, less performant (re-render heavy)
- React Hook Form is current ecosystem standard (uses uncontrolled inputs + refs)
- Rejected

### A2: Stick with manual `useState` + custom validation hook

- Status quo cost — N forms × N variations
- No schema reuse → drift inevitable
- Rejected (audit T7 was specifically calling out)

### A3: yup instead of zod

- yup also works with RHF resolvers
- zod has better TS inference + smaller bundle
- Project already declared zod dep → use it

### A4: Build custom form library

- NIH (not invented here) — wasted effort
- RHF + zod is well-supported, documented, common
- Rejected

## Anti-patterns explicitly forbidden

```tsx
// ✗ DON'T — manual state
const [title, setTitle] = useState('');
const [titleError, setTitleError] = useState('');

const onSubmit = () => {
  if (!title.trim()) {
    setTitleError('Required');
    return;
  }
  // ...
};

<input value={title} onChange={(e) => setTitle(e.target.value)} />
{titleError && <p>{titleError}</p>}
```

```tsx
// ✗ DON'T — register without validation
const { register } = useForm();
<input {...register('email')} />  // No required/pattern/maxLength
```

```tsx
// ✗ DON'T — zod schema not wired
const { register } = useForm<{ email: string }>();  // No resolver
const schema = z.object({ email: z.string().email() });  // Defined but unused
```

```tsx
// ✓ DO
const schema = z.object({
  email: z.string().email('Email không hợp lệ').max(254, 'Quá dài'),
});

const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({
  resolver: zodResolver(schema),
});

<input {...register('email')} aria-invalid={errors.email ? 'true' : 'false'} />
{errors.email && <p role="alert">{errors.email.message}</p>}
```

## Consequences

**Positive:**
- Single source of truth per form (schema)
- Better a11y (RHF handles `aria-*`)
- Better perf (uncontrolled inputs, fewer re-renders)
- Validation logic reusable (schemas can be composed, refined)
- TS inference from schema → no separate FormData type
- Less code per form (~30% reduction estimated)

**Negative:**
- Learning curve cho devs chưa biết RHF/zod
- Refactor cost: đã trả 2026-05/06 (mọi form thủ công thời audit đã chuyển sang RHF; wizard tạo Ý tưởng là ngoại lệ có chủ đích)
- 2 deps ship in bundle (~30 KB gzipped) — worth the trade

**Mitigations:**
- Bản tham chiếu zod + resolver: `routes/proposals/$id.edit.tsx`, `routes/tasks/create.tsx`; bản tham chiếu RHF built-in rules: `routes/login.tsx`
- Checklist «thêm form» ở [code-standards.md §10](../code-standards.md) enforce trong code review

## References

- Audit T7 (manual useState forms), CC-M11 (login no validation), T5 (unused deps)
- [React Hook Form](https://react-hook-form.com/) docs
- [Zod](https://zod.dev/) docs
