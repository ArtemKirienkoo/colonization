async function getSelectedServerUrl() {
            // Cloud-only multiplayer - always use the cloud server
            console.log('Using cloud server URL');
            return 'https://colonization.onrender.com';
        }
;
function initMultiplayer(serverUrl) {
            mpClient = new MultiplayerClient();
            // Setup event handlers
            const setupEventHandlers = () => {
                mySocketId = mpClient.socket.id;
                console.log('Socket ID:', mySocketId);
                // Handle player joined event (for all players to see new players)
                mpClient.onPlayerJoined((data) => {
                    console.log('Player joined:', data);
                    if (currentRoomCode) {
                        updatePlayersList(data.players, mySocketId);
                        // Ensure start game button is visible for host
                        if (isHost) {
                            const startGameBtn = document.getElementById('startGameBtn');
                            if (startGameBtn && startGameBtn.style.display === 'none') {
                                startGameBtn.style.display = 'inline-block';
                            }
                        }
                    }
                });
                // Handle color changed event
                mpClient.onColorChanged((data) => {
                    console.log('Color changed:', data);
                    if (currentRoomCode) {
                        updatePlayersList(data.players, mySocketId);
                        // Save my color ONLY after the server confirms it
                        const myPlayerData = data.players.find(p => p.id === mySocketId);
                        if (myPlayerData && myPlayerData.color) {
                            myPlayerColor = myPlayerData.color;
                            sessionStorage.setItem('myPlayerColor', myPlayerData.color);
                        }
                    }
                    selectedPlayerIdForColor = null;
                });
                // Handle color change failed event
                mpClient.onColorChangeFailed((data) => {
                    console.log('Color change failed:', data);
                    alert(data.message || 'Не вдалося змінити колір');
                    // The rejected color was NOT saved locally, so server/session stay consistent.
                    // Clear the pending selection so the player can open the modal again.
                    selectedPlayerIdForColor = null;
                });
                // Handle player left event
                mpClient.onPlayerLeft((data) => {
                    console.log('Player left:', data);
                    if (currentRoomCode) {
                        updatePlayersList(data.players, mySocketId);
                        // Ensure start game button is visible for host
                        const startGameBtn = document.getElementById('startGameBtn');
                        if (startGameBtn && startGameBtn.style.display === 'none') {
                            startGameBtn.style.display = 'inline-block';
                        }
                    }
                });
                // Handle room closed (host left)
                mpClient.onRoomClosed((data) => {
                    // Immediately hide all room modals and return to lobby
                    document.getElementById('roomCreatedModal').style.display = 'none';
                    document.getElementById('joinRoomModal').style.display = 'none';
                    document.getElementById('multiplayerLobbyModal').style.display = 'flex';
                    // Immediately refresh rooms list to remove closed room
                    loadRoomsList();
                    // Log to console instead of blocking alert
                    console.log('Кімната закрита:', data.message || 'Хозяїн вийшов');
                });



// Auto-refresh rooms list when it changes
                mpClient.onRoomsList((rooms) => {
                    console.log('Rooms list updated:', rooms);
                    // Only update if lobby is currently visible
                    if (document.getElementById('multiplayerLobbyModal').style.display === 'flex') {
                        const roomsList = document.getElementById('roomsList');
                        if (rooms.length === 0) {
                            roomsList.innerHTML = '<div style="color: #666; text-align: center; padding: 20px;">Немає активних кімнат</div>';
                        } else {
                            roomsList.innerHTML = rooms.map(room => {
                                const isInGame = room.status === 'in-game';
                                const statusText = isInGame ? 'У грі' : 'Очікування';
                                const statusColor = isInGame ? '#e74c3c' : '#27ae60';
                                const opacity = isInGame ? '0.5' : '1';
                                
                                return `
                                <div class="room-item" data-code="${room.code}" data-status="${room.status || 'waiting'}" style="padding: 10px; background: rgba(255,255,255,${isInGame ? '0.03' : '0.05'}); border-radius: 6px; margin-bottom: 8px; cursor: ${isInGame ? 'not-allowed' : 'pointer'}; border: 1px solid ${isInGame ? 'rgba(231,76,60,0.3)' : 'rgba(243,156,18,0.2)'}; opacity: ${opacity};">
                                    <div style="font-weight: bold; color: ${isInGame ? '#666' : '#f39c12'};">${escapeRoomName(room.name)}</div>
                                    <div style="font-size: 0.85em; color: #aaa;">Гравці: ${room.players}/${room.maxPlayers}</div>
                                    <div style="font-size: 0.75em; color: ${statusColor}; margin-top: 2px;">● ${statusText}</div>
                                </div>
                            `;
                            }).join('');
                            
                            // Re-add click handlers to room items
                            document.querySelectorAll('.room-item').forEach(item => {
                                item.addEventListener('click', () => {
                                    const status = item.getAttribute('data-status');
                                    if (status === 'in-game') {
                                        return; // Don't allow clicking on in-game rooms
                                    }
                                    // Show join room modal without auto-filling the code
                                    document.getElementById('multiplayerLobbyModal').style.display = 'none';
                                    document.getElementById('joinRoomModal').style.display = 'flex';
                                });
                            });
                        }
                    }
                });
            };
            
            console.log('Connecting to server:', serverUrl);
            
            return mpClient.connect(serverUrl)
                .then(() => {
                    console.log('Successfully connected to server');
                    setupEventHandlers();
                })
                .catch(err => {
                    console.error('Failed to connect to server:', err);
                    throw new Error('Не вдалося підключитися до сервера на ' + serverUrl + '.\n' + (err.message || err));
                });
        }
