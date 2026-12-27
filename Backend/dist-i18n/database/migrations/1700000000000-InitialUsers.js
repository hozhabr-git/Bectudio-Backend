"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InitialUsers1700000000000 = void 0;
class InitialUsers1700000000000 {
    async up(runner) {
        await runner.query(`CREATE TYPE users_role_enum AS ENUM ('admin', 'user')`);
        await runner.query(`CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(254) NOT NULL UNIQUE, name varchar(100) NOT NULL, "passwordHash" varchar NOT NULL, role users_role_enum NOT NULL DEFAULT 'user', "tokenVersion" integer NOT NULL DEFAULT 0, "createdAt" timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX users_created_at_id_idx ON users ("createdAt", id)`);
        await runner.query(`CREATE INDEX users_role_idx ON users (role)`);
    }
    async down(runner) {
        await runner.query('DROP TABLE users');
        await runner.query('DROP TYPE users_role_enum');
    }
}
exports.InitialUsers1700000000000 = InitialUsers1700000000000;
//# sourceMappingURL=1700000000000-InitialUsers.js.map