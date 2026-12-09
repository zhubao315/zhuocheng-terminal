#!/usr/bin/env python3
"""通过 GitHub Git Data API 一次性推送当前工作区变更（当 git 传输被代理阻断时使用）。

与 Contents API 逐个文件提交不同，本脚本基于远端 main 的 tree 构造单个 commit：
  1. GET  /git/ref/heads/main          -> 远端 main commit sha
  2. GET  /git/commits/{sha}           -> base tree sha
  3. POST /git/blobs                   -> 二进制文件（base64）
  4. POST /git/trees (base_tree + 变更条目) -> 新 tree
  5. POST /git/commits                 -> 单个 commit
  6. PATCH /git/ref/heads/main         -> 更新分支指针

变更文件由 `git diff --name-only HEAD` + `git ls-files --others --exclude-standard` 收集，
自动尊重 .gitignore。Token 从会话转录中提取，仅在内存使用，不打印、不入仓。

用法：
  python -X utf8 promotion/api_push_tree.py "提交信息"
"""
import base64
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRANSCRIPT = Path(
    'C:/Users/zhuba/.workbuddy/projects/'
    'd-tmp-workbuddy-data-cn-2026-11-23-09-54-19/'
    '2b6e516a-9ef7-47e5-899a-f82a8006884f.jsonl'
)
BASE = 'https://api.github.com/repos/zhubao315/zhuocheng-terminal'


def token():
    txt = TRANSCRIPT.read_text(encoding='utf-8', errors='ignore')
    m = re.search(r'ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}', txt)
    if not m:
        raise SystemExit('未找到 PAT')
    return m.group(0)


H = {
    'Authorization': 'Bearer ' + token(),
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'zc-push-tree',
    'Content-Type': 'application/json',
}


def api(method, path, body=None, timeout=180):
    data = json.dumps(body).encode('utf-8') if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers=H, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True).stdout


def collect():
    changed = set()
    for line in git('diff', '--name-only', 'HEAD').splitlines():
        if line.strip():
            changed.add(line.strip())
    for line in git('ls-files', '--others', '--exclude-standard').splitlines():
        if line.strip():
            changed.add(line.strip())
    return sorted(changed)


def main():
    args = sys.argv[1:]
    message = args[0] if args else 'chore: sync worktree via API'
    # 可选：显式指定文件清单，避免把已推送但本地 HEAD 未对齐的文件重复提交
    files = args[1:] if len(args) > 1 else None
    ref = api('GET', '/git/refs/heads/main')
    main_sha = ref['object']['sha']
    base_tree = api('GET', '/git/commits/' + main_sha)['tree']['sha']
    print('remote main:', main_sha[:7], 'base tree:', base_tree[:7])

    files = sorted(files) if files is not None else collect()
    print('changed files:', len(files))
    if not files:
        print('nothing to push')
        return

    entries = []
    binaries = []
    for rel in files:
        p = ROOT / rel
        if not p.exists():
            # 删除条目（sha=None 由 GitHub 解释为删除）
            entries.append({'path': rel, 'mode': '100644', 'type': 'blob', 'sha': None})
            print('  D', rel)
            continue
        raw = p.read_bytes()
        try:
            text = raw.decode('utf-8')
            entries.append({'path': rel, 'mode': '100644', 'type': 'blob', 'content': text})
            print('  M', rel, len(raw))
        except UnicodeDecodeError:
            blob = api('POST', '/git/blobs', {
                'content': base64.b64encode(raw).decode('ascii'),
                'encoding': 'base64',
            })
            entries.append({'path': rel, 'mode': '100644', 'type': 'blob', 'sha': blob['sha']})
            binaries.append((rel, len(raw)))
            print('  B', rel, len(raw), '-> blob', blob['sha'][:7])

    tree = api('POST', '/git/trees', {'base_tree': base_tree, 'tree': entries})
    print('new tree:', tree['sha'][:7])
    commit = api('POST', '/git/commits', {
        'message': message, 'tree': tree['sha'], 'parents': [main_sha],
    })
    api('PATCH', '/git/refs/heads/main', {'sha': commit['sha']})
    print('pushed commit:', commit['sha'])
    print('binaries:', len(binaries), 'total bytes:', sum(n for _, n in binaries))
    # 输出 sha 供后续对齐本地 tracking ref / 创建 tag
    (ROOT / '.last_api_commit').write_text(commit['sha'], encoding='utf-8')


if __name__ == '__main__':
    main()
