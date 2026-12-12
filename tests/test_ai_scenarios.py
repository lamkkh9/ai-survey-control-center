import json
import asyncio
import os
import unittest
from unittest.mock import Mock, patch
from fastapi import HTTPException
from fastapi import FastAPI
from app.routers import ai_scenarios as ai

class AiDraftTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads((ai.ROOT / 'examples/scenario-e2e.json').read_text(encoding='utf-8'))
        for node in self.doc['nodes']:
            if node['type'] != 'START':
                for key in ('waitBefore', 'waitAfter'):
                    node['config'][key] = {'min': '0', 'max': '0', 'random': False}
        self.raw = json.dumps({'message': 'Bản nháp', 'document_json': json.dumps(self.doc), 'questions': [], 'warnings': ['Kiểm thử máy thật trước khi chạy.']})

    def test_valid_draft_and_no_saved_identity(self):
        self.doc['id'] = 'old-server-id'
        raw = json.dumps({'message': 'OK', 'document_json': json.dumps(self.doc), 'questions': [], 'warnings': []})
        draft = ai.validate_draft(raw)
        self.assertIsNone(draft['document']['id'])
        self.assertEqual(draft['document']['nodes'], self.doc['nodes'])

    def test_invalid_graph_card_and_configuration_rejected(self):
        for kind in ('unknown', 'port', 'config', 'json'):
            doc = json.loads(json.dumps(self.doc))
            if kind == 'unknown': doc['nodes'][1]['type'] = 'FAKE_CARD'
            if kind == 'port': doc['edges'][0]['fromPort'] = 'FAKE_PORT'
            if kind == 'config': doc['nodes'][1]['config'] = {}
            raw = '{' if kind == 'json' else json.dumps({'message': 'OK', 'document_json': json.dumps(doc), 'questions': [], 'warnings': []})
            with self.subTest(kind=kind), self.assertRaises(HTTPException) as error:
                ai.validate_draft(raw)
            self.assertEqual(error.exception.status_code, 502)

    def test_questions_without_document(self):
        result = ai.validate_draft(json.dumps({'message': 'Cần thông tin', 'document_json': None, 'questions': ['Package nào?'], 'warnings': []}))
        self.assertIsNone(result['document'])
        self.assertEqual(result['questions'], ['Package nào?'])

    def test_both_provider_protocols(self):
        with patch.dict(os.environ, {'OPENAI_API_KEY': 'test-secret', 'OPENAI_MODEL': 'test-model', 'GEMINI_API_KEY': 'test-secret', 'GEMINI_MODEL': 'test-model'}):
            for provider in ('openai', 'gemini'):
                payload = {'status': 'completed', 'output': [{'content': [{'type': 'output_text', 'text': self.raw}]}]} if provider == 'openai' else {'candidates': [{'finishReason': 'STOP', 'content': {'parts': [{'text': self.raw}]}}]}
                response = Mock(status_code=200, content=b'test')
                response.json.return_value = payload
                with self.subTest(provider=provider), patch.object(ai.requests, 'post', return_value=response) as post:
                    result = ai.generate(ai.GenerateRequest(provider=provider, prompt='Tạo kịch bản'))
                    self.assertEqual(result['document']['name'], self.doc['name'])
                    args, kwargs = post.call_args
                    self.assertNotIn('test-secret', args[0])
                    self.assertFalse(kwargs['allow_redirects'])
                    self.assertNotIn('tools', kwargs['json'])
                    if provider == 'openai': self.assertFalse(kwargs['json']['store'])

    def test_provider_errors_never_expose_key_or_body(self):
        with patch.dict(os.environ, {'OPENAI_API_KEY': 'test-secret', 'OPENAI_MODEL': 'test-model'}), patch.object(ai.requests, 'post', return_value=Mock(status_code=401, text='test-secret')):
            with self.assertRaises(HTTPException) as error:
                ai.call_provider('openai', [{'role': 'user', 'content': 'hello'}])
            self.assertNotIn('test-secret', error.exception.detail)

    def test_redaction_and_context_opt_in(self):
        context = {'variables': [{'name': 'PASSWORD', 'value': 'secret'}, {'name': 'account', 'type': 'Dynamic Account', 'value': 'private'}, {'name': 'APP', 'value': 'com.example'}], 'headers': {'Authorization': 'secret'}}
        with patch.object(ai, 'call_provider', return_value=self.raw) as provider:
            ai.generate(ai.GenerateRequest(provider='openai', prompt='Tạo mới'))
            self.assertEqual(provider.call_args.args[1][-1]['content'], 'Tạo mới')
            ai.generate(ai.GenerateRequest(provider='openai', prompt='Sửa', current_document=context))
            sent = provider.call_args.args[1][-1]['content']
            self.assertNotIn('secret', sent)
            self.assertNotIn('private', sent)
            self.assertIn('com.example', sent)
        self.assertEqual(context['variables'][0]['value'], 'secret')

    def test_missing_configuration_and_limits(self):
        with patch.dict(os.environ, {'GEMINI_API_KEY': '', 'GEMINI_MODEL': ''}):
            self.assertFalse(ai.providers()['gemini']['configured'])
            with self.assertRaises(HTTPException) as error:
                ai.call_provider('gemini', [])
            self.assertEqual(error.exception.status_code, 503)
        with self.assertRaises(HTTPException) as error:
            ai.generate(ai.GenerateRequest(provider='openai', prompt='Sửa', current_document={'text': 'a' * 100001}))
        self.assertEqual(error.exception.status_code, 413)

    def test_incomplete_provider_response_rejected(self):
        response = Mock(status_code=200, content=b'test')
        response.json.return_value = {'status': 'incomplete', 'output': []}
        with patch.dict(os.environ, {'OPENAI_API_KEY': 'test-secret', 'OPENAI_MODEL': 'test-model'}), patch.object(ai.requests, 'post', return_value=response):
            with self.assertRaises(HTTPException) as error:
                ai.call_provider('openai', [])
            self.assertEqual(error.exception.status_code, 502)

    def test_http_generate_validation_and_authentication(self):
        app = FastAPI()
        app.include_router(ai.router)
        async def request(payload):
            sent = []
            async def receive():
                return {'type': 'http.request', 'body': json.dumps(payload).encode(), 'more_body': False}
            async def send(message): sent.append(message)
            path = '/api/v1/ai-scenarios/generate'
            await app({'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1', 'method': 'POST',
                       'scheme': 'http', 'path': path, 'raw_path': path.encode(), 'query_string': b'', 'root_path': '',
                       'headers': [(b'content-type', b'application/json')], 'server': ('test', 80), 'client': ('test', 1)}, receive, send)
            return next(m['status'] for m in sent if m['type'] == 'http.response.start'), json.loads(b''.join(m.get('body', b'') for m in sent if m['type'] == 'http.response.body'))
        app.dependency_overrides[ai.verify_admin_key] = lambda: True
        with patch.object(ai, 'call_provider', return_value=self.raw) as provider:
            status, result = asyncio.run(request({'provider': 'openai', 'prompt': 'Tạo kịch bản'}))
            self.assertEqual(status, 200)
            self.assertIsNone(result['document']['id'])
            self.assertEqual(asyncio.run(request({'provider': 'unknown', 'prompt': 'hello'}))[0], 422)
            self.assertEqual(provider.call_count, 1)
            def deny(): raise HTTPException(401, 'Unauthorized')
            app.dependency_overrides[ai.verify_admin_key] = deny
            self.assertEqual(asyncio.run(request({'provider': 'openai', 'prompt': 'hello'}))[0], 401)
            self.assertEqual(provider.call_count, 1)

if __name__ == '__main__': unittest.main()
