# الأدلة والثقة وحالة التعلّم (Evidence, Confidence & Mastery)

## 1. مستويات الثقة (`confidence`)
- `verified`: مدعوم بدليل فعلي مرفق في `evidence[]` (`source-file`, `official-documentation`, `test-output`, `user-statement`) — **يُرفض `verified` إذا كانت `evidence` فارغة**.
- `observed`: مرصود أثناء التنفيذ دون اختبار أو تحقق شامل بعد.
- `inferred`: استنتاج من السياق يحتاج تحققًا.
- `proposed`: مقترح لم يُنفّذ أو لم يُختبر.
- `needs-review`: يحتاج مراجعة لظهور قيد جديد أو تعارض.
- `missing`: غياب تصنيف موثق.

## 2. فصل حالة القرار عن الثقة
- `decision.status` (`proposed | accepted | deprecated | superseded`) يصف **وضع القرار** فقط.
- قبول القرار (`accepted`) لا يرفع `confidence` إلى `verified`؛ تبقى الثقة معتمدة على `evidence[]` والنتيجة المرصودة فعليًا.

## 3. حالات التعلّم (`learning-progress.json`)
- المصدر الوحيد للحالة هو `learning-progress.json` مربوطًا بـ `(conceptId, projectSlug)`.
- `not-started` ← `introduced` ← `observed` ← `practiced` ← `demonstrated` ← (أو `needs-review` كحالة غير خطية).
- **قاعدة الإتقان:** `demonstrated` تتطلب حدثًا في `history` من `actor: "user"` مع `evidence` غير فارغ. لا يجوز رفعها بناءً على عمل الوكيل أو فتح الدرس.
- **المتطلبات السابقة:** توصيات تعليمية افتراضيًا (`required: false`)؛ لا تُفرض قفلًا إلا إذا كان `required: true` موثقًا.
