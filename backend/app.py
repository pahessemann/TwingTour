import gzip
import hashlib
import json
import mimetypes
import os
import traceback
from dataclasses import dataclass
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from backend.database.db import Database
from backend.models.errors import ApiError
from backend.services.rate_limit import RateLimiter
from backend.routes import auth_routes, game_routes


ROOT = Path(__file__).resolve().parents[1]
FRONTEND_ROOT = ROOT / "frontend"
MAX_BODY_BYTES = 64 * 1024
AUTH_PATHS = {"/api/auth/login", "/api/auth/register"}
AUTH_RATE_LIMIT = RateLimiter(limit=20, window_seconds=60)


@dataclass
class RequestContext:
    conn: object
    headers: object
    json: dict
    query: str
    path: str


class Router:
    def __init__(self):
        self.routes = {}

    def add(self, method, path, handler):
        self.routes[(method.upper(), path)] = handler

    def dispatch(self, method, path, request):
        handler = self.routes.get((method.upper(), path))
        if not handler:
            raise ApiError(404, "Route inconnue.")
        return handler(request)


def build_router():
    router = Router()
    auth_routes.register(router)
    game_routes.register(router)
    return router


class EuroTwingoHandler(SimpleHTTPRequestHandler):
    router = build_router()
    db = Database()

    def log_message(self, format, *args):
        print("[EuroTwingo]", format % args)

    def end_headers(self):
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            self._handle_api("GET")
            return
        self._serve_frontend(parsed.path)

    def do_POST(self):
        self._handle_api("POST")

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length > MAX_BODY_BYTES:
            raise ApiError(413, "Requête trop volumineuse.")
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        if not raw:
            return {}
        try:
            return json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ApiError(400, "JSON invalide.") from exc

    def _handle_api(self, method):
        parsed = urlparse(self.path)
        try:
            if parsed.path in AUTH_PATHS and not AUTH_RATE_LIMIT.allow((self.client_address[0], parsed.path)):
                raise ApiError(429, "Trop de tentatives. Réessayez dans une minute.")
            with self.db.session() as conn:
                request = RequestContext(
                    conn=conn,
                    headers=self.headers,
                    json=self._read_json() if method != "GET" else {},
                    query=parsed.query,
                    path=parsed.path,
                )
                payload = self.router.dispatch(method, parsed.path, request)
            self._send_json(200, {"ok": True, "data": payload}, cacheable=(method == "GET"))
        except ApiError as exc:
            self._send_json(exc.status_code, {"ok": False, "error": exc.message, "details": exc.details})
        except Exception:
            traceback.print_exc()
            self._send_json(500, {"ok": False, "error": "Erreur serveur."})

    def _accepts_gzip(self):
        return "gzip" in (self.headers.get("Accept-Encoding") or "").lower()

    def _send_body(self, status, body, content_type, extra_headers=()):
        compressible = content_type.startswith(("application/json", "text/", "application/javascript", "image/svg+xml"))
        if compressible and len(body) > 1024 and self._accepts_gzip():
            body = gzip.compress(body, compresslevel=6)
            extra_headers = (*extra_headers, ("Content-Encoding", "gzip"), ("Vary", "Accept-Encoding"))
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for name, value in extra_headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status, payload, cacheable=False):
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        headers = ()
        if cacheable:
            # Le rafraîchissement automatique redemande souvent les mêmes données :
            # si rien n'a changé, on répond 304 sans renvoyer le contenu.
            etag = '"' + hashlib.sha1(body).hexdigest()[:20] + '"'
            headers = (("ETag", etag), ("Cache-Control", "private, no-cache"))
            if self.headers.get("If-None-Match") == etag:
                self.send_response(304)
                for name, value in headers:
                    self.send_header(name, value)
                self.end_headers()
                return
        self._send_body(status, body, "application/json; charset=utf-8", headers)

    def _serve_frontend(self, request_path):
        if request_path in ("", "/"):
            path = FRONTEND_ROOT / "index.html"
        else:
            clean = request_path.lstrip("/")
            if clean.startswith("assets/"):
                path = FRONTEND_ROOT / clean
            else:
                path = FRONTEND_ROOT / clean
            if not path.exists() and "." not in Path(clean).name:
                path = FRONTEND_ROOT / "index.html"

        try:
            resolved = path.resolve()
            if FRONTEND_ROOT.resolve() not in resolved.parents and resolved != FRONTEND_ROOT.resolve():
                raise ApiError(403, "Accès refusé.")
            if not resolved.exists() or not resolved.is_file():
                self.send_error(404, "File not found")
                return
            stat = resolved.stat()
            etag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
            # Code (HTML/JS/CSS) toujours revalidé pour qu'une mise à jour soit vue tout de suite ;
            # images et polices gardées un jour en cache.
            is_code = resolved.suffix in (".html", ".js", ".mjs", ".css", ".json")
            cache_control = "no-cache" if is_code else "public, max-age=86400"
            if self.headers.get("If-None-Match") == etag:
                self.send_response(304)
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", cache_control)
                self.end_headers()
                return
            content = resolved.read_bytes()
            content_type = mimetypes.guess_type(str(resolved))[0] or "application/octet-stream"
            if content_type.startswith("text/") or content_type in ("application/javascript", "image/svg+xml"):
                content_type += "; charset=utf-8"
            self._send_body(200, content, content_type, (("ETag", etag), ("Cache-Control", cache_control)))
        except ApiError as exc:
            self._send_json(exc.status_code, {"ok": False, "error": exc.message})


def run(host=None, port=None):
    host = host or os.environ.get("EUROTWINGO_HOST", "127.0.0.1")
    port = port or int(os.environ.get("PORT", "8010"))
    if not os.environ.get("EUROTWINGO_SECRET"):
        print("[EuroTwingo] EUROTWINGO_SECRET absent : secret temporaire, les connexions sont perdues au redémarrage.")
    EuroTwingoHandler.db.init()
    server = ThreadingHTTPServer((host, port), EuroTwingoHandler)
    print(f"EuroTwingo roule sur http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Arrêt EuroTwingo.")
    finally:
        server.server_close()
