ALTER TABLE public."Task" ADD COLUMN IF NOT EXISTS "checklist" JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public."CalendarEvent" ADD COLUMN IF NOT EXISTS "checklist" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- These tables are accessed by the owner-scoped SBO server.
ALTER TABLE public."Task" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."CalendarEvent" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public."Task", public."CalendarEvent" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public."Task", public."CalendarEvent" FROM authenticated;
  END IF;
END $$;
