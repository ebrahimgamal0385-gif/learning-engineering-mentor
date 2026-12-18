# التوافق مع منصات الـ AI Agents — Platform Compatibility

**تاريخ التحقق من الوثائق الرسمية:** `2026-12-17`
**حالة الاختبار العملي الفعلي:** **لم يُنفذ اختبار عملي بعد** (`v0.1` لم تُثبت أو تُختبر بعد داخل نسخ `Antigravity` و`OpenCode` و`DeepSeek Harness` على جهاز المستخدم).

**تصنيف المصادر والأدلة:**
`Officially documented` (موثق رسمياً بتاريخ 2026-12-17) | `Verified by experiment` (تم التحقق منه بفحص ملفات v0.1 محلياً) | `Inferred` (استنتاج هندسي) | `Unknown` (غير مذكور في الوثائق الرسمية) | `Not supported` (غير مدعوم رسمياً).

---

## 1. المعيار المشترك: Agent Skills (`agentskills.io`)
- **المصادر الرسمية (`Officially documented`):** `https://agentskills.io/` و`https://agentskills.io/specification` (تاريخ التحقق: `2026-12-17`).
- **البنية المطلوبة:** مجلد باسم المهارة يحتوي `SKILL.md` إلزامياً، ومجلدات اختيارية: `scripts/` و`references/` و`assets/`.
- **الـ Frontmatter:** `name` (kebab-case يطابق اسم المجلد، 1–64 حرفاً) و`description` (1–1024 حرفاً).
- **التحميل التدريجي:** اكتشاف الاسم والوصف (~100 tokens) ← تحميل `SKILL.md` عند الاستدعاء (`<500 سطر` / `<5000 token`) ← قراءة `references/` و`scripts/` عند الحاجة (يفضل أن تكون بعمق **مستوى واحد فقط** من `SKILL.md`).

---

## 2. مقارنة المنصات الثلاث مقابل معيار v0.1

| البُعد | Antigravity | OpenCode | DeepSeek Harness (`dsh`) | وضع v0.1 الحالي (`Verified by experiment`) |
| :--- | :--- | :--- | :--- | :--- |
| **مسار المشروع** (`Officially documented`) | `<workspace>/.agents/skills/` (و`.agent/`, `_agents/`) | `.opencode/skills/`، `.agents/skills/`، `.claude/skills/` | `<project>/.dsh/skills/`، `<project>/.agents/skills/` | مذكور جزئياً في `platform-adapters.md` |
| **المسار العام على Windows** (`Officially documented`) | `%USERPROFILE%\.gemini\config\skills\` (أساسي) و`%USERPROFILE%\.agents\skills\` (مشترك) | `%USERPROFILE%\.config\opencode\skills\` و`%USERPROFILE%\.agents\skills\` | `%USERPROFILE%\.dsh\skills\` (`$DSH_HOME`) و`%USERPROFILE%\.agents\skills\` | `install_skill_windows.ps1` يستهدف `.agents\skills\` فقط |
| **تحديد معرّف المهارة (ID)** (`Officially documented`) | `name` في Frontmatter (أو اسم المجلد) | **اسم المجلد/الملف** (`name` للعرض فقط) | `name` في Frontmatter (kebab-case صارم؛ غير ذلك يُسقط المهارة بصمت) | متوافق (`learning-engineering-mentor`) |
| **حدود القراءة والـ YAML** (`Officially documented`) | حد القراءة 800 سطر / 45 KiB؛ حد التحميل المسبق 24 KB | تحميل عبر أداة `skill({ id })`؛ عينة 10 ملفات مرفقة | فخ YAML: وجود `: ` غير مقتبس في `description` يُفشل التحليل | `SKILL.md` 129 سطراً وبلا `: ` غير مقتبس |
| **عمق المراجع الموصى به** (`Officially documented`) | مستوى واحد افتراضياً (`skills/<name>/...`) | حتى 6 مجلدات نزولاً | مستوى واحد فقط للمجلد؛ الموارد إرشادية لا تُحمّل تلقائياً | **فجوة:** `references/schemas/knowledge-item.schema.json` بعمق مستويين! |
| **صلاحيات الكتابة خارج المشروع (`learning_home`)** | **Terminal Sandbox** (AppContainers على Windows) يطلب موافقة أو يقيد الكتابة خارج مساحة العمل (`Officially documented`) | `external_directory` يسمح افتراضياً ما لم يقيده المستخدم في `opencode.jsonc` (`Officially documented`) | وضع `workspace-write` مع `dsh-sandbox-windows-acl` يمنع الكتابة خارج مساحة العمل ما لم يُضف كمسار إضافي (`Officially documented`) | `INSTALLATION_AR.md` يضع `learning_home` خارج المشروع دون تحذير Sandbox |

### المصادر الرسمية التي تم التحقق منها (`2026-12-17`)
- **Antigravity:** `https://antigravity.google/docs/skills/` و`https://antigravity.google/docs/customization-discovery`
- **OpenCode:** `https://opencode.ai/docs/skills/` و`https://opencode.ai/docs/permissions/`
- **DeepSeek Harness:**
  - `https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/skills.md`
  - `https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/skill/skill-filesystem`
  - `https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/util/home-paths/README.md`
  - `https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/skill/tool-skill/README.md`

---

## 3. فجوات v0.1 المكتشفة وتصميم المحولات (Core + Platform Adapters)

### فجوات v0.1
1. **`Verified by experiment`:** مسار `references/schemas/knowledge-item.schema.json` بعمق مستويين يخالف توصية المستوى الواحد في `agentskills.io` و`Antigravity`.
2. **`Verified by experiment`:** تكرار `validate_knowledge.py` و`build_site.py` و`knowledge-item.schema.json` بين جذر الحزمة و`skill/learning-engineering-mentor/`.
3. **`Officially documented` + `Verified by experiment`:** `INSTALLATION_AR.md` لم يذكر مسار `.dsh/skills` ولا شرط تفعيل حزم `@deepseek-ai/dsh-skill` و`dsh-skill-filesystem` و`dsh-tool-skill`، ولم ينبه لاحتكاك Sandbox مع `learning_home` الخارجي.

### معمارية النواة الموحدة + المحولات (`[Recommended]`)
- **`canonical/learning-engineering-mentor/`:** مصدر وحيد للحقيقة (Nواة محايدة تماماً، `SKILL.md < 250 سطراً`، جميع الملفات في `references/` و`scripts/` و`assets/` بعمق مستوى واحد).
- **`adapters/` (بلا أي منطق أعمال):**
  - `adapters/antigravity/`: مسارات التثبيت + إرشادات أذونات Terminal Sandbox للوصول إلى `learning_home`.
  - `adapters/opencode/`: مسارات التثبيت + مثال `opencode.permissions.example.jsonc` لـ `external_directory` و`skill`.
  - `adapters/deepseek-harness/`: مسارات `.dsh/skills` + قائمة التحقق من تفعيل مزود المهارات وإذن المجلد الخارجي في Windows ACL.
- **`scripts/sync_skill.ps1`:** سكربت مزامنة آمن يدعم `-Platform shared|antigravity|opencode|deepseek|all` و`-WhatIf`، ويكشف النسخ المكررة ذات الأولوية الأعلى التي قد تحجب المهارة (Shadowing).
