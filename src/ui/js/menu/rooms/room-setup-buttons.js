document.getElementById('createRoomBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('multiplayerLobbyModal').style.display = 'none';
            document.getElementById('createRoomModal').style.display = 'flex';
        });
;
document.getElementById('maxPlayersSelect').addEventListener('input', (e) => {
            document.getElementById('maxPlayersValue').textContent = e.target.value;
        });
;
document.getElementById('confirmCreateRoom').addEventListener('click', () => {
            audioManager.playClickSound();
            const roomName = document.getElementById('roomNameInput').value || 'Моя кімната';
            const maxPlayers = parseInt(document.getElementById('maxPlayersSelect').value) || 4;
            
            mpClient.createRoom(roomName, getProfileNick(), maxPlayers, undefined, getAvatarIndex()).then(data => {
                currentRoomCode = data.roomCode;
                isHost = true;
                document.getElementById('createRoomModal').style.display = 'none';
                document.getElementById('roomCodeDisplay').textContent = data.roomCode;
                // Show host with color button immediately
                updatePlayersList(data.players, mySocketId);
                // Save host's color from server response
                const myPlayerData = data.players.find(p => p.id === mySocketId);
                if (myPlayerData && myPlayerData.color) {
                    myPlayerColor = myPlayerData.color;
                    sessionStorage.setItem('myPlayerColor', myPlayerData.color);
                }
                document.getElementById('roomCreatedModal').style.display = 'flex';
            }).catch(err => {
                // Check if it's a duplicate room name error
                if (err.message && err.message.includes('вже існує')) {
                    alert('Кімната з такою назвою вже існує! Будь ласка, виберіть іншу назву.');
                } else {
                    alert('Помилка створення кімнати: ' + err);
                }
            });
        });
;
document.getElementById('backFromCreateRoom').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('createRoomModal').style.display = 'none';
            document.getElementById('multiplayerLobbyModal').style.display = 'flex';
        });
;
document.getElementById('startGameBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            mpClient.startGame();

            document.getElementById('loading').classList.add('active');
            setTimeout(() => {
                window.location.href = 'index.html?mode=multiplayer&host=true&code=' + currentRoomCode;
            }, 500);
            // ===== КІНЕЦЬ ВСТАВКИ =====
        });
