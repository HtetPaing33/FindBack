export type ListingCategory =
  | 'wallet'
  | 'phone'
  | 'keys'
  | 'bag'
  | 'bottle'
  | 'electronics'
  | 'card_holder'
  | 'clothing'
  | 'stationery'
  | 'accessory'
  | 'other';

export type ListingStatus = 'available' | 'claimed' | 'handed_over';

export interface VerificationQuestion {
  q: string;
  a: string;
}

export interface ListingClaim {
  refCode: string;
  claimedAt: string;
}

export interface Listing {
  id: string;
  createdAt: string;
  collectionPointId: string;
  itemName: string;
  locationLabel: string;
  mapsUrl?: string;
  handoverNote?: string;
  hoursText: string;
  thumbBlurred: string;
  photoFull: string;
  category: ListingCategory;
  color: string;
  brand: string | null;
  marks: string[];
  publicDescription: string;
  sensitiveDetected: string[];
  questions: VerificationQuestion[];
  status: ListingStatus;
  attempts: number;
  claim?: ListingClaim;
}

export interface CollectionPoint {
  id: string;
  name: string;
  hours: string;
}

export const CUSTOM_LOCATION_ID = 'custom';
export const DEFAULT_CUSTOM_HOURS = 'Confirm with the finder or desk';

export const COLLECTION_POINTS: CollectionPoint[] = [
  { id: 'security-post', name: 'Security Post', hours: 'Open 24 hours' },
  { id: 'library-counter', name: 'Library Counter', hours: '8am–10pm' },
  { id: 'student-affairs', name: 'Student Affairs Office', hours: '9am–5pm' },
];

export function getCollectionPoint(id: string): CollectionPoint {
  return (
    COLLECTION_POINTS.find((point) => point.id === id) ?? {
      id,
      name: 'Campus Lost & Found Desk',
      hours: DEFAULT_CUSTOM_HOURS,
    }
  );
}

export interface SamplePhotoOption {
  id: string;
  label: string;
  hint: string;
  path: string;
}

export const SAMPLE_PHOTOS: SamplePhotoOption[] = [
  {
    id: 'keys',
    label: 'Keys with charm',
    hint: 'Valid item',
    path: '/samples/keys-with-charm.jpg',
  },
  {
    id: 'bottle',
    label: 'Bottle with sticker',
    hint: 'Valid item',
    path: '/samples/bottle-with-sticker.jpg',
  },
  {
    id: 'id-holder',
    label: 'Student ID holder',
    hint: 'Triggers Privacy Shield',
    path: '/samples/id-card-holder.jpg',
  },
  {
    id: 'portrait',
    label: 'Illustrated avatar',
    hint: 'Tests polite rejection',
    path: '/samples/portrait-avatar.png',
  },
];

export const MAX_VERIFICATION_ATTEMPTS = 2;

export type AsyncState = 'idle' | 'loading' | 'success' | 'error';

export interface AnalyzeFoundItemResult {
  is_valid_item: boolean;
  rejection_reason: string | null;
  item_name: string;
  item_name_was_sanitized: boolean;
  category: ListingCategory;
  color: string;
  brand_if_visible: string | null;
  distinctive_marks: string[];
  public_description: string;
  sensitive_details_detected: string[];
  verification_questions: {
    question: string;
    expected_answer: string;
  }[];
}

export interface PublicListingSummary {
  id: string;
  itemName: string;
  publicDescription: string;
  category: ListingCategory;
  color: string;
  brand: string | null;
  locationLabel: string;
  createdAt: string;
}

export interface MatchResultItem {
  listing_id: string;
  confidence: number;
  match_reason: string;
  mismatch_flags: string[];
}

export interface MatchListingsResult {
  matches: MatchResultItem[];
}

export type AnswerVerdict = 'correct' | 'partial' | 'incorrect' | 'no_answer';

export interface VerifyAnswerResult {
  index: number;
  verdict: AnswerVerdict;
  reason: string;
}

export interface VerifyAnswersResult {
  results: VerifyAnswerResult[];
  injection_attempt_detected: boolean;
}

export type QuestionReviewVerdict =
  | 'ok'
  | 'too_guessable'
  | 'reveals_sensitive'
  | 'duplicate';

export interface QuestionReviewItem {
  index: number;
  verdict: QuestionReviewVerdict;
  tip: string;
}

export interface ReviewQuestionsResult {
  reviews: QuestionReviewItem[];
}
