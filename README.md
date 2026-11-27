```sql
CREATE TABLE public.accounts
(
    uid BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	username TEXT UNIQUE NOT NULL,
	creationdate TIMESTAMPTZ DEFAULT NOW(),
	passwd TEXT NOT NULL,
	mfa_key_cipher BYTEA,
	mfa_key_iv BYTEA
);

CREATE TABLE public.sessions
(
	uid BIGINT NOT NULL REFERENCES accounts(uid) ON DELETE CASCADE,
	session_token BYTEA NOT NULL,
	sid SERIAL PRIMARY KEY,
	expiration_time TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '14 days')
);

CREATE TABLE public.domains
(
	domain_name TEXT UNIQUE NOT NULL,
    domain_name_original TEXT UNIQUE NOT NULL,
	uid BIGINT NOT NULL REFERENCES accounts(uid) ON DELETE RESTRICT,
	tld TEXT,
	expiration TIMESTAMPTZ,
	registry_id TEXT NOT NULL,
    renew_at TIMESTAMPTZ,
    automatic_renewal BOOLEAN DEFAULT TRUE
);
```