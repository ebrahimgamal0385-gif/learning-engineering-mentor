# دليل البدء السريع (`QUICKSTART_AR`)

> **الحزمة:** [`skill/learning-engineering-mentor/`](../skill/learning-engineering-mentor/) — 63 ملفًا.
> **المتطلب الوحيد للتشغيل:** Python 3.10+ (المكتبة القياسية فقط — بدون إنترنت أو حزم `pip`).

استبدل `<LEARNING_HOME>` بمسار مخصص (مثل `%USERPROFILE%\LearningHome` أو `E:\LearningHome`)؛ ترفض الأداة جذور الأقراص ومجلد المستخدم الرئيسي ومجلدات النظام.

## 1. فحص جاهزية الحزمة

```bash
python skill/learning-engineering-mentor/scripts/les.py doctor --json
```

## 2. تهيئة `Learning Home` ومشروع جديد

```bash
python skill/learning-engineering-mentor/scripts/les.py init-home --home "<LEARNING_HOME>"
python skill/learning-engineering-mentor/scripts/les.py init-project --home "<LEARNING_HOME>" --slug my-service --name "My Service" --domains "architecture,data"
```

## 3. إنشاء مسودة، تعديلها، ثم حفظها أو ترقيتها

```bash
# 1) إنشاء مسودة في inbox/needs-review/drafts/
python skill/learning-engineering-mentor/scripts/les.py new --home "<LEARNING_HOME>" --type lesson --project my-service --key caching-basics --title "أساسيات الكاش"

# 2) بعد إكمال المحتوى والأدلة، ترقية المسودة إلى مسارها الأساسي:
python skill/learning-engineering-mentor/scripts/les.py promote --home "<LEARNING_HOME>" --file "<LEARNING_HOME>/inbox/needs-review/drafts/lesson_my-service_caching-basics.json" --json

# أو حفظ/تحديث سجل قائم مع التحقق من revision (التزامن التفاؤلي):
python skill/learning-engineering-mentor/scripts/les.py save --home "<LEARNING_HOME>" --file "<RECORD.json>" --expected-revision 1 --json

# 3) التحقق الشامل وفحص الأسرار (يشمل فحص المسودات والتعارضات):
python skill/learning-engineering-mentor/scripts/les.py validate --home "<LEARNING_HOME>" --json
python skill/learning-engineering-mentor/scripts/les.py scan-secrets --home "<LEARNING_HOME>" --json
```

- `promote` للمسودات (يرقيها ثم يحذف المسودة بعد النجاح)، و`save` للسجلات القائمة.
- `new --key` يقبل `[a-z0-9-]+` فقط بدون بادئة (`lp:`/`adr:`).
- مع `--commit`: `central` يتطلب `--project` ويكتب إلى `central-library/items/central_<key>.json`؛ و`learning-progress` يرفض `--commit` برسالة واضحة (استخدم مسودة + `promote` أو `save --file`).

## 4. الاسترجاع وبناء الموقع الثابت

```bash
python skill/learning-engineering-mentor/scripts/les.py retrieve --home "<LEARNING_HOME>" --query "caching" --project my-service --top-k 10 --json
python skill/learning-engineering-mentor/scripts/les.py index --home "<LEARNING_HOME>"
python skill/learning-engineering-mentor/scripts/les.py build-site --home "<LEARNING_HOME>" --out "<LEARNING_HOME>/site" --json
```

افتح `<LEARNING_HOME>/site/index.html` مباشرة في المتصفح عبر `file://` دون خادم أو إنترنت.

## 5. النسخ الاحتياطي والاستعادة

```bash
python skill/learning-engineering-mentor/scripts/les.py backup --home "<LEARNING_HOME>" --out "<BACKUP.zip>" --json
python skill/learning-engineering-mentor/scripts/les.py restore --backup "<BACKUP.zip>" --home "<NEW_HOME>" --json
```

## 6. قواعد أساسية

- التعديل على السجلات يتم عبر الـ Agent و`les.py` فقط؛ الموقع للعرض والاستكشاف فقط.
- لا تحرير يدوي للفهارس (`system/indexes/*`) أو للموقع المولّد (`site/`).
- `verified` يتطلب دليلًا قويًا، و`demonstrated` يتطلب دليل مستخدم مستقلًا، و`learning-progress.json` هو المصدر الوحيد لحالة التعلّم.
- راجع [`SKILL.md`](../skill/learning-engineering-mentor/SKILL.md) لكل الأوضاع والمراجع.
