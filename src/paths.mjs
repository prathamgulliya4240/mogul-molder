import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Everything personal lives here. The folder is git-ignored.
export const WORKSPACE = resolve(process.env.MOGULMOULDER_WORKSPACE || join(ROOT, 'workspace'));
// The career-ops checkout that `npm run setup` downloads.
export const ENGINE = resolve(process.env.MOGULMOULDER_ENGINE || join(ROOT, 'engine'));
export const inWorkspace = (...parts) => join(WORKSPACE, ...parts);
