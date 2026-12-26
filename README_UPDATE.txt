# Q9 Technologies — Updated Package (Admin Login Fix)

## ما تم تحديثه وإصلاحه
1. `security.py`: حل مشكلة تجميد `_ACTIVE_ADMIN_HASH` وقت الاستيراد، وتنظيف المسافات وعلامات التنصيص من `Q9_ADMIN_PASSWORD_HASH` و`Q9_ADMIN_USERNAME`.
2. `main.py`:
   - دعم `/admin` و`/admin/` معاً (لمنع التحويل للرئيسية بسبب `/` في النهاية).
   - ضبط `secure` لكوكي الجلسة `q9_admin_session` بناءً على بروتوكول الطلب الفعلي (`https`).
   - إظهار رسالة واضحة (503) إذا لم تكن كلمة مرور الأدمن مضبوطة في `.env`.
3. `config.py`: إضافة قارئ `.env` تلقائي باستخدام مكتبات بايثون القياسية فقط.
4. `Wsgi.py`: تحميل `.env` قبل استيراد `main` و`security` وتجهيز `application` عبر `a2wsgi`.
5. `set_admin_password.py`: سكربت لتعيين أو إعادة تعيين اسم المستخدم وكلمة المرور داخل `.env` بأمان.
6. `admin.html` و`admin.js`: واجهة لوحة تحكم متكاملة ومتوافقة مع `main.py` و`style.css`.
7. `.env.example`: قالب جاهز لمتغيرات البيئة.

## ملاحظة مهمة قبل الرفع
احتفظ بالملفات غير المرفقة في المحادثة الموجودة لديك مسبقاً على السيرفر:
- `app.js`
- `i18n.js`
- قاعدة البيانات `q9.db`
- ملف `.env` (أو أنشئه مباشرة بالسكربت أدناه)

## خطوات التفعيل على PythonAnywhere
1. ارفع الملفات وفك الضغط داخل مجلد مشروعك.
2. افتح **Bash console** في PythonAnywhere، وانتقل لمجلد المشروع، ثم شغّل:
   ```bash
   python3 set_admin_password.py
   ```
   أدخل اسم المستخدم وكلمة المرور الجديدة.
3. اذهب إلى تبويب **Web** واضغط **Reload**.
4. افتح `https://q9.pythonanywhere.com/admin` وسجّل الدخول.
