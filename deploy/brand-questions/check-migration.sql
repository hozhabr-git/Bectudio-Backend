\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database() <> 'bextudio_brand_questions_stage' THEN RAISE EXCEPTION 'Staging database required'; END IF;
END $$;
CREATE TEMP TABLE original_questions AS SELECT id,to_jsonb(q) row FROM questions q;
CREATE TEMP TABLE original_sections AS SELECT id,to_jsonb(s) row FROM question_sections s;
CREATE TEMP TABLE original_sessions AS SELECT id,to_jsonb(i) row FROM intake_sessions i;
CREATE TEMP TABLE original_answers AS SELECT id,to_jsonb(a) row FROM intake_answers a;
\i /tmp/brand-questions-migrate.sql
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM original_questions o LEFT JOIN questions q USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(q))
 OR EXISTS(SELECT 1 FROM original_sections o LEFT JOIN question_sections s USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(s))
 OR EXISTS(SELECT 1 FROM original_sessions o LEFT JOIN intake_sessions i USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(i))
 OR EXISTS(SELECT 1 FROM original_answers o LEFT JOIN intake_answers a USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(a))
 THEN RAISE EXCEPTION 'Existing data changed'; END IF;
 IF (SELECT count(*) FROM questions WHERE key LIKE 'SHARED_BRAND95_%')<>95 THEN RAISE EXCEPTION 'Expected 95 copied questions'; END IF;
 IF EXISTS (
   SELECT 1 FROM questions q JOIN questions source ON source.key=replace(q.key,'SHARED_BRAND95_','NAZARI_BRAIN_202612_')
   WHERE q.key LIKE 'SHARED_BRAND95_%' AND
   (to_jsonb(q)-ARRAY['id','key','section_id','created_at','updated_at']) IS DISTINCT FROM
   (to_jsonb(source)-ARRAY['id','key','section_id','created_at','updated_at'])
 ) THEN RAISE EXCEPTION 'Copied content differs'; END IF;
 IF EXISTS (
   SELECT 1 FROM brands b JOIN LATERAL (SELECT * FROM intake_sessions WHERE brand_id=b.id ORDER BY created_at DESC LIMIT 1) i ON true
   WHERE jsonb_array_length(i.question_keys)<>95 OR (lower(b.name)<>'nazari' AND i.question_keys<>shared_brand_question_keys())
 ) THEN RAISE EXCEPTION 'A brand does not have the 95-question bank'; END IF;
 IF EXISTS(SELECT 1 FROM intake_answers a JOIN intake_sessions i ON i.id=a.session_id
           WHERE i.question_keys=shared_brand_question_keys()) THEN RAISE EXCEPTION 'Answers were copied'; END IF;
END $$;
-- Exercise future-session defaults and admin-copy independence without keeping fixtures.
BEGIN;
INSERT INTO intake_sessions(brand_id) SELECT id FROM brands WHERE lower(name)='kondor';
DO $$ BEGIN
 IF (SELECT question_keys FROM intake_sessions WHERE brand_id=(SELECT id FROM brands WHERE lower(name)='kondor') ORDER BY created_at DESC LIMIT 1)
    IS DISTINCT FROM shared_brand_question_keys() THEN RAISE EXCEPTION 'New-session default failed'; END IF;
END $$;
UPDATE questions SET question_text='Staging edit' WHERE key='SHARED_BRAND95_001';
DO $$ BEGIN
 IF (SELECT question_text FROM questions WHERE key='NAZARI_BRAIN_202612_001')='Staging edit' THEN RAISE EXCEPTION 'Nazari changed'; END IF;
END $$;
ROLLBACK;
SELECT 'PASS: original data preserved; 95 matching copies; all brands assigned; no answers copied; defaults and edits isolated' AS result;
