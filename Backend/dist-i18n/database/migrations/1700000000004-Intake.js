"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Intake1700000000004 = void 0;
class Intake1700000000004 {
    async up(runner) {
        await runner.query(`CREATE TABLE intake_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, status varchar(40) NOT NULL DEFAULT 'DRAFT', completion_percent int NOT NULL DEFAULT 0, locked_at timestamptz, locked_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX intake_sessions_brand_idx ON intake_sessions (brand_id)`);
        await runner.query(`CREATE TABLE intake_answers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES intake_sessions(id) ON DELETE CASCADE, question_id uuid NOT NULL REFERENCES questions(id), value jsonb, updated_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (session_id, question_id))`);
        await runner.query(`CREATE INDEX intake_answers_question_idx ON intake_answers (question_id)`);
    }
    async down(runner) {
        await runner.query('DROP TABLE intake_answers');
        await runner.query('DROP TABLE intake_sessions');
    }
}
exports.Intake1700000000004 = Intake1700000000004;
//# sourceMappingURL=1700000000004-Intake.js.map