const { registerCreateRoomHandler } = require('./create-room-handler');
const { registerJoinRoomHandler } = require('./join-room-handler');

function registerRoomLobbyHandlers(socket, dependencies) {
    registerCreateRoomHandler(socket, dependencies);
    registerJoinRoomHandler(socket, dependencies);
}

module.exports = { registerRoomLobbyHandlers };
