document.getElementById('newGameBtn').addEventListener('click', showGameModeModal);
;
document.getElementById('singlePlayerBtn').addEventListener('click', async () => {
            audioManager.playClickSound();

            // (1) Швидкий шлях: у поточній сесії є активна матчмейкінг-катка — одразу у неї
            const activeMatchCode = sessionStorage.getItem('matchmakingRoomCode');
            if (activeMatchCode) {
                // Гра активна — повертаємось в неї замість нового пошуку
                document.getElementById('loading').classList.add('active');
                window.location.href = 'index.html?mode=matchmaking&code=' + encodeURIComponent(activeMatchCode);
                return;
            }

            // Вікно пошуку показуємо одразу — у ньому ж видно статус перевірки
            document.getElementById('matchmakingModal').style.display = 'flex';
            const matchmakingMessage = document.getElementById('matchmakingMessage');
            if (matchmakingMessage) matchmakingMessage.textContent = 'Перевірка активної гри...';

            try {
                // Get cloud server URL
                const serverUrl = await getSelectedServerUrl();
                sessionStorage.setItem('serverUrl', serverUrl);

                // Connect to server
                await initMultiplayer(serverUrl);

                // Нік/аватар: акаунтний, інакше гостьовий
                let profileNick = 'Гравець';
                let avatar = 0;
                try {
                    const acc = JSON.parse(localStorage.getItem('playerAccount') || 'null');
                    profileNick = (acc && acc.nick) ? acc.nick : (localStorage.getItem('profileNick') || 'Гравець');
                    avatar = (acc && Number.isInteger(acc.avatar)) ? acc.avatar : 0;
                } catch (e) {}

                // (2) Серверний шлях: катка ще триває, але сесія нова (перезапуск
                // гри/вкладки) — питаємо сервер, чи є незавершена катка цього гравця.
                // Якщо є — сервер шле active-room-found і ми кидаємо гравця прямо у неї.
                const resumed = await new Promise((resolve) => {
                    let settled = false;
                    let guard = null;
                    const finish = (val) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(guard);
                        try { mpClient.socket.off('active-room-found', onFound); } catch (e) {}
                        try { mpClient.socket.off('no-active-room', onNone); } catch (e) {}
                        resolve(val);
                    };
                    const onFound = (data) => {
                        if (data && data.roomCode) {
                            sessionStorage.setItem('matchmakingRoomCode', data.roomCode);
                            if (data.color) sessionStorage.setItem('matchmakingPlayerColor', data.color);
                            finish(true);
                        } else {
                            finish(false);
                        }
                    };
                    const onNone = () => finish(false);
                    mpClient.socket.on('active-room-found', onFound);
                    mpClient.socket.on('no-active-room', onNone);
                    // Страхування: старий сервер без події find-active-room не відповість —
                    // через 8 с просто йдемо у звичайний пошук, щоб гравець не виснував
                    guard = setTimeout(() => finish(false), 8000);
                    mpClient.socket.emit('find-active-room', {
                        rejoinToken: sessionStorage.getItem('multiplayerRejoinToken')
                    });
                });

                if (resumed) {
                    console.log('[matchmaking] Resuming unfinished game');
                    if (matchmakingMessage) matchmakingMessage.textContent = 'Активну гру знайдено — повертаємось у катку...';
                    document.getElementById('loading').classList.add('active');
                    window.location.href = 'index.html?mode=matchmaking&code=' + encodeURIComponent(sessionStorage.getItem('matchmakingRoomCode'));
                    return;
                }

                // (3) Активної катки немає — звичайний пошук суперника
                // Setup matchmaking event handlers
                setupMatchmakingHandlers();

                if (matchmakingMessage) matchmakingMessage.textContent = 'Пошук противника...';
                const queueCountEl = document.getElementById('queueCount');
                if (queueCountEl) queueCountEl.textContent = '1';

                // Join matchmaking queue
                mpClient.socket.emit('join-matchmaking', {
                    playerName: profileNick,
                    avatar: avatar
                });
            } catch (err) {
                console.error('Failed to connect for matchmaking:', err);
                document.getElementById('matchmakingModal').style.display = 'none';
                alert('Не вдалося підключитися до сервера для пошуку гри.\n\n' + (err.message || err));
            }
        });
;
document.getElementById('playWithBotBtn').addEventListener('click', async () => {
            audioManager.playClickSound();
            try {
                // Бот грає на сервері як повноправний гравець (ті самі правила/валідація),
                // тому використовуємо звичайний multiplayer-потік із прапором withBot.
                const serverUrl = await getSelectedServerUrl();
                sessionStorage.setItem('serverUrl', serverUrl);
                await initMultiplayer(serverUrl);
                if (typeof mySocketId !== 'undefined' && mpClient && mpClient.socket) {
                    mySocketId = mpClient.socket.id;
                }
                const nick = (typeof getProfileNick === 'function' && getProfileNick()) ? getProfileNick() : 'Гравець';
                const avatar = (typeof getAvatarIndex === 'function' && getAvatarIndex()) ? getAvatarIndex() : 0;

                const data = await new Promise((resolve, reject) => {
                    const socket = mpClient.socket;
                    let timer;
                    const cleanup = () => {
                        clearTimeout(timer);
                        socket.off('room-created', onRoomCreated);
                        socket.off('create-room-error', onCreateRoomError);
                    };
                    const onRoomCreated = (roomData) => {
                        cleanup();
                        resolve(roomData);
                    };
                    const onCreateRoomError = (error) => {
                        cleanup();
                        reject(new Error(error && error.message
                            ? error.message
                            : 'Не вдалося створити кімнату з ботом'));
                    };
                    timer = setTimeout(() => {
                        cleanup();
                        reject(new Error('Не вдалося створити кімнату з ботом'));
                    }, 20000);
                    socket.on('room-created', onRoomCreated);
                    socket.on('create-room-error', onCreateRoomError);
                    socket.emit('create-room', {
                        roomName: 'Гра з ботом',
                        playerName: nick,
                        maxPlayers: 2,
                        avatar,
                        withBot: true
                    });
                });

                currentRoomCode = data.roomCode;
                isHost = true;
                // Синхронізуємо стан клієнта (він не проходив через createRoom()-promise).
                try {
                    mpClient.roomCode = data.roomCode;
                    mpClient.isHost = true;
                } catch (_) { /* noop */ }
                // КРИТИЧНО: ігрова сторінка після навігації робить rejoin-room,
                // а сервер пускає назад лише за валідним rejoinToken. Штатний
                // createRoom()-потік зберігає його сам; тут ми обійшли createRoom,
                // тому зберігаємо credential вручну (і через клієнт, і напряму).
                try {
                    if (data.rejoinToken) {
                        mpClient._storeRejoinCredential({
                            roomCode: data.roomCode,
                            token: data.rejoinToken
                        });
                        sessionStorage.setItem('multiplayerRejoinRoomCode', data.roomCode);
                        sessionStorage.setItem('multiplayerRejoinToken', data.rejoinToken);
                    } else {
                        console.warn('[play-with-bot] room-created без rejoinToken!');
                    }
                } catch (credErr) {
                    console.warn('[play-with-bot] не вдалося зберегти rejoin credential:', credErr);
                }
                try {
                    const me = data.players.find(p => p.id === (mySocketId || mpClient.socket.id));
                    if (me && me.color) {
                        myPlayerColor = me.color;
                        sessionStorage.setItem('myPlayerColor', me.color);
                    }
                } catch (_) { /* noop */ }

                // Хост стартує гру одразу; сервер уже додав бот-гравця й директор ним керує.
                // Надсилаємо напряму з roomCode (mpClient.startGame() міг би повернути через isHost).
                mpClient.socket.emit('start-game', { roomCode: data.roomCode });
                setTimeout(() => {
                    window.location.href = 'index.html?mode=multiplayer&host=true&code=' + currentRoomCode + '&bot=1';
                }, 700);
            } catch (err) {
                console.error('Play with bot failed:', err);
                alert('Не вдалося почати гру з ботом.\n\n' + ((err && err.message) ? err.message : err));
            }
        });
;
document.getElementById('multiplayerBtn').addEventListener('click', async () => {
            // Show loading state
            document.getElementById('multiplayerLobbyModal').style.display = 'flex';
            document.getElementById('connectionLoading').style.display = 'block';
            document.getElementById('roomsListContainer').style.display = 'none';

            // Start animated dots
            startLoadingAnimation();

            try {
                // Get cloud server URL (cloud-only multiplayer)
                const serverUrl = await getSelectedServerUrl();
                sessionStorage.setItem('serverUrl', serverUrl);

                await initMultiplayer(serverUrl);

                // Hide loading, show rooms
                document.getElementById('connectionLoading').style.display = 'none';
                document.getElementById('roomsListContainer').style.display = 'block';
                stopLoadingAnimation();
                loadRoomsList();
            } catch (err) {
                console.error('Failed to connect to server:', err);
                stopLoadingAnimation();
                alert('Не вдалося підключитися до сервера.\n\n' + (err.message || err) + '\n\nМожливі причини:\n' +
                    '1. Хмарний сервер (Render free tier) "прокидається" 30–60 секунд — зачекайте та спробуйте знову\n' +
                    '2. Перевірте з\'єднання з Інтернетом на вашому пристрої\n' +
                    '3. Брандмауер/антивірус може блокувати з\'єднання до сервера');
                document.getElementById('multiplayerLobbyModal').style.display = 'none';
            }
        });
;
document.getElementById('backFromMode').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('gameModeModal').style.display = 'none';
        });
;
document.getElementById('cancelMatchmakingBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            if (mpClient && mpClient.socket) {
                mpClient.socket.emit('leave-matchmaking');
            }
            document.getElementById('matchmakingModal').style.display = 'none';
        });
