import json
import unittest
from pathlib import Path
from fastapi import HTTPException
from app.scenario_contract import validate_execution


class CharacterSplitTests(unittest.TestCase):
    def document(self, **config):
        return {'schemaVersion': 2, 'variables': [], 'nodes': [
            {'id': 's', 'type': 'START'},
            {'id': 'split', 'type': 'SPLIT_TEXT', 'config': {
                'mode': 'characters', 'source': 'ABCDE', 'chunkSize': '2', 'targetVar': 'chunk', **config}},
            {'id': 'end', 'type': 'END', 'config': {}}],
            'edges': [{'from': 's', 'to': 'split', 'fromPort': 'TRUE'},
                      {'from': 'split', 'to': 'end', 'fromPort': 'TRUE'},
                      {'from': 'split', 'to': 'end', 'fromPort': 'HET_DONG'}]}

    def test_user_sizes_and_runtime_variable_are_accepted(self):
        for size in ('1', '2', '3', '4', '100000', '{{group_size}}'):
            with self.subTest(size=size):
                validate_execution(self.document(chunkSize=size))

    def test_invalid_size_or_output_names_are_rejected_before_dispatch(self):
        invalid = [{'chunkSize': value} for value in ('0', '-1', '1.5', '100001', '', 'NaN', 'Infinity')]
        invalid += [{'targetVar': ''}, {'targetVar': None}, {'targetVar': 'invalid name'}, {'countVar': 'chunk'}, {'countVar': 'bad name'}, {'mode': 'unknown'}, {'mode': []}]
        for config in invalid:
            with self.subTest(config=config), self.assertRaises(HTTPException) as error:
                validate_execution(self.document(**config))
            self.assertEqual(error.exception.status_code, 422)

    def test_character_sample_passes_backend_preflight(self):
        document = json.loads((Path(__file__).resolve().parents[1] / 'examples/split-characters.json').read_text(encoding='utf-8'))
        validate_execution(document)
