#!/usr/bin/env python3
"""Extract inline JavaScript blocks from index.html and run Node syntax checks."""
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "index.html"

class Scripts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.active = False
        self.external = False
        self.parts = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            attrs = dict(attrs)
            self.active = True
            self.external = bool(attrs.get("src"))
            self.parts = []

    def handle_data(self, data):
        if self.active and not self.external:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.active:
            if not self.external:
                code = "".join(self.parts)
                if code.strip():
                    self.scripts.append(code)
            self.active = False
            self.external = False
            self.parts = []

def main():
    parser = Scripts()
    parser.feed(HTML.read_text(encoding="utf-8"))
    if not parser.scripts:
        raise SystemExit("No inline JavaScript blocks found in index.html")
    for index, code in enumerate(parser.scripts, 1):
        with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as f:
            f.write(code)
            path = f.name
        try:
            subprocess.run(["node", "--check", path], check=True)
        finally:
            Path(path).unlink(missing_ok=True)
        print(f"Inline script {index}: syntax OK")
    print(f"Checked {len(parser.scripts)} inline script blocks.")

if __name__ == "__main__":
    main()
