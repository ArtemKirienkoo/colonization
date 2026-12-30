function openTradeModal(){
    if(robberMode){
        showMessage('Спочатку розмістіть розбійника!');
        return;
    }
    if(gameState.roadBuildingMode>0||isRolling||gameState.cardInProgress){
        showMessage('Спочатку завершіть поточну дію!');
        return;
    }
    if(isMultiplayer&&!canPerformMultiplayerActions()){
        showMessage(isMyTurn&&!canPerformActions?'Спочатку киньте кубики!':'Зараз не ваш хід!');
        return;
    }
    const pt=[];
    if(mapData&&vertexGeom) {
        for(const[vk,building]of gameState.settlements){
            if(isMultiplayer && building.playerId !== myPlayerId) continue;
            const vert=vertexGeom.get(vk);
            if(!vert)continue;
            for(const h of vert.hexes){
                const hk=hexKey(h),oi=mapData.ocean.get(hk);
                if(oi&&(oi.type==='port3'||oi.type==='port2')&&oi.portCorners&&vert.pos){
                    const hp=hexToPixel(h,mapHexSize),corn=hexCorners(hp.x,hp.y,mapHexSize);
                    for(const ci of oi.portCorners){
                        if(Math.sqrt((vert.pos.x-corn[ci].x)**2+(vert.pos.y-corn[ci].y)**2)<mapHexSize*0.15){
                            if(oi.type==='port3') pt.push({type:'3:1',resource:null});
                            else pt.push({type:'2:1',resource:oi.resource});
                            break;
                        }
                    }
                }
            }
        }
    }
    const at=[{type:'4:1',resource:null}];
    if(pt.some(p=>p.type==='3:1')) {
        at.length=0;
        at.push({type:'3:1',resource:null});
    }
    at.push(...pt.filter(p=>p.type==='2:1'));
    const cards = gameState.resourceCards;
    const modal = document.createElement('div');
    modal.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);display:flex;justify-content:center;align-items:center;z-index:2000;';
    const mc=document.createElement('div');
    mc.style.cssText='background:rgba(26,26,46,0.95);border:2px solid #f39c12;border-radius:12px;padding:20px;color:#fff;font-family:\'Segoe UI\',Tahoma,Geneva,Verdana,sans-serif;max-width:480px;width:90%;box-shadow:0 0 30px rgba(243,156,18,0.5);';
    let h='<h3 style="text-align:center;color:#f39c12;margin-bottom:15px;">🔄 ОБМІН</h3><div id="ttOpts" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:12px;">';
    for(const t of at) {
        h+='<div class="tto" data-t="'+t.type+'" data-r="'+(t.resource||'')+'" style="padding:8px 12px;border-radius:6px;cursor:pointer;background:rgba(243,156,18,0.2);border:2px solid #f39c12;min-width:70px;text-align:center;"><div style="font-size:1em;font-weight:bold;color:#f1c40f;">'+t.type+'</div></div>';
    }
    h+='</div><div id="gOpts" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:12px;"></div><div id="rOpts" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:12px;"></div><div id="tcDiv" style="display:none;text-align:center;"><button id="tcBtn" style="padding:8px 25px;background:linear-gradient(135deg,#27ae60,#229954);color:#fff;border:none;border-radius:6px;cursor:pointer;">Підтвердити</button></div><div style="text-align:center;margin-top:10px;"><button id="ctb" style="padding:6px 15px;background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:6px;cursor:pointer;">Скасувати</button></div>';
    mc.innerHTML=h;
    modal.appendChild(mc);
    document.body.appendChild(modal);
    let stt=null, sgr=null, srr=null;
    setTimeout(()=>{
        document.querySelectorAll('.tto').forEach(o=>{
            o.addEventListener('click',function(){
                stt=this.dataset.t;
                const sr=this.dataset.r||null;
                document.querySelectorAll('.tto').forEach(x=>x.style.borderColor=x.dataset.t===stt?'#f1c40f':'#f39c12');
                const go=document.getElementById('gOpts');
                go.innerHTML='';
                const nc=stt==='4:1'?4:(stt==='3:1'?3:2);
                const ag=stt==='2:1'&&sr?[sr]:['wood','brick','geese','water','stone'];
                for(const t of ag){
                    const ct=cards[t]>=nc;
                    go.innerHTML+='<div class="go '+(ct?'av':'unav')+'" data-r="'+t+'" style="padding:8px 12px;border-radius:6px;cursor:'+(ct?'pointer':'not-allowed')+';background:'+(ct?'rgba(243,156,18,0.2)':'rgba(255,255,255,0.05)')+';border:2px solid '+(ct?'#f39c12':'rgba(255,255,255,0.1)')+';opacity:'+(ct?'1':'0.5')+';"><div style="font-size:1.3em;">'+RESOURCES[t].icon+'</div><div style="font-size:0.7em;color:#ccc;">'+RESOURCES[t].name+'</div><div style="color:#f1c40f;">'+cards[t]+'</div><div style="font-size:0.6em;color:#aaa;">'+nc+' шт</div></div>';
                }
                document.querySelectorAll('.go.av').forEach(g=>{
                    g.addEventListener('click',function(){
                        sgr=this.dataset.r;
                        document.querySelectorAll('.go').forEach(x=>x.style.borderColor=x.dataset.r===sgr?'#f1c40f':(x.classList.contains('av')?'#f39c12':'rgba(255,255,255,0.1)'));
                        const ro=document.getElementById('rOpts');
                        ro.innerHTML='';
                        const er=(stt==='2:1'?sr:null)||sgr;
                        for(const rt of['wood','brick','geese','water','stone'].filter(x=>x!==er)) {
                            ro.innerHTML+='<div class="ro" data-r="'+rt+'" style="padding:8px 12px;border-radius:6px;cursor:pointer;background:rgba(243,156,18,0.2);border:2px solid #f39c12;"><div style="font-size:1.3em;">'+RESOURCES[rt].icon+'</div><div style="font-size:0.7em;color:#ccc;">'+RESOURCES[rt].name+'</div></div>';
                        }
                        document.querySelectorAll('.ro').forEach(r=>{
                            r.addEventListener('click',function(){
                                srr=this.dataset.r;
                                document.querySelectorAll('.ro').forEach(x=>{
                                    x.style.borderColor=x.dataset.r===srr?'#f1c40f':'#f39c12';
                                    x.style.background=x.dataset.r===srr?'rgba(243,156,18,0.4)':'rgba(243,156,18,0.2)';
                                });
                                document.getElementById('tcDiv').style.display='block';
                             });
                        });
                        document.getElementById('tcDiv').style.display='none';
                    });
                });
            });
        });
        document.getElementById('tcBtn').addEventListener('click',()=>{
            if(sgr&&srr&&stt){
                const c=stt==='4:1'?4:(stt==='3:1'?3:2);
                if (multiplayerClient && isMultiplayer) {
                    multiplayerClient.sendGameAction('bank-trade', {
                        fromResource: sgr,
                        toResource: srr
                    });
                } else {
                    gameState.resourceCards[sgr]-=c;
                    gameState.resourceCards[srr]++;
                    updateResourceCardsDisplay();
                }
                modal.remove();
            }
        });
        document.getElementById('ctb').addEventListener('click',()=>modal.remove());
        modal.addEventListener('click',(e)=>{if(e.target===modal)modal.remove();});
    },100);
}
