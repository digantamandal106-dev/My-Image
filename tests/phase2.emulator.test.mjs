import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../frontend/package.json', import.meta.url)
);
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCredential,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut,
} = require('firebase/auth');
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  runTransaction,
  serverTimestamp,
  terminate,
} = require('firebase/firestore');

const PROJECT_ID = 'my-image-3468a';

function createClient(name) {
  const app = initializeApp(
    {
      apiKey: 'fake-api-key-for-emulator',
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID,
    },
    name
  );
  const auth = getAuth(app);
  const db = getFirestore(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

async function ensureUserDoc(db, user, fallbackName = null) {
  const userRef = doc(db, 'users', user.uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) {
      tx.set(userRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || fallbackName,
        photoURL: user.photoURL || null,
        plan: 'free',
        role: 'user',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.update(userRef, {
        email: user.email || snap.data().email || '',
        displayName: snap.data().displayName || user.displayName || fallbackName,
        photoURL: snap.data().photoURL || user.photoURL || null,
        updatedAt: serverTimestamp(),
      });
    }
  });
  return (await getDoc(userRef)).data();
}

test('Phase 2 Auth & Firestore Security Rules Emulator Suite', async (t) => {
  const clientA = createClient('client-a');
  const clientB = createClient('client-b');

  const emailA = `usera_${Date.now()}@example.com`;
  const passwordA = 'StrongPass123';
  const emailB = `userb_${Date.now()}@example.com`;
  const passwordB = 'StrongPass456';

  let uidA = '';
  let createdAtA = null;

  await t.test('1. Unauthenticated access to Firestore users/{uid} is denied', async () => {
    await assert.rejects(
      () => getDoc(doc(clientA.db, 'users', 'some-uid')),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () => getDocs(collection(clientA.db, 'users')),
      (err) => err.code === 'permission-denied'
    );
  });

  await t.test('2. New email registration + idempotent Firestore profile creation', async () => {
    const cred = await createUserWithEmailAndPassword(clientA.auth, emailA, passwordA);
    uidA = cred.user.uid;
    assert.ok(uidA);

    const profile = await ensureUserDoc(clientA.db, cred.user, 'Alice Tester');
    assert.equal(profile.uid, uidA);
    assert.equal(profile.email, emailA);
    assert.equal(profile.plan, 'free');
    assert.equal(profile.role, 'user');
    assert.equal(profile.status, 'active');
    assert.ok(profile.createdAt);
    createdAtA = profile.createdAt.toMillis();
  });

  await t.test('3. Duplicate email registration is rejected', async () => {
    await assert.rejects(
      () => createUserWithEmailAndPassword(clientB.auth, emailA, passwordA),
      (err) => err.code === 'auth/email-already-in-use'
    );
  });

  await t.test('4. Logout & incorrect password rejected & correct login succeeds', async () => {
    await signOut(clientA.auth);
    assert.equal(clientA.auth.currentUser, null);

    await assert.rejects(
      () => signInWithEmailAndPassword(clientA.auth, emailA, 'WrongPass999'),
      (err) =>
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password'
    );

    const cred = await signInWithEmailAndPassword(clientA.auth, emailA, passwordA);
    assert.equal(cred.user.uid, uidA);
  });

  await t.test('5. Password reset email succeeds on Auth emulator', async () => {
    await sendPasswordResetEmail(clientA.auth, emailA);
  });

  await t.test('6. Security rules prevent role, plan, status, and createdAt tampering', async () => {
    await assert.rejects(
      () => updateDoc(doc(clientA.db, 'users', uidA), { role: 'admin', updatedAt: serverTimestamp() }),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () => updateDoc(doc(clientA.db, 'users', uidA), { plan: 'enterprise', updatedAt: serverTimestamp() }),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () => updateDoc(doc(clientA.db, 'users', uidA), { status: 'suspended', updatedAt: serverTimestamp() }),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () => updateDoc(doc(clientA.db, 'users', uidA), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
      (err) => err.code === 'permission-denied'
    );
  });

  await t.test('7. Cross-user profile read/write is denied', async () => {
    const credB = await createUserWithEmailAndPassword(clientB.auth, emailB, passwordB);
    await ensureUserDoc(clientB.db, credB.user, 'Bob Tester');

    await assert.rejects(
      () => getDoc(doc(clientB.db, 'users', uidA)),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () => updateDoc(doc(clientB.db, 'users', uidA), { displayName: 'Hacked', updatedAt: serverTimestamp() }),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () =>
        setDoc(doc(clientB.db, 'users', 'forged-uid'), {
          uid: 'forged-uid',
          email: emailB,
          displayName: 'Forged',
          photoURL: null,
          plan: 'free',
          role: 'user',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );
  });

  await t.test('8. Default deny on other collections remains active', async () => {
    await assert.rejects(
      () => getDoc(doc(clientA.db, 'systemConfig', 'limits')),
      (err) => err.code === 'permission-denied'
    );
    await assert.rejects(
      () => setDoc(doc(clientA.db, 'apiKeys', 'key-1'), { ownerId: uidA }),
      (err) => err.code === 'permission-denied'
    );
  });

  await t.test('9. Google Sign-In & existing Google account prevent duplicate profile and preserve createdAt', async () => {
    await signOut(clientA.auth);
    const idToken = JSON.stringify({
      sub: `google-sub-${Date.now()}`,
      email: `google_${Date.now()}@example.com`,
      name: 'Google User',
      email_verified: true,
    });
    const googleCred = GoogleAuthProvider.credential(idToken);

    const firstSignIn = await signInWithCredential(clientA.auth, googleCred);
    const firstProfile = await ensureUserDoc(clientA.db, firstSignIn.user);
    assert.equal(firstProfile.plan, 'free');
    assert.equal(firstProfile.role, 'user');
    const firstCreatedAt = firstProfile.createdAt.toMillis();

    // Sign in again with the same Google account
    await signOut(clientA.auth);
    const secondSignIn = await signInWithCredential(clientA.auth, googleCred);
    assert.equal(secondSignIn.user.uid, firstSignIn.user.uid);
    const secondProfile = await ensureUserDoc(clientA.db, secondSignIn.user);
    assert.equal(secondProfile.createdAt.toMillis(), firstCreatedAt);
    assert.ok(createdAtA > 0);
  });

  t.after(async () => {
    await terminate(clientA.db);
    await terminate(clientB.db);
    await deleteApp(clientA.app);
    await deleteApp(clientB.app);
  });
});
