export type Message = { selector: string; text?: string };
export type InvalidCase = { value: string; error: Message };
export type Field = {
  selector: string;
  value: string;
  error: Message;
  invalidCases: InvalidCase[];
};

export type FormPlan = {
  form: string;
  submit: string;
  endpoint: string;
  fields: Field[];

  emptySubmitFields: string[];
  enterTarget?: string;
  ignoreWrites: string[];
  retryAfterError: boolean;

  serverError: Message;
  success: Message;
  failureBody: unknown;
  successBody: unknown;
  expectedJson?: Record<string, unknown>;

  timeoutMs: number;
  observationMs: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function duration(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

// A misspelled option would otherwise fall back to its default without notice.
function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  name: string,
) {
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknown !== undefined) throw new Error(`Unknown key ${JSON.stringify(unknown)} in ${name}`);
}

function parseMessage(value: unknown, name: string): Message {
  if (isRecord(value)) rejectUnknownKeys(value, ["selector", "text"], name);
  if (
    !isRecord(value) ||
    !isText(value.selector) ||
    (value.text !== undefined && !isText(value.text))
  ) {
    throw new Error(`${name} needs a selector and optional text`);
  }

  return {
    selector: value.selector,
    ...(value.text !== undefined && { text: value.text }),
  };
}

function parseFields(entries: unknown[]): Field[] {
  const used = new Set<string>();

  return entries.map((entry, index) => {
    if (!isRecord(entry) || !isText(entry.selector) || !isText(entry.value)) {
      throw new Error(`Field ${index + 1} needs a selector and a non-empty valid value`);
    }

    rejectUnknownKeys(entry, ["selector", "value", "error", "invalidCases"], `Field ${index + 1}`);
    if (used.has(entry.selector)) throw new Error(`Duplicate field selector: ${entry.selector}`);

    used.add(entry.selector);

    const error = parseMessage(entry.error, `Field ${index + 1} error`);

    const invalid = entry.invalidCases === undefined ? [] : entry.invalidCases;
    if (!Array.isArray(invalid))
      throw new Error(`Field ${index + 1} invalidCases must be an array`);

    const invalidCases = invalid.map((item, caseIndex) => {
      if (isRecord(item))
        rejectUnknownKeys(
          item,
          ["value", "error"],
          `Field ${index + 1} invalid case ${caseIndex + 1}`,
        );
      if (
        !isRecord(item) ||
        typeof item.value !== "string" ||
        !item.value.length ||
        item.value === entry.value
      ) {
        throw new Error(
          `Field ${index + 1} invalid case ${caseIndex + 1} needs a distinct non-empty value`,
        );
      }

      return {
        value: item.value,
        error:
          item.error === undefined
            ? error
            : parseMessage(item.error, `Field ${index + 1} invalid case ${caseIndex + 1} error`),
      };
    });

    return {
      selector: entry.selector,
      value: entry.value,
      error,
      invalidCases,
    };
  });
}

// A prefix matches the same URL or continues at a path or query boundary.
export function coversUrl(prefix: string, href: string): boolean {
  if (!href.startsWith(prefix)) return false;
  const next = href[prefix.length];
  return next === undefined || /[/?]$/.test(prefix) || next === "/" || next === "?";
}

// Ignored writes may not hide the submission endpoint or every write of its origin.
export function resolveIgnoreWrites(
  plan: Pick<FormPlan, "endpoint" | "ignoreWrites">,
  page: URL,
): string[] {
  const endpoint = new URL(plan.endpoint, page);
  return plan.ignoreWrites.map((prefix) => {
    const href = new URL(prefix, page).href;
    if (coversUrl(href, endpoint.href)) {
      throw new Error(`ignoreWrites prefix ${prefix} covers the endpoint or its whole origin`);
    }
    return href;
  });
}

export function parseFormPlan(value: unknown): FormPlan {
  if (!isRecord(value)) throw new Error("The form audit plan must be an object");

  rejectUnknownKeys(
    value,
    [
      "form",
      "submit",
      "endpoint",
      "fields",

      "serverError",
      "success",
      "expectedJson",

      "emptySubmitFields",
      "enterTarget",
      "ignoreWrites",
      "retryAfterError",
      "failureBody",
      "successBody",

      "timeoutMs",
      "observationMs",
    ],
    "the plan",
  );

  const {
    form,
    submit,
    endpoint,
    fields,

    serverError,
    success,
    expectedJson,

    emptySubmitFields,
    enterTarget,
    ignoreWrites = [],
    retryAfterError = true,
    failureBody = { error: "The service is temporarily unavailable." },
    successBody = { ok: true },

    timeoutMs = 2500,
    observationMs = 300,
  } = value;

  if (
    !isText(form) ||
    !isText(submit) ||
    !isText(endpoint) ||
    !/^\/(?![/\\])[^?#\\]*$/.test(endpoint)
  ) {
    throw new Error("Provide form and submit selectors and a same-origin endpoint path");
  }

  if (!Array.isArray(fields) || fields.length === 0) {
    throw new Error("Provide at least one required field");
  }

  if (!duration(timeoutMs, 100, 30_000) || !duration(observationMs, 100, 10_000)) {
    throw new Error("timeoutMs must be 100 to 30000 and observationMs must be 100 to 10000");
  }

  if (
    expectedJson !== undefined &&
    (!isRecord(expectedJson) || !Object.keys(expectedJson).length)
  ) {
    throw new Error("expectedJson must be a non-empty object of expected POST fields");
  }

  if ((enterTarget !== undefined && !isText(enterTarget)) || typeof retryAfterError !== "boolean") {
    throw new Error(
      "enterTarget must be a non-empty selector and retryAfterError must be a boolean",
    );
  }
  if (
    !Array.isArray(ignoreWrites) ||
    !ignoreWrites.every(
      (prefix) =>
        isText(prefix) && (/^\/(?![/\\])/.test(prefix) || /^https?:\/\/[^/]/i.test(prefix)),
    )
  ) {
    throw new Error("ignoreWrites must list same-origin paths or absolute HTTP URLs");
  }

  // Paths resolve against the page origin. Absolute URLs are checked again once the page URL is known.
  resolveIgnoreWrites(
    { endpoint, ignoreWrites: ignoreWrites.filter((prefix) => prefix.startsWith("/")) },
    new URL("http://page-origin.invalid/"),
  );

  const parsedFields = parseFields(fields);
  const selectors = parsedFields.map(({ selector }) => selector);
  const expectedEmpty = emptySubmitFields === undefined ? selectors : emptySubmitFields;
  if (
    !Array.isArray(expectedEmpty) ||
    !expectedEmpty.length ||
    !expectedEmpty.every(
      (selector) => typeof selector === "string" && selectors.includes(selector),
    ) ||
    new Set(expectedEmpty).size !== expectedEmpty.length
  ) {
    throw new Error("emptySubmitFields must contain distinct selectors listed in fields");
  }

  return {
    form,
    submit,
    endpoint,
    fields: parsedFields,

    emptySubmitFields: expectedEmpty,
    ...(enterTarget !== undefined && { enterTarget }),
    ignoreWrites,
    retryAfterError,

    serverError: parseMessage(serverError, "serverError"),
    success: parseMessage(success, "success"),
    failureBody,
    successBody,

    timeoutMs,
    observationMs,
    ...(expectedJson !== undefined && { expectedJson }),
  };
}
