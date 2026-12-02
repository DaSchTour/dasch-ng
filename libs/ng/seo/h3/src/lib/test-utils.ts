import { type EventHandler, createApp, toWebHandler } from 'h3';
import type { NitroAppLike } from './markdown-negotiation';

type BeforeResponse = Parameters<NitroAppLike['hooks']['hook']>[1];

/** Runs handlers in a real h3 app, wired like Nitro (`beforeResponse` hook), and returns a fetch like function. */
export function serve(handlers: EventHandler[], plugins: ((nitro: NitroAppLike) => void)[] = []) {
  const hooks: BeforeResponse[] = [];
  const nitro: NitroAppLike = { hooks: { hook: (_name, handler) => void hooks.push(handler) } };
  plugins.forEach((plugin) => plugin(nitro));
  const app = createApp({
    onBeforeResponse: async (event, response) => {
      for (const hook of hooks) await hook(event, response as { body?: unknown });
    },
  });
  handlers.forEach((handler) => app.use(handler));
  const handle = toWebHandler(app);
  return (path: string, headers: Record<string, string> = {}, method = 'GET') =>
    handle(new Request(`http://localhost${path}`, { method, headers, redirect: 'manual' }));
}
