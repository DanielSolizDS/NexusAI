import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer

from server import Handler


class ReplayHTTPTests(unittest.TestCase):
    def test_entry_assets_and_synthetic_state(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            for path, marker in [("/", b"<!doctype html"), ("/app.js", b"fetch("),
                                 ("/style.css", b"{"), ("/api/state", b"SIMULA")]:
                conn = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                try:
                    conn.request("GET", path)
                    response = conn.getresponse()
                    self.assertEqual(response.status, 200, path)
                    self.assertIn(marker.lower(), response.read().lower(), path)
                finally:
                    conn.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
