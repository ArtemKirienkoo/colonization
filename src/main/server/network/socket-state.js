// Загальний стан Socket.IO сервера.
// Винесено з server-unified.js для відокремлення стану від логіки запуску та з'єднань.

function createSocketState() {
    // Store active rooms
    const rooms = new Map();

    // Presence: хто зараз в мережі / у грі
    const presenceBySocket = new Map(); // socketId -> { playerId, inGame }
    const socketsByPlayer = new Map();  // playerId -> Set<socketId>

    // Room lifecycle timers
    const disconnectTimers = new Map(); // `${roomCode}:${socketId}` -> { timer, player }

    function getRoomsList() {
        return Array.from(rooms.values())
            .filter(room => !room.hasBot)
            .map(room => ({
                code: room.code,
                name: room.name,
                players: room.players.length,
                maxPlayers: room.maxPlayers,
                status: room.status || 'waiting' // 'waiting' or 'in-game'
            }));
    }

    return {
        rooms,
        presenceBySocket,
        socketsByPlayer,
        disconnectTimers,
        getRoomsList
    };
}

module.exports = { createSocketState };
