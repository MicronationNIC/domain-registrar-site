import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { writeFileSync } from 'node:fs';

// Generate ML-DSA-87 keypair
const { publicKey, secretKey } = ml_dsa87.keygen();

// Save raw public key as Base64
writeFileSync('public.key', Buffer.from(publicKey).toString('base64'));

// Save private key as Base64
writeFileSync('private.key', Buffer.from(secretKey).toString('base64'));

console.log('ML-DSA-87 keypair generated.');