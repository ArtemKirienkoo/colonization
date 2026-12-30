document.getElementById('initialBuildEndTurnBtn').addEventListener('click', () => {
    audioManager.playClickSound();
    const myBuildings = initialPhaseBuildings.get(myPlayerId) || { settlements: 0, roads: 0 };
    
    // Always close the overlay when button is clicked
    document.getElementById('buildPhaseOverlay').style.display = 'none';
    
    // Одиночна гра: кнопка "Продовжити" завжди закриває вікно та продовжує гру,
    // незалежно від того, чи побудував гравець усе необхідне.
    if (!isMultiplayer) {
        initialPhase.active = false;
        initialPhase.phase = 'complete';
        initialPhase.canBuild = false;
        initialPhaseBuildings.set(myPlayerId, { settlements: 0, roads: 0 });
        const endBtn = document.getElementById('initialBuildEndTurnBtn');
        if (endBtn) endBtn.style.display = 'none';
        const status = document.getElementById('buildPhaseStatus');
        if (status) {
            status.textContent = '✅ Готово! Гра триває.';
            status.style.color = '#27ae60';
        }
        setBuildMode('none');
        return;
    }
    
    // If player has finished building, send end turn to server
    if (myBuildings.settlements >= INITIAL_SETTLEMENT_LIMIT && myBuildings.roads >= INITIAL_ROAD_LIMIT) {
        if (multiplayerClient && isMultiplayer) {
            multiplayerClient.endInitialBuildTurn();
        }
        // Reset buildings for this player
        initialPhaseBuildings.set(myPlayerId, { settlements: 0, roads: 0 });
        const endBtn = document.getElementById('initialBuildEndTurnBtn');
        endBtn.style.display = 'none';
        const status = document.getElementById('buildPhaseStatus');
        status.textContent = '⏳ Очікування наступного гравця...';
        status.style.color = '#f1c40f';
        setBuildMode('none');
        initialPhase.canBuild = false;
    }
});
;
document.getElementById('initialBuildOkBtn').addEventListener('click', () => {
    audioManager.playClickSound();
    document.getElementById('buildPhaseOverlay').style.display = 'none';
});
;
document.getElementById('endTurnBtn').addEventListener('click', () => {
    audioManager.playClickSound();
    
    // Check if we're in initial build phase
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        const myBuildings = initialPhaseBuildings.get(myPlayerId) || { settlements: 0, roads: 0 };
        if (myBuildings.settlements >= INITIAL_SETTLEMENT_LIMIT && myBuildings.roads >= INITIAL_ROAD_LIMIT) {
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.endInitialBuildTurn();
            }
            initialPhaseBuildings.set(myPlayerId, { settlements: 0, roads: 0 });
            document.getElementById('endTurnBtn').disabled = true;
            const status = document.getElementById('buildPhaseStatus');
            if (status) {
                status.textContent = '⏳ Очікування наступного гравця...';
                status.style.color = '#f1c40f';
            }
            setBuildMode('none');
            initialPhase.canBuild = false;
            return;
        } else {
            showMessage('Спочатку побудуйте 1 село + 2 дороги!');
            return;
        }
    }
    
    handleEndTurn();
});
