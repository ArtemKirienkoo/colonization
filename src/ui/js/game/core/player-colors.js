const PLAYER_COLORS = {
    'red': { primary: '#e74c3c', secondary: '#c0392b', light: '#ff6b6b', dark: '#a93226' },
    'blue': { primary: '#3498db', secondary: '#2980b9', light: '#5dade2', dark: '#21618c' },
    'yellow': { primary: '#f1c40f', secondary: '#d4ac0f', light: '#f7dc6f', dark: '#b7950b' },
    'green': { primary: '#27ae60', secondary: '#1e8449', light: '#58d68d', dark: '#1d6a38' }
};
;
function getPlayerColor(colorName) {
    return PLAYER_COLORS[colorName] || PLAYER_COLORS['red'];
}
