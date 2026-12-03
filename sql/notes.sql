BEGIN;

CREATE TABLE IF NOT EXISTS notes (
  user_id text NOT NULL,
  id uuid NOT NULL,
  module_id uuid NOT NULL,
  field text NOT NULL,
  start_offset integer NOT NULL CHECK (start_offset >= 0),
  end_offset integer NOT NULL CHECK (end_offset > start_offset),
  quote text NOT NULL CHECK (quote <> ''),
  read_through bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS notes_module ON notes (user_id, module_id);

CREATE TABLE IF NOT EXISTS note_messages (
  user_id text NOT NULL,
  note_id uuid NOT NULL,
  id uuid NOT NULL,
  position bigint GENERATED ALWAYS AS IDENTITY,
  author text NOT NULL CHECK (author IN ('user','agent')),
  body text NOT NULL CHECK (btrim(body) <> ''),
  PRIMARY KEY (user_id, note_id, id),
  UNIQUE (user_id, note_id, position),
  FOREIGN KEY (user_id, note_id) REFERENCES notes (user_id, id) ON DELETE CASCADE
);

COMMIT;
