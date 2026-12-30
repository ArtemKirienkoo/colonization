function hexAdd(a,b) { 
    return { q:a.q+b.q, 
        r:a.r+b.r, 
        s:a.s+b.s }; 
}
;
function hexNeighbors(hex) { 
    const d = [{q:1,r:0,s:-1},
        {q:1,r:-1,s:0},
        {q:0,r:-1,s:1},
        {q:-1,r:0,s:1},
        {q:-1,r:1,s:0},
        {q:0,r:1,s:-1}]; 
    return d.map(x => hexAdd(hex, x)); 
}
;
function hexToPixel(hex, s) { 
    return { x: s * (Math.sqrt(3)*hex.q + Math.sqrt(3)/2*hex.r), 
            y: s * (3/2*hex.r) 
    }; 
}
;
function hexCorners(cx, cy, s) { 
    const c = []; 
    for (let i = 0; i < 6; i++) { 
        const a = Math.PI/180*(60*i-30); 
        c.push({ x: cx + s*Math.cos(a), 
            y: cy + s*Math.sin(a) });
    } 
    return c; 
}
;
function hexKey(h) { 
    return h.q+','+h.r+','+h.s; 
}
;
function edgeKey(hex, ei) { 
    const dir = (6-ei)%6, 
    h2 = hexNeighbors(hex)[dir],
    k1 = hexKey(hex), 
    k2 = hexKey(h2); 
    return k1<k2 ? k1+'|'+k2 : k2+'|'+k1; 
}
;
function vertexKey(hex, vi) { 
    const p = hexToPixel(hex,1), 
    c = hexCorners(p.x,p.y,1)[vi]; 
    return Math.round(c.x*1000)+','+Math.round(c.y*1000); 
}
;
function computeEdgesAndVertices(hexPositions, hexSize) {
    const edges = new Map(), vertices = new Map(), hexSet = new Map();
    hexPositions.forEach(h => hexSet.set(hexKey(h), h));
    for (const hex of hexPositions) {
        const p = hexToPixel(hex, hexSize), cx = p.x, cy = p.y, corners = hexCorners(cx, cy, hexSize);
        for (let i = 0; i < 6; i++) {
            const vk = vertexKey(hex, i);
            if (!vertices.has(vk)) vertices.set(vk, { hexes: [], pos: corners[i] });
            const vd = vertices.get(vk);
            if (!vd.hexes.some(h => hexKey(h) === hexKey(hex))) vd.hexes.push(hex);
            const dir = (6-i)%6, n = hexNeighbors(hex)[dir];
            if (hexSet.has(hexKey(n))) {
                const ek = edgeKey(hex, i);
                if (!edges.has(ek)) edges.set(ek, { hex1:hex, hex2:n, cx:(corners[i].x+corners[(i+1)%6].x)/2, cy:(corners[i].y+corners[(i+1)%6].y)/2, va:corners[i], vb:corners[(i+1)%6] });
            }
        }
    }
    return { edges, vertices };
}
;
function shuffleArray(arr) { 
    for (let i = arr.length-1; i > 0; i--) { 
        const j = Math.floor(Math.random()*(i+1)); 
        [arr[i],arr[j]] = [arr[j],arr[i]]; 
    } 
    return arr; 
}
