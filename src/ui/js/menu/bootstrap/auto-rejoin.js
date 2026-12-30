const urlParams = new URLSearchParams(window.location.search);
;
if (urlParams.get('mode') === 'multiplayer') {
            const returnCode = urlParams.get('code');
            const returnHost = urlParams.get('host') === 'true';
            if (returnCode) {
                // Return DIRECTLY to the created room window (without showing the rooms list)
                (async () => {
                    try {
                        const serverUrl = await getSelectedServerUrl();
                        sessionStorage.setItem('serverUrl', serverUrl);
                        await initMultiplayer(serverUrl);

                        currentRoomCode = returnCode;
                        isHost = returnHost;

                        // Show the room window with the code
                        document.getElementById('roomCodeDisplay').textContent = returnCode;
                        document.getElementById('multiplayerLobbyModal').style.display = 'none';
                        document.getElementById('roomCreatedModal').style.display = 'flex';

                        // Configure start button: host can start, guest waits
                        const startGameBtn = document.getElementById('startGameBtn');
                        if (returnHost) {
                            if (startGameBtn) startGameBtn.style.display = 'inline-block';
                            document.getElementById('startGameContainer').innerHTML =
                                '<button id="startGameBtn" class="mode-btn" style="border-color: #6b8e4e; box-shadow: inset 0 2px 4px rgba(255,255,255,0.28), inset 0 -4px 8px rgba(0,0,0,0.45), 0 8px 22px rgba(90,130,60,0.5);">Почати гру</button>';
                            document.getElementById('startGameBtn').addEventListener('click', () => {
                                audioManager.playClickSound();
                                mpClient.startGame();
                                document.getElementById('loading').classList.add('active');
                                setTimeout(() => {
                                    window.location.href = 'index.html?mode=multiplayer&host=true&code=' + currentRoomCode;
                                }, 500);
                            });
                        } else {
                            if (startGameBtn) startGameBtn.style.display = 'none';
                            document.getElementById('startGameContainer').innerHTML =
                                '<div style="color: #f39c12; font-size: 1.1em; padding: 10px; text-align: center;">Очікування гри...</div>';
                        }

                        // Rejoin the room - server emits 'player-joined' with the current players list
                        mpClient.rejoinRoom(returnCode, returnHost, getProfileNick());

                        // When the host starts a NEW game from this returned room window,
                        // guests must follow into the game page as well
                        // (the host handles its own navigation in the start button handler)
                        if (!returnHost) {
                            mpClient.onGameStarted((data) => {
                                console.log('[return-to-room] game-started received, joining game');
                                if (data && data.mapSeed) {
                                    sessionStorage.setItem('multiplayerMap', JSON.stringify(data.mapSeed));
                                }
                                setTimeout(() => {
                                    window.location.href = 'index.html?mode=multiplayer&code=' + returnCode;
                                }, 500);
                            });
                        }

                        // Clean up URL params so a page refresh doesn't re-trigger
                        window.history.replaceState({}, document.title, window.location.pathname);
                    } catch (err) {
                        console.error('Failed to return to room:', err);
                        document.getElementById('multiplayerBtn').click();
                    }
                })();
            } else {
                document.getElementById('multiplayerBtn').click();
            }
        }
