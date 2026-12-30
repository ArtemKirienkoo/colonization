function activateYearOfPlenty(index){
    const card=gameState.devHand[index];
    if(card.used) return;
    card.used=true;
    gameState.cardInProgress=true;
    showMessage('🌾 Оберіть 2 ресурси для отримання');
    updateAllUI();
    const modal=document.createElement('div');
    modal.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);display:flex;justify-content:center;align-items:center;z-index:2000;';
    const mc=document.createElement('div');
    mc.style.cssText='background:rgba(26,26,46,0.95);border:2px solid #f39c12;border-radius:12px;padding:20px;color:#fff;font-family:\'Segoe UI\',Tahoma,Geneva,Verdana,sans-serif;max-width:580px;width:90%;box-shadow:0 0 30px rgba(243,156,18,0.5);';
    const cardCustomStyle = 'width:74px; height:75px; justify-content:center; padding:5px; margin:0 auto 4px auto;';
    let h='<h3 style="text-align:center;color:#f39c12;margin-bottom:15px;">🌾 РІК ДОСТАТКУ</h3><p style="text-align:center;color:#ccc;margin-bottom:12px;">Оберіть 2 ресурси (можна 2 одинакових)</p><div id="yopResGrid" style="display:flex;gap:8px;justify-content:center;flex-wrap:nowrap;margin-bottom:12px;">';
    const resources=['wood','brick','geese','water','stone'];
    let selected=[];
    const rcClasses={wood:'wood-card',brick:'brick-card',geese:'geese-card',water:'water-card',stone:'stone-card'};
    resources.forEach(r=>{
        // Назви ресурсів прибрано — лишилась тільки іконка на картці
        h+='<div style="text-align:center;flex:1;min-width:0;">' +
           '<div class="resource-card-item '+rcClasses[r]+'" style="'+cardCustomStyle+'">' +
           '<span class="res-icon" style="font-size:1.4em;">'+RESOURCES[r].icon+'</span>' +
           '</div>' +
           '<div style="display:flex;gap:4px;justify-content:center;">' +
           '<button class="yop-minus" data-r="'+r+'" disabled style="width:22px;height:22px;border-radius:3px;border:2px solid #e74c3c;background:rgba(231,76,60,0.2);color:#e74c3c;font-size:1em;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;">−</button>' +
           '<button class="yop-plus" data-r="'+r+'" style="width:22px;height:22px;border-radius:3px;border:2px solid #27ae60;background:rgba(39,174,96,0.2);color:#27ae60;font-size:1em;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;">+</button>' +
           '</div></div>';
    });
    h+='</div><div style="text-align:center;color:#f39c12;font-size:0.85em;margin-bottom:6px;">Вибрано:</div>' +
       '<div id="yopSelectedCards" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;min-height:85px;margin-bottom:14px;padding:8px;background:rgba(0,0,0,0.2);border-radius:8px;align-items:center;"></div>' +
       '<div style="display:flex;gap:12px;justify-content:center;">' +
       '<button id="yopConfirm" disabled style="padding:8px 24px;background:linear-gradient(135deg,#27ae60,#229954);color:#fff;border:none;border-radius:6px;cursor:pointer;opacity:0.5;font-weight:600;">Підтвердити</button>' +
       '<button id="yopCancel" style="padding:8px 24px;background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:6px;cursor:pointer;font-weight:600;">Скасувати</button>' +
       '</div>';
       
    mc.innerHTML=h;
    modal.appendChild(mc);
    document.body.appendChild(modal);
    function updateYopUI(){
        const cardsDiv=document.getElementById('yopSelectedCards');
        cardsDiv.innerHTML='';
        if(selected.length===0){
            cardsDiv.innerHTML='<div style="color:#666;font-size:0.85em;display:flex;align-items:center;">—</div>';
        }else{
            selected.forEach((r,i)=>{
                const cardDiv=document.createElement('div');
                cardDiv.className='resource-card-item '+rcClasses[r];
                cardDiv.style.cssText = cardCustomStyle + 'margin:0;';
                // Без назви ресурсу — тільки іконка
                cardDiv.innerHTML='<span class="res-icon" style="font-size:1.4em;">'+RESOURCES[r].icon+'</span>';
                cardsDiv.appendChild(cardDiv);
            });
        }
        const confirmBtn=document.getElementById('yopConfirm');
        if(selected.length===2){
            confirmBtn.disabled=false;
            confirmBtn.style.opacity='1';
            confirmBtn.style.cursor='pointer';
            modal.querySelectorAll('.yop-plus').forEach(b=>b.disabled=true);
        }else{
            confirmBtn.disabled=true;
            confirmBtn.style.opacity='0.5';
            confirmBtn.style.cursor='not-allowed';
            modal.querySelectorAll('.yop-plus').forEach(b=>b.disabled=false);
        }
        resources.forEach(r=>{
            const count=selected.filter(x=>x===r).length;
            const minusBtn=modal.querySelector('.yop-minus[data-r="'+r+'"]');
            if(minusBtn){
                minusBtn.disabled=(count===0);
            }
        });
    }
    modal.addEventListener('click',(e)=>{
        if(e.target.classList.contains('yop-plus') && selected.length<2){
            selected.push(e.target.dataset.r);
            updateYopUI();
        }
        if(e.target.classList.contains('yop-minus')){
            const r=e.target.dataset.r;
            const idx=selected.indexOf(r);
            if(idx>-1){
                selected.splice(idx,1);
                updateYopUI();
            }
        }
    });
    document.getElementById('yopCancel').addEventListener('click',()=>{
        // Cancel the card action - restore the card to unused state
        card.used = false;
        gameState.cardInProgress=false;
        modal.remove();
        updateAllUI();
        // Sync cancellation to server so card stays usable this turn
        if (multiplayerClient && isMultiplayer) {
            multiplayerClient.sendGameAction('cancel-dev-card', { cardId: card.id });
        }
    });
    document.getElementById('yopConfirm').addEventListener('click',()=>{
        if(selected.length===2){
            selected.forEach(r=>gameState.resourceCards[r]++);
            card.used=true;
            gameState.cardInProgress=false;
            modal.remove();
            showMessage('🌾 Ресурси успішно отримано!');
            updateAllUI();
            syncResourcesToServer();
            
            // Send plenty activation to server so card stays used after sync-dev-cards
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.sendGameAction('activate-plenty', {
                    resources: selected
                });
            }
        }
    });
    updateYopUI();
}
