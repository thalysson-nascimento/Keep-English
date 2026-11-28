"""Portable regression tests; no account, network, or installed browser required."""
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import uuid
import unittest

BASE = Path(__file__).resolve().parents[1]
PROJECT = BASE.parents[1]
spec = importlib.util.spec_from_file_location('blogger_validate', BASE / 'scripts/validate_theme.py')
validator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validator)

class ToolsTest(unittest.TestCase):
    def setUp(self):
        self.test_root = (PROJECT / 'scratch').resolve()
        self.test_root.mkdir(exist_ok=True)
        self.work = (self.test_root / ('blogger-portability-' + uuid.uuid4().hex)).resolve()
        self.work.mkdir()
        self.assertTrue(self.work.is_relative_to(self.test_root))
    def tearDown(self):
        target = self.work.resolve()
        if target.is_relative_to(self.test_root) and target != self.test_root:
            shutil.rmtree(target)
    def sync(self, *args):
        subprocess.run([sys.executable, str(BASE / 'scripts/sync_project.py'), '--root', str(self.work), *args], check=True, capture_output=True)
        return json.loads((self.work / 'agents/blogger/state/inventory.json').read_text(encoding='utf-8'))
    def test_transferred_profile_is_invalidated_and_router_preserves_instructions(self):
        (self.work / 'AGENTS.md').write_text('Keep project-specific rules.\n', encoding='utf-8')
        state = self.work / 'agents/blogger/state'
        state.mkdir(parents=True)
        inherited = {'project_key': 'another-project', 'identity': {'name': 'Inherited name'}}
        (state / 'project.json').write_text(json.dumps(inherited), encoding='utf-8')
        inv = self.sync('--install-router')
        self.assertEqual(inv['profile_status'], 'inherited_do_not_reuse')
        self.assertEqual(json.loads((state / 'project.json').read_text()), inherited)
        router = (self.work / 'AGENTS.md').read_text(encoding='utf-8')
        self.assertIn('Keep project-specific rules.', router)
        self.sync('--install-router')
        self.assertEqual((self.work / 'AGENTS.md').read_text(encoding='utf-8'), router)
    def test_scan_ignores_secret_material_and_detects_source_changes(self):
        (self.work / 'Signing').mkdir()
        (self.work / 'Signing/private.json').write_text('PRIVATE_SENTINEL', encoding='utf-8')
        (self.work / '.env').write_text('PRIVATE_SENTINEL', encoding='utf-8')
        source = self.work / 'app.js'
        source.write_text('export const active = false;', encoding='utf-8')
        first = self.sync()
        self.assertNotIn('PRIVATE_SENTINEL', json.dumps(first))
        self.assertFalse(any('Signing' in item['path'] or '.env' in item['path'] for item in first['source_files']))
        source.write_text('export const active = true;', encoding='utf-8')
        second = self.sync()
        self.assertNotEqual(first['source_digest'], second['source_digest'])
        self.assertEqual(first['project_key'], second['project_key'])
    def test_old_url_selection_is_rejected(self):
        template = self.work / 'bad.xml'
        template.write_text('''<html xmlns:b="http://www.google.com/2005/gml/b"><b:skin/><b:section id="main"><b:widget id="Blog1" type="Blog"/></b:section><b:if cond='data:blog.url contains "/p/test.html"'/></html>''', encoding='utf-8')
        report = validator.validate(template, {'pages': []})
        self.assertEqual(report['xml'], 'failed')
        self.assertTrue(any('fragile URL' in error for error in report['errors']))
    def test_empty_public_main_is_not_document_content(self):
        parser = validator.PublicPage(back_class='gb-back')
        parser.feed('<html><head><title>Privacy</title></head><body><header>Privacy</header><main><div class="section no-items"></div></main><footer>Privacy</footer></body></html>')
        self.assertEqual(parser.headings, [])
        self.assertEqual(parser.text, [])
        parser = validator.PublicPage(back_class='gb-back')
        parser.feed('<main><a class="gb-back" href="/">Back</a><h1>Privacy</h1><p>Actual policy</p><script>not policy</script></main>')
        self.assertEqual(parser.headings, ['Privacy'])
        self.assertEqual(parser.back_links, ['/'])
        self.assertNotIn('not policy', parser.text)

if __name__ == '__main__': unittest.main()
