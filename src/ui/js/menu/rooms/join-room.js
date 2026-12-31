// Копіювання коду кімнати. Старий обробник покладався лише на
// navigator.clipboard, який існує не завжди (HTTP без localhost, деякі
// Electron/WebView-оточення) — тоді клік мовчки нічого не робив. Додаємо
// execCommand-fallback, делегування (кнопка може перерендерюватись) і фідбек.
(function setupRoomCodeCopy() {
    async function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            try {
                // Рace з таймаутом: у автоматизованому/без-гesture контексті
                // navigator.clipboard.writeText може зависнути, тоді ж
                // перейти на execCommand-fallback.
                const p = Promise.resolve(navigator.clipboard.writeText(text)).then(() => true, () => false);
                const timeout = new Promise(resolve => setTimeout(() => resolve(null), 1000));
                const winner = await Promise.race([p, timeout]);
                if (winner === true) return true;
            } catch (err) {
                console.warn('clipboard.writeText failed, using fallback:', err);
            }
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.left = '-9999px';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ta.setSelectionRange(0, ta.value.length);
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (err) {
            console.error('Copy fallback failed:', err);
            return false;
        }
    }

    function flashButton(btn, ok) {
        if (!btn) return;
        btn.textContent = ok ? '✓' : '!';
        btn.classList.add('copied');
        btn.title = ok ? 'Скопійовано!' : 'Не вдалося скопіювати';
        setTimeout(() => {
            btn.textContent = '';
            btn.classList.remove('copied');
            btn.title = 'Копіювати код';
        }, 1600);
    }

    // Делегування на document: працює і для поточної, і для будь-якої
    // перествореної кнопки без повторного біндингу.
    document.addEventListener('click', async (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('#copyRoomCodeBtn') : null;
        if (!btn) return;
        e.preventDefault();
        const codeEl = document.getElementById('roomCodeDisplay');
        const code = (codeEl && codeEl.textContent ? codeEl.textContent : '').trim();
        if (!code) {
            flashButton(btn, false);
            return;
        }
        const ok = await copyText(code);
        flashButton(btn, ok);
        if (ok) {
            try {
                if (typeof showMessage === 'function') showMessage('Код кімнати скопійовано: ' + code);
            } catch (_) { /* showMessage необов'язковий */ }
        }
    });
})();
;
document.getElementById('confirmJoinRoom').addEventListener('click', () => {
            audioManager.playClickSound();
            const code = document.getElementById('joinCodeInput').value.toUpperCase();
            if (/^[A-HJ-NP-Z2-9]{12}$/.test(code)) {
                mpClient.joinRoom(code, getProfileNick(), undefined, getAvatarIndex()).then(data => {
                    currentRoomCode = data.roomCode;
                    isHost = false;
                    // Show waiting room for guest with player list
                    document.getElementById('joinRoomModal').style.display = 'none';
                    document.getElementById('roomCreatedModal').style.display = 'flex';
                    document.getElementById('roomCodeDisplay').textContent = code;
                    // Show players list (including self with nickname and "(ви)" badge)
                    updatePlayersList(data.players, mySocketId);
                    // Save guest's color from server response
                    const myPlayerData = data.players.find(p => p.id === mySocketId);
                    if (myPlayerData && myPlayerData.color) {
                        myPlayerColor = myPlayerData.color;
                        sessionStorage.setItem('myPlayerColor', myPlayerData.color);
                    }
                    
                    // Hide start game button for guest (don't destroy it)
                    const startGameBtn = document.getElementById('startGameBtn');
                    if (startGameBtn) {
                        startGameBtn.style.display = 'none';
                    }
                    document.getElementById('startGameContainer').innerHTML = `
                        <div style="color: #f39c12; font-size: 1.1em; padding: 10px; text-align: center;">
                            Очікування гри<span id="waitingDots">...</span>
                        </div>
                    `;
                    
                    // Start animated dots for waiting
                    let waitingInterval = null;
                    function startWaitingAnimation() {
                        const dotsElement = document.getElementById('waitingDots');
                        if (!dotsElement) return;
                        let dotCount = 0;
                        waitingInterval = setInterval(() => {
                            dotCount = (dotCount % 3) + 1;
                            dotsElement.textContent = '.'.repeat(dotCount);
                        }, 500);
                    }
                    
                    function stopWaitingAnimation() {
                        if (waitingInterval) {
                            clearInterval(waitingInterval);
                            waitingInterval = null;
                        }
                    }
                    
                    startWaitingAnimation();
                    
                    // Wait for game to start
                    mpClient.onGameStarted((data) => {
                        stopWaitingAnimation();
                        // Store map in sessionStorage for guest to use in game
                        if (data && data.mapSeed) {
                            sessionStorage.setItem('multiplayerMap', JSON.stringify(data.mapSeed));
                        }
                        // Show "Підключення" with animated dots before redirecting
                        document.getElementById('startGameContainer').innerHTML = `
                            <div style="color: #f39c12; font-size: 1.1em; padding: 10px; text-align: center;">
                                Підключення<span id="connectingDots">...</span>
                            </div>
                        `;
                        // Start connecting animation
                        let connectingInterval = null;
                        let dotCount = 0;
                        connectingInterval = setInterval(() => {
                            dotCount = (dotCount % 3) + 1;
                            const connectingDots = document.getElementById('connectingDots');
                            if (connectingDots) {
                                connectingDots.textContent = '.'.repeat(dotCount);
                            }
                        }, 500);
                        
                        // Redirect after short delay
                        setTimeout(() => {
                            clearInterval(connectingInterval);
                            window.location.href = 'index.html?mode=multiplayer&code=' + code;
                        }, 1500);
                    });
                }).catch(err => {
                    alert('Помилка приєднання: ' + err);
                });
            } else {
                alert('Введіть правильний код кімнати (12 символів: латинські літери та цифри)');
            }
        });
;
document.getElementById('joinCodeInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                document.getElementById('confirmJoinRoom').click();
            }
        });
;
document.getElementById('roomNameInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                document.getElementById('confirmCreateRoom').click();
            }
        });
;
document.getElementById('backFromJoinRoom').addEventListener('click', () => {
            audioManager.playClickSound();
            // Leave room before going back to lobby
            if (mpClient && currentRoomCode) {
                mpClient.leaveRoom();
                currentRoomCode = null;
                isHost = false;
            }
            document.getElementById('joinRoomModal').style.display = 'none';
            document.getElementById('multiplayerLobbyModal').style.display = 'flex';
            // Refresh rooms list to show updated state
            loadRoomsList();
        });
