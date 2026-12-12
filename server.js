require('dotenv').config();
const express = require('express');
const app = express();
const fs = require('fs');
const https = require('https');
const cookieSession = require('cookie-session');
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const cron = require('node-cron');
const yaml = require('js-yaml');
const { domainToASCII } = require('node:url');
const path = require('node:path');
const maxmind = require('maxmind');
const protocol = process.env.PROTOCOL || 'https';
const maindir = process.env.MAINDIR || '/etc/registrar/';
if (!['https', 'http'].includes(protocol)) {
    console.error(`[CRITICAL @ ${getTimestamp()}] Invalid protocol listed in environment variables. Valid options are https or http.`);
    process.exit(1);
}
const port = process.env.PORT || 443;

if (protocol == 'https') {
    var options = {
        key: fs.readFileSync(maindir + 'ssl/privkey.pem', 'utf8'),
        cert: fs.readFileSync(maindir + 'ssl/fullchain.pem', 'utf8')
    }
}

function setNumStrLen(numstr, len) {
    numstr = numstr.toString();
    //console.log(numstr, numstr.length);
    if (!len) len = 2;
    if (numstr.length >= len) return numstr;
    while (numstr.length < len) {
        numstr = '0' + numstr;
        //console.log(numstr, numstr.length);
    }
    return numstr;
}

function getTimestamp() {
    let now = new Date()
    return `${now.getUTCFullYear()}-${setNumStrLen(now.getUTCMonth()+1)}-${setNumStrLen(now.getUTCDate())} ${setNumStrLen(now.getUTCHours())}:${setNumStrLen(now.getUTCMinutes())}:${setNumStrLen(now.getUTCSeconds())}.${setNumStrLen(now.getUTCMilliseconds(), 3)} UTC`;
}

async function ascertainSession(req) {
    let session_token_str = req.session.session_token;
    let session_id = req.session.session_id;
    let uid = req.session.session_user;
    
    if (session_token_str === undefined) return false;
    if (session_id === undefined) return false;
    if (uid === undefined) return false;
    
    try {
        let qres = await client.query(
            'SELECT * FROM sessions WHERE uid = $1 AND sid = $2 AND session_token = $3 AND expiration_time >= CURRENT_TIMESTAMP',
            [
                uid,
                session_id,
                Buffer.from(session_token_str, 'hex')
            ]
        );
        
        return qres.rowCount !== 0;
    } catch (err) {
        return false;
    }
}

const encoder = new TextEncoder();
/**
 * Sign data with ML-DSA-87 PQC
 * @param {string} data The data that is to be signed
 * @param {string} key_b64 A base64 encoded string of the private key
 * @returns A base64 encoded ML-DSA-87 signature of data the provided key
 */
async function sign_ml_dsa_87(data, key_b64) {
    const { ml_dsa87 } = await import('@noble/post-quantum/ml-dsa.js');
    
    let private_key = Buffer.from(key_b64, 'base64');
    
    if (private_key.length !== 4896) {
        throw new Error(`Invalid ML-DSA-87 private key length: ${privateKey.length} bytes (expected 4896)`);
    }
    
    let signature = await ml_dsa87.sign(
        encoder.encode(data),
        private_key
    );
    
    return Buffer.from(signature).toString('base64');
}

function validateDomain(input) {
    if (typeof input !== 'string') return null;

    // Remove surrounding whitespace.
    let domain = input.trim();

    // Reject empty names and excessively long input.
    if (!domain || domain.length > 1024) return null;

    // Do not accept URLs, paths, ports, wildcards or whitespace.
    if (/[\s/:?#@*\\]/u.test(domain)) return null;

    // Remove one optional trailing dot (FQDN notation).
    if (domain.endsWith('.')) {
        domain = domain.slice(0, -1);
    }

    // Convert Unicode to ASCII/Punycode.
    const ascii = domainToASCII(domain).toLowerCase();

    if (!ascii || ascii.length > 253) return null;

    const labels = ascii.split('.');

    // DNS labels must be 1–63 octets.
    for (const label of labels) {
        if (
            label.length < 1 ||
            label.length > 63 ||
            !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)
        ) {
            return null;
        }
    }

    return ascii;
}

// Localisation
let loc_global = {};
function refreshLangFiles() {
    loc_global['eng'] = JSON.parse(fs.readFileSync('./resource/locale/eng.json'));
    loc_global['qck'] = JSON.parse(fs.readFileSync('./resource/locale/qck.json'));
    loc_global['zho'] = JSON.parse(fs.readFileSync('./resource/locale/zho.json'));
}
refreshLangFiles();

function getUserLocales(req) {
    let locale = [];
    // Browser (priority 1)
    let browser_locale = req.headers['accept-language'];
    let appropriate_browser_locale_found = false;
    
    if (!browser_locale) return ['en'];
    
    browser_locale.replaceAll(' ','');
    browser_locale = browser_locale.split(',');
    let locale_list = []
    if (req.session.lang) {
        locale_list = [...req.session.lang, ...browser_locale, 'en'];
    } else {
        locale_list = [...browser_locale, 'en'];
    }
    
    for (let lang of locale_list) {
        lang = lang.split(';')[0];
        switch (lang) {
            // qck
            case "qck":
                locale.push('qck');
                appropriate_browser_locale_found = true;
                break;
                
            // English
            case "eng":
                locale.push('eng');
                appropriate_browser_locale_found = true;
                break;
            case "en":
                locale.push('eng');
                appropriate_browser_locale_found = true;
                break;
            case "en-GB":
                locale.push('eng');
                appropriate_browser_locale_found = true;
                break;
            case "en-CA":
                locale.push('eng');
                appropriate_browser_locale_found = true;
                break;
            case "en-AU":
                locale.push('eng');
                appropriate_browser_locale_found = true;
                break;
            case "en-US":
                locale.push('eng');
                appropriate_browser_locale_found = true;
                break;
                
            // Chinese (simplified)
            case "zho":
                locale.push('zho');
                appropriate_browser_locale_found = true;
                break;
            case "zh":
                locale.push('zho');
                appropriate_browser_locale_found = true;
                break;
            case "zh-Hans":
                locale.push('zho');
                appropriate_browser_locale_found = true;
                break;
            case "zh-CN":
                locale.push('zho');
                appropriate_browser_locale_found = true;
                break;
            case "zh-SG":
                locale.push('zho');
                appropriate_browser_locale_found = true;
                break;
        }
    }
    
    return locale;
}

const siteHeader = fs.readFileSync('./nav.html').toString();
async function loadWebpage(filename, req, data) {
    let session_active = await ascertainSession(req);
    let webpage = fs.readFileSync(filename).toString();
    
    // Add header
    webpage = webpage.replace('<!--HEADER-->', siteHeader);
    webpage = webpage.replaceAll('<!--HIDE-IF-LOGGED-IN-->', session_active ? ' hidden' : '');
    webpage = webpage.replaceAll('<!--HIDE-IF-NOT-LOGGED-IN-->', session_active ? '' : ' hidden');

    // Insert data
    for (let key of Object.keys(data)) {
        webpage = webpage.replaceAll('<!--'+key+'-->', data[key]);
    }

    // Get correct locale
    locale = getUserLocales(req);

    // Localise
    webpage = translate(webpage, locale);

    // Return final webpage
    return webpage;
}

function translate_simple(key, langlist) {
    for (let language of langlist) {
        loc = loc_global[language];
        val = loc[key];
        if (val) {
            return val;
        } 
    }
    return '\\!!' + key + '!!\\';
}

function translate(text, langlist) {
    const loc_default = Object.keys(loc_global['eng']);
    
    // Insert data
    for (let key of loc_default) {
        text = text.replaceAll('\\!!' + key + '!!\\', translate_simple(key, langlist));
    }
    // Return translated text
    return text;
}

// Load postgres
const client = new Client({
    user: process.env.POSTGRES_USER,
    host: process.env.POSTGRES_HOST || 'localhost',
    database: process.env.POSTGRES_DB || 'domain_registrar_db',
    password: process.env.POSTGRES_PASSWD,
    port: process.env.POSTGRES_PORT || 5432,
});
client.connect();
cron.schedule('0 * * * *', async () => {
    try {
        // Delete expired sessions
        let qres0 = await client.query('DELETE FROM sessions WHERE expiration_time <= CURRENT_TIMESTAMP');
        
        // Renew old domain names
        let qres1 = await client.query('SELECT domain_name, uid, registry_id, automatic_renewal FROM domains WHERE renew_at <= CURRENT_TIMESTAMP');
        
        for (let row of qres1.rows) {
            if (row['automatic_renewal'] === false) continue;
            let registry = row['registry_id'];
            let privkey = fs.readFileSync(maindir + registrydb?.[registry]?.['authkey-self-private']?.['file']).toString();
            let timeauth = new Date().getTime();
            let domain_name = row['domain_name'];
            let registrar_id = registrydb?.[registry]?.['registrar-id']
            let fetch_res = await fetch(`https://${registrydb[registry]['ip']}/manage-domain/renew/${domain_name}?registrar_id=${registrar_id}`, {
                'headers': {
                    'Authorization': JSON.stringify({
                        'authtoken': sign_ml_dsa_87(JSON.stringify({
                            timeauth,
                            registrar_id,
                            'intent': 'renew-domain',
                            domain_name,
                            'ignore_null_expiration': false
                        }), privkey)
                    })
                }
            });
            try {
                let fetch_body = await fetch_res.json();
                if (fetch_body.success === true) {
                    let qres1 = client.query('UPDATE domains SET expiration = $1, renew_at = $2 WHERE domain_name = $3', [
                        fetch_body['new_expiration_time'],
                        fetch_body['new_renewal_time'],
                        domain_name
                    ])
                }
            } catch {
                continue;
            }
        }
    } catch (err) {}
});

// Load configuration files
const registryTLDdb = yaml.load(fs.readFileSync(maindir + 'registries/registrytlddb.yaml'));
const registrydb = yaml.load(fs.readFileSync(maindir + 'registries/registrydb.yaml'));

// Configure middleware
const sessionMiddleware = cookieSession({
    name: 'session',
    keys: [process.env.SESSION_KEY_1 || 'sk1', process.env.SESSION_KEY_2 || 'sk2'],
    maxAge: 14 * 24 * 60 * 60 * 1000 // 14 days in ms
});
app.use(sessionMiddleware);

//app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Sanctions check
app.set('trust proxy', parseInt(process.env.TRUST_PROXY) || false);
var maxmind_lookup;
(async () => {if (process.env.IP_LOCATION_FILE) maxmind_lookup = await maxmind.open(process.env.IP_LOCATION_FILE)})();
const SANCTIONED_REGIONS = process.env.SANCTIONED_REGIONS ? process.env.SANCTIONED_REGIONS.split(';') : [];

app.use((req, res, next) => {
    if (process.env.SANCTIONED_REGIONS && maxmind_lookup !== undefined && req.path !== '/tos') {
        let ip_addr = req.ip;
        if (maxmind.validate(ip_addr)) {
            let country = maxmind_lookup.get(ip_addr)?.country?.iso_code;
            ip_addr = undefined;
            if (SANCTIONED_REGIONS.includes(country)) {
                return res.status(451).send(`We have detected (based on your IP) that you are in ${country}, which is sanctioned. Unfortunately, we cannot serve you this service. See our terms of service <a href="/tos">here</a>.`);
            }
            country = undefined;
        }
        ip_addr = undefined;
    }
    
    next();
});

app.get('/', async (req, res) => {
    res.status(200).send(await loadWebpage('index.html', req, {}));
});

app.get('/createAccount', async (req, res) => {
    res.status(200).send(await loadWebpage('register.html', req, {}));
});

app.post('/createAccount', async (req, res) => {
    let username = req.body.username;
    let password = req.body.password;
    let plen = password.length
    password = await bcrypt.hash(password, 12);
    let uid = undefined;
    
    if (req.body.tos_agree !== 'on') {
        return res.status(400).send('You must agree to the terms of service.');
    }
    
    if (username.length === 0 || plen < 8) {
        return res.status(422).send('You must pick a username and a password, and your password must be at least 8 characters.');
    }
    
    try {
        let query_res = await client.query(
            'INSERT INTO accounts(username, passwd) VALUES($1, $2) RETURNING *', [username, password]
        );
        uid = query_res.rows[0].uid;
    } catch (err) {
        if (err.code === '23505') {
            if (err.constraint === 'accounts_username_key') {
                return res.status(409).send('Username already exists');
            }
        }
        return res.status(500).send('Serverside error');
    }
    
    let session_token_buffer = crypto.randomBytes(16);
    let session_token_str = session_token_buffer.toString('hex');
    let session_id = undefined;
    try {
        let query_res = await client.query(
            'INSERT INTO sessions(uid, session_token) VALUES($1, $2) RETURNING *', [uid, session_token_buffer]
        );
        session_id = query_res.rows[0].sid;
    } catch (err) {
        return res.status(500).send('Serverside error during login; <strong>YOUR ACCOUNT HAS BEEN SUCCESSFULLY CREATED</strong>');
    }
    req.session.session_token = session_token_str;
    req.session.session_id = session_id;
    req.session.session_user = uid;
    return res.status(201).redirect('/');
});

app.get('/login', async (req, res) => {
    res.status(200).send(await loadWebpage('login.html', req, {}));
});

app.post('/login', async (req, res) => {
    let username = req.body.username;
    let password = req.body.password;
    
    // Authentication phase
    let uid = undefined;
    try {
        let query_res = await client.query(
            'SELECT * FROM accounts WHERE username = $1',
            [username]
        );
        
        if (query_res.rowCount === 0) {
            return res.status(401).send('Invalid credentials');
        }
        
        uid = query_res.rows[0].uid;
        
        let correct_password = query_res.rows[0].passwd;
        if (!(await bcrypt.compare(password, correct_password))) {
            return res.status(401).send('Invalid credentials');
        }
        
        // Once implemented, verify 2FA here
    } catch (err) {
        return res.status(500).send('A server-side error has occured');
    }
    
    // Session token creation phase
    let session_token_buffer = crypto.randomBytes(16);
    let session_token_str = session_token_buffer.toString('hex');
    let session_id = undefined;
    try {
        let query_res = await client.query(
            'INSERT INTO sessions(uid, session_token) VALUES($1, $2) RETURNING *', [uid, session_token_buffer]
        );
        session_id = query_res.rows[0].sid;
    } catch (err) {
        return res.status(500).send('Serverside error during login');
    }
    req.session.session_token = session_token_str;
    req.session.session_id = session_id;
    req.session.session_user = uid;
    return res.status(200).redirect('/');
});

app.get('/logout', async (req, res) => {
    if (!ascertainSession(req)) {
        return res.status(401).send('You were not logged in in the first place');
    }
    try {
        let session_token_str = req.session.session_token;
        let session_id = req.session.session_id;
        let uid = req.session.session_user;
        
        let qres = await client.query(
            'DELETE FROM sessions WHERE uid = $1 AND sid = $2 AND session_token = $3',
            [
                uid,
                session_id,
                Buffer.from(session_token_str, 'hex')
            ]
        );
        
        req.session.session_token = undefined;
        req.session.session_id = undefined;
        req.session.session_user = undefined;
        res.status(200).redirect('/');
    } catch (err) {
        res.status(500).send('Error logging out');
    }
});

app.get('/logout_all', async (req, res) => {
    if (!ascertainSession(req)) {
        return res.status(401).send('You were not logged in in the first place');
    }
    try {
        let uid = req.session.session_user;
        
        let qres = await client.query(
            'DELETE FROM sessions WHERE uid = $1',
            [
                uid
            ]
        );
        
        req.session.session_token = undefined;
        req.session.session_id = undefined;
        req.session.session_user = undefined;
        res.status(200).redirect('/');
    } catch (err) {
        res.status(500).send('Error logging out');
    }
});

app.get('/checkDomainAvailability', async (req, res) => {
    let domain_name = req.query.domain_name;
    let uid = (await ascertainSession(req)) ? req.session.session_user : undefined;
    while (domain_name.endsWith('.')) {
        domain_name = domain_name.slice(0,-1);
    }
    let domain_name_ascii = validateDomain(domain_name);
    let tld = domain_name_ascii.includes('.') ? domain_name_ascii.substring(domain_name_ascii.indexOf('.') + 1) : '.';
    // Identify the registry
    let registry = registryTLDdb[tld];
    if (registry === undefined) {
        return res.status(200).json({
            'success': true,
            'status_text': 'NO_APPLICABLE_REGISTRY',
            'can_register': false,
            'uid': uid,
            'domain_name': domain_name
        });
    }
    // Ask the registry
    let registry_address = registrydb?.[registry]?.['ip'];
    if (registry_address === undefined) {
        console.error(`[ERROR @ ${getTimestamp()}] No address registered for registry ${registry}`);
        return res.status(500).json({
            'success': false,
            'status_text': 'NO_IP_CONFIGURED_FOR_REGISTRY',
            'can_register': false,
            'uid': uid,
            'domain_name': domain_name
        });
    }
    let url = new URL(`https://${registry_address}/check-domain-availability`);
    url.search = new URLSearchParams({
        'registrar_id': registrydb?.[registry]?.['registrar-id'],
        'domain_name': domain_name
    }).toString();
    let fetch_res = await fetch(url);
    // Tell the user, including whether they are logged in
    let res_body = await fetch_res.json();
    res_body['uid'] = uid;
    res_body['domain_name'] = domain_name;
    res_body['tos'] = 'https://' + registry_address + '/tos';
    res.status(200).json(res_body);
});

app.post('/registerDomain', async (req, res) => {
    let domain_name = req.body.domain_name;
    let uid = (await ascertainSession(req)) ? req.session.session_user : undefined;
    
    if (uid === undefined) {
        return res.redirect('/login');
    }
    
    while (domain_name.endsWith('.')) {
        domain_name = domain_name.slice(0,-1);
    }
    
    let domain_name_ascii = validateDomain(domain_name);
    let tld = domain_name_ascii.includes('.') ? domain_name_ascii.substring(domain_name_ascii.indexOf('.') + 1) : '.';
    
    // Identify the registry
    let registry = registryTLDdb[tld];
    if (registry === undefined) {
        return res.status(200).json({
            'success': false,
            'status_text': 'NO_APPLICABLE_REGISTRY',
            'uid': uid,
            'domain_name': domain_name
        });
    }
    
    // Find the registry address
    let registry_address = registrydb?.[registry]?.['ip'];
    if (registry_address === undefined) {
        console.error(`[ERROR @ ${getTimestamp()}] No address registered for registry ${registry}`);
        return res.status(500).json({
            'success': false,
            'status_text': 'NO_IP_CONFIGURED_FOR_REGISTRY',
            'uid': uid,
            'domain_name': domain_name
        });
    }
    
    // Ask the registry to register the domain name
    let registrar_id = registrydb?.[registry]?.['registrar-id'];
    let private_key = fs.readFileSync(maindir + registrydb?.[registry]?.['authkey-self-private']?.['file']).toString();
    let timeauth = new Date().getTime();
    let authtokendata = JSON.stringify({
        timeauth,
        registrar_id,
        domain_name,
        'intent': 'register_domain'
    });
    let authtoken = await sign_ml_dsa_87(authtokendata, private_key);
    let fetch_res = await fetch(`https://${registry_address}/register-domain`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            authtoken,
            timeauth,
            registrar_id,
            domain_name
        })
    });
    let fetch_body = await fetch_res.json();
    if (!fetch_body['success']) {
        switch (fetch_body['status_text']) {
            case 'DOMAIN_NAME_EXISTED':
                return res.status(409).json({
                    'success': false,
                    'status_text': 'DOMAIN_NAME_EXISTED',
                    'uid': uid,
                    'domain_name': fetch_body['domain_name']
                });
            case 'INVALID_CREDENTIALS':
                console.error(`[ERROR @ ${getTimestamp()}] Credentials are not properly configured for registry ${registry}.`);
                return res.status(500).json({
                    'success': false,
                    'status_text': 'SERVERSIDE_INVALID_CREDENTIALS',
                    'uid': uid,
                    'domain_name': fetch_body['domain_name']
                });
            default:
                return res.status(500).json({
                    'success': false,
                    'status_text': fetch_body['status_text'],
                    'uid': uid,
                    'domain_name': fetch_body['domain_name']
                });
        }
    }
    
    // Register the domain name to registrar database
    let qres = await client.query(
        'INSERT INTO public.domains(domain_name, domain_name_original, uid, tld, registry_id, expiration, renew_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
            validateDomain(fetch_body['domain_name']),
            fetch_body['domain_name'],
            uid,
            tld,
            registry,
            fetch_body['expiration'],
            fetch_body['renew-at']
        ]
    );
    
    // Return to the user
    return res.status(201).json({
        'success': true,
        'status_text': fetch_body['status_text'],
        'uid': uid,
        'domain_name': fetch_body['domain_name']
    });
});

app.get('/manageDomain', async (req, res) => {
    if (await ascertainSession(req) === false) return res.status(401).redirect('/login');
    res.status(200).send(await loadWebpage('manageDomain.html', req, {
        'DOMAIN_NAME': req.query.domain_name
    }));
});

app.get('/manageDomain/listDomains', async (req, res) => {
    if (await ascertainSession(req) === false) return res.status(401).redirect('/login');
    let qres = await client.query(
        'SELECT domain_name, domain_name_original FROM public.domains WHERE uid = $1',
        [req.session.session_user]
    );
    res.status(200).json(qres.rows);
});

app.get('/manageDomains/getRecords/:domain_name', async (req, res) => {
    if (await ascertainSession(req) === false) return res.status(401).redirect('/login');
    let domain_name = validateDomain(req.params.domain_name);
    if (domain_name === null) {
        return res.status(422).json({
            'success': true,
            'status_text': 'DOMAIN_NAME_INVALID',
            'status_code': 422,
            'records': []
        });
    }
    let qres = await client.query(
        'SELECT registry_id FROM public.domains WHERE uid = $1 AND domain_name = $2',
        [req.session.session_user, domain_name]
    );
    
    if (qres.rowCount === 0) {
        return res.status(404).json({
            'success': false,
            'status_text': 'NO_DOMAIN_FOUND_ON_REGISTRAR',
            'status_code': 404,
            'records': []
        });
    }
    
    let timeauth = new Date().getTime();
    let registry = qres.rows[0].registry_id;
    let registrar_id = registrydb?.[registry]?.['registrar-id'];
    let authtokendata = {
        timeauth,
        registrar_id,
        'domain_name': domain_name,
        'intent': 'list_records'
    };
    let privkey = fs.readFileSync(maindir + registrydb?.[registry]?.['authkey-self-private']?.['file']).toString();
    let authtokenjson = {
        'authtoken': await sign_ml_dsa_87(JSON.stringify(authtokendata), privkey),
        timeauth,
        registrar_id
    };
    
    let registry_address = registrydb?.[registry]?.['ip'];
    let fetch_res = await fetch(`https://${registry_address}/manage-domain/list-records/${domain_name}`, {
        headers: {
            'Authorization': JSON.stringify(authtokenjson)
        }
    });
    let fetch_body = await fetch_res.json();
    if (!fetch_body['success']) {
        if (fetch_res.status === 401) {
            console.error(`[ERROR @ ${getTimestamp()}] Authentication between this registrar and the ${registry} registry is improperly configured.`);
        }
    }
    
    res.status(fetch_res.status).json(fetch_body);
});

app.patch('/manageDomains/updateRecord', async (req, res) => {
    if (await ascertainSession(req) === false) res.redirect('/login');
    
    let domain_name = validateDomain(req.body.domain_name);
    let record_type = req.body.record_type;
    let record_name = req.body.record_name;
    let record_ttl = req.body.record_ttl;
    let record_data = req.body.record_data;
    let record_id = req.body.record_id;
    
    if (domain_name === undefined || record_type === undefined || record_name === undefined || record_ttl === undefined || record_data === undefined || record_id === undefined) {
        return res.status(422).json({
            'success': false,
            'status_text': 'MISSING_DATAFIELDS',
            'status_code': 422
        });
    }
    
    let qres = await client.query(
        'SELECT registry_id FROM public.domains WHERE domain_name = $1 AND uid = $2', [domain_name, req.session.session_user]
    );
    if (qres.rowCount === 0) {
        return res.status(404).json({
            'success': false,
            'status_text': 'DOMAIN_NOT_FOUND_UNDER_USER',
            'status_code': 404
        });
    }
    
    let timeauth = new Date().getTime();
    let registry = qres.rows[0].registry_id;
    let registrar_id = registrydb?.[registry]?.['registrar-id'];
    let authtokendata = {
        timeauth,
        registrar_id,
        'intent': 'update-record',
        domain_name,
        'type': record_type,
        'name': record_name,
        'ttl': record_ttl,
        'data': record_data,
        record_id
    }
    
    let privkey = fs.readFileSync(maindir + registrydb?.[registry]?.['authkey-self-private']?.['file']).toString();
    let authtokenjson = {
        'authtoken': await sign_ml_dsa_87(JSON.stringify(authtokendata), privkey),
        timeauth,
        registrar_id
    };
    
    let registry_address = registrydb?.[registry]?.['ip'];
    if (registry_address === undefined) {
        return res.status(500).json({
            'success': false,
            'status_text': 'SERVER_IMPROPERLY_CONFIGURED',
            'status_code': 500
        });
    }
    let fetch_res = await fetch('https://' + registry_address + '/manage-domain/update-record', {
        'method': 'PATCH',
        'headers': {
            'Authorization': JSON.stringify(authtokenjson),
            'Content-Type': 'application/json'
        },
        'body': JSON.stringify({
            'timeauth': timeauth,
            'registrar_id': registrar_id,
            'domain_name': domain_name,
            'type': record_type,
            'record_name': record_name,
            'ttl': record_ttl,
            'data': record_data,
            'record_id': record_id
        })
    });
    
    res.status(fetch_res.status).json(await fetch_res.json());
});

app.delete('/manageDomains/deleteRecord', async (req, res) => {
    if (await ascertainSession(req) === false) res.redirect('/login');
    
    let domain_name = validateDomain(req.body.domain_name);
    let record_id = req.body.record_id;
    
    if (domain_name === undefined || record_id === undefined) {
        return res.status(422).json({
            'success': false,
            'status_text': 'MISSING_DATAFIELDS',
            'status_code': 422
        });
    }
    
    let qres = await client.query(
        'SELECT registry_id FROM public.domains WHERE domain_name = $1 AND uid = $2', [domain_name, req.session.session_user]
    );
    if (qres.rowCount === 0) {
        return res.status(404).json({
            'success': false,
            'status_text': 'DOMAIN_NOT_FOUND_UNDER_USER',
            'status_code': 404
        });
    }
    
    let timeauth = new Date().getTime();
    let registry = qres.rows[0].registry_id;
    let registrar_id = registrydb?.[registry]?.['registrar-id'];
    let authtokendata = {
        timeauth,
        registrar_id,
        'intent': 'update-record',
        domain_name,
        record_id
    }
    
    let privkey = fs.readFileSync(maindir + registrydb?.[registry]?.['authkey-self-private']?.['file']).toString();
    let authtokenjson = {
        'authtoken': await sign_ml_dsa_87(JSON.stringify(authtokendata), privkey),
        timeauth,
        registrar_id
    };
    
    let registry_address = registrydb?.[registry]?.['ip'];
    if (registry_address === undefined) {
        return res.status(500).json({
            'success': false,
            'status_text': 'SERVER_IMPROPERLY_CONFIGURED',
            'status_code': 500
        });
    }
    let fetch_res = await fetch('https://' + registry_address + '/manage-domain/delete-record', {
        'method': 'DELETE',
        'headers': {
            'Authorization': JSON.stringify(authtokenjson),
            'Content-Type': 'application/json'
        },
        'body': JSON.stringify({
            'timeauth': timeauth,
            'registrar_id': registrar_id,
            'domain_name': domain_name,
            'record_id': record_id
        })
    });
    
    res.status(fetch_res.status).json(await fetch_res.json());
});

app.get('/source-code', (req, res) => {
    if (process.env.SOURCE_CODE) return res.redirect(process.env.SOURCE_CODE);
    return res.status(404).send('Error 404: Not Found');
});

app.get('/tos', (req, res) => {
    res.sendFile(path.resolve(maindir + 'tos.md'));
});

app.get('/setlang/:lang', (req, res) => {
    let langs = req.params.lang.split(';');
    req.session.lang = langs;
    res.status(201).redirect('/');
});

app.get('/style.css', (req, res) => {
    res.status(200).sendFile(path.resolve('style.css'));
});

app.get('/script.js', (req, res) => {
    res.status(200).sendFile(path.resolve('script.js'));
});

https.createServer(options, app).listen(port, () => {
    console.log(`[INFO @ ${getTimestamp()}] Server listening on port ${port}.`);
});