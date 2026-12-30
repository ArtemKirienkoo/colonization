const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function registerFriendRequestsHandler(socket, dependencies) {
    const { getAccountsCollection, getAuthenticatedAccountId, io, socketsByPlayer } = dependencies;

socket.on('friends-request', async ({ sessionToken, friendId } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendId = String(friendId || '').trim();

        if (!playerId || !friendId) {
            socket.emit('friends-request-result', { success: false, error: 'Введіть айді гравця!' });
            return;
        }
        if (playerId === friendId) {
            socket.emit('friends-request-result', { success: false, error: 'Не можна додати в друзі самого себе!' });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                if (!me) {
                    socket.emit('friends-request-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                const fr = await accountsCollection.findOne({ id: friendId });
                if (!fr) {
                    socket.emit('friends-request-result', { success: false, error: 'Гравця з таким айді не знайдено' });
                    return;
                }
                const mine = Array.isArray(me.friends) ? me.friends : [];
                if (mine.includes(fr.nick)) {
                    socket.emit('friends-request-result', { success: false, error: 'Цей гравець вже у твоїх друзях' });
                    return;
                }
                const frRequests = Array.isArray(fr.requests) ? fr.requests : [];
                if (frRequests.includes(me.nick)) {
                    socket.emit('friends-request-result', { success: false, error: 'Запит цьому гравцю вже надіслано' });
                    return;
                }
                const myRequests = Array.isArray(me.requests) ? me.requests : [];
                if (myRequests.includes(fr.nick)) {
                    socket.emit('friends-request-result', { success: false, error: 'Цей гравець уже надіслав тобі запит — прийми його у розділі «Друзі»' });
                    return;
                }
                // У запити отримувача пишемо МІЙ НІК
                await accountsCollection.updateOne({ id: friendId }, { $addToSet: { requests: me.nick } });
                console.log('[friends] Request sent (Atlas):', me.login, '->', fr.nick);
                socket.emit('friends-request-result', { success: true, message: 'Запит надіслано!', friend: { id: fr.id, nick: fr.nick } });
            } catch (e) {
                console.error('[friends] Request error:', e.message);
                socket.emit('friends-request-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    
        if (!accountsCollection) {
            socket.emit('friends-request-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});

socket.on('friends-accept', async ({ sessionToken, friendNick } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendNick = String(friendNick || '').trim();
        if (!playerId || !friendNick) {
            socket.emit('friends-accept-result', { success: false, error: 'Немає даних запиту' });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                const myRequests = (me && Array.isArray(me.requests)) ? me.requests : [];
                if (!me || !myRequests.includes(friendNick)) {
                    socket.emit('friends-accept-result', { success: false, error: 'Запит не знайдено' });
                    return;
                }
                const fr = await accountsCollection.findOne({ nick: friendNick });
                if (!fr) {
                    socket.emit('friends-accept-result', { success: false, error: 'Акаунт гравця не знайдено' });
                    return;
                }
                await accountsCollection.updateOne({ id: playerId }, { $pull: { requests: friendNick }, $addToSet: { friends: friendNick } });
                await accountsCollection.updateOne({ id: fr.id }, { $addToSet: { friends: me.nick } });
                console.log('[friends] Accepted (Atlas):', me.login, '<->', fr.nick);
                socket.emit('friends-accept-result', { success: true, friend: { nick: fr.nick } });
                // Push-повідомлення відправнику запиту, щоб його список оновився одразу
                try {
                    const senderSockets = socketsByPlayer.get(fr.id);
                    if (senderSockets && senderSockets.size) {
                        for (const sid of senderSockets) {
                            io.to(sid).emit('friends-accepted', {
                                friend: { nick: me.nick },
                                message: me.nick + ' прийняв твій запит на дружбу!'
                            });
                        }
                    }
                } catch (_) {}
            } catch (e) {
                console.error('[friends] Accept error:', e.message);
                socket.emit('friends-accept-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    
        if (!accountsCollection) {
            socket.emit('friends-accept-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});

socket.on('friends-decline', async ({ sessionToken, friendNick } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendNick = String(friendNick || '').trim();
        if (!playerId || !friendNick) {
            socket.emit('friends-decline-result', { success: false, error: 'Немає даних запиту' });
            return;
        }
        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                await accountsCollection.updateOne({ id: playerId }, { $pull: { requests: friendNick } });
                const me = (await accountsCollection.findOne({ id: playerId })) || { nick: '' };
                socket.emit('friends-decline-result', { success: true });
                // Push-повідомлення відправнику запиту про відхилення
                try {
                    const senderAcc = await accountsCollection.findOne({ nick: friendNick });
                    const senderSockets = senderAcc ? socketsByPlayer.get(senderAcc.id) : null;
                    if (senderSockets && senderSockets.size) {
                        for (const sid of senderSockets) {
                            io.to(sid).emit('friends-declined', {
                                friend: { nick: me.nick },
                                message: me.nick + ' відхилив твій запит на дружбу.'
                            });
                        }
                    }
                } catch (_) {}
            } catch (e) {
                console.error('[friends] Decline error:', e.message);
                socket.emit('friends-decline-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    
        if (!accountsCollection) {
            socket.emit('friends-decline-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerFriendRequestsHandler };
