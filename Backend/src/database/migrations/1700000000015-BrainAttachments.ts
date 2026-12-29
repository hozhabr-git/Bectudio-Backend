import { MigrationInterface, QueryRunner } from "typeorm";
export class BrainAttachments1700000000015 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`CREATE TABLE brain_attachments (
      id uuid PRIMARY KEY, brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
      question_id uuid REFERENCES questions(id), title varchar(200) NOT NULL,
      kind varchar(30) NOT NULL, description text NOT NULL DEFAULT '', extracted_text text NOT NULL,
      file jsonb NOT NULL, revision integer NOT NULL DEFAULT 1,
      created_by uuid REFERENCES users(id), updated_by uuid REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(
      "CREATE INDEX brain_attachments_brand ON brain_attachments(brand_id,created_at)",
    );
  }
  async down(queryRunner: QueryRunner) {
    await queryRunner.query("DROP TABLE brain_attachments");
  }
}
