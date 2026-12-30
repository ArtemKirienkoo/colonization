function registerDiceRollHandler(socket, dependencies) {
    const { checkDiceRollsComplete, crypto, io, rooms } = dependencies;

socket.on('dice-roll', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode, playerId } = data;
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over' || room.gamePhase !== 'dice-roll') return;
        
        // Кидати може лише РЕАЛЬНИЙ учасник кімнати і лише від свого імені:
        // кидок «примари» ламав лічильник («Очікування гравців... (2/3)»),
        // порядок початкового будівництва і блокував старт катки.
        if (playerId !== socket.id) return;
        if (!room.players.some(p => p.id === socket.id)) return;
        
        // Сервер генерує випадкові кубики — клієнт не може підробити результат
        // початкового кидка для визначення черги ходу
        const die1 = crypto.randomInt(1, 7);
        const die2 = crypto.randomInt(1, 7);
        const total = die1 + die2;
        
        // Store the dice roll
        if (room.diceRolls.has(playerId)) {
            socket.emit('action-error', { message: 'Ви вже кинули кубик!' });
            return;
        }
        room.diceRolls.set(playerId, total);
        
        // Broadcast to all players
        io.to(roomCode).emit('player-dice-rolled', { 
            playerId, 
            total,
            die1,
            die2,
            rollsCount: room.diceRolls.size,
            totalPlayers: room.players.length
        });
        
        // Check if all players have rolled
        if (room.diceRolls.size === room.players.length) {
            // ВАЖЛИВО (гейт): чекаємо карту від хозяїна (matchmaking-start-game), перш ніж
            // починати початкове будівництво. Без карти клієнти будують "у повітря"
            // (у них ще своя локально згенерована дошка), а пізній matchmaking-start-game
            // стер би вже поставлені будівлі (room.buildings = new Map()) — звідси
            // "зниклі поселення" і "Ви повинні побудувати 1 село та 2 дороги".
            if (!room.gameState) {
                console.log('[dice-roll] всі кинули, але карта ще не надійшла — чекаємо matchmaking-start-game');
                return;
            }
            checkDiceRollsComplete(roomCode, room);
        }
    });
}

module.exports = { registerDiceRollHandler };
