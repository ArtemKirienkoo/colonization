let data = null;
;
const storedMultiplayerMap = sessionStorage.getItem('multiplayerMap');
;
if (storedMultiplayerMap && getUrlParams().mode === 'multiplayer') {
    try {
        const parsedMap = JSON.parse(storedMultiplayerMap);
        data = deserializeMap(parsedMap);
        console.log('Using synchronized multiplayer map');
        sessionStorage.removeItem('multiplayerMap');
    } catch (e) {
        console.error('Failed to parse multiplayer map:', e);
        data = null;
    }
}
;
if (!data) {
    data = generateMap();
}
;
resizeCanvas();
;
const initialHexSize = calculateHexSize();
;
renderMap(data, canvas, initialHexSize);
;
if (typeof ResizeObserver !== 'undefined') {
    const _mapAreaEl = document.querySelector('.map-area');
    if (_mapAreaEl) {
        const _mapRO = new ResizeObserver(() => {
            if (!mapData) return;
            const w = _mapAreaEl.clientWidth, h = _mapAreaEl.clientHeight;
            if (Math.abs(w - canvas.width) < 2 && Math.abs(h - canvas.height) < 2) return;
            resizeCanvas();
            const hs = calculateHexSize();
            mapHexSize = hs;
            renderMap(mapData, canvas, hs);
        });
        _mapRO.observe(_mapAreaEl);
    }
}
;
if (!gameState.robber.hexKey) {
    const desertHex = findDesertHex();
    if (desertHex) {
        gameState.robber.hexKey = hexKey(desertHex);
        gameState.robber.placedBy = null;
        renderMap(mapData, canvas, mapHexSize);
    }
}
;
updateAllUI();
;
loadVolumeSettings();
;
const _gameAudioState = { tries: 0, maxTries: 60 };
;
const _gameAudioTry = () => {
    try {
        if (!audioManager.initialized) audioManager.init();
        audioManager.startBackgroundMusic();
        const el = audioManager.musicEl;
        const audibleFile = el && !el.paused && el.currentTime > 0.01;
        const synthLive = !el && audioManager.musicPlaying &&
            audioManager.audioContext &&
            audioManager.audioContext.state === 'running';
        if (audibleFile || synthLive) {
            console.log('[AUDIO] game music playing (try #' + _gameAudioState.tries + ')');
            clearInterval(_gameAudioTimer);
            return;
        }
        _gameAudioState.tries++;
        if (_gameAudioState.tries <= 4 || _gameAudioState.tries % 10 === 0) {
            const why = el
                ? ('file: err=' + (el.error && el.error.code) +
                   ' paused=' + el.paused + ' t=' + (el.currentTime || 0).toFixed(2))
                : ('synth: playing=' + audioManager.musicPlaying +
                   ' ctx=' + (audioManager.audioContext ? audioManager.audioContext.state : 'null'));
            console.log('[AUDIO] game music waiting, try #' + _gameAudioState.tries + ' | ' + why);
        }
        if (_gameAudioState.tries >= _gameAudioState.maxTries) {
            console.log('[AUDIO] game music FAILED after ' + _gameAudioState.maxTries + ' tries');
            clearInterval(_gameAudioTimer);
        }
    } catch (e) {
        console.log('[AUDIO] game kick error:', e && e.message);
    }
};
;
const _gameAudioTimer = setInterval(_gameAudioTry, 1200);
;
setTimeout(_gameAudioTry, 300);
