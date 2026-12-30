// Основний оркестратор підключення Socket.IO.
// Порядок реєстрації обробників збережено ідентичним до попереднього socket-connection.js.
const { registerAuthHandlers } = require('../auth/handlers/auth-handlers');
const { registerSocialHandlers } = require('../social/social-handlers');
const { registerPresenceHandlers } = require('./presence-handlers');
const { registerPresenceDisconnectHandler, registerRoomDisconnectHandler } = require('./disconnect-handlers');
const { registerRoomAndGameHandlers } = require('./socket-registrars');

function registerConnectionHandlers(io, ctx) {
    const { accountServices, crypto, socketsByPlayer } = ctx;

    io.on('connection', (socket) => {
console.log('Player connected:', socket.id);

socket.on('error', (error) => {
            console.error('Socket error for', socket.id, ':', error);
        });

        // === AUTH HANDLERS ===
registerAuthHandlers(socket, {
            getAccountsCollection: accountServices.getAccountsCollection,
            accountSessions: accountServices.accountSessions,
            generateAccountId: accountServices.generateAccountId || (() => crypto.randomBytes(16).toString('hex')),
            generateRandomNick: accountServices.generateRandomNick,
            hashPassword: accountServices.hashPassword || ctx.hashPassword,
            verifyPassword: accountServices.verifyPassword || ctx.verifyPassword,
            isHashedPassword: accountServices.isHashedPassword || ctx.isHashedPassword,
            createAccountSession: accountServices.createAccountSession,
            getAuthenticatedAccountId: accountServices.getAuthenticatedAccountId,
            hashAccountSession: accountServices.hashAccountSession || ctx.hashAccountSession
        });

        // === PRESENCE ===
        registerPresenceHandlers(socket, { ...ctx, io });

        // === DISCONNECT (presence + rate limit) ===
        registerPresenceDisconnectHandler(socket, { ...ctx, io });

        // === SOCIAL HANDLERS ===
registerSocialHandlers(socket, {
            getAccountsCollection: accountServices.getAccountsCollection,
            friendOnlineState: accountServices.friendOnlineState,
            getAuthenticatedAccountId: accountServices.getAuthenticatedAccountId,
            io,
            isValidEmail: accountServices.isValidEmail,
            normalizeEmail: accountServices.normalizeEmail,
            socketsByPlayer
        });

        // === ROOM / GAMEPLAY / ADMIN / MATCHMAKING HANDLERS ===
        registerRoomAndGameHandlers(socket, { ...ctx, io });

        // === DISCONNECT (game rooms) ===
        registerRoomDisconnectHandler(socket, { ...ctx, io });
    });
}

module.exports = { registerConnectionHandlers };
