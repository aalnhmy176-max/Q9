"""PythonAnywhere WSGI entrypoint for Q9 Technologies.
Loads .env BEFORE importing main/security so admin credentials are always ready.
"""
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

os.chdir(str(BASE_DIR))

# Ensure .env is loaded before importing config / security / main
import config
config.load_dotenv_file(BASE_DIR / ".env")

from a2wsgi import ASGIMiddleware
from main import app as asgi_app

application = ASGIMiddleware(asgi_app)
