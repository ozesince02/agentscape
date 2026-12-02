// Live updates from the local server (Server-Sent Events; reconnects on its own).
export function connect(onMessage, onStatus) {
  const es = new EventSource('/api/stream');
  es.onopen = () => onStatus(true);
  es.onerror = () => onStatus(false);
  es.onmessage = (e) => {
    try { onMessage(JSON.parse(e.data)); } catch (err) { console.error('bad message', err); }
  };
  return es;
}
