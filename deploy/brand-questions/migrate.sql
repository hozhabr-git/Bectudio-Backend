\set ON_ERROR_STOP on
BEGIN;
LOCK TABLE questions, question_sections, intake_sessions, intake_answers IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE protected_questions ON COMMIT DROP AS SELECT id,to_jsonb(q) row FROM questions q;
CREATE TEMP TABLE protected_sections ON COMMIT DROP AS SELECT id,to_jsonb(s) row FROM question_sections s;
CREATE TEMP TABLE protected_sessions ON COMMIT DROP AS SELECT id,to_jsonb(i) row FROM intake_sessions i;
CREATE TEMP TABLE protected_answers ON COMMIT DROP AS SELECT id,to_jsonb(a) row FROM intake_answers a;
-- Preserve every existing session, answer and source question. Only definitions
-- are copied. New brand questionnaires start empty and reference the shared bank.
DO $$ BEGIN
  IF (SELECT count(*) FROM questions q JOIN intake_sessions i
      ON i.question_keys ? q.key JOIN brands b ON b.id=i.brand_id
      WHERE lower(b.name)='nazari') <> 95 THEN
    RAISE EXCEPTION 'Expected exactly 95 Nazari source questions';
  END IF;
  IF EXISTS (SELECT 1 FROM questions WHERE key LIKE 'SHARED_BRAND95_%') THEN
    RAISE EXCEPTION 'Shared bank already exists; do not repeat this migration';
  END IF;
END $$;

CREATE TEMP TABLE source_questions ON COMMIT DROP AS
SELECT q.* FROM questions q JOIN intake_sessions i ON i.question_keys ? q.key
JOIN brands b ON b.id=i.brand_id WHERE lower(b.name)='nazari';

INSERT INTO question_sections (id,key,title,description,order_index,is_required,is_active)
SELECT gen_random_uuid(),replace(s.key,'NAZARI_BRAIN_202612_','SHARED_BRAND95_'),
       s.title,s.description,s.order_index,s.is_required,s.is_active
FROM question_sections s WHERE s.id IN (SELECT section_id FROM source_questions);

INSERT INTO questions (id,section_id,key,question_text,help_text,input_type,is_required,is_active,order_index,validation_schema)
SELECT gen_random_uuid(),s.id,replace(q.key,'NAZARI_BRAIN_202612_','SHARED_BRAND95_'),
       q.question_text,q.help_text,q.input_type,q.is_required,q.is_active,q.order_index,q.validation_schema
FROM source_questions q JOIN question_sections old ON old.id=q.section_id
JOIN question_sections s ON s.key=replace(old.key,'NAZARI_BRAIN_202612_','SHARED_BRAND95_');

CREATE FUNCTION public.shared_brand_question_keys() RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT jsonb_agg(q.key ORDER BY s.order_index,q.order_index,q.key)
 FROM questions q JOIN question_sections s ON s.id=q.section_id
 WHERE q.key LIKE 'SHARED_BRAND95_%'
$$;
ALTER TABLE intake_sessions ALTER COLUMN question_keys SET DEFAULT public.shared_brand_question_keys();

INSERT INTO intake_sessions (id,brand_id,status,completion_percent,question_keys)
SELECT gen_random_uuid(),b.id,'DRAFT',0,public.shared_brand_question_keys()
FROM brands b WHERE lower(b.name)<>'nazari';

DO $$ BEGIN
 IF jsonb_array_length(public.shared_brand_question_keys()) <> 95 THEN
   RAISE EXCEPTION 'Shared bank must contain 95 questions';
 END IF;
 IF EXISTS(SELECT 1 FROM protected_questions o LEFT JOIN questions q USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(q))
 OR EXISTS(SELECT 1 FROM protected_sections o LEFT JOIN question_sections s USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(s))
 OR EXISTS(SELECT 1 FROM protected_sessions o LEFT JOIN intake_sessions i USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(i))
 OR EXISTS(SELECT 1 FROM protected_answers o LEFT JOIN intake_answers a USING(id) WHERE o.row IS DISTINCT FROM to_jsonb(a))
 THEN RAISE EXCEPTION 'Existing data changed; refusing migration'; END IF;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
