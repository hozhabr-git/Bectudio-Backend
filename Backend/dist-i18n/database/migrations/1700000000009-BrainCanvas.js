"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrainCanvas1700000000009 = void 0;
class BrainCanvas1700000000009 {
    async up(runner) {
        await runner.query(`ALTER TABLE team_invites ADD COLUMN IF NOT EXISTS role varchar(40) NOT NULL DEFAULT 'brand_member'`);
        await runner.query(`CREATE TABLE brain_canvases (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(200) NOT NULL,
        created_by uuid,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
        await runner.query(`CREATE TABLE brain_canvas_parts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        canvas_id uuid NOT NULL REFERENCES brain_canvases(id) ON DELETE CASCADE,
        name varchar(120) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (canvas_id, name)
      )`);
        await runner.query(`CREATE TABLE brain_canvas_files (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        canvas_id uuid NOT NULL REFERENCES brain_canvases(id) ON DELETE CASCADE,
        part_id uuid NOT NULL REFERENCES brain_canvas_parts(id) ON DELETE CASCADE,
        file_name varchar(255) NOT NULL,
        mime_type varchar(120) NOT NULL,
        byte_size int NOT NULL,
        content bytea NOT NULL,
        extracted_text text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
        await runner.query(`CREATE TABLE brain_canvas_brands (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        canvas_id uuid NOT NULL REFERENCES brain_canvases(id) ON DELETE CASCADE,
        brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (canvas_id, brand_id)
      )`);
        await runner.query(`CREATE TABLE brain_canvas_syncs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        file_id uuid NOT NULL REFERENCES brain_canvas_files(id) ON DELETE CASCADE,
        brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        knowledge_file_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (file_id, brand_id)
      )`);
    }
    async down(runner) {
        await runner.query('DROP TABLE brain_canvas_syncs');
        await runner.query('DROP TABLE brain_canvas_brands');
        await runner.query('DROP TABLE brain_canvas_files');
        await runner.query('DROP TABLE brain_canvas_parts');
        await runner.query('DROP TABLE brain_canvases');
        await runner.query('ALTER TABLE team_invites DROP COLUMN IF EXISTS role');
    }
}
exports.BrainCanvas1700000000009 = BrainCanvas1700000000009;
//# sourceMappingURL=1700000000009-BrainCanvas.js.map