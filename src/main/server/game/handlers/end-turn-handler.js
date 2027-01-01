function registerEndTurnHandler(socket, dependencies) {
    const { getBuildingsArray, io, rooms, syncBuildingsToRoom } = dependencies;

socket.on('end-turn', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode, playerId } = data;
        try {
            const room = rooms.get(roomCode);
            if (!room || room.status === 'game-over' || room.gamePhase !== 'regular-turn') return;
            if (playerId !== socket.id || !room.players.some(p => p.id === socket.id)) return;
            
            // Verify it's this player's turn
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            if (currentPlayerId !== playerId) {
                socket.emit('action-error', { message: 'Зараз не ваш хід!' });
                return;
            }
            if (!room.turnState.diceRolled || room.turnState.actionsLocked ||
                room.turnState.resourcePayoutPending || room.turnState.robberMovePending ||
                (room.pendingKnightCards && room.pendingKnightCards.has(socket.id))) {
                socket.emit('action-error', { message: 'Зачекайте завершення кидка й видачі ресурсів та розмістіть розбійника!' });
                return;
            }
            if (room.freeRoads) room.freeRoads.set(socket.id, 0);
            
            // Reset turn state
            room.turnState = {
                diceRolled: false,
                actionsLocked: true,
                robberMovePending: false,
                roadsCardUsed: false
            };
            room.turnNumber = (room.turnNumber || 0) + 1;
            
            // Move to next player
            room.currentTurnIndex = (room.currentTurnIndex + 1) % room.turnOrder.length;
            
            // Sync buildings to ALL players before notifying next turn
            syncBuildingsToRoom(roomCode, room);
            
            // Notify the player who ended their turn
            io.to(playerId).emit('turn-ended', {
                nextPlayerId: room.turnOrder[room.currentTurnIndex]
            });
            
            // Notify the next player it's their turn
            const nextPlayerId = room.turnOrder[room.currentTurnIndex];
            io.to(nextPlayerId).emit('your-turn', {
                playerId: nextPlayerId,
                mustRollDice: true
            });
            
            // Notify others who is playing now
            for (let i = 0; i < room.turnOrder.length; i++) {
                const pid = room.turnOrder[i];
                if (pid !== nextPlayerId && pid !== playerId) {
                    io.to(pid).emit('waiting-for-turn', {
                        currentPlayerId: nextPlayerId,
                        yourPosition: i
                    });
                }
            }
            
            // Broadcast game-state-sync to ALL players in the room as a fallback
            // This ensures that even if your-turn event is lost (e.g., sent to old socket ID),
            // the next player will still receive the game state and know it's their turn
            io.to(roomCode).emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentTurnPlayerId: nextPlayerId,
                turnOrder: room.turnOrder,
                buildings: getBuildingsArray(room)
            });
        } catch (error) {
            console.error('Error in end-turn handler:', error);
            socket.emit('action-error', { message: 'Помилка завершення ходу' });
        }
    });
}

module.exports = { registerEndTurnHandler };
