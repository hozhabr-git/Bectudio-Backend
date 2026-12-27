"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VipSkills1700000000007 = void 0;
class VipSkills1700000000007 {
    async up(runner) {
        await runner.query(`CREATE TABLE vip_skills (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        agent_key varchar(80) NOT NULL UNIQUE,
        name varchar(200) NOT NULL,
        service varchar(120) NOT NULL,
        body text NOT NULL,
        runtime_agent_key varchar(80) NOT NULL DEFAULT 'SECURE_CHAT',
        plugin_key varchar(80),
        plugin_name varchar(200),
        studio boolean NOT NULL DEFAULT false,
        line varchar(20) NOT NULL DEFAULT 'vip',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
        await runner.query(`CREATE TABLE brand_vip_skill_assignments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        agent_key varchar(80) NOT NULL REFERENCES vip_skills(agent_key) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (brand_id, agent_key)
      )`);
    }
    async down(runner) {
        await runner.query('DROP TABLE brand_vip_skill_assignments');
        await runner.query('DROP TABLE vip_skills');
    }
}
exports.VipSkills1700000000007 = VipSkills1700000000007;
//# sourceMappingURL=1700000000007-VipSkills.js.map