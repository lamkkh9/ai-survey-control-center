import copy
import json
import unittest
from pathlib import Path
from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi
from app.api_documentation import annotate_openapi, OPERATIONS
from app.routers import accounts, devices, settings, videos, tools, scenario, runs, ai_scenarios, monitor

ROOT = Path(__file__).resolve().parents[1]

def without_documentation(value):
    if isinstance(value, dict):
        return {k: without_documentation(v) for k,v in value.items() if k not in {'description', 'summary'}}
    if isinstance(value, list): return [without_documentation(v) for v in value]
    return value

class ApiDocumentationTests(unittest.TestCase):
    def schema(self):
        app = FastAPI()
        for module in [accounts, devices, settings, videos, tools, scenario, runs, ai_scenarios, monitor]:
            app.include_router(module.router)
        return get_openapi(title=app.title, version=app.version, routes=app.routes)

    def test_every_real_business_route_has_documentation(self):
        schema = self.schema()
        actual = {(method,path) for path,item in schema['paths'].items() for method in item if method in {'get','post','put','delete','patch'}}
        self.assertEqual(actual, set(OPERATIONS))
        annotate_openapi(schema)
        for model in schema['components']['schemas'].values():
            for field in model.get('properties',{}).values():
                self.assertTrue(field.get('description'))

    def test_annotations_do_not_change_types_or_constraints(self):
        schema = self.schema()
        before = without_documentation(copy.deepcopy(schema))
        self.assertEqual(before, without_documentation(annotate_openapi(schema)))

    def test_saved_schema_covers_current_routes_and_key_semantics(self):
        saved = json.loads((ROOT/'docs/openapi.json').read_text(encoding='utf-8'))
        self.assertEqual({path for path in saved['paths'] if path.startswith('/api/v1/')}, set(self.schema()['paths']))
        full = saved['paths']['/api/v1/scenario/list-full']['get']['description']
        self.assertIn('data:[', full)
        field = saved['components']['schemas']['RealViewItem']['properties']['video_id']
        self.assertIn('database',field['description'])
        self.assertIn('API.vi.md', (ROOT/'README.md').read_text(encoding='utf-8'))
