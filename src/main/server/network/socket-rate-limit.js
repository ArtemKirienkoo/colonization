// Rate limiting для сокет-подій
// Обмежує кількість подій з одного сокета за короткий інтервал,
// щоб запобігти спаму та DoS-атакам на ігрову логіку.

const RATE_LIMIT_WINDOW_MS = 1000;   // 1 секунда вікно
const RATE_LIMIT_MAX_EVENTS = 30;    // максимум 30 подій на сокет за секунду

function createSocketRateLimiter() {
    const rateLimitData = new Map(); // socketId -> { events: number[], resetAt: number }

    function checkRateLimit(socketId) {
        const now = Date.now();
        let entry = rateLimitData.get(socketId);
        if (!entry || now > entry.resetAt) {
            entry = { events: [], resetAt: now + RATE_LIMIT_WINDOW_MS };
            rateLimitData.set(socketId, entry);
        }
        // Прибираємо події за межами вікна
        entry.events = entry.events.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
        entry.events.push(now);
        if (entry.events.length > RATE_LIMIT_MAX_EVENTS) {
            return false; // перевищено ліміт
        }
        return true; // все в нормі
    }

    function deleteSocket(socketId) {
        rateLimitData.delete(socketId);
    }

    function getRateLimitData() {
        return rateLimitData;
    }

    return { checkRateLimit, deleteSocket, getRateLimitData };
}

module.exports = { createSocketRateLimiter, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_EVENTS };
