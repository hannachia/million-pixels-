// A tiny serial job queue. All tile writes go through it, so two jobs never
// rebuild the same zoom tile at the same time.
let tail = Promise.resolve();
let pending = 0;

export function enqueue(name, fn) {
  pending++;
  const job = tail
    .then(fn)
    .catch((err) => console.error(`[queue] job "${name}" failed:`, err))
    .finally(() => { pending--; });
  tail = job;
  return job;
}

export const queueLength = () => pending;
export const drain = () => tail;
