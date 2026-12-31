function showResourceNotification(collected){
    if(collected.length===0)return;
    audioManager.playResourceSound();
    updateResourceCardsDisplay();
    updateDevHandDisplay();
    const n=document.createElement('div');
    n.style.cssText='position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box;min-width:min(360px,92vw);min-height:74px;padding:18px max(40px,7%);color:#f5e8ca;font-family:\'Segoe UI\',Tahoma,Geneva,Verdana,sans-serif;font-size:1em;font-weight:700;line-height:1.3;text-align:center;text-shadow:0 2px 5px rgba(0,0,0,0.95),0 0 12px rgba(0,0,0,0.55);background:url(\'../../assets/textures/message-plate.png\') center / 100% 100% no-repeat;z-index:4500;pointer-events:none;';
    let c='<div style="color:#f1c40f;margin-bottom:8px;font-weight:bold;">🎉 Отримано ресурси!</div><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">';
        const g={};
        for(const i of collected){
            if(!g[i.type])g[i.type]={
                icon:i.icon,name:i.name,count:0
            };
            g[i.type].count++;
        }
        for(const d of Object.values(g))c+='<div style="display:flex;align-items:center;gap:6px;padding:4px 8px;background:rgba(0,0,0,0.18);border-radius:6px;"><span style="font-size:1.3em;">'+d.icon+'</span><span>'+d.name+' ×'+d.count+'</span></div>';
        c+='</div>';
        n.innerHTML=c;
        document.body.appendChild(n);
        setTimeout(()=>{n.style.transition='opacity 0.5s';
        n.style.opacity='0';
        setTimeout(()=>n.remove(),500);
    },2000);
}
