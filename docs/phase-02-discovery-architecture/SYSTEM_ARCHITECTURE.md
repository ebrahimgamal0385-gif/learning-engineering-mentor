# المعمارية التقنية للنظام — System Architecture

> **تصنيف البنود:** `Confirmed Decision` | `Recommended` | `Proposed` | `Assumption` | `Requires Validation` | `Open Question`.

---

## 1. المبادئ المعمارية الحاكمة

1. **`[Confirmed Decision]` فصل الكود العام عن البيانات الشخصية:** حزمة `Universal Skill` لا تحتوي أي بيانات مستخدم؛ و`Learning Home` مستقل تماماً في مسار يختاره المستخدم.
2. **`[Confirmed Decision]` الـ Skill ليست LLM ولا Daemon:** المهارة هي توجيهات + قواعد + قوالب + أدوات حتمية؛ الـ Agent المضيف هو من يقرأ السياق ويستدعي الأدوات.
3. **`[Recommended]` خفة الاعتماديات (Zero-Dependency Core):** جميع السكربتات الأساسية (`validate`, `init`, `retrieve`, `build_site`) تعمل بـ `Python 3.10+` القياسي دون حزم خارجية لتعمل بثبات عبر Windows/macOS/Linux وبيئات الـ Sandbox.
4. **`[Confirmed Decision]` السجلات المهيكلة هي مصدر الحقيقة:** ملفات JSON/Markdown المهيكلة هي المرجع، والموقع HTML مجرد عرض مولّد قابل لإعادة البناء.

---

## 2. المخطط المعماري العام (High-Level Architecture)

```mermaid
flowchart TB
    subgraph Platforms["منصات الـ AI Agents"]
        AG["Antigravity"]
        OC["OpenCode"]
        DSH["DeepSeek Harness"]
    end

    subgraph SkillPkg["1. Universal Skill Package (Canonical)"]
        Adapters["Platform Adapters\n(Discovery Paths & Permissions)"]
        Core["SKILL.md + References\n(Capture, Teach, Decide, Review)"]
        Templates["Templates & JSON Schemas"]
        Scripts["Deterministic Python CLI\n(init, validate, index, retrieve, build_site)"]
    end

    subgraph LearningHome["2. Personal Knowledge Library (Learning Home)"]
        Config["system/config.json"]
        Central["system/central-library/\n(index.json + generalized records)"]
        Graph["system/graph-edges.json &\nlearning-progress.json"]
        Projects["projects/<slug>/\n(project.json, knowledge, decisions, reviews, journeys)"]
        Inbox["inbox/needs-review/"]
        Site["projects/<slug>/website/generated/\n(Static RTL Site + D3 Graph + Search)"]
    end

    AG & OC & DSH -->|"Loads via Adapter"| Core
    Core -->|"Reads rules & schemas"| Templates
    Core -->|"Executes via Agent shell"| Scripts
    Scripts -->|"Reads/Validates/Writes (Atomic)"| Projects & Central & Graph & Inbox
    Scripts -->|"Generates"| Site
    Config -->|"Configures paths & prefs"| Scripts
```

---

## 3. المكونات الرئيسية ومسؤولية كل مكون

| المكون | المسؤولية | المدخلات | المخرجات | الحالة |
| :--- | :--- | :--- | :--- | :--- |
| **1. Skill Core (`SKILL.md` + `references/`)** | توجيه الـ Agent في أوضاع التشغيل الـ 10 (Initialize, Discover, Capture, Explain, Decide, Health, Promote, Retrieve, Milestone, Pause/Complete). | سياق المهمة، أسئلة المستخدم، ملفات المشروع البرمجي. | قرارات الالتقاط، الشروحات التعليمية، مسودات السجلات. | `[Confirmed Decision]` |
| **2. Platform Adapters (`adapters/`)** | مواءمة مسارات الاكتشاف، صيغ Frontmatter، وإرشادات الصلاحيات (مثل Sandbox الوصول لمسار خارجي) دون تكرار المنطق. | الحزمة الموحدة `canonical/`. | نسخ متزامنة إلى مسارات كل منصة + تحذيرات التعارض. | `[Confirmed Decision]` / `[Recommended]` |
| **3. Storage & Config Manager (`init_home` / `init_project`)** | اكتشاف `learning_home`، التحقق من المسار والصلاحيات، تهيئة هيكل المجلدات، إدارة نقل المكتبة. | مسار يختاره المستخدم، اسم المشروع و`slug`. | `config.json`، `project.json`، مجلدات المشروع و`index.json`. | `[Recommended]` |
| **4. Validation & Security Engine (`validate_workspace.py`)** | التحقق الحتمي من المخططات، الأدلة، شروط `verified` و`demonstrated`، سلامة الروابط، التكرار، وفحص الأسرار وPII. | ملفات JSON في المشاريع والمكتبة المركزية و`inbox/`. | تقرير نجاح أو أخطاء بنيوية دقيقة + حظر الحفظ/البناء عند وجود أسرار. | `[Recommended]` |
| **5. Indexing & Retrieval Engine (`retrieve_knowledge.py`)** | فهرسة السجلات في `index.json` خفيف، البحث السياقي المرتب (Top-K) دون إغراق نافذة السياق. | سياق المهمة الحالية، التقنيات، الكلمات المفتاحية. | قائمة مختصرة ومرتبة (Top 3–10) مع درجة الثقة والمشروع المصدر. | `[Recommended]` |
| **6. Linking & Graph Engine (`graph-edges.json`)** | حفظ العلاقات الموجهة بين العقد (مشاريع، تقنيات، مفاهيم، قرارات، مشكلات، دروس) ومنع الروابط المكسورة. | السجلات والروابط المعتمدة. | بيانات العقد والحواف بصيغة جاهزة للعرض التفاعلي. | `[Recommended]` |
| **7. Learning Progress Tracker (`learning-progress.json`)** | تتبع حالات الفهم (`introduced` → `demonstrated`) وربطها بأدلة المستخدم الفعلية وأسئلته. | تفاعلات التعلم، Teach-back، المراجعات. | حالة التقدم وتنبيهات `needs-review`. | `[Confirmed Decision]` |
| **8. Static Website Generator (`build_site.py`)** | تحويل البيانات المهيكلة إلى موقع تعليمي عربي RTL ثابت يعمل بدون خادم (`index.html` + أصول محلية). | `project.json`، السجلات، `graph-edges.json`، `central-library`. | موقع تفاعلي + خريطة معرفة `D3-force` + فهرس بحث محلي. | `[Confirmed Decision]` / `[Recommended]` |

---

## 4. تدفق البيانات (Data Flow)

```mermaid
sequenceDiagram
    participant U as المستخدم
    participant A as AI Agent
    participant R as Retrieval Engine
    participant V as Validator & Secret Scanner
    participant S as Learning Home (JSON)
    participant W as Website Generator

    U->>A: بدء مهمة جديدة (مثل API Auth)
    A->>R: استعلام سياقي (Top-K)
    R->>S: قراءة index.json + project-index.json
    R-->>A: إرجاع ملخصات مرتبة + تحذيرات
    A->>U: اقتراح الحل مع ربطه بالخبرة السابقة
    Note over A,U: أثناء العمل: ظهور قرار مهم أو فجوة تعلم
    A->>V: تمرير السجل المقترح للتحقق والفحص الأمني
    alt فشل التحقق أو نقص الأدلة
        V-->>S: حفظ مؤقت في inbox/needs-review/
    else سجل سليم وخالٍ من الأسرار
        V-->>S: كتابة ذرية (Atomic Write) في المشروع + تحديث index
    end
    U->>A: طلب بناء الموقع أو إنهاء مرحلة
    A->>W: تشغيل build_site.py
    W->>V: فحص نهائي للأسرار وروابط XSS
    W-->>S: توليد الموقع الثابت في website/generated/
```

---

## 5. نقاط الفشل وطرق التعافي (Failure Modes & Recovery)

| نقطة الفشل | الأثر المحتمل | آلية الحماية والتعافي | التصنيف |
| :--- | :--- | :--- | :--- |
| **انقطاع الكتابة أثناء تحديث JSON** | تلف `index.json` أو `project.json`. | الكتابة الذرية (`temp file` + `fsync` + `os.replace`) مع نسخة `.bak` قبل التعديل. | `[Recommended]` |
| **تعارض صلاحيات Sandbox مع `learning_home` الخارجي** | فشل كتابة السكربتات في `Antigravity` أو `DeepSeek Harness`. | كشف واضح للخطأ مع إرشاد المستخدم لمنح الصلاحية أو التبديل لمسار مصرح به. | `[Confirmed Observation]` / `[Recommended]` |
| **سجل ناقص الأدلة أو غير مكتمل** | تلوث المكتبة بمعلومات غير موثقة. | توجيهه تلقائياً إلى `inbox/needs-review/` ومنع وسمه بـ `verified`. | `[Confirmed Decision]` |
| **نقل مجلد `Learning Home` لمكان جديد** | انكسار المسارات المطلقة. | حظر المسارات المطلقة داخل السجلات؛ الاعتماد على `slug` ومسارات نسبية + أداة `verify_home`. | `[Recommended]` |
| **تسرب مفتاح API في سجل أو مثال** | خطر أمني عند قراءة الـ LLM أو فتح الموقع. | فحص Regex/Entropy إلزامي قبل الكتابة وقبل توليد HTML؛ حجب البناء عند الاكتشاف. | `[Confirmed Decision]` / `[Recommended]` |

---

## 6. اكتشاف مسار `Learning Home` (Discovery Chain)

`[Recommended]` لمنع تكرار سؤال المستخدم في كل جلسة دون فرض مسار ثابت:
1. مسار صريح يمرره المستخدم في الجلسة أو تعليمات المشروع (`Learning home: <path>`).
2. ملف مؤشر محلي في مساحة العمل (`.learning-home.json` — يُنصح بإضافته إلى `.gitignore`).
3. ملف إعداد على مستوى المستخدم (`%APPDATA%\learning-engineering-mentor\config.json` على Windows أو `~/.config/learning-engineering-mentor/config.json`).
4. إذا لم يوجد أي منها: **يسأل الـ Agent المستخدم مرة واحدة** عن المسار، يتحقق من صلاحيته، ويعرضه للموافقة قبل إنشاء المجلدات.
