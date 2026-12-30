class AudioManager {
            constructor() {
                this.masterVolume = 1.0;
                this.musicVolume = 1.0;
                this.sfxVolume = 1.0;
                this.audioContext = null;
                this.initialized = false;
            }

            init() {
                if (this.initialized) return;
                try {
                    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
                    this.initialized = true;
                } catch (e) {
                    console.log('Web Audio API not supported');
                }
            }
            // ===== Реальна фонова музика з файлу (CC0) =====
            // Пробуємо заграти ~/assets/audio/<name>.mp3; якщо файл недоступний,
            // повертаємось до старої синтезованої мелодії (_startSynthMusic).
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

            setMasterVolume(value) { this.masterVolume = value; }
            setMusicVolume(value) { this.musicVolume = value; }
            setSfxVolume(value) { this.sfxVolume = value; }

            playTone(frequency, duration, type = 'sine', volume = 0.3) {
                if (!this.initialized || !this.audioContext) return;
                const actualVolume = volume * this.masterVolume * this.sfxVolume;
                // Якщо підсумкова гучність ~0 — не граємо взагалі.
                // exponentialRamp не можна запускати з 0 (WebAudio дає NaN і відтворює шум).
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

            // ===== Файлові SFX з fallback-ом на синтез (як в index.html) =====
            // Одноразово визначаємо робочу базу шляху до assets/audio і кешуємо її.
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
                            if (maxDurMs && maxDurMs > 0) {
                                setTimeout(() => { try { a.pause(); } catch (e) {} }, maxDurMs);
                            }
                        } catch (e) { if (fallbackFn) fallbackFn(); }
                    });
                } catch (e) { if (fallbackFn) fallbackFn(); }
            }

            playClickSound() {
                this._playFileSfx('UI_Click.wav', 0.5, () => {
                    // Fallback: мʼякий низький «тук» замість дзвінкого square-тону
                    this.playTone(220, 0.06, 'sine', 0.12);
                });
                // (другий дзвінкий тон прибрано; fallback — вище)
            }

            playHoverSound() { this.playTone(800, 0.05, 'sine', 0.1); }

            // Фонова музика меню: реальний CC0-трек TownTheme.mp3 з assets/audio.
            // Якщо файл недоступний — грається стара синтезована мелодія (_startSynthMusic).
            startBackgroundMusic() {
                if (!this.initialized || !this.audioContext) return;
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
                this._ensureFileMusic('TownTheme.mp3', 0.05);
                if (this.musicEl) {
                    try { this.musicEl.currentTime = 0; } catch (e) {}
                    const p = this.musicEl.play();
                    if (p && p.catch) p.catch(() => {}); // автоплей може бути заблокований до першої взаємодії
                    return;
                }
                // Файл не завантажився → fallback на синтезовану мелодію.
                // ВАЖЛИВО: поки AudioContext suspended (autoplay-політика до першого кліку),
                // заплановані осцилятори «постріляють» залпом після resume.
                // Тому старт синтезатора відкладаємо до першої взаємодії користувача.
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
                if (!this.audioContext) return;

                // Create master gain node for real-time volume control
                this.musicGainNode = this.audioContext.createGain();
                this.musicGainNode.connect(this.audioContext.destination);
                this.updateMusicVolume();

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

// Dark Souls 3 Style - Dark, atmospheric medieval theme
                // Deep, ominous melody in D minor with slow arpeggios
                const melody = [
                    // Dark atmospheric phrase 1
                    { notes: [196.00, 185.00, 146.83, 130.81], dur: 1.5 },
                    { notes: [146.83, 130.81, 110.00, 98.00], dur: 1.5 },
                    { notes: [110.00, 130.81, 146.83, 185.00], dur: 1.5 },
                    { notes: [146.83, 0.00, 0.00, 0.00], dur: 1.5 },
                    // Dark atmospheric phrase 2
                    { notes: [130.81, 146.83, 185.00, 196.00], dur: 1.5 },
                    { notes: [146.83, 185.00, 196.00, 220.00], dur: 1.5 },
                    { notes: [185.00, 146.83, 130.81, 110.00], dur: 1.5 },
                    { notes: [110.00, 0.00, 0.00, 0.00], dur: 1.5 },
                ];

                const chords = [
                    [146.83, 185.00, 220.00],  // D minor
                    [146.83, 185.00, 220.00],  // D minor
                    [110.00, 130.81, 146.83],  // A minor
                    [110.00, 130.81, 146.83],  // A minor
                    [130.81, 164.81, 196.00],  // C major
                    [130.81, 164.81, 196.00],  // C major
                    [196.00, 246.94, 293.66],  // G minor
                    [196.00, 246.94, 293.66],  // G minor
                ];

                const playPhrase = (phraseIndex) => {
                    if (!this.musicPlaying) return;
                    const now = this.audioContext.currentTime;
                    const phrase = melody[phraseIndex % melody.length];
                    const chord = chords[phraseIndex % chords.length];

                    // Dark atmospheric accompaniment - triangle for dark, hollow sound
                    playChord(chord, now, phrase.dur * 4, 'triangle', 0.12);
                    playChord(chord.map(f => f * 0.5), now, phrase.dur * 4, 'triangle', 0.08);

                    // Melody - deep and ominous
                    phrase.notes.forEach((freq, i) => {
                        if (freq > 0) {
                            const noteStart = now + i * phrase.dur * 0.25 + phrase.dur * 0.1;
                            const noteDur = phrase.dur * 0.25;
                            playNote(freq, noteStart, noteDur, 'triangle', 0.4);
                        }
                    });

                    const nextPhraseDelay = phrase.dur * 4 * 1000;
                    this.musicTimeout = setTimeout(() => playPhrase(phraseIndex + 1), nextPhraseDelay);
                };

                // Dark intro fade-in
                const introStart = this.audioContext.currentTime;
                this.musicGainNode.gain.setValueAtTime(0.0, introStart);
                this.musicGainNode.gain.linearRampToValueAtTime(0.02 * this.masterVolume * this.musicVolume, introStart + 3.0);

                playPhrase(0);
            }

            updateMusicVolume() {
                // Файлова музика: гучність напряму через audio.volume
                if (this.musicEl) {
                    this.musicEl.volume = Math.max(0, Math.min(1,
                        (this._fileGainBase || 0.05) * this.masterVolume * this.musicVolume));
                }
                if (!this.musicGainNode) return;
                // ВАЖЛИВО: мусимо зберігати той самий базовий коефіцієнт (0.02),
                // з яким стартує мелодія в _startSynthMusic. Якщо його тут не
                // помножити — при зміні гучності музика стрибне в 20 разів голосніше.
                const volume = 0.02 * this.masterVolume * this.musicVolume;
                // setValueAtTime: миттєво й без накопичення запланованих подій
                this.musicGainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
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
