const crypto = require('crypto');
const { ACCOUNT_SESSION_TTL_MS, MAX_ACCOUNT_SESSIONS, hashAccountSession } = require('./auth-crypto');
const { storageState } = require('./storage-state');

const accountSessions = new Map();

let presenceBySocket = new Map();
let socketsByPlayer = new Map();

function setPresenceMaps(pBySocket, sByPlayer) {
    if (pBySocket) presenceBySocket = pBySocket;
    if (sByPlayer) socketsByPlayer = sByPlayer;
}

async function lookupAccountByNick(nick) {
    if (!storageState.accountsCollection) return null;
    return storageState.accountsCollection.findOne({ nick });
}

async function createAccountSession(accountId) {
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashAccountSession(sessionToken);
    const createdAt = Date.now();
    const expiresAt = createdAt + ACCOUNT_SESSION_TTL_MS;
    const session = { tokenHash, createdAt, expiresAt };
    await storageState.accountsCollection.updateOne(
        { id: accountId },
        { $pull: { sessionTokens: { $or: [{ expiresAt: { $lte: createdAt } }, { expiresAt: { $exists: false } }] } } }
    );
    const result = await storageState.accountsCollection.updateOne(
        { id: accountId },
        { $push: { sessionTokens: { $each: [session], $slice: -MAX_ACCOUNT_SESSIONS } } }
    );
    if (!result.matchedCount) throw new Error('Account not found while creating session');
    accountSessions.set(tokenHash, { accountId, createdAt, expiresAt });
    const sessionsForAccount = [...accountSessions.entries()]
        .filter(([, stored]) => stored.accountId === accountId)
        .sort((a, b) => a[1].createdAt - b[1].createdAt);
    while (sessionsForAccount.length > MAX_ACCOUNT_SESSIONS) {
        const [oldestHash] = sessionsForAccount.shift();
        accountSessions.delete(oldestHash);
    }
    return sessionToken;
}

function getAuthenticatedAccountId(socket, sessionToken) {
    if (typeof sessionToken !== 'string' || !/^[a-f0-9]{64}$/.test(sessionToken)) return null;
    const sessionHash = hashAccountSession(sessionToken);
    const session = accountSessions.get(sessionHash);
    if (!session) return null;
    if (Date.now() >= session.expiresAt) {
        accountSessions.delete(sessionHash);
        return null;
    }
    socket.data.accountId = session.accountId;
    socket.data.accountSessionHash = sessionHash;
    return session.accountId;
}

async function friendOnlineState(friendNick) {
    const acc = await lookupAccountByNick(friendNick);
    if (!acc || !acc.id) return 'offline';
    const set = socketsByPlayer.get(acc.id);
    if (!set || !set.size) return 'offline';
    for (const sid of set) {
        const info = presenceBySocket.get(sid);
        if (info && info.inGame) return 'ingame';
    }
    return 'online';
}

module.exports = { accountSessions, setPresenceMaps, createAccountSession, getAuthenticatedAccountId, friendOnlineState };
