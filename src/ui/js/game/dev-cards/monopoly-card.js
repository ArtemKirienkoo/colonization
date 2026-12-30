function activateMonopoly(index){
    const card=gameState.devHand[index];
    if(card.used)return;
    gameState.cardInProgress=true;
    showMessage('👑 Оберіть ресурс для монополії');
    updateAllUI();
    
    const modal=document.createElement('div');
    modal.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);display:flex;justify-content:center;align-items:center;z-index:2000;';
    const mc=document.createElement('div');
    mc.style.cssText='background:rgba(26,26,46,0.95);border:2px solid #f39c12;border-radius:12px;padding:20px;color:#fff;font-family:\'Segoe UI\',Tahoma,Geneva,Verdana,sans-serif;max-width:580px;width:90%;box-shadow:0 0 30px rgba(243,156,18,0.5);';
    
    // Step 1: Select resource type (ALL players will give this resource)
    const resources=['wood','brick','geese','water','stone'];
    let h='<h3 style="text-align:center;color:#f39c12;margin-bottom:15px;">👑 МОНОПОЛІЯ</h3><p style="text-align:center;color:#ccc;margin-bottom:12px;">Оберіть ресурс. Всі інші гравці віддадуть вам ВСІ свої картки цього ресурсу.</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:12px;">';
    const rcClasses={wood:'wood-card',brick:'brick-card',geese:'geese-card',water:'water-card',stone:'stone-card'};
    resources.forEach(r=>{
        h+='<div class="yop-res-option" data-r="'+r+'" style="padding:10px 14px;border-radius:6px;cursor:pointer;background:rgba(243,156,18,0.15);border:2px solid rgba(243,156,18,0.3);text-align:center;min-width:80px;"><div style="font-size:1.5em;">'+RESOURCES[r].icon+'</div></div>';
    });
    h+='</div>';
    h+='<div style="text-align:center;"><button id="monoCancel" style="padding:6px 15px;background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:6px;cursor:pointer;">Скасувати</button></div>';
    
    mc.innerHTML=h;
    modal.appendChild(mc);
    document.body.appendChild(modal);
    
    let selectedResource = null;
    const options = mc.querySelectorAll('.yop-res-option');
    options.forEach(opt => {
        opt.addEventListener('click', function() {
            const resource = this.dataset.r;
            
            if (selectedResource) {
                const prev = mc.querySelector('[data-r="'+selectedResource+'"]');
                if (prev) {
                    prev.classList.remove('selected');
                    prev.style.background = 'rgba(243,156,18,0.15)';
                    prev.style.borderColor = 'rgba(243,156,18,0.3)';
                }
            }
            selectedResource = resource;
            this.classList.add('selected');
            this.style.background = 'rgba(243,156,18,0.35)';
            this.style.borderColor = '#f1c40f';
            
            // Confirm monopoly
            if (selectedResource) {
                // Mark card as used IMMEDIATELY for visual feedback
                card.used = true;
                gameState.cardInProgress = false;
                modal.remove();
                updateAllUI();
                
                // Send monopoly action to server - server handles the actual count from ALL players
                if (isMultiplayer && multiplayerClient) {
                    multiplayerClient.sendGameAction('monopoly', {
                        resource: selectedResource
                    });
                    showMessage('👑 Монополія! Всі гравці віддають вам всі '+RESOURCES[selectedResource].name+'!');
                } else {
                    // Single player - apply the effect immediately (take from "bank")
                    const monopolyAmount = 3; // Fixed amount for single player
                    gameState.resourceCards[selectedResource] += monopolyAmount;
                    showMessage('👑 Монополія! Отримано ' + monopolyAmount + ' ' + RESOURCES[selectedResource].name + '!');
                    updateAllUI();
                    syncResourcesToServer();
                }
            }
        });
    });
    
    document.getElementById('monoCancel').addEventListener('click',()=>{
        // Cancel the monopoly card action - restore the card to unused state
        card.used = false;
        gameState.cardInProgress=false;
        modal.remove();
        updateAllUI();
        // Sync cancellation to server so card stays usable this turn
        if (multiplayerClient && isMultiplayer) {
            multiplayerClient.sendGameAction('cancel-dev-card', { cardId: card.id });
        }
    });
    modal.addEventListener('click',(e)=>{
        if(e.target===modal){
            card.used = false;
            gameState.cardInProgress=false;
            modal.remove();
            updateAllUI();
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.sendGameAction('cancel-dev-card', { cardId: card.id });
            }
        }
    });
}
