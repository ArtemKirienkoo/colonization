function initMultiplayer() {
    const urlParams = getUrlParams();

    // Handle matchmaking mode
    if (urlParams.mode === 'matchmaking') {
        isMatchmakingMode = true;
        return initMatchmakingGame(urlParams);
    }

    if (urlParams.mode !== 'multiplayer') {
        console.log('Single player mode - skipping multiplayer init');
        // Start single player initial phase
        setTimeout(() => startSinglePlayerInitialPhase(), 500);
        return Promise.resolve();
    }

    mpClient = new MultiplayerClient();
    // Реєструємо всі обробники (визначені в index.html)
    registerMultiplayerHandlers(mpClient);

    // Get server URL from sessionStorage (set in splash.html)
    const serverUrl = sessionStorage.getItem('serverUrl') || 'https://colonization.onrender.com';
    console.log('Connecting to server:', serverUrl);

    return mpClient.connect(serverUrl)
        .then(() => {
            console.log('Successfully connected to server');
            mySocketId = mpClient.socket.id;

            // Нік: акаунтний, якщо є, інакше гостьовий (ті самі джерела, що й у splash).
            // Потрібен серверу, щоб на rejoin знайти САМЕ ЦЬОГО гравця і не створити дублікат.
            let profileNick = 'Гравець';
            try {
                const acc = JSON.parse(localStorage.getItem('playerAccount') || 'null');
                profileNick = (acc && acc.nick) ? acc.nick : (localStorage.getItem('profileNick') || 'Гравець');
            } catch (e) { /* ігноруємо — лишається дефолт */ }
            mpClient.playerName = profileNick;

            // Presence: акаунт у грі (жовтий кружечок у друзів)
            try {
                const acc = JSON.parse(localStorage.getItem('playerAccount'));
                if (acc && acc.playerId && mpClient.socket) {
                    mpClient.socket.emit('presence-online', { sessionToken: acc.sessionToken, inGame: true });
                }
            } catch (e) { console.warn('presence emit failed:', e); }

            // Set multiplayer flags before reading the player ID
            multiplayerClient = mpClient;
            isMultiplayer = true;
            isHost = urlParams.host;
            roomCode = urlParams.code;
            myPlayerId = mySocketId;
            console.log('My socket ID:', mySocketId, 'My player ID:', myPlayerId);

            // Rejoin the room after navigation
            if (urlParams.code) {
                mpClient.rejoinRoom(urlParams.code, urlParams.host, profileNick);
            }
        })
        .catch(err => {
            console.error('Failed to connect to server:', err);
            console.log('Continuing in single player mode');
        });
}
;
function initMatchmakingGame(urlParams) {
    console.log('Initializing matchmaking game');

    // Показуємо вікно завантаження (фон — дерев'яний стіл, напис гри + полоска).
    // Воно зникає, коли гра реально стартує (start-dice-phase / game-state-sync).
    showGameLoadingOverlay();

    mpClient = new MultiplayerClient();
    registerMultiplayerHandlers(mpClient);

    const serverUrl = sessionStorage.getItem('serverUrl') || 'https://colonization.onrender.com';
    const roomCodeFromUrl = urlParams.code || sessionStorage.getItem('matchmakingRoomCode');

    return mpClient.connect(serverUrl)
        .then(() => {
            console.log('Connected to server for matchmaking');
            mySocketId = mpClient.socket.id;

            let profileNick = 'Гравець';
            try {
                const acc = JSON.parse(localStorage.getItem('playerAccount') || 'null');
                profileNick = (acc && acc.nick) ? acc.nick : (localStorage.getItem('profileNick') || 'Гравець');
            } catch (e) {}
            mpClient.playerName = profileNick;

            // Set multiplayer flags
            multiplayerClient = mpClient;
            isMultiplayer = true;
            isHost = sessionStorage.getItem('matchmakingPlayerColor') === 'red'; // First player (red) is host
            roomCode = roomCodeFromUrl;
            myPlayerId = mySocketId;

            // Колір у матчмейкінгу фіксований (red/blue). Беремо його зі СВІЖОГО
            // matchmakingPlayerColor (виставляється подією matchmaking-found), а не
            // зі старого 'myPlayerColor' попередньої катки — інакше після «Новий
            // суперник» гравець бачив у грі колір попереднього матчу.
            const storedMmColor = sessionStorage.getItem('matchmakingPlayerColor');
            if (storedMmColor) {
                myPlayerColor = storedMmColor;
                sessionStorage.setItem('myPlayerColor', myPlayerColor);
            }

            // Запам'ятаємо код кімнати, щоб повернутись в неї при повторному вході в режим
            if (roomCodeFromUrl) {
                sessionStorage.setItem('matchmakingRoomCode', roomCodeFromUrl);
                sessionStorage.setItem('matchmakingPlayerColor', isHost ? 'red' : 'blue');
            }

            console.log('Matchmaking - isHost:', isHost, 'roomCode:', roomCodeFromUrl);

            // Rejoin the matchmaking room
            if (roomCodeFromUrl) {
                mpClient.rejoinRoom(roomCodeFromUrl, isHost, profileNick);
            }

            // Setup matchmaking-specific handlers
            setupMatchmakingGameHandlers();
        })
        .catch(err => {
            console.error('Failed to connect for matchmaking game:', err);
            alert('Не вдалося підключитися до сервера. Повертаємось у меню.');
            window.location.href = 'splash.html';
        });
}
