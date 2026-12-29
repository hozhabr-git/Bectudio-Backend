import { MigrationInterface, QueryRunner } from 'typeorm';

export class BrandStudioVisibility1700000000014 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE brands ADD COLUMN studio_visibility jsonb NOT NULL DEFAULT '{}'`);
  }
  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE brands DROP COLUMN studio_visibility');
  }
}
