'use strict';

// Захист auth/reset подій від брутфорсу та зловживань.
// Стан in-memory: один інстанс Render; після рестарту лічильники скидаються.

const AUTH_WINDOW_MS = 60 * 1000;
const AUTH_MAX_PER_SOCKET = 20;          // auth-подій за хвилину з одного сокета
const LOGIN_MAX_FAILURES = 8;             // після 8 провалів
const LOGIN_LOCK_MS = 15 * 60 * 1000;     // тимчасова блокування логіну на 15 хв

const socketAuthEvents = new Map(); // socketId -> number[] (timestamps)
const loginFailures = new Map();   // normalizedLogin -> { count, lockedUntil }

function checkAuthRate(socket) {
    const id = socket && socket.id ? socket.id : 'unknown';
    const now = Date.now();
    let arr = socketAuthEvents.get(id);
    if (!arr) {
        arr = [];
        socketAuthEvents.set(id, arr);
    }
    while (arr.length && now - arr[0] > AUTH_WINDOW_MS) arr.shift();
    if (arr.length >= AUTH_MAX_PER_SOCKET) return false;
    arr.push(now);
    return true;
}

function clearSocketAuth(socketId) {
    socketAuthEvents.delete(socketId);
}

function normalizeLogin(login) {
    return String(login == null ? '' : login).trim().toLowerCase();
}

function isLoginLocked(login) {
    const key = normalizeLogin(login);
    const entry = loginFailures.get(key);
    if (!entry || !entry.lockedUntil) return false;
    if (Date.now() >= entry.lockedUntil) {
        loginFailures.delete(key);
        return false;
    }
    return true;
}

function loginLockRetryAfterSec(login) {
    const entry = loginFailures.get(normalizeLogin(login));
    if (!entry || !entry.lockedUntil) return 0;
    return Math.max(1, Math.ceil((entry.lockedUntil - Date.now()) / 1000));
}

function recordLoginFailure(login) {
    const key = normalizeLogin(login);
    const now = Date.now();
    const entry = loginFailures.get(key) || { count: 0, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= LOGIN_MAX_FAILURES) {
        entry.lockedUntil = now + LOGIN_LOCK_MS;
        entry.count = 0;
    }
    loginFailures.set(key, entry);
}

function resetLoginFailures(login) {
    loginFailures.delete(normalizeLogin(login));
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
