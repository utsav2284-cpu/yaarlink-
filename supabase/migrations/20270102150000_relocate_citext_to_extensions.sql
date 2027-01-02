-- citext is relocatable and extensions is in the standard Supabase search_path.
-- Move only the extension's objects; dependent columns and indexes retain their OIDs.
-- This Preview migration follows all existing citext-typed table definitions.
ALTER EXTENSION citext SET SCHEMA extensions;
