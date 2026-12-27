"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DemoRequests1700000000006 = void 0;
class DemoRequests1700000000006 {
    async up(runner) {
        await runner.query(`CREATE TABLE demo_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, email varchar(254) NOT NULL, message text, status varchar(40) NOT NULL DEFAULT 'PENDING', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX demo_requests_user_idx ON demo_requests (user_id, status)`);
        await runner.query(`CREATE UNIQUE INDEX demo_requests_one_pending_idx ON demo_requests (user_id) WHERE status = 'PENDING'`);
    }
    async down(runner) {
        await runner.query('DROP TABLE demo_requests');
    }
}
exports.DemoRequests1700000000006 = DemoRequests1700000000006;
//# sourceMappingURL=1700000000006-DemoRequests.js.map