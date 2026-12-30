function rollDice(){
    // В мультиплеєрі використовуємо handleRegularDiceRoll, яка надсилає кидок на сервер
    if (isMultiplayer) {
        handleRegularDiceRoll();
        return;
    }
    // Після 7 пріоритет має розміщення розбійника, а не сумісний старий текст у полі суми.
    if (robberMode) {
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if(!canRollDice()){
        if(gameState.roadBuildingMode>0||gameState.cardInProgress){
            showMessage('Спочатку завершіть поточну дію!');
        }else{
            showMessage('Спочатку: 1 село + 2 дороги');
        }
        return;
    }
    audioManager.playDiceSound();
    isRolling=true;
    const rb=document.getElementById('rollBtn');
    rb.disabled=true;
    rb.style.opacity='0.6';
    rb.style.cursor='not-allowed';
    const d1=document.getElementById('die1'),d2=document.getElementById('die2');
    const v1=Math.floor(Math.random()*6)+1,v2=Math.floor(Math.random()*6)+1;
    const total = v1+v2;
    // 3D-кидок у області кубиків (значення визначені заздалегідь)
    Dice3D.play(document.getElementById('diceArea'), v1, v2, {
        onDone: function () {
            d1.innerHTML='<span class="die-value">'+'⚀⚁⚂⚃⚄⚅'[v1-1]+'</span>';
            d2.innerHTML='<span class="die-value">'+'⚀⚁⚂⚃⚄⚅'[v2-1]+'</span>';
            document.getElementById('total').textContent='Сума: '+total;
        
        // Check for 7
        if (total === 7) {
            handleSevenRolled();
        } else {
            showResourceNotification(collectResources(total));
        }
        
        // Після 7 пріоритет має розміщення розбійника, а не сумісний старий текст у полі суми.
        setTimeout(()=>{
            isRolling=false;
            if (!robberMode && !gameState.cardInProgress) {
                rb.disabled=false;
                rb.style.opacity='1';
                rb.style.cursor='pointer';
            }
            },40);
        }
    });
}
