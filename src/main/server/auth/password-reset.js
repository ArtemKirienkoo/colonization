const crypto = require('crypto');
const { storageState } = require('./storage-state');
const { accountSessions } = require('./account-sessions');

const passwordResets = new Map();

const resetTokens = new Map();

const RESET_CODE_TTL_MS = 10 * 60 * 1000;

const RESET_RESEND_COOLDOWN_MS = 60 * 1000;

const RESET_MAX_ATTEMPTS = 5;

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

function normalizeEmail(v) {
    return String(v || '').trim().toLowerCase();
}

function isValidEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
}

function generateResetCode() {
    // 6-значний числовий код
    return String(crypto.randomInt(100000, 1000000));
}

function hashResetCode(code) {
    // Код зберігаємо лише як хеш: навіть витік памʼяті не дає готових кодів
    return crypto.createHash('sha256').update('colonization-reset:' + String(code)).digest('hex');
}

function safeEqualStr(a, b) {
    const ba = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// Періодичне очищення прострочених reset-кодів, reset-токенів та сесій акаунтів.
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of passwordResets) if (now > v.expiresAt) passwordResets.delete(k);
    for (const [k, v] of resetTokens) if (now > v.expiresAt) resetTokens.delete(k);
    for (const [tokenHash, session] of accountSessions) {
        if (now >= session.expiresAt) accountSessions.delete(tokenHash);
    }
    if (storageState.accountsCollection) {
        storageState.accountsCollection.updateMany(
            {},
            { $pull: { sessionTokens: { expiresAt: { $lte: now } } } }
        ).catch(error => console.error('[auth] Session cleanup failed:', error.message));
    }
}, 5 * 60 * 1000).unref();

module.exports = {
    passwordResets,
    resetTokens,
    RESET_CODE_TTL_MS,
    RESET_RESEND_COOLDOWN_MS,
    RESET_MAX_ATTEMPTS,
    RESET_TOKEN_TTL_MS,
    normalizeEmail,
    isValidEmail,
    generateResetCode,
    hashResetCode,
    safeEqualStr
};
