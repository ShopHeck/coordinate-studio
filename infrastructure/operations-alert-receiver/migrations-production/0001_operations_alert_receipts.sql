CREATE TABLE IF NOT EXISTS operations_alert_receipts (
  id TEXT PRIMARY KEY NOT NULL,
  source_digest TEXT NOT NULL UNIQUE,
  service TEXT NOT NULL CHECK (service = 'coordinate-studio'),
  environment TEXT NOT NULL CHECK (environment = 'production'),
  severity TEXT NOT NULL CHECK (severity IN ('warning', 'critical')),
  code TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  metrics_json TEXT NOT NULL CHECK (json_valid(metrics_json)),
  acknowledged_at TEXT
);

CREATE INDEX IF NOT EXISTS operations_alert_receipts_received_at_idx
  ON operations_alert_receipts(received_at);

CREATE INDEX IF NOT EXISTS operations_alert_receipts_unacknowledged_idx
  ON operations_alert_receipts(severity, received_at)
  WHERE acknowledged_at IS NULL;
