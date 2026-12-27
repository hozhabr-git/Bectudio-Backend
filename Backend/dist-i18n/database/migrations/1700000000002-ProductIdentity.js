"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductIdentity1700000000002 = void 0;
class ProductIdentity1700000000002 {
    async up(runner) {
        await runner.query(`CREATE TYPE users_global_role_enum AS ENUM ('registered_user', 'platform_owner', 'supervisor', 'internal_specialist')`);
        await runner.query(`ALTER TABLE users ADD COLUMN "passwordAlgo" varchar(16) NOT NULL DEFAULT 'argon2'`);
        await runner.query(`ALTER TABLE users ADD COLUMN "authUserId" uuid UNIQUE`);
        await runner.query(`ALTER TABLE users ADD COLUMN "globalRole" users_global_role_enum NOT NULL DEFAULT 'registered_user'`);
        await runner.query(`UPDATE users SET "globalRole" = 'platform_owner' WHERE role = 'admin'`);
        await runner.query(`CREATE INDEX users_global_role_idx ON users ("globalRole")`);
        await runner.query(`CREATE TABLE refresh_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, "tokenHash" varchar(64) NOT NULL UNIQUE, "expiresAt" timestamptz NOT NULL, "revokedAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX refresh_tokens_user_idx ON refresh_tokens ("userId")`);
        await runner.query(`CREATE TABLE brands (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(200) NOT NULL, industry varchar(200), website varchar(500), status varchar(40) NOT NULL DEFAULT 'CREATED', created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX brands_created_by_idx ON brands (created_by)`);
        await runner.query(`CREATE TABLE plans (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL UNIQUE, price numeric(12,2), currency varchar(8) NOT NULL DEFAULT 'USD', duration_days int, included_modules jsonb NOT NULL DEFAULT '[]', included_agents jsonb NOT NULL DEFAULT '[]', is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE TABLE brand_memberships (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, role varchar(40) NOT NULL, status varchar(40) NOT NULL DEFAULT 'ACTIVE', invited_by uuid REFERENCES users(id), expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (brand_id, user_id, role))`);
        await runner.query(`CREATE INDEX brand_memberships_user_idx ON brand_memberships (user_id)`);
        await runner.query(`CREATE TABLE brand_entitlements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, plan_id uuid NOT NULL REFERENCES plans(id), source varchar(40) NOT NULL, status varchar(40) NOT NULL DEFAULT 'ACTIVE', starts_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz, granted_by uuid REFERENCES users(id), manual_reference varchar(200), internal_note text, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX brand_entitlements_brand_idx ON brand_entitlements (brand_id, status)`);
        await runner.query(`CREATE TABLE access_keys (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key_hash varchar(64) NOT NULL UNIQUE, key_prefix varchar(32) NOT NULL, type varchar(40) NOT NULL, status varchar(40) NOT NULL DEFAULT 'ACTIVE', target_email varchar(254), target_brand_id uuid REFERENCES brands(id), target_role varchar(40), plan_id uuid REFERENCES plans(id), max_redemptions int NOT NULL DEFAULT 1, redeemed_count int NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL, redeemed_by uuid REFERENCES users(id), redeemed_at timestamptz, created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX access_keys_prefix_idx ON access_keys (key_prefix)`);
    }
    async down(runner) {
        await runner.query('DROP TABLE access_keys');
        await runner.query('DROP TABLE brand_entitlements');
        await runner.query('DROP TABLE brand_memberships');
        await runner.query('DROP TABLE plans');
        await runner.query('DROP TABLE brands');
        await runner.query('DROP TABLE refresh_tokens');
        await runner.query('DROP INDEX users_global_role_idx');
        await runner.query('ALTER TABLE users DROP COLUMN "globalRole"');
        await runner.query('ALTER TABLE users DROP COLUMN "authUserId"');
        await runner.query('ALTER TABLE users DROP COLUMN "passwordAlgo"');
        await runner.query('DROP TYPE users_global_role_enum');
    }
}
exports.ProductIdentity1700000000002 = ProductIdentity1700000000002;
//# sourceMappingURL=1700000000002-ProductIdentity.js.map