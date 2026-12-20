-- The ghost board serves compact preview rows instead of full replay bundles.
-- `preview` stores the serialized compact preview derived from the bundle at
-- upload time, so listing a page never loads the payload blobs. It is nullable
-- so rows written before this migration keep working: the board falls back to
-- parsing their payload until the trainer uploads again.
ALTER TABLE ghost_bests ADD COLUMN preview TEXT;
