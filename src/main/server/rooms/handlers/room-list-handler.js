function registerRoomListHandler(socket, dependencies) {
    const { getRoomsList } = dependencies;

socket.on('get-rooms', () => {
        socket.emit('rooms-list', getRoomsList());
    });
}

module.exports = { registerRoomListHandler };
