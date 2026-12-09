#!/usr/bin/env python3
"""构建全离线版 2.0 单文件应用：把语料、样式、脚本内联进 docs/offline.html。

产物无任何网络依赖：可直接用手机浏览器打开，也可作为 APK 的 WebView 入口。

用法：python tools/build_offline_bundle.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TPL = ROOT / 'web' / 'offline' / 'app.html'
CSS = ROOT / 'web' / 'offline' / 'app.css'
JS = ROOT / 'web' / 'offline' / 'app.js'
DEVICE = ROOT / 'web' / 'core' / 'device-adapter.js'
DATA_DIR = ROOT / 'data'
SW_TPL = ROOT / 'web' / 'pwa' / 'sw.template.js'
PWA_CLIENT = ROOT / 'web' / 'pwa' / 'pwa-client.js'
VERSION_FILE = ROOT / 'version.json'
OUT = ROOT / 'docs' / 'offline.html'
SW_OUT = ROOT / 'docs' / 'service-worker.js'
PWA_CLIENT_OUT = ROOT / 'docs' / 'pwa-client.js'


def load_items(name):
    with (DATA_DIR / name).open(encoding='utf-8') as f:
        return json.load(f).get('items', [])


def main():
    payload = {
        'quotes': load_items('quotes.json'),
        'companions': load_items('companion.json'),
        'microhabits': load_items('microhabits.json'),
        'rike': load_items('rike_items.json'),
        'reminders': load_items('rike_reminders.json'),
    }
    data_js = 'window.ZC_DATA=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    # 避免语料中的 < 或行分隔符提前关闭 script 标签
    data_js = data_js.replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')

    version = json.loads(VERSION_FILE.read_text(encoding='utf-8'))
    version_js = json.dumps(version, ensure_ascii=False, separators=(',', ':'))

    html = TPL.read_text(encoding='utf-8')
    html = html.replace('/*__CSS__*/', CSS.read_text(encoding='utf-8'))
    html = html.replace('/*__VERSION_LINE__*/', 'window.ZC_VERSION=' + version_js + ';')
    html = html.replace('/*__DATA__*/', data_js)
    html = html.replace('/*__DEVICE__*/', DEVICE.read_text(encoding='utf-8'))
    html = html.replace('/*__JS__*/', JS.read_text(encoding='utf-8'))
    # 构建期硬门禁：占位符必须全部替换，避免残缺产物
    if '/*__VERSION_LINE__*/' in html or '/*__CSS__*/' in html or '/*__DATA__*/' in html or '/*__DEVICE__*/' in html or '/*__JS__*/' in html:
        raise SystemExit('构建失败：仍有未替换的占位符')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding='utf-8')

    # Service Worker：注入 cache 版本（app-cache），版本号单一真源
    sw = SW_TPL.read_text(encoding='utf-8')
    sw = sw.replace('/*__SW_VERSION__*/', version['app'] + '-' + version['cache'])
    if '/*__SW_VERSION__*/' in sw:
        raise SystemExit('构建失败：SW 版本占位符未替换')
    SW_OUT.write_text(sw, encoding='utf-8')

    # PWA 客户端增强脚本（仅落地页引用；offline.html 保持单文件零依赖）
    PWA_CLIENT_OUT.write_text(PWA_CLIENT.read_text(encoding='utf-8'), encoding='utf-8')

    print('built', OUT)
    print('built', SW_OUT)
    print('built', PWA_CLIENT_OUT)
    print('version:', version['app'], '/ corpus', version['corpus'], '/ schema', version['schema'], '/ cache', version['cache'])
    print('items:', ', '.join('%s=%d' % (k, len(v)) for k, v in payload.items()))
    print('size:', OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
