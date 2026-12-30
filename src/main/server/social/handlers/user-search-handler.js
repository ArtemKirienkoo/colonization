const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function registerUserSearchHandler(socket, dependencies) {
    const { getAccountsCollection, getAuthenticatedAccountId } = dependencies;

socket.on('users-search', async ({ sessionToken, query } = {}) => {
        const accountsCollection = getAccountsCollection();
        const excludePlayerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!excludePlayerId) {
            socket.emit('users-search-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        const q = String(query || '').trim().toLowerCase();
        const LIMIT = 8;

        if (!q || q.length < 2) {
            socket.emit('users-search-result', { success: true, users: [] });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                // Пошук СТРОГО за айді (префікс, щоб працював живий пошук під час вводу)
                const matchStage = { id: { $ne: excludePlayerId, $regex: '^' + escaped, $options: 'i' } };
                const me = await accountsCollection.findOne({ id: excludePlayerId });
                const myNick = me ? me.nick : '';
                const myFriends = new Set((me && Array.isArray(me.friends)) ? me.friends : []);
                const myRequests = new Set((me && Array.isArray(me.requests)) ? me.requests : []);
                const docs = await accountsCollection.aggregate([
                    { $match: matchStage },
                    { $limit: LIMIT },
                    { $project: { _id: 0, id: 1, nick: 1, requests: 1 } }
                ]).toArray();
                // Точний збіг айді — першим у списку
                docs.sort((a, b) => (a.id.toLowerCase() === q ? 0 : 1) - (b.id.toLowerCase() === q ? 0 : 1));
                const users = docs.map(d => {
                    let status = 'none';
                    if (myFriends.has(d.nick)) status = 'friend';
                    else if (Array.isArray(d.requests) && d.requests.includes(myNick)) status = 'sent';
                    else if (myRequests.has(d.nick)) status = 'received';
                    return { id: d.id, nick: d.nick, status };
                });
                socket.emit('users-search-result', { success: true, users });
            } catch (e) {
                console.error('[users] Search error:', e.message);
                socket.emit('users-search-result', { success: false, error: 'Помилка бази даних' });
            }
        }
    
        if (!accountsCollection) {
            socket.emit('users-search-result', { success: false, users: [], error: DB_UNAVAILABLE_MESSAGE });
        }});

socket.on('users-random', async ({ sessionToken } = {}) => {
        const accountsCollection = getAccountsCollection();
        const excludePlayerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!excludePlayerId) {
            socket.emit('users-random-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        const LIMIT = 12;
        const statusOf = (me, acc) => {
            const myFriends = (me && Array.isArray(me.friends)) ? me.friends : [];
            const myRequests = (me && Array.isArray(me.requests)) ? me.requests : [];
            const myNick = me ? me.nick : '';
            if (myFriends.includes(acc.nick)) return 'friend';
            if (Array.isArray(acc.requests) && acc.requests.includes(myNick)) return 'sent';
            if (myRequests.includes(acc.nick)) return 'received';
            return 'none';
        };

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const matchStage = excludePlayerId ? { id: { $ne: excludePlayerId } } : {};
                const me = await accountsCollection.findOne({ id: excludePlayerId });
                const docs = await accountsCollection.aggregate([
                    { $match: matchStage },
                    { $sample: { size: LIMIT } }
                ]).toArray();
                const users = docs.map(d => ({ id: d.id, nick: d.nick, status: statusOf(me, d) }));
                socket.emit('users-random-result', { success: true, users });
            } catch (e) {
                console.error('[users] Random error:', e.message);
                socket.emit('users-random-result', { success: false, error: 'Помилка бази даних' });
            }
        }
    
        if (!accountsCollection) {
            socket.emit('users-random-result', { success: false, users: [], error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerUserSearchHandler };
