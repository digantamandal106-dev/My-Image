import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../functions/package.json', import.meta.url)
);
const { v2: cloudinary } = require('cloudinary');

// Load functions/.env locally without printing secrets
const envContent = fs.readFileSync(
  new URL('../functions/.env', import.meta.url),
  'utf8'
);
for (const line of envContent.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) {
    process.env[m[1].trim()] = m[2].trim();
  }
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// 1x1 transparent PNG
const ONE_PX_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('Cloudinary Live API Integration (ping, signed upload, destroy)', async (t) => {
  const testUid = `test-user-${Date.now()}`;
  const imageId = `img-${Date.now()}`;
  const folder = `users/${testUid}/images`;
  let uploadedPublicId = '';

  await t.test('1. cloudinary.api.ping() succeeds with configured credentials', async () => {
    const res = await cloudinary.api.ping();
    assert.equal(res.status, 'ok');
  });

  await t.test('2. Signed upload to Cloudinary succeeds and returns HTTPS secure_url', async () => {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = cloudinary.utils.api_sign_request(
      { folder, public_id: imageId, timestamp },
      process.env.CLOUDINARY_API_SECRET
    );

    const form = new FormData();
    const pngBuffer = Buffer.from(ONE_PX_PNG_BASE64, 'base64');
    form.append('file', new Blob([pngBuffer], { type: 'image/png' }), 'test.png');
    form.append('api_key', process.env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('signature', signature);
    form.append('folder', folder);
    form.append('public_id', imageId);

    const uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      { method: 'POST', body: form }
    );
    const data = await uploadRes.json();
    assert.equal(uploadRes.ok, true, data?.error?.message || 'Upload failed');
    assert.ok(data.secure_url.startsWith('https://'));
    assert.equal(data.public_id, `${folder}/${imageId}`);
    uploadedPublicId = data.public_id;
  });

  await t.test('3. Cloudinary destroy removes the uploaded test image', async () => {
    assert.ok(uploadedPublicId);
    const destroyRes = await cloudinary.uploader.destroy(uploadedPublicId, {
      invalidate: true,
      resource_type: 'image',
    });
    assert.equal(destroyRes.result, 'ok');
  });
});
