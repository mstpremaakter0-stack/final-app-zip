export interface ReceiptDownloadResult {
  downloadTriggered: 'direct-page' | 'preview-tab';
  mode: 'blob' | 'data-url';
  openedPreview: boolean;
  sizeKb: number;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[char] || char));

const writePreviewWindow = (previewWindow: Window, imageSrc: string, filename: string) => {
  const safeFilename = escapeHtml(filename);

  previewWindow.document.open();
  previewWindow.document.write(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeFilename}</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "Plus Jakarta Sans", system-ui, sans-serif;
        background: #f8fafc;
        color: #0f172a;
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16px;
        padding: 24px 16px 40px;
      }
      .toolbar {
        width: min(100%, 520px);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .title { font-size: 16px; font-weight: 800; }
      .hint { font-size: 13px; color: #475569; }
      .actions { display: flex; gap: 10px; flex-wrap: wrap; }
      .button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 42px;
        padding: 0 16px;
        border-radius: 999px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #0f172a;
        text-decoration: none;
        font-weight: 700;
      }
      .button--primary {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .preview {
        width: min(100%, 420px);
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.18);
        background: #ffffff;
      }
      .preview img {
        display: block;
        width: 100%;
        height: auto;
      }
    </style>
  </head>
  <body>
    <div class="toolbar">
      <div>
        <div class="title">Receipt ready</div>
        <div class="hint">Image ta browser-e open hoyeche — chaile download ba long-press kore save korte parben.</div>
      </div>
      <div class="actions">
        <a id="download-link" class="button button--primary" href="${imageSrc}" download="${safeFilename}">Download PNG</a>
        <a class="button" href="${imageSrc}" target="_blank" rel="noopener noreferrer">Open image</a>
      </div>
    </div>
    <div class="preview">
      <img src="${imageSrc}" alt="Receipt preview" />
    </div>
    <script>
      window.setTimeout(() => document.getElementById('download-link')?.click(), 60);
    </script>
  </body>
</html>`);
  previewWindow.document.close();
};

const openReceiptPreviewWindow = (title: string) => {
  if (typeof window === 'undefined') return null;

  const previewWindow = window.open('', '_blank');
  if (!previewWindow) return null;

  try {
    previewWindow.opener = null;
  } catch {
    // ignore
  }

  previewWindow.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${escapeHtml(title)}</title></head><body style="margin:0;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:grid;place-items:center;min-height:100vh;padding:24px;"><div style="text-align:center;"><div style="font-size:16px;font-weight:800;">Preparing receipt…</div><div style="margin-top:8px;font-size:13px;color:#475569;">Please wait while your PNG is generated.</div></div></body></html>`);
  previewWindow.document.close();
  return previewWindow;
};

export const downloadCanvasAsPng = async (
  canvas: HTMLCanvasElement,
  filename: string,
  previewWindow?: Window | null,
): Promise<ReceiptDownloadResult> => {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);

    if (previewWindow && !previewWindow.closed) {
      writePreviewWindow(previewWindow, objectUrl, filename);
      return {
        downloadTriggered: 'preview-tab',
        mode: 'blob',
        openedPreview: true,
        sizeKb: Math.round(blob.size / 1024),
      };
    }

    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

    return {
      downloadTriggered: 'direct-page',
      mode: 'blob',
      openedPreview: false,
      sizeKb: Math.round(blob.size / 1024),
    };
  }

  const dataUrl = canvas.toDataURL('image/png');
  if (!dataUrl || dataUrl === 'data:,') throw new Error('Empty canvas');

  if (previewWindow && !previewWindow.closed) {
    writePreviewWindow(previewWindow, dataUrl, filename);
    return {
      downloadTriggered: 'preview-tab',
      mode: 'data-url',
      openedPreview: true,
      sizeKb: Math.round(dataUrl.length / 1024),
    };
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();

  return {
    downloadTriggered: 'direct-page',
    mode: 'data-url',
    openedPreview: false,
    sizeKb: Math.round(dataUrl.length / 1024),
  };
};