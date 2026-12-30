const crypto = require('crypto');
const { HEX_DIRECTIONS } = require('./constants');

function shuffleServerValues(values) {
    const shuffled = values.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function generateServerHexRing(radius) {
    if (radius === 0) return [{ q: 0, r: 0, s: 0 }];
    const directions = [
        { q: 0, r: -1, s: 1 }, { q: -1, r: 0, s: 1 },
        { q: -1, r: 1, s: 0 }, { q: 0, r: 1, s: -1 },
        { q: 1, r: 0, s: -1 }, { q: 1, r: -1, s: 0 }
    ];
    const hexes = [];
    let current = { q: radius, r: 0, s: -radius };
    for (const direction of directions) {
        for (let step = 0; step < radius; step++) {
            hexes.push({ ...current });
            current = {
                q: current.q + direction.q,
                r: current.r + direction.r,
                s: current.s + direction.s
            };
        }
    }
    return hexes;
}

function generateServerMap() {
    const center = { q: 0, r: 0, s: 0 };
    const ring1 = generateServerHexRing(1);
    const ring2 = generateServerHexRing(2);
    const ring3 = generateServerHexRing(3);
    const land = [...ring1, ...ring2];
    const hexKey = hex => `${hex.q},${hex.r},${hex.s}`;
    const landKeys = new Set(land.map(hexKey));
    const neighbors = hex => HEX_DIRECTIONS.map(direction => ({
        q: hex.q + direction.q,
        r: hex.r + direction.r,
        s: hex.s + direction.s
    }));
    const orderedLand = land.slice().sort((a, b) =>
        neighbors(b).filter(hex => landKeys.has(hexKey(hex))).length -
        neighbors(a).filter(hex => landKeys.has(hexKey(hex))).length
    );

    const resources = { [hexKey(center)]: 'desert' };
    const resourceCounts = { wood: 4, brick: 3, geese: 4, water: 4, stone: 3 };
    const assignedResources = new Map();
    function placeResources(index) {
        if (index === orderedLand.length) return true;
        const hex = orderedLand[index];
        const key = hexKey(hex);
        const adjacentResources = neighbors(hex).map(hexKey).map(adjacent => assignedResources.get(adjacent));
        for (const resource of shuffleServerValues(Object.keys(resourceCounts))) {
            if (resourceCounts[resource] === 0 || adjacentResources.includes(resource)) continue;
            resourceCounts[resource]--;
            assignedResources.set(key, resource);
            if (placeResources(index + 1)) return true;
            assignedResources.delete(key);
            resourceCounts[resource]++;
        }
        return false;
    }
    if (!placeResources(0)) throw new Error('Unable to generate a legal resource distribution');
    for (const [key, resource] of assignedResources) resources[key] = resource;

    const numberCounts = { 2: 1, 3: 2, 4: 2, 5: 2, 6: 2, 8: 2, 9: 2, 10: 2, 11: 2, 12: 1 };
    const assignedNumbers = new Map();
    const usedResourceNumbers = new Set();
    function placeNumbers(index) {
        if (index === orderedLand.length) return true;
        const hex = orderedLand[index];
        const key = hexKey(hex);
        const resource = assignedResources.get(key);
        const adjacentNumbers = neighbors(hex).map(hexKey).map(adjacent => assignedNumbers.get(adjacent));
        for (const number of shuffleServerValues(Object.keys(numberCounts).map(Number))) {
            const pair = `${number}:${resource}`;
            if (numberCounts[number] === 0 || adjacentNumbers.includes(number) || usedResourceNumbers.has(pair)) continue;
            numberCounts[number]--;
            assignedNumbers.set(key, number);
            usedResourceNumbers.add(pair);
            if (placeNumbers(index + 1)) return true;
            assignedNumbers.delete(key);
            usedResourceNumbers.delete(pair);
            numberCounts[number]++;
        }
        return false;
    }
    if (!placeNumbers(0)) throw new Error('Unable to generate a legal number distribution');
    const numbers = Object.fromEntries(assignedNumbers);

    const ocean = {};
    const offset = crypto.randomInt(ring3.length);
    const orderedOcean = ring3.map((_, index) => ring3[(index + offset) % ring3.length]);
    const portCount = Math.ceil(orderedOcean.length / 2);
    const portResources = shuffleServerValues(['wood', 'brick', 'geese', 'water', 'stone']);
    let resourcePortIndex = 0;
    let placedPortCount = 0;
    for (let index = 0; index < orderedOcean.length; index++) {
        const hex = orderedOcean[index];
        const key = hexKey(hex);
        if (index % 2 !== 0) {
            ocean[key] = { type: 'ocean', resource: null, landEdges: [], portCorners: null };
            continue;
        }
        const adjacentLandEdges = neighbors(hex)
            .map((neighbor, neighborIndex) => landKeys.has(hexKey(neighbor)) ? (6 - neighborIndex) % 6 : -1)
            .filter(edge => edge !== -1);
        const touchesLand = Array.from({ length: 6 }, (_, corner) =>
            adjacentLandEdges.includes((corner + 5) % 6) || adjacentLandEdges.includes(corner)
        );
        let portCorners = null;
        for (let corner = 0; corner < 6; corner++) {
            const nextCorner = (corner + 1) % 6;
            if (touchesLand[corner] && touchesLand[nextCorner]) {
                portCorners = [corner, nextCorner];
                break;
            }
        }
        if (!portCorners) {
            ocean[key] = { type: 'ocean', resource: null, landEdges: [], portCorners: null };
            continue;
        }
        let type = placedPortCount % 2 === 0 ? 'port3' : 'port2';
        if (placedPortCount === portCount - 1) type = 'port2';
        const resource = type === 'port2' ? portResources[resourcePortIndex++ % portResources.length] : null;
        ocean[key] = { type, resource, landEdges: adjacentLandEdges, portCorners };
        placedPortCount++;
    }

    return { center, ring1, ring2, ring3, resources, numbers, ocean };
}

module.exports = { shuffleServerValues, generateServerHexRing, generateServerMap };
