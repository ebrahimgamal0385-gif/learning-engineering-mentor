# دورة حياة المشروع (`Project Lifecycle`)

1. **Initialize (`active`):** تشغيل `les.py init-project --slug <slug> --name "<name>"` لإنشاء `project.json` ومجلدات `lessons/`, `concepts/`, `decisions/`, `notes/` و`graph-edges.json`.
2. **Discover:** قبل إضافة أي درس أو قرار، نفّذ `les.py retrieve --query ... --project <slug>` لتفادي التكرار.
3. **Decision gate (قبل التنفيذ):** عرض القرارات عالية المخاطر أو صعبة التراجع على المستخدم قبل تنفيذها (`references/decision-gate.md`)، وبدء السجل بحالة `proposed`.
4. **Capture & Explain:** التقط الدروس والقرارات والمفاهيم والتجارب وإشارات المستخدم بالعامية المصرية المهذبة + المصطلح الإنجليزي.
5. **Milestone / Health review:** أنشئ سجل `project-review` مهيكل بـ`findings[]` (كل ملاحظة تحتوي: `problem`, `location`, `evidence`, `impact`, `priority`, `recommendation`, `verification` واختياريًا `dimension`) مع تغطية الأبعاد المناسبة:

| البعد (`dimension`) | المعنى |
|---|---|
| `organization` | تنظيم الملفات والوحدات |
| `architecture` | البنية المعمارية وفصل المسؤوليات |
| `tech-debt` | الديون التقنية |
| `tests` | تغطية وجودة الاختبارات |
| `docs` | التوثيق والتعليقات |
| `security` | الأمان والأسرار والصلاحيات |
| `performance` | الأداء والاستهلاك |
| `change-management` | إدارة التغيير والترحيل |
| `ai-code-review` | جودة الكود المولّد بالوكلاء |
| `agent-workflow` | كفاءة وضوابط سير عمل الـ Agent |
| `risks` | المخاطر التشغيلية والاعتماديات |

6. **Pause:** عند إيقاف المشروع مؤقتًا، غيّر `status` إلى `"paused"`، أضف `handover` المختصر، وأنشئ تقرير إغلاق/توقف شامل (`les.py new --type project-closure ...`).
7. **Complete:** عند الاكتمال، غيّر `status` إلى `"completed"`، أنشئ تقرير إغلاق شامل (`project-closure`)، راجع `inbox/needs-review/`، ثم شغّل `les.py validate` و`les.py build-site`.
8. **Promote (Central Library Governance):** ترقية معرفة عامة إلى `central-library/items/` بحالة `reviewStatus: "needs-review"`. **لا اعتماد تلقائي:** يتطلب `reviewStatus: "approved"` وجود `evidence[]` غير فارغة، و`confidence` ليست `missing`/`proposed`، ووجود `sourceProject` في `projects/`، وتوثيق موافقة المستخدم (`approvedBy`, `approvedAt`) دون أن يملأها الـ Agent من تلقاء نفسه.
9. **Backup, Restore & Migration:** لنقل `Learning Home` إلى مسار جديد بأمان:
   - `les.py backup --home "<OLD_HOME>" --out "<BACKUP.zip>"`
   - `les.py restore --backup "<BACKUP.zip>" --home "<NEW_HOME>"`
   - `les.py validate --home "<NEW_HOME>"` ثم `les.py build-site --home "<NEW_HOME>"`
   (جميع الروابط الداخلية داخل الموقع والسجلات نسبية لضمان عملها بعد النقل).
