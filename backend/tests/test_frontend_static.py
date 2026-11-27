"""Flask phục vụ bản build frontend khi chạy thật (serve.py)."""
import os
import shutil
import tempfile
import unittest

from tests.base import TestConfig


class FrontendStatic(unittest.TestCase):
    def setUp(self):
        from app import create_app
        from app.frontend_static import register_frontend
        self.dist = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.dist, 'assets'))
        with open(os.path.join(self.dist, 'index.html'), 'w', encoding='utf-8') as f:
            f.write('<div id="root"></div>')
        with open(os.path.join(self.dist, 'assets', 'index-abc123.js'), 'w', encoding='utf-8') as f:
            f.write('console.log(1)')
        with open(os.path.join(os.path.dirname(self.dist), 'secret.txt'), 'w', encoding='utf-8') as f:
            f.write('nope')
        self.client = register_frontend(create_app(TestConfig), self.dist).test_client()

    def tearDown(self):
        shutil.rmtree(self.dist, ignore_errors=True)
        try:
            os.remove(os.path.join(os.path.dirname(self.dist), 'secret.txt'))
        except OSError:
            pass

    def test_root_and_spa_routes_return_index_without_cache(self):
        for path in ('/', '/app/dictionary/interface', '/login'):
            r = self.client.get(path)
            self.assertEqual(r.status_code, 200, path)
            self.assertIn(b'id="root"', r.data)
            self.assertEqual(r.headers['Cache-Control'], 'no-cache')
            r.close()

    def test_hashed_assets_are_cached_long(self):
        r = self.client.get('/assets/index-abc123.js')
        self.assertEqual(r.status_code, 200)
        self.assertIn('immutable', r.headers['Cache-Control'])
        r.close()

    def test_unknown_api_stays_404_and_real_api_still_works(self):
        self.assertEqual(self.client.get('/api/khong-co').status_code, 404)
        self.assertEqual(self.client.get('/api/health').status_code, 200)

    def test_cannot_read_files_outside_dist(self):
        r = self.client.get('/../secret.txt')
        self.assertNotIn(b'nope', r.data)
        r.close()
        r = self.client.get('/%2e%2e/secret.txt')
        self.assertNotIn(b'nope', r.data)
        r.close()

    def test_missing_build_fails_loudly(self):
        from app import create_app
        from app.frontend_static import register_frontend
        with self.assertRaises(RuntimeError):
            register_frontend(create_app(TestConfig), os.path.join(self.dist, 'khong-ton-tai'))


if __name__ == '__main__':
    unittest.main()
