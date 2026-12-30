function drawHexPath(ctx,cx,cy,s) { 
    const c=hexCorners(cx,cy,s); 
    ctx.beginPath(); 
    ctx.moveTo(c[0].x,c[0].y); 
    for(let i=1;i<6;i++) ctx.lineTo(c[i].x,c[i].y); 
    ctx.closePath(); 
}
;
function drawTexture(ctx,cx,cy,s,t) {
    // Маппінг типу ресурсу на індекс текстури: wood=0, brick=1, geese=2, water=3, stone=4, desert=5
    const texIndex = { wood:0, brick:1, geese:2, water:3, stone:4, desert:5 };
    const idx = texIndex[t];
    const img = (idx != null) ? hexTextures[idx] : null;
    ctx.save();
    ctx.beginPath();
    const c=hexCorners(cx,cy,s);
    ctx.moveTo(c[0].x,c[0].y);
    for(let i=1;i<6;i++) ctx.lineTo(c[i].x,c[i].y);
    ctx.closePath();
    ctx.clip();
    if (img && img.complete && img.naturalWidth > 0) {
        // Текстуру малюємо «cover»: заповнює весь гекс БЕЗ сплющування,
        // надлишок обрізається по контуру гекса. globalAlpha=1 — без просічування (нема кольорової обводки).
        const bbox = hexBoundingBox(cx, cy, s);
        const scale = Math.max(bbox.w / img.naturalWidth, bbox.h / img.naturalHeight);
        const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
        ctx.globalAlpha = 1;
        ctx.drawImage(img, cx - dw/2, cy - dh/2, dw, dh);
    } else {
        // Fallback — процедурне забарвлення, якщо текстура не завантажилась
        ctx.globalAlpha = 1;
        const fallback = { wood:'#1a5c28', brick:'#a04a20', geese:'#4a8a2a', water:'#2a6d9e', stone:'#5a5c60', desert:'#c4a96a' };
        ctx.fillStyle = fallback[t] || '#333';
        ctx.fillRect(cx-s, cy-s, s*2, s*2);
    }
    ctx.restore();
}
;
function hexBoundingBox(cx, cy, s) {
    // Шестикутник з кутами: радіус s від центру
    // Ширина = 2*s, висота = sqrt(3)*s (плоскі верх/низ) або навпаки
    // Використовемо hexCorners для точних меж
    const corners = hexCorners(cx, cy, s);
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for (const p of corners) { if(p.x<minX)minX=p.x; if(p.x>maxX)maxX=p.x; if(p.y<minY)minY=p.y; if(p.y>maxY)maxY=p.y; }
    return { x:minX, y:minY, w:maxX-minX, h:maxY-minY };
}
;
function drawOcean(ctx,cx,cy,s) {
    ctx.save();
    drawHexPath(ctx,cx,cy,s);
    ctx.clip();
    if (oceanTexture && oceanTexture.complete && oceanTexture.naturalWidth > 0) {
        const bbox = hexBoundingBox(cx, cy, s);
        ctx.drawImage(oceanTexture, bbox.x, bbox.y, bbox.w, bbox.h);
    } else {
        // Fallback — стара плоска заливка, якщо текстура не завантажилась
        ctx.fillStyle = '#152a40';
        ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
    }
    ctx.restore();
}
;
function markPortCorners(ctx,cx,cy,hs,pc,pc2){
    const c=hexCorners(cx,cy,hs),r=hs*0.12;
    if(!pc)return;
    for(const ci of pc){
        ctx.beginPath();
        ctx.arc(c[ci].x,c[ci].y,r,0,Math.PI*2);
        ctx.fillStyle=pc2;
        ctx.fill();
        ctx.strokeStyle='rgba(0,0,0,0.5)';
        ctx.lineWidth=1.5;
        ctx.stroke();
    }
}
