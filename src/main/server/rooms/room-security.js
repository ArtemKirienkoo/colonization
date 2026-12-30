const crypto = require('crypto');

const ROOM_CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 12;
const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_CHARACTERS}]{${ROOM_CODE_LENGTH}}$`);
const PLAYER_COLORS = new Set(['red', 'blue', 'yellow', 'green']);

function generateRoomCode() {
    let code = '';
    for (let index = 0; index < ROOM_CODE_LENGTH; index++) {
        code += ROOM_CODE_CHARACTERS[crypto.randomInt(ROOM_CODE_CHARACTERS.length)];
    }
    return code;
}

function generateUniqueRoomCode(rooms) {
    let code;
    do {
        code = generateRoomCode();
    } while (rooms.has(code));
    return code;
}

function isValidRoomCode(roomCode) {
    return typeof roomCode === 'string' && ROOM_CODE_PATTERN.test(roomCode);
}

function isValidMaxPlayers(maxPlayers) {
    return Number.isInteger(maxPlayers) && maxPlayers >= 2 && maxPlayers <= 4;
}

function isAllowedPlayerColor(color) {
    return PLAYER_COLORS.has(color);
}

function isRoomPlayer(room, socketId) {
    return !!room && Array.isArray(room.players) && room.players.some(player => player.id === socketId);
}

function areAllMatchmakingPlayersReady(room) {
    return !!room &&
        Array.isArray(room.players) &&
        room.players.length > 0 &&
        room.players.every(player => room.matchmakingReady instanceof Set && room.matchmakingReady.has(player.id));
}

module.exports = {
    generateUniqueRoomCode,
    isValidRoomCode,
    isValidMaxPlayers,
    isAllowedPlayerColor,
    isRoomPlayer,
    areAllMatchmakingPlayersReady
};
