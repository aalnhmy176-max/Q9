import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

# تحميل متغيرات .env إن وُجدت على السيرفر
env_path = BASE_DIR / ".env"
if env_path.exists():
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

from a2wsgi import ASGIMiddleware
import database
import main

# تهيئة قاعدة البيانات SQLite في أول تشغيل
database.init_db()

application = ASGIMiddleware(main.app)
