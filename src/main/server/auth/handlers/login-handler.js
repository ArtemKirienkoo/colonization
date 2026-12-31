const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';
let loginHandlerDummyHash = null;
const {
    checkAuthRate,
    isLoginLocked,
    loginLockRetryAfterSec,
    recordLoginFailure,
    resetLoginFailures,
    INVALID_CREDENTIALS_MESSAGE,
    TOO_MANY_ATTEMPTS_MESSAGE
} = require('../security/auth-guard');
const { connectionKey } = require('../../network/connection-guard');

function registerAuthLoginHandler(socket, dependencies) {
    const { createAccountSession, getAccountsCollection, hashPassword, isHashedPassword, verifyPassword } = dependencies;

socket.on('auth-login', async ({ login, password }) => {
        const accountsCollection = getAccountsCollection();
        login = String(login || '').trim();
        password = String(password || '');
        const ip = connectionKey(socket);
        if (!login || !password) {
            socket.emit('auth-login-result', { success: false, error: 'Введіть логін і пароль!' });
            return;
        }
        if (!checkAuthRate(socket, ip)) {
            socket.emit('auth-login-result', { success: false, error: TOO_MANY_ATTEMPTS_MESSAGE });
            return;
        }
        if (isLoginLocked(login, ip)) {
            socket.emit('auth-login-result', {
                success: false,
                error: TOO_MANY_ATTEMPTS_MESSAGE,
                retryAfterSec: loginLockRetryAfterSec(login, ip)
            });
            return;
        }
        if (accountsCollection) {
            try {
                const account = await accountsCollection.findOne({ login: login });
                if (!account) {
                    // Рівняємо час відповіді з існуючим акаунтом (scrypt), щоб не
                    // можна було перебирати логіни за таймінгом, і не розкриваємо,
                    // існує логін чи ні.
                    let dummyHash = loginHandlerDummyHash;
                    if (!dummyHash) {
                        dummyHash = await hashPassword('dummy-timing-equalizer');
                        loginHandlerDummyHash = dummyHash;
                    }
                    await verifyPassword(password, dummyHash);
                    recordLoginFailure(login, ip);
                    socket.emit('auth-login-result', { success: false, error: INVALID_CREDENTIALS_MESSAGE });
                    return;
                }
                if (!await verifyPassword(password, account.password)) {
                    recordLoginFailure(login, ip);
                    socket.emit('auth-login-result', { success: false, error: INVALID_CREDENTIALS_MESSAGE });
                    return;
                }
                resetLoginFailures(login, ip);
                if (!isHashedPassword(account.password)) {
                    try {
                        await accountsCollection.updateOne({ id: account.id }, { $set: { password: await hashPassword(password) } });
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
