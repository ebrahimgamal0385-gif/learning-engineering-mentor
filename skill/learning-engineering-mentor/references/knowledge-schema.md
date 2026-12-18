# عقد المخططات والتوافق (`Knowledge Schema`)

جميع السجلات تحمل `schema_version` (حاليًا `"0.4.0"`) وتطابق الملفات الموثقة في `schemas/`:

- `project.schema.json`
- `lesson.schema.json` (يمنع تخزين `learningStatus`)
- `concept.schema.json` (يمنع تخزين `learningStatus`)
- `decision.schema.json` (يفصل `status` عن `confidence`)
- `project-note.schema.json` (`problem_solution | experiment | review | learning_question | closure | agent_workflow`)
- `central-library-item.schema.json` (يضم `approvedBy`, `approvedAt` عند الاعتماد)
- `learning-progress.schema.json` (يضم عقد `history[]` المتسق مع الحالة والتواريخ)
- `graph-edges.schema.json`
- `config.schema.json`

## خريطة أنواع المعرفة (PDF ↔ السجلات)
| نوع المعرفة المرجعي | التمثيل في السجلات |
|---|---|
| **Technical** | `concept` (مع `id: tech:*` أو `concept:*`) |
| **Engineering** | `decision` + `concept` |
| **Practical** | `lesson` + `problem_solution` + `experiment` |
| **Project** | `project.json` + السجلات المرتبطة بالمشروع |
| **Learning** | `learning-progress` + `learning_question` |
| **Agent Workflow** | `agent_workflow` (`aw:<slug>:<key>`) |
| **Failure & Lessons** | `experiment` (`exp:<slug>:<key>`) |
| **Decision & Architecture** | `decision` (`adr:<slug>:<key>`) |
| **User Question** | `learning_question` (`lq:<slug>:<key>`) |

## خطة الترقية والتوافق
- أي تغيير غير متوافق مستقبلاً يرفع رقم النسخة الصغرى (`0.5.0`) مع دالة ترحيل حتمية في `les.py` تحفظ نسخة احتياطية قبل التحديث.
- المعرفات المستقرة: `proj:<slug>`, `lesson:<slug>:<key>`, `concept:<key>`, `tech:<key>`, `adr:<slug>:<n>`, `ps|exp|rev|lq|clo|aw:<slug>:<key>`, `central:<key>`, `lp:<key>`.
