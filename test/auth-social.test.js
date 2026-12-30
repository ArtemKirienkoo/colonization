'use strict';

// Інтеграційний тест auth + social хендлерів рефактореного сервера.
// Використовує реальні auth-crypto / account-sessions / password-reset модулі
// та мінімальну in-memory колекцію з операторами Mongo, яких вживають хендлери.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createAccountServices } = require('../src/main/server/auth/account-services');
const { storageState } = require('../src/main/server/auth/storage-state');
const authCrypto = require('../src/main/server/auth/auth-crypto');
const { registerAuthHandlers } = require('../src/main/server/auth/handlers/auth-handlers');
const { registerSocialHandlers } = require('../src/main/server/social/social-handlers');
const mailer = require('../src/main/server/auth/mailer');

// ---------------------------------------------------------------------------
// Minimal Mongo-like collection
// ---------------------------------------------------------------------------
function getPath(obj, p) {
    return p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj, p, v) {
    const parts = p.split('.');
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
        o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = v;
}
function matchValue(docVal, cond) {
    const isOp = cond && typeof cond === 'object' && !Array.isArray(cond) &&
        Object.keys(cond).some(k => k.startsWith('$') && k !== '$options');
    if (Array.isArray(docVal) && !(cond instanceof RegExp) && !isOp) {
        return docVal.some(v => v === cond);
    }
    if (Array.isArray(docVal) && isOp) return docVal.some(v => matchValue(v, cond));
    if (cond instanceof RegExp) return cond.test(String(docVal == null ? '' : docVal));
    if (isOp) {
        for (const [op, arg] of Object.entries(cond)) {
            if (op === '$options') continue;
            switch (op) {
                case '$eq': if (docVal !== arg) return false; break;
                case '$ne': if (docVal === arg) return false; break;
                case '$in': if (!arg.includes(docVal)) return false; break;
                case '$lte': if (!(docVal <= arg)) return false; break;
                case '$lt': if (!(docVal < arg)) return false; break;
                case '$gte': if (!(docVal >= arg)) return false; break;
                case '$gt': if (!(docVal > arg)) return false; break;
                case '$exists': if (arg ? docVal === undefined : docVal !== undefined) return false; break;
                case '$regex': if (!new RegExp(arg, cond.$options || '').test(String(docVal == null ? '' : docVal))) return false; break;
                default: throw new Error('unsupported query operator ' + op);
            }
        }
        return true;
    }
    return docVal === cond;
}
function matchDoc(doc, query) {
    if (!query || Object.keys(query).length === 0) return true;
    for (const [key, cond] of Object.entries(query)) {
        if (key === '$or') { if (!cond.some(q => matchDoc(doc, q))) return false; continue; }
        if (key === '$and') { if (!cond.every(q => matchDoc(doc, q))) return false; continue; }
        if (!matchValue(getPath(doc, key), cond)) return false;
    }
    return true;
}
function applyUpdate(doc, update, query) {
    if (update.$set) {
        for (const [key, val] of Object.entries(update.$set)) {
            if (key.endsWith('.$')) {
                const arrPath = key.slice(0, -2);
                const arr = getPath(doc, arrPath);
                const wanted = query ? query[arrPath] : undefined;
                const idx = Array.isArray(arr) ? arr.findIndex(x => x === wanted) : -1;
                if (idx >= 0) arr[idx] = val;
            } else setPath(doc, key, val);
        }
    }
    if (update.$pull) {
        for (const [field, criterion] of Object.entries(update.$pull)) {
            const arr = doc[field];
            if (!Array.isArray(arr)) continue;
            for (let i = arr.length - 1; i >= 0; i--) if (matchDoc(arr[i], criterion)) arr.splice(i, 1);
        }
    }
    if (update.$addToSet) {
        for (const [field, val] of Object.entries(update.$addToSet)) {
            if (!Array.isArray(doc[field])) doc[field] = [];
            const vals = val && typeof val === 'object' && val.$each ? val.$each : [val];
            for (const v of vals) if (!doc[field].some(x => JSON.stringify(x) === JSON.stringify(v))) doc[field].push(v);
        }
    }
    if (update.$push) {
        for (const [field, spec] of Object.entries(update.$push)) {
            if (!Array.isArray(doc[field])) doc[field] = [];
            const each = spec && spec.$each ? spec.$each : [spec];
            doc[field].push(...each);
            if (spec && typeof spec.$slice === 'number') {
                const n = spec.$slice;
                doc[field] = n < 0 ? doc[field].slice(n) : doc[field].slice(0, n);
            }
        }
    }
}
function createFakeCollection(initial = []) {
    const docs = initial;
    return {
        docs,
        async findOne(q) { return docs.find(d => matchDoc(d, q)) || null; },
        find(q) { return { async toArray() { return docs.filter(d => matchDoc(d, q)); } }; },
        async insertOne(doc) { docs.push(doc); return { insertedId: doc._id || null }; },
        async updateOne(q, u) {
            const d = docs.find(x => matchDoc(x, q));
            if (!d) return { matchedCount: 0, modifiedCount: 0 };
            applyUpdate(d, u, q);
            return { matchedCount: 1, modifiedCount: 1 };
        },
        async updateMany(q, u) {
            const matched = docs.filter(x => matchDoc(x, q));
            for (const d of matched) applyUpdate(d, u, q);
            return { matchedCount: matched.length, modifiedCount: matched.length };
        },
        aggregate(pipeline) {
            return {
                async toArray() {
                    let res = docs.slice();
                    for (const stage of pipeline) {
                        if (stage.$match) res = res.filter(d => matchDoc(d, stage.$match));
                        else if (stage.$limit) res = res.slice(0, stage.$limit);
                        else if (stage.$sample) {
                            const size = stage.$sample.size;
                            res = res.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, size);
                        } else if (stage.$project) {
                            res = res.map(d => {
                                const o = {};
                                for (const [k, v] of Object.entries(stage.$project)) if (v === 1 && k !== '_id') o[k] = d[k];
                                return o;
                            });
                        }
                    }
                    return res;
                }
            };
        }
    };
}

// ---------------------------------------------------------------------------
// Socket / wiring harness
// ---------------------------------------------------------------------------
function createHarness(col) {
    const presenceBySocket = new Map();
    const socketsByPlayer = new Map();
    const ioEmits = [];
    const io = { to(sid) { return { emit(ev, p) { ioEmits.push({ sid, ev, p }); } }; } };
    const sentMails = [];
    const services = createAccountServices({
        accountsCollection: col,
        presenceBySocket,
        socketsByPlayer,
        sendResetCodeEmail: async (email, code) => { sentMails.push({ email, code }); return { sent: true }; }
    });
    const deps = { ...services, ...authCrypto, io, socketsByPlayer, presenceBySocket };

    function makeClient(name) {
        const handlers = new Map();
        const emits = [];
        const socket = {
            id: 'sock-' + name,
            data: {},
            on(ev, fn) {
                if (!handlers.has(ev)) handlers.set(ev, []);
                handlers.get(ev).push(fn);
            },
            emit(ev, payload) { emits.push({ ev, payload }); }
        };
        registerAuthHandlers(socket, deps);
        registerSocialHandlers(socket, deps);
        return {
            socket, emits,
            async call(ev, payload) {
                const fns = handlers.get(ev) || [];
                for (const fn of fns) await fn(payload);
            },
            result(name) {
                for (let i = emits.length - 1; i >= 0; i--) if (emits[i].ev === name) return emits[i].payload;
                return undefined;
            }
        };
    }
    return { col, ioEmits, sentMails, socketsByPlayer, presenceBySocket, makeClient };
}

test('auth + social: register/login/nick/friends/email/reset full flow', async (t) => {
    const col = createFakeCollection();
    const h = createHarness(col);
    t.after(() => {
        storageState.accountsCollection = null;
        mailer.setSendResetCodeEmailOverride(null);
    });

    const A = h.makeClient('A');
    const B = h.makeClient('B');
    const C = h.makeClient('C');

    // ---- register ----
    await A.call('auth-register', { login: 'alice', password: 'pass1234' });
    const regA = A.result('auth-register-result');
    assert.equal(regA.success, true);
    assert.match(regA.sessionToken, /^[a-f0-9]{64}$/);
    const idA = regA.playerId;
    const tokenA = regA.sessionToken;

    await B.call('auth-register', { login: 'bob', password: 'pass1234', email: 'bob@example.com' });
    const regB = B.result('auth-register-result');
    assert.equal(regB.success, true);
    const idB = regB.playerId;
    const tokenB = regB.sessionToken;

    await C.call('auth-register', { login: 'carol', password: 'pass1234' });
    const regC = C.result('auth-register-result');
    assert.equal(regC.success, true);
    const idC = regC.playerId;

    // duplicate login rejected
    const A2 = h.makeClient('A2');
    await A2.call('auth-register', { login: 'alice', password: 'pass1234' });
    assert.equal(A2.result('auth-register-result').success, false);

    // ---- login ----
    await B.call('auth-login', { login: 'bob', password: 'wrong' });
    assert.equal(B.result('auth-login-result').success, false);
    await B.call('auth-login', { login: 'bob', password: 'pass1234' });
    const loginB = B.result('auth-login-result');
    assert.equal(loginB.success, true);
    const tokenBlogin = loginB.sessionToken;

    // ---- validate ----
    await A.call('auth-validate', { sessionToken: tokenA });
    assert.equal(A.result('auth-validate-result').valid, true);
    await A.call('auth-validate', { sessionToken: 'deadbeef' });
    assert.equal(A.result('auth-validate-result').valid, false);

    // ---- change nick (server derives account from token, not client playerId) ----
    await A.call('auth-change-nick', { sessionToken: tokenA, newNick: 'Аліса' });
    assert.equal(A.result('auth-change-nick-result').success, true);
    await B.call('auth-change-nick', { sessionToken: tokenB, newNick: 'Боб' });
    assert.equal(B.result('auth-change-nick-result').success, true);
    await C.call('auth-change-nick', { sessionToken: regC.sessionToken, newNick: 'Карол' });
    assert.equal(C.result('auth-change-nick-result').success, true);

    // invalid nick
    await A.call('auth-change-nick', { sessionToken: tokenA, newNick: '' });
    assert.equal(A.result('auth-change-nick-result').success, false);
    // no token
    await A.call('auth-change-nick', { newNick: 'Хакер' });
    assert.equal(A.result('auth-change-nick-result').success, false);

    // ---- friend request A -> B ----
    await A.call('friends-request', { sessionToken: tokenA, friendId: idB });
    assert.equal(A.result('friends-request-result').success, true);
    const bDoc = await col.findOne({ id: idB });
    assert.deepEqual(bDoc.requests, ['Аліса']);

    // duplicate request rejected
    await A.call('friends-request', { sessionToken: tokenA, friendId: idB });
    assert.equal(A.result('friends-request-result').success, false);

    // B sees incoming request
    await B.call('friends-get', { sessionToken: tokenBlogin });
    const fg = B.result('friends-get-result');
    assert.equal(fg.success, true);
    assert.deepEqual(fg.requests, [{ nick: 'Аліса' }]);

    // requests count
    await B.call('requests-count', { sessionToken: tokenBlogin });
    assert.equal(B.result('requests-count-result').count, 1);

    // ---- accept (the id: fr.id fix) ----
    h.socketsByPlayer.set(idA, new Set(['sid-A']));
    await B.call('friends-accept', { sessionToken: tokenBlogin, friendNick: 'Аліса' });
    const accept = B.result('friends-accept-result');
    assert.equal(accept.success, true, JSON.stringify(accept));
    const aAfterAccept = await col.findOne({ id: idA });
    const bAfterAccept = await col.findOne({ id: idB });
    assert.ok(aAfterAccept.friends.includes('Боб'));
    assert.ok(bAfterAccept.friends.includes('Аліса'));
    assert.equal(bAfterAccept.requests.length, 0);
    // push to sender A via io.to(sid)
    const acceptedPush = h.ioEmits.find(e => e.sid === 'sid-A' && e.ev === 'friends-accepted');
    assert.ok(acceptedPush, 'friends-accepted push expected');
    assert.equal(acceptedPush.p.friend.nick, 'Боб');

    // ---- nick change propagates into friends arrays (positional $) ----
    await A.call('auth-change-nick', { sessionToken: tokenA, newNick: 'АлісаНова' });
    assert.equal(A.result('auth-change-nick-result').success, true);
    const bAfterRename = await col.findOne({ id: idB });
    assert.ok(bAfterRename.friends.includes('АлісаНова'), 'friend nick should update in B list');
    assert.ok(!bAfterRename.friends.includes('Аліса'));

    // duplicate nick rejected (case-insensitive)
    await B.call('auth-change-nick', { sessionToken: tokenBlogin, newNick: 'алісанова' });
    const dupNick = B.result('auth-change-nick-result');
    assert.equal(dupNick.success, false);
    const bStill = await col.findOne({ id: idB });
    assert.equal(bStill.nick, 'Боб');

    // ---- decline flow with push nick (the `me` fix) ----
    await C.call('friends-request', { sessionToken: regC.sessionToken, friendId: idB });
    assert.equal(C.result('friends-request-result').success, true);
    h.socketsByPlayer.set(idC, new Set(['sid-C']));
    await B.call('friends-decline', { sessionToken: tokenBlogin, friendNick: 'Карол' });
    const decline = B.result('friends-decline-result');
    assert.equal(decline.success, true);
    const bAfterDecline = await col.findOne({ id: idB });
    assert.ok(!bAfterDecline.requests.includes('Карол'));
    const declinedPush = h.ioEmits.find(e => e.sid === 'sid-C' && e.ev === 'friends-declined');
    assert.ok(declinedPush, 'friends-declined push expected');
    assert.equal(declinedPush.p.friend.nick, 'Боб');

    // ---- friends list + remove ----
    await A.call('friends-get', { sessionToken: tokenA });
    const fgA = A.result('friends-get-result');
    assert.equal(fgA.success, true);
    assert.ok(fgA.friends.some(f => f.nick === 'Боб'));
    await A.call('friends-remove', { sessionToken: tokenA, friendNick: 'Боб' });
    assert.equal(A.result('friends-remove-result').success, true);
    const aAfterRemove = await col.findOne({ id: idA });
    assert.ok(!aAfterRemove.friends.includes('Боб'));

    // ---- email bind + uniqueness ----
    await A.call('account-bind-email', { sessionToken: tokenA, email: 'alice@example.com' });
    assert.equal(A.result('account-bind-email-result').success, true);
    await B.call('account-bind-email', { sessionToken: tokenBlogin, email: 'alice@example.com' });
    assert.equal(B.result('account-bind-email-result').success, false);
    await A.call('account-bind-email', { sessionToken: tokenA, email: 'not-an-email' });
    assert.equal(A.result('account-bind-email-result').success, false);

    // ---- user search / random aggregate ----
    await A.call('users-search', { sessionToken: tokenA, query: 'bob' });
    const us = A.result('users-search-result');
    assert.equal(us.success, true);
    assert.ok(Array.isArray(us.users));
    await A.call('users-random', { sessionToken: tokenA });
    const ur = A.result('users-random-result');
    assert.equal(ur.success, true);
    assert.ok(Array.isArray(ur.users));

    // ---- password reset ----
    await B.call('auth-forgot-password', { email: 'bob@example.com' });
    const forgot = B.result('auth-forgot-password-result');
    assert.equal(forgot.success, true, JSON.stringify(forgot));
    assert.equal(h.sentMails.length, 1);
    const code = h.sentMails[0].code;
    assert.match(code, /^\d{6}$/);

    await B.call('auth-verify-reset-code', { email: 'bob@example.com', code: '000000' });
    assert.equal(B.result('auth-verify-reset-code-result').success, false);
    await B.call('auth-verify-reset-code', { email: 'bob@example.com', code });
    const verified = B.result('auth-verify-reset-code-result');
    assert.equal(verified.success, true);
    const resetToken = verified.resetToken;

    await B.call('auth-reset-password-confirm', { resetToken, newPassword: 'newpass99' });
    assert.equal(B.result('auth-reset-password-confirm-result').success, true);

    // old password / old session invalid; new password works
    await B.call('auth-login', { login: 'bob', password: 'pass1234' });
    assert.equal(B.result('auth-login-result').success, false);
    await B.call('auth-validate', { sessionToken: tokenBlogin });
    assert.equal(B.result('auth-validate-result').valid, false);
    await B.call('auth-login', { login: 'bob', password: 'newpass99' });
    const relogin = B.result('auth-login-result');
    assert.equal(relogin.success, true);
    await B.call('auth-validate', { sessionToken: relogin.sessionToken });
    assert.equal(B.result('auth-validate-result').valid, true);

    // =======================================================================
    // DB UNAVAILABLE: every event answers exactly once (no silence / no double)
    // =======================================================================
    storageState.accountsCollection = null;
    const guardCases = [
        ['auth-register', { login: 'z', password: '1234' }, 'auth-register-result', p => p.success === false],
        ['auth-login', { login: 'bob', password: 'x' }, 'auth-login-result', p => p.success === false],
        ['auth-change-nick', { sessionToken: tokenA, newNick: 'X' }, 'auth-change-nick-result', p => p.success === false],
        ['auth-forgot-password', { email: 'bob@example.com' }, 'auth-forgot-password-result', p => p.success === false],
        ['auth-verify-reset-code', { email: 'bob@example.com', code: '123456' }, 'auth-verify-reset-code-result', p => p.success === false],
        ['auth-reset-password-confirm', { resetToken: 'x', newPassword: 'abcd' }, 'auth-reset-password-confirm-result', p => p.success === false],
        ['friends-get', { sessionToken: tokenA }, 'friends-get-result', p => p.success === false && Array.isArray(p.friends)],
        ['requests-count', { sessionToken: tokenA }, 'requests-count-result', p => p.success === false && p.count === 0],
        ['friends-request', { sessionToken: tokenA, friendId: idC }, 'friends-request-result', p => p.success === false],
        ['friends-accept', { sessionToken: tokenA, friendNick: 'Боб' }, 'friends-accept-result', p => p.success === false],
        ['friends-decline', { sessionToken: tokenA, friendNick: 'Боб' }, 'friends-decline-result', p => p.success === false],
        ['friends-remove', { sessionToken: tokenA, friendNick: 'Боб' }, 'friends-remove-result', p => p.success === false],
        ['users-search', { sessionToken: tokenA, query: 'ab' }, 'users-search-result', p => p.success === false && Array.isArray(p.users)],
        ['users-random', { sessionToken: tokenA }, 'users-random-result', p => p.success === false && Array.isArray(p.users)],
        ['account-bind-email', { sessionToken: tokenA, email: 'x@y.com' }, 'account-bind-email-result', p => p.success === false],
        ['auth-validate', { sessionToken: tokenA }, 'auth-validate-result', p => p.valid === false],
        ['auth-logout', { sessionToken: tokenA }, 'auth-logout-result', p => p.success === true]
    ];
    for (const [ev, payload, resultEv, check] of guardCases) {
        const before = A.emits.length;
        await A.call(ev, payload);
        const fresh = A.emits.slice(before);
        assert.equal(fresh.length, 1, `${ev}: expected exactly 1 emit, got ${fresh.length}: ${JSON.stringify(fresh.map(f => f.ev))}`);
        assert.equal(fresh[0].ev, resultEv, `${ev}: result event name`);
        assert.ok(check(fresh[0].payload), `${ev}: payload shape ${JSON.stringify(fresh[0].payload)}`);
    }
});
