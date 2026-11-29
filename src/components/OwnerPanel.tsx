import { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  HelpCircle,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { matchListings, verifyAnswers } from '../services/gemini';
import {
  DEFAULT_CUSTOM_HOURS,
  MAX_VERIFICATION_ATTEMPTS,
  type AsyncState,
  type Listing,
  type MatchResultItem,
  type PublicListingSummary,
} from '../types';
import { validateGoogleMapsUrl } from '../utils/validation';
import type { ClaimMutationResult } from '../store/useListingsStore';
import { ErrorBanner } from './ErrorBanner';

interface OwnerPanelProps {
  listings: Listing[];
  resetCounter: number;
  recordFailedAttempt: (listingId: string) => {
    ok: boolean;
    attempts: number;
    error?: string;
  };
  claimListing: (listingId: string) => ClaimMutationResult;
}

type MessageLang = 'EN' | 'BM';

function getConfidenceMeta(confidence: number): {
  label: 'High' | 'Medium' | 'Low';
  className: string;
} {
  if (confidence >= 75) {
    return { label: 'High', className: 'text-emerald-800 dark:text-emerald-300' };
  }
  if (confidence >= 45) {
    return { label: 'Medium', className: 'text-amber-800 dark:text-amber-300' };
  }
  return { label: 'Low', className: 'text-slate-600 dark:text-slate-300' };
}

function buildPickupMessage(listing: Listing, lang: MessageLang): string {
  const locationLabel = listing.locationLabel;
  const hoursText = listing.hoursText || DEFAULT_CUSTOM_HOURS;
  const refCode = listing.claim?.refCode ?? 'FB-0000';
  const itemLabel = listing.itemName || listing.category.replace('_', ' ');

  if (lang === 'BM') {
    return `Salam/Hi, saya telah mengesahkan pemilikan barang hilang saya (${itemLabel}) melalui FindBack. Kod rujukan: ${refCode}. Lokasi pengambilan: ${locationLabel}. Waktu: ${hoursText}. Saya akan membawa kad pelajar saya semasa mengambilnya. Terima kasih!`;
  }

  return `Hi, I verified ownership of my lost ${itemLabel} on FindBack. Reference code: ${refCode}. Collection location: ${locationLabel}. Hours: ${hoursText}. I will bring my student ID when collecting it. Thank you!`;
}

export function OwnerPanel({
  listings,
  resetCounter,
  recordFailedAttempt,
  claimListing,
}: OwnerPanelProps) {
  const textareaId = useId();
  const questionPrefixId = useId();

  const [description, setDescription] = useState<string>('');
  const [matchStatus, setMatchStatus] = useState<AsyncState>('idle');
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchResultItem[]>([]);
  const [browseAll, setBrowseAll] = useState<boolean>(false);

  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [verifyStatus, setVerifyStatus] = useState<AsyncState>('idle');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [failedNotice, setFailedNotice] = useState<string | null>(null);

  const [claimedListingId, setClaimedListingId] = useState<string | null>(null);
  const [messageLang, setMessageLang] = useState<MessageLang>('EN');
  const [copied, setCopied] = useState<boolean>(false);

  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  // Clear local states when demo data is reset
  useEffect(() => {
    setDescription('');
    setMatchStatus('idle');
    setMatchError(null);
    setMatches([]);
    setBrowseAll(false);
    setSelectedListingId(null);
    setAnswers(['', '', '']);
    setVerifyStatus('idle');
    setVerifyError(null);
    setFailedNotice(null);
    setClaimedListingId(null);
    setCopied(false);
  }, [resetCounter]);

  const availableListings = listings.filter((item) => item.status === 'available');
  const selectedListing = selectedListingId
    ? listings.find((item) => item.id === selectedListingId) ?? null
    : null;
  const claimedListing = claimedListingId
    ? listings.find((item) => item.id === claimedListingId) ?? null
    : null;

  const safeClaimedMapsUrl =
    claimedListing?.mapsUrl && validateGoogleMapsUrl(claimedListing.mapsUrl).valid
      ? validateGoogleMapsUrl(claimedListing.mapsUrl).normalized
      : undefined;

  const runMatch = async () => {
    const trimmed = description.trim();
    if (!trimmed || matchStatus === 'loading') return;

    setMatchStatus('loading');
    setMatchError(null);
    setBrowseAll(false);
    setSelectedListingId(null);
    setClaimedListingId(null);
    setFailedNotice(null);
    setLiveAnnouncement('Searching available campus listings for your item...');

    // Strictly public fields only — NEVER mapsUrl, handoverNote, questions, or answers
    const publicPayload: PublicListingSummary[] = availableListings.map((item) => ({
      id: item.id,
      itemName: item.itemName,
      publicDescription: item.publicDescription,
      category: item.category,
      color: item.color,
      brand: item.brand,
      locationLabel: item.locationLabel,
      createdAt: item.createdAt,
    }));

    if (publicPayload.length === 0) {
      setMatches([]);
      setMatchStatus('success');
      setLiveAnnouncement('There are currently no available items to match.');
      return;
    }

    try {
      const response = await matchListings(trimmed, publicPayload);
      setMatches(response.matches);
      setMatchStatus('success');
      setLiveAnnouncement(
        response.matches.length > 0
          ? `Found ${response.matches.length} possible ${
              response.matches.length === 1 ? 'match' : 'matches'
            }.`
          : 'No strong match yet. You can browse all available items.'
      );
    } catch (err) {
      setMatchError(
        err instanceof Error
          ? err.message
          : 'Could not search listings right now. Please try again.'
      );
      setMatchStatus('error');
      setLiveAnnouncement('Search failed. You can retry.');
    }
  };

  const handleMatchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runMatch();
  };

  const openVerification = (listing: Listing) => {
    setSelectedListingId(listing.id);
    setAnswers(listing.questions.map(() => ''));
    setVerifyStatus('idle');
    setVerifyError(null);
    setFailedNotice(null);
    setClaimedListingId(null);
    setLiveAnnouncement(
      listing.attempts >= MAX_VERIFICATION_ATTEMPTS
        ? 'Verification is locked for this item. Please visit the counter with your student ID.'
        : 'Opened 3 ownership verification questions.'
    );
  };

  const runVerification = async () => {
    if (!selectedListing || verifyStatus === 'loading') return;
    if (selectedListing.attempts >= MAX_VERIFICATION_ATTEMPTS) return;

    setVerifyStatus('loading');
    setVerifyError(null);
    setFailedNotice(null);
    setLiveAnnouncement('Checking your verification answers...');

    const pairs = selectedListing.questions.map((questionObj, idx) => ({
      question: questionObj.q,
      expected_answer: questionObj.a,
      owner_answer: (answers[idx] ?? '').trim(),
    }));

    try {
      const graded = await verifyAnswers(pairs);

      // PASS LOGIC STRICTLY IN CODE, never delegated to the model
      let score = 0;
      for (const entry of graded.results) {
        if (entry.verdict === 'correct') {
          score += 1;
        } else if (entry.verdict === 'partial') {
          score += 0.5;
        }
      }
      const passed = score >= 2 && !graded.injection_attempt_detected;

      if (passed) {
        const claimRes = claimListing(selectedListing.id);
        if (!claimRes.ok) {
          setVerifyError(
            claimRes.error || 'Ownership passed, but we could not save the claim.'
          );
          setVerifyStatus('error');
          return;
        }
        setVerifyStatus('success');
        setClaimedListingId(selectedListing.id);
        setSelectedListingId(null);
        setLiveAnnouncement(
          `Ownership verified! Your reference code is ${
            claimRes.listing?.claim?.refCode ?? ''
          }. Full photo is now revealed.`
        );
      } else {
        const attemptRes = recordFailedAttempt(selectedListing.id);
        if (!attemptRes.ok && attemptRes.error) {
          setVerifyError(attemptRes.error);
          setVerifyStatus('error');
          return;
        }
        setVerifyStatus('idle');
        // Never show which individual answers were right or wrong
        setFailedNotice("Those answers didn't match.");
        setLiveAnnouncement(
          attemptRes.attempts >= MAX_VERIFICATION_ATTEMPTS
            ? "Those answers didn't match. Please visit the counter with your student ID."
            : "Those answers didn't match. You have one attempt remaining."
        );
      }
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : 'Could not verify your answers right now. Please try again.'
      );
      setVerifyStatus('error');
      setLiveAnnouncement('Verification check failed. You can retry.');
    }
  };

  const handleVerifySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runVerification();
  };

  const handleCopyMessage = async (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      setCopied(true);
      setLiveAnnouncement('Pickup message copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setLiveAnnouncement('Could not copy automatically. Please copy the message manually.');
    }
  };

  const visibleMatches = matches
    .map((match) => {
      const listing = availableListings.find((item) => item.id === match.listing_id);
      return listing ? { match, listing } : null;
    })
    .filter((entry): entry is { match: MatchResultItem; listing: Listing } => entry !== null);

  return (
    <section aria-label="Lost something" className="space-y-6">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Collection Card View (Shown ONLY after Verified Claim Pass) */}
      {claimedListing && claimedListing.claim && (
        <div className="rounded-2xl border border-teal-300 bg-[var(--surface)] p-5 sm:p-6 dark:border-teal-500/45">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-teal-800 dark:text-[var(--accent)]">
              <CheckCircle2 className="h-5 w-5 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
              Ownership verified — Collection Card
            </span>
            <button
              type="button"
              onClick={() => setClaimedListingId(null)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to search
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[#F1F5F9]">
            <img
              src={claimedListing.photoFull}
              alt={`Full unblurred photo of verified ${claimedListing.itemName}`}
              className="max-h-72 w-full object-contain"
            />
          </div>

          <div className="mt-4">
            <h2 className="text-base font-bold text-[var(--foreground)]">
              {claimedListing.itemName}
            </h2>
            <p className="text-xs capitalize text-[var(--muted)]">
              {claimedListing.category.replace('_', ' ')}
            </p>
          </div>

          <div className="mt-3 grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-[var(--muted)]">Reference code</p>
              <p className="mt-0.5 font-mono text-2xl font-semibold tracking-tight text-[var(--foreground)] tabular-nums">
                {claimedListing.claim.refCode}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--muted)]">Collection point</p>
              <p className="mt-0.5 inline-flex items-start gap-1.5 text-sm font-bold text-[var(--foreground)]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
                <span>{claimedListing.locationLabel}</span>
              </p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                {claimedListing.hoursText || DEFAULT_CUSTOM_HOURS}
              </p>
            </div>
          </div>

          {claimedListing.handoverNote && (
            <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3">
              <p className="text-xs font-semibold text-[var(--muted)]">Handover note</p>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--foreground)]">
                {claimedListing.handoverNote}
              </p>
            </div>
          )}

          {safeClaimedMapsUrl && (
            <div className="mt-4">
              <a
                href={safeClaimedMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] whitespace-nowrap"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Open in Google Maps
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          )}

          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-950 dark:border-teal-500/40 dark:bg-teal-950/45 dark:text-teal-100">
            <ShieldCheck className="h-5 w-5 shrink-0 text-teal-700 dark:text-[var(--accent)]" aria-hidden="true" />
            Bring your student ID when collecting this item.
          </div>

          {claimedListing.status === 'handed_over' && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--muted)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              Marked as handed over by the finder.
            </div>
          )}

          {/* Templated Copy-Ready Message with EN / BM Toggle */}
          <div className="mt-5 space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--foreground)]">
                Ready-to-send pickup message
              </span>
              <div
                role="group"
                aria-label="Message language"
                className="inline-flex rounded-xl bg-[var(--surface-subtle)] p-1"
              >
                {(['EN', 'BM'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={messageLang === lang}
                    onClick={() => {
                      setMessageLang(lang);
                      setCopied(false);
                    }}
                    className={`min-h-[44px] min-w-[48px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      messageLang === lang
                        ? 'bg-[var(--surface)] text-teal-800 shadow-sm dark:text-[var(--accent)]'
                        : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-sm leading-relaxed text-[var(--foreground)]">
              {buildPickupMessage(claimedListing, messageLang)}
            </div>

            <button
              type="button"
              onClick={() =>
                void handleCopyMessage(buildPickupMessage(claimedListing, messageLang))
              }
              className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                safeClaimedMapsUrl
                  ? 'border border-teal-700 bg-[var(--surface)] text-teal-800 hover:bg-teal-50 dark:border-teal-400/60 dark:text-[var(--accent)] dark:hover:bg-teal-950/60'
                  : 'bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Copied message
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
                  Copy message
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Verification Questions Card */}
      {!claimedListing && selectedListing && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={verifyStatus === 'loading'}
              onClick={() => {
                setSelectedListingId(null);
                setFailedNotice(null);
                setVerifyError(null);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] disabled:opacity-50 whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to matches
            </button>
            <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
              Attempts used: {Math.min(selectedListing.attempts, MAX_VERIFICATION_ATTEMPTS)} /{' '}
              {MAX_VERIFICATION_ATTEMPTS}
            </span>
          </div>

          <div className="mb-5 flex items-start gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
            <img
              src={selectedListing.thumbBlurred}
              alt={`Blurred preview of ${selectedListing.itemName}`}
              className="h-16 w-20 shrink-0 rounded-lg border border-[var(--border)] bg-[#F1F5F9] object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-bold text-[var(--foreground)]">
                {selectedListing.itemName}
              </p>
              <p className="text-xs text-[var(--muted)]">
                <span className="capitalize">
                  {selectedListing.category.replace('_', ' ')}
                </span>{' '}
                · {selectedListing.locationLabel}
              </p>
              <p className="text-sm leading-relaxed text-[var(--foreground)]/85">
                {selectedListing.publicDescription}
              </p>
            </div>
          </div>

          {selectedListing.status !== 'available' ? (
            <div
              role="status"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-sm text-[var(--muted)]"
            >
              This item is no longer available to claim.
            </div>
          ) : selectedListing.attempts >= MAX_VERIFICATION_ATTEMPTS ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-950 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-100"
            >
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-bold">
                    Verification locked
                  </p>
                  {failedNotice && (
                    <p className="text-sm opacity-95">{failedNotice}</p>
                  )}
                  <p className="text-sm font-medium">
                    Please visit the counter with your student ID.
                  </p>
                  <p className="pt-1 text-xs opacity-90">
                    Location: {selectedListing.locationLabel} (
                    {selectedListing.hoursText || DEFAULT_CUSTOM_HOURS})
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Confirm this item is yours
                </h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Answer these 3 details visible on the item. You can answer in English or Bahasa Malaysia.
                </p>
              </div>

              {selectedListing.questions.map((item, idx) => {
                const inputId = `${questionPrefixId}-q-${idx}`;
                return (
                  <div key={inputId} className="space-y-1.5">
                    <label
                      htmlFor={inputId}
                      className="block text-sm font-semibold text-[var(--foreground)]"
                    >
                      {idx + 1}. {item.q}
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      value={answers[idx] ?? ''}
                      disabled={verifyStatus === 'loading'}
                      onChange={(event) => {
                        const next = [...answers];
                        next[idx] = event.target.value;
                        setAnswers(next);
                      }}
                      placeholder="Type what you remember..."
                      className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-slate-400 transition-colors hover:border-slate-400 disabled:opacity-60 dark:placeholder:text-slate-500 dark:hover:border-slate-500"
                    />
                  </div>
                );
              })}

              {failedNotice && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm font-medium text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/45 dark:text-amber-100"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                    aria-hidden="true"
                  />
                  <div>
                    <p>{failedNotice}</p>
                    <p className="mt-0.5 text-xs opacity-90">
                      {MAX_VERIFICATION_ATTEMPTS - selectedListing.attempts}{' '}
                      {MAX_VERIFICATION_ATTEMPTS - selectedListing.attempts === 1
                        ? 'attempt'
                        : 'attempts'}{' '}
                      remaining before counter verification is required.
                    </p>
                  </div>
                </div>
              )}

              {verifyStatus === 'error' && verifyError && (
                <ErrorBanner
                  message={verifyError}
                  onRetry={() => void runVerification()}
                />
              )}

              {verifyStatus === 'loading' && (
                <div
                  aria-busy="true"
                  className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
                >
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700/70" />
                  <p className="text-xs font-medium text-[var(--muted)]">
                    Checking your answers securely...
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  verifyStatus === 'loading' ||
                  answers.every((entry) => entry.trim().length === 0)
                }
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400 whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {verifyStatus === 'loading' ? 'Verifying answers...' : 'Verify ownership'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Search Card (Always shown when not in active verification / collection card) */}
      {!claimedListing && !selectedListing && (
        <>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="mb-5">
              <p className="mb-1 text-xs font-semibold tracking-wide text-teal-700 dark:text-[var(--accent)]">
                Lost something
              </p>
              <h1 className="text-xl font-bold tracking-tight text-[var(--foreground)]">
                Find your lost item
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                Describe it in English, Bahasa Malaysia, Mandarin, or Manglish. Photos stay blurred until you answer 3 quick ownership questions.
              </p>
            </div>

            <form onSubmit={handleMatchSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor={textareaId}
                  className="block text-sm font-semibold text-[var(--foreground)]"
                >
                  Describe what you lost and where/when
                </label>
                <textarea
                  id={textareaId}
                  rows={3}
                  value={description}
                  disabled={matchStatus === 'loading'}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="e.g. Lost my blue Hydro Flask near library yesterday, or hilang dompet hitam dekat kafe..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-sm leading-relaxed text-[var(--foreground)] placeholder:text-slate-400 transition-colors hover:border-slate-400 disabled:opacity-60 dark:placeholder:text-slate-500 dark:hover:border-slate-500"
                />
              </div>

              <button
                type="submit"
                disabled={!description.trim() || matchStatus === 'loading'}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-400 whitespace-nowrap"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                {matchStatus === 'loading' ? 'Searching found items...' : 'Find my item'}
              </button>
            </form>

            {/* Loading Skeletons */}
            {matchStatus === 'loading' && (
              <div aria-busy="true" className="mt-5 space-y-3">
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4"
                  >
                    <div className="h-16 w-20 shrink-0 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700/70" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700/70" />
                      <div className="h-3 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-700/70" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Error State with Retry */}
            {matchStatus === 'error' && matchError && (
              <div className="mt-5">
                <ErrorBanner
                  message={matchError}
                  onRetry={() => void runMatch()}
                />
              </div>
            )}
          </div>

          {/* Ranked Match Results */}
          {matchStatus === 'success' && !browseAll && (
            <div className="space-y-3">
              {visibleMatches.length > 0 ? (
                <>
                  <div className="flex items-baseline justify-between gap-3 px-1">
                    <h2 className="text-base font-bold text-[var(--foreground)]">
                      Possible matches
                    </h2>
                    <button
                      type="button"
                      onClick={() => setBrowseAll(true)}
                      className="min-h-[44px] px-2 text-xs font-semibold text-teal-800 underline-offset-4 hover:underline dark:text-[var(--accent)] whitespace-nowrap"
                    >
                      Browse all ({availableListings.length})
                    </button>
                  </div>

                  <ul className="space-y-3">
                    {visibleMatches.map(({ match, listing }) => {
                      const conf = getConfidenceMeta(match.confidence);
                      const isLocked = listing.attempts >= MAX_VERIFICATION_ATTEMPTS;

                      return (
                        <li
                          key={listing.id}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
                        >
                          <div className="flex flex-col gap-4 sm:flex-row">
                            <img
                              src={listing.thumbBlurred}
                              alt={`Blurred preview of ${listing.itemName}`}
                              className="h-24 w-32 shrink-0 rounded-xl border border-[var(--border)] bg-[#F1F5F9] object-cover"
                            />
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${conf.className}`}
                                >
                                  {conf.label === 'High' ? (
                                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                  ) : conf.label === 'Medium' ? (
                                    <HelpCircle className="h-4 w-4" aria-hidden="true" />
                                  ) : (
                                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                                  )}
                                  <span>{conf.label} match</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {match.confidence}%
                                  </span>
                                </span>
                              </div>

                              <div>
                                <p className="text-base font-bold text-[var(--foreground)]">
                                  {listing.itemName}
                                </p>
                                <p className="mt-0.5 text-xs text-[var(--muted)]">
                                  <span className="capitalize">
                                    {listing.category.replace('_', ' ')}
                                  </span>
                                  {' · '}
                                  {listing.locationLabel}
                                </p>
                              </div>

                              <p className="text-sm leading-relaxed text-[var(--foreground)]/85">
                                {listing.publicDescription}
                              </p>

                              {match.match_reason && (
                                <p className="text-xs leading-relaxed text-[var(--muted)]">
                                  {match.match_reason}
                                </p>
                              )}

                              {match.mismatch_flags.length > 0 && (
                                <p className="inline-flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                                  <AlertTriangle
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Note: {match.mismatch_flags.join('; ')}
                                  </span>
                                </p>
                              )}

                              <div className="pt-1">
                                {isLocked ? (
                                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    Please visit the counter with your student ID.
                                  </p>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openVerification(listing)}
                                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-teal-700 bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 dark:border-teal-400/60 dark:text-[var(--accent)] dark:hover:bg-teal-950/60 whitespace-nowrap"
                                  >
                                    This is mine
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
                  <p className="text-base font-bold text-[var(--foreground)]">
                    No strong match yet
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-sm text-[var(--muted)]">
                    Try adding the colour, brand, or where you lost it—or browse all available campus items below.
                  </p>
                  <button
                    type="button"
                    onClick={() => setBrowseAll(true)}
                    className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-subtle)] whitespace-nowrap"
                  >
                    Browse all items ({availableListings.length})
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Idle Hint + Quick Browse Link */}
          {matchStatus === 'idle' && !browseAll && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--muted)]">
              <span className="tabular-nums">
                {availableListings.length} available found items on campus right now
              </span>
              <button
                type="button"
                onClick={() => setBrowseAll(true)}
                className="min-h-[44px] px-2 font-semibold text-teal-800 underline-offset-4 hover:underline dark:text-[var(--accent)] whitespace-nowrap"
              >
                Browse all items
              </button>
            </div>
          )}

          {/* Browse All Available Items Fallback */}
          {browseAll && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 px-1">
                <h2 className="text-base font-bold text-[var(--foreground)]">
                  All available items
                </h2>
                <button
                  type="button"
                  onClick={() => setBrowseAll(false)}
                  className="min-h-[44px] px-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)] whitespace-nowrap"
                >
                  Hide list
                </button>
              </div>

              {availableListings.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
                  No unclaimed items are available right now.
                </div>
              ) : (
                <ul className="space-y-3">
                  {availableListings.map((listing) => {
                    const isLocked = listing.attempts >= MAX_VERIFICATION_ATTEMPTS;

                    return (
                      <li
                        key={listing.id}
                        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                      >
                        <div className="flex items-start gap-3.5">
                          <img
                            src={listing.thumbBlurred}
                            alt={`Blurred preview of ${listing.itemName}`}
                            className="h-16 w-20 shrink-0 rounded-xl border border-[var(--border)] bg-[#F1F5F9] object-cover"
                          />
                          <div className="min-w-0 flex-1 space-y-2">
                            <div>
                              <p className="text-sm font-bold text-[var(--foreground)]">
                                {listing.itemName}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--muted)]">
                                <span className="capitalize">
                                  {listing.category.replace('_', ' ')}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{listing.locationLabel}</span>
                              </div>
                            </div>
                            <p className="text-sm leading-relaxed text-[var(--foreground)]/85">
                              {listing.publicDescription}
                            </p>
                            {isLocked ? (
                              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                Please visit the counter with your student ID.
                              </p>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openVerification(listing)}
                                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-teal-700 bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 dark:border-teal-400/60 dark:text-[var(--accent)] dark:hover:bg-teal-950/60 whitespace-nowrap"
                              >
                                This is mine
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
