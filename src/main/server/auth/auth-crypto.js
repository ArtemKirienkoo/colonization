const crypto = require('crypto');
const { promisify } = require('util');

const scryptAsync = promisify(crypto.scrypt);

const ACCOUNT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_ACCOUNT_SESSIONS = 5;
const REJOIN_TOKEN_BYTES = 32;
const SCRYPT_KEYLEN = 64;

function createRejoinToken() {
    return crypto.randomBytes(REJOIN_TOKEN_BYTES).toString('hex');
}

function resolveRejoinToken(room, token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !(room.rejoinTokens instanceof Map)) return null;
    const supplied = Buffer.from(token, 'hex');
    for (const [playerId, storedToken] of room.rejoinTokens) {
        if (typeof storedToken !== 'string' || storedToken.length !== token.length) continue;
        if (crypto.timingSafeEqual(supplied, Buffer.from(storedToken, 'hex'))) return playerId;
    }
    return null;
}

function generateAccountId() {
    return 'p_' + crypto.randomBytes(8).toString('hex');
}

function isHashedPassword(stored) {
    return typeof stored === 'string' && stored.startsWith('scrypt$');
}

async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    // Асинхронний scrypt: синхронний варіант блокував би event loop на кожній
    // реєстрації/логіні (amplification для DoS через auth-події).
    const hash = (await scryptAsync(String(password), salt, SCRYPT_KEYLEN)).toString('hex');
    return 'scrypt$' + salt + '$' + hash;
}

async function verifyPassword(password, stored) {
    if (typeof stored !== 'string') return false;
    // Легасі-паролі у відкритому вигляді: порівнюємо за сталий час.
    if (!isHashedPassword(stored)) {
        const a = Buffer.from(stored);
        const b = Buffer.from(String(password));
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    try {
        const parts = stored.split('$');
        if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
        const [, salt, expectedHex] = parts;
        const expected = Buffer.from(expectedHex, 'hex');
        const actual = await scryptAsync(String(password), salt, SCRYPT_KEYLEN);
        return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
    } catch (error) {
        console.error('[auth] Password verification error:', error.message);
        return false;
    }
}

function hashAccountSession(sessionToken) {
    return crypto.createHash('sha256').update(sessionToken).digest('hex');
}

module.exports = {
    ACCOUNT_SESSION_TTL_MS,
    MAX_ACCOUNT_SESSIONS,
    createRejoinToken,
    resolveRejoinToken,
    generateAccountId,
    isHashedPassword,
    hashPassword,
    verifyPassword,
    hashAccountSession
};
