'use strict';

// Експертний ШІ-опонент для серверної кімнати.
// Працює з АВТОРИТЕТНИМ станом room (той самий, що й для socket-хендлерів)
// і повертає дескриптор { event, payload } для тих самих подій, які шле клієнт.
// Жодних власних правил: легальність перевіряється тими самими функціями сервера.

const {
    canPlaceSettlementServer,
    isEdgeConnectedServer,
    isVertexConnectedServer,
    computeLongestRoadServer
} = require('../game/game-rules');
const { getBestTradeRatioServer } = require('../game/trading');

const RESOURCES = ['wood', 'brick', 'geese', 'water', 'stone'];
const PIP = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const COST = {
    road: { wood: 1, brick: 1 },
    settlement: { wood: 1, brick: 1, geese: 1, water: 1 },
    city: { stone: 3, water: 2 },
    dev: { stone: 1, geese: 1, water: 1 }
};

function keyOfHex(h) {
    if (!h) return null;
    if (typeof h === 'string') return h;
    return `${h.q},${h.r},${h.s}`;
}

function roundedPos(p) {
    return p ? `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}` : null;
}

function buildCoordToVertexKey(room) {
    const map = new Map();
    const vertices = room.topology && room.topology.vertices;
    if (!vertices) return map;
    for (const [key, v] of vertices) {
        if (v && v.pos) map.set(roundedPos(v.pos), key);
    }
    return map;
}

// Вершини-кути портів: vertexKey -> { ratio:2|3, resource?:string }
function buildPortMap(room, coordToKey) {
    const ports = new Map();
    const ocean = room.gameState && room.gameState.ocean;
    if (!ocean || !room.topology) return ports;
    const center = (q, r) => ({ x: Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r, y: 1.5 * r });
    for (const [hexKey, port] of Object.entries(ocean)) {
        if (!port || (port.type !== 'port3' && port.type !== 'port2')) continue;
        const [q, r] = hexKey.split(',').map(Number);
        if (![q, r].every(Number.isFinite) || !Array.isArray(port.portCorners)) continue;
        const c = center(q, r);
        for (const ci of port.portCorners) {
            if (!Number.isInteger(ci) || ci < 0 || ci > 5) continue;
            const ang = Math.PI / 180 * (60 * ci - 30);
            const pos = { x: c.x + Math.cos(ang), y: c.y + Math.sin(ang) };
            const vk = coordToKey.get(roundedPos(pos));
            if (vk) ports.set(vk, { ratio: port.type === 'port2' ? 2 : 3, resource: port.resource || null });
        }
    }
    return ports;
}

function getResources(room, playerId) {
    if (!room.playerResources) room.playerResources = new Map();
    let res = room.playerResources.get(playerId);
    if (!res) {
        res = { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
        room.playerResources.set(playerId, res);
    }
    return res;
}

function canAfford(res, cost) {
    return Object.entries(cost).every(([r, n]) => (res[r] || 0) >= n);
}

function pay(res, cost) {
    for (const [r, n] of Object.entries(cost)) res[r] = Math.max(0, (res[r] || 0) - n);
}

function vertexProduction(room, vertex) {
    const numbers = room.gameState?.numbers || {};
    const resources = room.gameState?.resources || {};
    const robber = room.robber?.hexKey;
    let total = 0;
    const kinds = new Set();
    let scarce = 0;
    for (const h of (vertex.hexes || [])) {
        const hk = keyOfHex(h);
        if (!hk) continue;
        const r = resources[hk];
        if (!r || r === 'desert') continue;
        if (robber && hk === robber) continue;
        const w = PIP[numbers[hk]] || 0;
        total += w;
        kinds.add(r);
        if (w >= 4) scarce++;
    }
    return { total, diversity: kinds.size, scarce };
}

// Потенціал вершини для майбутнього поселення (без перевірки власності)
function sitePotential(room, vertex, portMap) {
    if (!vertex) return -Infinity;
    const prod = vertexProduction(room, vertex);
    const port = portMap.get(vertex.__key);
    const portBonus = port ? (port.ratio === 2 ? 3.2 : 1.8) : 0;
    return prod.total * 1.0 + prod.diversity * 1.3 + prod.scarce * 0.9 + portBonus;
}

// Вага дефіцитності ресурсу на конкретній мапі (мало гексів -> вища цінність).
function scarcityWeights(room) {
    const counts = {};
    const res = room.gameState?.resources || {};
    for (const r of Object.values(res)) {
        if (!r || r === 'desert') continue;
        counts[r] = (counts[r] || 0) + 1;
    }
    const w = {};
    for (const k of RESOURCES) w[k] = Math.max(0.85, Math.min(2.3, 5 / Math.max(1, counts[k] || 1)));
    return w;
}

function weightedYield(room, vertex, weights) {
    const numbers = room.gameState?.numbers || {};
    const resources = room.gameState?.resources || {};
    const robber = room.robber?.hexKey;
    let y = 0;
    for (const h of (vertex.hexes || [])) {
        const hk = keyOfHex(h);
        if (!hk) continue;
        const r = resources[hk];
        if (!r || r === 'desert' || (robber && hk === robber)) continue;
        y += (PIP[numbers[hk]] || 0) * (weights[r] || 1);
    }
    return y;
}

function countFreeAdjacentEdges(room, vertexKey) {
    const vertex = room.topology.vertices.get(vertexKey);
    if (!vertex) return 0;
    const target = roundedPos(vertex.pos);
    let n = 0;
    for (const [edgeKey, edge] of room.topology.edges) {
        if (room.buildings.has(edgeKey)) continue;
        const touches = [edge.va, edge.vb].some(p => roundedPos(p) === target);
        if (touches) n++;
    }
    return n;
}

function scoreSettlement(room, key, portMap) {
    const v = room.topology.vertices.get(key);
    if (!v) return -Infinity;
    const prod = vertexProduction(room, v);
    const weights = scarcityWeights(room);
    const wYield = weightedYield(room, v, weights);
    const freeEdges = countFreeAdjacentEdges(room, key);
    const scarcityBonus = prod.scarce * 0.8;
    return 3.0 /* VP */ + wYield * 1.05 + prod.diversity * 1.25 + scarcityBonus +
        (portMap.has(key) ? (portMap.get(key).ratio === 2 ? 2.6 : 1.4) : 0) +
        freeEdges * 0.35;
}

function edgeEndpointKeys(room, edge, coordToKey) {
    return [roundedPos(edge.va), roundedPos(edge.vb)].map(p => coordToKey.get(p)).filter(Boolean);
}

// Чи придатна вершина для майбутнього поселення бота (не зайнята,
// дотримано правила відстані ≥2 ребра від інших будівель).
function isViableSite(room, vertexKey, botId) {
    const v = room.topology.vertices.get(vertexKey);
    if (!v) return false;
    if (room.buildings.has(vertexKey)) return false;
    const target = roundedPos(v.pos);
    for (const [ek, e] of room.topology.edges) {
        const ends = [roundedPos(e.va), roundedPos(e.vb)];
        if (!ends.includes(target)) continue;
        const other = ends[0] === target ? ends[1] : ends[0];
        const b = room.buildings.get(other);
        if (b && (b.type === 'settlement' || b.type === 'city')) return false;
    }
    return roadFreedomAtVertex(room, vertexKey, botId) > 0;
}

// Чи приєднана вершина до дорожньої мережі бота
function isConnectedToMyRoads(room, vertexKey, botId) {
    const v = room.topology.vertices.get(vertexKey);
    if (!v) return false;
    const b = room.buildings.get(vertexKey);
    if (b && b.playerId === botId) return true;
    const target = roundedPos(v.pos);
    for (const [ek, e] of room.topology.edges) {
        const ends = [roundedPos(e.va), roundedPos(e.vb)];
        if (!ends.includes(target)) continue;
        const road = room.buildings.get(ek);
        if (road && road.type === 'road' && road.playerId === botId) return true;
    }
    return false;
}

function scoreRoad(room, edgeKey, edge, coordToKey, portMap) {
    const botId = room.__botId;
    const ends = edgeEndpointKeys(room, edge, coordToKey);
    const weights = scarcityWeights(room);
    let best = 0;
    for (const vk of ends) {
        const v = room.topology.vertices.get(vk);
        if (!v || room.buildings.has(vk)) continue;
        // Цінна лише вершина-фронтір, яку ця дорога ВПЕРШЕ підключає до мережі
        if (isConnectedToMyRoads(room, vk, botId)) continue;
        if (!isViableSite(room, vk, botId)) continue;
        const prod = vertexProduction(room, v);
        const wYield = weightedYield(room, v, weights);
        const port = portMap.get(vk);
        const portBonus = port ? (port.ratio === 2 ? 6 : 3) : 0;
        const freedom = Math.min(roadFreedomAtVertex(room, vk, botId), 3);
        best = Math.max(best, wYield * 0.6 + prod.diversity * 1.5 + portBonus + freedom * 1.2);
    }
    // Бонус за найдовшу дорогу, коли вже реально претендуємо на медаль
    let roadLen = 0;
    try { roadLen = computeLongestRoadServer(room, botId) || 0; } catch (_) {}
    const medalBonus = roadLen >= 5 ? Math.min(roadLen, 12) * 0.5 : 0;
    return best + medalBonus;
}

function listLegalSettlements(room, botId, requireRoad) {
    const out = [];
    for (const key of room.topology.vertices.keys()) {
        if (!canPlaceSettlementServer(key, botId, room)) continue;
        if (requireRoad && !isVertexConnectedServer(key, botId, room)) continue;
        out.push(key);
    }
    return out;
}

function listLegalRoads(room, botId) {
    const out = [];
    for (const key of room.topology.edges.keys()) {
        if (room.buildings.has(key)) continue;
        if (!isEdgeConnectedServer(key, botId, room)) continue;
        out.push(key);
    }
    return out;
}

// Скільки ребер, інцидентних вершині, НЕ блокуються дорогами суперника
// (кастомне правило isEdgeConnected забороняє дорогу поруч із чужою дорогою).
function roadFreedomAtVertex(room, vertexKey, botId) {
    const v = room.topology.vertices.get(vertexKey);
    if (!v) return 0;
    const target = roundedPos(v.pos);
    const opponentRoadEnds = new Set();
    for (const [ek, b] of room.buildings) {
        if (b.type !== 'road' || b.playerId === botId) continue;
        const e = room.topology.edges.get(ek);
        if (!e) continue;
        opponentRoadEnds.add(roundedPos(e.va));
        opponentRoadEnds.add(roundedPos(e.vb));
    }
    let freedom = 0;
    for (const [ek, e] of room.topology.edges) {
        if (room.buildings.has(ek)) continue;
        const ends = [roundedPos(e.va), roundedPos(e.vb)];
        if (!ends.includes(target)) continue;
        const blocked = ends.some(p => opponentRoadEnds.has(p));
        if (!blocked) freedom++;
    }
    return freedom;
}

function bestCityVertex(room, botId) {
    let best = null, bestScore = -Infinity;
    for (const [key, b] of room.buildings) {
        if (b.playerId !== botId || b.type !== 'settlement') continue;
        const v = room.topology.vertices.get(key);
        const y = v ? vertexProduction(room, v).total : 0;
        const score = 4 + y * 2.2; // місто подвоює видобуток
        if (score > bestScore) { bestScore = score; best = key; }
    }
    return best;
}

function chooseRobberHex(room, botId, knightOnlyDesert) {
    const resources = room.gameState?.resources || {};
    const current = room.robber?.hexKey;
    const candidates = Object.keys(resources).filter(hk => hk !== current);
    // Сервер для «7» вимагає гекс із поселенням суперника; якщо таких немає —
    // дозволяє будь-який не-пустельний гекс (інакше бот застрягав на action-error).
    const touchesOpponent = hk => [...room.buildings.values()].some(b => {
        if (b.playerId === botId || (b.type !== 'settlement' && b.type !== 'city')) return false;
        const v = room.topology?.vertices?.get(b.vertexKey || b.key);
        return !!(v && (v.hexes || []).some(h => keyOfHex(h) === hk));
    });
    const anyOpponentHex = candidates.some(touchesOpponent);
    let best = null, bestScore = -Infinity;
    for (const hk of candidates) {
        const r = resources[hk];
        const isDesert = r === 'desert';
        if (knightOnlyDesert) { if (!isDesert) continue; }
        else if (isDesert) continue;
        if (!knightOnlyDesert && anyOpponentHex && !touchesOpponent(hk)) continue;
        let oppLoss = 0, ownLoss = 0;
        for (const [vk, b] of room.buildings) {
            if (b.type !== 'settlement' && b.type !== 'city') continue;
            const v = room.topology.vertices.get(vk);
            if (!v) continue;
            const touches = (v.hexes || []).some(h => keyOfHex(h) === hk);
            if (!touches) continue;
            const mult = b.type === 'city' ? 2 : 1;
            const w = (() => { const n = room.gameState.numbers?.[hk]; return PIP[n] || 0; })();
            if (b.playerId === botId) ownLoss += w * mult;
            else oppLoss += w * mult;
        }
        const score = oppLoss * 1.2 - ownLoss * 1.6 + Math.random() * 0.4;
        if (score > bestScore) { bestScore = score; best = hk; }
    }
    return best;
}

function opponentResourceTotals(room, botId) {
    const totals = { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
    for (const p of room.players || []) {
        if (p.id === botId) continue;
        const r = room.playerResources?.get(p.id);
        if (!r) continue;
        for (const k of RESOURCES) totals[k] += r[k] || 0;
    }
    return totals;
}

function bestTrade(room, botId, res, targetCost) {
    // Знаходимо ресурс, якого не вистачає для targetCost, і надлишок для обміну.
    for (const need of RESOURCES) {
        const deficit = (targetCost[need] || 0) - (res[need] || 0);
        if (deficit <= 0) continue;
        let bestGive = null, bestRatio = 99, bestSurplus = -1;
        for (const give of RESOURCES) {
            if (give === need) continue;
            const ratio = getBestTradeRatioServer(room, botId, give);
            const have = res[give] || 0;
            if (have < ratio) continue;
            // не віддаємо ресурс, який сам потрібен для цього ж плану
            if ((targetCost[give] || 0) > 0 && (res[give] || 0) < (targetCost[give] || 0) + ratio) continue;
            const surplus = have - (targetCost[give] || 0);
            if (surplus > bestSurplus || (surplus === bestSurplus && ratio < bestRatio)) {
                bestSurplus = surplus; bestRatio = ratio; bestGive = give;
            }
        }
        if (bestGive) return { from: bestGive, to: need, ratio: bestRatio };
    }
    return null;
}

function hasUnusedCard(room, botId, type) {
    const hand = room.devCardHands?.get(botId) || [];
    return hand.find(c => c && c.type === type && !c.used);
}

function countUnusedCards(room, botId) {
    return (room.devCardHands?.get(botId) || []).filter(c => c && !c.used).length;
}

function countCards(room, botId) {
    return (room.devCardHands?.get(botId) || []).length;
}

function canBuyUsefulDevCard(room, botId, res) {
    if (!canAfford(res, COST.dev) || !(room.devCardDeck?.length)) return false;

    // Не перетворювати кожен хід на покупку карт. Карта корисна лише після
    // того, як немає вигіднішого росту, і не більше двох невикористаних карт.
    if (countUnusedCards(room, botId) >= 2) return false;
    if (countCards(room, botId) >= 3) return false;

    const mySettlements = [...room.buildings.values()].filter(b =>
        b.playerId === botId && b.type === 'settlement'
    ).length;
    const myCities = [...room.buildings.values()].filter(b =>
        b.playerId === botId && b.type === 'city'
    ).length;

    // Місто або село завжди важливіші за карту розвитку.
    if (myCities < 4 && canAfford(res, COST.city)) return false;
    if ((mySettlements + myCities) < 5 && canAfford(res, COST.settlement)) return false;
    return true;
}

// Головна функція: повертає дію або null (чекати).
function decide(room, botId) {
    if (!room || room.status === 'game-over' || room.winnerId) return null;
    room.__botId = botId; // для допоміжних оцінок
    const phase = room.gamePhase;

    // ---- Початковий кидок кубиків для визначення порядку ----
    if (phase === 'dice-roll') {
        if (room.diceRolls?.has(botId)) return null;
        return { event: 'dice-roll', payload: { roomCode: room.code, playerId: botId } };
    }

    // ---- Початкове будівництво: 1 село + 2 дороги ----
    if (phase === 'initial-build') {
        const cur = room.initialBuildOrder?.[room.currentInitialBuildIndex]?.playerId;
        if (cur !== botId) return null;
        const prog = room.initialBuildProgress?.get(botId) || { settlements: 0, roads: 0 };
        const coordToKey = buildCoordToVertexKey(room);
        const portMap = buildPortMap(room, coordToKey);

        if ((prog.settlements || 0) < 1) {
            const sites = listLegalSettlements(room, botId, false);
            let best = null, bs = -Infinity;
            let fallback = null, fs = -Infinity;
            for (const k of sites) {
                const s = scoreSettlement(room, k, portMap);
                const freedom = roadFreedomAtVertex(room, k, botId);
                if (freedom > 0 && s > bs) { bs = s; best = k; }
                if (s > fs) { fs = s; fallback = k; }
            }
            // Якщо всі найкращі сайти заблоковані чужими дорогами — беремо найкращий загалом.
            if (!best) best = fallback;
            if (best) return { event: 'sync-build', payload: { roomCode: room.code, type: 'settlement', data: { vertexKey: best } } };
        }
        if ((prog.roads || 0) < 2) {
            let roads = listLegalRoads(room, botId);
            // Надійний фолбек для першої дороги: ребра, що торкаються поселення бота.
            if (!roads.length) {
                const mySettlements = [...room.buildings.entries()]
                    .filter(([, b]) => b.playerId === botId && (b.type === 'settlement' || b.type === 'city'))
                    .map(([k]) => k);
                const incident = new Set();
                for (const sk of mySettlements) {
                    const sv = room.topology.vertices.get(sk);
                    if (!sv) continue;
                    const target = roundedPos(sv.pos);
                    for (const [ek, e] of room.topology.edges) {
                        if (room.buildings.has(ek)) continue;
                        if ([e.va, e.vb].some(p => roundedPos(p) === target)) incident.add(ek);
                    }
                }
                roads = [...incident];
            }
            let best = null, bs = -Infinity;
            for (const k of roads) { const e = room.topology.edges.get(k); const s = scoreRoad(room, k, e, coordToKey, portMap); if (s > bs) { bs = s; best = k; } }
            if (best) return { event: 'sync-build', payload: { roomCode: room.code, type: 'road', data: { edgeKey: best } } };
        }
        if ((prog.settlements || 0) >= 1 && (prog.roads || 0) >= 2) {
            return { event: 'initial-build-end-turn', payload: { roomCode: room.code, playerId: botId } };
        }
        // Немає жодної легальної дії (село/дорога) — передаємо хід, щоб фаза
        // не застопилася на null.
        return { event: 'initial-build-end-turn', payload: { roomCode: room.code, playerId: botId } };
    }

    // ---- Регулярний хід ----
    if (phase !== 'regular-turn') return null;
    const currentId = room.turnOrder?.[room.currentTurnIndex];
    if (currentId !== botId) return null;

    const res = getResources(room, botId);
    const coordToKey = buildCoordToVertexKey(room);
    const portMap = buildPortMap(room, coordToKey);

    // Розбійник після 7 АБО після карти лицаря
    const knightPending = room.pendingKnightCards?.has(botId);
    const robberPending = !!room.turnState?.robberMovePending;
    if (robberPending || knightPending) {
        const hex = chooseRobberHex(room, botId, knightPending);
        if (hex) return { event: 'game-action', payload: { roomCode: room.code, action: 'place-robber', payload: { hexKey: hex } } };
        // якщо легальної цілі немає (наприклад лицар і розбійник уже в пустелі) — пропускаємо стан
        if (knightPending) {
            room.pendingKnightCards.delete(botId);
        } else {
            return null;
        }
    }

    // Кидок кубиків на початку ходу
    if (!room.turnState?.diceRolled) {
        return { event: 'regular-dice-roll', payload: { roomCode: room.code, playerId: botId } };
    }
    if (room.turnState.actionsLocked || room.turnState.resourcePayoutPending) return null;

    const freeRoads = room.freeRoads?.get(botId) || 0;
    const myBuildings = [...room.buildings.values()].filter(b => b.playerId === botId);
    const myCounts = {
        settlements: myBuildings.filter(b => b.type === 'settlement').length,
        cities: myBuildings.filter(b => b.type === 'city').length,
        roads: myBuildings.filter(b => b.type === 'road').length
    };
    const MAX_ROADS = 12; // серверний ліміт 15; залишаємо запас і не спамимо дороги

    // 1) Безкоштовні дороги від карти «Дороги»
    if (freeRoads > 0 && myCounts.roads < 15) {
        const roads = listLegalRoads(room, botId);
        if (roads.length) {
            let best = null, bs = -Infinity;
            for (const k of roads) { const e = room.topology.edges.get(k); const s = scoreRoad(room, k, e, coordToKey, portMap); if (s > bs) { bs = s; best = k; } }
            if (best) return { event: 'sync-build', payload: { roomCode: room.code, type: 'road', data: { edgeKey: best } } };
        }
    }

    // 2) Місто (подвоює видобуток); серверний кап — 4 міста
    if (myCounts.cities < 4 && canAfford(res, COST.city)) {
        const cityKey = bestCityVertex(room, botId);
        if (cityKey) return { event: 'sync-build', payload: { roomCode: room.code, type: 'city', data: { vertexKey: cityKey } } };
    }

    // 3) Поселення; серверний кап — 5 сіл/міст сумарно
    if ((myCounts.settlements + myCounts.cities) < 5 && canAfford(res, COST.settlement)) {
        const sites = listLegalSettlements(room, botId, true);
        let best = null, bs = -Infinity;
        for (const k of sites) { const s = scoreSettlement(room, k, portMap); if (s > bs) { bs = s; best = k; } }
        if (best) return { event: 'sync-build', payload: { roomCode: room.code, type: 'settlement', data: { vertexKey: best } } };
    }

    // 4) Торгівля заради міста/села — ПЕРЕД витратою на дороги, щоб не з'їдати дерево/цеглу.
    const cityTarget = bestCityVertex(room, botId);
    const settlementTargets = listLegalSettlements(room, botId, true);
    const growthTargets = [
        { cost: COST.city, available: !!cityTarget && myCounts.cities < 4 },
        { cost: COST.settlement, available: settlementTargets.length > 0 && (myCounts.settlements + myCounts.cities) < 5 }
    ].filter(t => t.available);
    for (const t of growthTargets) {
        if (canAfford(res, t.cost)) continue; // уже доступно — будівля вище мала спрацювати
        const trade = bestTrade(room, botId, res, t.cost);
        if (trade) return { event: 'game-action', payload: { roomCode: room.code, action: 'bank-trade', payload: { fromResource: trade.from, toResource: trade.to } } };
    }

    // 5) Карта розвитку — лише резервний вибір, не постійна альтернатива будівництву.
    const deckCount = room.devCardDeck?.length || 0;
    if (deckCount > 0 && canBuyUsefulDevCard(room, botId, res)) {
        return { event: 'game-action', payload: { roomCode: room.code, action: 'buy-dev-card', payload: {} } };
    }

    // 6) Дорога — ТІЛЬКИ коли вона відкриває конкретне гарне місце для села
    //    або дає реальний шанс на найдовшу дорогу. Інакше це "тупа" дорога.
    const roadCap = Math.min(MAX_ROADS, Math.max(5, (myCounts.settlements + myCounts.cities) * 2 + 1));
    const canBuildRoadNow = freeRoads > 0 || canAfford(res, COST.road);
    if (myCounts.roads < roadCap && canBuildRoadNow) {
        const roads = listLegalRoads(room, botId);
        let best = null, bs = -Infinity;
        for (const k of roads) {
            const e = room.topology.edges.get(k);
            const s = scoreRoad(room, k, e, coordToKey, portMap);
            if (s > bs) { bs = s; best = k; }
        }
        // Не будуємо дорогу "в нікуди": потрібен хороший фронтір
        // або реальна гонка за найдовшою дорогою.
        const roadLenNow = (() => { try { return computeLongestRoadServer(room, botId) || 0; } catch (_) { return 0; } })();
        const wantLongestRoad = roadLenNow >= 4;
        // Дорога має відкривати справді сильний фронтір або закривати медаль.
        // Порогові значення вищі за попередні, тому бот не гуляє дорогою по периметру.
        const roadWorthIt = best && (bs >= 14 || (wantLongestRoad && bs >= 11));
        const hasSettlementNow = settlementTargets.length > 0;
        if (roadWorthIt && !hasSettlementNow) {
            if (freeRoads > 0) return { event: 'sync-build', payload: { roomCode: room.code, type: 'road', data: { edgeKey: best } } };
            const savingForSettlement = (myCounts.settlements + myCounts.cities) < 5 &&
                (res.geese || 0) >= 1 && (res.water || 0) >= 1 &&
                ((res.wood || 0) - COST.road.wood < COST.settlement.wood ||
                 (res.brick || 0) - COST.road.brick < COST.settlement.brick);
            const savingForCity = !!cityTarget && (res.stone || 0) >= 2 && (res.water || 0) >= 1;
            if (!savingForSettlement && !savingForCity) {
                return { event: 'sync-build', payload: { roomCode: room.code, type: 'road', data: { edgeKey: best } } };
            }
        }
    }

    // 6a) Лицар — лише якщо розбійник на власній території і є куди пересунути (пустеля)
    if (hasUnusedCard(room, botId, 'knight')) {
        const robberOnOwn = (() => {
            const hk = room.robber?.hexKey;
            if (!hk) return false;
            for (const [vk, b] of room.buildings) {
                if (b.playerId !== botId || (b.type !== 'settlement' && b.type !== 'city')) continue;
                const v = room.topology.vertices.get(vk);
                if (v && (v.hexes || []).some(h => keyOfHex(h) === hk)) return true;
            }
            return false;
        })();
        const desertTarget = chooseRobberHex(room, botId, true);
        if (robberOnOwn && desertTarget && desertTarget !== room.robber?.hexKey) {
            return { event: 'game-action', payload: { roomCode: room.code, action: 'activate-knight', payload: {} } };
        }
    }
    // 6b) Дороги — якщо є 2 легальні ребра
    if (hasUnusedCard(room, botId, 'roads') && (room.freeRoads?.get(botId) || 0) === 0) {
        if (listLegalRoads(room, botId).length >= 2) {
            return { event: 'game-action', payload: { roomCode: room.code, action: 'activate-roads', payload: {} } };
        }
    }
    // 6c) Рік достатку — беремо два найдефіцитніші ресурси
    if (hasUnusedCard(room, botId, 'plenty')) {
        const deficit = RESOURCES.map(r => ({ r, d: Math.max(0, (COST.settlement[r] || 0) + (COST.city[r] || 0) + (COST.road[r] || 0) - (res[r] || 0)) }))
            .sort((a, b) => b.d - a.d);
        const picks = [];
        for (const x of deficit) { if (picks.length < 2) picks.push(x.r); }
        while (picks.length < 2) picks.push('stone');
        return { event: 'game-action', payload: { roomCode: room.code, action: 'activate-plenty', payload: { resources: picks.slice(0, 2) } } };
    }
    // 6d) Монополія — ресурс із найбільшим сумарним запасом суперників
    if (hasUnusedCard(room, botId, 'monopoly')) {
        const opp = opponentResourceTotals(room, botId);
        let bestR = null, bestN = 0;
        for (const r of RESOURCES) if ((opp[r] || 0) > bestN) { bestN = opp[r]; bestR = r; }
        if (bestR && bestN > 0) {
            return { event: 'game-action', payload: { roomCode: room.code, action: 'monopoly', payload: { resource: bestR } } };
        }
    }

    // 8) Завершити хід (купівля dev-карти — вище, до заповнення доріг)
    return { event: 'end-turn', payload: { roomCode: room.code, playerId: botId } };
}

module.exports = { decide };
