CREATE TABLE IF NOT EXISTS "SpanishStudy" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "preferences" JSONB NOT NULL DEFAULT '{}',
  "saved" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "progress" JSONB NOT NULL DEFAULT '{}'
);
ALTER TABLE "SpanishStudy" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON "SpanishStudy" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON "SpanishStudy" FROM authenticated;
  END IF;
END $$;
