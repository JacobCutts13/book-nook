BEGIN;
CREATE TABLE IF NOT EXISTS document_chunk (
  learner_id text NOT NULL,
  source_id uuid NOT NULL,
  position integer NOT NULL,
  page integer NOT NULL,
  title text NOT NULL,
  text text NOT NULL,
  PRIMARY KEY (learner_id, source_id, position)
);
ALTER TABLE document_chunk ADD COLUMN IF NOT EXISTS page_start integer;
CREATE INDEX IF NOT EXISTS document_chunk_text ON document_chunk
  USING gin (to_tsvector('english', text));
CREATE INDEX IF NOT EXISTS document_chunk_title ON document_chunk
  USING gin (to_tsvector('english', title)) WHERE position = 0;
-- Keep old deployments on the base table. Both interfaces share one primary key.
CREATE OR REPLACE VIEW document_chunk_by_user WITH (security_invoker = true) AS
  SELECT learner_id AS user_id, source_id, position, page, title, text, page_start
  FROM document_chunk;
COMMIT;
