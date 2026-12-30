let cachedCanvasData = null;
;
let hoverCacheCtx = null;
;
function ensureHoverCacheCtx() {
    if (!cachedCanvasData) {
        cachedCanvasData = document.createElement('canvas');
        hoverCacheCtx = cachedCanvasData.getContext('2d');
    }
    if (cachedCanvasData.width !== canvas.width || cachedCanvasData.height !== canvas.height) {
        cachedCanvasData.width = canvas.width;
        cachedCanvasData.height = canvas.height;
    }
    return hoverCacheCtx;
}
;
function cacheCanvas(ctx) {
    try {
        const src = ctx.canvas || canvas;
        const c = ensureHoverCacheCtx();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, src.width, src.height);
        c.drawImage(src, 0, 0);
    } catch (e) {
        // drawImage не має кидати винятків; на всяк випадок — тихо пропускаємо,
        // карта і так перемалюється з нуля в clearHoverAndRedraw.
        cachedCanvasData = null;
    }
}
;
function drawHoverOnly(ctx, ox, oy, hs) {
    const m = buildMode!=='none'?buildMode:(gameState.roadBuildingMode>0?'road':'none');
    if (m === 'none' && !robberMode) return;
    
    // Robber hover highlight - highlight entire hex with yellow
    if (robberMode && hoverRobberHex) {
        const h = hoverRobberHex;
        const p = hexToPixel(h, hs);
        const cx = p.x + ox, cy = p.y + oy;
        
        // Draw highlight over entire hex (like road highlight)
        ctx.save();
        drawHexPath(ctx, cx, cy, hs);
        ctx.fillStyle = 'rgba(241, 196, 15, 0.4)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(241, 196, 15, 0.9)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
        return;
    }
    
    if (m === 'none') return;
    if (m === 'road' && hoverEdge) {
        const e = edgeGeom.edges.get(hoverEdge);
        if (!e) return;
        const ax = e.va.x + ox, ay = e.va.y + oy, bx = e.vb.x + ox, by = e.vb.y + oy;
        ctx.lineCap = 'round';
        ctx.lineWidth = hs * 0.22;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = 'rgba(241,196,15,0.6)';
        ctx.stroke();
    }
    if ((m === 'settlement' || m === 'city') && hoverVertex) {
        const v = vertexGeom.get(hoverVertex);
        if (!v) return;
        const px = v.pos.x + ox, py = v.pos.y + oy, r = hs * 0.22;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(241,196,15,0.4)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(241,196,15,0.7)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}
;
function clearHoverAndRedraw(ctx, ox, oy, hs) {
    const inInteractiveMode = buildMode !== 'none' || gameState.roadBuildingMode > 0 || robberMode;
    // У режимах будівництва/розбійника — завжди перемальовуємо карту з нуля,
    // щоб дерев'яна текстура точно була на місці (кеш міг зберегтися до її завантаження)
    if (inInteractiveMode && mapData) {
        renderMap(mapData, canvas, mapHexSize);
    } else if (cachedCanvasData && cachedCanvasData.width === canvas.width && cachedCanvasData.height === canvas.height) {
        // Відновлюємо зі знімка (offscreen-канвас). Трансформацію скидаємо,
        // щоб drawImage наклав знімок 1:1 у піксельних координатах.
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.drawImage(cachedCanvasData, 0, 0);
        ctx.restore();
    } else if (mapData) {
        renderMap(mapData, canvas, mapHexSize);
    }
    drawHoverOnly(ctx, ox, oy, hs);
}
