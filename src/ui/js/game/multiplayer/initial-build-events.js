function registerInitialBuildHandlers(client) {
    client.onInitialBuildStart((data) => {
        console.log('Initial build started:', data, ' myPlayerId=', myPlayerId);
        const diceOverlay = document.getElementById('dicePhaseOverlay');
        if (diceOverlay && diceOverlay.style.display !== 'none') {
            const rollStatus = document.getElementById('dicePhaseStatus');
            const orderArr = Array.isArray(data.order) ? data.order : (Array.isArray(data.initialBuildOrder) ? data.initialBuildOrder : null);
            const winner = orderArr ? orderArr[0] : null;
            if (rollStatus && winner) {
                const _winInfo = getTurnPanelPlayerInfo(winner.playerId);
                const _winName = winner.playerId === myPlayerId ? 'Ви' : (_winInfo.name || ('Гравець ' + String(winner.playerId).slice(0, 4)));
                rollStatus.textContent = '🎲 Усі кинули! Першим будує: ' + _winName;
                rollStatus.style.color = '#27ae60';
            }
            diceOverlay.style.zIndex = '3000';
            startDiceCountdown(5, () => finishInitialBuildStart(data));
        } else {
            finishInitialBuildStart(data);
        }
    });

    client.onInitialBuildNextPlayer((data) => {
        console.log('Next player:', data, ' myPlayerId=', myPlayerId, ' initialPhase.canBuild=', initialPhase.canBuild);
        initialPhase.currentIndex = data.currentIndex || 0;
        if (data.order) {
            initialPhase.buildOrder = data.order;
        }
        updateTurnOrderPanel();
        const status = document.getElementById('buildPhaseStatus');
        const endBtn = document.getElementById('initialBuildEndTurnBtn');
        if (endBtn) endBtn.style.display = 'none';
        const orderDiv = document.getElementById('buildPhaseOrder');
        if (orderDiv && data.order) {
            orderDiv.innerHTML = '';
            data.order.forEach((player, index) => {
                const isMe = player.playerId === myPlayerId;
                const div = document.createElement('div');
                div.style.cssText = `padding: 8px; background: ${isMe ? 'rgba(241,196,15,0.15)' : 'rgba(255,255,255,0.05)'}; border: 2px solid ${isMe ? '#f39c12' : 'rgba(255,255,255,0.1)'}; border-radius: 6px; font-size: 1em;`;
                div.innerHTML = `<span style="color: ${isMe ? '#f1c40f' : '#fff'}; font-weight: ${isMe ? 'bold' : 'normal'};">${index + 1}. ${isMe ? 'Ви' : 'Гравець ' + player.playerId.slice(0, 4)}: ${player.total}</span>`;
                orderDiv.appendChild(div);
            });
        }
        if (data.currentPlayerId === myPlayerId) {
            initialPhase.canBuild = true;
            setBuildMode('none');
            if (status) {
                status.textContent = '🎯 Ваш хід! Побудуйте 1 село та 2 дороги';
                status.style.color = '#27ae60';
            }
            if (!isMultiplayer && endBtn) endBtn.style.display = 'inline-block';
            const okBtn = document.getElementById('initialBuildOkBtn');
            if (okBtn) okBtn.style.display = 'none';
        } else {
            initialPhase.canBuild = false;
            setBuildMode('none');
            if (status) {
                const playerInfo = data.order ? data.order.find(p => p.playerId === data.currentPlayerId) : null;
                const name = playerInfo ? 'Гравець ' + playerInfo.playerId.slice(0, 4) : 'Інший гравець';
                status.textContent = `⏳ Чекаємо, поки ${name} побудує...`;
                status.style.color = '#f1c40f';
            }
            const okBtn = document.getElementById('initialBuildOkBtn');
            if (!isMultiplayer && okBtn) okBtn.style.display = 'inline-block';
        }
    });
}
