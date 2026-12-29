import type { Request } from 'firebase-functions/v2/https';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../config/firebase';

export async function verifyFirebaseAuth(req: Request): Promise<DecodedIdToken> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing or invalid Authorization header.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    const err = new Error('Authentication token is empty.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch {
    const err = new Error('Invalid or expired Firebase authentication token.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }
}
