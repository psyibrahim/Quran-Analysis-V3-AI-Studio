import { searchHafs, type Request, type Reply } from './search';

self.onmessage = ({ data: { id, raw } }: MessageEvent<Request>) => {
  try {
    self.postMessage({ id, outcome: searchHafs(raw) } satisfies Reply);
  } catch {
    self.postMessage({ id, outcome: { status: 'error', raw } } satisfies Reply);
  }
};
