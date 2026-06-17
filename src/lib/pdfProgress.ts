/**
 * Phase 8 — PDF generation UX helpers.
 *
 * Browsers freeze the UI while jspdf builds large tables or html2canvas
 * scans the DOM. These helpers let generators yield control back to the
 * main thread between heavy steps and show the user a progress toast so
 * the app doesn't appear "stuck".
 */

import { toast } from '@/hooks/use-toast';

/**
 * Hand control back to the browser so it can paint and process events.
 * Prefers Scheduler.postTask (Chrome 94+) → requestIdleCallback → setTimeout.
 */
export function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    const w = window as unknown as {
      scheduler?: { postTask: (cb: () => void, opts?: { priority?: string }) => void };
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof w.scheduler?.postTask === 'function') {
      w.scheduler.postTask(() => resolve(), { priority: 'user-visible' });
    } else if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(() => resolve(), { timeout: 50 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}

export function pdfToastStart(filename: string) {
  return toast({
    title: '📄 PDF তৈরি হচ্ছে…',
    description: filename,
    duration: 30_000,
  });
}

export function pdfToastDone(filename: string) {
  return toast({
    title: '✅ PDF ডাউনলোড সম্পন্ন',
    description: filename,
    duration: 4000,
  });
}

export function pdfToastError(message: string) {
  return toast({
    title: '❌ PDF তৈরিতে ত্রুটি',
    description: message,
    variant: 'destructive',
  });
}
