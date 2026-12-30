function buyDevCard(){
    if(robberMode){
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if(gameState.roadBuildingMode>0||gameState.cardInProgress){
        showMessage('Спочатку завершіть поточну дію!');
        return;
    }
    if(isMultiplayer&&!canPerformMultiplayerActions()){
        showMessage(isMyTurn&&!canPerformActions?'Спочатку киньте кубики!':'Зараз не ваш хід!');
        return;
    }
    if(gameState.devDeck.length===0){
        showMessage('Колода порожня!');
        return;
    }
    // Показати вікно підтвердження купівлі
    showDevBuyModal();
}
;
function showDevBuyModal(){
    const modal=document.getElementById('devBuyModal');
    if(!modal) return;
    const cards=gameState.resourceCards;
    // Підсвічуємо ресурси, яких не вистачає
    modal.querySelectorAll('.dev-buy-cost-item').forEach(el=>{
        const key=el.getAttribute('data-res');
        const has=key==='stone'||key==='geese'||key==='water' ? (cards[key]||0)>=1 : false;
        el.classList.toggle('insufficient',!has);
    });
    modal.style.display='flex';
}
;
function confirmBuyDevCard(){
    if(robberMode){
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    const c=gameState.resourceCards;
    const modal=document.getElementById('devBuyModal');
    // Повторна перевірка ресурсів (хід міг змінитися/ресурси витратитися)
    if(c.stone<1||c.geese<1||c.water<1){
        if(modal) modal.style.display='none';
        showMessage('Недостатньо ресурсів для купівлі карти розвитку!');
        return;
    }
    if(gameState.devDeck.length===0){
        if(modal) modal.style.display='none';
        showMessage('Колода порожня!');
        return;
    }
    if(modal) modal.style.display='none';
    if (isMultiplayer && multiplayerClient) {
        // Send buy request to server
        multiplayerClient.sendGameAction('buy-dev-card', {});
    } else {
        // Single player - buy directly
        audioManager.playCardSound();
        c.stone--;
        c.geese--;
        c.water--;
        const card=gameState.devDeck.pop();
        card.used=false;
        gameState.devHand.push(card);
        if(card.type==='knight'){
            showMessage('⚔️ Рицар! Клікніть, щоб використати');
        }else{
            showMessage('Отримано: '+getDevCardInfo(card.type).icon+' '+getDevCardInfo(card.type).name);
        }
        updateAllUI();
        renderMap(mapData,canvas,mapHexSize);
    }
}
