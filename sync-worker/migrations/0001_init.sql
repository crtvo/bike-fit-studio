-- room is a hash of the id the browser sends, so this table alone does not give access to anyone's builds.
CREATE TABLE rooms (
  room TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) WITHOUT ROWID;

-- data is encrypted in the browser. rev counts up within a room and is both the item's version and the
-- "what changed since" cursor, so rows are never deleted: a deleted build is an encrypted marker.
CREATE TABLE items (
  room TEXT NOT NULL,
  id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (room, id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX items_by_rev ON items (room, rev);
