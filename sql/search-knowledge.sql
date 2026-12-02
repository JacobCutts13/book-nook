BEGIN;
CREATE TABLE IF NOT EXISTS document_chunk (
  user_id text NOT NULL,
  source_id uuid NOT NULL,
  position integer NOT NULL,
  page integer NOT NULL,
  title text NOT NULL,
  text text NOT NULL,
  PRIMARY KEY (user_id, source_id, position)
);
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_attribute WHERE attrelid = 'document_chunk'::regclass
             AND attname = 'learner_id' AND NOT attisdropped) THEN
    ALTER TABLE document_chunk RENAME COLUMN learner_id TO user_id;
  END IF;
END $$;
ALTER TABLE document_chunk ADD COLUMN IF NOT EXISTS page_start integer;
CREATE INDEX IF NOT EXISTS document_chunk_text ON document_chunk
  USING gin (to_tsvector('english', text));
CREATE INDEX IF NOT EXISTS document_chunk_title ON document_chunk
  USING gin (to_tsvector('english', title)) WHERE position = 0;
COMMIT;
