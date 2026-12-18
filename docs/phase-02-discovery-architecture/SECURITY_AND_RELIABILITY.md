# الأمان والموثوقية والحوكمة — Security and Reliability

> **تصنيف البنود:** `Confirmed Decision` | `Recommended` | `Proposed` | `Assumption` | `Requires Validation` | `Open Question`.

---

## 1. مصفوفة المخاطر الـ 13 وآليات الحماية

| # | الخطر | الخطورة | آليات الحماية والتعافي | التصنيف |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **فقدان المعرفة** | عالية | نسخ احتياطي قبل الاستبدال؛ `inbox/needs-review/` للسجلات الناقصة؛ بروتوكول الإيقاف والتسليم؛ الأرشفة الناعمة بدلاً من الحذف المباشر. | `Confirmed Decision` / `Recommended` |
| 2 | **تلف الملفات** | عالية | **الكتابة الذرية (`Atomic Write`)** في كل سكربتات Python (ملف مؤقت + `fsync` + التحقق من JSON + `os.replace`) + نسخة `.bak` قبل تعديل الفهارس. | `Recommended` |
| 3 | **تعارض التعديلات** | متوسطة | كاتب واحد لكل سجل بمعرفات حتمية + فحص `updated_at`/Hash قبل الكتابة + قفل `index.json.lock` وحفظ المتعارض في `inbox/`. | `Proposed` |
| 4 | **تكرار السجلات** | عالية | بحث إجباري قبل الإنشاء + كاشف تكرار حتمي (تطابق `id`، تشابه العنوان بعد تطبيع العربية، وتداخل الوسوم). | `Confirmed Decision` / `Recommended` |
| 5 | **بيانات غير دقيقة** | عالية | قاعدة حظر الاختلاق (`Zero-Fabrication`) + فحص وجود ملفات `source-file` نسبة إلى `repository_root` + تتبع التقادم (`staleness`). | `Confirmed Decision` / `Recommended` |
| 6 | **معلومات غير موثقة** | عالية | حظر `confidence: "verified"` دون دليل قوي (`source-file`, `diff-or-commit`, `test`, `runtime-log`, `official-documentation`)؛ وحظر `demonstrated` دون دليل مستخدم. | `Confirmed Decision` / `Recommended` |
| 7 | **تسرب مفاتيح API والأسرار** | **حرجة** | **ماسح أسرار إلزامي** (Regex + Entropy) قبل الكتابة وقبل `build_site.py` يحجب/يطمس مفاتيح AWS/OpenAI/GitHub/Google/JWTs/Private Keys/DB URIs بـ `[REDACTED:<TYPE>]` + منع قراءة `.env` و`*.key`. | `Confirmed Decision` / `Recommended` |
| 8 | **معلومات شخصية غير ضرورية (PII)** | عالية | فحص الإيميلات وأرقام الهواتف وتطبيع مسارات النظام (`%USERPROFILE%\<name>\` → `~/`) ومنع نسخ السجلات الكاملة. | `Confirmed Decision` / `Recommended` |
| 9 | **تشغيل Scripts غير آمنة** | **حرجة** | منع `shell=True` في Python؛ احتواء المسارات عبر `.resolve()` داخل `learning_home`؛ فحص `install_skill_windows.ps1` لمنع حذف مسارات النظام؛ وتأمين HTML من XSS/CSP. | `Recommended` |
| 10 | **صلاحيات Agents** | عالية | حوكمة من 3 مستويات + `auto_promote_to_central_library: false` + عدم تعديل كود المشروع البرمجي دون إذن. | `Confirmed Decision` / `Recommended` |
| 11 | **نقل المكتبة (`Relocation`)** | متوسطة | استخدام المسارات النسبية ومعرفات `slug` حصراً داخل السجلات؛ حصر المسارات المطلقة في `config.json` و`project.json` فقط + أداة `verify_home`. | `Recommended` |
| 12 | **تحديث Schema** | متوسطة | إضافة `schema_version` (SemVer) لكل سجل + تغييرات إضافية غير كاسرة + سكربت `migrate_records.py --dry-run` مع نسخ احتياطي قبل أي ترقية كبرى. | `Proposed` |
| 13 | **التوافق بين الإصدارات** | متوسطة | مصدر وحيد للحقيقة (`canonical/`) وإزالة النسخ المكررة بين جذر الحزمة و`skill/` + مصفوفة توافق في المدقق. | `Confirmed Decision` / `Recommended` |

---

## 2. تدقيق أمان سكربتات v0.1 الحالية (`Verified by experiment`)

1. **`scripts/install_skill_windows.ps1`:** يحتوي `Remove-Item -Recurse -Force $Target` (سطر 13) دون التحقق من أن `$Target` ليس مجلد جذر أو `$env:USERPROFILE`، كما أن النسخ غير ذري. **الحل:** إضافة حواجز مسار صارمة، التجهيز المرحلي (`Staging`)، ودعم `-WhatIf`.
2. **`scripts/build_site.py`:** يستخدم `html.escape` (`esc()`)، لكنه لا يفحص روابط `javascript:`/`data:` في السمات، ولا يضع ترويسة `Content-Security-Policy`، ولا يفحص الأسرار قبل البناء، ويكتب بشكل غير ذري. **الحل:** قائمة سماح للبروتوكولات (`https://`, `http://`, `#`, مسارات نسبية) + CSP + بوابة فحص أسرار + كتابة ذرية.
3. **`scripts/init_project.py`:** يعقم `--slug` جيداً، لكنه لا يتحقق من أمان مسار `--home`، ويكتب بشكل غير ذري، ولا ينشئ `central-library/index.json`.

---

## 3. حوكمة القرارات (3 مستويات للموافقة)

| المستوى | النطاق | أمثلة | سلوك الـ Agent | التصنيف |
| :--- | :--- | :--- | :--- | :--- |
| **المستوى 1: منخفض المخاطر (تلقائي)** | قراءة، تحقق، مسودات غير معتمدة. | فحص `Discover`/`Retrieve`، تشغيل `validate_knowledge`، حفظ مسودة في `inbox/needs-review/`. | ينفذ تلقائياً ويلخص بإيجاز. | `Confirmed Decision` |
| **المستوى 2: متوسط المخاطر (إخطار وتأكيد سريع)** | تعديل سجلات المشروع، دمج، تغيير حالة. | دمج سجلين متكررين، رفع الثقة لـ `verified`، تحديث `demonstrated`، تهيئة مشروع، إنشاء ADR. | يعرض ملخص التغيير والدليل وينفذ بتأكيد سريع. | `Recommended` |
| **المستوى 3: عالي المخاطر (موافقة صريحة مسبقة)** | حرج أمنياً، مدمّر، عابر للمشاريع، أو صعب التراجع. | الترقية لـ `central-library/`، حذف/أرشفة، تثبيت/استبدال Skill عالمياً، ترقية Schema، التعامل مع أسرار مكتشفة، أو تعديل كود المشروع البرمجي. | **يتوقف إلزامياً** ويعرض: (المشكلة، الخيارات، المزايا/العيوب، التوصية، السبب، الأثر المتوقع وخطة التحقق) وينتظر الموافقة الصريحة. | `Confirmed Decision` |
