import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const frontendRequire = createRequire(
  new URL('../frontend/package.json', import.meta.url)
);

// Load local Cloudinary credentials from functions/.env only for signature math check (zero prod uploads)
const envPath = new URL('../functions/.env', import.meta.url);
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim();
    }
  }
}

process.env.FIREBASE_PROJECT_ID = 'my-image-3468a';
process.env.ALLOWED_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173';

const handler = require('../api/index.js');
const { FieldValue } = require('firebase-admin/firestore');
const { adminDb } = require('../api/_lib/firebaseAdmin.js');
const { initializeApp, deleteApp } = frontendRequire('firebase/app');
const {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
} = frontendRequire('firebase/auth');
const {
  getFirestore,
  connectFirestoreEmulator,
  terminate,
} = frontendRequire('firebase/firestore');

test('Vercel Serverless API (/api/index.js) Integration & Access-Control Suite', async (t) => {
  const server = http.createServer((req, res) => handler(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const appA = initializeApp(
    { apiKey: 'fake-key', authDomain: 'my-image-3468a.firebaseapp.com', projectId: 'my-image-3468a' },
    'vapi-a'
  );
  const appB = initializeApp(
    { apiKey: 'fake-key', authDomain: 'my-image-3468a.firebaseapp.com', projectId: 'my-image-3468a' },
    'vapi-b'
  );
  const authA = getAuth(appA);
  const authB = getAuth(appB);
  const dbA = getFirestore(appA);
  const dbB = getFirestore(appB);

  connectAuthEmulator(authA, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectAuthEmulator(authB, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(dbA, '127.0.0.1', 8080);
  connectFirestoreEmulator(dbB, '127.0.0.1', 8080);

  const ts = Date.now();
  const credA = await createUserWithEmailAndPassword(authA, `va_${ts}@example.com`, 'StrongPass123');
  const credB = await createUserWithEmailAndPassword(authB, `vb_${ts}@example.com`, 'StrongPass456');
  const uidA = credA.user.uid;
  const tokenA = await credA.user.getIdToken();
  const tokenB = await credB.user.getIdToken();
  const privId = `vpriv-${ts}`;

  await t.test('1. Health endpoint & CORS allowlist/preflight', async () => {
    const h = await fetch(`${baseUrl}/api/health`);
    assert.equal(h.status, 200);
    const hj = await h.json();
    assert.equal(hj.status, 'ok');

    const okPreflight = await fetch(`${baseUrl}/api/images/sign-upload`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(okPreflight.status, 204);
    assert.equal(okPreflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const badOrigin = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(badOrigin.status, 403);
  });

  await t.test('2. Unauthenticated access rejected (401) across protected routes', async () => {
    const routes = [
      ['GET', '/api/cloudinary/ping'],
      ['POST', '/api/images/sign-upload'],
      ['POST', '/api/images/confirm-upload'],
      ['POST', '/api/images/private-url'],
      ['GET', `/api/images/${privId}/private`],
      ['POST', '/api/images/delete'],
      ['DELETE', `/api/images/${privId}`],
    ];
    for (const [method, path] of routes) {
      const r = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? '{}' : undefined,
      });
      assert.equal(r.status, 401, `${method} ${path} should be 401`);
    }
  });

  await t.test('3. Sign-upload validates MIME/size and separates public/private delivery types', async () => {
    const badMime = await fetch(`${baseUrl}/api/images/sign-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ contentType: 'text/plain', size: 100 }),
    });
    assert.equal(badMime.status, 400);

    const tooBig = await fetch(`${baseUrl}/api/images/sign-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ contentType: 'image/png', size: 5 * 1024 * 1024 + 1 }),
    });
    assert.equal(tooBig.status, 400);

    const pubRes = await fetch(`${baseUrl}/api/images/sign-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ contentType: 'image/jpeg', size: 1024, visibility: 'public' }),
    });
    assert.equal(pubRes.status, 200);
    const pub = await pubRes.json();
    assert.equal(pub.type, 'upload');
    assert.equal(pub.allowedFormats, 'jpg,jpeg,png,webp');
    assert.equal(pub.overwrite, false);
    assert.equal('apiSecret' in pub, false);

    const privRes = await fetch(`${baseUrl}/api/images/sign-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ contentType: 'image/webp', size: 2048, visibility: 'private' }),
    });
    assert.equal(privRes.status, 200);
    const priv = await privRes.json();
    assert.equal(priv.type, 'private');
    assert.equal(priv.visibility, 'private');
  });

  await t.test('4. Private signed URL enforces ownership, expiry, no-store, and 404', async () => {
    assert.ok(
      process.env.FIRESTORE_EMULATOR_HOST,
      'FIRESTORE_EMULATOR_HOST must be set before seeding emulator test fixtures.'
    );
    await adminDb.collection('images').doc(privId).set({
      imageId: privId,
      ownerId: uidA,
      name: 'private-doc.png',
      publicId: `users/${uidA}/images/${privId}`,
      url: null,
      contentType: 'image/png',
      size: 1024,
      visibility: 'private',
      deliveryType: 'private',
      provider: 'cloudinary',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const cross = await fetch(`${baseUrl}/api/images/${privId}/private`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(cross.status, 403);

    const owner = await fetch(`${baseUrl}/api/images/${privId}/private`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(owner.status, 200);
    assert.equal(owner.headers.get('cache-control'), 'private, no-store');
    const oj = await owner.json();
    assert.ok(oj.url.includes('signature='));
    assert.ok(oj.url.includes('expires_at='));

    const missing = await fetch(`${baseUrl}/api/images/missing-${ts}/private`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(missing.status, 404);

    // Defense-in-depth: confirm-upload rejects overwriting another user's existing metadata
    const overwriteAttempt = await fetch(`${baseUrl}/api/images/confirm-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        imageId: privId,
        publicId: `users/${credB.user.uid}/images/${privId}`,
        name: 'spoof.png',
        visibility: 'public',
      }),
    });
    assert.equal(overwriteAttempt.status, 403);

    // Defense-in-depth: reject '/' in imageId across confirm-upload, private-url, and delete
    const badConfirmSlash = await fetch(`${baseUrl}/api/images/confirm-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        imageId: 'bad/id',
        publicId: `users/${uidA}/images/bad/id`,
        name: 'x.png',
        visibility: 'public',
      }),
    });
    assert.equal(badConfirmSlash.status, 400);

    const badPrivBodySlash = await fetch(`${baseUrl}/api/images/private-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ imageId: 'bad/id' }),
    });
    assert.equal(badPrivBodySlash.status, 400);

    const badPrivPathSlash = await fetch(`${baseUrl}/api/images/bad%2Fid/private`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badPrivPathSlash.status, 400);

    const badDelBodySlash = await fetch(`${baseUrl}/api/images/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ imageId: 'bad/id' }),
    });
    assert.equal(badDelBodySlash.status, 400);

    const badDelPathSlash = await fetch(`${baseUrl}/api/images/bad%2Fid`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badDelPathSlash.status, 400);

    await adminDb.collection('images').doc(privId).delete();
  });

  await t.test('5. Mismatched imageId/publicId rejected (403) and unknown route returns 404', async () => {
    const mismatch = await fetch(`${baseUrl}/api/images/confirm-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        imageId: 'a',
        publicId: `users/${uidA}/images/b`,
        name: 'x.png',
        visibility: 'public',
      }),
    });
    assert.equal(mismatch.status, 403);

    const notFound = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(notFound.status, 404);
  });

  await t.test('6. Per-UID rate limiting triggers 429 with Retry-After', async () => {
    let hit429 = false;
    for (let i = 0; i < 25; i++) {
      const r = await fetch(`${baseUrl}/api/images/sign-upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
        body: JSON.stringify({ contentType: 'image/png', size: 100 }),
      });
      if (r.status === 429) {
        assert.ok(r.headers.get('retry-after'));
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
  });

  t.after(async () => {
    await terminate(dbA);
    await terminate(dbB);
    await deleteApp(appA);
    await deleteApp(appB);
    await adminDb.terminate();
    await new Promise((resolve) => server.close(resolve));
  });
});
