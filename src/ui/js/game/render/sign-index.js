function signIndexForColor(color) {
    switch (String(color || '').toLowerCase()) {
        case 'red': return 0;
        case 'blue': return 1;
        case 'yellow': return 2;
        case 'green': return 3;
        default: return 0;
    }
}
