function generateHexRing(r) { 
    if (r===0) return [{q:0,r:0,s:0}]; 
    const h = [], 
    dirs = [{q:0,r:-1,s:1},
            {q:-1,r:0,s:1},
            {q:-1,r:1,s:0},
            {q:0,r:1,s:-1},
            {q:1,r:0,s:-1},
            {q:1,r:-1,s:0}]; 
    let c = {q:r,r:0,s:-r}; 
    for (let d=0;d<6;d++) 
    for (let s=0;s<r;s++) { 
        h.push({q:c.q,r:c.r,s:c.s}); 
        c = hexAdd(c, dirs[d]); 
    } 
    return h; 
}
;
function generateResources(hexPositions) {
    let pool = []; 
    RESOURCE_TYPES.forEach((t,i) => { 
        for (let j=0;j<RESOURCE_DISTRIBUTION[i];j++) 
        pool.push(t); 
    }
);
    const hl = [...hexPositions], ps = new Set(hl.map(hexKey));
    hl.sort((a,b) => hexNeighbors(b).filter(n => ps.has(hexKey(n))).length - hexNeighbors(a).filter(n => ps.has(hexKey(n))).length);
    for (let at=0;at<2000;at++) { 
        const as = new Map(), rm = shuffleArray([...pool]); 
        let ok = true;
        for (let i=0;i<hl.length;i++) { 
            const h = hl[i], u = hexNeighbors(h).map(hexKey).map(k => as.get(k)).filter(t => t); 
            let pl = false; 
            for (let r=0;r<rm.length;r++) { 
                if (rm[r]===null) continue; 
                if (!u.includes(rm[r])) { 
                    as.set(hexKey(h), rm[r]); 
                    rm[r]=null; pl=true; 
                    break; 
                } 
            } 
            if (!pl) { 
                ok=false; 
                break;
            } 
        }
        if (ok) return as; 
        shuffleArray(pool);
    }
    const fb = new Map(), fbp = shuffleArray([...pool]); 
    hl.forEach((h,i) => fb.set(hexKey(h), fbp[i])); 
    return fb;
}
;
function generateNumbers(hexPositions, resourceMap) {
    const np = [2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12], hl = [...hexPositions], ps = new Set(hl.map(hexKey));
    hl.sort((a,b) => hexNeighbors(b).filter(n => ps.has(hexKey(n))).length - hexNeighbors(a).filter(n => ps.has(hexKey(n))).length);
    for (let at=0;at<4000;at++) { 
        const as = new Map(), uc = {}, rm = shuffleArray([...np]); 
        let ok = true;
        for (let i=0;i<hl.length;i++) { 
            const h = hl[i], k = hexKey(h), rt = resourceMap.get(k), un = hexNeighbors(h).map(hexKey).map(x => as.get(x)).filter(n => n!==undefined); 
            let pl = false; 
            for (let r=0;r<rm.length;r++) { 
                if (rm[r]===null) continue; 
                const n = rm[r]; 
                if (un.includes(n)) continue; 
                const co = n+':'+rt; 
                if (uc[co]) continue; 
                as.set(k,n); 
                uc[co]=true; 
                rm[r]=null; 
                pl=true; 
                break; 
            } 
            if (!pl) { 
                ok=false; 
                break; 
            } 
        }
        if (ok) return as;
    }
    const fb = new Map(), fbn = shuffleArray([...np]); 
    hl.forEach((h,i) => fb.set(hexKey(h), fbn[i])); 
    return fb;
}
;
function generateOcean(radius, landHexes) {
    const hexes = generateHexRing(radius), ls = new Set(landHexes.map(hexKey));
    function getLE(h) { 
        const n = hexNeighbors(h), e = []; 
        for (let i=0;i<6;i++) if (ls.has(hexKey(n[i]))) e.push((6-i)%6); 
        return e; 
    }
    function getPC(le) { 
        const t = []; 
        for (let c=0;c<6;c++) { 
            const e1=(c-1+6)%6,e2=c; 
            t[c]=le.includes(e1)||le.includes(e2); 
        } 
        for (let c=0;c<6;c++) { 
            const c2=(c+1)%6; 
            if (t[c]&&t[c2]) return [c,c2];
        } 
        return null; 
    }
    const off = Math.floor(Math.random()*hexes.length), ord = hexes.map((_,i) => hexes[(i+off)%hexes.length]);
    const tp = Math.ceil(ord.length/2), sr = shuffleArray(['wood','brick','geese','water','stone']); 
    let si=0,pc=0; 
    const m = new Map();
    for (let i=0;i<ord.length;i++) { 
        const h = ord[i], k = hexKey(h); 
        if (i%2===0) { 
            const le = getLE(h), pcor = getPC(le); 
            if (!pcor) { 
                m.set(k,{type:'ocean',resource:null,landEdges:[],portCorners:null}); 
                continue; 
            } 
            let t = (pc%2===0)?'port3':'port2'; 
            if (pc===tp-1) t='port2'; 
            const r = (t==='port2')?sr[si++%sr.length]:null; 
            m.set(k,{type:t,resource:r,landEdges:le,portCorners:pcor}); 
            pc++; 
        } else m.set(k,{type:'ocean',resource:null,landEdges:[],portCorners:null}); 
    }
    return m;
}
;
function generateMap() { 
    const c={q:0,r:0,s:0}, r1=generateHexRing(1), r2=generateHexRing(2), r3=generateHexRing(3), lh=[...r1,...r2], r=generateResources(lh); 
    r.set(hexKey(c),'desert'); 
    const n=generateNumbers(lh,r), o=generateOcean(3,lh); 
    return {center:c,ring1:r1,ring2:r2,ring3:r3,resources:r,numbers:n,ocean:o}; 
}
