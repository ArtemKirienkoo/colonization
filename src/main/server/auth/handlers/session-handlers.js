function registerAuthSessionHandlers(socket, dependencies) {
    const { accountSessions, getAccountsCollection, getAuthenticatedAccountId, hashAccountSession } = dependencies;

socket.on('auth-validate', async ({ sessionToken } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!playerId || !accountsCollection) {
            socket.emit('auth-validate-result', { valid: false });
            return;
        }
        try {
            const account = await accountsCollection.findOne({ id: playerId });
            if (!account) {
                accountSessions.delete(hashAccountSession(sessionToken));
                socket.emit('auth-validate-result', { valid: false });
                return;
            }
            socket.emit('auth-validate-result', {
                valid: true,
                playerId: account.id,
                nick: account.nick,
                login: account.login,
                cups: account.cups || 0,
                email: account.email || ''
            });
        } catch (error) {
            console.error('[auth] Validate error:', error.message);
            socket.emit('auth-validate-result', { valid: undefined });
        }
    });

socket.on('auth-logout', async ({ sessionToken } = {}) => {
        const accountsCollection = getAccountsCollection();
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!playerId) {
            socket.emit('auth-logout-result', { success: true });
            return;
        }

        if (!accountsCollection) {
            accountSessions.delete(hashAccountSession(sessionToken));
            socket.emit('auth-logout-result', { success: true });
            return;
        }
        const tokenHash = hashAccountSession(sessionToken);
        try {
            const result = await accountsCollection.updateOne(
                { id: playerId },
                { $pull: { sessionTokens: { tokenHash } } }
            );
            if (!result.matchedCount) throw new Error('Account not found while revoking session');
            accountSessions.delete(tokenHash);
            socket.emit('auth-logout-result', { success: true });
        } catch (error) {
            console.error('[auth] Logout error:', error.message);
            socket.emit('auth-logout-result', { success: false, error: 'Не вдалося вийти з акаунта' });
        }
    });
}

module.exports = { registerAuthSessionHandlers };
