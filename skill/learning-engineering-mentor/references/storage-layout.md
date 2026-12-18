# هيكل التخزين الموحّد (`Learning Home`)

هذا المستند هو المرجع الحاكم لهيكل `Learning Home` في المرحلة 0.4 وما بعدها، ويلزم جميع أوامر `scripts/les.py` والمولد:

```text
<LEARNING_HOME>/
├── system/
│   ├── config.json                  ← إعدادات النظام والمجالات وقيم الأقفال
│   ├── .locks/                      ← ملفات الأقفال المؤقتة للتزامن
│   └── indexes/
│       ├── catalog.json             ← فهرس خفيف للاسترجاع السريع (Top-K)
│       ├── catalog.json.bak         ← نسخة احتياطية قبل كل استبدال ذري
│       └── search-index.json        ← فهرس البحث المشتق
├── projects/
│   └── <project-slug>/
│       ├── project.json             ← سجل المشروع (مطابق لـ project.schema.json)
│       ├── lessons/                 ← ملفات الدروس (lesson:<slug>:<key>.json)
│       ├── concepts/                ← ملفات المفاهيم والتقنيات
│       ├── decisions/               ← قرارات ADR
│       ├── notes/                   ← problem_solution | experiment | review | learning_question
│       └── graph-edges.json         ← خريطة معرفة المشروع
├── central-library/
│   ├── items/                       ← عناصر المكتبة المركزية (approved | needs-review)
│   └── concept-map.json             ← خريطة المفاهيم العابرة للمشاريع
├── learning-progress/
│   └── learning-progress.json       ← مصدر الحقيقة الوحيد لحالة التعلّم وتاريخه
├── inbox/
│   └── needs-review/
│       ├── drafts/                  ← مسودات السجلات غير المكتملة أو التي تحتاج مراجعة
│       └── conflicts/               ← نسخ السجلات المتعارضة عند التزامن التفاؤلي
└── site/                            ← المخرج الثابت المولّد عبر `les.py build-site`
```

## قواعد صارمة
1. **احتواء المسارات:** كل مسار يُفحص عبر `.resolve()` للتحقق من بقائه داخل `<LEARNING_HOME>`.
2. **لا تحرير يدوي للفهارس:** `system/indexes/*` و`site/` مخرجات مشتقة قابلة لإعادة البناء حتميًا.
3. **مسودات `inbox/needs-review/`:** لا تدخل في البناء النهائي المعتمد كعناصر مكتملة، وتُفحص دوريًا في وضع `Health review`.
