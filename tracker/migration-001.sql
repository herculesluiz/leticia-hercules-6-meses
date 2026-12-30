-- Só para quem JÁ criou o banco com a versão antiga do schema.sql.
-- Quem criar o banco agora usa apenas o schema.sql (não rode este arquivo).
ALTER TABLE hits ADD COLUMN model TEXT;
ALTER TABLE hits ADD COLUMN osver TEXT;
ALTER TABLE hits ADD COLUMN arch TEXT;
ALTER TABLE hits ADD COLUMN screen TEXT;
ALTER TABLE hits ADD COLUMN lang TEXT;
ALTER TABLE hits ADD COLUMN tz TEXT;
ALTER TABLE hits ADD COLUMN cores INTEGER;
ALTER TABLE hits ADD COLUMN mem REAL;
ALTER TABLE hits ADD COLUMN net TEXT;
