import { MigrationInterface, QueryRunner } from 'typeorm';

export class AgentAccess1700000000010 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      `CREATE TABLE user_agent_overrides (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
        is_enabled boolean NOT NULL DEFAULT true,
        updated_by uuid,
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (brand_id, user_id, agent_id)
      )`,
    );
    await runner.query(
      `INSERT INTO agent_entitlements (brand_id, agent_id, status, activated_at)
       SELECT brand.id, agent.id, 'ACTIVE', now()
       FROM brands brand
       CROSS JOIN agents agent
       WHERE agent.is_active = true
       ON CONFLICT (brand_id, agent_id) DO UPDATE
       SET status = 'ACTIVE', activated_at = COALESCE(agent_entitlements.activated_at, now())
       WHERE agent_entitlements.status <> 'SUSPENDED'`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE user_agent_overrides');
  }
}
