import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const rootRequire = createRequire(import.meta.url);
const require = createRequire(
  new URL('../frontend/package.json', import.meta.url)
);
const { FieldValue } = rootRequire('firebase-admin/firestore');
const { adminDb } = rootRequire('../api/_lib/firebaseAdmin.js');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
} = require('firebase/auth');
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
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

test('Phase 3 Cloudinary Metadata & Firestore Security Rules Suite', async (t) => {
  const clientA = createClient('p3-cld-a');
  const clientB = createClient('p3-cld-b');
  const unauthClient = createClient('p3-cld-unauth');

  const ts = Date.now();
  const credA = await createUserWithEmailAndPassword(
    clientA.auth,
    `cld_a_${ts}@example.com`,
    'StrongPass123'
  );
  const credB = await createUserWithEmailAndPassword(
    clientB.auth,
    `cld_b_${ts}@example.com`,
    'StrongPass456'
  );
  const uidA = credA.user.uid;
  const uidB = credB.user.uid;

  const imgJpgId = `jpg-${ts}`;
  const imgPngId = `png-${ts}`;
  const imgWebpId = `webp-${ts}`;
  const imgPrivId = `priv-${ts}`;

  await t.test('1. Unauthenticated metadata creation is rejected', async () => {
    await assert.rejects(
      () =>
        setDoc(doc(unauthClient.db, 'images', `unauth-${ts}`), {
          imageId: `unauth-${ts}`,
          ownerId: uidA,
          name: 'unauth.png',
          publicId: `users/${uidA}/images/unauth-${ts}`,
          url: 'https://res.cloudinary.com/demo/image/upload/sample.png',
          contentType: 'image/png',
          size: 1024,
          visibility: 'public',
          deliveryType: 'upload',
          provider: 'cloudinary',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );
  });

  assert.ok(
    process.env.FIRESTORE_EMULATOR_HOST,
    'FIRESTORE_EMULATOR_HOST must be set before seeding emulator test fixtures.'
  );

  await t.test('2. Direct client-side metadata creation by authenticated User A is rejected', async () => {
    const publicPayload = {
      imageId: imgJpgId,
      ownerId: uidA,
      name: 'photo.jpg',
      publicId: `users/${uidA}/images/${imgJpgId}`,
      url: `https://res.cloudinary.com/demo/image/upload/users/${uidA}/images/${imgJpgId}`,
      contentType: 'image/jpeg',
      size: 2048,
      visibility: 'public',
      deliveryType: 'upload',
      provider: 'cloudinary',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const privatePayload = {
      imageId: imgPrivId,
      ownerId: uidA,
      name: 'secret.png',
      publicId: `users/${uidA}/images/${imgPrivId}`,
      url: null,
      contentType: 'image/png',
      size: 512,
      visibility: 'private',
      deliveryType: 'private',
      provider: 'cloudinary',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await assert.rejects(
      () => setDoc(doc(clientA.db, 'images', imgJpgId), publicPayload),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () => setDoc(doc(clientA.db, 'images', imgPrivId), privatePayload),
      (err) => err.code === 'permission-denied'
    );

    // Seed server-mediated fixtures via Admin SDK (emulator only) for read/update/delete tests.
    const fixtures = [
      { id: imgJpgId, name: 'photo.jpg', type: 'image/jpeg', size: 2048, visibility: 'public', deliveryType: 'upload' },
      { id: imgPngId, name: 'graphic.png', type: 'image/png', size: 4096, visibility: 'public', deliveryType: 'upload' },
      { id: imgWebpId, name: 'modern.webp', type: 'image/webp', size: 1024, visibility: 'public', deliveryType: 'upload' },
      { id: imgPrivId, name: 'secret.png', type: 'image/png', size: 512, visibility: 'private', deliveryType: 'private' },
    ];

    for (const f of fixtures) {
      const publicId = `users/${uidA}/images/${f.id}`;
      await adminDb.collection('images').doc(f.id).set({
        imageId: f.id,
        ownerId: uidA,
        name: f.name,
        publicId,
        url: f.visibility === 'private' ? null : `https://res.cloudinary.com/demo/image/upload/${publicId}`,
        contentType: f.type,
        size: f.size,
        visibility: f.visibility,
        deliveryType: f.deliveryType,
        provider: 'cloudinary',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const snap = await getDoc(doc(clientA.db, 'images', imgJpgId));
    assert.equal(snap.exists(), true);
    assert.equal(snap.data().ownerId, uidA);
    assert.equal(snap.data().deliveryType, 'upload');
  });

  await t.test('3. Invalid MIME, >5 MB size, non-Cloudinary URL, and mismatched publicId are rejected', async () => {
    await assert.rejects(
      () =>
        setDoc(doc(clientA.db, 'images', `bad-mime-${ts}`), {
          imageId: `bad-mime-${ts}`,
          ownerId: uidA,
          name: 'bad.txt',
          publicId: `users/${uidA}/images/bad-mime-${ts}`,
          url: 'https://res.cloudinary.com/demo/raw/upload/bad.txt',
          contentType: 'text/plain',
          size: 100,
          visibility: 'public',
          deliveryType: 'upload',
          provider: 'cloudinary',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () =>
        setDoc(doc(clientA.db, 'images', `bad-url-${ts}`), {
          imageId: `bad-url-${ts}`,
          ownerId: uidA,
          name: 'spoof.png',
          publicId: `users/${uidA}/images/bad-url-${ts}`,
          url: 'https://evil.example.com/spoof.png',
          contentType: 'image/png',
          size: 100,
          visibility: 'public',
          deliveryType: 'upload',
          provider: 'cloudinary',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () =>
        setDoc(doc(clientA.db, 'images', `big-${ts}`), {
          imageId: `big-${ts}`,
          ownerId: uidA,
          name: 'huge.png',
          publicId: `users/${uidA}/images/big-${ts}`,
          url: 'https://res.cloudinary.com/demo/image/upload/huge.png',
          contentType: 'image/png',
          size: 5 * 1024 * 1024 + 1,
          visibility: 'public',
          deliveryType: 'upload',
          provider: 'cloudinary',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () =>
        setDoc(doc(clientA.db, 'images', `hijack-${ts}`), {
          imageId: `hijack-${ts}`,
          ownerId: uidA,
          name: 'hijack.png',
          publicId: `users/${uidB}/images/hijack-${ts}`,
          url: 'https://res.cloudinary.com/demo/image/upload/hijack.png',
          contentType: 'image/png',
          size: 100,
          visibility: 'public',
          deliveryType: 'upload',
          provider: 'cloudinary',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );
  });

  await t.test('4. User B cannot read, update ownership of, or delete User A metadata', async () => {
    await assert.rejects(
      () => getDoc(doc(clientB.db, 'images', imgJpgId)),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () =>
        updateDoc(doc(clientB.db, 'images', imgJpgId), {
          ownerId: uidB,
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () => deleteDoc(doc(clientB.db, 'images', imgJpgId)),
      (err) => err.code === 'permission-denied'
    );
  });

  await t.test('5. User A cannot mutate ownerId or visibility from client, and can query, rename, and delete', async () => {
    await assert.rejects(
      () =>
        updateDoc(doc(clientA.db, 'images', imgJpgId), {
          ownerId: uidB,
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );

    await assert.rejects(
      () =>
        updateDoc(doc(clientA.db, 'images', imgJpgId), {
          visibility: 'private',
          updatedAt: serverTimestamp(),
        }),
      (err) => err.code === 'permission-denied'
    );

    const q = query(
      collection(clientA.db, 'images'),
      where('ownerId', '==', uidA)
    );
    const listSnap = await getDocs(q);
    assert.equal(listSnap.size, 4);

    await updateDoc(doc(clientA.db, 'images', imgJpgId), {
      name: 'renamed.jpg',
      updatedAt: serverTimestamp(),
    });
    const renamed = await getDoc(doc(clientA.db, 'images', imgJpgId));
    assert.equal(renamed.data().name, 'renamed.jpg');

    await deleteDoc(doc(clientA.db, 'images', imgJpgId));
    const afterDelete = await getDoc(doc(clientA.db, 'images', imgJpgId));
    assert.equal(afterDelete.exists(), false);
  });

  t.after(async () => {
    await terminate(clientA.db);
    await terminate(clientB.db);
    await terminate(unauthClient.db);
    await deleteApp(clientA.app);
    await deleteApp(clientB.app);
    await deleteApp(unauthClient.app);
    await adminDb.terminate();
  });
});
