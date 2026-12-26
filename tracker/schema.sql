CREATE TABLE IF NOT EXISTS hits (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       INTEGER NOT NULL,      -- milissegundos desde 1970 (UTC)
  ip       TEXT,
  country  TEXT,
  city     TEXT,
  ua       TEXT,
  path     TEXT,
  referrer TEXT
);

CREATE INDEX IF NOT EXISTS idx_hits_ts ON hits(ts);
CREATE INDEX IF NOT EXISTS idx_hits_ip ON hits(ip);
