export interface DemoUser {
  uid: string;
  displayName: string;
  email: string;
  isDemo: true;
}

export interface DemoSession {
  token: string;
  user: DemoUser;
}

let currentDemoSession: DemoSession | null = null;

export function getDemoSession(): DemoSession | null {
  return currentDemoSession;
}

export function setDemoSession(session: DemoSession): void {
  currentDemoSession = session;
}

export function clearDemoSession(): void {
  currentDemoSession = null;
}

export function isDemoActive(): boolean {
  return currentDemoSession !== null;
}
