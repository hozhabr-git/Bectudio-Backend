import { MigrationInterface, QueryRunner } from 'typeorm';

export class OwnerNoteHistory1700000000012 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE intake_sessions ADD COLUMN question_keys jsonb`);
    await runner.query(`CREATE TABLE brand_owner_notes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
      session_id uuid NOT NULL REFERENCES intake_sessions(id) ON DELETE CASCADE,
      created_by uuid REFERENCES users(id),
      text text NOT NULL DEFAULT '', source varchar(20) NOT NULL DEFAULT 'text', source_text text NOT NULL DEFAULT '',
      attachments jsonb NOT NULL DEFAULT '[]', matches jsonb NOT NULL DEFAULT '[]',
      status varchar(20) NOT NULL DEFAULT 'PENDING', error text,
      revision int NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX brand_owner_notes_brand_created ON brand_owner_notes (brand_id, created_at DESC)`);
    // Preserve the previous single-note field as a manageable historical entry.
    await runner.query(`INSERT INTO brand_owner_notes (brand_id, session_id, created_by, text, source_text, status, created_at)
      SELECT b.id, s.id, b.owner_note_updated_by, b.owner_note, b.owner_note, 'UNMATCHED', coalesce(b.owner_note_updated_at,now())
      FROM brands b JOIN LATERAL (SELECT id FROM intake_sessions WHERE brand_id=b.id ORDER BY created_at DESC LIMIT 1) s ON true
      WHERE btrim(coalesce(b.owner_note,''))<>''`);
  }
  async down(runner: QueryRunner) {
    await runner.query('DROP TABLE brand_owner_notes');
    await runner.query('ALTER TABLE intake_sessions DROP COLUMN question_keys');
  }
}
