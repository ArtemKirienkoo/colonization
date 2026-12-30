let matchmakingRoomCode = null;
;
let matchmakingPlayerColor = null;
;
function setupMatchmakingHandlers() {
            // Хендлери прив'язуються до ПОТОЧНОГО сокета. Повторний клік по кнопці
            // створює нове з'єднання (новий сокет) — тоді прив'язуємо заново;
            // якщо сокет той самий — НЕ дублюємо обробники (інакше подвійна навігація).
            if (!mpClient || !mpClient.socket) return;
            if (mpClient.socket.__mmHandlersBound) return;
            mpClient.socket.__mmHandlersBound = true;

            // Handle matchmaking queued
            mpClient.socket.on('matchmaking-queued', (data) => {
                console.log('[matchmaking] Queued:', data);
                document.getElementById('matchmakingMessage').textContent = data.message || 'Пошук противника...';
                document.getElementById('queueCount').textContent = data.queueSize || 1;
            });

            // Handle matchmaking found
            mpClient.socket.on('matchmaking-found', (data) => {
                console.log('[matchmaking] Found opponent:', data);

                matchmakingRoomCode = data.roomCode;
                matchmakingPlayerColor = data.yourColor;
                if (data.rejoinToken) {
                    sessionStorage.setItem('multiplayerRejoinRoomCode', data.roomCode);
                    sessionStorage.setItem('multiplayerRejoinToken', data.rejoinToken);
                }

                // Hide search modal, show found modal
                document.getElementById('matchmakingModal').style.display = 'none';
                document.getElementById('matchmakingFoundModal').style.display = 'flex';

                // Update UI with player info
                const colorMap = {
                    'red': '#e74c3c',
                    'blue': '#3498db',
                    'yellow': '#f1c40f',
                    'green': '#27ae60'
                };

                document.getElementById('yourColorBox').style.background = colorMap[data.yourColor] || '#888';
                document.getElementById('yourPlayerColor').textContent = data.yourColor === 'red' ? 'Червоний' : 'Синій';

                document.getElementById('opponentColorBox').style.background = colorMap[data.opponent.color] || '#888';
                document.getElementById('opponentPlayerName').textContent = data.opponent.name;
                document.getElementById('opponentPlayerColor').textContent = data.opponent.color === 'red' ? 'Червоний' : 'Синій';

                // Store data for game page
                sessionStorage.setItem('matchmakingRoomCode', data.roomCode);
                sessionStorage.setItem('matchmakingPlayerColor', data.yourColor);
                sessionStorage.setItem('matchmakingOpponent', JSON.stringify(data.opponent));

                // Navigate to game page after showing found modal briefly
                setTimeout(() => {
                    document.getElementById('loading').classList.add('active');
                    window.location.href = 'index.html?mode=matchmaking&code=' + data.roomCode;
                }, 2000);
            });

            // Handle matchmaking game started
            mpClient.socket.on('matchmaking-game-started', (data) => {
                console.log('[matchmaking] Game started:', data);

                // Store game data
                sessionStorage.setItem('matchmakingRoomCode', data.roomCode);
                sessionStorage.setItem('matchmakingPlayers', JSON.stringify(data.players));
                sessionStorage.setItem('matchmakingMapSeed', JSON.stringify(data.mapSeed));
            });

            // Handle matchmaking left
            mpClient.socket.on('matchmaking-left', (data) => {
                console.log('[matchmaking] Left queue:', data);
                document.getElementById('matchmakingModal').style.display = 'none';
            });

            // Сервер знайшов незавершену катку гравця замість постановки у чергу
            // (відповідь на find-active-room / join-matchmaking) — повертаємось у неї
            mpClient.socket.on('active-room-found', (data) => {
                console.log('[matchmaking] Active room found, returning to game:', data);
                if (!data || !data.roomCode) return;
                sessionStorage.setItem('matchmakingRoomCode', data.roomCode);
                if (data.color) sessionStorage.setItem('matchmakingPlayerColor', data.color);
                document.getElementById('matchmakingModal').style.display = 'none';
                document.getElementById('loading').classList.add('active');
                window.location.href = 'index.html?mode=matchmaking&code=' + encodeURIComponent(data.roomCode);
            });
        }
