'use strict';

// Захист auth/reset подій від брутфорсу та зловживань.
// Стан in-memory: один інстанс Render; після рестарту лічильники скидаються.

const AUTH_WINDOW_MS = 60 * 1000;
const AUTH_MAX_PER_SOCKET = 20;          // auth-подій за хвилину з одного сокета
const AUTH_MAX_PER_IP = 60;              // auth-подій за хвилину з однієї IP
const LOGIN_MAX_FAILURES = 8;            // після 8 провалів для пари (логін+IP)
const LOGIN_LOCK_MS = 15 * 60 * 1000;    // тимчасова блокування на 15 хв

const socketAuthEvents = new Map(); // socketId -> number[]
const ipAuthEvents = new Map();     // ip -> number[]
const loginFailures = new Map();    // `${login}::${ip}` -> { count, lockedUntil }

function pruneWindow(map, key, now) {
    let arr = map.get(key);
    if (!arr) {
        arr = [];
        map.set(key, arr);
    }
    while (arr.length && now - arr[0] > AUTH_WINDOW_MS) arr.shift();
    return arr;
}

// Повертає false, якщо перевищено ліміт для сокета АБО IP.
function checkAuthRate(socket, ip) {
    const now = Date.now();
    const socketId = socket && socket.id ? socket.id : 'unknown';
    const bySocket = pruneWindow(socketAuthEvents, socketId, now);
    if (bySocket.length >= AUTH_MAX_PER_SOCKET) return false;
    bySocket.push(now);

    const ipKey = ip || 'unknown';
    const byIp = pruneWindow(ipAuthEvents, ipKey, now);
    if (byIp.length >= AUTH_MAX_PER_IP) return false;
    byIp.push(now);

    return true;
}

function clearSocketAuth(socketId) {
    socketAuthEvents.delete(socketId);
}

function normalizeLogin(login) {
    return String(login == null ? '' : login).trim().toLowerCase();
}

function failureKey(login, ip) {
    return normalizeLogin(login) + '::' + (ip || 'unknown');
}

// Блокування прив’язане до пари логін+IP: нападник з іншої IP не може
// навмисно заблокувати вхід жертви з її пристрою.
function isLoginLocked(login, ip) {
    const entry = loginFailures.get(failureKey(login, ip));
    if (!entry || !entry.lockedUntil) return false;
    if (Date.now() >= entry.lockedUntil) {
        loginFailures.delete(failureKey(login, ip));
        return false;
    }
    return true;
}

function loginLockRetryAfterSec(login, ip) {
    const entry = loginFailures.get(failureKey(login, ip));
    if (!entry || !entry.lockedUntil) return 0;
    return Math.max(1, Math.ceil((entry.lockedUntil - Date.now()) / 1000));
}

function recordLoginFailure(login, ip) {
    const key = failureKey(login, ip);
    const now = Date.now();
    const entry = loginFailures.get(key) || { count: 0, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= LOGIN_MAX_FAILURES) {
        entry.lockedUntil = now + LOGIN_LOCK_MS;
        entry.count = 0;
    }
    loginFailures.set(key, entry);
}

function resetLoginFailures(login, ip) {
    loginFailures.delete(failureKey(login, ip));
}

function validatePasswordStrength(password) {
    const value = String(password == null ? '' : password);
    if (value.length < 8) return 'Пароль має містити щонайменше 8 символів';
    if (value.length > 128) return 'Пароль занадто довгий (максимум 128 символів)';
    return null;
}

const INVALID_CREDENTIALS_MESSAGE = 'Невірний логін або пароль';
const TOO_MANY_ATTEMPTS_MESSAGE = 'Забагато спроб. Спробуйте пізніше.';

module.exports = {
    checkAuthRate,
    clearSocketAuth,
    isLoginLocked,
    loginLockRetryAfterSec,
    recordLoginFailure,
    resetLoginFailures,
    validatePasswordStrength,
    INVALID_CREDENTIALS_MESSAGE,
    TOO_MANY_ATTEMPTS_MESSAGE
};
