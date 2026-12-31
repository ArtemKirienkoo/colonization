// Відновлення пароля: код на email -> resetToken -> нова хешована сесія пароля.
const crypto = require('crypto');
const { hashPassword, hashAccountSession } = require('../auth-crypto');
const { getAccountsCollection, findAccountByEmail } = require('../account-storage');
const { accountSessions } = require('../account-sessions');
const { sendResetCodeEmail } = require('../mailer');
const {
    passwordResets,
    resetTokens,
    RESET_CODE_TTL_MS,
    RESET_RESEND_COOLDOWN_MS,
    RESET_MAX_ATTEMPTS,
    RESET_TOKEN_TTL_MS,
    normalizeEmail,
    isValidEmail,
    generateResetCode,
    hashResetCode,
    safeEqualStr
} = require('../password-reset');

const DB_UNAVAILABLE_MESSAGE = 'База акаунтів тимчасово недоступна. Спробуйте пізніше.';
const { checkAuthRate, validatePasswordStrength, TOO_MANY_ATTEMPTS_MESSAGE } = require('../security/auth-guard');
const { isBreachedPassword } = require('../security/password-breach');

function registerAuthPasswordResetHandlers(socket, dependencies) {
    socket.on('auth-forgot-password', async ({ email } = {}) => {
        const emailNorm = normalizeEmail(email);
        if (!isValidEmail(emailNorm)) {
            socket.emit('auth-forgot-password-result', { success: false, error: 'Введіть коректний email' });
            return;
        }
        if (!checkAuthRate(socket)) {
            socket.emit('auth-forgot-password-result', { success: false, error: TOO_MANY_ATTEMPTS_MESSAGE });
            return;
        }
        if (!getAccountsCollection()) {
            socket.emit('auth-forgot-password-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
            return;
        }

        try {
            const acc = await findAccountByEmail(emailNorm);
            if (!acc) {
                // Не розкриваємо, чи існує email: відповідаємо так само, як для
                // існуючого (без реальної відправки листа).
                socket.emit('auth-forgot-password-result', { success: true, devMode: true });
                return;
            }

            const now = Date.now();
            const existing = passwordResets.get(emailNorm);
            if (existing && now - (existing.lastSentAt || 0) < RESET_RESEND_COOLDOWN_MS) {
                const retryAfterSec = Math.ceil((RESET_RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
                socket.emit('auth-forgot-password-result', {
                    success: false,
                    error: 'Зачекайте ' + retryAfterSec + ' с перед повторною відправкою коду',
                    retryAfterSec
                });
                return;
            }

            const code = generateResetCode();
            const record = {
                codeHash: hashResetCode(code),
                expiresAt: now + RESET_CODE_TTL_MS,
                attempts: 0,
                lastSentAt: now,
                accountId: acc.id,
                login: acc.login || acc.nick || ''
            };
            passwordResets.set(emailNorm, record);

            let mailResult;
            try {
                mailResult = await sendResetCodeEmail(emailNorm, code);
            } catch (err) {
                passwordResets.delete(emailNorm);
                console.error('[reset] Send code failed:', err.message);
                socket.emit('auth-forgot-password-result', { success: false, error: 'Не вдалося надіслати лист. Спробуйте пізніше.' });
                return;
            }

            const sent = typeof mailResult === 'boolean' ? mailResult : !!(mailResult && mailResult.sent);
            socket.emit('auth-forgot-password-result', { success: true, devMode: !sent });
        } catch (e) {
            console.error('[reset] Forgot password error:', e.message);
            socket.emit('auth-forgot-password-result', { success: false, error: 'Помилка бази даних' });
        }
    });

    socket.on('auth-verify-reset-code', async ({ email, code } = {}) => {
        if (!checkAuthRate(socket)) {
            socket.emit('auth-verify-reset-code-result', { success: false, error: TOO_MANY_ATTEMPTS_MESSAGE });
            return;
        }
        const emailNorm = normalizeEmail(email);
        const record = passwordResets.get(emailNorm);
        if (!record) {
            socket.emit('auth-verify-reset-code-result', { success: false, error: 'Код підтвердження не знайдено або застарів. Запросіть новий.' });
            return;
        }
        const now = Date.now();
        if (now > record.expiresAt) {
            passwordResets.delete(emailNorm);
            socket.emit('auth-verify-reset-code-result', { success: false, error: 'Термін дії коду минув. Запросіть новий.' });
            return;
        }
        if (record.attempts >= RESET_MAX_ATTEMPTS) {
            socket.emit('auth-verify-reset-code-result', { success: false, error: 'Перевищено ліміт спроб. Запросіть новий код.' });
            return;
        }

        const ok = safeEqualStr(record.codeHash, hashResetCode(String(code || '').trim()));
        if (!ok) {
            record.attempts += 1;
            if (record.attempts >= RESET_MAX_ATTEMPTS) {
                passwordResets.delete(emailNorm);
                socket.emit('auth-verify-reset-code-result', { success: false, error: 'Перевищено ліміт спроб. Запросіть новий код.' });
            } else {
                socket.emit('auth-verify-reset-code-result', { success: false, error: 'Неправильний код підтвердження' });
            }
            return;
        }

        passwordResets.delete(emailNorm);
        const resetToken = crypto.randomBytes(32).toString('hex');
        resetTokens.set(hashAccountSession(resetToken), {
            accountId: record.accountId,
            login: record.login || '',
            expiresAt: now + RESET_TOKEN_TTL_MS
        });
        socket.emit('auth-verify-reset-code-result', { success: true, resetToken, login: record.login || '' });
    });

    socket.on('auth-reset-password-confirm', async ({ resetToken, newPassword } = {}) => {
        if (!checkAuthRate(socket)) {
            socket.emit('auth-reset-password-confirm-result', { success: false, error: TOO_MANY_ATTEMPTS_MESSAGE });
            return;
        }
        const pass = String(newPassword || '');
        const passwordError = validatePasswordStrength(pass);
        if (passwordError) {
            socket.emit('auth-reset-password-confirm-result', { success: false, error: passwordError });
            return;
        }
        if (await isBreachedPassword(pass)) {
            socket.emit('auth-reset-password-confirm-result', { success: false, error: 'Цей пароль знайдено у публічних витоках. Оберіть інший.' });
            return;
        }
        const tokenHash = typeof resetToken === 'string' && resetToken ? hashAccountSession(resetToken) : '';
        const rec = tokenHash ? resetTokens.get(tokenHash) : null;
        if (!rec) {
            socket.emit('auth-reset-password-confirm-result', { success: false, error: 'Токен скидання недійсний або застарів' });
            return;
        }
        if (Date.now() > rec.expiresAt) {
            resetTokens.delete(tokenHash);
            socket.emit('auth-reset-password-confirm-result', { success: false, error: 'Токен скидання застарів. Почніть заново.' });
            return;
        }

        const accountsCollection = getAccountsCollection();
        if (!accountsCollection) {
            socket.emit('auth-reset-password-confirm-result', { success: false, error: DB_UNAVAILABLE_MESSAGE });
            return;
        }

        try {
            const result = await accountsCollection.updateOne(
                { id: rec.accountId },
                { $set: { password: await hashPassword(pass), sessionTokens: [] } }
            );
            if (!result || !result.matchedCount) {
                socket.emit('auth-reset-password-confirm-result', { success: false, error: 'Акаунт не знайдено' });
                return;
            }
            // Відкликаємо всі активні сесії акаунта
            for (const [hash, session] of accountSessions) {
                if (session && session.accountId === rec.accountId) accountSessions.delete(hash);
            }
            resetTokens.delete(tokenHash);
            socket.emit('auth-reset-password-confirm-result', { success: true });
        } catch (e) {
            console.error('[reset] Confirm reset error:', e.message);
            socket.emit('auth-reset-password-confirm-result', { success: false, error: 'Помилка бази даних' });
        }
    });
}

module.exports = { registerAuthPasswordResetHandlers };
