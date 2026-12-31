function registerRejoinRoomHandler(socket, dependencies) {
    const { DISCONNECT_GRACE_MS, clearDisconnectTimer, getBuildingsArray, getPublicVictoryPointsForRoom, io, isValidRoomCode, issueRejoinToken, pruneGhostPlayerEntries, remapPlayerIdEverywhere, resolveRejoinToken, rooms } = dependencies;

socket.on('rejoin-room', (data = {}) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;
        const { roomCode, rejoinToken } = data;
        if (!isValidRoomCode(roomCode)) return;
        console.log('[server] rejoin-room', { roomCode, socketId: socket.id });
        const room = rooms.get(roomCode);
        if (!room) {
            socket.emit('room-not-found', { roomCode });
            return;
        }

        const oldPlayerId = resolveRejoinToken(room, rejoinToken);
        const existingPlayer = oldPlayerId && room.players.find(player => player.id === oldPlayerId);
        if (!existingPlayer) {
            socket.emit('room-not-found', { roomCode, reason: 'invalid-rejoin-credential' });
            return;
        }
        const previousId = oldPlayerId;
        remapPlayerIdEverywhere(room, oldPlayerId, socket.id);
        const rejoinedPlayer = room.players.find(player => player.id === socket.id);
        if (!rejoinedPlayer) {
            socket.emit('room-not-found', { roomCode, reason: 'invalid-rejoin-credential' });
            return;
        }
        issueRejoinToken(room, socket.id, socket);

        // Приєднуємо сокет до socket-кімнати ЯКМОГА РАНІШЕ: всі далі йдуть
        // broadcast'и (player-returned, game-state-sync тощо) шлються через
        // io.to(roomCode), і без раннього join сам rejoiner не отримував
        // ВЛАСНІ події (клієнт лишався без підтвердження повернення).
        socket.join(roomCode);

        // Гравець повернувся — скасовуємо таймери очікування повернення.
        // Ключ таймера — server-side id запису на момент відключення.
        clearDisconnectTimer(roomCode, oldPlayerId);
        if (previousId) clearDisconnectTimer(roomCode, previousId);
        clearDisconnectTimer(roomCode, socket.id);
        io.to(roomCode).emit('player-returned', {
            playerId: socket.id,
            previousId: previousId,
            playerName: rejoinedPlayer.name || null,
            roomCode: roomCode
        });

        // Прибираємо "привиди" — ключі зі старих id, що лишились від попередніх підключень
        pruneGhostPlayerEntries(room);

        // У матчмейкінгу: позначаємо, що гравець успішно пройшов handshake
        // (ВСІ ПІДКЛЮЧЕНІ гравці мають завершити rejoin, перш ніж ми почнемо реагувати на дисконекти.
        //  Відключені гравці не враховуються — інакше handshake ніколи не завершиться,
        //  якщо один із гравців ще не повернувся після навігації splash -> index)
        if (room.isMatchmaking && !room.matchmakingHandshakeDone) {
            room.matchmakingReady.add('__rejoin_done_' + socket.id);
            const doneKey = (id) => '__rejoin_done_' + id;
            const connectedPlayers = room.players.filter(p => !p.disconnected);
            const allRejoined = connectedPlayers.length > 0 && connectedPlayers.every(p => room.matchmakingReady.has(doneKey(p.id)));
            if (allRejoined) {
                room.matchmakingHandshakeDone = true;
                // Обидва успішно у кімнаті — страховий таймер handshake більше не потрібен
                if (room.handshakeTimer) { clearTimeout(room.handshakeTimer); room.handshakeTimer = null; }
                console.log('[server] Matchmaking handshake complete for room', roomCode, 'connected:', connectedPlayers.length, 'total:', room.players.length);
            }
        }

        // Навігаційний grace закінчується, щойно ВСІ гравці повернулись у катку:
        // якщо ніхто не позначений disconnected, «відключення» далі — лише справжні.
        if (room.navigationGraceUntil && !room.players.some(p => p.disconnected)) {
            room.navigationGraceUntil = 0;
        }

        // Синхронізація дисконнекту суперника: broadcast 'player-disconnected'
        // міг прилетіти ДО того, як цей сокет взагалі з'явився у кімнаті
        // (навігація splash -> index), і гравець його не побачив — через це
        // таймер очікування суперника не запускався одразу. Якщо суперник
        // зараз відключений — повідомляємо щойно підключеного гравця особисто.
        // У навігаційному вікні (перші ~20 с після старту) «відключений»
        // суперник найімовірніше просто ще переїжджає splash -> index, тож
        // фальшиве сповіщення не шлемо (при справжньому зникненні кімнату
        // закриє 1-хвилинний grace-таймер).
        const inNavigationGrace = !!(room.navigationGraceUntil && Date.now() < room.navigationGraceUntil);
        const goneOpponent = room.players.find(p => p.id !== socket.id && p.disconnected === true);
        if (goneOpponent && room.status !== 'game-over' && !inNavigationGrace) {
            socket.emit('player-disconnected', {
                playerId: goneOpponent.id,
                playerName: goneOpponent.name,
                graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
            });
        }

        // 4) Останній засіб — створити новий запис (гравця, якого раніше в кімнаті
        //    не було взагалі). Використовуємо передане ім'я, а не дефолтне.
        console.log('[server] rejoin-room: authenticated player returned', { roomCode, socketId: socket.id });

        // If every player is connected again, allow restart once more
        // (restart gets blocked when someone disconnects during game-over)
        if (!room.players.some(p => p.disconnected)) {
            room.restartBlocked = false;
        }

        // Страховка: той самий сокет не повинен мати більше одного запису в кімнаті

        const socksHere = room.players.filter(p => p.id === socket.id);
        if (socksHere.length > 1) {
            // Лишаємо перше входження, решту прибираємо
            const removed = [];
            for (let i = socksHere.length - 1; i >= 1; i--) {
                const idx = room.players.indexOf(socksHere[i]);
                room.players.splice(idx, 1);
                removed.push(idx);
            }
            console.log('[server] rejoin-room: pruned duplicate player entries for socket', socket.id, 'removed', removed.length);
        }

        // Always send map and buildings (but never "resume" a finished game)
        if (room.gameState && room.status !== 'game-over') socket.emit('game-started', { mapSeed: room.gameState });
        if (room.buildings) {
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
        }
        
        // Send current robber state
        if (room.robber) {
            socket.emit('robber-synced', { robber: room.robber });
        }

        // Broadcast updated players list to the WHOLE room so other clients
        // (e.g., players already sitting in the lobby) see the returning player
        // as connected again with the SAME player entry (no duplicates)
        io.to(roomCode).emit('player-joined', {
            player: room.players.find(p => p.id === socket.id) || null,
            players: room.players
        });

        // If the previous game has ended, do NOT send resume-game events.
        // Players returning to the room lobby simply ignore this event, while
        // a client still sitting on the game page re-shows the victory overlay.
        if (room.status === 'game-over') {
            socket.emit('game-over', {
                winnerId: room.winnerId,
                message: 'Game over',
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
            return;
        }

        // Ресурси и ПО гравця (Issue #6): без цього після rejoin клієнт знову
        // стартував з порожніми лічильниками, хоч сервер тримав актуальні значення.
        if (room.playerResources instanceof Map && room.playerResources.has(socket.id)) {
            // Приватно: повертаємо лише руку гравця, який перепідключився.
            socket.emit('resources-synced', {
                resources: { [socket.id]: room.playerResources.get(socket.id) },
                source: 'rejoin'
            });
        }
        if (room.playerVP instanceof Map && room.playerVP.size > 0) {
            socket.emit('vp-synced', {
                playerId: socket.id,
                vp: room.playerVP.get(socket.id) || 0,
                playerVP: getPublicVictoryPointsForRoom(room)
            });
        }

        // Send game state based on current phase
        if (room.gamePhase === 'dice-roll') {
            const diceRolls = Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({ playerId, total }));
            const playersList = room.players.map(p => ({ id: p.id, name: p.name }));
            // Emit start-dice-phase (primary event)
            socket.emit('start-dice-phase', {
                players: playersList,
                diceRolls
            });
            // Also emit game-state-sync as a fallback (in case start-dice-phase was missed)
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                players: playersList,
                diceRolls: diceRolls
            });
        } else if (room.gamePhase === 'initial-build') {
            const currentPlayerId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
            
            // Send state sync
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentPlayerId: currentPlayerId,
                initialBuildOrder: room.initialBuildOrder,
                currentIndex: room.currentInitialBuildIndex,
                // Список гравців для панелі черги ходів після rejoin (ніки/кольори)
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar })),
                buildings: getBuildingsArray(room)
            });

            // Explicitly send turn events
            if (currentPlayerId === socket.id) {
                socket.emit('initial-build-your-turn', {
                    playerId: socket.id,
                    order: room.initialBuildOrder
                });
            } else if (currentPlayerId) {
                const yourPosition = room.initialBuildOrder.findIndex(p => p.playerId === socket.id);
                socket.emit('initial-build-waiting', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: yourPosition,
                    order: room.initialBuildOrder
                });
            }
        } else if (room.gamePhase === 'regular-turn') {
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentTurnPlayerId: currentPlayerId,
                turnOrder: room.turnOrder,
                buildings: getBuildingsArray(room)
            });
            if (currentPlayerId === socket.id) {
                socket.emit('your-turn', {
                    playerId: currentPlayerId,
                    mustRollDice: !room.turnState.diceRolled
                });
            } else {
                socket.emit('waiting-for-turn', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: room.turnOrder.indexOf(socket.id)
                });
            }
        }
    });
}

module.exports = { registerRejoinRoomHandler };
