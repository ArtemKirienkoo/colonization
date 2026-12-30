class AudioManager {
    constructor() {
        this.masterVolume = 1.0;
        this.musicVolume = 1.0;
        this.sfxVolume = 1.0;
        this.audioContext = null;
        this.initialized = false;
        this.musicGainNode = null;
        this.musicPlaying = false;
        this.musicTimeout = null;
    }

    // ===== Реальна фонова музика з файлу (CC0) =====
    // Пробуємо заграти assets/audio/<name>.mp3; якщо файл недоступний,
    // повертаємось до синтезованої теми (_startSynthMusic).
    // Список базових шляхів до assets/audio. У зібраній (packaged) версії
    // аудіо розпаковано з asar у реальну папку (app.asar.unpacked/assets/audio),
    // і першим іде її file:// шлях — бо Chromium не читає медіа зсередини asar.
    // У dev пріоритет залишається за відносними серверними шляхами.
    _audioBases() {
        const bases = ['../../assets/audio/', '../assets/audio/', 'assets/audio/', '/assets/audio/'];
        try {
            if (window.electronAPI && typeof window.electronAPI.getAudioAssetBase === 'function') {
                const p = window.electronAPI.getAudioAssetBase();
                if (p) bases.unshift(p);
            }
        } catch (e) {}
        return bases;
    }

    _audioCandidates(name) {
        return this._audioBases()
            .map(base => base + name);
    }

    _ensureFileMusic(fileName, gainBase) {
        try {
            if (this.musicFileFailed) return;
            if (this.musicEl) return;
            this._fileGainBase = gainBase;
            const sources = this._audioCandidates(fileName);
            let idx = 0;
            const audio = new Audio();
            audio.loop = true;
            audio.preload = 'auto';
            audio.volume = Math.max(0, Math.min(1, gainBase * this.masterVolume * this.musicVolume));
            audio.addEventListener('error', () => {
                // пробуємо наступний варіант шляху, після останнього — відкат на синтезатор
                idx++;
                if (idx < sources.length) {
                    audio.src = sources[idx];
                } else {
                    this.musicEl = null;
                    this.musicFileFailed = true;
                    if (this.musicPlaying) this._startSynthMusic();
                }
            });
            audio.src = sources[0];
            this.musicEl = audio;
        } catch (e) {
            this.musicEl = null;
            this.musicFileFailed = true;
        }
    }

    // Переможна фанфара з файлу (CC0): VictoryTheme.mp3 — одноразово, без лупу
    playVictoryTheme() {
        try {
            const self = this;
            const startPlayback = () => {
                const el = self.victoryEl;
                el.loop = false;
                el.volume = Math.max(0, Math.min(1,
                    0.18 * self.masterVolume * (self.sfxVolume !== undefined ? self.sfxVolume : 1)));
                try { el.currentTime = 0; } catch (e) {}
                const p = el.play();
                if (p && p.catch) p.catch(() => {});
            };
            if (!this.victoryEl) {
                const sources = this._audioCandidates('VictoryTheme.mp3');
                let idx = 0;
                const audio = new Audio();
                audio.preload = 'auto';
                audio.addEventListener('error', () => {
                    idx++;
                    if (idx < sources.length) { audio.src = sources[idx]; }
                    else { self.victoryEl = null; } // файла нема — тихо пропускаємо
                });
                audio.src = sources[0];
                this.victoryEl = audio;
            }
            startPlayback();
        } catch (e) {}
    }

    // ===== Файлові SFX з fallback-ом на синтез =====
    // Одноразово визначаємо робочу базу шляху до assets/audio і кешуємо її,
    // щоб не перевіряти 4 варіанти при кожному кліку.
    _resolveSfxBase(cb) {
        const cands = this._audioBases();
        if (this._sfxIdx !== undefined) return cb(this._sfxIdx >= 0 ? cands[this._sfxIdx] : null);
        const a = new Audio();
        let i = 0;
        a.addEventListener('error', () => {
            i++;
            if (i < cands.length) { a.src = cands[i] + 'Dice_Roll.ogg'; }
            else { this._sfxIdx = -1; cb(null); }
        });
        a.addEventListener('canplaythrough', () => { this._sfxIdx = i; cb(cands[i]); }, { once: true });
        a.preload = 'auto';
        a.src = cands[0] + 'Dice_Roll.ogg';
    }

    _playFileSfx(file, base, fallbackFn, maxDurMs) {
        try {
            this._resolveSfxBase(baseDir => {
                if (!baseDir) { if (fallbackFn) fallbackFn(); return; }
                try {
                    const a = new Audio(baseDir + file);
                    a.volume = Math.max(0, Math.min(1, base * this.masterVolume * this.sfxVolume));
                    const p = a.play();
                    if (p && p.catch) p.catch(() => {});
                    // Інколи запис довший за анімацію (напр. кубики ~секунди).
                    // Якщо задано maxDurMs — тихо зупиняємо звук через цей час.
                    if (maxDurMs && maxDurMs > 0) {
                        setTimeout(() => { try { a.pause(); } catch (e) {} }, maxDurMs);
                    }
                } catch (e) { if (fallbackFn) fallbackFn(); }
            });
        } catch (e) { if (fallbackFn) fallbackFn(); }
    }

    // Сумна мелодія поразки з файлу: DefeatTheme.mp3 —
    // «Taps» The United States Army Band (public domain) — сумний горн
    // (різновид труби), ~1:00, без лупу, тільки тому, хто програв
    playDefeatTheme() {
        try {
            const self = this;
            const startPlayback = () => {
                const el = self.defeatEl;
                if (!el) return;
                el.loop = false;
                // База 0.10 — «Taps» горн звучить різко, тому граємо помітно тихіше за фанфару перемоги (0.18)
                el.volume = Math.max(0, Math.min(1,
                    0.10 * self.masterVolume * (self.sfxVolume !== undefined ? self.sfxVolume : 1)));
                try { el.currentTime = 0; } catch (e) {}
                const p = el.play();
                if (p && p.catch) p.catch(() => {});
            };
            if (!this.defeatEl) {
                const sources = this._audioCandidates('DefeatTheme.mp3');
                let idx = 0;
                const audio = new Audio();
                audio.preload = 'auto';
                audio.addEventListener('error', () => {
                    idx++;
                    if (idx < sources.length) { audio.src = sources[idx]; }
                    else { self.defeatEl = null; } // файла нема — тихо пропускаємо
                });
                audio.src = sources[0];
                this.defeatEl = audio;
            }
            startPlayback();
        } catch (e) {}
    }

    // Зупиняємо тему поразки (наприклад, при рестарті нової гри)
    stopDefeatTheme() {
        if (this.defeatEl) {
            try { this.defeatEl.pause(); } catch (e) {}
        }
    }

    // Зупиняємо фанфару перемоги (наприклад, при рестарті нової гри)
    stopVictoryTheme() {
        if (this.victoryEl) {
            try { this.victoryEl.pause(); } catch (e) {}
        }
    }

    init() {
        if (this.initialized) return;
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            // Створюємо окремий GainNode для музики, щоб змінювати гучність
            // без перезапуску мелодії
            this.musicGainNode = this.audioContext.createGain();
            this.musicGainNode.connect(this.audioContext.destination);
            this.initialized = true;
        } catch (e) {
            console.log('Web Audio API not supported');
        }
    }

    setMasterVolume(value) { 
        this.masterVolume = value; 
        this._updateMusicGain();
    }
    setMusicVolume(value) { 
        this.musicVolume = value; 
        this._updateMusicGain();
    }
    setSfxVolume(value) { 
        this.sfxVolume = value; 
    }

    // Новий метод: оновлює гучність музики в реальному часі через musicGainNode
    _updateMusicGain() {
        // Файлова музика: гучність напряму через audio.volume
        if (this.musicEl) {
            this.musicEl.volume = Math.max(0, Math.min(1,
                (this._fileGainBase || 0.02) * this.masterVolume * this.musicVolume));
        }
        if (this.musicGainNode) {
            const targetVolume = 0.02 * this.masterVolume * this.musicVolume;
            // Використовуємо setValueAtTime для миттєвої зміни гучності.
            // Це єдиний безпечний спосіб уникнути спотворень при частих змінах:
            // - Не накопичує заплановані події (ramp events) в аудіографі
            // - Не створює стрибків гучності (discontinuities)
            // - Кожен новий виклик просто перезаписує попереднє значення
            this.musicGainNode.gain.setValueAtTime(targetVolume, this.audioContext.currentTime);
        }
    }

    // Замінюємо старий updateMusicVolume (якого не існувало) на правильний
    updateMusicVolume() {
        this._updateMusicGain();
    }

    playTone(frequency, duration, type = 'sine', volume = 0.3) {
        if (!this.initialized || !this.audioContext) return;
        const actualVolume = volume * this.masterVolume * this.sfxVolume;
        // Якщо підсумкова гучність ~0 — не граємо взагалі.
        // exponentialRamp не можна запускати з 0 (WebAudio дає NaN і шум/свист).
        if (actualVolume <= 0.0005) return;
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        oscillator.frequency.value = frequency;
        oscillator.type = type;
        gainNode.gain.setValueAtTime(actualVolume, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + duration);
    }

    playHoverSound() { 
        this.playTone(800, 0.05, 'sine', 0.1); 
    }
    playClickSound() { 
        this._playFileSfx('UI_Click.wav', 0.5, () => {
            // Fallback: мʼякий низький «тук» замість дзвінкого square-тону
            this.playTone(220, 0.06, 'sine', 0.12);
        }); 
        // (другий дзвінкий тон прибрано; fallback — одразу вище) 
    }
    playDiceSound() {
        // Кубики кинули на деревʼяний стіл — кілька ударів об поверхню (CC0),
        // з fallback-ом на синтезований тон.
        // maxDurMs ~0.7с — щоб звук не тягнувся довше за анімацію кидка.
        this._playFileSfx('Dice_Roll.ogg', 0.55, () => {
            this.playTone(150, 0.2, 'square', 0.25);
        }, 700);
    }
    playBuildSound() {
        // Загальний «будівельний» звук — дошковий стук (CC0)
        this._playFileSfx('Settle_Wood.ogg', 0.85, () => {
            this.playTone(200, 0.15, 'triangle', 0.2);
            setTimeout(() => this.playTone(300, 0.1, 'triangle', 0.15), 100);
        });
    }
    playSettleSound() {
        // Поселення — дошковий стук по дереву (CC0)
        this._playFileSfx('Settle_Wood.ogg', 0.85, () => {
            this.playTone(240, 0.14, 'triangle', 0.2);
            setTimeout(() => this.playTone(320, 0.1, 'triangle', 0.15), 90);
        });
    }
    playRoadSound() {
        // Дорога — той самий дошковий деревʼяний стук, що й поселення (CC0)
        this._playFileSfx('Settle_Wood.ogg', 0.80, () => {
            this.playTone(220, 0.18, 'triangle', 0.18);
        });
    }
    playCitySound() {
        // Місто — важкий камінний стук при установці будівлі (CC0)
        this._playFileSfx('City_Stone.ogg', 0.90, () => {
            this.playTone(120, 0.25, 'triangle', 0.28);
            setTimeout(() => this.playTone(90, 0.2, 'sine', 0.2), 60);
        });
    }
    playCardSound() { 
        this.playTone(400, 0.1, 'sine', 0.2); 
        setTimeout(() => this.playTone(600, 0.15, 'sine', 0.15), 80); 
    }
    playResourceSound() { 
        this.playTone(500, 0.08, 'sine', 0.15); 
        setTimeout(() => this.playTone(700, 0.1, 'sine', 0.12), 60); 
    }

    // Фонова музика гри: «Crusaders Approaching» Eric Matyas (Crusaders-Approaching.mp3,
    // soundimage.org, атрибуція в assets/audio/CREDITS.md) — середньовічні труби,
    // ~0:51, луп. Якщо файл недоступний — грається стара синтезована тема (_startSynthMusic).
    startBackgroundMusic() {
        if (!this.initialized) return;
        try { if (this.audioContext.resume) this.audioContext.resume(); } catch (e) {}
        // Ретрай автовідтворення: якщо музику вже запускали, але браузер
        // заблокував play() до першої взаємодії — просто пробуємо ще раз
        if (this.musicPlaying) {
            if (this.musicEl) {
                const rp = this.musicEl.play();
                if (rp && rp.catch) rp.catch(() => {});
            }
            return;
        }
        this.musicPlaying = true;
        this._ensureFileMusic('Crusaders-Approaching.mp3', 0.02);
        if (this.musicEl) {
            try { this.musicEl.currentTime = 0; } catch (e) {}
            const p = this.musicEl.play();
            if (p && p.catch) p.catch(() => {});
            return;
        }
    // Файл не завантажився → fallback на синтезовану тему.
                // Покищо контекст suspended (autoplay до першого кліку) — відкладаємо
                // старт синтезатора, інакше всі заплановані ноти вдарять залпом після resume.
                if (this.audioContext.state === 'running') {
                    this._startSynthMusic();
                } else {
                    this._pendingSynth = true;
                    this.audioContext.onstatechange = () => {
                        if (this._pendingSynth && this.audioContext.state === 'running') {
                            this._pendingSynth = false;
                            if (this.musicPlaying) this._startSynthMusic();
                        }
                    };
                }
            }

    _startSynthMusic() {
        const playNote = (freq, startTime, duration, type = 'sine', volume = 1.0) => {
            const osc = this.audioContext.createOscillator();
            const gain = this.audioContext.createGain();
            osc.connect(gain);
            gain.connect(this.musicGainNode);
            osc.frequency.value = freq;
            osc.type = type;
            const attack = 0.05;
            const release = 0.1;
            gain.gain.setValueAtTime(0.0, startTime);
            gain.gain.linearRampToValueAtTime(volume, startTime + attack);
            gain.gain.setValueAtTime(volume, startTime + duration - release);
            gain.gain.linearRampToValueAtTime(0.0, startTime + duration);
            osc.start(startTime);
            osc.stop(startTime + duration + 0.05);
        };

        const playChord = (freqs, startTime, duration, type = 'sine', volume = 0.25) => {
            freqs.forEach(f => playNote(f, startTime, duration, type, volume));
        };

// Victory March - Triumphant medieval war theme for colonization gameplay
        // Bold melody in D major with military-style rhythm
        const melody = [
            // Victory fanfare - bold ascending
            { notes: [293.66, 392.00, 587.33, 784.00], dur: 0.5 },
            { notes: [587.33, 392.00, 293.66, 196.00], dur: 0.5 },
            { notes: [392.00, 440.00, 493.88, 523.25], dur: 0.5 },
            { notes: [587.33, 0.00, 0.00, 0.00], dur: 0.5 },
            // Marching phrase
            { notes: [293.66, 293.66, 392.00, 392.00], dur: 0.4 },
            { notes: [440.00, 440.00, 392.00, 349.23], dur: 0.4 },
            { notes: [293.66, 349.23, 392.00, 440.00], dur: 0.4 },
            { notes: [587.33, 0.00, 0.00, 0.00], dur: 0.4 },
        ];

        const chords = [
            [146.83, 185.00, 220.00],  // D major
            [146.83, 185.00, 220.00],  // D major
            [196.00, 246.94, 293.66],  // G major
            [196.00, 246.94, 293.66],  // G major
            [130.81, 164.81, 196.00],  // C major
            [130.81, 164.81, 196.00],  // C major
            [110.00, 130.81, 146.83],  // A major
            [110.00, 130.81, 146.83],  // A major
        ];

        const playPhrase = (phraseIndex) => {
            if (!this.musicPlaying) return;
            const now = this.audioContext.currentTime;
            const phrase = melody[phraseIndex % melody.length];
            const chord = chords[phraseIndex % chords.length];

            // Victory accompaniment - square for bold, military sound
            playChord(chord, now, phrase.dur * 4, 'square', 0.18);
            playChord(chord.map(f => f * 1.25), now, phrase.dur * 4, 'square', 0.08);

            // Melody - triumphant and bold
            phrase.notes.forEach((freq, i) => {
                if (freq > 0) {
                    const noteStart = now + i * phrase.dur * 0.25 + phrase.dur * 0.05;
                    const noteDur = phrase.dur * 0.22;
                    playNote(freq, noteStart, noteDur, 'square', 0.55);
                    // Bold harmonic
                    playNote(freq * 1.25, noteStart, noteDur * 0.6, 'square', 0.12);
                }
            });

            const nextPhraseDelay = phrase.dur * 4 * 1000;
            this.musicTimeout = setTimeout(() => playPhrase(phraseIndex + 1), nextPhraseDelay);
        };

        // Victory intro fade-in
        const introStart = this.audioContext.currentTime;
        this.musicGainNode.gain.setValueAtTime(0.0, introStart);
        this.musicGainNode.gain.linearRampToValueAtTime(0.02 * this.masterVolume * this.musicVolume, introStart + 1.0);

        playPhrase(0);
    }

    stopBackgroundMusic() {
        this.musicPlaying = false;
        if (this.musicTimeout) {
            clearTimeout(this.musicTimeout);
        }
        if (this.musicEl) {
            try { this.musicEl.pause(); } catch (e) {}
        }
    }
}
