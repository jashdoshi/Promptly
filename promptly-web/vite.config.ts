import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function promptlyTerminalLogSink(): Plugin {
  return {
    name: 'promptly-terminal-log-sink',
    apply: 'serve',
    configureServer(server) {
      const MAX_BYTES = 32 * 1024;

      server.middlewares.use('/__promptly_log', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        let size = 0;
        const chunks: Buffer[] = [];

        req.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            res.statusCode = 413;
            res.end('Payload Too Large');
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });

        req.on('end', () => {
          try {
            const raw = Buffer.concat(chunks).toString('utf8');
            const body = JSON.parse(raw) as {
              level?: string;
              event?: string;
              timestamp?: string;
              context?: Record<string, unknown>;
            };

            const level = String(body.level ?? 'info');
            const event = String(body.event ?? 'unknown_event');
            const context = body.context && typeof body.context === 'object' ? body.context : {};

            const line = `[client][${level}] ${event}`;
            // Print a single line always.
            // For warnings/errors, also print context on a new line to help debug.
            if (level === 'error') {
              // eslint-disable-next-line no-console
              console.error(line);
              // eslint-disable-next-line no-console
              console.error(JSON.stringify(context, null, 2));
            } else if (level === 'warn') {
              // eslint-disable-next-line no-console
              console.warn(line);
              if (context && Object.keys(context).length > 0) {
                // eslint-disable-next-line no-console
                console.warn(JSON.stringify(context, null, 2));
              }
            } else {
              // eslint-disable-next-line no-console
              console.info(line);
            }

            res.statusCode = 204;
            res.end();
          } catch {
            res.statusCode = 400;
            res.end('Bad Request');
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), promptlyTerminalLogSink()],

  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
