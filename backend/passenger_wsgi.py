"""WSGI entry point for cPanel "Setup Python App" (Passenger).

cPanel loads the callable named `application` from this file. FastAPI is an
ASGI app, so a2wsgi adapts it to the WSGI interface Passenger expects.

When the Python app is mounted at /api, Passenger puts that mount point in
SCRIPT_NAME and strips it from PATH_INFO. The FastAPI routes already include
/api, so restore the prefix before handing the request to a2wsgi. Without
this, every API route 404s under a cPanel sub-path mount.
"""

import os
import sys

APP_ROOT = os.path.dirname(os.path.abspath(__file__))
if APP_ROOT not in sys.path:
    sys.path.insert(0, APP_ROOT)
os.chdir(APP_ROOT)  # so settings can read .env from the application root

from a2wsgi import ASGIMiddleware  # noqa: E402
from app.main import app  # noqa: E402

API_PREFIX = os.environ.get("APP_ROOT_PATH", "").rstrip("/")


class ApiPrefixMiddleware:
    def __init__(self, wsgi_app, prefix: str):
        self.wsgi_app = wsgi_app
        self.prefix = prefix

    def __call__(self, environ, start_response):
        # APP_ROOT_PATH may be unset under cPanel's Passenger/LiteSpeed; the
        # mount point the server stripped into SCRIPT_NAME is authoritative.
        prefix = self.prefix or environ.get("SCRIPT_NAME", "").rstrip("/")
        path = environ.get("PATH_INFO", "")
        if prefix and path != prefix and not path.startswith(prefix + "/"):
            environ = dict(environ)
            environ["SCRIPT_NAME"] = ""
            environ["PATH_INFO"] = prefix + path
        return self.wsgi_app(environ, start_response)


application = ApiPrefixMiddleware(ASGIMiddleware(app, wait_time=10), API_PREFIX)
