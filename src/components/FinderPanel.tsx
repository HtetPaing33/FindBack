import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  EyeOff,
  Info,
  MapPin,
  PackageCheck,
  Pencil,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { analyzeFoundItem, reviewQuestions } from '../services/gemini';
import {
  COLLECTION_POINTS,
  CUSTOM_LOCATION_ID,
  DEFAULT_CUSTOM_HOURS,
  SAMPLE_PHOTOS,
  getCollectionPoint,
  type AnalyzeFoundItemResult,
  type AsyncState,
  type Listing,
  type QuestionReviewItem,
  type SamplePhotoOption,
  type VerificationQuestion,
} from '../types';
import {
  fetchSampleImageAsBlob,
  processImageBlob,
  type ProcessedPhoto,
} from '../utils/imageProcessing';
import {
  validateGoogleMapsUrl,
  validateReviewDraft,
  type RowLocalValidationError,
} from '../utils/validation';
import type { StoreMutationResult } from '../store/useListingsStore';
import { ErrorBanner } from './ErrorBanner';

interface FinderPanelProps {
  listings: Listing[];
  resetCounter: number;
  addListing: (listing: Listing) => StoreMutationResult;
  markHandedOver: (listingId: string) => StoreMutationResult;
}

type FinderStep = 'input' | 'review';

interface ReviewDraft {
  photo: ProcessedPhoto;
  analysis: AnalyzeFoundItemResult;
  itemName: string;
  itemNameWasSanitized: boolean;
  questions: VerificationQuestion[];
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.round(diffMs / 60_000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

function formatSensitiveWarning(details: string[]): string {
  if (details.length === 0) return '';
  const first = details[0].trim();
  const article = /^[aeiou]/i.test(first) ? 'an' : 'a';
  const summary =
    details.length === 1
      ? `${article} ${first.toLowerCase()}`
      : `${details.slice(0, 2).join(' and ').toLowerCase()}`;
  return `We detected ${summary}. Keep it safe, details are not shown publicly.`;
}

export function FinderPanel({
  listings,
  resetCounter,
  addListing,
  markHandedOver,
}: FinderPanelProps) {
  const fileInputId = useId();
  const itemNameInputId = useId();
  const pointSelectId = useId();
  const customPlaceId = useId();
  const customMapsId = useId();
  const customNoteId = useId();
  const customHoursId = useId();
  const reviewItemNameId = useId();
  const reviewQuestionPrefix = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<FinderStep>('input');

  // Step 1 inputs
  const [stagedPhoto, setStagedPhoto] = useState<ProcessedPhoto | null>(null);
  const [stagedSourceLabel, setStagedSourceLabel] = useState<string>('');
  const [sampleLoadingId, setSampleLoadingId] = useState<string | null>(null);

  const [itemNameHint, setItemNameHint] = useState<string>('');
  const [collectionPointId, setCollectionPointId] = useState<string>(
    COLLECTION_POINTS[0].id
  );
  const [customPlaceName, setCustomPlaceName] = useState<string>('');
  const [customMapsLink, setCustomMapsLink] = useState<string>('');
  const [customHandoverNote, setCustomHandoverNote] = useState<string>('');
  const [customHours, setCustomHours] = useState<string>('');

  const [placeNameError, setPlaceNameError] = useState<string | null>(null);
  const [mapsLinkError, setMapsLinkError] = useState<string | null>(null);

  // Step 1 async states
  const [analyzeStatus, setAnalyzeStatus] = useState<AsyncState>('idle');
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);

  // Step 2 Review draft & quality check states
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft | null>(null);
  const [reviewItemNameError, setReviewItemNameError] = useState<string | null>(null);
  const [rowLocalErrors, setRowLocalErrors] = useState<RowLocalValidationError[]>([{}, {}, {}]);
  const [reviewStatus, setReviewStatus] = useState<AsyncState>('idle');
  const [reviewApiError, setReviewApiError] = useState<string | null>(null);
  const [aiReviews, setAiReviews] = useState<QuestionReviewItem[] | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  // Published preview + live handover states
  const [createdListingId, setCreatedListingId] = useState<string | null>(null);
  const [confirmHandoverId, setConfirmHandoverId] = useState<string | null>(null);
  const [completedOpen, setCompletedOpen] = useState<boolean>(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>('');

  // Clear local states when demo data is reset
  useEffect(() => {
    setStep('input');
    setStagedPhoto(null);
    setStagedSourceLabel('');
    setItemNameHint('');
    setCollectionPointId(COLLECTION_POINTS[0].id);
    setCustomPlaceName('');
    setCustomMapsLink('');
    setCustomHandoverNote('');
    setCustomHours('');
    setPlaceNameError(null);
    setMapsLinkError(null);
    setAnalyzeStatus('idle');
    setAnalyzeError(null);
    setRejectionReason(null);
    setReviewDraft(null);
    setReviewItemNameError(null);
    setRowLocalErrors([{}, {}, {}]);
    setReviewStatus('idle');
    setReviewApiError(null);
    setAiReviews(null);
    setPublishError(null);
    setCreatedListingId(null);
    setConfirmHandoverId(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [resetCounter]);

  const createdListing = createdListingId
    ? listings.find((item) => item.id === createdListingId) ?? null
    : null;

  const activeListings = listings.filter((item) => item.status !== 'handed_over');
  const completedListings = listings.filter((item) => item.status === 'handed_over');

  const isCustomLocation = collectionPointId === CUSTOM_LOCATION_ID;

  // Derived location details from current Step 1 state
  const resolveLocationDetails = () => {
    if (!isCustomLocation) {
      const preset = getCollectionPoint(collectionPointId);
      return {
        collectionPointId: preset.id,
        locationLabel: preset.name,
        hoursText: preset.hours,
        mapsUrl: undefined as string | undefined,
        handoverNote: undefined as string | undefined,
      };
    }

    const mapsCheck = validateGoogleMapsUrl(customMapsLink);
    const trimmedPlace = customPlaceName.trim().slice(0, 60);
    const trimmedNote = customHandoverNote.trim().slice(0, 100);
    const trimmedHours = customHours.trim().slice(0, 60);

    return {
      collectionPointId: CUSTOM_LOCATION_ID,
      locationLabel: trimmedPlace,
      hoursText: trimmedHours || DEFAULT_CUSTOM_HOURS,
      mapsUrl: mapsCheck.valid ? mapsCheck.normalized : undefined,
      handoverNote: trimmedNote || undefined,
    };
  };

  const validateStep1Location = (): boolean => {
    if (!isCustomLocation) {
      setPlaceNameError(null);
      setMapsLinkError(null);
      return true;
    }

    let ok = true;
    if (!customPlaceName.trim()) {
      setPlaceNameError('Please enter a drop-off place name.');
      ok = false;
    } else {
      setPlaceNameError(null);
    }

    const urlRes = validateGoogleMapsUrl(customMapsLink);
    if (!urlRes.valid) {
      setMapsLinkError(urlRes.error ?? 'Please paste a valid Google Maps link.');
      ok = false;
    } else {
      setMapsLinkError(null);
    }

    return ok;
  };

  const clearReviewDraft = () => {
    setReviewDraft(null);
    setReviewItemNameError(null);
    setRowLocalErrors([{}, {}, {}]);
    setReviewStatus('idle');
    setReviewApiError(null);
    setAiReviews(null);
    setPublishError(null);
  };

  const resetPhotoSelection = () => {
    setStagedPhoto(null);
    setStagedSourceLabel('');
    setRejectionReason(null);
    setAnalyzeError(null);
    setAnalyzeStatus('idle');
    clearReviewDraft();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setAnalyzeError(null);
    setRejectionReason(null);
    setCreatedListingId(null);
    setAnalyzeStatus('idle');
    clearReviewDraft();

    try {
      const processed = await processImageBlob(file);
      setStagedPhoto(processed);
      setStagedSourceLabel(file.name || 'Camera photo');
      setStatusAnnouncement('Photo ready. Complete drop-off details and analyse item.');
    } catch (err) {
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Could not process that photo. Please try another image.'
      );
      setAnalyzeStatus('error');
    }
  };

  const handleSampleSelect = async (sample: SamplePhotoOption) => {
    if (analyzeStatus === 'loading' || sampleLoadingId) return;

    setAnalyzeError(null);
    setRejectionReason(null);
    setCreatedListingId(null);
    clearReviewDraft();
    setSampleLoadingId(sample.id);
    setStatusAnnouncement(`Loading sample photo: ${sample.label}.`);

    try {
      const blob = await fetchSampleImageAsBlob(sample.path);
      const processed = await processImageBlob(blob);
      setStagedPhoto(processed);
      setStagedSourceLabel(`Sample: ${sample.label}`);
      setAnalyzeStatus('idle');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setStatusAnnouncement(`Loaded sample photo ${sample.label}. Ready to analyse.`);
    } catch (err) {
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Could not load that sample photo. Please try again.'
      );
      setAnalyzeStatus('error');
    } finally {
      setSampleLoadingId(null);
    }
  };

  const runAnalysis = async () => {
    if (!stagedPhoto || analyzeStatus === 'loading') return;
    if (!validateStep1Location()) {
      setStatusAnnouncement('Please fix the highlighted drop-off location field first.');
      return;
    }

    setAnalyzeStatus('loading');
    setAnalyzeError(null);
    setRejectionReason(null);
    setCreatedListingId(null);
    setStatusAnnouncement('Analysing photo with Privacy Shield and drafting verification questions...');

    try {
      // Only send photo and optional item name hint — NEVER location, link, or note
      const analysis = await analyzeFoundItem(
        stagedPhoto.base64Data,
        stagedPhoto.mimeType,
        itemNameHint
      );

      if (!analysis.is_valid_item) {
        setRejectionReason(
          analysis.rejection_reason ||
            'This photo does not appear to show a lost-and-found item. Please take a clear photo of the object itself.'
        );
        setAnalyzeStatus('idle');
        setStatusAnnouncement('Photo rejected. Please retake a photo of the found item.');
        return;
      }

      setReviewDraft({
        photo: stagedPhoto,
        analysis,
        itemName: analysis.item_name.slice(0, 40),
        itemNameWasSanitized: analysis.item_name_was_sanitized,
        questions: analysis.verification_questions.slice(0, 3).map((pair) => ({
          q: pair.question,
          a: pair.expected_answer,
        })),
      });
      setReviewItemNameError(null);
      setRowLocalErrors([{}, {}, {}]);
      setAiReviews(null);
      setReviewApiError(null);
      setPublishError(null);
      setReviewStatus('idle');
      setAnalyzeStatus('success');
      setStep('review');
      setStatusAnnouncement('Analysis complete. Review details and questions before publishing.');
    } catch (err) {
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Could not analyse that photo right now. Please try again.'
      );
      setAnalyzeStatus('error');
      setStatusAnnouncement('Photo analysis failed. You can retry.');
    }
  };

  const handleStep1Submit = (event: React.FormEvent) => {
    event.preventDefault();
    void runAnalysis();
  };

  const handleReturnToReview = () => {
    if (!reviewDraft) return;
    if (!validateStep1Location()) {
      setStatusAnnouncement('Please fix the highlighted drop-off location field first.');
      return;
    }
    setStep('review');
    setStatusAnnouncement('Returned to review screen with your edited questions preserved.');
  };

  const commitPublish = () => {
    if (!reviewDraft) return;

    const location = resolveLocationDetails();
    if (!location.locationLabel) {
      setPublishError('Drop-off location name is missing. Click Edit next to the location.');
      return;
    }

    const newListing: Listing = {
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      collectionPointId: location.collectionPointId,
      itemName: reviewDraft.itemName.trim().slice(0, 40),
      locationLabel: location.locationLabel,
      ...(location.mapsUrl ? { mapsUrl: location.mapsUrl } : {}),
      ...(location.handoverNote ? { handoverNote: location.handoverNote } : {}),
      hoursText: location.hoursText,
      thumbBlurred: reviewDraft.photo.thumbBlurred,
      photoFull: reviewDraft.photo.photoFull,
      category: reviewDraft.analysis.category,
      color: reviewDraft.analysis.color,
      brand: reviewDraft.analysis.brand_if_visible,
      marks: reviewDraft.analysis.distinctive_marks,
      publicDescription: reviewDraft.analysis.public_description,
      sensitiveDetected: reviewDraft.analysis.sensitive_details_detected,
      questions: reviewDraft.questions.slice(0, 3).map((pair) => ({
        q: pair.q.trim(),
        a: pair.a.trim(),
      })),
      status: 'available',
      attempts: 0,
    };

    const saveRes = addListing(newListing);
    if (!saveRes.ok) {
      setPublishError(saveRes.error || 'Could not save this listing to browser storage.');
      setStatusAnnouncement('Storage error while publishing listing.');
      return;
    }

    setCreatedListingId(newListing.id);
    setStep('input');
    setStagedPhoto(null);
    setStagedSourceLabel('');
    setItemNameHint('');
    setCustomPlaceName('');
    setCustomMapsLink('');
    setCustomHandoverNote('');
    setCustomHours('');
    setPlaceNameError(null);
    setMapsLinkError(null);
    clearReviewDraft();
    setAnalyzeStatus('idle');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setStatusAnnouncement('Found item published safely behind Privacy Shield.');
  };

  const runPublishQualityCheck = async () => {
    if (!reviewDraft || reviewStatus === 'loading') return;

    setPublishError(null);
    setReviewApiError(null);
    setAiReviews(null);

    // 1. Local deterministic validation first (no AI call if invalid)
    const localCheck = validateReviewDraft(
      reviewDraft.itemName,
      reviewDraft.analysis.public_description,
      reviewDraft.questions
    );
    setReviewItemNameError(localCheck.itemNameError ?? null);
    setRowLocalErrors(localCheck.rowErrors);

    if (!localCheck.valid) {
      setStatusAnnouncement('Please fix the highlighted review errors before publishing.');
      return;
    }

    // 2. Text-only Gemini quality check (itemName, publicDescription, 3 Q&As ONLY — never location)
    setReviewStatus('loading');
    setStatusAnnouncement('Checking your verification questions for quality and privacy...');

    try {
      const response = await reviewQuestions({
        itemName: reviewDraft.itemName.trim(),
        publicDescription: reviewDraft.analysis.public_description,
        questions: reviewDraft.questions.map((pair) => ({
          question: pair.q.trim(),
          answer: pair.a.trim(),
        })),
      });

      const hasSensitive = response.reviews.some((r) => r.verdict === 'reveals_sensitive');
      const hasSoftIssue = response.reviews.some(
        (r) => r.verdict === 'too_guessable' || r.verdict === 'duplicate'
      );

      if (hasSensitive) {
        setAiReviews(response.reviews);
        setReviewStatus('success');
        setStatusAnnouncement(
          'Publishing blocked because an answer contains personal details. Please update the flagged row.'
        );
        return;
      }

      if (hasSoftIssue) {
        setAiReviews(response.reviews);
        setReviewStatus('success');
        setStatusAnnouncement(
          'One or more questions may be easy to guess or duplicated. You can fix them or publish anyway.'
        );
        return;
      }

      // All verdicts ok -> publish immediately
      setReviewStatus('success');
      commitPublish();
    } catch (err) {
      setReviewApiError(
        err instanceof Error
          ? err.message
          : 'Could not check your verification questions right now. Please try again.'
      );
      setReviewStatus('error');
      setStatusAnnouncement('Question quality check failed. You can retry.');
    }
  };

  const handleReviewSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runPublishQualityCheck();
  };

  const handleConfirmHandover = (listingId: string) => {
    const res = markHandedOver(listingId);
    if (!res.ok && res.error) {
      setAnalyzeError(res.error);
    } else {
      setConfirmHandoverId(null);
      setStatusAnnouncement('Item marked as handed over and moved to Completed.');
    }
  };

  const isStep1Busy = analyzeStatus === 'loading' || sampleLoadingId !== null;
  const isReviewBusy = reviewStatus === 'loading';
  const currentMapsInvalid = isCustomLocation && Boolean(mapsLinkError);
  const canReturnToReview =
    Boolean(reviewDraft) &&
    stagedPhoto !== null &&
    reviewDraft?.photo.photoFull === stagedPhoto.photoFull;

  const hasSensitiveReviewBlock = Boolean(
    aiReviews?.some((r) => r.verdict === 'reveals_sensitive')
  );
  const hasSoftReviewWarning = Boolean(
    !hasSensitiveReviewBlock &&
      aiReviews?.some((r) => r.verdict === 'too_guessable' || r.verdict === 'duplicate')
  );

  const reviewLocationSummary = resolveLocationDetails();

  return (
    <section aria-label="Found something" className="space-y-6">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      {/* STEP 2: Review before publishing */}
      {step === 'review' && reviewDraft ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
          <div className="mb-5">
            <p className="mb-1 text-xs font-semibold tracking-wide text-teal-700 dark:text-[var(--accent)]">
              Found something
            </p>
            <h1 className="text-xl font-bold tracking-tight text-[var(--foreground)]">
              Review before publishing
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
              Check the public listing details and fine-tune the 3 hidden verification questions before posting.
            </p>
          </div>

          <form onSubmit={handleReviewSubmit} noValidate className="space-y-5">
            {/* Blurred Preview + Editable Item Name */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[#F1F5F9]">
                <img
                  src={reviewDraft.photo.thumbBlurred}
                  alt="Blurred public preview of the found item"
                  className="h-full w-full object-cover"
                />
                <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-md bg-slate-900/85 px-1.5 py-0.5 text-[11px] font-medium text-white">
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  Blurred
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <label
                  htmlFor={reviewItemNameId}
                  className="block text-sm font-semibold text-[var(--foreground)]"
                >
                  Item name
                </label>
                <input
                  id={reviewItemNameId}
                  type="text"
                  maxLength={40}
                  required
                  disabled={isReviewBusy}
                  value={reviewDraft.itemName}
                  onChange={(event) => {
                    setReviewDraft({ ...reviewDraft, itemName: event.target.value });
                    setReviewItemNameError(null);
                    setAiReviews(null);
                  }}
                  aria-invalid={Boolean(reviewItemNameError)}
                  className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--foreground)] transition-colors disabled:opacity-60 ${
                    reviewItemNameError
                      ? 'border-rose-400 dark:border-rose-400'
                      : 'border-[var(--border)] hover:border-slate-400 dark:hover:border-slate-500'
                  }`}
                />
                {reviewDraft.itemNameWasSanitized && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 dark:text-[var(--accent)]">
                    <Info className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
                    We removed personal details from the name.
                  </p>
                )}
                {reviewItemNameError && (
                  <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                    {reviewItemNameError}
                  </p>
                )}
              </div>
            </div>

            {/* Public Description (read-only) */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--muted)]">
                Public description (visible to everyone)
              </p>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-sm leading-relaxed text-[var(--foreground)]">
                {reviewDraft.analysis.public_description}
              </div>
            </div>

            {/* Sensitive-detail warning if any */}
            {reviewDraft.analysis.sensitive_details_detected.length > 0 && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/45 dark:text-amber-100"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed font-medium">
                  {formatSensitiveWarning(reviewDraft.analysis.sensitive_details_detected)}
                </p>
              </div>
            )}

            {/* Drop-off location summary (read-only) with Edit link */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold text-[var(--muted)]">
                    Drop-off location
                  </p>
                  <p className="inline-flex items-center gap-1.5 break-words text-sm font-semibold text-[var(--foreground)]">
                    <MapPin className="h-4 w-4 shrink-0 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
                    <span>{reviewLocationSummary.locationLabel}</span>
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Hours: {reviewLocationSummary.hoursText}
                  </p>
                  {(reviewLocationSummary.mapsUrl || reviewLocationSummary.handoverNote) && (
                    <p className="text-xs text-teal-800 dark:text-[var(--accent)]">
                      {[
                        reviewLocationSummary.mapsUrl ? 'Google Maps link saved' : null,
                        reviewLocationSummary.handoverNote ? 'Handover note saved' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}{' '}
                      (hidden until ownership is verified)
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isReviewBusy}
                  onClick={() => {
                    setStep('input');
                    setStatusAnnouncement('Editing drop-off location. Your questions are kept.');
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-teal-800 underline-offset-4 transition-colors hover:bg-teal-50 hover:underline disabled:opacity-50 dark:text-[var(--accent)] dark:hover:bg-teal-950/60 whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
              </div>
            </div>

            {/* Three Editable Verification Q&A Rows */}
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  Ownership verification questions
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  You are holding the item, so use details nobody could guess from the public listing: a scratch, a sticker, inside colour, capacity, what&apos;s inside.
                </p>
              </div>

              {reviewDraft.questions.map((pair, idx) => {
                const qId = `${reviewQuestionPrefix}-q-${idx}`;
                const aId = `${reviewQuestionPrefix}-a-${idx}`;
                const localErr = rowLocalErrors[idx] ?? {};
                const aiReview = aiReviews?.find((entry) => entry.index === idx);
                const isSensitiveRow = aiReview?.verdict === 'reveals_sensitive';
                const isWarnRow =
                  aiReview?.verdict === 'too_guessable' || aiReview?.verdict === 'duplicate';

                return (
                  <div
                    key={qId}
                    className={`space-y-3 rounded-xl border p-3.5 sm:p-4 ${
                      isSensitiveRow
                        ? 'border-rose-300 bg-rose-50/40 dark:border-rose-500/50 dark:bg-rose-950/30'
                        : isWarnRow
                        ? 'border-amber-300 bg-amber-50/40 dark:border-amber-500/45 dark:bg-amber-950/30'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)]/70'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor={qId}
                        className="block text-sm font-semibold text-[var(--foreground)]"
                      >
                        Question {idx + 1}
                      </label>
                      <input
                        id={qId}
                        type="text"
                        disabled={isReviewBusy}
                        value={pair.q}
                        onChange={(event) => {
                          const nextQs = reviewDraft.questions.map((item, i) =>
                            i === idx ? { ...item, q: event.target.value } : item
                          );
                          setReviewDraft({ ...reviewDraft, questions: nextQs });
                          setRowLocalErrors((prev) =>
                            prev.map((errObj, i) =>
                              i === idx ? { ...errObj, questionError: undefined } : errObj
                            )
                          );
                          setAiReviews(null);
                        }}
                        aria-invalid={Boolean(localErr.questionError)}
                        className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] transition-colors disabled:opacity-60 ${
                          localErr.questionError
                            ? 'border-rose-400'
                            : 'border-[var(--border)] hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      />
                      {localErr.questionError && (
                        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                          {localErr.questionError}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={aId}
                        className="block text-xs font-semibold text-[var(--muted)]"
                      >
                        Answer {idx + 1} (only you and the verified owner will see this)
                      </label>
                      <input
                        id={aId}
                        type="text"
                        disabled={isReviewBusy}
                        value={pair.a}
                        onChange={(event) => {
                          const nextQs = reviewDraft.questions.map((item, i) =>
                            i === idx ? { ...item, a: event.target.value } : item
                          );
                          setReviewDraft({ ...reviewDraft, questions: nextQs });
                          setRowLocalErrors((prev) =>
                            prev.map((errObj, i) =>
                              i === idx ? { ...errObj, answerError: undefined } : errObj
                            )
                          );
                          setAiReviews(null);
                        }}
                        aria-invalid={Boolean(localErr.answerError)}
                        className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] transition-colors disabled:opacity-60 ${
                          localErr.answerError
                            ? 'border-rose-400'
                            : 'border-[var(--border)] hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      />
                      {localErr.answerError && (
                        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                          {localErr.answerError}
                        </p>
                      )}
                    </div>

                    {isSensitiveRow && aiReview && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/55 dark:text-rose-100"
                      >
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-300"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="font-bold">Personal data detected: </span>
                          <span>
                            {aiReview.tip ||
                              'Do not use names, ID, matric, IC, phone, or card numbers as answers.'}
                          </span>
                        </div>
                      </div>
                    )}

                    {isWarnRow && aiReview && (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100"
                      >
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="font-bold">
                            {aiReview.verdict === 'duplicate'
                              ? 'Duplicate question: '
                              : 'Easy to guess: '}
                          </span>
                          <span>
                            {aiReview.tip ||
                              'Try asking about a hidden detail only the true owner would remember.'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Loading Skeleton during reviewQuestions */}
            {reviewStatus === 'loading' && (
              <div
                aria-busy="true"
                className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
              >
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700/70" />
                <p className="text-xs font-medium text-[var(--muted)]">
                  Reviewing your questions for privacy and strength...
                </p>
              </div>
            )}

            {/* Sensitive Block Banner */}
            {hasSensitiveReviewBlock && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/55 dark:text-rose-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-300" aria-hidden="true" />
                <span>
                  Please remove personal data from the highlighted question or answer above before publishing.
                </span>
              </div>
            )}

            {/* Soft Warning Actions: Fix it / Publish anyway */}
            {hasSoftReviewWarning && (
              <div
                role="status"
                className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/45 dark:text-amber-100"
              >
                <p className="text-sm font-semibold">
                  Some questions could be stronger. Would you like to improve them first?
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAiReviews(null);
                      setStatusAnnouncement('Edit your questions above and publish when ready.');
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] whitespace-nowrap"
                  >
                    Fix it
                  </button>
                  <button
                    type="button"
                    onClick={() => commitPublish()}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-amber-400 bg-white px-4 py-2 text-sm font-semibold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-400/50 dark:bg-[var(--surface)] dark:text-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap"
                  >
                    Publish anyway
                  </button>
                </div>
              </div>
            )}

            {/* API Failure Error Banner with Retry (never skipped or mocked) */}
            {reviewStatus === 'error' && reviewApiError && (
              <ErrorBanner
                message={reviewApiError}
                onRetry={() => void runPublishQualityCheck()}
              />
            )}

            {publishError && <ErrorBanner message={publishError} />}

            {/* Back & Publish buttons */}
            <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row">
              <button
                type="button"
                disabled={isReviewBusy}
                onClick={() => {
                  setStep('input');
                  setStatusAnnouncement('Returned to Step 1.');
                }}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-50 whitespace-nowrap sm:w-auto"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="submit"
                disabled={isReviewBusy}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400 whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {isReviewBusy ? 'Checking questions...' : 'Publish listing'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* STEP 1: Photo, Optional Item Name, Drop-off Location, Analyse item */
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
          <div className="mb-5">
            <p className="mb-1 text-xs font-semibold tracking-wide text-teal-700 dark:text-[var(--accent)]">
              Found something
            </p>
            <h1 className="text-xl font-bold tracking-tight text-[var(--foreground)]">
              List a found item safely
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
              Snap a photo of what you found. FindBack blurs the image publicly, hides personal details, and drafts 3 verification questions for you to review.
            </p>
          </div>

          <form onSubmit={handleStep1Submit} noValidate className="space-y-5">
            {/* Photo Picker */}
            <div className="space-y-3">
              <label
                htmlFor={fileInputId}
                className="block text-sm font-semibold text-[var(--foreground)]"
              >
                Item photo
              </label>

              <div className="rounded-xl border border-dashed border-slate-300 bg-[var(--surface-subtle)]/70 p-4 transition-colors hover:border-teal-600/60 dark:border-slate-600 dark:hover:border-teal-400/60">
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={isStep1Busy}
                  onChange={handleFileChange}
                  className="sr-only"
                />

                {stagedPhoto ? (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="relative h-28 w-36 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[#F1F5F9]">
                      <img
                        src={stagedPhoto.thumbBlurred}
                        alt="Blurred preview of your selected found item"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-slate-900/85 px-2 py-0.5 text-[11px] font-medium text-white">
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        Blurred
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {stagedSourceLabel}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--muted)]">
                        Resized and privacy-blurred for public display. The clear photo stays hidden until ownership is verified.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <label
                          htmlFor={fileInputId}
                          className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] whitespace-nowrap ${
                            isStep1Busy ? 'pointer-events-none opacity-50' : ''
                          }`}
                        >
                          <Camera className="h-4 w-4" aria-hidden="true" />
                          Change photo
                        </label>
                        <button
                          type="button"
                          disabled={isStep1Busy}
                          onClick={resetPhotoSelection}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 py-2 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] disabled:opacity-50 whitespace-nowrap"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label
                    htmlFor={fileInputId}
                    className={`flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg text-center ${
                      isStep1Busy ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-[var(--accent)]">
                      <Upload className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-[var(--foreground)]">
                      Take a photo or choose an image
                    </span>
                    <span className="text-xs text-[var(--muted)]">
                      Automatically resized to 800px and blurred publicly
                    </span>
                  </label>
                )}
              </div>

              {/* Bundled Sample Test Photos */}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-[var(--muted)]">
                  Or test with a bundled campus sample photo:
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SAMPLE_PHOTOS.map((sample) => {
                    const isLoadingThis = sampleLoadingId === sample.id;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        disabled={isStep1Busy}
                        onClick={() => handleSampleSelect(sample)}
                        className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left transition-colors hover:border-teal-600/60 hover:bg-teal-50/40 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:border-teal-400/50 dark:hover:bg-teal-950/35"
                      >
                        <span className="w-full truncate text-xs font-semibold text-[var(--foreground)]">
                          {isLoadingThis ? 'Loading...' : sample.label}
                        </span>
                        <span className="w-full truncate text-[11px] text-[var(--muted)]">
                          {sample.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 1. Optional Item Name */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor={itemNameInputId}
                  className="block text-sm font-semibold text-[var(--foreground)]"
                >
                  Item name{' '}
                  <span className="font-normal text-[var(--muted)]">(optional)</span>
                </label>
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  {itemNameHint.length}/40
                </span>
              </div>
              <input
                id={itemNameInputId}
                type="text"
                maxLength={40}
                disabled={isStep1Busy}
                value={itemNameHint}
                onChange={(event) => setItemNameHint(event.target.value)}
                placeholder="e.g. Powerbank, ID card holder, Water bottle"
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-slate-400 transition-colors hover:border-slate-400 disabled:opacity-60 dark:placeholder:text-slate-500 dark:hover:border-slate-500"
              />
              <p className="text-xs text-[var(--muted)]">
                Keep it generic. Don&apos;t include names or ID numbers.
              </p>
            </div>

            {/* 2. Drop-off Location Selector */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor={pointSelectId}
                  className="block text-sm font-semibold text-[var(--foreground)]"
                >
                  Drop-off location
                </label>
                <select
                  id={pointSelectId}
                  value={collectionPointId}
                  disabled={isStep1Busy}
                  onChange={(event) => {
                    const nextVal = event.target.value;
                    setCollectionPointId(nextVal);
                    if (nextVal !== CUSTOM_LOCATION_ID) {
                      setPlaceNameError(null);
                      setMapsLinkError(null);
                    }
                  }}
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:border-slate-400 disabled:opacity-60 dark:hover:border-slate-500"
                >
                  {COLLECTION_POINTS.map((point) => (
                    <option key={point.id} value={point.id}>
                      {point.name} ({point.hours})
                    </option>
                  ))}
                  <option value={CUSTOM_LOCATION_ID}>Custom location</option>
                </select>
              </div>

              {/* Custom Location Fields */}
              {isCustomLocation && (
                <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-4">
                  {/* a. Drop-off place name (required, max 60) */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        htmlFor={customPlaceId}
                        className="block text-sm font-semibold text-[var(--foreground)]"
                      >
                        Drop-off place name
                      </label>
                      <span className="text-xs text-[var(--muted)] tabular-nums">
                        {customPlaceName.length}/60
                      </span>
                    </div>
                    <input
                      id={customPlaceId}
                      type="text"
                      required
                      maxLength={60}
                      disabled={isStep1Busy}
                      value={customPlaceName}
                      onChange={(event) => {
                        setCustomPlaceName(event.target.value);
                        if (placeNameError && event.target.value.trim()) {
                          setPlaceNameError(null);
                        }
                      }}
                      onBlur={() => {
                        if (!customPlaceName.trim()) {
                          setPlaceNameError('Please enter a drop-off place name.');
                        }
                      }}
                      placeholder="e.g. Sunway University, Block C guard post"
                      aria-invalid={Boolean(placeNameError)}
                      className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-slate-400 transition-colors disabled:opacity-60 dark:placeholder:text-slate-500 ${
                        placeNameError
                          ? 'border-rose-400'
                          : 'border-[var(--border)] hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    />
                    {placeNameError && (
                      <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        {placeNameError}
                      </p>
                    )}
                  </div>

                  {/* b. Google Maps link (optional, strict validation) */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor={customMapsId}
                      className="block text-sm font-semibold text-[var(--foreground)]"
                    >
                      Google Maps link{' '}
                      <span className="font-normal text-[var(--muted)]">(optional)</span>
                    </label>
                    <input
                      id={customMapsId}
                      type="url"
                      inputMode="url"
                      disabled={isStep1Busy}
                      value={customMapsLink}
                      onChange={(event) => {
                        const val = event.target.value;
                        setCustomMapsLink(val);
                        const check = validateGoogleMapsUrl(val);
                        setMapsLinkError(check.valid ? null : check.error ?? null);
                      }}
                      onBlur={() => {
                        const check = validateGoogleMapsUrl(customMapsLink);
                        setMapsLinkError(check.valid ? null : check.error ?? null);
                      }}
                      placeholder="Paste a link from Google Maps (Share > Copy link)"
                      aria-invalid={Boolean(mapsLinkError)}
                      className={`min-h-[48px] w-full rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-slate-400 transition-colors disabled:opacity-60 dark:placeholder:text-slate-500 ${
                        mapsLinkError
                          ? 'border-rose-400'
                          : 'border-[var(--border)] hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    />
                    {mapsLinkError && (
                      <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        {mapsLinkError}
                      </p>
                    )}
                  </div>

                  {/* c. Handover note (optional, max 100) */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        htmlFor={customNoteId}
                        className="block text-sm font-semibold text-[var(--foreground)]"
                      >
                        Handover note{' '}
                        <span className="font-normal text-[var(--muted)]">(optional)</span>
                      </label>
                      <span className="text-xs text-[var(--muted)] tabular-nums">
                        {customHandoverNote.length}/100
                      </span>
                    </div>
                    <input
                      id={customNoteId}
                      type="text"
                      maxLength={100}
                      disabled={isStep1Busy}
                      value={customHandoverNote}
                      onChange={(event) => setCustomHandoverNote(event.target.value)}
                      placeholder="e.g. Ask the guard for the FindBack code"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-slate-400 transition-colors hover:border-slate-400 disabled:opacity-60 dark:placeholder:text-slate-500 dark:hover:border-slate-500"
                    />
                  </div>

                  {/* d. Opening hours or availability (optional, max 60) */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        htmlFor={customHoursId}
                        className="block text-sm font-semibold text-[var(--foreground)]"
                      >
                        Opening hours or availability{' '}
                        <span className="font-normal text-[var(--muted)]">(optional)</span>
                      </label>
                      <span className="text-xs text-[var(--muted)] tabular-nums">
                        {customHours.length}/60
                      </span>
                    </div>
                    <input
                      id={customHoursId}
                      type="text"
                      maxLength={60}
                      disabled={isStep1Busy}
                      value={customHours}
                      onChange={(event) => setCustomHours(event.target.value)}
                      placeholder="e.g. Mon–Fri, 8am–6pm"
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-slate-400 transition-colors hover:border-slate-400 disabled:opacity-60 dark:placeholder:text-slate-500 dark:hover:border-slate-500"
                    />
                  </div>
                </div>
              )}

              <p className="flex items-start gap-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
                <span>
                  Choose a public, staffed spot if possible. Don&apos;t use your home or hostel room.
                </span>
              </p>
            </div>

            {/* 3. Analyse item CTA (+ Return to review when editing location from Step 2) */}
            <div className="flex flex-col gap-2.5 sm:flex-row">
              {canReturnToReview && (
                <button
                  type="button"
                  disabled={isStep1Busy || currentMapsInvalid}
                  onClick={handleReturnToReview}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400 whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Return to review
                </button>
              )}
              <button
                type="submit"
                disabled={!stagedPhoto || isStep1Busy || currentMapsInvalid}
                className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed whitespace-nowrap ${
                  canReturnToReview
                    ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-subtle)] disabled:opacity-50'
                    : 'bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400'
                }`}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {analyzeStatus === 'loading' ? 'Analysing item...' : 'Analyse item'}
              </button>
            </div>
          </form>

          {/* Loading Skeleton */}
          {analyzeStatus === 'loading' && (
            <div
              aria-busy="true"
              className="mt-5 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-16 w-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700/70" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-700/70" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-700/70" />
                </div>
              </div>
              <p className="text-xs font-medium text-[var(--muted)]">
                Checking for sensitive details and drafting 3 verification questions...
              </p>
            </div>
          )}

          {/* Kind Rejection Card */}
          {rejectionReason && (
            <div
              role="status"
              className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/45 dark:text-amber-100"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
                <div className="flex-1 space-y-3">
                  <div>
                    <p className="text-sm font-semibold">
                      We couldn&apos;t list this photo
                    </p>
                    <p className="mt-1 text-sm leading-relaxed opacity-95">
                      {rejectionReason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetPhotoSelection();
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-400/50 dark:bg-[var(--surface)] dark:text-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Retake or choose another photo
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Clear Error Banner with Retry (never mocked) */}
          {analyzeStatus === 'error' && analyzeError && (
            <div className="mt-5">
              <ErrorBanner
                message={analyzeError}
                onRetry={stagedPhoto ? () => void runAnalysis() : undefined}
              />
            </div>
          )}

          {/* Listing Preview after Publishing */}
          {createdListing && (
            <div className="mt-5 space-y-4 rounded-2xl border border-teal-200 bg-teal-50/50 p-4 sm:p-5 dark:border-teal-500/40 dark:bg-teal-950/35">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  Published listing
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  {createdListing.status === 'claimed'
                    ? 'Claimed'
                    : createdListing.status === 'handed_over'
                    ? 'Handed over'
                    : 'Available'}
                </span>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row">
                <img
                  src={createdListing.thumbBlurred}
                  alt={`Blurred public preview of ${createdListing.itemName}`}
                  className="h-28 w-36 shrink-0 rounded-xl border border-[var(--border)] bg-[#F1F5F9] object-cover"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="text-base font-bold text-[var(--foreground)]">
                      {createdListing.itemName}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
                      <span className="capitalize">
                        {createdListing.category.replace('_', ' ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{createdListing.locationLabel}</span>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--foreground)]/90">
                    {createdListing.publicDescription}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-[var(--accent)]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
                    3 verification questions created and hidden from public
                  </p>
                </div>
              </div>

              {createdListing.sensitiveDetected.length > 0 && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                    aria-hidden="true"
                  />
                  <p className="text-xs leading-relaxed font-medium">
                    {formatSensitiveWarning(createdListing.sensitiveDetected)}
                  </p>
                </div>
              )}

              {createdListing.status === 'claimed' && createdListing.claim && (
                <div className="rounded-xl border border-teal-200 bg-[var(--surface)] p-3 text-sm font-semibold text-teal-900 dark:border-teal-500/40 dark:text-teal-200">
                  Claimed - ref{' '}
                  <span className="font-mono tabular-nums">
                    {createdListing.claim.refCode}
                  </span>{' '}
                  - hand over at {createdListing.locationLabel}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Found Listings (Live Sync with Handover Confirmation) */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-4 px-1">
          <h2 className="text-base font-bold text-[var(--foreground)]">
            Active campus listings
          </h2>
          <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
            {activeListings.length} active
          </span>
        </div>

        {activeListings.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
            All found items have been handed over.
          </div>
        ) : (
          <ul className="space-y-3">
            {activeListings.map((item) => {
              const isClaimed = item.status === 'claimed';
              const isConfirming = confirmHandoverId === item.id;

              return (
                <li
                  key={item.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-start gap-3.5">
                    <img
                      src={item.thumbBlurred}
                      alt={`Blurred preview of ${item.itemName}`}
                      className="h-16 w-20 shrink-0 rounded-xl border border-[var(--border)] bg-[#F1F5F9] object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--foreground)]">
                            {item.itemName}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
                            <span className="capitalize">
                              {item.category.replace('_', ' ')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.locationLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                        </div>

                        {isClaimed ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-teal-800 dark:text-[var(--accent)]">
                            <PackageCheck className="h-4 w-4 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
                            Claimed
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            <Clock className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                            Available
                          </span>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed text-[var(--foreground)]/85">
                        {item.publicDescription}
                      </p>

                      {item.sensitiveDetected.length > 0 && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                          Sensitive details detected and hidden from public
                        </p>
                      )}

                      {isClaimed && item.claim && (
                        <div className="mt-2 space-y-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3 dark:border-teal-500/40 dark:bg-teal-950/40">
                          <p className="text-xs leading-relaxed font-semibold text-teal-950 dark:text-teal-100">
                            Claimed - ref{' '}
                            <span className="font-mono tabular-nums">
                              {item.claim.refCode}
                            </span>{' '}
                            - hand over at {item.locationLabel}
                          </p>

                          {isConfirming ? (
                            <div
                              role="group"
                              aria-label="Confirm item handover"
                              className="flex flex-wrap items-center gap-2 pt-1"
                            >
                              <span className="w-full text-xs font-semibold text-[var(--foreground)] sm:mr-1 sm:w-auto">
                                Confirm item handed over?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleConfirmHandover(item.id)}
                                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] whitespace-nowrap"
                              >
                                Confirm handover
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmHandoverId(null)}
                                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmHandoverId(item.id)}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100/60 dark:border-teal-500/50 dark:text-[var(--accent)] dark:hover:bg-teal-950/70 whitespace-nowrap"
                            >
                              <PackageCheck className="h-4 w-4" aria-hidden="true" />
                              Mark as handed over
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Collapsed Completed Section for Handed-Over Items */}
      {completedListings.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            aria-expanded={completedOpen}
            onClick={() => setCompletedOpen((prev) => !prev)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--foreground)]">
              {completedOpen ? (
                <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
              )}
              Completed
            </span>
            <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
              {completedListings.length} handed over
            </span>
          </button>

          {completedOpen && (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] px-4">
              {completedListings.map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3.5">
                  <img
                    src={item.thumbBlurred}
                    alt={`Blurred preview of handed-over ${item.itemName}`}
                    className="h-12 w-16 shrink-0 rounded-lg border border-[var(--border)] bg-[#F1F5F9] object-cover opacity-80"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--foreground)]">
                          {item.itemName}
                        </p>
                        <span className="text-xs text-[var(--muted)]">
                          <span className="capitalize">
                            {item.category.replace('_', ' ')}
                          </span>
                          {' · '}
                          {item.locationLabel}
                          {item.claim && (
                            <>
                              {' · '}
                              <span className="font-mono tabular-nums">
                                {item.claim.refCode}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <CheckCircle2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        Handed over
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--muted)]">
                      {item.publicDescription}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
