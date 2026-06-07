# Full Stack Engineering - Problem Set 1

**Student:** Amit Neumann  

**University:** Reichman University (2026)  

**Lecturer:** Ohad Assulin  

---

## Project Overview

In this assignment, I built a custom, lightweight web framework from scratch on top of raw TCP using Node.js's low-level `net` module. The goal of this project was to understand how modern frameworks like Express work under the hood by manually parsing HTTP requests and building valid HTTP responses without relying on Node's built-in `http` module.

## API Design Choices

I decided to structure the framework to look and feel almost identical to Express. This makes the API intuitive and easy for developers to use. 

The framework is divided into modular files to keep the codebase clean:

- `src/server.js`: Wraps Node's `net.createServer` to handle raw TCP connections.

- `src/parseRequest.js`: Manually parses raw string bytes from the socket into a structured `req` object.

- `src/response.js`: Creates a chainable `res` object supporting `.status()`, `.json()`, and `.send()`.

- `src/router.js`: Handles registering paths and matching them using Regular Expressions.

- `src/static.js`: Manually reads files from the disk and sends them with the correct MIME types.

- `src/app.js`: The central engine that ties everything together.

---

## Features Implemented

### 1. Static File Serving (Required)

The framework serves static assets from the `public/` directory. It maps file extensions to their proper MIME types `.html`, `.css`, etc.) so the browser can render them correctly.

* **Security Check:** To prevent Directory Traversal attacks `../`), the code uses `path.resolve()` to ensure that the requested file path stays inside the boundaries of the authorized `public` folder. If someone tries to escape, it returns a `403 Forbidden` response.

### 2. Route Handlers & Parameter Extraction (Required)

The router supports specific HTTP methods like `GET` and `POST`. It converts paths with wildcards (like `/api/users/:id`) into a dynamic RegEx pattern. When a request matches, it extracts the parameters and injects them into `req.params`.

### 3. Creative Feature: Middleware Chain (Bonus)

For my creative feature, I implemented a custom **Middleware Chain** `app.use`). 

Every incoming request flows sequentially through an array of registered functions. Each middleware has access to `(req, res, next)`. Calling `next()` moves the execution to the next middleware in line. If a middleware doesn't call `next()`, the pipeline stops. This allows developers to easily add global features like loggers or authentication checkers.

---

## Example Usage `index.js`)

```javascript

import { createApp } from './src/app.js';

const app = createApp();

// Creative Feature: Custom Logging Middleware

app.use((req, res, next) => {

  console.log`[LOG] ${req.method} request made to: ${req.path}`);

  next(); 

});

// Required Feature 1: Serve Static Files

app.static('./public');

// Required Feature 2: Route Handlers

app.get('/api/hello', (req, res) => {

  res.json({ message: 'Hello World!' });

});

// Route with dynamic parameters

app.get('/api/users/:id', (req, res) => {

  res.status(200).json({ userId: [req.params.id](http://req.params.id) });

});

// POST route with body parsing

[app.post](http://app.post)('/api/users', (req, res) => {

  res.status(201).json({ received: true, data: req.body });

});

// Start the server

app.listen(3000, () => {

  console.log('Server running on [http://localhost:3000](http://localhost:3000)');

});