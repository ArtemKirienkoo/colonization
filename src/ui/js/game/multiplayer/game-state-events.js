function registerGameStateSyncHandlers(client) {
    client.onGameStateSync((data) => {
        console.log('Game state sync:', data);
        myPlayerId = getMyPlayerId();
        hideGameLoadingOverlay();

        // Після rejoin сервер надсилає roster гравців (включно з серверним ботом)
        // у game-state-sync — зберігаємо його для панелі ходів/імен/кольорів.
        if (Array.isArray(data.players) && data.players.length && typeof multiplayerClient !== 'undefined' && multiplayerClient) {
            const same = Array.isArray(multiplayerClient.players) &&
                multiplayerClient.players.length === data.players.length &&
                multiplayerClient.players.every((p, i) => p && data.players[i] && p.id === data.players[i].id);
            if (!same) {
                multiplayerClient.players = data.players;
                try { updateTurnOrderPanel(); } catch (_) { /* noop */ }
            }
        }
        if (data.gamePhase === 'dice-roll') {
            console.log('[game-state-sync] dice-roll phase detected');
            startDicePhase({
                players: data.players || [],
                diceRolls: data.diceRolls || []
            });
        } else if (data.gamePhase === 'regular-turn') {
            initialPhase.active = false;
            initialPhase.phase = 'complete';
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
            Dice3D.rest(document.getElementById('diceArea'));

            if (Array.isArray(data.players) && data.players.length > 0) {
                updatePlayersList(data.players);
            }
            updateTurnOrderPanel();

            const overlay = document.getElementById('buildPhaseOverlay');
            const info = document.getElementById('buildPhaseInfo');
            const orderDiv = document.getElementById('buildPhaseOrder');
            const status = document.getElementById('buildPhaseStatus');
            const endBtn = document.getElementById('initialBuildEndTurnBtn');
            
            if (overlay) overlay.style.display = isMultiplayer ? 'none' : 'flex';
            if (info) info.textContent = '🏗️ Початкове будівництво: потрібно 1 село + 2 дороги';
            if (orderDiv && data.initialBuildOrder) {
                orderDiv.innerHTML = '';
                data.initialBuildOrder.forEach((player, index) => {
                    const isMe = player.playerId === myPlayerId;
                    const div = document.createElement('div');
                    div.style.cssText = `padding: 8px; background: ${isMe ? 'rgba(241,196,15,0.15)' : 'rgba(255,255,255,0.05)'}; border: 2px solid ${isMe ? '#f39c12' : 'rgba(255,255,255,0.1)'}; border-radius: 6px; font-size: 1em;`;
                    div.innerHTML = `<span style="color: ${isMe ? '#f1c40f' : '#fff'}; font-weight: ${isMe ? 'bold' : 'normal'};">${index + 1}. ${isMe ? 'Ви' : 'Гравець ' + player.playerId.slice(0, 4)}: ${player.total}</span>`;
                    orderDiv.appendChild(div);
                });
            }
            if (endBtn) endBtn.style.display = 'none';

            if (data.currentPlayerId === myPlayerId) {
                initialPhase.canBuild = true;
                if (status) {
                    status.textContent = '🎯 Ваш хід! Побудуйте 1 село та 2 дороги';
                    status.style.color = '#27ae60';
                }
                if (!isMultiplayer && endBtn) endBtn.style.display = 'inline-block';
            } else {
                initialPhase.canBuild = false;
                setBuildMode('none');
                if (status) {
                    const playerInfo = data.initialBuildOrder ? data.initialBuildOrder.find(p => p.playerId === data.currentPlayerId) : null;
                    const name = playerInfo ? 'Гравець ' + playerInfo.playerId.slice(0, 4) : 'Інший гравець';
                    status.textContent = `⏳ Чекаємо, поки ${name} побудує...`;
                    status.style.color = '#f1c40f';
                }
                const okBtn = document.getElementById('initialBuildOkBtn');
                if (!isMultiplayer && okBtn) okBtn.style.display = 'inline-block';
            }
        }
    });
}
