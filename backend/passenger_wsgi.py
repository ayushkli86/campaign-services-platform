"""WSGI entry point for cPanel Passenger / LiteSpeed.

FastAPI is ASGI-native. LiteSpeed's LSAPI worker in this hosting environment
does not complete requests through a2wsgi, so this small adapter runs one ASGI
request per worker thread and streams response chunks back to WSGI. The bounded
queue applies back-pressure for file downloads instead of buffering whole files
in memory.
"""

from __future__ import annotations

import asyncio
import os
import queue
import sys
import threading
from http import HTTPStatus
from typing import Any, Callable

APP_ROOT = os.path.dirname(os.path.abspath(__file__))
if APP_ROOT not in sys.path:
    sys.path.insert(0, APP_ROOT)
os.chdir(APP_ROOT)  # Settings loads the production .env from this directory.

from app.main import app  # noqa: E402

_END = object()
_QUEUE_SIZE = 8
_BODY_CHUNK_SIZE = 64 * 1024


def create_wsgi_application(asgi_app: Callable[..., Any], api_prefix: str = ""):
    """Adapt an ASGI HTTP app to WSGI without buffering response bodies.

    Passenger strips the mounted URI from PATH_INFO and exposes it as
    SCRIPT_NAME. The FastAPI routes include /api, so restore that prefix before
    constructing the ASGI scope.
    """

    prefix_from_config = api_prefix.rstrip("/")

    def wsgi_application(environ, start_response):
        path = environ.get("PATH_INFO", "/") or "/"
        prefix = prefix_from_config or environ.get("SCRIPT_NAME", "").rstrip("/")
        if prefix and path != prefix and not path.startswith(prefix + "/"):
            path = prefix + (path if path.startswith("/") else "/" + path)

        raw_length = environ.get("CONTENT_LENGTH", "")
        try:
            remaining = max(0, int(raw_length)) if raw_length else 0
        except (TypeError, ValueError):
            remaining = 0
        input_stream = environ.get("wsgi.input")
        read_until_eof = not raw_length and bool(environ.get("wsgi.input_terminated"))
        empty_request_sent = False

        headers = []
        for key, value in environ.items():
            if key.startswith("HTTP_"):
                name = key[5:].lower().replace("_", "-").encode("ascii")
                headers.append((name, str(value).encode("latin-1")))
        if environ.get("CONTENT_TYPE"):
            headers.append((b"content-type", environ["CONTENT_TYPE"].encode("latin-1")))
        if raw_length:
            headers.append((b"content-length", raw_length.encode("ascii")))

        protocol = environ.get("SERVER_PROTOCOL", "HTTP/1.1")
        http_version = protocol.split("/", 1)[-1]
        try:
            remote_port = int(environ.get("REMOTE_PORT", 0) or 0)
        except (TypeError, ValueError):
            remote_port = 0
        try:
            server_port = int(environ.get("SERVER_PORT", 443) or 443)
        except (TypeError, ValueError):
            server_port = 443

        scope = {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": http_version,
            "method": environ.get("REQUEST_METHOD", "GET"),
            "scheme": environ.get("wsgi.url_scheme", "https"),
            "path": path,
            "raw_path": path.encode("utf-8"),
            "query_string": environ.get("QUERY_STRING", "").encode("latin-1"),
            "headers": headers,
            "client": (environ.get("REMOTE_ADDR", "127.0.0.1"), remote_port),
            "server": (environ.get("SERVER_NAME", "localhost"), server_port),
            "root_path": "",
        }

        messages: queue.Queue[Any] = queue.Queue(maxsize=_QUEUE_SIZE)
        cancelled = threading.Event()
        response_complete = threading.Event()

        def enqueue(message: Any) -> bool:
            while not cancelled.is_set():
                try:
                    messages.put(message, timeout=0.25)
                    return True
                except queue.Full:
                    continue
            return False

        async def receive():
            nonlocal remaining, read_until_eof, empty_request_sent
            if remaining > 0 and input_stream is not None:
                chunk = input_stream.read(min(_BODY_CHUNK_SIZE, remaining))
                remaining -= len(chunk)
                if not chunk:
                    remaining = 0
                return {
                    "type": "http.request",
                    "body": chunk,
                    "more_body": remaining > 0,
                }
            if read_until_eof and input_stream is not None:
                chunk = input_stream.read(_BODY_CHUNK_SIZE)
                if chunk:
                    return {"type": "http.request", "body": chunk, "more_body": True}
                read_until_eof = False
            if not empty_request_sent:
                empty_request_sent = True
                return {"type": "http.request", "body": b"", "more_body": False}
            return {"type": "http.disconnect"}

        async def send(message):
            message_type = message.get("type")
            if message_type == "http.response.start":
                status = int(message["status"])
                response_headers = [
                    (name.decode("latin-1"), value.decode("latin-1"))
                    for name, value in message.get("headers", [])
                ]
                enqueue(("start", status, response_headers))
            elif message_type == "http.response.body":
                chunk = message.get("body", b"")
                if chunk and not enqueue(("body", chunk)):
                    return
                if not message.get("more_body", False):
                    response_complete.set()
                    enqueue(_END)

        def run_asgi():
            try:
                asyncio.run(asgi_app(scope, receive, send))
            except BaseException as error:  # propagate application errors to Passenger
                enqueue(("error", error))
            finally:
                if not response_complete.is_set():
                    enqueue(_END)

        worker = threading.Thread(target=run_asgi, name="passenger-asgi-request", daemon=True)
        worker.start()

        first = messages.get()
        if first is _END:
            cancelled.set()
            worker.join(timeout=0.5)
            raise RuntimeError("ASGI application ended before sending response headers")
        if first[0] == "error":
            cancelled.set()
            worker.join(timeout=0.5)
            raise first[1]
        if first[0] != "start":
            cancelled.set()
            worker.join(timeout=0.5)
            raise RuntimeError("ASGI application sent a response body before response headers")

        status, response_headers = first[1], first[2]
        try:
            phrase = HTTPStatus(status).phrase
        except ValueError:
            phrase = "Unknown"
        start_response(f"{status} {phrase}", response_headers)

        def response_body():
            try:
                while True:
                    item = messages.get()
                    if item is _END:
                        break
                    if item[0] == "error":
                        raise item[1]
                    yield item[1]
            finally:
                cancelled.set()
                worker.join(timeout=0.5)

        return response_body()

    return wsgi_application


API_PREFIX = os.environ.get("APP_ROOT_PATH", "").rstrip("/")
application = create_wsgi_application(app, API_PREFIX)