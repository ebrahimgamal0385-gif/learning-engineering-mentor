# المساهمة في Learning Engineering Mentor

شكرًا لاهتمامك بالمساهمة! الهدف أن تظل الحزمة **صادقة، محمولة، تعمل offline، وسهلة الصيانة**.

## قبل البدء

- افتح Issue للنقاش قبل التغييرات الكبيرة (تغيير مخطط، إضافة نوع معرفة، تغيير سلوك CLI).
- اقرأ [`README.md`](README.md) و[`SKILL.md`](skill/learning-engineering-mentor/SKILL.md) و[`docs/phase-02-discovery-architecture/`](docs/phase-02-discovery-architecture/).
- لا تفتح Issue عامًا يحتوي مفاتيح أو أسرارًا أو بيانات شخصية؛ استخدم [`SECURITY.md`](SECURITY.md).

## بيئة التطوير

- Python 3.10+ (المكتبة القياسية فقط — لا تضف اعتماديات `pip`).
- Node.js 24+ وChrome/Chromium لاختبار المتصفح.

```bash
python skill/learning-engineering-mentor/scripts/les.py doctor --json
python tests/run_all_tests.py
node tests/verify_site_browser.mjs
```

> شغّل `run_all_tests.py` أولًا؛ فهو يولّد الموقعين المطلوبين لاختبار المتصفح.

## قواعد إلزامية للتغييرات

1. **مصدر واحد للحزمة:** التعديل يكون داخل `skill/learning-engineering-mentor/` فقط. لا تنسخ المهارة داخل `tests/` أو `docs/`.
2. **لا حزم خارجية:** `les.py` يظل stdlib-only؛ لا `shell=True` ولا `eval` على مدخلات غير موثوقة.
3. **صدق المعرفة:** لا تُخفف قواعد الأدلة أو الإتقان، ولا تجعل `verified`/`demonstrated` ممكنًا بدون دليل.
4. **التوافق الرجعي:** أي إضافة لمخطط تظل متوافقة مع السجلات القديمة، أو تُرفع `schema_version` مع خطة ترحيل وتوثيق واضح.
5. **التوثيق مع الكود:** أي تغيير في السلوك يُوثَّق في `SKILL.md` و`references/` المعنية و[`CHANGELOG.md`](CHANGELOG.md).
6. **الاختبارات:** أضف اختبارًا لكل إصلاح/ميزة، ولا تعلن نجاح اختبار لم تشغّله فعليًا.
7. **الخصوصية:** لا تضع مسارات محلية أو بريدًا أو بيانات شخصية في الحزمة أو الاختبارات أو الوثائق؛ استخدم `<LEARNING_HOME>` و`%USERPROFILE%` كأمثلة.

## الاختبارات

- `tests/run_all_tests.py` (Python): 40 اختبارًا تغطي المخططات، الأدلة، الأمان، التزامن متعدد العمليات، دورة الحياة، البناء الحتمي، والحوكمة.
- `tests/verify_site_browser.mjs` (Browser): 36 فحصًا عبر `file://` لمقاسات 320/768/1280 وكل الصفحات وحالات الفراغ والتفاعل.
- نتائج الاختبارات (`tests/results.json` و`tests/browser-results.json` والمواقع المولّدة) مستثناة من Git وتُعاد توليدها محليًا وفي CI.

## أسلوب الالتزامات وطلبات السحب

- استخدم رسائل Commit واضحة بصيغة Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`.
- فرع واحد لكل تغيير (`feat/...` أو `fix/...`) ثم Pull Request إلى `main`.
- املأ قالب الـ PR وأرفق نتائج الاختبارات التي شغّلتها.
- اللغة: العربية المصرية للوثائق والتعليمات مع إبقاء المصطلحات التقنية بالإنجليزية (نفس أسلوب المشروع الحالي).
