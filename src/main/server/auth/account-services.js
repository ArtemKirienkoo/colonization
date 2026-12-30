// Фасад сервісів акаунтів: збирає сховище, сесії, пошту та reset-утиліти.
const { storageState } = require('./storage-state');
const storage = require('./account-storage');
const sessions = require('./account-sessions');
const mailer = require('./mailer');
const resets = require('./password-reset');

function createAccountServices(dependencies = {}) {
    if (dependencies.accountsCollection !== undefined) {
        storageState.accountsCollection = dependencies.accountsCollection;
    }
    sessions.setPresenceMaps(dependencies.presenceBySocket, dependencies.socketsByPlayer);

    const sendResetCodeEmail = dependencies.sendResetCodeEmail || mailer.sendResetCodeEmail;
    if (dependencies.sendResetCodeEmail) mailer.setSendResetCodeEmailOverride(dependencies.sendResetCodeEmail);

    const services = {
        accountSessions: sessions.accountSessions,
        getAccountsCollection: storage.getAccountsCollection,
        generateRandomNick: storage.generateRandomNick,
        initAccountsStorage: storage.initAccountsStorage,
        parseMailFrom: mailer.parseMailFrom,
        normalizeEmail: resets.normalizeEmail,
        isValidEmail: resets.isValidEmail,
        generateResetCode: resets.generateResetCode,
        hashResetCode: resets.hashResetCode,
        safeEqualStr: resets.safeEqualStr,
        getSmtpTransport: mailer.getSmtpTransport,
        sendResetCodeEmail,
        findAccountByEmail: storage.findAccountByEmail,
        createAccountSession: sessions.createAccountSession,
        getAuthenticatedAccountId: sessions.getAuthenticatedAccountId,
        findAccountByNick: storage.findAccountByNick,
        friendOnlineState: sessions.friendOnlineState
    };

    storage.initAccountsStorage(dependencies.accountsCollection ? { accountsCollection: dependencies.accountsCollection } : {})
        .catch(err => console.error('[auth] initAccountsStorage error:', err.message));

    return services;
}

module.exports = { createAccountServices };
