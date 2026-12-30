function registerGameLoopHandlers(client) {
    client.onRegularGameStart((data) => {
        const reopenBtn = document.getElementById('showBuildPhaseBtn');
        if (reopenBtn) reopenBtn.style.display = 'none';
        console.log('Regular game start:', data);
        const overlay = document.getElementById('buildPhaseOverlay');
        if (overlay) overlay.style.display = 'none';
        initialPhase.active = false;
        initialPhase.phase = 'complete';
        if (data && Array.isArray(data.turnOrder)) {
            turnOrder = data.turnOrder;
        }
        const rollBtn = document.getElementById('rollBtn');
        if (rollBtn) rollBtn.disabled = false;
        updateTurnOrderPanel();
    });
    client.onYourTurn((data) => {
        console.log('Your turn:', data, ' myPlayerId=', myPlayerId);
        showYourTurn(data);
    });
    client.onWaitingForTurn((data) => {
        console.log('Waiting for turn:', data, ' myPlayerId=', myPlayerId);
        showWaitingForTurn(data);
    });
    client.onTurnEnded((data) => {
        console.log('Turn ended:', data);
        showWaitingForTurn({ currentPlayerId: data.nextPlayerId });
    });
    client.onActionError((data) => {
        console.log('Action error:', data);
        applyServerActionError(data);
    });
}
