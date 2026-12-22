CREATE TABLE IF NOT EXISTS login_activity (
  day INTEGER NOT NULL,
  account TEXT NOT NULL,
  device TEXT NOT NULL,
  logins INTEGER NOT NULL,
  registered INTEGER NOT NULL,
  device_type TEXT NOT NULL,
  system TEXT NOT NULL,
  browser TEXT NOT NULL,
  seen INTEGER NOT NULL,
  PRIMARY KEY (day, account, device)
) WITHOUT ROWID;
