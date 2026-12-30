canvas.addEventListener('mousemove', (e) => {
    if (isPaused) return;
    const m = buildMode!=='none'?buildMode:(gameState.roadBuildingMode>0?'road':'none');
    
    // Robber hover detection
    if (robberMode) {
        const r=canvas.getBoundingClientRect(),sx=canvas.width/r.width,sy=canvas.height/r.height,mx=(e.clientX-r.left)*sx,my=(e.clientY-r.top)*sy,ox=mapOffset.ox,oy=mapOffset.oy;
        let foundHex = null;
        
        for (const h of allHexes) {
            const p = hexToPixel(h, mapHexSize);
            const cx = p.x + ox, cy = p.y + oy;
            const dist = Math.sqrt((mx - cx) ** 2 + (my - cy) ** 2);
            
            if (dist < mapHexSize * 0.8) {
                const k = hexKey(h);
                const ls = new Set();
                [mapData.center, ...mapData.ring1, ...mapData.ring2].forEach(hex => ls.add(hexKey(hex)));
                
                if (ls.has(k)) {
                    const available = getAvailableHexesForRobber();
                    const target = available.find(av => av.key === k);
                    if (target) {
                        foundHex = h;
                    }
                    break;
                }
            }
        }
        
        if (foundHex !== hoverRobberHex) {
            hoverRobberHex = foundHex;
            const ctx=canvas.getContext('2d');
            clearHoverAndRedraw(ctx,mapOffset.ox,mapOffset.oy,mapHexSize);
        }
        return;
    }
    
    if(m==='none'){
        if(hoverEdge!==null||hoverVertex!==null){
            hoverEdge=null;
            hoverVertex=null;
            renderMap(mapData,canvas,mapHexSize);
        }
        return;
    }
    const r=canvas.getBoundingClientRect(),sx=canvas.width/r.width,sy=canvas.height/r.height,mx=(e.clientX-r.left)*sx,my=(e.clientY-r.top)*sy,ox=mapOffset.ox,oy=mapOffset.oy;
    let nhe=null,nhv=null;
    if(m==='road'){
        let md=Infinity;
        for(const[ek,edge]of edgeGeom.edges){
            if(!isEdgeValidForRoad(ek))continue;
            if(buildMode==='road'&&!isEdgeConnected(ek))continue;
            if(gameState.roads.has(ek))continue;
            const d=Math.sqrt((mx-(edge.cx+ox))**2+(my-(edge.cy+oy))**2);
            if(d<md&&d<mapHexSize*0.7){
                md=d;
                nhe=ek;
            }
        }
    }else{
        let md=Infinity;
        for(const[vk,vert]of vertexGeom){
            if(m==='settlement'&&!canPlaceSettlement(vk))continue;
            if(m==='city'){
                const ex=gameState.settlements.get(vk);
                if(!ex||ex.type!=='settlement'||(isMultiplayer&&ex.playerId!==myPlayerId))continue;
            }
            const d=Math.sqrt((mx-(vert.pos.x+ox))**2+(my-(vert.pos.y+oy))**2);
            if(d<md&&d<mapHexSize*0.7){
                md=d;nhv=vk;

            }
        }
    }
    if(nhe!==hoverEdge||nhv!==hoverVertex){
        hoverEdge=nhe;
        hoverVertex=nhv;
        const ctx=canvas.getContext('2d');
        clearHoverAndRedraw(ctx,mapOffset.ox,mapOffset.oy,mapHexSize);
    }
});
