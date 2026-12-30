function onInitialBuildStart(data) {
    // На старті катки у зоні кубиків одразу ЛЕЖАТЬ 3D-кубики (рандомні грані),
    // а не плоскі символи. Це спільна точка входу для всіх потоків (соло,
    // мультиплеєр, матчмейкінг) — жоден шлях більше не показує старі плоскі кубики
    Dice3D.rest(document.getElementById('diceArea'));
    initialPhase.active = true;
    initialPhase.phase = 'initial-build';
    initialPhase.buildOrder = data.order || [];
    initialPhase.currentIndex = 0;
    initialPhase.round = data.round || 0;
    initialPhaseBuildings = new Map();
    for (const p of data.order) {
        initialPhaseBuildings.set(p.playerId, { settlements: 0, roads: 0 });
    }
    
    // Show build phase overlay
    const overlay = document.getElementById('buildPhaseOverlay');
    const info = document.getElementById('buildPhaseInfo');
    const orderDiv = document.getElementById('buildPhaseOrder');
    const status = document.getElementById('buildPhaseStatus');
    const endBtn = document.getElementById('initialBuildEndTurnBtn');

    overlay.style.display = isMultiplayer ? 'none' : 'flex';
    
    info.textContent = '🏗️ Початкове будівництво: потрібно 1 село + 2 дороги';
    
    // Show build order
    orderDiv.innerHTML = '';
    if (data.order) {
        data.order.forEach((player, index) => {
            const isMe = player.playerId === myPlayerId;
            const div = document.createElement('div');
            div.style.cssText = `padding: 8px; background: ${isMe ? 'rgba(241,196,15,0.15)' : 'rgba(255,255,255,0.05)'}; border: 2px solid ${isMe ? '#f39c12' : 'rgba(255,255,255,0.1)'}; border-radius: 6px; font-size: 1em;`;
            // Отримуємо нік гравця
            let playerName = 'Гравець ' + player.playerId.slice(0, 4);
            if (multiplayerClient && multiplayerClient.players) {
                const p = multiplayerClient.players.find(pl => pl.id === player.playerId);
                if (p && p.name) {
                    playerName = p.name;
                }
            }
            const displayName = isMe ? playerName + ' (ви)' : playerName;
            div.innerHTML = `<span style="color: ${isMe ? '#f1c40f' : '#fff'}; font-weight: ${isMe ? 'bold' : 'normal'};">${index + 1}. ${displayName}: ${player.total}</span>`;
            orderDiv.appendChild(div);
        });
    }
    
    // Hide the end turn button initially
    if (endBtn) endBtn.style.display = 'none';
    
    // Check if it's my turn or waiting
    const currentId = data.currentPlayerId;
    if (currentId === myPlayerId) {
        status.textContent = '🎯 Ваш хід! Побудуйте 1 село та 2 дороги';
        status.style.color = '#27ae60';
        // Enable building by setting the phase
        initialPhase.canBuild = true;
        // Hide OK button when it's my turn
        const okBtn = document.getElementById('initialBuildOkBtn');
        if (okBtn) okBtn.style.display = 'none';
    } else {
        const playerInfo = data.order ? data.order.find(p => p.playerId === currentId) : null;
        const name = playerInfo ? 'Гравець ' + currentId.slice(0, 4) : 'Інший гравець';
        status.textContent = `⏳ Чекаємо, поки ${name} побудує...`;
        status.style.color = '#f1c40f';
        initialPhase.canBuild = false;
        setBuildMode('none');
        // Show OK button only in single player (без другого вікна у мультиплеєрі)
        const okBtn = document.getElementById('initialBuildOkBtn');
        if (!isMultiplayer && okBtn) okBtn.style.display = 'inline-block';
    }
}
;
function onInitialBuildNextPlayer(data) {
    initialPhase.currentIndex++;
    
    // Update button visibility based on whose turn it is
    const currentId = data.currentPlayerId;
    const okBtn = document.getElementById('initialBuildOkBtn');
    const endBtn = document.getElementById('initialBuildEndTurnBtn');
    
    // Hide both buttons first
    if (okBtn) okBtn.style.display = 'none';
    if (endBtn) endBtn.style.display = 'none';
    
    if (currentId === myPlayerId) {
        // It's my turn - allow building. Кнопка "Продовжити" показується лише
        // в одиночній грі (мультиплеєр: друге вікно прибрано).
        initialPhase.canBuild = true;
        setBuildMode('none');
        if (!isMultiplayer && endBtn) endBtn.style.display = 'inline-block';
    } else {
        // Мультиплеєр: жодної кнопки/вікна — гравець просто чекає свого ходу
        if (!isMultiplayer && endBtn) endBtn.style.display = 'inline-block';
        initialPhase.canBuild = false;
        setBuildMode('none');
    }
    
    updateBuildPhaseStatus(data.currentPlayerId);
}
;
function onInitialBuildRound2Start(data) {
    // Not used anymore - only 1 round of initial build
    initialPhase.round = 1;
    initialPhase.currentIndex = 0;
    onInitialBuildStart(data);
}
;
function updateBuildPhaseStatus(currentPlayerId) {
    const status = document.getElementById('buildPhaseStatus');
    const isMe = currentPlayerId === myPlayerId;
    
    if (isMe) {
        status.textContent = '🎯 Ваш хід! Побудуйте 1 село та 2 дороги';
        status.style.color = '#27ae60';
    } else {
        status.textContent = 'Очікування ходу гравця...';
        status.style.color = '#f1c40f';
    }
}
;
function checkInitialPhaseComplete() {
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        // Використовуємо нову функцію isInitialPhaseComplete()
        if (isInitialPhaseComplete()) {
            const endBtn = document.getElementById('initialBuildEndTurnBtn');
            if (endBtn) {
                endBtn.style.display = 'inline-block';
                const status = document.getElementById('buildPhaseStatus');
                if (status) {
                    status.textContent = '✅ Побудовано! Натисніть "Завершити хід" або OK для продовження';
                    status.style.color = '#27ae60';
                }
            }
            // Показуємо кнопку "Завершити хід" в сайдбарі під кубиками
            // ВАЖЛИВО: кнопка може бути вимкнена (після рестарту гри через
            // "Зіграти ще раз" або після завершення попереднього раунду
            // початкового будівництва), тому обов'язково вмикаємо її —
            // інакше кліки по вимкненій кнопці не спрацьовують взагалі
            const sidebarEndBtn = document.getElementById('endTurnBtn');
            if (sidebarEndBtn) {
                sidebarEndBtn.style.display = 'inline-block';
                sidebarEndBtn.disabled = false;
                sidebarEndBtn.style.opacity = '1';
                sidebarEndBtn.style.cursor = 'pointer';
            }
            setBuildMode('none');
            initialPhase.canBuild = false;
        }
    }
}
;
function finishInitialBuildStart(data) {
    onInitialBuildStart(data);
    updateTurnOrderPanel();
    Dice3D.rest(document.getElementById('diceArea'));
    if (data.currentPlayerId === myPlayerId) {
        const overlay = document.getElementById('buildPhaseOverlay');
        if (overlay) overlay.style.display = 'none';
    }
}
;
function startSinglePlayerInitialPhase() {
    if (isMultiplayer) return;
    
    myPlayerId = 'single_player';
    initialPhase.active = true;
    initialPhase.phase = 'initial-build';
    initialPhaseBuildings = new Map();
    initialPhaseBuildings.set(myPlayerId, { settlements: 0, roads: 0 });
    // Соло: у зоні кубиків одразу лежать 3D-кубики (рандомні місця/грані)
    Dice3D.rest(document.getElementById('diceArea'));
    
    const overlay = document.getElementById('buildPhaseOverlay');
    const info = document.getElementById('buildPhaseInfo');
    const status = document.getElementById('buildPhaseStatus');
    const endBtn = document.getElementById('initialBuildEndTurnBtn');
    
    if (overlay) overlay.style.display = 'flex';
    if (info) info.textContent = '🏗️ Початкове будівництво: побудуйте 1 село та 2 дороги';
    if (status) {
        status.textContent = '🎯 Ваш хід! Побудуйте 1 село та 2 дороги';
        status.style.color = '#27ae60';
    }
    // У одиночній грі кнопку "Продовжити" показуємо одразу,
    // щоб вікно завжди можна було закрити та продовжити гру
    if (endBtn) endBtn.style.display = 'inline-block';
    
    initialPhase.canBuild = true;
}
