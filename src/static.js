/**
 * static.js — Phase 5: Serve files from a public directory
 *
 * Exposes serveStatic(staticDir) which returns middleware that tries to
 * read a file from disk when the URL path matches. If no file is found,
 * it calls next() so the router can handle API routes instead.
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * Maps file extensions to MIME types so browsers render files correctly.
 * Without Content-Type, a .css file would display as plain text.
 */
export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

/**
 * Creates middleware that serves static files from `staticDir`.
 *
 * @param {string} staticDir  Relative or absolute path, e.g. './public'
 * @returns {(req: object, res: object, next: () => void) => void}
 */
export function serveStatic(staticDir) {
  // Resolve once at startup so every request compares against the same root.
  const rootDir = path.resolve(staticDir);

  return (req, res, next) => {
    // Static files are only served for GET (browsers load assets with GET).
    if (req.method !== 'GET') {
      next();
      return;
    }

    // Map URL path to a file inside staticDir.
    // Browsers request "/" for the home page → serve index.html.
    let urlPath = req.path;
    if (urlPath === '/') {
      urlPath = '/index.html';
    }

    // Strip leading slashes: "/style.css" → "style.css"
    const relativePath = urlPath.replace(/^\/+/, '');

    /**
     * ── Directory Traversal Protection ────────────────────────────────
     *
     * Attack example:  GET /../../../etc/passwd
     *   relativePath = "../../../etc/passwd"
     *
     * path.resolve() normalizes ".." segments against a base directory:
     *   path.resolve("/app/public", "../../../etc/passwd")
     *   → "/etc/passwd"   ← OUTSIDE our public folder!
     *
     * Fix: resolve the full path, then verify it still lives INSIDE rootDir.
     * Every safe file path must start with rootDir + path.sep
     * (or equal rootDir exactly, though we only serve files not directories).
     */
    const requestedPath = path.resolve(rootDir, relativePath);

    const isInsideRoot =
      requestedPath.startsWith(rootDir + path.sep) || requestedPath === rootDir;

    if (!isInsideRoot) {
      // Path escapes staticDir — reject immediately, do NOT read the file.
      res.status(403).send('Forbidden');
      return;
    }

    // Check whether the file exists and is a regular file (not a folder).
    let stats;
    try {
      stats = fs.statSync(requestedPath);
    } catch {
      // File not found — fall through to API routes.
      next();
      return;
    }

    if (!stats.isFile()) {
      next();
      return;
    }

    // Pick Content-Type from extension; fall back to octet-stream for unknown types.
    const extension = path.extname(requestedPath).toLowerCase();
    const contentType = MIME_TYPES[extension] ?? 'application/octet-stream';

    try {
      const fileContents = fs.readFileSync(requestedPath);
      res.status(200).set('Content-Type', contentType).send(fileContents);
    } catch (error) {
      console.error('[Static] Failed to read file:', error.message);
      next();
    }
  };
}
