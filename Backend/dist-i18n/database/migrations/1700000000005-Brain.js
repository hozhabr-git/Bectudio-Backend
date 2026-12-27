"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Brain1700000000005 = void 0;
class Brain1700000000005 {
    async up(runner) {
        await runner.query('CREATE EXTENSION IF NOT EXISTS vector');
        await runner.query(`CREATE TABLE knowledge_bases (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, provider varchar(40) NOT NULL DEFAULT 'LOCAL_PGVECTOR', provider_vector_store_id varchar(200), status varchar(40) NOT NULL DEFAULT 'NOT_READY', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE (brand_id, provider))`);
        await runner.query(`CREATE TABLE knowledge_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, title varchar(200), source_text text, file_id uuid, provider_file_id varchar(200), rag_status varchar(40) NOT NULL DEFAULT 'NOT_ELIGIBLE', approved_by_platform_owner uuid REFERENCES users(id), synced_at timestamptz, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX knowledge_files_brand_idx ON knowledge_files (brand_id)`);
        await runner.query(`CREATE TABLE knowledge_chunks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), knowledge_file_id uuid NOT NULL REFERENCES knowledge_files(id) ON DELETE CASCADE, brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, chunk_index int NOT NULL, chunk_text text NOT NULL, token_count int NOT NULL DEFAULT 0, embedding vector(1536), embedding_model varchar(80), created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX knowledge_chunks_brand_idx ON knowledge_chunks (brand_id)`);
        await runner.query(`CREATE INDEX knowledge_chunks_file_idx ON knowledge_chunks (knowledge_file_id)`);
        await runner.query(`CREATE INDEX knowledge_chunks_embedding_idx ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)`);
        await runner.query(`CREATE TABLE agent_entitlements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE, plan_id uuid REFERENCES plans(id), status varchar(40) NOT NULL DEFAULT 'LOCKED_BY_PLAN', activated_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (brand_id, agent_id))`);
        await runner.query(`CREATE TABLE agent_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE CASCADE, agent_id uuid REFERENCES agents(id), user_id uuid REFERENCES users(id), input jsonb, output jsonb, provider varchar(80), model varchar(80), retrieved_sources jsonb, latency_ms int, created_at timestamptz NOT NULL DEFAULT now())`);
        await runner.query(`CREATE INDEX agent_runs_brand_idx ON agent_runs (brand_id)`);
    }
    async down(runner) {
        await runner.query('DROP TABLE agent_runs');
        await runner.query('DROP TABLE agent_entitlements');
        await runner.query('DROP TABLE knowledge_chunks');
        await runner.query('DROP TABLE knowledge_files');
        await runner.query('DROP TABLE knowledge_bases');
    }
}
exports.Brain1700000000005 = Brain1700000000005;
//# sourceMappingURL=1700000000005-Brain.js.map