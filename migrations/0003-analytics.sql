CREATE TABLE IF NOT EXISTS analytics_batches (
  day INTEGER NOT NULL,
  batch TEXT NOT NULL,
  visitor TEXT NOT NULL,
  received INTEGER NOT NULL,
  views INTEGER NOT NULL,
  clicks INTEGER NOT NULL,
  counters TEXT NOT NULL,
  answers TEXT NOT NULL,
  PRIMARY KEY (day, batch)
) WITHOUT ROWID;
