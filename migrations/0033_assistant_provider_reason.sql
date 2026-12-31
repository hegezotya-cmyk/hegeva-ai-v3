-- Add providerReason column to assistant_operations for failure diagnosis
-- Stores the provider rejection reason (e.g. 'timeout', 'provider-disabled', 'unknown')
-- so failed/timed_out operations can be queried and grouped by cause.
ALTER TABLE assistant_operations ADD COLUMN providerReason TEXT;
