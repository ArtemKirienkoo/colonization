const originalUpdateBuildStats = updateBuildStats;
;
updateBuildStats = function() {
    originalUpdateBuildStats();
    if (isMultiplayer && myPlayerId) {
        syncMyVP();
    }
    // Оновлюємо панель черги ходів (кількість ПО змінюється після побудов тощо)
    updateTurnOrderPanel();
};
