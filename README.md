# Q9 Technologies — الموقع الرسمي

**Technology. Innovation. Possibilities.**

مشروع متكامل للموقع الرسمي لشركة **Q9 Technologies**، مبني بهوية بصرية حديثة (Midnight Navy `#101722`، Electric Blue `#168BFF`، Ice White `#F5F7FA`، Silver Gray `#A7B3C2`) مع دعم كامل للعربية والإنجليزية (RTL/LTR)، الوضع الداكن والفاتح، نظام طلبات تصميم الأنظمة، قاعدة بيانات SQLite آمنة، ولوحة إدارة خاصة محمية بتسجيل الدخول.

## المكونات الرئيسية

- `backend/` — خادم **FastAPI** مع:
  - حفظ الطلبات والرسائل في قاعدة بيانات **SQLite** (وضع WAL + استعلامات مُعاملَة Parametrized).
  - لوحة إدارة محمية بجلسات **HttpOnly Cookie** وتجزئة كلمات المرور عبر **PBKDF2-SHA256**.
  - حماية ضد الرسائل المزعجة: حقل Honeypot خفي + رمز زمني موقّع (Signed Form Token) + تحديد معدل الطلبات (Rate Limiting).
  - رفع مرفقات آمن (تحقق من الامتداد والحجم حتى 10MB، تخزين خارج المسار العام، تحميل مصادق عليه للمدير فقط).
  - مسارات SEO (`robots.txt` و `sitemap.xml`).
- `frontend/` — واجهة أمامية سريعة بدون مكتبات ثقيلة:
  - `/` الرئيسية
  - `/services` الخدمات (8 خدمات متخصصة)
  - `/portfolio` الأعمال والمشاريع (يتضمن مشروع **TajLab** مع رابط مباشر `/portfolio/tajlab` قابل للمشاركة)
  - `/request` صفحة مستقلة لطلب تصميم نظام خاص مع التحقق وإنشاء رقم مرجعي
  - `/about` من نحن
  - `/contact` التواصل (تقرأ البيانات من `data/site_config.json`)
  - `/admin` لوحة الإدارة الخاصة
- `data/site_config.json` — ملف قابل للتعديل لإضافة البريد الإلكتروني وواتساب وروابط التواصل الاجتماعي دون تعديل الأكواد.
- `data/seed_projects.json` — لإضافة مشاريع جديدة مستقبلاً بسهولة.

## التشغيل المحلي

```bash
# 1. تثبيت المتطلبات
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. تعيين كلمة مرور المدير (اختياري للتطوير؛ في الإنتاج يجب تعيينها)
export Q9_ADMIN_USERNAME="admin"
export Q9_ADMIN_PASSWORD="YourStrongPasswordHere!"

# 3. تشغيل الخادم
uvicorn backend.main:app --reload --port 8000
```

ثم افتح:
- الموقع العام: `http://localhost:8000`
- لوحة الإدارة: `http://localhost:8000/admin`

## تشغيل الاختبارات

```bash
python3 -m unittest tests/test_api.py -v
```

## تعديل بيانات التواصل أو إضافة مشروع جديد

1. **بيانات التواصل**: عدّل ملف `data/site_config.json` وأضف `email` أو `whatsapp` أو روابط `socials`. أي حقل فارغ يُخفى تلقائياً دون عرض بيانات وهمية.
2. **إضافة مشروع جديد**: أضف عنصراً جديداً إلى `data/seed_projects.json` ثم أعد تشغيل الخادم (أو أدخله في جدول `projects` بقاعدة البيانات).

## النشر (Production)

- باستخدام **Docker**:
  ```bash
  docker build -t q9-technologies .
  docker run -d -p 8000:8000 \
    -e Q9_SITE_URL="https://your-domain.com" \
    -e Q9_COOKIE_SECURE="true" \
    -e Q9_ADMIN_USERNAME="admin" \
    -e Q9_ADMIN_PASSWORD="StrongUniquePassword" \
    -e Q9_FORM_SECRET="$(openssl rand -hex 32)" \
    -v q9_data:/app/data \
    -v q9_uploads:/app/uploads \
    q9-technologies
  ```
- ضع الخادم خلف Nginx أو Caddy أو Cloudflare لتفعيل شهادة SSL (HTTPS).
- احتفظ بنسخ احتياطية دورية من `data/q9.db` ومجلد `uploads/`.
