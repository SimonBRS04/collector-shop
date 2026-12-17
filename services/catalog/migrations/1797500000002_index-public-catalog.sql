-- Up Migration

-- The public catalog lists the VALIDATED articles, newest first: this index matches exactly
-- that filter and that order, so PostgreSQL reads a page without scanning the whole table.
-- It also covers the searches on the status alone, so the former index is no longer needed.
CREATE INDEX articles_catalog_idx ON articles (status, created_at DESC, id);
DROP INDEX articles_status_idx;

-- Down Migration

CREATE INDEX articles_status_idx ON articles (status);
DROP INDEX articles_catalog_idx;
