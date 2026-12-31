function showResourceNotification(collected){
    if(collected.length===0)return;
    audioManager.playResourceSound();
    updateResourceCardsDisplay();
    updateDevHandDisplay();
    const n=document.createElement('div');
    n.style.cssText='position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(26,26,46,0.95);border:2px solid #f39c12;border-radius:12px;padding:18px 25px;color:#fff;font-family:\'Segoe UI\',Tahoma,Geneva,Verdana,sans-serif;font-size:1em;z-index:4000;pointer-events:none;box-shadow:0 0 30px rgba(243,156,18,0.5);text-align:center;';
    let c='<div style="color:#f1c40f;margin-bottom:8px;font-weight:bold;">🎉 Отримано ресурси!</div><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">';
        const g={};
        for(const i of collected){
            if(!g[i.type])g[i.type]={
                icon:i.icon,name:i.name,count:0
            };
            g[i.type].count++;
        }
        for(const d of Object.values(g))c+='<div style="display:flex;align-items:center;gap:6px;padding:4px 8px;background:rgba(255,255,255,0.1);border-radius:6px;"><span style="font-size:1.3em;">'+d.icon+'</span><span>'+d.name+' ×'+d.count+'</span></div>';
        c+='</div>';
        n.innerHTML=c;
        document.body.appendChild(n);
        setTimeout(()=>{n.style.transition='opacity 0.5s';
        n.style.opacity='0';
        setTimeout(()=>n.remove(),500);
    },2000);
}
