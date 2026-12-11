from http.client import HTTPResponse
from io import BytesIO
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.error import URLError

from tools.seanpixel_server import API, CONFIG_PATH, GRAIN_COUNT, SheetsRegistry, SiteHandler, sheets_url


DEPLOYMENT = "https://script.google.com/macros/s/test-id/exec"
PERSON = {"name": "小明", "email": "visitor@example.org"}
CERTIFICATE = {"name": "小明", "pixel": 4737, "date": "2026-12-11T11:20:00.000Z"}


class MemorySocket:
    """Feed the real HTTP handler a single request without binding a network port."""

    def __init__(self, incoming):
        self.incoming = incoming
        self.sent = bytearray()

    def makefile(self, *args):
        return BytesIO(self.incoming)

    def sendall(self, data):
        self.sent.extend(data)


class SheetsProxyTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.addCleanup(patch.stopall)
        self.upstream = patch("tools.seanpixel_server.urlopen").start()
        patch.object(SiteHandler, "log_message").start()
        patch.dict(os.environ, {"SEANPIXEL_SHEETS_URL": ""}).start()
        self.registry = SheetsRegistry(DEPLOYMENT)

    def http(self, method, path, payload=b"", media_type="application/json"):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        headers = (f"{method} {path} HTTP/1.0\r\nHost: localhost\r\n"
                   f"Content-Type: {media_type}\r\nContent-Length: {len(body)}\r\n\r\n")
        request_socket = MemorySocket(headers.encode() + body)
        SiteHandler(request_socket, ("127.0.0.1", 1234), object(), registry=self.registry, directory=self.root)
        response = HTTPResponse(MemorySocket(request_socket.sent), method=method)
        response.begin()
        return response

    def google_returns(self, value):
        self.upstream.return_value = BytesIO(json.dumps(value).encode())

    def test_configuration_accepts_exec_urls_and_unconfigured_proxy_fails_closed(self):
        self.assertEqual(sheets_url(self.root), "")
        self.registry = SheetsRegistry("")
        for method, action in (("GET", "status"), ("POST", "adopt"), ("POST", "recover")):
            response = self.http(method, API + action, PERSON)
            self.assertEqual(response.status, 503)
            self.assertEqual(json.load(response), {"error": "unavailable"})
        self.upstream.assert_not_called()
        config = self.root / CONFIG_PATH.lstrip("/")
        config.parent.mkdir()
        config.write_text(f'window.SEANPIXEL_SHEETS_URL = "{DEPLOYMENT}";\n')
        self.assertEqual(sheets_url(self.root), DEPLOYMENT)
        response = self.http("GET", CONFIG_PATH)
        self.assertEqual(response.status, 200)
        self.assertEqual(response.read().strip(), b'window.SEANPIXEL_SHEETS_URL = "";')
        for invalid in (DEPLOYMENT.replace("/exec", "/dev"), DEPLOYMENT + "?secret=x",
                        "https://elsewhere.example/macros/s/test/exec"):
            with self.subTest(invalid=invalid), patch.dict(os.environ, {"SEANPIXEL_SHEETS_URL": invalid}):
                with self.assertRaises(ValueError):
                    sheets_url(self.root)
        with patch.dict(os.environ, {"SEANPIXEL_SHEETS_URL": DEPLOYMENT.replace("test-id", "live")}):
            self.assertEqual(sheets_url(self.root), DEPLOYMENT.replace("test-id", "live"))

    def test_adopt_and_recover_forward_only_identity_and_return_only_certificate_fields(self):
        for action, created in (("adopt", True), ("adopt", False), ("recover", False)):
            with self.subTest(action=action, created=created):
                self.google_returns({"created": created, "record": {**CERTIFICATE, "email_key": "hash", **PERSON},
                                     "sheet": "private spreadsheet id"})
                response = self.http("POST", API + action, {**PERSON, "action": "status", "pixel": 1})
                self.assertEqual(response.status, 201 if created else 200)
                self.assertEqual(response.getheader("Cache-Control"), "no-store")
                self.assertEqual(json.load(response), {"created": created, "record": CERTIFICATE})
                sent = self.upstream.call_args.args[0]
                self.assertEqual(sent.get_method(), "POST")
                self.assertEqual(sent.full_url, DEPLOYMENT)
                self.assertEqual(sent.get_header("Content-type").split(";")[0], "text/plain")
                self.assertEqual(json.loads(sent.data), {**PERSON, "action": action})

    def test_status_is_public_and_never_forwards_visitor_credentials_in_query_strings(self):
        for method in ("GET", "HEAD"):
            self.google_returns({"total": GRAIN_COUNT, "adopted": 3, "available": False, "email": PERSON["email"]})
            response = self.http(method, API + "status?pixel=12&email=private")
            self.assertEqual(response.status, 200)
            if method == "GET":
                self.assertEqual(json.load(response), {"total": GRAIN_COUNT, "adopted": 3, "available": False})
            else:
                self.assertEqual(response.read(), b"")
            sent = self.upstream.call_args.args[0]
            self.assertEqual(sent.get_method(), "GET")
            self.assertEqual(sent.full_url, DEPLOYMENT + "?action=status&pixel=12")

    def test_bad_public_requests_never_reach_google(self):
        for method, action, body, media, status in (
            ("POST", "adopt", b"oops", "application/json", 400),
            ("POST", "adopt", b"[]", "application/json", 400),
            ("POST", "adopt", b"{}", "text/plain", 415),
            ("POST", "adopt", b" " * 8193, "application/json", 400),
            ("GET", "status?pixel=0", b"", "application/json", 400),
            ("GET", "status?pixel=1&pixel=2", b"", "application/json", 400),
            ("GET", "adopt", b"", "application/json", 404),
            ("POST", "export", b"{}", "application/json", 404),
        ):
            with self.subTest(method=method, action=action, body_length=len(body)):
                self.assertEqual(self.http(method, API + action, body, media).status, status)
        self.upstream.assert_not_called()

    def test_google_errors_map_to_public_status_and_hide_private_details(self):
        for code, status, public_code in (("email_used", 409, "email_used"), ("full", 409, "full"),
                                          ("not_found", 404, "not_found"), ("invalid_name", 400, "invalid_name"),
                                          ("unexpected diagnostic", 503, "unavailable"), ({}, 503, "unavailable")):
            self.google_returns({"error": code, "private": "server-only details"})
            response = self.http("POST", API + "adopt", PERSON)
            self.assertEqual(response.status, status)
            self.assertEqual(json.load(response), {"error": public_code})
        self.upstream.side_effect = URLError("confidential upstream reason")
        response = self.http("POST", API + "recover", PERSON)
        self.assertEqual(response.status, 503)
        self.assertEqual(json.load(response), {"error": "unavailable"})

    def test_malformed_sheet_responses_never_confirm_a_claim(self):
        for reply in (b"<html>login</html>", b"[]", b'{"created":true}',
                      json.dumps({"created": True, "record": {**CERTIFICATE, "pixel": True}}).encode()):
            self.upstream.return_value = BytesIO(reply)
            response = self.http("POST", API + "adopt", PERSON)
            self.assertEqual(response.status, 503)
            self.assertEqual(json.load(response), {"error": "unavailable"})
        self.google_returns({"total": GRAIN_COUNT, "adopted": True})
        self.assertEqual(self.http("GET", API + "status").status, 503)
        self.google_returns({"total": GRAIN_COUNT, "adopted": 0, "available": 1})
        self.assertEqual(self.http("GET", API + "status?pixel=1").status, 503)
