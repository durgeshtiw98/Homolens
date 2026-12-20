const SPACE = 'https://devil66-chest-xray-pneumonia-detector.hf.space';

/** Gradio 4.0 queue protocol. Images are sent directly from the browser to the Space. */
export async function runXray(file: File, signal: AbortSignal): Promise<unknown> {
  const form = new FormData();
  form.append('files', file, file.type === 'image/png' ? 'image.png' : 'image.jpg');
  const upload = await fetch(`${SPACE}/upload`, { method: 'POST', body: form, signal });
  if (!upload.ok) throw new Error('Image upload failed. Please try again.');
  const paths: unknown = await upload.json();
  if (!Array.isArray(paths) || typeof paths[0] !== 'string') throw new Error('The model service returned an unexpected upload response.');
  const hash = crypto.randomUUID().replaceAll('-', '');
  return new Promise((resolve, reject) => {
    const source = new EventSource(`${SPACE}/queue/join?fn_index=0&session_hash=${hash}`);
    let settled = false;
    function finish(error?: Error, data?: unknown) {
      if (settled) return;
      settled = true; source.close(); signal.removeEventListener('abort', onAbort);
      if (error) reject(error); else resolve(data);
    }
    function onAbort() { finish(new Error('Analysis cancelled.')); }
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) { onAbort(); return; }
    source.onerror = () => finish(new Error('Analysis is unavailable right now. The service may be starting; please try again.'));
    source.onmessage = (event) => {
      let message: { msg?: string; event_id?: string; success?: boolean; output?: { data?: unknown; error?: string } };
      try { message = JSON.parse(event.data); } catch { finish(new Error('The model returned an unexpected response.')); return; }
      if (message.msg === 'send_data') {
        void fetch(`${SPACE}/queue/data`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
          body: JSON.stringify({ session_hash: hash, fn_index: 0, event_id: message.event_id, data: [{ path: paths[0], orig_name: file.type === 'image/png' ? 'image.png' : 'image.jpg', mime_type: file.type }] }),
        }).then(response => { if (!response.ok) finish(new Error('Unable to start analysis. Please try again.')); }).catch(() => finish(new Error('Analysis is unavailable right now. Please try again.')));
      } else if (message.msg === 'process_completed') {
        if (message.success === false || !message.output?.data) finish(new Error('The model could not process this image. Please try another image.'));
        else finish(undefined, message.output.data);
      } else if (message.msg === 'unexpected_error' || message.msg === 'queue_full') finish(new Error('Analysis is unavailable right now. Please try again.'));
    };
  });
}
