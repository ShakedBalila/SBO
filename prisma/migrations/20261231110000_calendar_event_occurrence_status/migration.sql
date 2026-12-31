CREATE TABLE "CalendarEventOccurrence" (
  "eventId" TEXT NOT NULL REFERENCES "CalendarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "date" DATE NOT NULL,
  "cancelled" BOOLEAN NOT NULL DEFAULT true,
  "restoredAt" TIMESTAMP(3),
  PRIMARY KEY ("eventId", "date")
);
ALTER TABLE "CalendarEventOccurrence" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "CalendarEventOccurrence" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "CalendarEventOccurrence" FROM authenticated;
  END IF;
END $$;
