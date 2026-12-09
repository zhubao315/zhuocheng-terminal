#!/usr/bin/env python3
"""V3.0 / 3.0-1：把统一 Web Core 的构建产物同步到 Capacitor 的 www 目录。

原则：apps/mobile/www/ 下的业务内容**全部来自 docs/**，不在此目录重写任何业务逻辑。
docs/offline.html 是唯一 Web Core 产物（语料 + 样式 + DeviceAdapter + 业务脚本内嵌）。
原生壳只负责承载，能力差异由 web/core/device-adapter.js 抽象。

用法：python tools/sync_capacitor_www.py
"""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
WWW = ROOT / 'apps' / 'mobile' / 'www'

# 必须同步的资源（offline.html 内引用了 manifest 与图标）
FILES = ['offline.html', 'manifest.webmanifest']
DIRS = ['icons']


def main():
    if not (DOCS / 'offline.html').exists():
        raise SystemExit('缺少 docs/offline.html，请先运行 tools/build_offline_bundle.py')

    WWW.mkdir(parents=True, exist_ok=True)

    # 清理旧 www 内容（只清我们管理的文件，保留 .gitkeep）
    for item in WWW.iterdir():
        if item.name == '.gitkeep':
            continue
        if item.is_dir():
            shutil.rmtree(item)
        else:
            item.unlink()

    # offline.html -> index.html（Capacitor 入口）
    shutil.copy2(DOCS / 'offline.html', WWW / 'index.html')
    for name in FILES:
        if name != 'offline.html':
            shutil.copy2(DOCS / name, WWW / name)
    for name in DIRS:
        src = DOCS / name
        if src.exists():
            shutil.copytree(src, WWW / name)

    # 校验：入口与源产物字节一致（保证单一真源）
    a = (DOCS / 'offline.html').read_bytes()
    b = (WWW / 'index.html').read_bytes()
    if a != b:
        raise SystemExit('同步失败：www/index.html 与 docs/offline.html 不一致')

    size = (WWW / 'index.html').stat().st_size
    print('synced:', WWW / 'index.html', size, 'bytes')
    print('source:', DOCS / 'offline.html')
    print('files:', ', '.join(sorted(p.name for p in WWW.rglob('*') if p.is_file())))


if __name__ == '__main__':
    main()
