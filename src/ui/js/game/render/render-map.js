function renderMap(data, canvas, hexSize) {
    scaleCanvasContext();
    mapData = data; 
    mapHexSize = hexSize;
    const ctx = canvas.getContext('2d');
    const all = [data.center,...data.ring1,...data.ring2,...data.ring3]; 
    allHexes = all;
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const h of all){
        const p=hexToPixel(h,hexSize);
        if(p.x<minX)minX=p.x;
        if(p.x>maxX)maxX=p.x;
        if(p.y<minY)minY=p.y;
        if(p.y>maxY)maxY=p.y;
    }
    // Дошку центруємо РІВНО ПО ЦЕНТРУ канваса (пункт 4: раніше був зсув вправо
    // на ~5.5% ширини — карта «з'їжджала» з центру). MAP_LIFT піднімає поле над
    // панеллю ресурсних карт знизу, центруючи його у вільній вертикальній зоні.
    const MAP_LIFT = 65;
    const MAP_SHIFT_X = 0; // 0 = карта строго по центру канваса
    const ox = (canvas.width - (maxX - minX)) / 2 - minX + MAP_SHIFT_X;
    const oy = (canvas.height - (maxY - minY)) / 2 - minY - MAP_LIFT;
    mapOffset = {ox,oy};
    // Фон = деревяна текстура столу
    if (woodTextureImg) {
        ctx.drawImage(woodTextureImg, 0, 0, canvas.width, canvas.height);
    } else {
        ctx.fillStyle='#1a1a2e'; 
        ctx.fillRect(0,0,canvas.width,canvas.height);
    }
    edgeGeom = computeEdgesAndVertices(all, hexSize); 
    vertexGeom = edgeGeom.vertices;
    
    for(const h of data.ring3){
        const p=hexToPixel(h,hexSize),cx=p.x+ox,cy=p.y+oy,info=data.ocean.get(hexKey(h));
        if(info.type==='ocean'){
            // Чистий океан (без портів) — текстурна плитка з золотою рамкою, як у ленд-гексів
            drawOcean(ctx,cx,cy,hexSize);
        }else{
            // Під портами — плоска морська заливка (рамка/написи портів малюються поверх нижче)
            drawHexPath(ctx,cx,cy,hexSize);
            ctx.fillStyle='#152a40';
            ctx.fill();
        }
    }
    for(const h of data.ring3){
        const p=hexToPixel(h,hexSize),cx=p.x+ox,cy=p.y+oy,info=data.ocean.get(hexKey(h));
        if(info.type!=='port3'&&info.type!=='port2')continue;
        // Процедурна відмальовка портів перенесена в окремий прохід ПІСЛЯ гексів
        // суші (нижче): суша кліпається по контуру свого гекса і затирала б кружки
        // портів на спільних кутах. Тут лишається лише темна підкладка із циклу вище,
        // текстурні порти (36 варіантів) малюються поверх — кружки видно повністю.
    }
    const ls = new Set(); 
    [data.center,...data.ring1,...data.ring2].forEach(h => ls.add(hexKey(h)));
    
    // ===== COMPUTE CONTROLLED TERRITORY =====
    // For each settlement, find the 3 adjacent hexagons and mark them as controlled
    // Track ALL colors per hex (for mixing when multiple players control same hex)
    const controlledTerritory = new Map(); // hexKey -> Set of colors
    for (const [vk, bld] of gameState.settlements) {
        if (bld.type !== 'settlement' && bld.type !== 'city') continue;
        const vert = vertexGeom.get(vk);
        if (!vert) continue;
        for (const hex of vert.hexes) {
            const hk = hexKey(hex);
            // Only mark land hexes
            if (!ls.has(hk)) continue;
            if (!controlledTerritory.has(hk)) {
                controlledTerritory.set(hk, new Set());
            }
            if (bld.color) {
                controlledTerritory.get(hk).add(bld.color);
            }
        }
    }
    
    for(const h of all){
        const k=hexKey(h);
        if(!ls.has(k))continue;
        const p=hexToPixel(h,hexSize),cx=p.x+ox,cy=p.y+oy;
        const rt=data.resources.get(k),num=data.numbers.get(k),res=RESOURCES[rt];
        // Чисто текстура гекса (без кольорової заливки всіредині): тонка нейтральна обводка
        // для розділу плиток, далі текстурка покриває весь гекс.
        drawHexPath(ctx,cx,cy,hexSize);
        ctx.strokeStyle='rgba(0,0,0,0.18)';
        ctx.lineWidth=1.2;
        ctx.stroke();
        drawTexture(ctx,cx,cy,hexSize,rt);
        // ===== APPLY TERRITORY TINT =====
        const colors = controlledTerritory.get(k);
        if (colors && colors.size > 0) {
            // Mix colors: average RGB values of all player colors
            let r = 0, g = 0, b = 0, count = 0;
            for (const colorName of colors) {
                const pc = getPlayerColor(colorName);
                // Parse hex color #RRGGBB to RGB
                const hex = pc.primary.replace('#', '');
                r += parseInt(hex.substring(0, 2), 16);
                g += parseInt(hex.substring(2, 4), 16);
                b += parseInt(hex.substring(4, 6), 16);
                count++;
            }
            r = Math.round(r / count);
            g = Math.round(g / count);
            b = Math.round(b / count);
            ctx.save();
            drawHexPath(ctx, cx, cy, hexSize);
            ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.28)';
            ctx.fill();
            ctx.restore();
        }
        drawHexPath(ctx,cx,cy,hexSize*0.82);
        ctx.strokeStyle='rgba(255,255,255,0.15)';
        ctx.lineWidth=1;ctx.stroke();
        ctx.font=(hexSize*0.42)+'px Forum, serif';
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        if(num){
            const tr=hexSize*0.24,tcx=cx,tcy=cy+hexSize*0.35;
            ctx.beginPath();
            ctx.arc(tcx+1.5,tcy+1.5,tr,0,Math.PI*2);
            ctx.fillStyle='rgba(0,0,0,0.3)';
            ctx.fill();
            ctx.beginPath();ctx.arc(tcx,tcy,tr,0,Math.PI*2);
            ctx.fillStyle='#fff';
            ctx.fill();
            ctx.strokeStyle='#333';
            ctx.lineWidth=2.5;
            ctx.stroke();
            ctx.fillStyle='#333';
            ctx.font='bold '+(hexSize*0.34)+'px Forum, serif';
            ctx.textAlign='center';
            ctx.textBaseline='middle';
            ctx.fillText(num.toString(),tcx,tcy);
            // Крапки під цифрою (2/3/4 крапки залежно від числа) прибрано:
            // вони дублювали саму цифру й злипалися з обводкою токена.
        }else{
            // Desert tile - draw robber figure ONLY if robber is on this desert hex
            if (gameState.robber.hexKey === k) {
                // Спрайт-фішка розбійника (нові текстури); старий канвас-токен — fallback
                if (drawRobberMarker(ctx, cx, cy, hexSize)) { }
                else {
                const rs=hexSize*0.3,hw=rs*1.35,hh=rs*0.95,rr=hexSize*0.07;
                ctx.beginPath();
                ctx.moveTo(cx-hw+rr,cy-hh);
                ctx.lineTo(cx+hw-rr,cy-hh);
                ctx.quadraticCurveTo(cx+hw,cy-hh,cx+hw,cy-hh+rr);
                ctx.lineTo(cx+hw,cy+hh-rr);
                ctx.quadraticCurveTo(cx+hw,cy+hh,cx+hw-rr,cy+hh);
                ctx.lineTo(cx-hw+rr,cy+hh);
                ctx.quadraticCurveTo(cx-hw,cy+hh,cx-hw,cy+hh-rr);
                ctx.lineTo(cx-hw,cy-hh+rr);
                ctx.quadraticCurveTo(cx-hw,cy-hh,cx-hw+rr,cy-hh);
                ctx.closePath();
                // Колір розбійника: ТОЧНИЙ колір гравця з палітри (сервер надсилає
                // назву кольору 'red'/'blue'/'yellow'/'green', а не hex — раніше
                // canvas малював базовий CSS-колір, який був занадто насичений).
                // За замовчуванням (розбійник на пустині / не поставлений) — фіолетовий.
                let robberColor = '#8b5cf6';
                let robberBorderColor = '#6d28d9';
                if (gameState.robber.color) {
                    if (PLAYER_COLORS[gameState.robber.color]) {
                        const rpc = getPlayerColor(gameState.robber.color);
                        robberColor = rpc.primary;
                        robberBorderColor = rpc.dark;
                    } else {
                        robberColor = gameState.robber.color;
                        robberBorderColor = gameState.robber.color;
                    }
                }
                ctx.fillStyle=robberColor;
                ctx.fill();
                ctx.strokeStyle=robberBorderColor;
                ctx.lineWidth=2;
                ctx.stroke();
                const s=hexSize*0.38,scx=cx,scy=cy+2;
                ctx.fillStyle='#1a1a1a';
                ctx.beginPath();
                ctx.ellipse(scx-s*0.05,scy+s*0.08,s*0.25,s*0.14,0,0,Math.PI*2);
                ctx.fill();
                ctx.beginPath();
                ctx.moveTo(scx+s*0.1,scy-s*0.05);
                ctx.lineTo(scx+s*0.35,scy-s*0.1);
                ctx.lineTo(scx+s*0.4,scy-s*0.32);
                ctx.lineTo(scx+s*0.22,scy-s*0.38);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle='#0a0a0a';
                ctx.beginPath();
                ctx.arc(scx-s*0.02,scy-s*0.2,s*0.18,0,Math.PI*2);
                ctx.fill();
                ctx.fillStyle='#444';
                ctx.beginPath();
                ctx.arc(scx,scy-s*0.4,s*0.1,0,Math.PI*2);
                ctx.fill();
                ctx.strokeStyle='#777';
                ctx.lineWidth=1.5;
                ctx.beginPath();
                ctx.moveTo(scx+s*0.3,scy-s*0.2);
                ctx.lineTo(scx+s*0.6,scy-s*0.7);
                ctx.stroke();
                ctx.fillStyle='#aaa';
                ctx.beginPath();
                ctx.moveTo(scx+s*0.6,scy-s*0.75);
                ctx.lineTo(scx+s*0.54,scy-s*0.62);
                ctx.lineTo(scx+s*0.66,scy-s*0.62);
                ctx.closePath();
                ctx.fill();
                } // кінець fallback (старий канвас-токен)
            }
        }
    }

    // ===== ТЕКСТУРНІ ПОРТИ (36 варіантів) — малюються ПІСЛЯ гексів суші =====
    // Суша кліпається по контуру свого гекса і затерла б половину кружків портів,
    // якшо малювати їх разом з океаном. Тут текстура порта (гекс + 2 кружки на
    // сусідніх кутах) лягає поверх — кружки видно повністю; дороги/будівлі далі
    // малюються ще вище, як і мають бути над портами.
    for(const h of data.ring3){
        const p=hexToPixel(h,hexSize),cx=p.x+ox,cy=p.y+oy,info=data.ocean.get(hexKey(h));
        if(!info||(info.type!=='port3'&&info.type!=='port2'))continue;
        const portBase = info.type==='port3' ? 'any' : info.resource;
        const portPair = portPairSuffix(info.portCorners);
        const ptex = (portBase && portPair) ? portTextures.get(portBase+'-'+portPair) : null;
        if (ptex && ptex.complete && ptex.naturalWidth > 0) {
            // Гекс-частина текстури = PORT_TEX_HEX_W×PORT_TEX_HEX_H по центру полотна,
            // по боках PORT_TEX_PAD (під кружки). Центруємо гекс-частину по боксу
            // ігрового гекса; кружки вилазять за межі — малюємо БЕЗ clip.
            const bbox = hexBoundingBox(cx, cy, hexSize);
            const k = bbox.w / PORT_TEX_HEX_W;
            const dw = ptex.naturalWidth * k, dh = ptex.naturalHeight * k;
            ctx.drawImage(ptex, bbox.x + bbox.w/2 - dw/2, bbox.y + bbox.h/2 - dh/2, dw, dh);
        } else {
            // Fallback — стара процедурна відмальовка (якщо текстури не завантажились)
            drawHexPath(ctx,cx,cy,hexSize);
            if(info.type==='port3'){
                ctx.strokeStyle='#f1c40f';
                ctx.lineWidth=3;
                ctx.stroke();
                markPortCorners(ctx,cx,cy,hexSize,info.portCorners,'#f1c40f');
                ctx.fillStyle='#f1c40f';
                ctx.font='bold '+(hexSize*0.3)+'px Forum, serif';
                ctx.textAlign='center';
                ctx.textBaseline='middle';
                ctx.fillText('3:1',cx,cy-5);
                ctx.font=(hexSize*0.32)+'px Forum, serif';
                ctx.fillText('?',cx,cy+hexSize*0.25);
            }else{
                ctx.strokeStyle='#e67e22';
                ctx.lineWidth=3;ctx.stroke();
                markPortCorners(ctx,cx,cy,hexSize,info.portCorners,'#e67e22');
                ctx.fillStyle='#e67e22';
                ctx.font='bold '+(hexSize*0.3)+'px Forum, serif';
                ctx.textAlign='center';
                ctx.textBaseline='middle';
                ctx.fillText('2:1',cx,cy-5);
                ctx.font=(hexSize*0.32)+'px Forum, serif';
                ctx.fillText(RESOURCES[info.resource].icon,cx,cy+hexSize*0.25);
            }
        }
    }
    
    for(const [ek,roadData] of gameState.roads){
        const edge=edgeGeom.edges.get(ek);
        if(!edge)continue;
        const ax=edge.va.x+ox,ay=edge.va.y+oy,bx=edge.vb.x+ox,by=edge.vb.y+oy;
        const playerColor = roadData.color ? getPlayerColor(roadData.color) : null;
        const baseColor = playerColor || {primary:'#6B4226',secondary:'#C4904A',dark:'#3c1e0a',light:'#8B6914'};
        // Відтінкова текстура дороги (скачані спрайти) — вищий пріоритет, без кольорової підкладки (підсвітки)
        const tintedRoad = (roadData.color && buildingTextures.road && buildingTextures.road[roadData.color]) ? buildingTextures.road[roadData.color] : null;
        const roadImg = (tintedRoad && tintedRoad.complete && tintedRoad.naturalWidth > 0) ? tintedRoad : markerTextures.road;
        const hasRoadTex = roadImg && roadImg.complete && roadImg.naturalWidth > 0;
        const useTinted = hasRoadTex && (roadImg === tintedRoad);

        // Підкладка кольором гравця — малюється ЗАВЖДИ (крім відтінкової текстури, вона вже пофарбована)
        if (!useTinted) {
            ctx.lineWidth=hexSize*0.30;
            ctx.beginPath();
            ctx.moveTo(ax,ay);
            ctx.lineTo(bx,by);
            ctx.strokeStyle=baseColor.primary;
            ctx.stroke();
        }

        if (hasRoadTex) {
            // Текстура дороги — малюється ОСТАННЬОЮ поверх усього
            const dxx=bx-ax, dyy=by-ay, rlen=Math.sqrt(dxx*dxx+dyy*dyy);
            const rang=Math.atan2(dyy,dxx);
            // Висота дороги = ширина підкладки (hexSize*0.30), ширина = повна довжина ребра
            // (щоб дорога тянулась від угла до угла, а не обрізалась по aspect-пропорції текстури)
            const rh=hexSize*0.30;
            const rw=rlen;
            ctx.save();
            ctx.translate((ax+bx)/2,(ay+by)/2);
            ctx.rotate(rang);
            ctx.drawImage(roadImg,-rw/2,-rh/2,rw,rh);
            ctx.restore();
        } else {
            // Процедурна дорога (фолбек, якщо текстура не завантажилась)
            ctx.lineWidth=hexSize*0.26;
            ctx.beginPath();
            ctx.moveTo(ax,ay);
            ctx.lineTo(bx,by);
            ctx.strokeStyle=baseColor.secondary;
            ctx.stroke();
            const hw=hexSize*0.16,dx=bx-ax,dy=by-ay,len=Math.sqrt(dx*dx+dy*dy),nx=-dy/len,ny=dx/len;
            ctx.lineWidth=1.5;
            ctx.beginPath();
            ctx.moveTo(ax+nx*hw,ay+ny*hw);
            ctx.lineTo(bx+nx*hw,by+ny*hw);
            ctx.strokeStyle=playerColor ? baseColor.dark : 'rgba(60,30,10,0.25)';
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ax-nx*hw,ay-ny*hw);
            ctx.lineTo(bx-nx*hw,by-ny*hw);
            ctx.strokeStyle=playerColor ? baseColor.dark : 'rgba(60,30,10,0.25)';
            ctx.stroke();
            ctx.setLineDash([3,6]);
            ctx.lineWidth=1.5;
            ctx.beginPath();
            ctx.moveTo(ax,ay);
            ctx.lineTo(bx,by);
            ctx.strokeStyle=playerColor ? baseColor.light : 'rgba(232,200,128,0.5)';
            ctx.stroke();
            ctx.setLineDash([]);const ro=hw*0.35;
            ctx.lineWidth=1;
            ctx.beginPath();
            ctx.moveTo(ax+nx*ro,ay+ny*ro);
            ctx.lineTo(bx+nx*ro,by+ny*ro);
            ctx.strokeStyle=playerColor ? baseColor.dark : 'rgba(40,20,5,0.2)';
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ax-nx*ro,ay-ny*ro);
            ctx.lineTo(bx-nx*ro,by-ny*ro);
            ctx.strokeStyle=playerColor ? baseColor.dark : 'rgba(40,20,5,0.2)';
            ctx.stroke();
        }
    }
    for(const [vk,bld] of gameState.settlements){
        const vert=vertexGeom.get(vk);
        if(!vert)continue;
        const vx=vert.pos.x+ox,vy=vert.pos.y+oy;
        const playerColor = bld.color ? getPlayerColor(bld.color) : null;
        const kindKey = (bld.type === 'city') ? 'castle' : 'house';
        const markerKey = (bld.type === 'settlement') ? 'settlement' : (bld.type === 'city' ? 'castle' : null);
        // Відтінкова текстура (скачані спрайти) — вищий пріоритет, без кольорового томування (підсвітки)
        const tintedBld = (bld.color && buildingTextures[kindKey] && buildingTextures[kindKey][bld.color]) ? buildingTextures[kindKey][bld.color] : null;
        const markerImg = (tintedBld && tintedBld.complete && tintedBld.naturalWidth > 0) ? tintedBld : (markerKey ? markerTextures[markerKey] : null);
        const useTintedBld = markerImg && (markerImg === tintedBld);
        if (markerImg && markerImg.complete && markerImg.naturalWidth > 0) {
            const s = (bld.type === 'city') ? hexSize * 0.66 : hexSize * 0.56;
            const ar = markerImg.naturalHeight / markerImg.naturalWidth;
            const w = s * (bld.type === 'city' ? 1.3 : 1.1);
            const h = w * ar;
            // підкладка-тінь (все ще корисна)
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.beginPath();
            ctx.ellipse(vx, vy + h * 0.38, s * 0.5, s * 0.1, 0, 0, Math.PI * 2);
            ctx.fill();
            // маркер по центру вершини, піднятий, щоб база стояла на точці
            ctx.drawImage(markerImg, vx - w / 2, vy - h * 0.82, w, h);
            // Тонування в колір гравця лише для старого fallback-маркера (без відтінкової текстури)
            if (playerColor && !useTintedBld) {
                ctx.save();
                ctx.globalCompositeOperation = 'color';
                ctx.fillStyle = playerColor.primary;
                ctx.globalAlpha = 0.65;
                ctx.fillRect(vx - w / 2, vy - h * 0.82, w, h);
                ctx.restore();
            }
        } else if (bld.type === 'settlement') {
            const s=hexSize*0.32;
            ctx.fillStyle='rgba(0,0,0,0.25)';
            ctx.beginPath();
            ctx.ellipse(vx+2,vy+s*0.55,s*0.85,s*0.15,0,0,Math.PI*2);
            ctx.fill();
            const wallColor = playerColor ? playerColor.secondary : '#D4A574';
            const roofColor = playerColor ? playerColor.primary : '#A0522D';
            const strokeColor = playerColor ? playerColor.dark : '#8B6914';
            ctx.fillStyle=wallColor;
            ctx.beginPath();
            ctx.roundRect(vx-s*0.55,vy-s*0.2,s*1.1,s*0.6,2);
            ctx.fill();
            ctx.strokeStyle=strokeColor;
            ctx.lineWidth=1.5;
            ctx.beginPath();
            ctx.roundRect(vx-s*0.55,vy-s*0.2,s*1.1,s*0.6,2);
            ctx.stroke();ctx.fillStyle=roofColor;ctx.beginPath();
            ctx.moveTo(vx-s*0.72,vy-s*0.2);
            ctx.lineTo(vx,vy-s*0.72);
            ctx.lineTo(vx+s*0.72,vy-s*0.2);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle=strokeColor;
            ctx.lineWidth=1.5;
            ctx.stroke();
            ctx.strokeStyle='rgba(80,40,10,0.2)';
            ctx.lineWidth=0.5;
            for(let i=1;i<4;i++){
                const t=i/4,
                lx=vx-s*0.72+t*s*0.72,
                rx=vx+s*0.72-t*s*0.72,
                ly=vy-s*0.2+t*(vy-s*0.72-(vy-s*0.2));
                ctx.beginPath();
                ctx.moveTo(lx,ly);
                ctx.lineTo(rx,ly);
                ctx.stroke();
            }
            ctx.fillStyle=strokeColor;
            const dw=s*0.22,dh=s*0.32;
            ctx.beginPath();
            ctx.roundRect(vx-dw/2,vy+s*0.05,dw,dh,1);
            ctx.fill();ctx.fillStyle='#FFD700';
            ctx.beginPath();
            ctx.roundRect(vx-s*0.35,vy-s*0.05,s*0.2,s*0.15,1);
            ctx.fill();
        }else{
            const s=hexSize*0.4;
            ctx.fillStyle='rgba(0,0,0,0.25)';
            ctx.beginPath();
            ctx.ellipse(vx+2,vy+s*0.65,s*0.9,s*0.15,0,0,Math.PI*2);
            ctx.fill();
            const wallColor = playerColor ? playerColor.secondary : '#8B9DC3';
            const roofColor = playerColor ? playerColor.primary : '#7B8DB3';
            const strokeColor = playerColor ? playerColor.dark : '#5A6E8E';
            ctx.fillStyle=wallColor;
            ctx.beginPath();
            ctx.roundRect(vx-s*0.6,vy-s*0.25,s*1.2,s*0.7,2);
            ctx.fill();
            ctx.strokeStyle=strokeColor;
            ctx.lineWidth=1.5;
            ctx.beginPath();
            ctx.roundRect(vx-s*0.6,vy-s*0.25,s*1.2,s*0.7,2);
            ctx.stroke();
            ctx.strokeStyle='rgba(70,90,120,0.2)';
            ctx.lineWidth=0.5;
            for(let r=1;r<=3;r++){
                const ry=vy-s*0.25+r*(s*0.7/4);
                ctx.beginPath();
                ctx.moveTo(vx-s*0.58,ry);
                ctx.lineTo(vx+s*0.58,ry);
                ctx.stroke();
            }
            ctx.fillStyle=roofColor;
            ctx.beginPath();
            ctx.moveTo(vx-s*0.32,vy-s*0.25);
            ctx.lineTo(vx-s*0.38,vy-s*0.8);
            ctx.lineTo(vx+s*0.38,vy-s*0.8);
            ctx.lineTo(vx+s*0.32,vy-s*0.25);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle=strokeColor;
            ctx.lineWidth=1.5;
            ctx.stroke();
            for(let i=-1;i<=1;i+=1){
                const cx=vx+i*s*0.16;
                ctx.fillStyle=playerColor ? playerColor.dark : '#6B7DA3';
                ctx.fillRect(cx-s*0.06,vy-s*0.85,s*0.12,s*0.1);
                ctx.strokeStyle=strokeColor;
                ctx.lineWidth=1;
                ctx.strokeRect(cx-s*0.06,vy-s*0.85,s*0.12,s*0.1);
            }
            ctx.fillStyle='#FFD700';
            const ww=s*0.12,wh=s*0.14;
            for(let i=-1;i<=1;i++){
                ctx.fillRect(vx+i*s*0.24-ww/2,vy-s*0.55,ww,wh);
                ctx.strokeStyle='#8B6914';
                ctx.lineWidth=0.5;
                ctx.strokeRect(vx+i*s*0.24-ww/2,vy-s*0.55,ww,wh);
            }
            ctx.fillStyle=playerColor ? playerColor.dark : '#4A3A1A';
            ctx.beginPath();
            ctx.roundRect(vx-s*0.14,vy+s*0.05,s*0.28,s*0.4,2);
            ctx.fill();
            ctx.strokeStyle=strokeColor;
            ctx.lineWidth=1;
            ctx.beginPath();
            ctx.roundRect(vx-s*0.14,vy+s*0.05,s*0.28,s*0.4,2);
            ctx.stroke();
        }
    }
    for(const h of all){
        const p=hexToPixel(h,hexSize);
        drawHexPath(ctx,p.x+ox,p.y+oy,hexSize);
        ctx.strokeStyle='rgba(255,255,255,0.04)';
        ctx.lineWidth=1;
        ctx.stroke();
    }
    // Draw robber on the hex where it's placed (if not on desert)
    // Uses the SAME token style as the desert tile (rounded corners, same size)
    if (gameState.robber.hexKey) {
        const robberHexParts = gameState.robber.hexKey.split(',').map(Number);
        const robberHex = { q: robberHexParts[0], r: robberHexParts[1], s: robberHexParts[2] };
        const rp = hexToPixel(robberHex, hexSize);
        const rcx = rp.x + ox, rcy = rp.y + oy;
        const robberRes = mapData.resources.get(gameState.robber.hexKey);
        if (robberRes !== 'desert') {
            // Спрайт-фішка розбійника (нові текстури); старий канвас-токен — fallback
            if (drawRobberMarker(ctx, rcx, rcy, hexSize)) { }
            else {
            // Same size as desert tile token
            const rs=hexSize*0.3,hw=rs*1.35,hh=rs*0.95,rr=hexSize*0.07;
            // Rounded rectangle (same as desert tile)
            ctx.beginPath();
            ctx.moveTo(rcx-hw+rr,rcy-hh);
            ctx.lineTo(rcx+hw-rr,rcy-hh);
            ctx.quadraticCurveTo(rcx+hw,rcy-hh,rcx+hw,rcy-hh+rr);
            ctx.lineTo(rcx+hw,rcy+hh-rr);
            ctx.quadraticCurveTo(rcx+hw,rcy+hh,rcx+hw-rr,rcy+hh);
            ctx.lineTo(rcx-hw+rr,rcy+hh);
            ctx.quadraticCurveTo(rcx-hw,rcy+hh,rcx-hw,rcy+hh-rr);
            ctx.lineTo(rcx-hw,rcy-hh+rr);
            ctx.quadraticCurveTo(rcx-hw,rcy-hh,rcx-hw+rr,rcy-hh);
            ctx.closePath();
            // Колір розбійника: ТОЧНИЙ колір гравця з палітри (див. коментар вище)
            let robberColor = '#8b5cf6';
            let robberBorderColor = '#6d28d9';
            if (gameState.robber.color) {
                if (PLAYER_COLORS[gameState.robber.color]) {
                    const rpc = getPlayerColor(gameState.robber.color);
                    robberColor = rpc.primary;
                    robberBorderColor = rpc.dark;
                } else {
                    robberColor = gameState.robber.color;
                    robberBorderColor = gameState.robber.color;
                }
            }
            ctx.fillStyle=robberColor;
            ctx.fill();
            ctx.strokeStyle=robberBorderColor;
            ctx.lineWidth=2;
            ctx.stroke();
            // Robber figure (same as desert tile)
            const s=hexSize*0.38,scx=rcx,scy=rcy+2;
            ctx.fillStyle='#1a1a1a';
            ctx.beginPath();
            ctx.ellipse(scx-s*0.05,scy+s*0.08,s*0.25,s*0.14,0,0,Math.PI*2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(scx+s*0.1,scy-s*0.05);
            ctx.lineTo(scx+s*0.35,scy-s*0.1);
            ctx.lineTo(scx+s*0.4,scy-s*0.32);
            ctx.lineTo(scx+s*0.22,scy-s*0.38);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle='#0a0a0a';
            ctx.beginPath();
            ctx.arc(scx-s*0.02,scy-s*0.2,s*0.18,0,Math.PI*2);
            ctx.fill();
            ctx.fillStyle='#444';
            ctx.beginPath();
            ctx.arc(scx,scy-s*0.4,s*0.1,0,Math.PI*2);
            ctx.fill();
            ctx.strokeStyle='#777';
            ctx.lineWidth=1.5;
            ctx.beginPath();
            ctx.moveTo(scx+s*0.3,scy-s*0.2);
            ctx.lineTo(scx+s*0.6,scy-s*0.7);
            ctx.stroke();
            ctx.fillStyle='#aaa';
            ctx.beginPath();
            ctx.moveTo(scx+s*0.6,scy-s*0.75);
            ctx.lineTo(scx+s*0.54,scy-s*0.62);
            ctx.lineTo(scx+s*0.66,scy-s*0.62);
            ctx.closePath();
            ctx.fill();
            } // кінець fallback (старий канвас-токен)
        }
    }
    cacheCanvas(ctx);
}
