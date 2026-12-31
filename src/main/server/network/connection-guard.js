'use strict';

// Обмеження нових Socket.IO-з'єднань з одного ключа за хвилину — coarse flood
// valve. За Render проксі ключ може бути спільним (тоді це фактично глобальний
// ліміт нових конекцій на інстанс), що для невеликої гри є прийнятним захистом
// від connection-flood. Точний per-user brute force додатково різиться
// auth-guard'ом і per-socket rate-limit подій.

const WINDOW_MS = 60 * 1000;

function connectionKey(socket) {
    try {
        const xff = socket.handshake && socket.handshake.headers && socket.handshake.headers['x-forwarded-for'];
        if (typeof xff === 'string' && xff.length) {
            const parts = xff.split(',').map(s => s.trim()).filter(Boolean);
            // Остання адреса додана довіреним проксі; якщо її немає — беремо першу.
            if (parts.length) return parts[parts.length - 1];
        }
    } catch (_) { /* ignore */ }
    return (socket.handshake && socket.handshake.address) ||
        (socket.conn && socket.conn.remoteAddress) || 'unknown';
}

function registerConnectionGuard(io, options = {}) {
    const limit = Number.isInteger(options.perMinute)
        ? options.perMinute
        : (parseInt(process.env.MAX_CONN_PER_MIN, 10) || 120);

    const hits = new Map(); // key -> number[]

    io.use((socket, next) => {
        const key = connectionKey(socket);
        const now = Date.now();
        let timestamps = hits.get(key);
        if (!timestamps) {
            timestamps = [];
            hits.set(key, timestamps);
        }
        while (timestamps.length && now - timestamps[0] > WINDOW_MS) timestamps.shift();
        if (timestamps.length >= limit) {
            return next(new Error('Too many connection attempts. Please try again later.'));
        }
        timestamps.push(now);
        next();
    });

    const sweeper = setInterval(() => {
        const now = Date.now();
        for (const [key, timestamps] of hits) {
            const fresh = timestamps.filter(t => now - t < WINDOW_MS);
            if (fresh.length) hits.set(key, fresh);
            else hits.delete(key);
        }
    }, WINDOW_MS);
    if (typeof sweeper.unref === 'function') sweeper.unref();
}

module.exports = { registerConnectionGuard, connectionKey };
