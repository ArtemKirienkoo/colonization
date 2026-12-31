'use strict';

// Версійний гейт клієнта. Клієнт надсилає version у handshake.auth.clientVersion
// (див. src/ui/js/shared/version-gate-client.js).
// Жорстке відключення вмикається лише коли задано MIN_CLIENT_VERSION (після
// розповсюдження нового інсталятора); за замовчуванням — м’які сповіщення.

const path = require('path');

const CURRENT_VERSION = require(path.join(__dirname, '..', '..', '..', '..', 'package.json')).version || '1.0.0';
const MIN_VERSION = process.env.MIN_CLIENT_VERSION || '0.0.0';

function parseVersion(value) {
    return String(value || '0.0.0').replace(/^v/i, '').split('.').map((n) => {
        const x = parseInt(n, 10);
        return Number.isFinite(x) ? x : 0;
    });
}

function compareVersions(a, b) {
    const pa = parseVersion(a);
    const pb = parseVersion(b);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        const x = pa[i] || 0;
        const y = pb[i] || 0;
        if (x > y) return 1;
        if (x < y) return -1;
    }
    return 0;
}

function registerVersionGuard(io) {
    const minConfigured = compareVersions(MIN_VERSION, '0.0.0') > 0;

    io.on('connection', (socket) => {
        const clientVersion = (socket.handshake && socket.handshake.auth && socket.handshake.auth.clientVersion) || '0.0.0';

        try {
            socket.emit('client-version-info', { current: CURRENT_VERSION, client: clientVersion, min: MIN_VERSION });
        } catch (_) { /* noop */ }

        if (minConfigured && compareVersions(clientVersion, MIN_VERSION) < 0) {
            try {
                socket.emit('force-update', {
                    current: CURRENT_VERSION,
                    min: MIN_VERSION,
                    message: 'Ця версія гри більше не підтримується. Оновіть, будь ласка, клієнт до версії ' + MIN_VERSION + ' або новішої.'
                });
            } catch (_) { /* noop */ }
            const t = setTimeout(() => { try { socket.disconnect(true); } catch (_) { /* noop */ } }, 400);
            if (typeof t.unref === 'function') t.unref();
            return;
        }

        if (compareVersions(clientVersion, CURRENT_VERSION) < 0) {
            try { socket.emit('update-available', { current: CURRENT_VERSION, client: clientVersion }); } catch (_) { /* noop */ }
        }
    });
}

module.exports = { registerVersionGuard, compareVersions, CURRENT_VERSION, MIN_VERSION };
