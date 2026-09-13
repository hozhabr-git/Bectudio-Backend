import { MigrationInterface, QueryRunner } from 'typeorm';
export class InitialUsers1700000000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TYPE users_role_enum AS ENUM ('admin', 'user')`);
    await runner.query(
      `CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(254) NOT NULL UNIQUE, name varchar(100) NOT NULL, "passwordHash" varchar NOT NULL, role users_role_enum NOT NULL DEFAULT 'user', "tokenVersion" integer NOT NULL DEFAULT 0, "createdAt" timestamptz NOT NULL DEFAULT now())`,
    );
    await runner.query(`CREATE INDEX users_created_at_id_idx ON users ("createdAt", id)`);
    await runner.query(`CREATE INDEX users_role_idx ON users (role)`);
  }
  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE users');
    await runner.query('DROP TYPE users_role_enum');
  }
}
