import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from fastapi import HTTPException
from app import scenario_contract as contract

class ContractRefreshTests(unittest.TestCase):
    def document(self, kind='BREAK_LOOP'):
        return {'schemaVersion': 2, 'name': 'Contract refresh', 'variables': [],
                'nodes': [{'id': 'start', 'type': 'START'}, {'id': 'break', 'type': kind, 'config': {}}], 'edges': []}

    def test_running_validator_refreshes_after_schema_update(self):
        original = json.loads(json.dumps(contract.SCHEMA))
        enum = original['properties']['nodes']['items']['properties']['type']['enum']
        enum.remove('BREAK_LOOP')
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'schema.json'
            path.write_text(json.dumps(original), encoding='utf-8')
            with patch.object(contract, 'SCHEMA_PATH', path):
                with self.assertRaises(HTTPException) as error:
                    contract.validate_document(self.document())
                self.assertEqual(error.exception.status_code, 422)
                self.assertIn('BREAK_LOOP', error.exception.detail)
                self.assertIn('break', error.exception.detail)
                enum.append('BREAK_LOOP')
                path.write_text(json.dumps(original), encoding='utf-8')
                self.assertEqual(contract.validate_document(self.document()), self.document())
                self.assertIs(contract.get_schema(), contract.get_schema())

    def test_invalid_schema_is_not_silently_accepted(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'schema.json'
            path.write_text('{', encoding='utf-8')
            with patch.object(contract, 'SCHEMA_PATH', path), self.assertRaises(HTTPException) as error:
                contract.validate_document(self.document())
            self.assertEqual(error.exception.status_code, 503)

    def test_unknown_type_still_fails_with_specific_card(self):
        with self.assertRaises(HTTPException) as error:
            contract.validate_document(self.document('NOT_A_CARD'))
        self.assertEqual(error.exception.status_code, 422)
        self.assertIn('NOT_A_CARD', error.exception.detail)

if __name__ == '__main__': unittest.main()
