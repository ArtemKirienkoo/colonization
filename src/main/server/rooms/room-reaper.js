// Прибиральник мертвих кімнат, де всі гравці відключилися і таймери не спрацювали.

function startRoomReaper({ rooms, hasPendingDisconnectTimers, closeRoomAutomatically }) {
const ROOM_REAPER_INTERVAL_MS = 30 * 1000;
    const reaperTimer = setInterval(() => {
    rooms.forEach((room, code) => {
        const everyoneGone = room.players.length === 0 || room.players.every(p => p.disconnected);
        if (everyoneGone && !hasPendingDisconnectTimers(code)) {
            closeRoomAutomatically(code, 'Кімнату закрито: гравців немає в мережі');
        }
    });
}, ROOM_REAPER_INTERVAL_MS);
    if (reaperTimer && typeof reaperTimer.unref === 'function') reaperTimer.unref();
    return reaperTimer;
}

module.exports = { startRoomReaper };
