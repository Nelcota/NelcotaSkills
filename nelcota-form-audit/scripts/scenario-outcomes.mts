export type Status = "passed" | "failed" | "unmeasured" | "manual-review" | "not-executed";
export type Outcome = { status: Status; evidence: Record<string, unknown> };
export type SubmitAttempt = "clicked" | "disabled" | "hidden" | "missing" | "ambiguous" | "unreachable";

type RequestCounts = {
  posts: number;
  blockedWrites: number;
  jsonChecks?: readonly { passed: boolean }[];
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
  messageMatches?: number;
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

export const inspectableSubmit = (attempt: SubmitAttempt) => attempt === "clicked" || attempt === "disabled";
export const hasWrites = ({ posts, blockedWrites }: RequestCounts) => posts > 0 || blockedWrites > 0;

function payloadValid({ jsonChecks }: RequestCounts) {
  return jsonChecks?.every(({ passed }) => passed) !== false;
}

export function validationStatus(
  items: readonly FieldFeedback[], valid: boolean, submitAttempt: SubmitAttempt, writes: boolean,
): Status {
  if (writes) return "failed";
  if (!inspectableSubmit(submitAttempt) ||
    items.some(({ controlMatches, messageMatches, invalidStateUnavailable }) =>
      controlMatches !== undefined || messageMatches !== undefined || invalidStateUnavailable)) {
    return "unmeasured";
  }
  if (items.some(({ visibility }) => visibility === "manual-review")) return "manual-review";
  return valid ? "passed" : "failed";
}

function initialSubmissionIssue(
  { submitAttempt, time, requests, traffic, response }: SubmissionObservation,
  missingSecondAttempt = false,
): Status | undefined {
  // Writes blocked before the activation, such as page-load analytics, are reported without failing.
  if (requests.posts > 1 || traffic.afterActivation.blockedWrites > 0 || traffic.beforeActivation.posts > 0) {
    return "failed";
  }
  // A write without a browser start time cannot be placed before or after the activation.
  if (submitAttempt !== "clicked" || time === null || traffic.unattributed.posts ||
    traffic.unattributed.blockedWrites || missingSecondAttempt ||
    response?.messageMatches || response?.delivered === false) return "unmeasured";
  if (response?.visibility === "manual-review") return "manual-review";
}

export function preservationStatus(observation: SubmissionObservation, fieldsPreserved: boolean): Status {
  const issue = initialSubmissionIssue(observation);
  if (issue) return issue;

  const { requests, response } = observation;
  return requests.posts === 1 && payloadValid(requests) && response?.shown && fieldsPreserved ? "passed" : "failed";
}

export function retryStatus(observation: SubmissionObservation, previousPosts: number): Status {
  const { submitAttempt, time, requests, traffic, response } = observation;
  if (response?.messageMatches || response?.delivered === false ||
    (time !== null && (traffic.unattributed.posts || traffic.unattributed.blockedWrites)) ||
    (submitAttempt === "clicked" && time === null) ||
    ["missing", "ambiguous", "unreachable"].includes(submitAttempt)) return "unmeasured";
  if (response?.visibility === "manual-review") return "manual-review";

  return traffic.beforeActivation.posts === previousPosts && requests.posts === 1 &&
    !traffic.afterActivation.blockedWrites && payloadValid(requests) && response?.shown ? "passed" : "failed";
}

export function duplicateSubmissionStatus(
  observation: SubmissionObservation, firstPost: boolean, verified: boolean, pendingPosts: number,
): Status {
  const issue = initialSubmissionIssue(observation, firstPost && !verified);
  if (issue) return issue;

  const { requests, response } = observation;
  return firstPost && verified && pendingPosts === 1 && requests.posts === 1 &&
    payloadValid(requests) && response?.shown ? "passed" : "failed";
}
