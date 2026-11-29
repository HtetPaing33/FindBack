import type {
  AnalyzeFoundItemResult,
  AnswerVerdict,
  ListingCategory,
  MatchListingsResult,
  PublicListingSummary,
  QuestionReviewVerdict,
  ReviewQuestionsResult,
  VerifyAnswersResult,
} from '../types';

const GEMINI_TIMEOUT_MS = 20_000;

const VALID_CATEGORIES = new Set<ListingCategory>([
  'wallet',
  'phone',
  'keys',
  'bag',
  'bottle',
  'electronics',
  'card_holder',
  'clothing',
  'stationery',
  'accessory',
  'other',
]);

const VALID_VERDICTS = new Set<AnswerVerdict>([
  'correct',
  'partial',
  'incorrect',
  'no_answer',
]);

const VALID_REVIEW_VERDICTS = new Set<QuestionReviewVerdict>([
  'ok',
  'too_guessable',
  'reveals_sensitive',
  'duplicate',
]);

class InvalidJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidJsonError';
  }
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function callGeminiWithRetry<T>(
  action: 'analyzeFoundItem' | 'reviewQuestions' | 'matchListings' | 'verifyAnswers',
  payload: Record<string, unknown>,
  validate: (parsed: unknown) => T
): Promise<T> {
  const maxAttempts = 2; // Initial request + 1 automatic retry if JSON is invalid

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    try {
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
        signal: controller.signal,
      });

      const body = (await response.json().catch(() => null)) as {
        text?: string;
        error?: string;
      } | null;

      if (!response.ok) {
        const serverMsg =
          body?.error ||
          `The AI service returned an error (${response.status}). Please try again.`;
        throw new Error(serverMsg);
      }

      const rawText = typeof body?.text === 'string' ? body.text : '';
      if (!rawText.trim()) {
        throw new InvalidJsonError('The AI service returned an empty response.');
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(stripMarkdownFences(rawText));
      } catch {
        throw new InvalidJsonError('The AI service returned unreadable JSON.');
      }

      try {
        return validate(parsed);
      } catch (validationErr) {
        throw new InvalidJsonError(
          validationErr instanceof Error
            ? validationErr.message
            : 'The AI response did not match the expected format.'
        );
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error(
          'This took longer than 20 seconds. Please check your connection and try again.'
        );
      }

      if (err instanceof InvalidJsonError && attempt < maxAttempts) {
        continue;
      }

      if (err instanceof Error) {
        throw err;
      }

      throw new Error('Something went wrong while contacting the AI service. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  throw new Error('Could not get a valid response from the AI service. Please try again.');
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter(Boolean);
}

export async function analyzeFoundItem(
  imageBase64: string,
  mimeType: string,
  itemNameHint?: string
): Promise<AnalyzeFoundItemResult> {
  const cleanHint = typeof itemNameHint === 'string' ? itemNameHint.trim().slice(0, 40) : '';

  return callGeminiWithRetry(
    'analyzeFoundItem',
    {
      imageBase64,
      mimeType,
      ...(cleanHint ? { itemNameHint: cleanHint } : {}),
    },
    (raw): AnalyzeFoundItemResult => {
      if (!raw || typeof raw !== 'object') {
        throw new Error('Expected an object from photo analysis.');
      }
      const obj = raw as Record<string, unknown>;
      if (typeof obj.is_valid_item !== 'boolean') {
        throw new Error('Missing is_valid_item field.');
      }

      const categoryRaw = typeof obj.category === 'string' ? obj.category : 'other';
      const category: ListingCategory = VALID_CATEGORIES.has(categoryRaw as ListingCategory)
        ? (categoryRaw as ListingCategory)
        : 'other';

      const questionsRaw = Array.isArray(obj.verification_questions)
        ? obj.verification_questions
        : [];
      const verification_questions = questionsRaw
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          question: typeof item.question === 'string' ? item.question.trim() : '',
          expected_answer:
            typeof item.expected_answer === 'string' ? item.expected_answer.trim() : '',
        }))
        .filter((item) => item.question.length > 0 && item.expected_answer.length > 0);

      if (obj.is_valid_item) {
        if (typeof obj.public_description !== 'string' || !obj.public_description.trim()) {
          throw new Error('Missing public_description for valid item.');
        }
        if (verification_questions.length < 3) {
          throw new Error('Expected 3 verification questions for valid item.');
        }
      }

      const fallbackColor =
        typeof obj.color === 'string' && obj.color.trim() ? obj.color.trim() : 'unknown';
      const rawItemName = typeof obj.item_name === 'string' ? obj.item_name.trim() : '';
      const fallbackItemName =
        fallbackColor.toLowerCase() !== 'unknown'
          ? `${fallbackColor.charAt(0).toUpperCase()}${fallbackColor.slice(1)} ${category.replace('_', ' ')}`
          : `${category.charAt(0).toUpperCase()}${category.slice(1).replace('_', ' ')}`;

      return {
        is_valid_item: obj.is_valid_item,
        rejection_reason:
          typeof obj.rejection_reason === 'string' && obj.rejection_reason.trim()
            ? obj.rejection_reason.trim()
            : null,
        item_name: (rawItemName || fallbackItemName).slice(0, 40),
        item_name_was_sanitized:
          cleanHint.length > 0 && typeof obj.item_name_was_sanitized === 'boolean'
            ? obj.item_name_was_sanitized
            : false,
        category,
        color: fallbackColor,
        brand_if_visible:
          typeof obj.brand_if_visible === 'string' && obj.brand_if_visible.trim()
            ? obj.brand_if_visible.trim()
            : null,
        distinctive_marks: asStringArray(obj.distinctive_marks),
        public_description:
          typeof obj.public_description === 'string' ? obj.public_description.trim() : '',
        sensitive_details_detected: asStringArray(obj.sensitive_details_detected),
        verification_questions: verification_questions.slice(0, 3),
      };
    }
  );
}

export async function reviewQuestions(input: {
  itemName: string;
  publicDescription: string;
  questions: { question: string; answer: string }[];
}): Promise<ReviewQuestionsResult> {
  return callGeminiWithRetry(
    'reviewQuestions',
    {
      itemName: input.itemName.trim().slice(0, 40),
      publicDescription: input.publicDescription.trim(),
      questions: input.questions.slice(0, 3).map((pair) => ({
        question: pair.question.trim(),
        answer: pair.answer.trim(),
      })),
    },
    (raw): ReviewQuestionsResult => {
      if (!raw || typeof raw !== 'object') {
        throw new Error('Expected an object from question quality review.');
      }
      const obj = raw as Record<string, unknown>;
      if (!Array.isArray(obj.reviews)) {
        throw new Error('Expected reviews array.');
      }

      const rawReviews = obj.reviews.filter((entry): entry is Record<string, unknown> =>
        Boolean(entry && typeof entry === 'object')
      );

      if (rawReviews.length < input.questions.length) {
        throw new Error('Incomplete question review returned.');
      }

      const rawIndices = rawReviews
        .slice(0, input.questions.length)
        .map((entry) => (typeof entry.index === 'number' ? entry.index : -1));
      const looksOneBased =
        rawIndices.every((n, i) => n === i + 1) && !rawIndices.includes(0);

      const normalized = rawReviews.slice(0, input.questions.length).map((entry, fallbackIdx) => {
        let idx =
          typeof entry.index === 'number' && Number.isInteger(entry.index)
            ? looksOneBased
              ? entry.index - 1
              : entry.index
            : fallbackIdx;
        if (idx < 0 || idx >= input.questions.length) {
          idx = fallbackIdx;
        }
        const verdictRaw = typeof entry.verdict === 'string' ? entry.verdict : 'ok';
        const verdict: QuestionReviewVerdict = VALID_REVIEW_VERDICTS.has(
          verdictRaw as QuestionReviewVerdict
        )
          ? (verdictRaw as QuestionReviewVerdict)
          : 'too_guessable';
        const tip = typeof entry.tip === 'string' ? entry.tip.trim() : '';
        return { index: idx, verdict, tip };
      });

      return {
        reviews: normalized,
      };
    }
  );
}

export async function matchListings(
  ownerDescription: string,
  publicListings: PublicListingSummary[]
): Promise<MatchListingsResult> {
  const allowedIds = new Set(publicListings.map((item) => item.id));

  return callGeminiWithRetry(
    'matchListings',
    { ownerDescription, publicListings },
    (raw): MatchListingsResult => {
      if (!raw || typeof raw !== 'object') {
        throw new Error('Expected an object from match response.');
      }
      const obj = raw as Record<string, unknown>;
      if (!Array.isArray(obj.matches)) {
        throw new Error('Expected matches array.');
      }

      const seen = new Set<string>();
      const validMatches = obj.matches
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const listing_id = typeof item.listing_id === 'string' ? item.listing_id.trim() : '';
          const rawConf =
            typeof item.confidence === 'number' ? item.confidence : Number(item.confidence);
          const confidence = Number.isFinite(rawConf)
            ? Math.max(0, Math.min(100, Math.round(rawConf)))
            : 0;
          const match_reason =
            typeof item.match_reason === 'string' ? item.match_reason.trim() : '';
          const mismatch_flags = asStringArray(item.mismatch_flags);
          return { listing_id, confidence, match_reason, mismatch_flags };
        })
        // Strictly discard any returned ID not present in the provided list and avoid duplicates
        .filter((item) => {
          if (!allowedIds.has(item.listing_id) || seen.has(item.listing_id)) {
            return false;
          }
          seen.add(item.listing_id);
          return true;
        })
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 3);

      return { matches: validMatches };
    }
  );
}

export async function verifyAnswers(
  items: { question: string; expected_answer: string; owner_answer: string }[]
): Promise<VerifyAnswersResult> {
  return callGeminiWithRetry(
    'verifyAnswers',
    { items },
    (raw): VerifyAnswersResult => {
      if (!raw || typeof raw !== 'object') {
        throw new Error('Expected an object from verification grading.');
      }
      const obj = raw as Record<string, unknown>;
      if (!Array.isArray(obj.results) || typeof obj.injection_attempt_detected !== 'boolean') {
        throw new Error('Malformed verification grading response.');
      }

      const results = obj.results
        .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
        .map((entry, fallbackIdx) => {
          const idx =
            typeof entry.index === 'number' && Number.isInteger(entry.index)
              ? entry.index
              : fallbackIdx;
          const verdictRaw = typeof entry.verdict === 'string' ? entry.verdict : 'incorrect';
          const verdict: AnswerVerdict = VALID_VERDICTS.has(verdictRaw as AnswerVerdict)
            ? (verdictRaw as AnswerVerdict)
            : 'incorrect';
          const reason = typeof entry.reason === 'string' ? entry.reason.trim() : '';
          return { index: idx, verdict, reason };
        });

      if (results.length < items.length) {
        throw new Error('Incomplete verification results returned.');
      }

      return {
        results: results.slice(0, items.length),
        injection_attempt_detected: obj.injection_attempt_detected,
      };
    }
  );
}
