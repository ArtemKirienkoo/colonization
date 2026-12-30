// Middleware Socket.IO: rate limit та перевірка формату payload кожної події.

function registerSocketMiddleware(io, { checkRateLimit }) {
io.use((socket, next) => {
    const originalOn = socket.on.bind(socket);
    socket.on = (event, handler) => {
        if (typeof event === 'string' && event !== 'connect' && event !== 'disconnect' && event !== 'error' && event !== 'new_listener' && event !== 'remove_listener') {
            const wrappedHandler = (...args) => {
                if (!checkRateLimit(socket.id)) {
                    console.warn('[RATE LIMIT] Socket', socket.id, 'перевищив ліміт для події:', event);
                    return; // ігноруємо вхідну подію
                }
                if (args.length === 0) {
                    args.push({});
                } else if (!args[0] || typeof args[0] !== 'object' || Array.isArray(args[0])) {
                    console.warn('[socket] Rejected malformed payload from', socket.id, 'for event:', event);
                    socket.emit('protocol-error', { message: 'Некоректний формат запиту.' });
                    return;
                }
                return handler(...args);
            };
            return originalOn(event, wrappedHandler);
        }
        return originalOn(event, handler);
    };
    next();
});
}

module.exports = { registerSocketMiddleware };
