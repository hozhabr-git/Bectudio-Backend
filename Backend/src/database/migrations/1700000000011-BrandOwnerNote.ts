import { MigrationInterface, QueryRunner } from 'typeorm';

export class BrandOwnerNote1700000000011 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE brands ADD COLUMN owner_note text`);
    await runner.query(`ALTER TABLE brands ADD COLUMN owner_note_updated_at timestamptz`);
    await runner.query(`ALTER TABLE brands ADD COLUMN owner_note_updated_by uuid`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE brands DROP COLUMN owner_note_updated_by`);
    await runner.query(`ALTER TABLE brands DROP COLUMN owner_note_updated_at`);
    await runner.query(`ALTER TABLE brands DROP COLUMN owner_note`);
  }
}
