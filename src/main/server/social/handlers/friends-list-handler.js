const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function registerFriendsListHandler(socket, dependencies) {
    const { friendOnlineState, getAccountsCollection, getAuthenticatedAccountId } = dependencies;

socket.on('friends-get', async ({ sessionToken } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);

        if (!playerId) {
            socket.emit('friends-get-result', { success: false, error: 'Не вказано айді гравця' });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                if (!me) {
                    socket.emit('friends-get-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                // У БД зберігаються НІКИ друзів/запитів
                const friendNicks = Array.isArray(me.friends) ? me.friends : [];
                const reqNicks = Array.isArray(me.requests) ? me.requests : [];
                const friends = await Promise.all(friendNicks.map(async n => ({ nick: n, state: await friendOnlineState(n) })));
                const requests = reqNicks.map(n => ({ nick: n }));
                socket.emit('friends-get-result', { success: true, friends, requests });
            } catch (e) {
                console.error('[friends] Get error:', e.message);
                socket.emit('friends-get-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }
    
        if (!accountsCollection) {
            socket.emit('friends-get-result', { success: false, friends: [], requests: [], error: DB_UNAVAILABLE_MESSAGE });
        }});

socket.on('requests-count', async ({ sessionToken } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!playerId) {
            socket.emit('requests-count-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId }, { projection: { _id: 0, requests: 1 } });
                const count = (me && Array.isArray(me.requests)) ? me.requests.length : 0;
                socket.emit('requests-count-result', { success: true, count });
            } catch (e) {
                socket.emit('requests-count-result', { success: false, error: 'Помилка бази даних' });
            }
        }
    
        if (!accountsCollection) {
            socket.emit('requests-count-result', { success: false, count: 0, error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerFriendsListHandler };
