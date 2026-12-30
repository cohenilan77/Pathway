// The saved undergraduate record the server sends back, laid over the one the
// browser holds, so nothing either side knows is lost. `sent` is the record as it
// was when the request left: what changed here since then is the student's own.
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const byId = list => list.every(item => record(item) && item.id != null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Entries with an id: the later updatedAt wins; with a tie or none, a change made
// here since the request wins, and otherwise the server does.
function mergeItem(local, server, sent) {
  const [mine, theirs] = [Number(local.updatedAt) || 0, Number(server.updatedAt) || 0];
  const keepLocal = mine && theirs && mine !== theirs ? mine > theirs : !same(local, sent);
  return keepLocal ? { ...server, ...local } : { ...local, ...server };
}

export function mergeUndergrad(local, server, sent) {
  if (server === undefined || server === null) return local;
  if (local === undefined || local === null) return server;
  if (Array.isArray(server)) {
    if (!Array.isArray(local) || !byId(local) || !byId(server)) return same(server, sent) || !server.length ? local : server;
    const found = new Map(local.map(item => [item.id, item]));
    const before = new Map((Array.isArray(sent) ? sent : []).filter(record).map(item => [item.id, item]));
    for (const item of server) found.set(item.id, found.has(item.id) ? mergeItem(found.get(item.id), item, before.get(item.id)) : item);
    return [...found.values()];
  }
  if (record(server) && record(local)) {
    return Object.fromEntries([...new Set([...Object.keys(local), ...Object.keys(server)])]
      .map(key => [key, mergeUndergrad(local[key], server[key], sent?.[key])]));
  }
  // A single value: the server's, unless only this side changed it.
  return same(server, sent) ? local : server;
}
