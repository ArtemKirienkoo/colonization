// Зміна ніка авторизованого акаунта (ніки — ключі у списках друзів і запитів).
const { getAccountsCollection } = require('../account-storage');
const { getAuthenticatedAccountId } = require('../account-sessions');

const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function escapeRegExp(str) {
    return String(str).replace(/[.*+?^{}()$|[\]\\]/g, '\\$&');
}

function registerAuthNickHandler(socket, dependencies) {
    socket.on('auth-change-nick', async ({ sessionToken, newNick } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        const cleanNick = String(newNick || '').replace(/[<>\u0000-\u001f\u007f]/g, '').trim();

        if (!playerId) {
            socket.emit('auth-change-nick-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        if (!cleanNick || cleanNick.length > 20) {
            socket.emit('auth-change-nick-result', { success: false, error: 'Нік має містити від 1 до 20 символів' });
            return;
        }

        const accountsCollection = getAccountsCollection();
        if (!accountsCollection) {
            socket.emit('auth-change-nick-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
            return;
        }

        try {
            const me = await accountsCollection.findOne({ id: playerId });
            if (!me) {
                socket.emit('auth-change-nick-result', { success: false, error: 'Акаунт не знайдено' });
                return;
            }
            const oldNick = me.nick || '';
            if (oldNick === cleanNick) {
                socket.emit('auth-change-nick-result', { success: true, nick: cleanNick, playerId });
                return;
            }
            const escaped = escapeRegExp(cleanNick);
            const taken = await accountsCollection.findOne({
                id: { $ne: playerId },
                $or: [
                    { nick: cleanNick },
                    { nick: { $regex: '^' + escaped + '$', $options: 'i' } }
                ]
            });
            if (taken) {
                socket.emit('auth-change-nick-result', { success: false, error: 'Цей нік вже зайнятий' });
                return;
            }

            await accountsCollection.updateOne({ id: playerId }, { $set: { nick: cleanNick } });
            // Оновлюємо нік у друзях і запитах інших гравців
            if (oldNick) {
                await accountsCollection.updateMany({ friends: oldNick }, { $set: { 'friends.$': cleanNick } });
                await accountsCollection.updateMany({ requests: oldNick }, { $set: { 'requests.$': cleanNick } });
            }

            console.log('[auth] Nick changed:', me.login, oldNick, '->', cleanNick);
            socket.emit('auth-change-nick-result', { success: true, nick: cleanNick, playerId });
        } catch (e) {
            console.error('[auth] Change nick error:', e.message);
            socket.emit('auth-change-nick-result', { success: false, error: 'Помилка бази даних' });
        }
    });
}

module.exports = { registerAuthNickHandler };
