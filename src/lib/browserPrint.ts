/**
 * Hidden-iframe silent print fallback.
 * Used when no Bluetooth/USB printer is connected.
 *
 * For TRUE silent printing the user should launch Chrome with
 *   --kiosk-printing
 * flag (documented to the owner in PrinterSettings UI).
 */
export function printHtmlSilent(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    throw new Error('Could not open print frame');
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      try {
        document.body.removeChild(iframe);
      } catch {}
    }, 1000);
  };

  const trigger = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  // give the document a tick to render
  if (iframe.contentDocument?.readyState === 'complete') {
    setTimeout(trigger, 50);
  } else {
    iframe.onload = () => setTimeout(trigger, 50);
  }
}
