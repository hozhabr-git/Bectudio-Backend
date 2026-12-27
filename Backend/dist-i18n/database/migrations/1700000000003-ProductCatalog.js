"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductCatalog1700000000003 = void 0;
class ProductCatalog1700000000003 {
    async up(runner) {
        await runner.query(`CREATE TABLE agents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key varchar(80) NOT NULL UNIQUE, name varchar(200) NOT NULL, description text, required_modules jsonb NOT NULL DEFAULT '[]', is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE TABLE question_sections (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key varchar(80) NOT NULL UNIQUE, title varchar(200) NOT NULL, description text, order_index int NOT NULL, is_required boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE TABLE questions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), section_id uuid NOT NULL REFERENCES question_sections(id) ON DELETE CASCADE, key varchar(120) NOT NULL UNIQUE, question_text text NOT NULL, help_text text, input_type varchar(40) NOT NULL, is_required boolean NOT NULL DEFAULT true, order_index int NOT NULL, validation_schema jsonb, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX questions_section_idx ON questions (section_id)`);
    }
    async down(runner) {
        await runner.query('DROP TABLE questions');
        await runner.query('DROP TABLE question_sections');
        await runner.query('DROP TABLE agents');
    }
}
exports.ProductCatalog1700000000003 = ProductCatalog1700000000003;
//# sourceMappingURL=1700000000003-ProductCatalog.js.map