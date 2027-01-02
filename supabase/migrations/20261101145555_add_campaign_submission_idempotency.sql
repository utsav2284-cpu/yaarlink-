ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS submission_id uuid,
  ADD COLUMN IF NOT EXISTS submission_fingerprint text;

CREATE UNIQUE INDEX IF NOT EXISTS campaigns_owner_submission_unique
  ON public.campaigns (owner_id, submission_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.campaigns'::regclass
      AND conname = 'campaigns_submission_pair_check'
  ) THEN
    ALTER TABLE public.campaigns
      ADD CONSTRAINT campaigns_submission_pair_check
      CHECK (
        (submission_id IS NULL AND submission_fingerprint IS NULL)
        OR (submission_id IS NOT NULL AND submission_fingerprint ~ '^[0-9a-f]{64}$')
      );
  END IF;
END
$$;
