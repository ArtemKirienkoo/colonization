const crypto = require('crypto');
const { storageState } = require('./storage-state');
const { accountSessions } = require('./account-sessions');
const { ACCOUNT_SESSION_TTL_MS, MAX_ACCOUNT_SESSIONS, isHashedPassword, hashPassword } = require('./auth-crypto');

const MONGODB_URI = process.env.MONGODB_URI || '';

async function generateRandomNick() {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const digits = '0123456789';
    // Ніки унікальні (вони є ключем у списках друзів), тому перевіряємо зайнятість
    for (let attempt = 0; attempt < 20; attempt++) {
        let nick = '';
        const letterCount = 6 + crypto.randomInt(3);
        for (let i = 0; i < letterCount; i++) {
            nick += letters[crypto.randomInt(letters.length)];
        }
        const digitCount = 2 + crypto.randomInt(3);
        for (let i = 0; i < digitCount; i++) {
            nick += digits[crypto.randomInt(digits.length)];
        }
        if (!(await storageState.accountsCollection?.findOne({ nick }))) return nick;
    }
    return 'player' + Date.now().toString(36);
}

async function initAccountsStorage(options = {}) {
    if (options && options.accountsCollection) {
        storageState.accountsCollection = options.accountsCollection;
        return;
    }
    if (!MONGODB_URI) return;
    try {
        const { MongoClient } = require('mongodb');
        const client = new MongoClient(MONGODB_URI);
        await client.connect();
        storageState.accountsCollection = client.db('colonization').collection('accounts');
        console.log('[auth] Connected to MongoDB Atlas - accounts are stored PERMANENTLY');
        // Одноразова конвертація старих масивів друзів/запитів (айді) у ніки
        const all = await storageState.accountsCollection.find({}).toArray();
        for (const account of all) {
            if (!account || !account.id || !Array.isArray(account.sessionTokens)) continue;
            const now = Date.now();
            const validSessions = account.sessionTokens
                .filter(session => session && typeof session === 'object')
                .map(session => ({
                    tokenHash: session.tokenHash,
                    createdAt: Number(session.createdAt),
                    expiresAt: Number(session.expiresAt)
                }))
                .filter(session =>
                    typeof session.tokenHash === 'string' &&
                    /^[a-f0-9]{64}$/.test(session.tokenHash) &&
                    Number.isFinite(session.expiresAt) &&
                    session.expiresAt > now
                )
                .map(session => ({
                    ...session,
                    createdAt: Number.isFinite(session.createdAt)
                        ? session.createdAt
                        : session.expiresAt - ACCOUNT_SESSION_TTL_MS
                }))
                .sort((a, b) => a.createdAt - b.createdAt)
                .slice(-MAX_ACCOUNT_SESSIONS);

            for (const session of validSessions) {
                accountSessions.set(session.tokenHash, {
                    accountId: account.id,
                    createdAt: session.createdAt,
                    expiresAt: session.expiresAt
                });
            }
            if (JSON.stringify(validSessions) !== JSON.stringify(account.sessionTokens)) {
                await storageState.accountsCollection.updateOne(
                    { id: account.id },
                    { $set: { sessionTokens: validSessions } }
                );
            }
        }
        const idToNick = new Map();
        all.forEach(a => { if (a && a.id && a.nick) idToNick.set(a.id, a.nick); });
        for (const a of all) {
            const conv = (arr) => (Array.isArray(arr) ? arr : []).map(v => idToNick.get(v) || v);
            const f = conv(a.friends);
            const r = conv(a.requests);
            if (JSON.stringify(f) !== JSON.stringify(a.friends) || JSON.stringify(r) !== JSON.stringify(a.requests)) {
                await storageState.accountsCollection.updateOne({ id: a.id }, { $set: { friends: f, requests: r } });
                console.log('[friends] Migrated to nicks:', a.login);
            }
        }
        // Одноразова міграція БД: паролі у відкритому вигляді -> scrypt-хеші
        for (const a of all) {
            if (
                a && typeof a.password === 'string' &&
                a.password.length > 0 && !isHashedPassword(a.password)
            ) {
                await storageState.accountsCollection.updateOne({ id: a.id }, { $set: { password: await hashPassword(a.password) } });
                console.log('[auth] Hashed legacy plaintext password for:', a.login);
            }
        }
        // Унікальний індекс: email (потрібен для відновлення пароля). Sparse — бо поле є не в всіх.
        try { await storageState.accountsCollection.createIndex({ email: 1 }, { unique: true, sparse: true }); } catch (_) {}
        // Індекси для частих авторизованих запитів (id — кожна auth/social операція,
        // login — вхід, nick — друзі/пошук). Унікальність nick закриває race у перевірці
        // на рівні застосунку; якщо в історії вже є дублікати, індекс не створиться (не фатально).
        try { await storageState.accountsCollection.createIndex({ id: 1 }, { unique: true }); } catch (_) {}
        try { await storageState.accountsCollection.createIndex({ login: 1 }, { unique: true }); } catch (_) {}
        try { await storageState.accountsCollection.createIndex({ nick: 1 }); } catch (_) {}
    } catch (e) {
        console.error('[auth] MongoDB connection FAILED, falling back to local JSON:', e.message);
        storageState.accountsCollection = null;
    }
}

async function findAccountByEmail(email) {
    const norm = String(email || '').toLowerCase();
    if (!norm) return null;
    if (!storageState.accountsCollection) return null;
    return storageState.accountsCollection.findOne({ email: norm });
}

async function findAccountByNick(nick) {
    if (!storageState.accountsCollection) return null;
    return storageState.accountsCollection.findOne({ nick });
}

function getAccountsCollection() {
        return storageState.accountsCollection;
    }

module.exports = {
    MONGODB_URI,
    generateRandomNick,
    initAccountsStorage,
    getAccountsCollection,
    findAccountByEmail,
    findAccountByNick
};
