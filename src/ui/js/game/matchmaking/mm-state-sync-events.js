function registerMatchmakingStateSyncHandlers() {
mpClient.socket.on('game-state-sync', (data) => {
        console.log('[matchmaking] game-state-sync:', data);
        myPlayerId = getMyPlayerId();
        // Синк стану = гра вже запущена — прибираємо вікно завантаження
        hideGameLoadingOverlay();

        if (data.gamePhase === 'dice-roll') {
            console.log('[matchmaking][game-state-sync] dice-roll phase detected');
            startDicePhase({
                players: data.players || [],
                diceRolls: data.diceRolls || []
            });
        } else if (data.gamePhase === 'regular-turn') {
            initialPhase.active = false;
            initialPhase.phase = 'complete';
            // Rejoin: зберігаємо порядок ходів, інакше панель черги ходів
            // (список гравців) не відображалась після перепідключення.
            if (Array.isArray(data.turnOrder) && data.turnOrder.length > 0) {
                turnOrder = data.turnOrder;
            }
            updateTurnOrderPanel();
            if (data.currentTurnPlayerId === myPlayerId) {
                showYourTurn({ playerId: data.currentTurnPlayerId });
            } else {
                showWaitingForTurn({ currentPlayerId: data.currentTurnPlayerId });
            }
        } else if (data.gamePhase === 'initial-build') {
            initialPhase.active = true;
            initialPhase.phase = 'initial-build';
            initialPhase.buildOrder = data.initialBuildOrder || [];
            initialPhase.currentIndex = data.currentIndex || 0;
            // 3D-кубики в зоні і тут (другий синк стану)
            Dice3D.rest(document.getElementById('diceArea'));

            // Rejoin у фазі initial-build: панель черги ходів має намалюватись
            // ОДРАЗУ (та сама причина, що й у registerMultiplayerHandlers).
            if (Array.isArray(data.players) && data.players.length > 0) {
                updatePlayersList(data.players);
            }
            updateTurnOrderPanel();

            const overlay = document.getElementById('buildPhaseOverlay');
            if (overlay) overlay.style.display = 'none';
            if (data.currentPlayerId === myPlayerId) {
                initialPhase.canBuild = true;
            } else {
                initialPhase.canBuild = false;
                setBuildMode('none');
            }
        }
    });
;
mpClient.socket.on('sync-buildings', (data) => {
        console.log('[matchmaking] sync-buildings:', data);
        handleBuildingSynced({ buildings: data.buildings });
    });
;
mpClient.socket.on('building-synced', (data) => {
        console.log('[matchmaking] building-synced:', data);
        handleBuildingSynced(data);
    });
}
