/**
 * server.js — Phase 1: Raw TCP server using Node's `net` module
 *
 * HTTP runs on top of TCP. When a browser (or curl) connects to port 3000,
 * it opens a TCP socket — a persistent, two-way byte stream between client
 * and server. Our job in later phases will be to:
 *   1. Read the raw bytes the client sends (the HTTP *request*)
 *   2. Parse them into a structured `req` object
 *   3. Build an HTTP *response* string and write it back
 *
 * For now we skip all of that and reply with a hard-coded response to prove
 * the TCP layer works.
 */

import net from 'node:net';

/**
 * Creates a TCP server that invokes `onConnection` for every new client.
 *
 * @param {(socket: net.Socket) => void} onConnection
 *   Callback fired when a client completes the TCP handshake.
 *   The `socket` object is a Duplex stream — you read incoming data with
 *   socket.on('data', ...) and send data with socket.write() / socket.end().
 *
 * @returns {net.Server}
 *   The underlying Node Server object. Call `.listen(port)` on it to start.
 */
export function createServer(onConnection) {
  const server = net.createServer((socket) => {
    // Each connection gets its own socket with useful metadata:
    console.log(`[TCP] New connection from ${socket.remoteAddress}:${socket.remotePort}`);

    // In Phase 2+ we'll accumulate incoming bytes here and parse HTTP.
    // For Phase 1 the handler in index.js sends a response immediately.

    onConnection(socket);

    // Log when the client closes the connection (or we call socket.end()).
    socket.on('close', () => {
      console.log(`[TCP] Connection closed (${socket.remoteAddress}:${socket.remotePort})`);
    });

    socket.on('error', (err) => {
      console.error('[TCP] Socket error:', err.message);
    });
  });

  // Server-level errors (e.g. port already in use).
  server.on('error', (err) => {
    console.error('[TCP] Server error:', err.message);
  });

  return server;
}

/**
 * Convenience wrapper: create a server and bind it to a port.
 *
 * @param {number} port
 * @param {(socket: net.Socket) => void} onConnection
 * @param {() => void} [onListening]  Optional callback when the port is open.
 */
export function listen(port, onConnection, onListening) {
  const server = createServer(onConnection);

  server.listen(port, () => {
    console.log(`[TCP] Server listening on http://localhost:${port}`);
    if (onListening) onListening();
  });

  return server;
}
