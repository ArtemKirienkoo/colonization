const { registerRoomColorHandler } = require('./room-color-handler');
const { registerRoomListHandler } = require('./room-list-handler');
const { registerMapStorageHandlers } = require('./map-storage-handlers');
const { registerStartGameHandler } = require('./start-game-handler');

function registerRoomSetupHandlers(socket, dependencies) {
    registerRoomColorHandler(socket, dependencies);
    registerRoomListHandler(socket, dependencies);
    registerMapStorageHandlers(socket, dependencies);
    registerStartGameHandler(socket, dependencies);
}

module.exports = { registerRoomSetupHandlers };
