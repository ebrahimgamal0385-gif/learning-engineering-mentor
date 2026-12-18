# سجل التغييرات (Changelog)

كل التغييرات المهمة في هذا المشروع تُوثَّق هنا. التنسيق مستوحى من [Keep a Changelog](https://keepachangelog.com/ar/1.1.0/)، والإصدارات تتبع [Semantic Versioning](https://semver.org/lang/ar/).

## [Unreleased]

### Added
- **كشف تلف ترميز النص:** `validate_single_record` و`validate_home` يرفضان الآن سلاسل بها 4 علامات استفهام ASCII متتالية أو أكثر (`????`) أو حرف الاستبدال `U+FFFD` في السجلات والمسودات وبيانات المشروع وخريطة المعرفة والمكتبة المركزية وتقدم التعلم، مع تحديد مسار الحقل التالف. `?` و`??` في التدوين الشطرنجي ما زالت مسموحة.
- **ملخص المشروع:** صفحة المشروع تعرض عدد الملاحظات الإضافية والإجمالي الكلي للمعرفة المرتبطة، وتوضح معنى `paused` (توقف مؤقت لا إغلاق ولا اكتمال).
- **اختبارات:** 4 اختبارات Python لكشف `????` و`U+FFFD` وقبول `?`/`??` والمسودات التالفة، وفحص متصفح لملخص المشروع ونصه العربي السليم.

### Changed
- `SKILL.md` و`CONTRIBUTING.md`: إرشادات حفظ النصوص العربية بـUTF-8 حقيقي والتحقق بعد الحفظ قبل الالتزام.

## [0.5.1] — 2026-12-18

### Added
- **WP1 — بوابة القرار قبل التنفيذ:** وضع `Decision gate` في `SKILL.md`، مرجع `references/decision-gate.md`، وحقلا `approvedBy`/`approvedAt` الاختياريان في `decision.schema.json`.
- **WP2 — مراجعة صحة المشروع المهيكلة:** حقول `findings[]` و`dimensionsCovered[]` في `project-note.schema.json` وقالب `project-review.json` مع تحقق في `les.py`.
- **WP3 — تقرير الإغلاق الشامل:** نوع `project-closure` وقالب `project-closure.json` وحقول `goal`, `executed`, `outcome`, `technologies[]`, `decisions[]`, `problems[]`, `successes[]`, `failures[]`, `lessons[]`, `reusableKnowledge[]`, `followUps[]`.
- **WP4 — إشارات المستخدم ونوعا المعرفة:** قالبا `experiment.json` و`learning-question.json`، وتوثيق 7 إشارات للمستخدم في `references/capture-rules.md`، ومنع تعارض البادئات مع `kind`.
- **WP5 — تمثيل أنواع المعرفة:** نوع `agent_workflow` وقالب `agent-workflow.json` وخريطة الأنواع في `references/knowledge-schema.md`.
- **WP6 — حوكمة المكتبة المركزية:** `reviewStatus: "approved"` يتطلب `evidence[]` غير فارغة و`approvedBy`/`approvedAt` ووجود `sourceProject` في المشاريع.
- **WP7 — النسخ الاحتياطي والاستعادة:** أمري `les.py backup` و`les.py restore` مع حماية Zip Slip، ورفض الكتابة فوق موجود إلا بـ`--force`، وإعادة تحقق تلقائي.
- **تشغيل GitHub Actions CI:** اختبارات Python واختبارات المتصفح عبر `file://` على كل push وPR.
- **ملفات المصدر المفتوح:** `LICENSE` (MIT)، `CONTRIBUTING.md`، `SECURITY.md`، `CODE_OF_CONDUCT.md`، قوالب Issue/PR، و`.gitignore`.
- **اختبار انحدار #40** لحالة `new --commit` لأنواع `central` و`learning-progress`.

### Changed
- تنظيم المستودع العام: الحزمة القانونية في `skill/learning-engineering-mentor/` والاختبارات في `tests/` والوثائق الأساسية في `docs/`.
- تحديث `tests/tools/cdp.mjs` لاكتشاف Chrome/Chromium تلقائيًا على Windows وmacOS وLinux مع دعم `CHROME_PATH`.
- تنقية الوثائق المنشورة من المسارات المحلية والبيانات الشخصية.

### Fixed
- **0.5.1-hotfix:** `les.py new --type central --project <slug> --commit` لم يعد يقع بـ`KeyError` ويكتب إلى `central-library/items/central_<key>.json` مع اشتراط `--project`.
- **0.5.1-hotfix:** `les.py new --type learning-progress --commit` يرفض برسالة نظيفة (`LesError(2)`) توجّه إلى `promote` أو `save --file`.

## [0.5.0] — 2026-12-17

### Added
- التكامل والتثبيت: توافق Antigravity، اختبار مسار عربي بمسافات، تهيئة `Learning Home` عبر `init-home` فقط، مثبت عام واحد بدون نسخ مكررة.
- توضيح `promote` مقابل `save`، وقواعد `new --key`، ومتطلب تهيئة `doctor --home`.

## [0.4.1] — 2026-12-17

### Added
- مولّد الموقع الثابت (9 صفحات RTL تعمل عبر `file://`) مع خط `Baloo Bhaijaan 2` محليًا وD3 محليًا.
- أوامر `new --commit`, `save --expected-revision`, `promote`, وفحص المسودات والتعارضات في `validate`.
- أمان المسارات: رفض جذور الأقراص ومجلد المستخدم ومجلدات النظام.

## [0.4.0] — 2026-12-17

### Added
- قلب المهارة `skill/learning-engineering-mentor/`: 9 مراجع، 9 مخططات، 13 قالبًا، `scripts/les.py`.
- التخزين الآمن، التزامن التفاؤلي، ماسح الأسرار، الاسترجاع، وبناء الموقع.
- حزمة اختبارات Python الأولى.

## [0.1.0] — 2026-12-16

### Added
- الحزمة الأولية: فكرة النظام، هيكل البيانات المقترح، أمثلة، وسكربتات Python أولية للتحقق وبناء الموقع.
