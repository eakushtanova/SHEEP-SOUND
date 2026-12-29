"""Serve Sheep Sound on localhost, with video byte-range seeking."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
import re, sys, webbrowser, threading, os

class MediaHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        self._range = None
        header = self.headers.get("Range")
        path = self.translate_path(self.path)
        if not header or not os.path.isfile(path):
            return super().send_head()
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
        if not match or not any(match.groups()):
            return super().send_head()
        try:
            file = open(path, "rb")
        except OSError:
            self.send_error(404)
            return None
        size = os.fstat(file.fileno()).st_size
        left, right = match.groups()
        if left:
            start = int(left)
            end = min(size - 1, int(right)) if right else size - 1
        else:
            start = max(0, size - int(right))
            end = size - 1
        if start >= size or end < start:
            file.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end-start+1))
        self.end_headers()
        file.seek(start)
        self._range = end-start+1
        return file

    def copyfile(self, source, outputfile):
        remaining = self._range
        if remaining is None:
            return super().copyfile(source, outputfile)
        try:
            while remaining:
                data = source.read(min(remaining, 65536))
                if not data:
                    break
                outputfile.write(data)
                remaining -= len(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

root = Path(__file__).resolve().parent
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(MediaHandler, directory=str(root)))
url = f"http://127.0.0.1:{server.server_port}/"
print("Sheep Sound:", url, flush=True)
if "--no-browser" not in sys.argv:
    threading.Timer(0.3, lambda: webbrowser.open(url)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
