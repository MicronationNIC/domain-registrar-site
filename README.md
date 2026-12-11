# Getting Started
1. Install and prepare PostgreSQL.
2. Download the repository (use `git clone git@github.com:MicronationNIC/domain-registrar-site.git`).
3. Globally install pm2 using `npm install pm2 -g`.
4. Install the required dependencies using `npm install` in the directory created in step 2.
5. Prepare the configuration
6. Configure the registrar's registry configurations.
7. Start the service by using `pm2 start server.js` in the directory contianing the `server.js` file for this repository.

# Preparing the configurations
Note: in this document, "the service" refers to this instance of the domain-registrar-site.
1. Create a configuration directory. The service should have at least r-x (0o5) permissions to this directory and at least --x (0o1) permissions to any parent directories to this directory.
2. Inside the configuration directory, create a new directory named `registries`. The service should have at least --x (0o1) permissions to this directory.
3. Inside the `registries` directory, create a file named `registrydb.yaml`. The service should have at least r-- (0o4) permissions to this file. See the section on adding registries the section on configuring registries for information about what goes in this file.
4. Inside the `registries` directory, create a file named `registrytlddb.yaml`. The service should have at least r-- (0o4) permissions to this file. It should contain entries with the TLD as the key (without leading nor trailing full stops) and the registry ID as the value.
5. Inside the configuration directory, create a new directory named `ssl`. The service should have at least --x (0o1) permissions to this directory.
6. Inside the `ssl` directory, put the full chain of TLS public keys for the service in `fullchain.pem`. The service should have at least r-- (0o4) permissions to this directory.
7. Inside the `ssl` directory, put the private TLS key for the service in `privkey.pem`. The service should have at least r-- (0o4) permissions to this file. This file is sensitive, so it is best to put the minimum possible permissions for other users. For example, you could make the user root own this file, make the primary group of the user that runs the service own the file, and set the permissions to rw-r----- (0o640).
8. Inside the configuration directory, add a file named `tos.md` and write your Terms of Service in there. The service should have at least r-- (0o4) permissions to this file.
9. Inside of the directory from which you run the site and have your `server.js` file, create a file named `.env`. This file is sensitive, see step 7 for good permission settings to this file. Crucially, the service must have at least r-- (0o4) permissions to this file. This file is where your environment variables for this service will go.
10. Add an environment variable for `PROTOCOL` and set the value to `https`.
11. Add an environment variable for `MAINDIR` and set the value to the absolute path of your configuration directory, including the forwardslash at the start and end.
12. Add an environment variable for `PORT` and set the value to the port that this service is to bind to and use. The default port is 443.
13. Add an environment variable for `SESSION_KEY_1` and set it to a random value. You can get a random value by using `uuidgen -r`.
14. Add an environment variable for `SESSION_KEY_2` and set it to a random value that is different from that of `SESSION_KEY_1`. You can get a random value the same way as for step 13.
15. Add an environment variable for `POSTGRES_USER`. This variable should be the user of PostgreSQL that is to be used by the service.
16. Add an environment variable for `POSTGRES_HOST`. This variable should be the IP address of PostgreSQL that is to be used by the service.
17. Add an environment variable for `POSTGRES_DB`. This variable should be the name of the database that is used for this service. If the value is not set, it will use `domain_registrar_db`.
18. Add an environment variable for `POSTGRES_PASSWD`. This variable should be the password of PostgreSQL that is to be used by the service.
19. Add an environment variable for `POSTGRES_PORT`. This variable should be the port of PostgreSQL that is to be used by the service.
20. If you must add sanctioned countries and you are using a proxy (such as Caddy), add an environment variable for `TRUST_PROXY` and specify how many layers of proxy to trust. Usually this value will be `1` if the aforementioned conditions are both true.
21. If you must add sanctioned countries, add an environment variable for `IP_LOCATION_FILE` pointing to an mmdb file to tell the service which IP addresses are for which locations. Specify the absolute filepath. If you don't know where to find such a file, [this website](https://db-ip.com/db/download/ip-to-country-lite) offers an MMDB file that maps IP addresses to countries, licensed under CC BY 4.0, and appears to be adequate for this purpose. We are not affiliated with that website.
22. If you must add sanctioned countries, add an environment variable for `SANCTIONED_REGIONS` of a semicolon-separated list of countries. List countries by their ISO 3166-1 alpha-2 country code strings. Remember to use uppercase. You should not add any additional whitespace. For example, `XA;XB;XC` would sanction countries `XA`, `XB`, and `XC`.
23. Add an environment variable for `SOURCE_CODE`. This variable should be the URL that takes the user to the source code of the service. If you are using the original software, set it to `https://github.com/MicronationNIC/domain-registrar-site`. Otherwise, set it to wherever users can access the source code. If left blank, users will get a 404 error when trying to GET /source-code for this service.

# Adding Registries
1. Create the registrar authentication keypair for the registry by running `npm run keygen` from within the directory containing the code for the registrar service. The new files will appear in the `keys` directory in the directory containing the code for the registrar service.
2. Move the private key generated by the command (which will be at `keys/private.key` relative to the directory containing the code for the registrar service) to somewhere in the configuration directory for the registrar service. It is recommended that you create a directory for your registry-specific files inside of the `registries` directory of the configuration directory. The registrar service must have at least r-- (0o4) permissions to this private key file and at least --x (0o1) permissions to all parent directories. The private key file is sensitive and should not be shared, so adjust permissions accordingly.
3. Give the public key generated by the command (which will be at `keys/public.key` relative to the directory containing the code for the registrar service) to the registry.
4. Have the registry adjust their configuration to include this registrar and configure it as required.
5. In `registrytlddb.yaml` of the `registries` directory of the configuration directory, for each TLD which is to use the registry, add an entry with the key as the TLD of which is to use the registry (without trailing nor leading full stop/`.` character) and the value as the ID of the regsitry. Note: the TLD is based on the entire domain name except the first part. For example, if a user attempts to register the domain `example.fdc.po`, the service will look for an entry here with the key as `fdc.po`.
6. In `registrydb.yaml` of the `registries` directory of the configuration directory, add an entry for the registry with the registry ID as the key. See the section on configuring registries for information on what to put for the value.
7. Restart the registrar service.

# Configuring registries
Inside of the `registrydb.yaml` file, there should be an entry for each registry, with the registry ID as the key. As for the values, those are their own key/value pairs. The available configurations (the key should be what the header is) are as follows:

## authkey-self-private
This should be another set of key/value pairs to configure the private key used to authenticate the registrar to the registry. This section is required. The available configurations (the key should be what the header is) are as follows:

### file
This is the filepath of the private key used to authenticate the registrar to the registry. The filepath should be relative to the configuration directory, and should not include any leading nor trailing forwardslashes. The registrar service must have at least r-- (0o4) permissions to the file specified here, and at least --x (0o1) permissions for any parent directories thereof. Note that this file is sensitive.

### expiry
This is not yet implemented. Set it to -1 to make the key not expire (on the registrar end) even when the feature is implemented, if ever.

### type
Only a value of `ML-DSA-87` is currently supported.

That is the end of the section about `authkey-self-private`.

## tlds
This should be a list of strings of all the TLDs supported by the registry for this registrar. Remember to use punycode for all references to the TLD where applicable. Note that TLDs are not just the actual last label of a domain name for the purposes of this registrar. Rather, they are all labels, separated by a full stop character (`.`), in punycode when applicable, except for the first label, without trailing nor leading full stop characters. If there is only one label in the domain being registered, the TLD is recorded as a single full stop character (`.`).

## registrar-id
This is the registrar ID by which the registry knows this registrar. It should be a string.

## ip
This is the address (IP/domain name and the port, separated by a colon character) at which the registrar should attempt to reach the registry. For example, `registry.nic.po:443`.

## domain-name-renewal
The minimum amount of time after a domain name is registered at which point the domain name shall be renewed.

# Preparing SQL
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