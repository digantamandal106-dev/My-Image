const { adminAuth } = require('./firebaseAdmin');

async function verifyFirebaseAuth(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing or invalid Authorization header.');
    err.statusCode = 401;
    throw err;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    const err = new Error('Authentication token is empty.');
    err.statusCode = 401;
    throw err;
  }

  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch {
    const err = new Error('Invalid or expired Firebase authentication token.');
    err.statusCode = 401;
    throw err;
  }
}

module.exports = { verifyFirebaseAuth };
