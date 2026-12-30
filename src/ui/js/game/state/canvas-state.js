const canvas = document.getElementById('mapCanvas');
;
let gameState = { roads: new Map(), 
    settlements: new Map(), 
    resourceCards: { wood:0, brick:0, geese:0, water:0, stone:0 }, 
    devDeck: createDevDeck(), 
    devHand: [], 
    roadBuildingMode: 0, 
    cardInProgress: false,
    robber: { hexKey: null, placedBy: null, color: '#a020f0' }, // {hexKey: 'q,r,s', placedBy: playerId, color: playerColor}
    devCardHands: new Map(), // playerId -> array of dev cards
    knightCards: new Map() // playerId -> count of active knights
};
;
let myPlayerColor = sessionStorage.getItem('myPlayerColor') || null;
;
let buildMode = 'none', 
    hoverEdge = null, 
    hoverVertex = null, 
    hoverRobberHex = null,
    isRolling = false, 
    isPaused = false;
;
let settingsPreviousState = null;
;
let mapData = null, 
    mapHexSize = 0, 
    mapOffset = { ox:0, oy:0 }, 
    edgeGeom = null, 
    vertexGeom = null, 
    allHexes = [];
