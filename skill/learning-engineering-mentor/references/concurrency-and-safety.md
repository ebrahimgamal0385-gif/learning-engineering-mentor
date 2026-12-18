# التزامن والأمان (`Concurrency & Safety`)

## 1. الأقفال (`Workspace Lock`)
- كل عملية كتابة (إنشاء/تحديث/فهرسة/بناء) تحصل على قفل ذري داخل `system/.locks/` باستخدام `os.open(..., os.O_CREAT | os.O_EXCL | os.O_WRONLY)`.
- يحمل ملف القفل `pid` والوقت `created_at`.
- إذا انتهت مهلة الانتظار (`lock_timeout_seconds`)، تفشل العملية بكود خروج `5`.
- **استرجاع الأقفال الميتة:** إذا تجاوز عمر القفل `stale_lock_seconds` (أو كان الـ`pid` غير حي على النظام المحلي)، يُزال القفل الميت بأمان وتُستأنف العملية.

## 2. التزامن التفاؤلي (`Optimistic Concurrency`)
- كل سجل يحمل `revision` (عدد صحيح) و`updated_at`.
- عند التحديث، إذا تغيّر `revision` أو `updated_at` على القرص منذ القراءة:
  - لا يُكتب فوق التعديل الأحدث صمتًا.
  - تُحفظ النسخة المتعارضة في `inbox/needs-review/conflicts/<id>.<timestamp>.conflict.json`.
  - تُعيد الأداة تقرير تعارض واضح بكود خروج `5`.

## 3. الكتابة الذرية واحتواء المسارات
- كل كتابة تتم في ملف مؤقت داخل **نفس المجلد** + `flush()` + `os.fsync()` + `os.replace()`.
- الفهارس (`catalog.json`, `search-index.json`) تُنسخ إلى `.bak` قبل الاستبدال.
- كل مسار يُتحقق من بقائه داخل `learning_home` عبر `Path.resolve().is_relative_to(home_resolved)`.

## 4. ماسح الأسرار (`scan-secrets`)
- يمنع قراءة `.env` و`*.key` و`*.pem` كمصادر معرفة.
- يكشف أنماط: مفاتيح AWS (`AKIA...`)، OpenAI (`sk-...`)، GitHub (`ghp_...`, `github_pat_...`)، Google (`AIza...`)، JWT (`eyJ...`)، Private Keys (`-----BEGIN ... PRIVATE KEY-----`)، DB URIs بكلمة سر، إيميلات، وأرقام هواتف.
- التنقيح الاختياري يستبدلها بـ `[REDACTED:<TYPE>]`.
