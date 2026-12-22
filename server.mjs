import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const workerPath = resolve(import.meta.dirname, 'dist/server/index.js');
if (!existsSync(workerPath)) {
  console.error('Build Aura first: npm run build');
  process.exit(1);
}

const { default: worker } = await import(workerPath);
const port = Number(process.env.PORT || 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535');

createServer(async (incoming, outgoing) => {
  const url = new URL(incoming.url || '/', `http://127.0.0.1:${port}`);
  if (!['/', '/index.html', '/api/chat', '/api/transcribe'].includes(url.pathname)) {
    outgoing.writeHead(404).end('Not found');
    return;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of incoming) {
      size += chunk.length;
      if (size > (url.pathname === '/api/transcribe' ? 2_000_000 : 64_000)) {
        outgoing.writeHead(413).end('Request too large');
        return;
      }
      chunks.push(chunk);
    }
    const request = new Request(url, {
      method: incoming.method,
      headers: incoming.headers,
      body: ['GET', 'HEAD'].includes(incoming.method) ? undefined : Buffer.concat(chunks),
      duplex: 'half'
    });
    const response = await worker.fetch(request, { GEMINI_API_KEY: process.env.GEMINI_API_KEY });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('Request failed:', error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('Internal error');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Aura is running at http://127.0.0.1:${port}`);
  if (!process.env.GEMINI_API_KEY) console.log('AI chat needs GEMINI_API_KEY; local tasks still work.');
});
