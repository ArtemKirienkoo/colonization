const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';

function registerAuthLoginHandler(socket, dependencies) {
    const { createAccountSession, getAccountsCollection, hashPassword, isHashedPassword, verifyPassword } = dependencies;

socket.on('auth-login', async ({ login, password }) => {
        const accountsCollection = getAccountsCollection();
        login = String(login || '').trim();
        password = String(password || '');
        if (!login || !password) {
            socket.emit('auth-login-result', { success: false, error: 'Введіть логін і пароль!' });
            return;
        }
        if (accountsCollection) {
            try {
                const account = await accountsCollection.findOne({ login: login });
                if (!account) {
                    socket.emit('auth-login-result', { success: false, error: 'Такого акаунта не існує' });
                    return;
                }
                if (!verifyPassword(password, account.password)) {
                    socket.emit('auth-login-result', { success: false, error: 'Невірний пароль!' });
                    return;
                }
                if (!isHashedPassword(account.password)) {
                    try {
                        await accountsCollection.updateOne({ id: account.id }, { $set: { password: hashPassword(password) } });
                    } catch (_) { }
                }
                const sessionToken = await createAccountSession(account.id);
                console.log('[auth] Login (Atlas):', account.login, '->', account.id);
                socket.emit('auth-login-result', {
                    success: true,
                    playerId: account.id,
                    nick: account.nick,
                    login: account.login,
                    cups: account.cups || 0,
                    email: account.email || '',
                    sessionToken
                });
            } catch (e) {
                console.error('[auth] Login error:', e.message);
                socket.emit('auth-login-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }
    
        if (!accountsCollection) {
            socket.emit('auth-login-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerAuthLoginHandler };
