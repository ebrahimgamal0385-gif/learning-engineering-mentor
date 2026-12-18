# نموذج المعرفة والبيانات — Knowledge Model

> **تصنيف البنود:** `Confirmed Decision` | `Recommended` | `Proposed` | `Assumption` | `Requires Validation` | `Open Question`.

---

## 1. استراتيجية التمثيل والتخزين (Representation)

- **`[Recommended]` التمثيل الأساسي: JSON مهيكل كـ Source of Truth** لجميع السجلات (`knowledge`, `decisions`, `reviews`, `learning-progress`, `user-questions`, `project.json`, `index.json`, `graph-edges.json`).
  - *السبب:* `Python 3.10+` القياسي لا يملك محلل YAML مدمجاً (`PyYAML` اعتمادية خارجية)، بينما `json` مدمج بالكامل، مما يحقق شرط v0.1 (`بدون مكتبات خارجية`) ويجعل التحقق الحتمي وبناء الموقع والمقارنة البرمجية (`Validation & Indexing`) دقيقة 100%.
  - *المقابل:* يمكن توليد نسخ `.md` للقراءة البشرية عند الحاجة، أو دعم Markdown مع كتلة `---json` لاحقاً إذا رغب المستخدم (`Open Question`).

---

## 2. الغلاف الموحد للسجلات (Base Record Envelope)

`[Recommended]` يشترك كل سجل معرفي في الحقول الأساسية التالية (`schema_version: "0.2.0"`):

| الحقل | النوع | إلزامي؟ | الوصف |
| :--- | :--- | :--- | :--- |
| `schema_version` | `string` (SemVer) | نعم | إصدار المخطط (مثل `"0.2.0"`). |
| `id` | `string` (kebab-case) | نعم | معرف مستقر فريد مثل `eng-api-key-storage-001`. |
| `type` | `enum` | نعم | أحد الأنواع المعرفية الـ 9 المعتمدة. |
| `title` | `string` | نعم | عنوان واضح بالعربية مع إبقاء المصطلح الإنجليزي الأصلي. |
| `summary` | `string` | نعم | ملخص مركز (1–2 جملة). |
| `scope` | `enum` (`project` \| `central`) | نعم | نطاق السجل (خاص بمشروع أم مُرقّى للمكتبة المركزية). |
| `source_project` | `string` (slug) | نعم | المشروع الذي نشأت فيه المعرفة (لا يُفقد عند الترقية). |
| `tags` | `string[]` | نعم | وسوم باللغتين العربية والإنجليزية لتسهيل البحث. |
| `evidence` | `EvidenceItem[]` | نعم | قائمة الأدلة (`type`, `reference`, `details`). |
| `confidence` | `enum` | نعم | `verified` \| `observed` \| `inferred` \| `proposed` \| `needs-review`. |
| `importance` | `integer (0..5)` | نعم | أولوية الترتيب والاسترجاع (لا تُعد دليلاً على الصحة). |
| `review_status` | `enum` | نعم | `draft` \| `needs-review` \| `approved` \| `rejected`. |
| `staleness` | `object` | لا | `{ last_verified_at, valid_until, version_applicability }`. |
| `created_at` / `updated_at` | `string` (ISO date) | نعم | تاريخ الإنشاء وآخر تحديث. |

---

## 3. أنواع المعرفة التفصيلية (8 أنواع أساسية + 1 نوع مضاف + تقييم المراجعات)

### 3.1 المعرفة التقنية (`technical`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** حقائق عمل اللغات، المكتبات، Frameworks، الأدوات، البروتوكولات، وAPIs لبناء نموذج ذهني دقيق.
- **متى يُنشأ:** عند استخدام تقنية أو API جديدة أو اكتشاف سلوك غير بديهي فيها.
- **الحقول الإضافية المطلوبة:** `domain_stack[]`, `how_it_works`, `constraints[]`, `version_applicability`.
- **العلاقات:** `prerequisite_for`, `used_by`, `contrasts_with`.
- **التحقق والتحديث:** يتطلب دليلاً من `official-documentation` أو `source-file` أو `test` لوسم `verified`؛ يُراجع عند ترقية إصدار المكتبة.

### 3.2 المعرفة الهندسية (`engineering`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** المعمارية، أنماط التصميم، المفاضلات، المخاطر، الأداء، والأمان القابلة للتعميم.
- **متى يُنشأ:** عند حل مشكلة تصميمية أو أمنية تحمل درساً قابلاً للنقل لمشاريع أخرى.
- **الحقول الإضافية المطلوبة:** `context`, `problem`, `transferable_lesson`, `when_to_use[]`, `when_not_to_use[]`, `alternatives[]`, `limitations[]`.
- **العلاقات:** `informed_by`, `applies_to`, `mitigates`.
- **التحقق والتحديث:** فحص اكتمال `when_not_to_use` و`limitations` + الأدلة؛ يُراجع عند تغير نموذج التهديد أو ظهور مثال مضاد.

### 3.3 المعرفة العملية (`practical`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** الخطوات العملية، وصفات التصحيح (`Debugging`)، أوامر CLI، وإعدادات التشغيل المجربة.
- **متى يُنشأ:** عند حل مشكلة إعداد أو تشغيل أو اختبار تتكرر في مشاريع أخرى.
- **الحقول الإضافية المطلوبة:** `preconditions[]`, `steps[]`, `verification_command_or_check`, `pitfalls[]`.
- **العلاقات:** `implements`, `fixes`, `requires`.
- **التحقق والتحديث:** وجود خطوة تحقق واضحة + دليل `test` أو `runtime-log`؛ يُراجع عند تعطل الخطوات في بيئة جديدة.

### 3.4 معرفة المشروع (`project-context`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** خصائص المشروع الحالي: المعمارية، الوحدات، تدفق البيانات، القيود، والبيئة.
- **متى يُنشأ:** عند تهيئة المشروع (`Initialize`) أو تغير معماريته أو إضافة وحدة رئيسية.
- **الحقول الإضافية المطلوبة:** `subsystem`, `current_state`, `constraints[]`, `file_references[]`.
- **العلاقات:** `part_of`, `depends_on`, `governed_by`.
- **التحقق والتحديث:** دليل `source-file` أو `diff-or-commit`؛ **ممنوع ترقيته للمكتبة المركزية** بصيغته الخاصة بالمشروع.

### 3.5 معرفة التعلم (`learning`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** متابعة رحلة تعلم المستخدم لمفهوم معين، مستواه، التدرج التعليمي، والنموذج الذهني.
- **متى يُنشأ:** عند تقديم مفهوم جديد للمستخدم أو طلب المستخدم شرحاً أو إثبات فهمه.
- **الحقول الإضافية المطلوبة:** `concept_ref`, `learning_status` (`not-started` | `introduced` | `observed` | `practiced` | `demonstrated` | `needs-review`), `prerequisites[]`, `mental_model`, `assessment_evidence[]`.
- **العلاقات:** `tracks_concept`, `requires_prerequisite`, `addresses_gap`.
- **التحقق والتحديث:** قاعدة صارمة: حالة `demonstrated` تتطلب `assessment_evidence` من نوع `user-statement` أو عمل مستقل للمستخدم (ولا تُقبل `agent-observation` وحدها).

### 3.6 معرفة سير عمل الوكلاء (`agent-workflow`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** أساليب توجيه AI Agents، صياغة التعليمات، تقسيم المهام، مراجعة الكود المولد، وإدارة السياق.
- **متى يُنشأ:** عند اكتشاف نمط توجيه ناجح أو خطأ متكرر للوكيل أو ملاحظة من `Project Engineering Review`.
- **الحقول الإضافية المطلوبة:** `workflow_stage`, `failure_or_pattern`, `guardrail_or_prompt`, `observable_impact`.
- **العلاقات:** `prevents`, `improves`, `observed_in_review`.
- **التحقق والتحديث:** دليل `agent-observation` أو `conversation` أو `diff-or-commit`؛ يُراجع عند تغيير المنصة أو النموذج.

### 3.7 التجارب الفاشلة والدروس المستفادة (`failure`) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** توثيق المحاولات الفاشلة والأخطاء غير البديهية، أسبابها الجذرية، آثارها، وقاعدة الوقاية منها.
- **متى يُنشأ:** عند فشل فرضية معمارية، أو خطأ أمني، أو استنزاف وقت في عطل غير بديهي.
- **الحقول الإضافية المطلوبة:** `symptom`, `failed_attempt`, `root_cause`, `fix_applied`, `prevention_rule`.
- **العلاقات:** `caused_by`, `prevented_by`, `led_to_decision`.
- **التحقق والتحديث:** دليل `runtime-log` أو `test` أو `diff-or-commit`؛ يُراجع إذا تكرر نفس العطل (مؤشر أن قاعدة الوقاية لم تُسترجع أو لم تنجح).

### 3.8 القرارات الهندسية (`decision` / ADR) — `[Confirmed Decision]` / `[Recommended]`
- **التعريف والغرض:** سجل موحد لكل قرار مؤثر: المشكلة، السياق، البدائل، المفاضلات، المخاطر، والنتيجة الفعلية.
- **متى يُنشأ:** قبل تنفيذ قرار عالي الأثر/صعب التراجع/حساس أمنياً، أو عند استبدال قرار سابق.
- **الحقول الإضافية المطلوبة:** `decision_status` (`proposed` | `accepted` | `superseded` | `rejected`), `context`, `constraints[]`, `options_considered[]`, `chosen_option`, `rationale`, `trade_offs[]`, `risks_and_mitigations[]`, `verification_plan`, `observed_outcome`, `reversible` (`boolean`), `revisit_triggers[]`.
- **العلاقات:** `supersedes`, `constrains`, `triggered_by`.
- **التحقق والتحديث:** وجود بديلين على الأقل (أو تبرير واضح لعدم وجود بديل) + `revisit_triggers`؛ يُراجع عند تحقق شرط المراجعة أو فشل التحقق.

### 3.9 أسئلة المستخدم والفجوات التعليمية (`user-question`) — `[Recommended]`
- **التعريف والغرض:** نوع مستقل (أو فرعي من الدرجة الأولى تحت `learning`) يلتقط أسئلة المستخدم المتكررة، المصطلحات غير الدقيقة، أو النقاط التي طلب تبسيطها.
- **لماذا نوع مستقل؟** يمنع إغراق سجلات `engineering` بأسئلة خام، ويتيح تتبع دورة الفجوة (`open` → `explained` → `practiced` → `resolved`) وتخصيص الشرح.
- **معيار الالتقاط:** لا يُسجل كل سؤال عابر؛ يُسجل فقط إذا كشف عن فجوة مفاهيمية تؤثر على فهم المشروع أو تكرر أكثر من مرة.

### 3.10 تقييم الأنواع الإضافية (`Project Review` و`Central Concept`)
- **`Project Engineering Review` (`[Recommended]`):** وثيقة تقييم مجمعة (`reviews/*.json`) وليست نوع معرفة ذرياً؛ تصدر ملاحظات مدعومة بالأدلة وتولّد عند اللزوم سجلات `agent-workflow` أو `failure`.
- **`Central Generalized Concept` (`[Recommended]`):** هو **نطاق (`scope: "central"`)** وليس نوعاً تاسعاً؛ فأي سجل من الأنواع القابلة للتعميم يحتفظ ببنيته الأصلية مع إضافة `promotion_metadata` (`source_project`, `generalization_notes`, `approved_by`, `approved_at`).

---

## 4. العلاقات في خريطة المعرفة (`graph-edges.json`)

`[Recommended]` استبدال مصفوفة النصوص البسيطة `relationships: string[]` في v0.1 بنموذج حواف موجه ومصنف:
```json
{
  "id": "edge-001",
  "source": "proj-chess-mentor",
  "target": "eng-api-key-storage-001",
  "relation": "uses",
  "label_ar": "يطبق قاعدة حماية",
  "confidence": "verified"
}
```
العلاقات المعتمدة: `uses` | `decided_by` | `solves` | `caused_by` | `prevented_by` | `requires_prerequisite` | `promoted_to` | `alternative_to` | `supersedes` | `part_of` | `addresses_gap`.
