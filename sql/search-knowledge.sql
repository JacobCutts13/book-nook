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
