// Graceful shutdown для хмарних оновлень та SIGINT/SIGTERM (лише в CLI-режимі).

function registerGracefulShutdown({ io, server, rooms, disconnectTimers, roomCloseHooks }) {
    let shuttingDown = false;

    function shutdown(signal) {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log('[server] Received ' + signal + ', shutting down gracefully...');
        try {
            for (const entry of disconnectTimers.values()) {
                if (entry && entry.timer) clearTimeout(entry.timer);
            }
            disconnectTimers.clear();
            for (const room of rooms.values()) {
                if (room && room.handshakeTimer) {
                    clearTimeout(room.handshakeTimer);
                    room.handshakeTimer = null;
                }
            }
            rooms.clear();
            if (roomCloseHooks) {
                for (const hook of roomCloseHooks) {
                    try { hook(null); } catch (_) {}
                }
            }
            try { io.close(); } catch (_) {}
            try {
                server.close(() => process.exit(0));
            } catch (_) {
                process.exit(0);
            }
            const forceTimer = setTimeout(() => process.exit(0), 5000);
            if (forceTimer && typeof forceTimer.unref === 'function') forceTimer.unref();
        } catch (err) {
            console.error('[server] Error during shutdown:', err);
            process.exit(1);
        }
    }

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = { registerGracefulShutdown };
