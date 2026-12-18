# توليد الموقع (`Site Generation`)

- **الأمر:** `python scripts/les.py build-site --home "<LEARNING_HOME>" --out "<SITE_OUT>"`
- **بوابة الأمان والتحقق:** يرفض `build-site` التنفيذ إذا فشل `validate` أو `scan-secrets` (كود خروج 3 أو 4).
- **عملية البناء:**
  1. نسخ قوالب `assets/site-template/` (الصفحات التسع + `app.css` + `tokens.css` + `fonts.css` + `fonts/` + `vendor/d3.min.js` + `js/`) إلى مجلد مؤقت على نفس نظام الملفات.
  2. اشتقاق حزمة البيانات الحقيقية من سجلات `projects/`, `central-library/`, `learning-progress/` فقط (بترتيب حتمي حسب `joinedAt` ثم `slug`، وبلا أي بيانات اصطناعية).
  3. فحص كل الروابط (`link`, `url`) لرفض `javascript:`, `data:`, `vbscript:`.
  4. كتابة `assets/data/encyclopedia-data.js` ذريًا واستبدال المخرج النهائي بأمان.
- **خصائص المخرج:**
  - يعمل عبر `file://` بلا خادم أو إنترنت.
  - CSP تمنع الاتصالات الخارجية (`connect-src 'none'`).
  - عند وجود 20+ مشروعًا، يحافظ على القفز السريع وتجميع القائمة دون تعقيد غير مبرر؛ وعند التوسع المستقبلي لمئات المشاريع يمكن تقسيم بيانات كل مشروع إلى ملف JS مستقل دون تغيير واجهة القوالب.
