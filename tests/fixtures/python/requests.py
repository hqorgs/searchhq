"""The part of the `requests` package the docs use, so their Python samples run
without installing it. Prints each status for tests/feature/docs-samples.test.ts."""

import json as _json
import urllib.error
import urllib.request


class Response:
    def __init__(self, status, body):
        self.status_code = status
        self.text = body.decode()

    def json(self):
        return _json.loads(self.text)


def _send(method, url, headers=None, json=None, data=None):
    headers = dict(headers or {})
    if json is not None:
        data = _json.dumps(json)
        headers["Content-Type"] = "application/json"
    body = data.encode() if data is not None else None
    request = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request) as answer:
            response = Response(answer.status, answer.read())
    except urllib.error.HTTPError as error:
        response = Response(error.code, error.read())
    print("status", response.status_code)
    return response


def get(url, **options):
    return _send("GET", url, **options)


def post(url, **options):
    return _send("POST", url, **options)


def put(url, **options):
    return _send("PUT", url, **options)


def patch(url, **options):
    return _send("PATCH", url, **options)


def delete(url, **options):
    return _send("DELETE", url, **options)
