CREATE TABLE public.account_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  token_hash text NOT NULL,
  target_email text,
  expires_at timestamp NOT NULL,
  used_at timestamp,
  email_send_count integer DEFAULT 0 NOT NULL,
  last_email_attempt_at timestamp DEFAULT now() NOT NULL,
  last_email_sent_at timestamp,
  created_at timestamp DEFAULT now() NOT NULL,
  updated_at timestamp DEFAULT now() NOT NULL,
  CONSTRAINT account_tokens_user_purpose_key UNIQUE (user_id, purpose),
  CONSTRAINT account_tokens_token_hash_key UNIQUE (token_hash),
  CONSTRAINT account_tokens_purpose_check CHECK (purpose IN ('password_reset', 'email_verification', 'email_change')),
  CONSTRAINT account_tokens_token_hash_check CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT account_tokens_target_email_check CHECK ((purpose = 'password_reset' AND target_email IS NULL) OR (purpose IN ('email_verification', 'email_change') AND target_email = lower(btrim(target_email)) AND target_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  CONSTRAINT account_tokens_email_send_count_check CHECK (email_send_count BETWEEN 0 AND 5),
  CONSTRAINT account_tokens_expires_after_creation_check CHECK (expires_at > created_at),
  CONSTRAINT account_tokens_used_after_creation_check CHECK (used_at IS NULL OR used_at >= created_at)
);

CREATE INDEX account_tokens_expires_at_idx ON public.account_tokens USING btree (expires_at);
CREATE INDEX account_tokens_target_email_idx ON public.account_tokens USING btree (target_email);

CREATE TABLE public.user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_version integer NOT NULL,
  user_agent text,
  created_at timestamp DEFAULT now() NOT NULL,
  last_seen_at timestamp DEFAULT now() NOT NULL,
  expires_at timestamp NOT NULL,
  revoked_at timestamp,
  CONSTRAINT user_sessions_token_version_check CHECK (token_version >= 0),
  CONSTRAINT user_sessions_user_agent_check CHECK (user_agent IS NULL OR char_length(user_agent) <= 500),
  CONSTRAINT user_sessions_expires_after_creation_check CHECK (expires_at > created_at),
  CONSTRAINT user_sessions_last_seen_check CHECK (last_seen_at >= created_at),
  CONSTRAINT user_sessions_revoked_check CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE INDEX user_sessions_user_last_seen_idx ON public.user_sessions USING btree (user_id, last_seen_at DESC NULLS LAST);
CREATE INDEX user_sessions_user_active_idx ON public.user_sessions USING btree (user_id, revoked_at, expires_at);
CREATE INDEX user_sessions_expires_at_idx ON public.user_sessions USING btree (expires_at);

ALTER TABLE public.account_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.account_tokens TO yaarlink_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_sessions TO yaarlink_app;

CREATE POLICY yaarlink_app_all ON public.account_tokens FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
CREATE POLICY yaarlink_app_all ON public.user_sessions FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
