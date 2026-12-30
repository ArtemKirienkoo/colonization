function confirmActivateDevCard(index){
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
    const card=gameState.devHand[index];
    if(card.used)return;
    const info=getDevCardInfo(card.type);
    if(card.type.startsWith('vp_')){
        const overlay=document.createElement('div');
        overlay.className='confirm-overlay';
        overlay.innerHTML='<div class="confirm-box"><h3>📜 '+info.name+'</h3><p style="font-size:2em;color:#f1c40f;font-weight:bold;">+1 ПО</p><div class="confirm-btns"><button class="btn-yes" id="vpOk" title="ОК">ОК</button></div></div>';
        document.body.appendChild(overlay);
        document.getElementById('vpOk').addEventListener('click',()=>overlay.remove());
        overlay.addEventListener('click',(e)=>{
            if(e.target===overlay)overlay.remove();
        });
        return;
    }
    const overlay=document.createElement('div');
    overlay.className='confirm-overlay';
    overlay.innerHTML='<div class="confirm-box"><h3>'+info.icon+' '+info.name+'</h3><p style="color:#f1c40f;font-size:0.9em;margin-bottom:12px;">'+(info.desc||'')+'</p><p>Використати цю карту?</p><div class="confirm-btns"><button class="btn-yes" id="confirmYes" title="Так">Так</button><button class="btn-no" id="confirmNo" title="Ні">Ні</button></div></div>';
    document.body.appendChild(overlay);
    document.getElementById('confirmYes').addEventListener('click',()=>{
        overlay.remove();
        activateDevCard(index);
    });
    document.getElementById('confirmNo').addEventListener('click',()=>overlay.remove());
    overlay.addEventListener('click',(e)=>{
        if(e.target===overlay)overlay.remove();
    });
}
;
function activateDevCard(index){
    const card=gameState.devHand[index];
    if(card.used)return;
    const bt=card.type.split('_')[0];
    switch(bt){
        case'knight':
            activateKnightCard(index);
            break;
        case'plenty':
            activateYearOfPlenty(index);
            break;
        case'monopoly':
            activateMonopoly(index);
            break;
        case'roads':
            activateRoadBuilding(index);
            break;
        default:
            if(card.type.startsWith('vp_')){
                showMessage('📜 Карта перемоги (+1 ПО)');
                card.used = true;
                updateAllUI();
            }else{
                showMessage('Карта (в розробці)');
            }
    }
}
