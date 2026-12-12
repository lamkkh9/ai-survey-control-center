"""Isolated local HTTP fixture used via adb reverse; never writes the project database."""
from http.server import BaseHTTPRequestHandler, HTTPServer

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/api/v1/scenario/example/data':
            self.send_error(404)
            return
        data = b'{"rounds":4,"expected_sum":6}'
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

HTTPServer(('127.0.0.1', 18769), Handler).serve_forever()
