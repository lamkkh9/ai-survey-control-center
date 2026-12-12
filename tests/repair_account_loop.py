"""Repair the reported missing back-edge without exposing account data."""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.database import SessionLocal
from app.models import Scenario
from app.scenario_contract import validate_document
from app.routers.scenario import _save_scenario_file, SCENARIO_DIR

def main():
    loop_id = 'node-1791904804363-e0vmz'
    log_id = 'node-1791905193710-jdg93'
    with SessionLocal() as db:
        rows = db.query(Scenario).all()
        matches = []
        for row in rows:
            doc = json.loads(row.document)
            by_id = {n['id']: n for n in doc['nodes']}
            if loop_id in by_id and log_id in by_id:
                matches.append((row, doc, by_id))
        if len(matches) != 1:
            raise RuntimeError('Expected exactly one matching scenario; no changes made.')
        row, doc, by_id = matches[0]
        assert by_id[loop_id]['type'] == 'LOOP_FOR' and by_id[log_id]['type'] == 'LOG'
        outgoing = [e for e in doc['edges'] if e['from'] == log_id and e.get('fromPort', 'TRUE') == 'TRUE']
        if outgoing:
            if len(outgoing) == 1 and outgoing[0]['to'] == loop_id:
                print('Already repaired.')
                return
            raise RuntimeError('LOG already has a different connection; no changes made.')
        backup_dir = SCENARIO_DIR / 'backups'
        backup_dir.mkdir(exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        (backup_dir / f'{row.id}-before-for-back-edge-{stamp}.json').write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding='utf-8')
        doc['edges'].append({'id': f'edge-{log_id}-TRUE-{loop_id}', 'from': log_id, 'fromPort': 'TRUE', 'to': loop_id})
        validate_document(doc)
        row.document = json.dumps(doc, ensure_ascii=False)
        row.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
        db.commit()
        _save_scenario_file(row.id, doc)
        assert json.loads((SCENARIO_DIR / f'{row.id}.json').read_text(encoding='utf-8'))['edges'] == doc['edges']
        print(f'Repaired scenario {row.id}: LOG TRUE -> LOOP_FOR. Original backed up; other nodes/config unchanged.')

if __name__ == '__main__': main()
