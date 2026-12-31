'use strict';

// Перевірка пароля по базі зламаних HIBP (k-anonymity, модель з 5 символів SHA1).
// Жодних повних паролів/хешів назовні не передається. Fail-open: якщо сервіс
// недоступний або перевірка вимкнена, реєстрація не блокується.

const crypto = require('crypto');

function breachCheckEnabled() {
    if (process.env.PASSWORD_BREACH_CHECK === '1') return true;
    if (process.env.PASSWORD_BREACH_CHECK === '0') return false;
    return process.env.NODE_ENV === 'production';
}

async function isBreachedPassword(password) {
    if (!breachCheckEnabled()) return false;
    const value = String(password == null ? '' : password);
    if (!value) return false;
    try {
        const sha1 = crypto.createHash('sha1').update(value, 'utf8').digest('hex').toUpperCase();
        const prefix = sha1.slice(0, 5);
        const suffix = sha1.slice(5);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        let body = '';
        try {
            const res = await fetch('https://api.pwnedpasswords.com/range/' + prefix, {
                signal: controller.signal,
                headers: { 'Add-Padding': 'true' }
            });
            if (!res.ok) return false;
            body = await res.text();
        } finally {
            clearTimeout(timer);
        }
        for (const line of body.split('\n')) {
            const [hashSuffix, count] = line.trim().split(':');
            if (hashSuffix === suffix && parseInt(count, 10) > 0) return true;
        }
        return false;
    } catch (_) {
        return false; // fail-open
    }
}

module.exports = { isBreachedPassword, breachCheckEnabled };
