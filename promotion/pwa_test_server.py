#!/usr/bin/env python3
"""本地模拟 GitHub Pages 子路径：把 docs/ 挂到 /zhuocheng-terminal/ 下。

用于 PWA QA（manifest/SW 相对路径、离线缓存）在真实 http(s) 环境验证。
Usage: python promotion/pwa_test_server.py [port]
"""
import functools
import http.server
import sys
from http import HTTPStatus
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent / 'docs'
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 9370
PREFIX = '/zhuocheng-terminal'


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # 严格模拟 GitHub Pages 项目站点：仅 /zhuocheng-terminal/ 下可访问
        path = path.split('?')[0].split('#')[0]
        if path.startswith(PREFIX + '/'):
            path = path[len(PREFIX):]
        elif path == PREFIX:
            path = '/'
        else:
            # 根目录请求一律 404（Sit：站点根就是子路径）
            return str(DOCS / '__not_found__' / path.lstrip('/'))
        # 禁止逃逸
        full = (DOCS / path.lstrip('/')).resolve()
        if DOCS.resolve() not in full.parents and full != DOCS.resolve():
            full = DOCS / 'index.html'
        if full.is_dir():
            full = full / 'index.html'
        return str(full)

    def end_headers(self):
        # SW 需要正确 MIME；SimpleHTTP 已处理 .js/.webmanifest 视 Python 版本而定
        if self.path.endswith('.webmanifest'):
            self.send_header('Content-Type', 'application/manifest+json')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # 静默


if __name__ == '__main__':
    handler = functools.partial(Handler, directory=str(DOCS))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), handler)
    print(f'serving {DOCS} at http://127.0.0.1:{PORT}{PREFIX}/', flush=True)
    server.serve_forever()
