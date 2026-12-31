import crypto from 'crypto';

console.log(`JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`);
console.log(`SUPER_JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`);
