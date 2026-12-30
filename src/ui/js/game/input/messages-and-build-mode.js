function showMessage(msg){
    try {
        const debugInfo = {
            msg: msg,
            isMyTurn: isMyTurn,
            canPerformActions: canPerformActions,
            initialPhase: initialPhase,
            myPlayerId: myPlayerId
        };
        console.log('[DEBUG showMessage]', debugInfo);
    } catch (e) { 
        console.warn('Debug log failed', e); 
    }

    const container = document.getElementById('messageContainer');
    if (!container) return;

    const n = document.createElement('div');
    n.className = 'game-message';
    n.textContent = msg;
    container.appendChild(n);

    // Обмежуємо кількість одночасних повідомлень на екрані
    while (container.children.length > 4) {
        container.removeChild(container.firstChild);
    }

    // Через 2 секунди плавно зникаємо і прибираємо з DOM
    setTimeout(() => {
        n.classList.add('fade-out');
        setTimeout(() => n.remove(), 650);
    }, 2000);
}
;
function setBuildMode(mode){
    if(robberMode && mode !== 'none'){
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if(gameState.roadBuildingMode>0){showMessage('🛤️ Спочатку завершіть карту "Дороги"!');
        return;
    }
    document.querySelectorAll('.build-btn').forEach(b=>b.classList.remove('active'));
    buildMode=mode;
    if(mode!=='none'){
        const btn=document.querySelector(`.build-btn[data-mode="${mode}"]`);
        if(btn)btn.classList.add('active');
        canvas.classList.add('crosshair');
    }else canvas.classList.remove('crosshair');
    hoverEdge=null;hoverVertex=null;
    if(mapData)renderMap(mapData,canvas,mapHexSize);
}
