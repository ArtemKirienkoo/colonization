const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function registerEmailBindHandler(socket, dependencies) {
    const { getAccountsCollection, getAuthenticatedAccountId, isValidEmail, normalizeEmail } = dependencies;

socket.on('account-bind-email', async ({ sessionToken, email } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        const norm = normalizeEmail(email);

        if (!playerId) {
            socket.emit('account-bind-email-result', { success: false, error: 'Акаунт не знайдено' });
            return;
        }
        if (!isValidEmail(norm)) {
            socket.emit('account-bind-email-result', { success: false, error: 'Введіть коректний email' });
            return;
        }

        if (accountsCollection) {
            try {
                const acc = await accountsCollection.findOne({ id: playerId });
                if (!acc) {
                    socket.emit('account-bind-email-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                const taken = await accountsCollection.findOne({ email: norm });
                if (taken && taken.id !== playerId) {
                    socket.emit('account-bind-email-result', { success: false, error: 'Цей email вже привʼязаний до іншого акаунта' });
                    return;
                }
                await accountsCollection.updateOne({ id: playerId }, { $set: { email: norm } });
                console.log('[auth] Email bound (Atlas):', acc.login, '->', norm);
                socket.emit('account-bind-email-result', { success: true, email: norm });
            } catch (e) {
                console.error('[auth] Bind email error:', e.message);
                socket.emit('account-bind-email-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }

    
        if (!accountsCollection) {
            socket.emit('account-bind-email-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerEmailBindHandler };
