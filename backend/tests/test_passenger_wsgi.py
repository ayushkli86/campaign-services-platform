from io import BytesIO
from wsgiref.util import setup_testing_defaults

from fastapi import FastAPI, Request, Response
from fastapi.responses import StreamingResponse

from passenger_wsgi import application, create_wsgi_application


def call_wsgi(wsgi_app, path, *, script_name="", method="GET", body=b""):
    environ = {}
    setup_testing_defaults(environ)
    environ.update(
        {
            "PATH_INFO": path,
            "SCRIPT_NAME": script_name,
            "REQUEST_METHOD": method,
            "CONTENT_LENGTH": str(len(body)),
            "CONTENT_TYPE": "application/octet-stream" if body else "",
            "SERVER_NAME": "communicationportal.top",
            "SERVER_PORT": "443",
            "wsgi.url_scheme": "https",
            "wsgi.input": BytesIO(body),
        }
    )
    response = {}

    def start_response(status, headers, exc_info=None):
        response["status"] = status
        response["headers"] = headers

    iterable = wsgi_app(environ, start_response)
    try:
        response["body"] = b"".join(iterable)
    finally:
        close = getattr(iterable, "close", None)
        if close:
            close()
    return response


def test_passenger_wsgi_restores_api_mount_prefix():
    response = call_wsgi(application, "/health", script_name="/api")

    assert response["status"] == "200 OK"
    assert response["body"] == b'{"status":"ok"}'


def test_wsgi_adapter_streams_asgi_response_chunks():
    test_app = FastAPI()

    @test_app.get("/download")
    async def download():
        async def chunks():
            yield b"first-"
            yield b"second"

        return StreamingResponse(chunks(), media_type="application/octet-stream")

    response = call_wsgi(create_wsgi_application(test_app), "/download")

    assert response["status"] == "200 OK"
    assert response["body"] == b"first-second"


def test_wsgi_adapter_reads_request_bodies_in_chunks():
    test_app = FastAPI()

    @test_app.post("/echo")
    async def echo(request: Request):
        return Response(await request.body(), media_type="application/octet-stream")

    payload = b"x" * (128 * 1024 + 17)
    response = call_wsgi(
        create_wsgi_application(test_app),
        "/echo",
        method="POST",
        body=payload,
    )

    assert response["status"] == "200 OK"
    assert response["body"] == payload