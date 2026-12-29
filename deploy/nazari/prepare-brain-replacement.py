#!/usr/bin/env python3
"""Generate a one-time, brand-scoped transactional import from reviewed PDF data.
Back up the target PostgreSQL database before executing the resulting SQL.
"""
import argparse, json
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('input');parser.add_argument('output');args=parser.parse_args()
data=json.loads(Path(args.input).read_text());entries=data['entries']
assert len(entries)==95 and [e['number'] for e in entries]==list(range(1,96))
assert len({e['key'] for e in entries})==95 and all(e['answer'].strip() and len(e['answer'])<=20000 for e in entries)
for e in entries:
 e['helpText']='منبع: مغز برند نظری (سه لایه)، صفحات '+ '، '.join(str(p) for p in e['sourcePages'])
payload="'"+json.dumps(entries,ensure_ascii=False).replace("'","''")+"'"
brand='861253a7-14f3-4c8b-b742-a851b3278ede'
sql=f"""BEGIN;
SET LOCAL lock_timeout='10s';
SELECT pg_advisory_xact_lock(hashtext('nazari-brain-pdf-202612'));
CREATE TEMP TABLE pdf_import ON COMMIT DROP AS SELECT * FROM jsonb_to_recordset({payload}::jsonb) AS e(number int,key text,"sectionKey" text,"sectionTitle" text,"questionText" text,answer text,"sourcePages" jsonb,"helpText" text);
DO $$ BEGIN
 IF (SELECT count(*) FROM pdf_import)<>95 THEN RAISE EXCEPTION 'Expected 95 PDF entries'; END IF;
 IF NOT EXISTS(SELECT 1 FROM brands WHERE id='{brand}') THEN RAISE EXCEPTION 'Nazari brand missing'; END IF;
 IF (SELECT count(*) FROM intake_sessions WHERE brand_id='{brand}')<>1 THEN RAISE EXCEPTION 'Expected exactly one current Nazari session; inspect before importing'; END IF;
 IF EXISTS(SELECT 1 FROM intake_sessions WHERE brand_id='{brand}' AND question_keys IS NOT NULL) THEN RAISE EXCEPTION 'Custom questionnaire already installed; refusing to overwrite later edits'; END IF;
END $$;
SELECT id FROM intake_sessions WHERE brand_id='{brand}' FOR UPDATE;
INSERT INTO question_sections (key,title,description,order_index,is_required)
 SELECT "sectionKey", "sectionTitle", 'مغز برند نظری — سند سه لایه، آذر ۱۴۰۵',min(number),true FROM pdf_import GROUP BY "sectionKey","sectionTitle"
 ON CONFLICT (key) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,order_index=EXCLUDED.order_index;
INSERT INTO questions (section_id,key,question_text,help_text,input_type,is_required,order_index,validation_schema)
 SELECT s.id,e.key,e."questionText",e."helpText",'textarea',true,e.number,jsonb_build_object('sourcePages',e."sourcePages",'sourceDocument','nazari-brand-brain-dec2026.pdf')
 FROM pdf_import e JOIN question_sections s ON s.key=e."sectionKey"
 ON CONFLICT (key) DO UPDATE SET question_text=EXCLUDED.question_text,help_text=EXCLUDED.help_text,section_id=EXCLUDED.section_id,order_index=EXCLUDED.order_index,validation_schema=EXCLUDED.validation_schema;
DELETE FROM intake_answers WHERE session_id IN(SELECT id FROM intake_sessions WHERE brand_id='{brand}');
INSERT INTO intake_answers (session_id,question_id,value,updated_by)
 SELECT s.id,q.id,jsonb_build_object('text',e.answer),b.created_by FROM pdf_import e JOIN questions q ON q.key=e.key CROSS JOIN intake_sessions s JOIN brands b ON b.id=s.brand_id WHERE s.brand_id='{brand}';
UPDATE intake_sessions SET question_keys=(SELECT jsonb_agg(key ORDER BY number) FROM pdf_import),status='DRAFT',completion_percent=100,locked_at=NULL,locked_by=NULL,updated_at=now() WHERE brand_id='{brand}';
DO $$ BEGIN
 IF (SELECT count(*) FROM intake_answers a JOIN intake_sessions s ON s.id=a.session_id WHERE s.brand_id='{brand}')<>95 THEN RAISE EXCEPTION 'Answer count validation failed'; END IF;
END $$;
COMMIT;
"""
Path(args.output).write_text(sql);Path(args.output).chmod(0o600)
print('Prepared 95 questions and answers for Nazari only; import refuses a second replacement.')
