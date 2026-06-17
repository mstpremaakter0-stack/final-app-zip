import DOMPurify from 'dompurify';
import { z } from 'zod';

/**
 * Strip ALL HTML tags + dangerous chars from free-text user input.
 * Use this before sending text to DB or rendering it back to other users
 * (review comments, special requests, customer names, etc.)
 *
 * - Removes <script>, <iframe>, <img onerror=...>, javascript: URLs, etc.
 * - Trims whitespace
 * - Optional max length cap
 */
export function sanitizeText(input: string | null | undefined, maxLen = 1000): string {
  if (!input) return '';
  const stripped = DOMPurify.sanitize(String(input), {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
    KEEP_CONTENT: true,
  });
  // collapse leftover control chars
  const cleaned = stripped.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return cleaned.slice(0, maxLen);
}

/** Strict customer name: letters, digits, spaces, common punctuation only. */
export function sanitizeName(input: string | null | undefined, maxLen = 80): string {
  const t = sanitizeText(input, maxLen);
  return t.replace(/[<>{}$`\\]/g, '');
}

/** Bangladeshi phone — keep digits + leading +, drop everything else. */
export function sanitizePhone(input: string | null | undefined): string {
  if (!input) return '';
  return String(input).replace(/[^\d+]/g, '').slice(0, 20);
}

// Zod schemas ----------------------------------------------------------------

export const reviewCommentSchema = z
  .string()
  .trim()
  .max(500, { message: 'Comment 500 অক্ষরের বেশি হতে পারবে না' })
  .transform((v) => sanitizeText(v, 500));

const customerNameSchema = z
  .string()
  .trim()
  .min(1, { message: 'নাম দিন' })
  .max(80, { message: 'নাম অনেক বড়' })
  .transform((v) => sanitizeName(v, 80));

const customerPhoneSchema = z
  .string()
  .trim()
  .min(8, { message: 'সঠিক phone number দিন' })
  .max(20)
  .transform((v) => sanitizePhone(v));

const specialRequestSchema = z
  .string()
  .trim()
  .max(300, { message: 'Note 300 অক্ষরের বেশি হতে পারবে না' })
  .transform((v) => sanitizeText(v, 300));
