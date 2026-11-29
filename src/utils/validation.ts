import type { VerificationQuestion } from '../types';

export const INVALID_MAPS_LINK_ERROR =
  'Please paste a Google Maps link (Share > Copy link in Google Maps).';

export interface UrlValidationResult {
  valid: boolean;
  normalized?: string;
  error?: string;
}

export function validateGoogleMapsUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: undefined };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: INVALID_MAPS_LINK_ERROR };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: INVALID_MAPS_LINK_ERROR };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: INVALID_MAPS_LINK_ERROR };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  const isAllowed =
    host === 'maps.google.com' ||
    host === 'maps.app.goo.gl' ||
    ((host === 'google.com' || host === 'www.google.com') &&
      pathname.startsWith('/maps')) ||
    (host === 'goo.gl' && pathname.startsWith('/maps'));

  if (!isAllowed) {
    return { valid: false, error: INVALID_MAPS_LINK_ERROR };
  }

  return { valid: true, normalized: parsed.toString() };
}

export interface RowLocalValidationError {
  questionError?: string;
  answerError?: string;
}

export interface ReviewLocalValidationResult {
  valid: boolean;
  itemNameError?: string;
  rowErrors: RowLocalValidationError[];
}

export function validateReviewDraft(
  itemName: string,
  publicDescription: string,
  questions: VerificationQuestion[]
): ReviewLocalValidationResult {
  const trimmedName = itemName.trim();
  let itemNameError: string | undefined;

  if (!trimmedName) {
    itemNameError = 'Please enter a generic item name (e.g. Powerbank, Water bottle).';
  } else if (trimmedName.length > 40) {
    itemNameError = 'Item name must be 40 characters or fewer.';
  }

  const rowErrors: RowLocalValidationError[] = questions.map(() => ({}));
  const seenQuestions = new Map<string, number>();
  const seenAnswers = new Map<string, number>();

  const publicDescLower = publicDescription.trim().toLowerCase();
  const itemNameLower = trimmedName.toLowerCase();

  questions.forEach((pair, idx) => {
    const qTrim = pair.q.trim();
    const aTrim = pair.a.trim();
    const qLower = qTrim.toLowerCase();
    const aLower = aTrim.toLowerCase();

    if (qTrim.length === 0) {
      rowErrors[idx].questionError = 'Question is required (at least 8 characters).';
    } else if (qTrim.length < 8) {
      rowErrors[idx].questionError = 'Question must be at least 8 characters.';
    } else if (seenQuestions.has(qLower)) {
      const firstIdx = seenQuestions.get(qLower)!;
      rowErrors[idx].questionError = 'Duplicate question. Write 3 distinct questions.';
      if (!rowErrors[firstIdx].questionError) {
        rowErrors[firstIdx].questionError = 'Duplicate question. Write 3 distinct questions.';
      }
    } else {
      seenQuestions.set(qLower, idx);
    }

    if (aTrim.length === 0) {
      rowErrors[idx].answerError = 'Answer is required (at least 2 characters).';
    } else if (aTrim.length < 2) {
      rowErrors[idx].answerError = 'Answer must be at least 2 characters.';
    } else {
      if (seenAnswers.has(aLower)) {
        const firstIdx = seenAnswers.get(aLower)!;
        rowErrors[idx].answerError = 'Duplicate answer. Each answer must be different.';
        if (!rowErrors[firstIdx].answerError) {
          rowErrors[firstIdx].answerError = 'Duplicate answer. Each answer must be different.';
        }
      } else {
        seenAnswers.set(aLower, idx);
      }

      if (
        !rowErrors[idx].answerError &&
        ((publicDescLower && publicDescLower.includes(aLower)) ||
          (itemNameLower && itemNameLower.includes(aLower)))
      ) {
        rowErrors[idx].answerError =
          'This answer already appears in the item name or public description. Use a detail only the owner knows.';
      }
    }
  });

  const hasRowError = rowErrors.some((row) => Boolean(row.questionError || row.answerError));

  return {
    valid: !itemNameError && !hasRowError,
    itemNameError,
    rowErrors,
  };
}
