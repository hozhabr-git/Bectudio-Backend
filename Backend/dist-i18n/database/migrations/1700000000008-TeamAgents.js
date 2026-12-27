"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamAgents1700000000008 = void 0;
class TeamAgents1700000000008 {
    async up(runner) {
        await runner.query(`CREATE TABLE brand_member_agents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        agent_key varchar(80) NOT NULL,
        assigned_by uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (brand_id, user_id, agent_key)
      )`);
        await runner.query(`CREATE TABLE team_invites (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        email varchar(254) NOT NULL,
        name varchar(100),
        token_hash varchar(64) NOT NULL UNIQUE,
        agent_keys jsonb NOT NULL DEFAULT '[]',
        status varchar(40) NOT NULL DEFAULT 'PENDING',
        expires_at timestamptz NOT NULL,
        created_by uuid,
        accepted_by uuid,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    }
    async down(runner) {
        await runner.query('DROP TABLE team_invites');
        await runner.query('DROP TABLE brand_member_agents');
    }
}
exports.TeamAgents1700000000008 = TeamAgents1700000000008;
//# sourceMappingURL=1700000000008-TeamAgents.js.map