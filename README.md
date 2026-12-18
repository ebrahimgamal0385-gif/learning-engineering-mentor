# Learning Engineering Mentor

[![Tests](https://github.com/ebrahimgamal0385-gif/learning-engineering-mentor/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ebrahimgamal0385-gif/learning-engineering-mentor/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-3776AB.svg)](https://www.python.org/)
[![Offline / file://](https://img.shields.io/badge/Offline-file%3A%2F%2F-2E7D32.svg)](#)

**A universal, offline-first AI Agent Skill for turning real engineering work into structured knowledge, clear lessons, and a local static encyclopedia.**

مهارة عامة للوكلاء الأذكياء (**AI Agents**) تحوّل الخبرة الهندسية اليومية إلى **معرفة منظمة + دروس واضحة + خريطة علاقات + سجل تعلّم صادق + موسوعة محلية ثابتة** تعمل عبر `file://` بدون خادم أو إنترنت. الحزمة مستقلة وقابلة للنقل، ولا تحتوي على أي بيانات مشاريع أو مسارات ثابتة.

> **حالة الإصدار:** `0.5.1` + إضافات غير منشورة على `main` — الحزمة والاختبارات مكتملة ومختبرة آخر تشغيل (Python **44/44**، Browser عبر Chrome CDP **37/37**). تعليمات المهارة والوثائق حاليًا **بالعربية (مصرية)** مع إبقاء المصطلحات التقنية بالإنجليزية.

---

## المميزات الرئيسية

- **8 أنواع معرفة منظمة**: دروس، مفاهيم، قرارات ADR، ملاحظات مشاريع (`problem_solution`, `experiment`, `review`, `learning_question`) وتقارير مراجعة/إغلاق، مع حوكمة للمكتبة المركزية.
- **صدق المعرفة**: لا اختلاق أدلة أو إتقان؛ `verified` يتطلب دليلًا، و`demonstrated` يتطلب دليل مستخدم مستقلًا، و`learning-progress.json` هو المصدر الوحيد لحالة التعلّم.
- **بوابة قرار قبل التنفيذ**: القرارات عالية المخاطر تبدأ `proposed` ولا تصبح `accepted` إلا بموافقة المستخدم.
- **أداة CLI واحدة (`scripts/les.py`)**: تهيئة، تحقق، فهرسة، إنشاء، حفظ، ترقية، فحص أسرار، استرجاع Top-K، بناء موقع، نسخ احتياطي/استعادة، وفحص صحة — بايثون 3.10+ (المكتبة القياسية فقط).
- **تزامن آمن**: كتابة ذرية، أقفال، تزامن تفاؤلي (`revision`)، وحفظ التعارضات في `conflicts/` بدل الكتابة الصامتة فوق عمل الآخر.
- **أمان وخصوصية**: احتواء المسارات داخل `Learning Home`، ماسح أسرار وPII، رفض الكتابة في مجلدات النظام أو جذر القرص أو مجلد المستخدم الرئيسي، و`shell=True` محظور.
- **موقع محلي ثابت**: 9 صفحات RTL تعمل عبر `file://` بلا خادم أو إنترنت، بخط `Baloo Bhaijaan 2` محلي، وتصميم متجاوب (320/768/1280).
- **نسخ احتياطي ونقل**: `backup` / `restore` مع حماية من Zip Slip وإعادة تحقق تلقائي.
- **بدون مراقبة خلفية**: المهارة تعمل فقط عند استدعاء الـ Agent أو نقطة تفتيش صريحة.

---

## هيكل المستودع

```text
learning-engineering-mentor/
├── skill/learning-engineering-mentor/     ← ★ الحزمة القانونية الوحيدة (63 ملفًا)
│   ├── SKILL.md                           ← تعليمات المهارة للـ Agent
│   ├── references/                        ← 9 مراجع (الالتقاط، الأدلة، بوابة القرار، دورة الحياة، الأمان، …)
│   ├── schemas/                           ← 9 مخططات JSON
│   ├── templates/                         ← 13 قالبًا
│   ├── scripts/les.py                     ← أداة CLI الوحيدة (stdlib فقط)
│   └── assets/site-template/              ← 9 صفحات HTML + CSS/JS/خطوط محلية + D3
├── tests/
│   ├── run_all_tests.py                   ← 40 اختبار Python (وحدة/تكامل/أمان/تزامن)
│   ├── verify_site_browser.mjs            ← 36 فحص متصفح عبر file:// (Chrome CDP)
│   ├── tools/cdp.mjs                      ← مشغّل CDP بلا اعتماديات خارجية
│   └── fixtures/                          ← بيانات اختبار (مشاريع غير شطرنج)
├── docs/
│   ├── QUICKSTART_AR.md                   ← البدء السريع خطوة بخطوة
│   └── phase-02-discovery-architecture/   ← 16 وثيقة تصميم (المنتج، نموذج المعرفة، المعمارية، الأمان، …)
├── .github/workflows/tests.yml            ← تشغيل الاختبارين تلقائيًا (CI)
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
└── LICENSE (MIT)
```

---

## المتطلبات

- **Python 3.10+** — بدون أي حزم خارجية (`pip` غير مطلوب).
- **Node.js 24+** و**Google Chrome / Chromium** — لاختبار المتصفح فقط (مع `CHROME_PATH` اختياري لو المتصفح في مسار مختلف).
- لا يحتاج إنترنت ولا خادم؛ الموقع الناتج يُفتح مباشرة عبر `file://`.

---

## البدء السريع

> استبدل `<LEARNING_HOME>` بمسار مخصص (مثلاً `%USERPROFILE%\LearningHome` على Windows أو `~/LearningHome` على Linux/macOS). لازم يكون **خارج** مجلد المهارة وخارج جذر القرص ومجلد المستخدم الرئيسي ومجلدات النظام.

```bash
# 1) فحص جاهزية الحزمة
python skill/learning-engineering-mentor/scripts/les.py doctor --json

# 2) تهيئة مكتبة التعلم وإنشاء مشروع
python skill/learning-engineering-mentor/scripts/les.py init-home --home "<LEARNING_HOME>"
python skill/learning-engineering-mentor/scripts/les.py init-project --home "<LEARNING_HOME>" --slug my-service --name "My Service" --domains "architecture,data"

# 3) إنشاء مسودة درس
python skill/learning-engineering-mentor/scripts/les.py new --home "<LEARNING_HOME>" --type lesson --project my-service --key caching-basics --title "أساسيات الكاش"

# 4) بعد تحرير المسودة وإضافة الأدلة: ترقيتها إلى مكانها الأساسي
python skill/learning-engineering-mentor/scripts/les.py promote --home "<LEARNING_HOME>" --file "<LEARNING_HOME>/inbox/needs-review/drafts/lesson_my-service_caching-basics.json" --json

# 5) التحقق وفحص الأسرار
python skill/learning-engineering-mentor/scripts/les.py validate --home "<LEARNING_HOME>" --json
python skill/learning-engineering-mentor/scripts/les.py scan-secrets --home "<LEARNING_HOME>" --json

# 6) الاسترجاع وبناء الموقع المحلي
python skill/learning-engineering-mentor/scripts/les.py retrieve --home "<LEARNING_HOME>" --query "caching" --project my-service --top-k 10 --json
python skill/learning-engineering-mentor/scripts/les.py build-site --home "<LEARNING_HOME>" --out "<LEARNING_HOME>/site" --json
```

بعد البناء افتح `<LEARNING_HOME>/site/index.html` مباشرة في المتصفح. راجع [`docs/QUICKSTART_AR.md`](docs/QUICKSTART_AR.md) لباقي السيناريوهات (تعديل سجل قائم بـ`save`، النسخ الاحتياطي والاستعادة،…).

### تثبيت المهارة على منصات الـ Agents

انسخ **مجلد** `skill/learning-engineering-mentor/` كاملًا (وليس `SKILL.md` وحده) إلى مسار اكتشاف المهارات:

| المنصة | مسار التثبيت |
|---|---|
| **Antigravity** | `%USERPROFILE%\.gemini\config\skills\learning-engineering-mentor` أو `%USERPROFILE%\.agents\skills\learning-engineering-mentor` |
| **OpenCode** | `%USERPROFILE%\.config\opencode\skills\learning-engineering-mentor` أو `%USERPROFILE%\.agents\skills\learning-engineering-mentor` |
| **DeepSeek Harness** | حسب مزود `filesystem skills` في النسخة المثبتة |

> تجنّب وجود أكثر من نسخة بنفس الاسم في مسارات الاكتشاف. على Linux/macOS استبدل `%USERPROFILE%` بـ`~`. تفاصيل إضافية في `skill/learning-engineering-mentor/references/platform-adapters.md`.

---

## تشغيل الاختبارات

```bash
# 1) اختبارات Python (المتوقع 40/40) — تُنشئ أيضًا موقعي الاختبار للمتصفح
python tests/run_all_tests.py

# 2) اختبارات المتصفح عبر file:// (المتوقع 36/36)
node tests/verify_site_browser.mjs
```

- اختبارات Python تعمل على مجلدات مؤقتة فقط ولا تلمس أي مكتبة حقيقية.
- اختبار المتصفح يشغّل Chrome/Chromium عبر CDP بملف تعريف مؤقت ويفحص 9 صفحات × 3 مقاسات (320/768/1280) وصفر أخطاء console وصفر طلبات شبكة خارجية.
- الموقعان المولّدان `tests/_generated_site/` و`tests/_generated_empty_site/` مخرجات اختبار مؤقتة (مستثناة من Git).
- في CI يعمل الاختباران تلقائيًا على كل `push` و`pull_request` عبر [`.github/workflows/tests.yml`](.github/workflows/tests.yml).

---

## الوثائق

- **البدء السريع:** [`docs/QUICKSTART_AR.md`](docs/QUICKSTART_AR.md)
- **تعليمات المهارة:** [`skill/learning-engineering-mentor/SKILL.md`](skill/learning-engineering-mentor/SKILL.md)
- **نموذج المعرفة:** [`docs/phase-02-discovery-architecture/KNOWLEDGE_MODEL.md`](docs/phase-02-discovery-architecture/KNOWLEDGE_MODEL.md)
- **المعمارية:** [`docs/phase-02-discovery-architecture/SYSTEM_ARCHITECTURE.md`](docs/phase-02-discovery-architecture/SYSTEM_ARCHITECTURE.md)
- **سير العمل:** [`docs/phase-02-discovery-architecture/SKILL_WORKFLOWS.md`](docs/phase-02-discovery-architecture/SKILL_WORKFLOWS.md)
- **الأمان والموثوقية:** [`docs/phase-02-discovery-architecture/SECURITY_AND_RELIABILITY.md`](docs/phase-02-discovery-architecture/SECURITY_AND_RELIABILITY.md)
- **تتبع المتطلبات:** [`docs/phase-02-discovery-architecture/REQUIREMENTS_TRACEABILITY.md`](docs/phase-02-discovery-architecture/REQUIREMENTS_TRACEABILITY.md)
- **استراتيجية الاختبار:** [`docs/phase-02-discovery-architecture/TEST_STRATEGY.md`](docs/phase-02-discovery-architecture/TEST_STRATEGY.md)
- **سجل التغييرات:** [`CHANGELOG.md`](CHANGELOG.md)

---

## المساهمة والأمان

- نرحب بالمساهمات: اقرأ [`CONTRIBUTING.md`](CONTRIBUTING.md) قبل فتح Pull Request.
- للإبلاغ عن ثغرة أمنية: اتبع [`SECURITY.md`](SECURITY.md) (لا تفتح Issue عامًا يحتوي أسرارًا أو تفاصيل استغلال).
- الترخيص: [MIT](LICENSE) — استخدم وعدّل ووزّع بحرية مع حفظ حقوق النشر.
- الأصول الخارجية داخل الحزمة تحتفظ بتراخيصها: خط `Baloo Bhaijaan 2` (SIL OFL) و`D3` (BSD) — ملفات التراخيص الأصلية مرفقة داخل `assets/`.

---

## المتبقي / المؤجل (بصدق)

- **OpenCode وDeepSeek Harness:** التوافق موثق إرشاديًا، ولم يُختبر التثبيت الفعلي عليهما بعد.
- **متصفحات غير Chrome وقارئ الشاشة واللمس الفعلي:** لم تُختبر فعليًا بعد (الاختبار الآلي الحالي عبر Chrome CDP).
- **ميزات P2 مؤجلة:** اختبارات قصيرة تفاعلية، Bookmarks، ملاحظات شخصية، سجل قراءة، وكشف التشابه الدلالي.
- **ترجمة تعليمات المهارة للإنجليزية:** مؤجلة بقرار من المؤلف في الوقت الحالي؛ التعليمات بالعربية كما هي.
