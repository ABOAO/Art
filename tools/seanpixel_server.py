"""Serve ART and proxy SeanPixel claims to the shared Google Sheets registry."""

import argparse
from functools import partial
from io import BytesIO
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
from urllib.error import URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent.parent
WIDTH, HEIGHT = 591, 1280
GRAIN_COUNT = 411
API = "/api/seanpixel/"
CONFIG_PATH = "/SeanPixel/sheets-config.js"
GOOGLE_WEB_APP = re.compile(r"https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec")
ERROR_STATUS = {
    "invalid_email": 400, "invalid_name": 400, "invalid_pixel": 400, "invalid_json": 400,
    "not_found": 404, "email_used": 409, "full": 409, "unavailable": 503,
}


class RequestError(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status = status
        self.code = code


def validate_pixel(pixel):
    if type(pixel) is not int or not 1 <= pixel <= WIDTH * HEIGHT:
        raise RequestError(400, "invalid_pixel")
    return pixel


def sheets_url(directory):
    url = os.environ.get("SEANPIXEL_SHEETS_URL", "").strip()
    if not url:
        config = Path(directory) / CONFIG_PATH.lstrip("/")
        if config.is_file():
            match = re.search(r'^window\.SEANPIXEL_SHEETS_URL\s*=\s*"([^"]*)"\s*;', config.read_text(), re.M)
            if match:
                url = match.group(1)
    if url and not GOOGLE_WEB_APP.fullmatch(url):
        raise ValueError("SEANPIXEL_SHEETS_URL must be a deployed script.google.com/macros/s/.../exec URL")
    return url


class SheetsRegistry:
    def __init__(self, url):
        self.url = url

    def request(self, action, body=None, pixel=None):
        if not self.url:
            raise RequestError(503, "unavailable")
        if body is None:
            params = {"action": action}
            if pixel is not None:
                params["pixel"] = pixel
            request = Request(self.url + "?" + urlencode(params))
        else:
            data = json.dumps({"action": action, "name": body.get("name"), "email": body.get("email")})
            request = Request(self.url, data=data.encode(), headers={"Content-Type": "text/plain;charset=utf-8"})
        try:
            with urlopen(request, timeout=45) as response:
                result = json.loads(response.read(8193))
        except (OSError, URLError, ValueError, RecursionError):
            raise RequestError(503, "unavailable") from None
        if not isinstance(result, dict):
            raise RequestError(503, "unavailable")
        if "error" in result:
            code = result["error"]
            if not isinstance(code, str) or code not in ERROR_STATUS:
                code = "unavailable"
            raise RequestError(ERROR_STATUS[code], code)
        return result

    def status(self, pixel=None):
        result = self.request("status", pixel=pixel)
        count = result.get("adopted")
        if result.get("total") != GRAIN_COUNT or type(count) is not int or not 0 <= count <= GRAIN_COUNT:
            raise RequestError(503, "unavailable")
        status = {"total": GRAIN_COUNT, "adopted": count}
        if pixel is not None:
            if type(result.get("available")) is not bool:
                raise RequestError(503, "unavailable")
            status["available"] = result["available"]
        return status

    def register(self, body, recover=False):
        result = self.request("recover" if recover else "adopt", body)
        row = result.get("record")
        if (type(result.get("created")) is not bool or not isinstance(row, dict)
                or type(row.get("pixel")) is not int or not 1 <= row["pixel"] <= WIDTH * HEIGHT
                or not isinstance(row.get("name"), str) or not isinstance(row.get("date"), str)):
            raise RequestError(503, "unavailable")
        return {"created": result["created"], "record": {key: row[key] for key in ("name", "pixel", "date")}}


class SiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, registry, directory, **kwargs):
        self.registry = registry
        self.legacy_db = Path(os.environ.get("SEANPIXEL_DB") or ROOT / ".seanpixel" / "registry.sqlite3").resolve()
        self.public_root = Path(directory).resolve()
        super().__init__(*args, directory=str(self.public_root), **kwargs)

    def list_directory(self, path):
        self.send_error(404)
        return None

    def send_head(self):
        # Python serves the same-origin proxy; static hosts use the URL in the bundled file.
        if urlsplit(self.path).path == CONFIG_PATH:
            content = b'window.SEANPIXEL_SHEETS_URL = "";\n'
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return BytesIO(content)
        requested = Path(self.translate_path(self.path))
        target = requested.resolve()
        if target.is_dir():
            for index in ("index.html", "index.htm"):
                candidate = target / index
                if candidate.is_file():
                    target = candidate.resolve()
                    break
        try:
            parts = requested.relative_to(self.public_root).parts + target.relative_to(self.public_root).parts
        except ValueError:
            self.send_error(404)
            return None
        private = str(self.legacy_db).casefold()
        if (any(part.startswith(".") for part in parts)
                or str(target).casefold() in {private, private + "-wal", private + "-shm", private + "-journal"}):
            self.send_error(404)
            return None
        return super().send_head()

    def json_response(self, status, body, head=False):
        encoded = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if not head:
            self.wfile.write(encoded)

    def read_object(self):
        if self.headers.get_content_type() != "application/json":
            raise RequestError(415, "invalid_json")
        try:
            length = int(self.headers.get("Content-Length", ""))
            if not 1 <= length <= 8192:
                raise ValueError
            value = json.loads(self.rfile.read(length).decode())
            if not isinstance(value, dict):
                raise ValueError
        except (ValueError, RecursionError):
            raise RequestError(400, "invalid_json") from None
        return value

    def handle_api(self, method):
        url = urlsplit(self.path)
        head = method == "HEAD"
        try:
            if method in ("GET", "HEAD") and url.path == API + "status":
                values = parse_qs(url.query, keep_blank_values=True).get("pixel")
                pixel = None
                if values is not None:
                    if len(values) != 1 or not re.fullmatch("[0-9]{1,6}", values[0]):
                        raise RequestError(400, "invalid_pixel")
                    pixel = validate_pixel(int(values[0]))
                result = self.registry.status(pixel)
            elif method == "POST" and url.path in (API + "adopt", API + "recover"):
                result = self.registry.register(self.read_object(), recover=url.path == API + "recover")
            else:
                raise RequestError(404, "not_found")
            self.json_response(201 if result.get("created") else 200, result, head)
        except RequestError as error:
            self.json_response(error.status, {"error": error.code}, head)

    def do_GET(self):
        if urlsplit(self.path).path.startswith(API):
            self.handle_api("GET")
        else:
            super().do_GET()

    def do_HEAD(self):
        if urlsplit(self.path).path.startswith(API):
            self.handle_api("HEAD")
        else:
            super().do_HEAD()

    def do_POST(self):
        self.handle_api("POST")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--directory", default=ROOT)
    args = parser.parse_args()
    if not (Path(args.directory) / "index.html").is_file():
        parser.error("The static directory needs an index.html. Build dist with npm run build.")
    try:
        url = sheets_url(args.directory)
    except ValueError as error:
        parser.error(str(error))
    handler = partial(SiteHandler, registry=SheetsRegistry(url), directory=args.directory)
    with ThreadingHTTPServer((args.bind, args.port), handler) as server:
        print(f"Serving ART at http://{args.bind}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
