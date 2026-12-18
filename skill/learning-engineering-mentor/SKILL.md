---
name: learning-engineering-mentor
description: Universal Learning Engineering Skill for capturing, validating, retrieving, teaching, and publishing project engineering knowledge into a local offline encyclopedia.
---

# Learning Engineering Mentor

مهارة عامة يستدعيها الـ **Agent** أثناء العمل في أي مشروع لتحويل الخبرة الهندسية إلى **معرفة منظمة + دروس واضحة + خريطة علاقات + سجل تعلّم صادق + موسوعة محلية ثابتة** تعمل عبر `file://` دون خادم أو إنترنت.

> **ثوابت غير قابلة للتفاوض:**
> - **الموقع لا يكتب في JSON:** كل قراءة/كتابة/توليد تمر عبر أداة `scripts/les.py` فقط.
> - **لا مراقبة خلفية:** المهارة تعمل عند استدعاء الـ Agent أو نقطة تفتيش صريحة، لا كمراقب دائم في الخلفية.
> - **صدق الإتقان:** تنفيذ الوكيل أو فتح الدرس أو التمرير **لا يساوي** `demonstrated`؛ الإثبات يتطلب دليلًا مستقلًا من المستخدم.
> - **فصل القرار عن الثقة:** قبول القرار (`accepted`) لا يرفع `confidence` إلى `verified` دون دليل تحقق فعلي.
> - **مصدر واحد لحالة التعلّم:** `learning-progress.json` فقط؛ لا يُخزّن `learningStatus` داخل الدرس أو المفهوم.
> - **الصياغة:** عربية مصرية طبيعية ومفيدة مع إبقاء المصطلحات التقنية بالإنجليزية (مثل `Web Worker`, `os.replace`, `JSON Schema`).

---

## الأوضاع التشغيلية (11 Mode)

1. **Initialize:** تهيئة `Learning Home` عبر `les.py init-home` ومشروع جديد عبر `les.py init-project`.
2. **Discover:** استرجاع السياق القائم قبل البدء عبر `les.py retrieve --query ... --project ...`.
3. **Capture:** تمرير الخبرة على **بوابة الالتقاط** (`references/capture-rules.md`)؛ إنشاء مسودة عبر `les.py new` ثم `les.py validate`. انتبه أيضًا **لإشارات المستخدم** (تكرار السؤال، تصحيح تعريف، طلب شرح أبسط، عدم فهم سبب تقنية) واقترح `learning-question` أو درسًا مناسبًا عند وجود فجوة متكررة أو مؤثرة.
4. **Explain:** تدريس المفهوم أو الدرس بالعامية المصرية المهذبة + المصطلح الإنجليزي + مخطط وتدرج (سريع/عملي/تعمق)، مع سؤال تأمل دون احتساب القراءة إتقانًا. عند رصد إشارات صعوبة قراءة كود أو طلب الفرق بين حلين، وجّه الشرح للفجوة الفعلية.
5. **Decision gate (قبل التنفيذ):** عرض القرارات عالية المخاطر أو صعبة التراجع على المستخدم قبل تنفيذها (السياق، الخيارات، المزايا/العيوب، التوصية، الأثر/المخاطر، قابلية التراجع، التحقق) وفق `references/decision-gate.md`. يبدأ السجل `status: "proposed"` ولا يصبح `accepted` إلا بعد الموافقة.
6. **Decision review (بعدي):** توثيق/مراجعة ADR بحالة (`proposed|accepted|deprecated|superseded`) مستقلة عن `confidence` (`references/evidence-and-confidence.md`).
7. **Health review:** فحص صحة السجلات والملفات والفهارس عبر `les.py validate` و`les.py scan-secrets` و`les.py doctor`، وتوثيق الملاحظات المهيكلة (`findings[]`: مشكلة، موقع، دليل، أثر، أولوية، توصية، تحقق).
8. **Promote:** ترقية معرفة من مشروع إلى `central-library/` كمرشح (`needs-review`). **لا اعتماد تلقائي:** يتطلب `reviewStatus: "approved"` دليلًا غير فارغ في `evidence[]` ومشروع مصدر موجودًا وتوثيق موافقة بشرية (`approvedBy`, `approvedAt`) لا يملأها الـ Agent من عنده.
9. **Retrieve:** استرجاع Top-K (`K=10`) عبر `les.py retrieve` من الفهارس الخفيفة دون إرسال المكتبة كاملة للـ context.
10. **Milestone review:** توثيق مراجعة مشروع (`project-review`) مهيكلة بـ`findings[]` والأبعاد المغطاة (`references/project-lifecycle.md`).
11. **Pause:** حفظ تسليم مختصر (`handover`) في `project.json` **مع** إنشاء تقرير إغلاق/توقف شامل (`project-closure`) يوثق الهدف وما نُفذ والتقنيات والقرارات والمشكلات والدروس والمتابعات.
12. **Complete:** إغلاق المشروع بحالة `completed` مع مراجعة نهائية وتقرير إغلاق شامل (`project-closure`) وبناء الموقع.

---

## سير العمل القياسي للأدوات (`scripts/les.py`)

جميع الأوامر تعمل بـ **Python 3.10+ (stdlib فقط)**، بكتابة ذرية، وقفل تزامن، وتحقّق من احتواء المسارات، ودعم `--json`:

```bash
python scripts/les.py init-home --home "<LEARNING_HOME>"
python scripts/les.py init-project --home "<LEARNING_HOME>" --slug my-app --name "My App"
python scripts/les.py new --home "<LEARNING_HOME>" --type lesson --project my-app --key auth-flow --title "تدفق المصادقة"
# بعد تحرير المسودة أو تعديل سجل قائم:
python scripts/les.py save --home "<LEARNING_HOME>" --file "<RECORD.json>" --json
python scripts/les.py promote --home "<LEARNING_HOME>" --file "<LEARNING_HOME>/inbox/needs-review/drafts/lesson_my-app_auth-flow.json" --json
python scripts/les.py validate --home "<LEARNING_HOME>"
python scripts/les.py scan-secrets --home "<LEARNING_HOME>"
python scripts/les.py retrieve --home "<LEARNING_HOME>" --query "auth" --project my-app --top-k 10
python scripts/les.py index --home "<LEARNING_HOME>"
python scripts/les.py build-site --home "<LEARNING_HOME>" --out "<SITE_OUT>"
python scripts/les.py backup --home "<LEARNING_HOME>" --out "<BACKUP.zip>"
python scripts/les.py restore --backup "<BACKUP.zip>" --home "<NEW_HOME>"
python scripts/les.py doctor --home "<LEARNING_HOME>"
```

- `new` يدعم الأنواع: `lesson`, `concept`, `decision`, `project-note`, `project-review`, `project-closure`, `experiment`, `learning-question`, `agent-workflow`, `central`, `learning-progress`، وينشئ مسودة في `inbox/needs-review/drafts/`؛ معامل `--key` يقبل `[a-z0-9-]+` فقط **بدون بادئة** (مثل `rl-01` أو `auth-flow` لا `lp:rl-01`، لأن القالب يضيف البادئة تلقائيًا). ومع `--commit` يرفض الكتابة فوق ملف موجود إلا مع `--force` و`--expected-revision`. ملاحظة: `central` مع `--commit` يكتب مباشرة إلى `central-library/items/central_<key>.json` ويتطلب `--project` (لمصدر المشروع)؛ أما `learning-progress` فلا يقبل `--commit` (أنشئ مسودة ثم `promote` أو استخدم `save --file`).
- **استخدم `promote` للمسودات و`save` للسجلات القائمة:** `promote` يرقّي مسودة صالحة (بما فيها `learning-progress`) من `inbox/needs-review/drafts/` إلى مسارها الأساسي ويحذف المسودة بعد النجاح، بينما `save` يحدّث أو يحفظ سجلًا قائمًا بفحص `revision` الإجباري (دون حذف ملفات `drafts/`).
- `validate` يفحص السجلات الأساسية **ويفحص أيضًا** مسودات `inbox/needs-review/drafts/` والتعارضات في `conflicts/` ويعرض أخطاءها وتحذيراتها بوضوح.
- **ترميز النص (UTF-8):** يرفض `validate` و`save` أي سلسلة بها **4 علامات استفهام ASCII متتالية أو أكثر** (`????`) أو حرف الاستبدال `U+FFFD` (`�`) في السجلات أو المسودات أو بيانات المشروع، لأنها علامة على تلف الترميز لا نص عربي حقيقي. عند الكتابة: احفظ الملف بـUTF-8 حقيقي عبر `les.py save`، واقرأ السجل بعد الحفظ للتأكد من ظهور الحروف العربية. علامة `?` أو `??` المفردة في التدوين الشطرنجي مسموحة.
- `doctor` بدون `--home` يفحص سلامة الحزمة نفسها؛ ومع `--home` يتطلب مجلدًا مهيأً مسبقًا بـ`init-home`.
- `init-home` و`build-site --out` يرفضان جذور الأقراص ومجلد المستخدم الرئيسي ومجلدات نظام Windows، ويلزمان بمسار مخصص (مثل `%USERPROFILE%\LearningEngineeringHome`).
- إذا فشل `validate` أو `scan-secrets` يرفض `build-site` التوليد ويعيد كود خروج غير صفري.
- عند التزامن بين وكيلين، يكتشف التزامن التفاؤلي التعارض ويحفظ النسخة المتعارضة في `inbox/needs-review/conflicts/` دون الكتابة الصامتة فوق عمل الآخر.

---

## المراجع والملفات داخل الحزمة

- الهيكل الموحد: `references/storage-layout.md`
- المخططات والقواعد: `references/knowledge-schema.md` و`schemas/*.schema.json`
- بوابة الالتقاط: `references/capture-rules.md`
- الأدلة والثقة والإتقان: `references/evidence-and-confidence.md`
- بوابة القرار قبل التنفيذ: `references/decision-gate.md`
- دورة حياة المشروع: `references/project-lifecycle.md`
- التزامن والأمان: `references/concurrency-and-safety.md`
- توليد الموقع: `references/site-generation.md`
- التوافق مع المنصات: `references/platform-adapters.md`
- القوالب: `templates/*.json`
