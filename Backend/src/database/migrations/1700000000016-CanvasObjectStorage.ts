import { MigrationInterface, QueryRunner } from 'typeorm';
export class CanvasObjectStorage1700000000016 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query('ALTER TABLE brain_canvas_files ADD COLUMN IF NOT EXISTS storage_path text');
    await queryRunner.query('ALTER TABLE brain_canvas_files ALTER COLUMN content DROP NOT NULL');
  }
  async down(queryRunner: QueryRunner) {
    const [row] = await queryRunner.query('SELECT count(*)::int AS count FROM brain_canvas_files WHERE content IS NULL');
    if (row.count) throw new Error('Restore canvas object bytes before rolling back storage');
    await queryRunner.query('ALTER TABLE brain_canvas_files ALTER COLUMN content SET NOT NULL');
    await queryRunner.query('ALTER TABLE brain_canvas_files DROP COLUMN storage_path');
  }
}
