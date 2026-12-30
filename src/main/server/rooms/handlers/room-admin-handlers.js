const { registerRestartVoteHandler } = require('./restart-vote-handler');
const { registerLeaveRoomHandler } = require('./leave-room-handler');

function registerRoomAdminHandlers(socket, dependencies) {
    registerRestartVoteHandler(socket, dependencies);
    registerLeaveRoomHandler(socket, dependencies);
}

module.exports = { registerRoomAdminHandlers };
