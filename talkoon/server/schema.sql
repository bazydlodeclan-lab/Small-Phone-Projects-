-- Who has paid. Passes are stored only as a fingerprint, so a leaked database can't be used to log in.
CREATE TABLE IF NOT EXISTS passes (pass TEXT PRIMARY KEY, sub TEXT NOT NULL UNIQUE, customer TEXT NOT NULL, plan TEXT NOT NULL);
-- What each pass used this month, in millionths of a dollar. The row named "all" is everyone together.
CREATE TABLE IF NOT EXISTS usage (pass TEXT NOT NULL, month TEXT NOT NULL, msgs INTEGER NOT NULL, micros INTEGER NOT NULL, PRIMARY KEY (pass, month));
-- Messages per minute, to stop floods.
CREATE TABLE IF NOT EXISTS pace (who TEXT PRIMARY KEY, minute INTEGER NOT NULL, n INTEGER NOT NULL);
