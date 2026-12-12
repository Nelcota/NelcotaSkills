import type { inspectFieldError } from "./feedback.mts";

export type Status = "passed" | "failed" | "unmeasured" | "manual-review" | "not-executed";
type MeasuredStatus = Exclude<Status, "not-executed">;
export type SubmitAttempt =
  | "clicked"
  | "disabled"
  | "hidden"
  | "missing"
  | "ambiguous"
  | "unreachable";

type RequestCounts = {
  posts: number;
  blockedWrites: number;
  ignoredWrites?: number;
  jsonChecks?: readonly {
    passed: boolean;
    reason?: string;
    missing?: string[];
    mismatched?: string[];
  }[];
};

type Traffic = {
  beforeActivation: { posts: number };
  afterActivation: { blockedWrites: number };
  unattributed: { posts: number; blockedWrites: number };
};

type ResponseFeedback = {
  delivered: boolean;
  shown: boolean;
  visibility: "hidden" | "visible" | "manual-review";
  changed?: boolean;
  messageMatches?: number;
};

export type RetryOutcome =
  | { status: "not-executed"; evidence: { reason: "recovery-preconditions-failed" } }
  | {
      status: MeasuredStatus;
      evidence: RequestCounts & {
        previousPosts: number;
        submitAttempt?: SubmitAttempt;
        response?: ResponseFeedback | null;
        network?: Traffic;
        reason?: "page-navigated";
        observedStatus?: MeasuredStatus;
      };
    };

type ErrorSample = Awaited<ReturnType<typeof inspectFieldError>>;

type ScenarioEvidence = RequestCounts & {
  screenshotUnavailable?: boolean;
  blockedWritesBeforeActivation?: number;
  submitAttempt?: SubmitAttempt;

  expectedFields?: readonly string[];
  feedback?: ErrorSample | ErrorSample[];
  unrelatedErrors?: string[];

  network?: Traffic & {
    beforeSecondAttemptPosts?: number;
    postsSinceSecondActivation?: number | null;
    afterResponseReleasePosts?: number;
    observationWindowMs?: number;
  };
  response?: ResponseFeedback | null;

  errorShown?: boolean;
  fields?: { field: string; preserved: boolean | null }[];
  preservationWindowMs?: number;
  retry?: RetryOutcome;

  trigger?: "click" | "Enter";
  firstPost?: boolean;
  secondAttempt?: SubmitAttempt | "pressed" | "not-attempted";
  secondClick?: boolean;
  enterTarget?: string | null;
  pendingPosts?: number;
  successShown?: boolean;
};

type Interruption =
  | { reason: "form-or-field-unavailable"; unavailable: { selector: string; matches: number }[] }
  | { reason: "unsupported-control"; unsupported: { selector: string; control: string | null }[] }
  | { reason: "value-not-accepted"; selector: string }
  | { reason: "scenario-interrupted" }
  | {
      reason: "native-submission-unsupported" | "page-navigated";
      observedStatus: MeasuredStatus;
      navigations?: number;
      pageNavigations?: number;
      beforeNavigation: Omit<ScenarioEvidence, "retry">;
    };

export type Outcome = {
  status: MeasuredStatus;
  evidence: ScenarioEvidence & ({ reason?: never } | Interruption);
};

type SubmissionObservation = {
  submitAttempt: SubmitAttempt;
  time: number | null;
  requests: RequestCounts;
  traffic: Traffic;
  response: ResponseFeedback | null;
};

type FieldFeedback = {
  controlMatches?: number;
  messageMatches?: number;
  visibility?: "manual-review";
  invalidStateUnavailable?: boolean;
};

export const inspectableSubmit = (attempt: SubmitAttempt) =>
  attempt === "clicked" || attempt === "disabled";
export const hasWrites = ({ posts, blockedWrites }: RequestCounts) =>
  posts > 0 || blockedWrites > 0;

function payloadValid({ jsonChecks }: RequestCounts) {
  return jsonChecks?.every(({ passed }) => passed) !== false;
}

export function validationStatus(
  items: readonly FieldFeedback[],
  valid: boolean,
  submitAttempt: SubmitAttempt,
  writes: boolean,
): MeasuredStatus {
  if (writes) return "failed";
  if (
    !inspectableSubmit(submitAttempt) ||
    items.some(
      ({ controlMatches, messageMatches, invalidStateUnavailable }) =>
        controlMatches !== undefined || messageMatches !== undefined || invalidStateUnavailable,
    )
  ) {
    return "unmeasured";
  }
  if (items.some(({ visibility }) => visibility === "manual-review")) return "manual-review";
  return valid ? "passed" : "failed";
}

type SubmissionOptions = { previousPosts?: number; missingSecondAttempt?: boolean };

function submissionIssue(
  { submitAttempt, time, requests, traffic, response }: SubmissionObservation,
  { previousPosts, missingSecondAttempt = false }: SubmissionOptions = {},
): MeasuredStatus | undefined {
  // Writes blocked before the activation, such as page-load analytics, are reported without failing.
  const before = traffic.beforeActivation.posts;
  if (
    requests.posts > 1 ||
    traffic.afterActivation.blockedWrites > 0 ||
    before > (previousPosts ?? 0)
  ) {
    return "failed";
  }
  if (previousPosts !== undefined && (submitAttempt === "hidden" || submitAttempt === "disabled"))
    return "failed";
  // An unknown start time prevents us from attributing a write to an activation.
  if (
    submitAttempt !== "clicked" ||
    time === null ||
    hasWrites(traffic.unattributed) ||
    missingSecondAttempt ||
    response?.messageMatches ||
    response?.delivered === false
  )
    return "unmeasured";
  if (previousPosts !== undefined && before !== previousPosts) return "failed";
  if (response?.visibility === "manual-review") return "manual-review";
}

function submissionStatus(
  observation: SubmissionObservation,
  verified: boolean,
  options?: SubmissionOptions,
): MeasuredStatus {
  const issue = submissionIssue(observation, options);
  if (issue) return issue;
  const { requests, response } = observation;
  return verified && requests.posts === 1 && payloadValid(requests) && response?.shown
    ? "passed"
    : "failed";
}

export function preservationStatus(observation: SubmissionObservation, fieldsPreserved: boolean) {
  return submissionStatus(observation, fieldsPreserved);
}

export function retryStatus(observation: SubmissionObservation, previousPosts: number) {
  return submissionStatus(observation, true, { previousPosts });
}

export function duplicateSubmissionStatus(
  observation: SubmissionObservation,
  firstPost: boolean,
  verified: boolean,
  pendingPosts: number,
) {
  return submissionStatus(observation, firstPost && verified && pendingPosts === 1, {
    missingSecondAttempt: firstPost && !verified,
  });
}
