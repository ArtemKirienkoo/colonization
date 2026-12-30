// Закриття кімнати (з очищенням таймерів і сповіщенням roomCloseHooks) та таймаути виходу.

function createRoomClosingServices(dependencies) {
    const { DISCONNECT_GRACE_MS, disconnectTimers, getRoomsList, io, rooms, roomCloseHooks, clearAllDisconnectTimersForRoom } = dependencies;

function closeRoomAutomatically(roomCode, message) {
    const room = rooms.get(roomCode);
    if (!room) return;
    console.log('[server] Auto-closing room ' + roomCode + ': ' + message);
    io.to(roomCode).emit('room-closed', { message });
    rooms.delete(roomCode);
    if (room.handshakeTimer) { clearTimeout(room.handshakeTimer); room.handshakeTimer = null; }
    if (roomCloseHooks) { for (const hook of roomCloseHooks) { try { hook(roomCode); } catch (_) {} } }
    clearAllDisconnectTimersForRoom(roomCode);
    io.emit('rooms-list', getRoomsList());
}

function scheduleDisconnectTimeout(room, player, socketId) {
    const key = room.code + ':' + socketId;
    if (disconnectTimers.has(key)) return;
    const isHostLeaver = room.host === socketId;
    const graceSeconds = Math.round(DISCONNECT_GRACE_MS / 1000);
    const timer = setTimeout(() => {
        disconnectTimers.delete(key);
        const current = rooms.get(room.code);
        if (!current) return;
        // Перевіряємо, чи гравець досі відключений (не повернувся)
        const stillDisconnected = current.players.some(p => p.id === socketId && p.disconnected === true);
        if (!stillDisconnected) return; // повернувся – нічого не робимо

        if (current.status === 'game-over') {
            closeRoomAutomatically(room.code, 'Кімнату закрито: гравці покинули гру');
            return;
        }
        // Знаходимо гравців, які залишились у кімнаті (не відключені і не той, хто вийшов)
        const activePlayers = current.players.filter(p => p.id !== socketId && !p.disconnected);

        if (activePlayers.length === 1) {
            // 1v1 – перемагає той, хто залишився
            const winner = activePlayers[0];
            current.winnerId = winner.id;
            current.status = 'game-over';

            io.to(current.code).emit('game-over', {
                winnerId: winner.id,
                message: `Гравець ${winner.name} переміг, оскільки суперник не повернувся`,
                players: current.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });

            // Зупиняємо всі таймери для цієї кімнати
            clearAllDisconnectTimersForRoom(current.code);
            console.log(`[server] Game over by timeout: ${winner.name} wins (opponent ${player.name} disconnected)`);
        } else if (activePlayers.length > 1) {
            // Якщо більше 2 гравців – просто видаляємо відключеного гравця з кімнати
            const idx = current.players.findIndex(p => p.id === socketId);
            if (idx !== -1) {
                current.players.splice(idx, 1);
                io.to(current.code).emit('player-left', { playerId: socketId, players: current.players });
            }
            if (current.players.length === 0) {
                rooms.delete(current.code);
                if (roomCloseHooks) { for (const hook of roomCloseHooks) { try { hook(current.code); } catch (_) {} } }
                clearAllDisconnectTimersForRoom(current.code);
            }
        } else {
            // Немає активних гравців – закриваємо кімнату
            closeRoomAutomatically(room.code, 'Кімнату закрито: усі гравці вийшли');
        }
    }, DISCONNECT_GRACE_MS);
    disconnectTimers.set(key, { timer, player });
}

    return { closeRoomAutomatically, scheduleDisconnectTimeout };
}

module.exports = { createRoomClosingServices };
