const DEV_CARD_TYPES = {
    knight: { name: 'Рицар', icon: '⚔️', cls: 'knight', desc: 'Проженіть розбійника із вашого гексу' },
    plenty: { name: 'Рік достатку', icon: '🌾', cls: 'plenty', desc: 'Візьміть 2 будь-які карти ресурсу (можна 2 однакові)' },
    monopoly: { name: 'Монополія', icon: '👑', cls: 'monopoly', desc: 'Всі інші гравці віддають вам всі свої карти обраного ресурсу' },
    roads: { name: 'Дороги', icon: '🛤️', cls: 'roads', desc: 'Побудуйте 2 дороги безкоштовно (за правилами з\'єднання)' },
    vp_market: { name: 'Ринок', icon: '🏪', cls: 'vp', vp: 1, desc: 'Карта перемоги: +1 переможне очко' },
    vp_library: { name: 'Бібліотека', icon: '📚', cls: 'vp', vp: 1, desc: 'Карта перемоги: +1 переможне очко' },
    vp_cathedral: { name: 'Собор', icon: '⛪', cls: 'vp', vp: 1, desc: 'Карта перемоги: +1 переможне очко' },
    vp_townhall: { name: 'Ратуша', icon: '🏛️', cls: 'vp', vp: 1, desc: 'Карта перемоги: +1 переможне очко' },
    vp_university: { name: 'Університет', icon: '🎓', cls: 'vp', vp: 1, desc: 'Карта перемоги: +1 переможне очко' }
};
;
function createDevDeck() {
    const d = [];
    for (let i = 0; i < 14; i++) d.push({ type:'knight', id:'knight_'+i });
    for (let i = 0; i < 2; i++) d.push({ type:'plenty', id:'plenty_'+i });
    for (let i = 0; i < 2; i++) d.push({ type:'monopoly', id:'monopoly_'+i });
    for (let i = 0; i < 2; i++) d.push({ type:'roads', id:'roads_'+i });
    d.push({ type:'vp_market', id:'vp_market' },
    { type:'vp_library', id:'vp_library' },
    { type:'vp_cathedral', id:'vp_cathedral' },
    { type:'vp_townhall', id:'vp_townhall' },
    { type:'vp_university', id:'vp_university' });
    return shuffleArray(d);
}
;
function getDevCardInfo(type) { 
    const p = type.split('_')[0];
    if (p === 'vp') return DEV_CARD_TYPES[type] || DEV_CARD_TYPES.vp_market;
    return DEV_CARD_TYPES[p] || DEV_CARD_TYPES.knight;
}
