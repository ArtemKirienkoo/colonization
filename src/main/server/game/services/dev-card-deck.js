function makeCreateDevCardDeck(dependencies) {
    const { crypto } = dependencies;
    return (function createDevCardDeck() {
    const deck = [];
    for (let i = 0; i < 14; i++) deck.push({ type: 'knight', id: 'knight_' + i });
    for (let i = 0; i < 2; i++) deck.push({ type: 'plenty', id: 'plenty_' + i });
    for (let i = 0; i < 2; i++) deck.push({ type: 'monopoly', id: 'monopoly_' + i });
    for (let i = 0; i < 2; i++) deck.push({ type: 'roads', id: 'roads_' + i });
    deck.push({ type: 'vp_market', id: 'vp_market' },
        { type: 'vp_library', id: 'vp_library' },
        { type: 'vp_cathedral', id: 'vp_cathedral' },
        { type: 'vp_townhall', id: 'vp_townhall' },
        { type: 'vp_university', id: 'vp_university' });
    
    // Shuffle deck
    for (let i = deck.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    
    return deck;
});
}

function createDevCardDeckService(dependencies) {
    return {
        createDevCardDeck: makeCreateDevCardDeck(dependencies)
    };
}

module.exports = { createDevCardDeckService };
