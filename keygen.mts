import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

// Generate ML-DSA-87 keypair
const { publicKey, secretKey } = ml_dsa87.keygen();

if (!existsSync('keys')) mkdirSync('keys', 0o700)

// Save raw public key as Base64
writeFileSync('keys/public.key', Buffer.from(publicKey).toString('base64'), { mode: 0o600 });

// Save private key as Base64
writeFileSync('keys/private.key', Buffer.from(secretKey).toString('base64'), { mode: 0o600 });

console.log('ML-DSA-87 keypair generated.');