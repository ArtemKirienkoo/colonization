let initialPhase = {
    active: false,
    phase: 'none', // 'none', 'dice-roll', 'initial-build', 'complete'
    currentPlayerId: null,
    buildOrder: [],
    currentIndex: 0,
    round: 0, // 0 = high to low, 1 = low to high
    diceRolls: new Map(), // playerId -> total
    myRoll: null,
    canBuild: false // чи може поточний гравець будувати в початковій фазі
};
