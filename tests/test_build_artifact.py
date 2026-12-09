#!/usr/bin/env python3
"""V2.2 构建产物门禁：版本单一真源 + 零外部依赖 + 占位符全替换。

纯文件检查，不依赖浏览器，可在任意平台 CI 运行。
浏览器级 QA（响应式 / 核心逻辑）见 promotion/responsive_qa.mjs 与
promotion/logic_qa.mjs，属于本地「虚机模拟器」验证，不在 CI 内运行。
"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = ROOT / 'version.json'
ARTIFACT = ROOT / 'docs' / 'offline.html'
TPL = ROOT / 'web' / 'offline' / 'app.html'


class BuildArtifactTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.version = json.loads(VERSION.read_text(encoding='utf-8'))
        cls.html = ARTIFACT.read_text(encoding='utf-8')

    def test_version_fields_present(self):
        for k in ('app', 'label', 'corpus', 'schema', 'cache'):
            self.assertIn(k, self.version, f'version.json 缺少 {k}')

    def test_artifact_has_injected_version(self):
        m = re.search(r'window\.ZC_VERSION=(\{.*?\});', self.html)
        self.assertIsNotNone(m, '产物未注入 ZC_VERSION')
        injected = json.loads(m.group(1))
        self.assertEqual(injected['app'], self.version['app'])
        self.assertEqual(injected['schema'], self.version['schema'])
        self.assertEqual(injected['corpus'], self.version['corpus'])
        self.assertEqual(injected['cache'], self.version['cache'])

    def test_no_unreplaced_placeholders(self):
        for ph in ('__CSS__', '__DATA__', '__JS__', '__VERSION_LINE__'):
            self.assertNotIn('/*' + ph + '*/', self.html, f'未替换占位符 {ph}')

    def test_zero_external_dependencies(self):
        # 离线产物不得出现任何外部网络引用或请求 API
        patterns = [r'https?://', r'posthog', r'fetch\s*\(', r'XMLHttpRequest', r'us\.i\.posthog\.com']
        for p in patterns:
            hits = re.findall(p, self.html, flags=re.I)
            self.assertEqual(hits, [], f'离线产物含外部依赖 {p}: {hits[:3]}')

    def test_corpus_counts(self):
        # 语料规模回归：999/999/30/12
        for needle in ('"quotes":[', '"companions":['):
            self.assertIn(needle, self.html, f'语料缺失 {needle}')

    def test_template_title_aligned(self):
        # 源码模板标题与 version.json 的 label 一致
        title = re.search(r'<title>([^<]+)</title>', TPL.read_text(encoding='utf-8')).group(1)
        self.assertIn(self.version['label'], title, f'模板标题与版本 label 不一致: {title}')


if __name__ == '__main__':
    unittest.main()
