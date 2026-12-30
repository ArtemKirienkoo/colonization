// Спільний стан сховища акаунтів та SMTP-транспорту (єдиний інстанс на процес).
const storageState = {
    accountsCollection: null,
    smtpTransport: null
};

module.exports = { storageState };
