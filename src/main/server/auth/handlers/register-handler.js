const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';
const { checkAuthRate, validatePasswordStrength, TOO_MANY_ATTEMPTS_MESSAGE } = require('../security/auth-guard');
const { isBreachedPassword } = require('../security/password-breach');

function registerAuthRegisterHandler(socket, dependencies) {
    const { createAccountSession, generateAccountId, generateRandomNick, getAccountsCollection, hashPassword } = dependencies;

socket.on('auth-register', async ({ login, password, email }) => {
        const accountsCollection = getAccountsCollection();
        login = String(login || '').trim();
        password = String(password || '');
        const emailNorm = String(email || '').trim().toLowerCase();
        if (emailNorm && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
            socket.emit('auth-register-result', { success: false, error: 'Введіть коректний email або лишіть поле порожнім' });
            return;
        }
        if (!login || !password) {
            socket.emit('auth-register-result', { success: false, error: 'Введіть логін і пароль!' });
            return;
        }
        if (!checkAuthRate(socket)) {
            socket.emit('auth-register-result', { success: false, error: TOO_MANY_ATTEMPTS_MESSAGE });
            return;
        }
        const passwordError = validatePasswordStrength(password);
        if (passwordError) {
            socket.emit('auth-register-result', { success: false, error: passwordError });
            return;
        }
        if (await isBreachedPassword(password)) {
            socket.emit('auth-register-result', { success: false, error: 'Цей пароль знайдено у публічних витоках. Оберіть інший.' });
            return;
        }
        if (login.length > 20) {
            socket.emit('auth-register-result', { success: false, error: 'Логін занадто довгий (макс. 20 символів)' });
            return;
        }
        const account = {
            id: generateAccountId(),
            login: login,
            nick: await generateRandomNick(),
            password: await hashPassword(password),
            cups: 0,
            email: emailNorm || '',
            friends: [],
            requests: []
        };
        if (accountsCollection) {
            try {
                const exists = await accountsCollection.findOne({ login: login });
                if (exists) {
                    socket.emit('auth-register-result', { success: false, error: 'Такий логін вже занятий!' });
                    return;
                }
                if (emailNorm) {
                    const emailTaken = await accountsCollection.findOne({ email: emailNorm });
                    if (emailTaken) {
                        socket.emit('auth-register-result', { success: false, error: 'Цей email вже використовується!' });
                        return;
                    }
                }
                await accountsCollection.insertOne(account);
                const sessionToken = await createAccountSession(account.id);
                console.log('[auth] Register (Atlas):', login, '->', account.id);
                socket.emit('auth-register-result', {
                    success: true,
                    playerId: account.id,
                    nick: account.nick,
                    login: account.login,
                    cups: 0,
                    email: account.email || '',
                    sessionToken
                });
            } catch (e) {
                console.error('[auth] Register error:', e.message);
                socket.emit('auth-register-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }
    
        if (!accountsCollection) {
            socket.emit('auth-register-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
        }});
}

module.exports = { registerAuthRegisterHandler };
