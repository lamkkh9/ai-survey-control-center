import unittest
from fastapi import HTTPException
from app.scenario_contract import validate_document, validate_execution

class ExecutionPreflightTests(unittest.TestCase):
    def doc(self, back_edge=False, kind='LOG'):
        edges = [{'id': 'a', 'from': 's', 'to': 'for', 'fromPort': 'TRUE'}, {'id': 'b', 'from': 'for', 'to': 'body', 'fromPort': 'LAP'}, {'id': 'c', 'from': 'for', 'to': 'end', 'fromPort': 'XONG'}]
        if back_edge: edges.append({'id': 'd', 'from': 'body', 'to': 'for', 'fromPort': 'TRUE'})
        return {'schemaVersion': 2, 'variables': [], 'nodes': [{'id': 's', 'type': 'START'}, {'id': 'for', 'type': 'LOOP_FOR', 'config': {}}, {'id': 'body', 'type': kind, 'config': {}}, {'id': 'end', 'type': 'END', 'config': {}}], 'edges': edges}

    def test_draft_can_save_but_missing_back_edge_cannot_run(self):
        doc = self.doc()
        validate_document(doc)
        with self.assertRaises(HTTPException) as error: validate_execution(doc)
        self.assertEqual(error.exception.status_code, 422)
        self.assertIn('body', error.exception.detail)
        self.assertIn('TRUE', error.exception.detail)

    def test_back_edge_break_and_end_are_valid(self):
        for doc in [self.doc(True), self.doc(kind='BREAK_LOOP'), self.doc(kind='END')]:
            self.assertEqual(validate_execution(doc), doc)

    def test_missing_done_and_unresolved_subroutine_block(self):
        doc = self.doc(True)
        doc['edges'] = [e for e in doc['edges'] if e['fromPort'] != 'XONG']
        with self.assertRaises(HTTPException) as error: validate_execution(doc)
        self.assertIn('XONG', error.exception.detail)
        doc = self.doc(True, 'CALL_SCENARIO')
        doc['nodes'][2]['config'] = {'targetType': 'subroutine', 'subroutine': 'missing'}
        with self.assertRaises(HTTPException) as error: validate_execution(doc)
        self.assertIn('body', error.exception.detail)

    def test_dynamic_path_syntax_is_checked_server_side(self):
        doc = self.doc(True, 'PARSE_JSON')
        doc['nodes'][2]['config'] = {'source': '{{accounts}}', 'extract': [{'path': '[{{acc_so}}].[username]', 'targetVar': 'USERNAME'}]}
        with self.assertRaises(HTTPException) as error: validate_execution(doc)
        self.assertIn('JSON', error.exception.detail)
        doc['nodes'][2]['config']['extract'][0]['path'] = '[{{acc_so}}].username'
        validate_execution(doc)

    def test_loop_limits_match_android(self):
        for kind, key in [('LOOP_FOR', 'count'), ('LOOP_WHILE', 'maxLoops')]:
            doc = self.doc(True)
            doc['nodes'][1]['type'] = kind
            for value in ['1000000', '1.5', '-1']:
                doc['nodes'][1]['config'][key] = value
                with self.assertRaises(HTTPException) as error:
                    validate_execution(doc)
                self.assertIn(key, error.exception.detail)
            for value in ['100000', '{{limit}}']:
                doc['nodes'][1]['config'][key] = value
                validate_execution(doc)
