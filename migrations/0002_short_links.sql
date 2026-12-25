-- Shorter share links. view_token stays, so links shared before this keep working.
ALTER TABLE trees ADD COLUMN short_view TEXT; -- null while sharing is off
CREATE UNIQUE INDEX trees_short_view ON trees (short_view);
