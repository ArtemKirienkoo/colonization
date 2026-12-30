document.getElementById('copyRoomCodeBtn').addEventListener('click', () => {
            const code = document.getElementById('roomCodeDisplay').textContent;
            navigator.clipboard.writeText(code).then(() => {
                const btn = document.getElementById('copyRoomCodeBtn');
                btn.textContent = '✓';
                btn.classList.add('copied');
                setTimeout(() => {
                    btn.textContent = '';
                    btn.classList.remove('copied');
                }, 1500);
            }).catch(err => {
                console.error('Failed to copy: ', err);
            });
        });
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
