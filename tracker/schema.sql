CREATE TABLE IF NOT EXISTS hits (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       INTEGER NOT NULL,      -- milissegundos desde 1970 (UTC)
  ip       TEXT,
  country  TEXT,
  city     TEXT,
  ua       TEXT,
  path     TEXT,
  referrer TEXT,
  model    TEXT,   -- modelo do aparelho (só Android/Chromium)
  osver    TEXT,   -- versão do sistema
  arch     TEXT,   -- arquitetura do processador
  screen   TEXT,   -- largura x altura @ densidade
  lang     TEXT,   -- idioma do navegador
  tz       TEXT,   -- fuso horário
  cores    INTEGER,-- núcleos do processador
  mem      REAL,   -- memória aproximada (GB)
  net      TEXT    -- tipo de conexão (4g, 3g...)
);

CREATE INDEX IF NOT EXISTS idx_hits_ts ON hits(ts);
CREATE INDEX IF NOT EXISTS idx_hits_ip ON hits(ip);
