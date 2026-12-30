CREATE TABLE IF NOT EXISTS public.brand_media_assets (
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (id ~ '^[a-zA-Z0-9_-]+$'),
  title text NOT NULL, kind text NOT NULL, description text NOT NULL DEFAULT '',
  width integer NOT NULL DEFAULT 0, height integer NOT NULL DEFAULT 0,
  duration double precision NOT NULL DEFAULT 0,
  categories jsonb NOT NULL DEFAULT '[]', mime_type text NOT NULL,
  poster_id text, storage_path text NOT NULL, sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brand_id,id), UNIQUE(storage_path),
  CHECK (storage_path LIKE brand_id::text || '/%')
);
CREATE TABLE IF NOT EXISTS public.brand_world_content (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id) ON DELETE CASCADE,
  destinations jsonb NOT NULL DEFAULT '[]', calendar jsonb NOT NULL DEFAULT '[]'
);
ALTER TABLE public.brand_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_world_content ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brand_media_assets, public.brand_world_content FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.brand_media_assets, public.brand_world_content TO service_role;
ALTER TABLE public.brain_canvas_files ADD COLUMN IF NOT EXISTS storage_path text;
ALTER TABLE public.brain_canvas_files ALTER COLUMN content DROP NOT NULL;
