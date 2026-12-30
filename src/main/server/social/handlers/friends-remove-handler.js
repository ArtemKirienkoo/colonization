const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function registerFriendsRemoveHandler(socket, dependencies) {
    const { getAccountsCollection, getAuthenticatedAccountId, io, socketsByPlayer } = dependencies;

socket.on('friends-remove', async ({ sessionToken, friendNick } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendNick = String(friendNick || '').trim();
        if (!playerId || !friendNick) {
            socket.emit('friends-remove-result', { success: false, error: 'Немає даних' });
            return;
        }
        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                if (!me) {
                    socket.emit('friends-remove-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                const mine = Array.isArray(me.friends) ? me.friends : [];
                if (!mine.includes(friendNick)) {
                    socket.emit('friends-remove-result', { success: false, error: 'Цього гравця немає у твоїх друзях' });
                    return;
                }
                await accountsCollection.updateOne({ id: playerId }, { $pull: { friends: friendNick } });
                await accountsCollection.updateOne({ nick: friendNick }, { $pull: { friends: me.nick } });
                console.log('[friends] Removed (Atlas):', me.login, '-/->', friendNick);
                socket.emit('friends-remove-result', { success: true });
                // Push-повідомлення обом сторонам про видалення з друзів
                try {
                    const meSockets = socketsByPlayer.get(playerId);
                    const frAcc = await accountsCollection.findOne({ nick: friendNick });
                    const frSockets = frAcc ? socketsByPlayer.get(frAcc.id) : null;
                    const notify = (sids) => { if (sids && sids.size) for (const sid of sids) io.to(sid).emit('friends-removed', { friend: { nick: friendNick } }); };
                    notify(meSockets);
                    notify(frSockets);
                } catch (_) {}
            } catch (e) {
                console.error('[friends] Remove error:', e.message);
                socket.emit('friends-remove-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    
        if (!accountsCollection) {
            socket.emit('friends-remove-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerFriendsRemoveHandler };
