# Preview Supabase migration archive

This folder contains the independently applied migration history for Preview project `qwngmsedyepghskoagaj`.

The SQL files are reconstructed from that project's `supabase_migrations.schema_migrations` records. They are deliberately separate from the root Production stream. Do not move them into `../../migrations/` or run them against Production.

This archive is for history, review, and recovery. No automatic Preview deployment is configured by this directory alone. Any future Preview integration must use a separate project binding and working directory and must be verified independently.


## Synthetic Preview seed handling

The hosted Preview project's historical migration statements include a small synthetic business-data seed in version `20261105193246`. Its archived file keeps the schema/runtime DDL but removes those synthetic business inserts so local replay remains empty and does not manufacture sample creator or campaign records. The hosted Preview database's migration history was queried read-only and was not changed. The archive is not an automatic deployment source.
