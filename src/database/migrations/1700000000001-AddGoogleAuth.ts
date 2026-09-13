import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGoogleAuth1700000000001 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE users ADD COLUMN "googleId" varchar(64) UNIQUE`);
    await runner.query(`ALTER TABLE users ALTER COLUMN "passwordHash" DROP NOT NULL`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE users ALTER COLUMN "passwordHash" SET NOT NULL`);
    await runner.query(`ALTER TABLE users DROP COLUMN "googleId"`);
  }
}
