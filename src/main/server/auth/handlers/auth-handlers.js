const { registerAuthRegisterHandler } = require('./register-handler');
const { registerAuthLoginHandler } = require('./login-handler');
const { registerAuthSessionHandlers } = require('./session-handlers');
const { registerAuthNickHandler } = require('./nick-handler');
const { registerAuthPasswordResetHandlers } = require('./password-reset-handlers');

function registerAuthHandlers(socket, dependencies) {
    registerAuthRegisterHandler(socket, dependencies);
    registerAuthLoginHandler(socket, dependencies);
    registerAuthSessionHandlers(socket, dependencies);
    registerAuthNickHandler(socket, dependencies);
    registerAuthPasswordResetHandlers(socket, dependencies);
}

module.exports = { registerAuthHandlers };
