const { createPlayerIdentityServices } = require('./lifecycle/player-identity');
const { createDisconnectTimerServices } = require('./lifecycle/disconnect-timers');
const { createRoomClosingServices } = require('./lifecycle/room-closing');

function createRoomLifecycleServices(dependencies) {
    const identity = createPlayerIdentityServices(dependencies);
    const timers = createDisconnectTimerServices(dependencies);
    const closing = createRoomClosingServices({
        ...dependencies,
        clearAllDisconnectTimersForRoom: timers.clearAllDisconnectTimersForRoom
    });

    return {
        issueRejoinToken: identity.issueRejoinToken,
        normalizeDisplayName: identity.normalizeDisplayName,
        clearDisconnectTimer: timers.clearDisconnectTimer,
        clearAllDisconnectTimersForRoom: timers.clearAllDisconnectTimersForRoom,
        hasPendingDisconnectTimers: timers.hasPendingDisconnectTimers,
        closeRoomAutomatically: closing.closeRoomAutomatically,
        scheduleDisconnectTimeout: closing.scheduleDisconnectTimeout,
        remapPlayerIdEverywhere: identity.remapPlayerIdEverywhere,
        pruneGhostPlayerEntries: identity.pruneGhostPlayerEntries
    };
}

module.exports = { createRoomLifecycleServices };
