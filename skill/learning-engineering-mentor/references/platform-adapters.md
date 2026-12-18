# التوافق مع المنصات (`Platform Adapters` — إرشاد فقط)

> **حد المرحلة 0.4 / 0.4.1:** هذا الملف إرشادي يوضح مسارات التثبيت الفعلية وكيف تحمّل المنصات حزمة `skill/learning-engineering-mentor/` في المرحلة 0.5، دون تنفيذ أي تثبيت أو تعديل إعدادات الآن.

## 1. مسارات التثبيت الفعلية على Windows (للمرحلة 0.5)
انسخ مجلد `skill/learning-engineering-mentor/` كاملًا (وليس `SKILL.md` وحده) إلى مسار الاكتشاف المناسب، مع تجنب تكرار النسخ بنفس الاسم:

- **المسار المشترك المقترح:**
  - `%USERPROFILE%\.agents\skills\learning-engineering-mentor`
- **Antigravity:**
  - عام: `%USERPROFILE%\.agents\skills\learning-engineering-mentor` أو `%USERPROFILE%\.gemini\config\skills\learning-engineering-mentor`
  - خاص بمشروع: `<REPO>\.agents\skills\learning-engineering-mentor`
- **OpenCode:**
  - `%USERPROFILE%\.agents\skills\learning-engineering-mentor` أو `%USERPROFILE%\.config\opencode\skills\learning-engineering-mentor` (يُفضَّل مسار OpenCode الأصلي إذا واجهت مشكلة اكتشاف على Windows).
- **DeepSeek Harness:**
  - يكتشف المهارات عبر مزود `filesystem skills` من جذور المشروع والمستخدم والجذور المخصصة؛ يجب التحقق من تفعيل المزود ومسار المهارات في النسخة المثبتة قبل الاعتماد.

## 2. واجهة التشغيل القياسية (`les.py`)
- يقرأ الوكيل `SKILL.md` كتعليمات تشغيل.
- يستدعي: `python <SKILL_DIR>/scripts/les.py <subcommand> --home "<LEARNING_HOME>" --json`
- أكواد الخروج المعتمدة:
  - `0`: نجاح
  - `2`: خطأ استخدام / مسار غير صالح / ملف غير موجود
  - `3`: فشل تحقق من المخطط أو الأدلة أو تاريخ التعلّم أو الروابط
  - `4`: فشل أمان (أسرار/PII، ملف محظور، محاولة خروج عن المسار، أو مسار نظام/جذر/مستخدم رئيسي)
  - `5`: تعارض تزامن تفاؤلي أو مهلة قفل
- **الاعتماديات:** Python 3.10+ stdlib فقط، بلا حزم `pip` أو شبكة أو `shell=True`.
