import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const moduleDir = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));

function resolveFirebaseProjectId(): string | undefined {
  const envProjectId = process.env['FIREBASE_PROJECT_ID']?.trim();
  if (envProjectId) return envProjectId;

  const configPath = path.resolve(moduleDir, '../../firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId?.trim()) return parsed.projectId.trim();
    } catch (err) {
      console.warn('Could not parse firebase-applet-config.json:', err);
    }
  }
  return undefined;
}

const projectId = resolveFirebaseProjectId();

const adminApp = getApps().length
  ? getApp()
  : initializeApp(projectId ? { projectId } : {});

export const adminAuth = getAuth(adminApp);
