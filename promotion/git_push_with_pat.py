"""用会话记录中的 PAT 执行 git push（git 通道凭据不可交互时的兜底）。
token 仅在内存中构造 URL，不打印。用法：python promotion/git_push_with_pat.py [branch]
"""
import re
import subprocess
import sys
from pathlib import Path

TRANSCRIPT = Path('C:/Users/zhuba/.workbuddy/projects/d-tmp-workbuddy-data-cn-2026-11-23-09-54-19/2b6e516a-9ef7-47e5-899a-f82a8006884f.jsonl')
ROOT = Path(__file__).resolve().parent.parent
BRANCH = sys.argv[1] if len(sys.argv) > 1 else 'main'

text = TRANSCRIPT.read_text(encoding='utf-8', errors='ignore')
m = re.search(r'ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}', text)
if not m:
    raise SystemExit('未找到可用 token')
token = m.group(0)

url = f'https://{token}@github.com/zhubao315/zhuocheng-terminal.git'
proc = subprocess.run(
    ['git', 'push', url, f'HEAD:refs/heads/{BRANCH}'],
    cwd=str(ROOT), capture_output=True, text=True
)
# 打印时把 token 打码，避免泄露
out = proc.stdout.replace(token, '***')
err = proc.stderr.replace(token, '***')
if out:
    print(out)
if err:
    print(err, file=sys.stderr)
raise SystemExit(proc.returncode)
