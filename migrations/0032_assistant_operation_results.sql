-- Short-lived Assistant answer storage so a reloaded page can collect the answer
-- of an operation it already paid for. Old rows are removed on write and the
-- answer is removed together with its parent operation.
CREATE TABLE IF NOT EXISTS assistant_operation_results (
  operationId TEXT PRIMARY KEY,
  response TEXT NOT NULL,
  expiresAt TEXT NOT NULL,
  FOREIGN KEY (operationId) REFERENCES assistant_operations(operationId) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_assistant_operation_results_expiry
  ON assistant_operation_results(expiresAt);
