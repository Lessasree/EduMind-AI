import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

export interface VerifiedUser {
  uid: string;
  email: string;
  name?: string;
  emailVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: VerifiedUser;
    }
  }
}

let certCache: CertCache = { certs: {}, expiresAt: 0 };

function loadProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  if (!parsed.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return parsed.projectId;
}

const PROJECT_ID = loadProjectId();

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error('Unable to retrieve Firebase signing certificates.');
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) : 1800;

  certCache = {
    certs,
    expiresAt: now + maxAgeSeconds * 1000,
  };
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token structure.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID) {
    throw new Error('Invalid token audience.');
  }
  if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) {
    throw new Error('Invalid token issuer.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Invalid token issue time.');
  }

  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) {
    // Force refresh once in case Google rotated keys
    certCache.expiresAt = 0;
    const refreshedCerts = await getGoogleCerts();
    if (!refreshedCerts[header.kid]) {
      throw new Error('Unknown signing key.');
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(refreshedCerts[header.kid], base64UrlDecode(sigB64))) {
      throw new Error('Invalid token signature.');
    }
  } else {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(cert, base64UrlDecode(sigB64))) {
      throw new Error('Invalid token signature.');
    }
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    name: typeof payload.name === 'string' ? payload.name : undefined,
    emailVerified: payload.email_verified === true,
  };
}

const DEMO_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DEMO_TOKEN_PREFIX = 'demo.';
const DEMO_TTL_SEC = 60 * 60 * 24; // 24 hours

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function issueDemoToken(params: { name: string; email: string }): {
  token: string;
  user: VerifiedUser & { isDemo: true };
} {
  const displayName = (params.name || '').trim().slice(0, 120) || 'Demo Student';
  const emailLabel = (params.email || '').trim().slice(0, 200) || 'demo-student';
  const uid = `demo_${crypto.randomBytes(8).toString('hex')}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    uid,
    name: displayName,
    email: emailLabel,
    exp: nowSec + DEMO_TTL_SEC,
    isDemo: true,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', DEMO_SECRET).update(payloadB64).digest();
  const token = `${DEMO_TOKEN_PREFIX}${payloadB64}.${base64UrlEncode(sig)}`;
  return {
    token,
    user: {
      uid,
      email: emailLabel,
      name: displayName,
      emailVerified: true,
      isDemo: true,
    },
  };
}

function verifyDemoToken(token: string): VerifiedUser {
  const body = token.slice(DEMO_TOKEN_PREFIX.length);
  const parts = body.split('.');
  if (parts.length !== 2) {
    throw new Error('Invalid demo session token.');
  }
  const [payloadB64, sigB64] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', DEMO_SECRET).update(payloadB64).digest(),
  );
  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new Error('Invalid demo session signature.');
  }
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as {
    uid?: string;
    name?: string;
    email?: string;
    exp?: number;
    isDemo?: boolean;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.isDemo || !payload.uid || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Demo session expired. Please sign in again.');
  }
  return {
    uid: payload.uid,
    email: typeof payload.email === 'string' ? payload.email : 'demo-student',
    name: typeof payload.name === 'string' ? payload.name : 'Demo Student',
    emailVerified: true,
  };
}

export async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.length > 8192) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }

    if (token.startsWith(DEMO_TOKEN_PREFIX)) {
      req.user = verifyDemoToken(token);
      next();
      return;
    }

    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address to use Study AI features.' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Authentication failed.';
    res.status(401).json({ error: message });
  }
}
