'use strict';

// Захист процесу від неперехоплених помилок:
//  - unhandledRejection: логуємо, але не валимо процес (часто це ізольований запит);
//  - uncaughtException: стан процесу після нього не визначений — логуємо і
//    акуратно виходимо, щоб Render/supervisor перезапустив інстанс.

function registerProcessGuard() {
    process.on('unhandledRejection', (reason) => {
        try {
            console.error('[process] Unhandled promise rejection:', reason && reason.stack ? reason.stack : reason);
        } catch (_) { /* noop */ }
    });

    process.on('uncaughtException', (err) => {
        try {
            console.error('[process] Uncaught exception, shutting down:', err && err.stack ? err.stack : err);
        } catch (_) { /* noop */ }
        // Даємо стеку/логам записатися, потім вихід (supervisor перезапустить).
        setTimeout(() => process.exit(1), 250).unref();
    });
}

module.exports = { registerProcessGuard };
