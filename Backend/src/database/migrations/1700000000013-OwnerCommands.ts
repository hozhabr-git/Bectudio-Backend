import { MigrationInterface, QueryRunner } from 'typeorm';

export class OwnerCommands1700000000013 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`ALTER TABLE brand_owner_notes ADD COLUMN reply text NOT NULL DEFAULT ''`);
  }
  async down(runner: QueryRunner) {
    await runner.query('ALTER TABLE brand_owner_notes DROP COLUMN reply');
  }
}
