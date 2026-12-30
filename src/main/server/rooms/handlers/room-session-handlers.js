const { registerRejoinRoomHandler } = require('./rejoin-room-handler');
const { registerGameStateHandler } = require('./game-state-handler');

function registerRoomSessionHandlers(socket, dependencies) {
    registerRejoinRoomHandler(socket, dependencies);
    registerGameStateHandler(socket, dependencies);
}

module.exports = { registerRoomSessionHandlers };
