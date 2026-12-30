const _menuAudioState = { tries: 0, maxTries: 60 };
;
const _menuAudioTry = () => {
            try {
                if (!audioManager.initialized) audioManager.init();
                audioManager.startBackgroundMusic();
                const el = audioManager.musicEl;
                const audibleFile = el && !el.paused && el.currentTime > 0.01;
                const synthLive = !el && audioManager.musicPlaying &&
                    audioManager.audioContext &&
                    audioManager.audioContext.state === 'running';
                if (audibleFile || synthLive) {
                    console.log('[AUDIO] menu music playing (try #' + _menuAudioState.tries + ')');
                    clearInterval(_menuAudioTimer);
                    return;
                }
                _menuAudioState.tries++;
                if (_menuAudioState.tries <= 4 || _menuAudioState.tries % 10 === 0) {
                    const why = el
                        ? ('file: err=' + (el.error && el.error.code) +
                           ' paused=' + el.paused + ' t=' + (el.currentTime || 0).toFixed(2) +
                           ' ready=' + el.readyState + ' net=' + el.networkState)
                        : ('synth: playing=' + audioManager.musicPlaying +
                           ' ctx=' + (audioManager.audioContext ? audioManager.audioContext.state : 'null'));
                    console.log('[AUDIO] menu music waiting, try #' + _menuAudioState.tries + ' | ' + why);
                }
                if (_menuAudioState.tries >= _menuAudioState.maxTries) {
                    console.log('[AUDIO] menu music FAILED after ' + _menuAudioState.maxTries + ' tries');
                    clearInterval(_menuAudioTimer);
                }
            } catch (e) {
                console.log('[AUDIO] menu kick error:', e && e.message);
            }
        };
;
const _menuAudioTimer = setInterval(_menuAudioTry, 1200);
;
setTimeout(_menuAudioTry, 300);
