export type Message = { selector: string; text?: string };
export type Field = { selector: string; value: string; error: Message };

export type FormPlan = {
  form: string;
  submit: string;
  endpoint: string;
  fields: Field[];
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

function parseMessage(value: unknown, name: string): Message {
  if (!isRecord(value) || !isText(value.selector) ||
    (value.text !== undefined && !isText(value.text))) {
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

    if (used.has(entry.selector)) throw new Error(`Duplicate field selector: ${entry.selector}`);

    used.add(entry.selector);
    return {
      selector: entry.selector,
      value: entry.value,
      error: parseMessage(entry.error, `Field ${index + 1} error`),
    };
  });
}

export function parseFormPlan(value: unknown): FormPlan {
  if (!isRecord(value)) throw new Error("The form audit plan must be an object");

  const {
    form, submit, endpoint, fields, serverError, success, expectedJson,
    failureBody = { error: "The service is temporarily unavailable." },
    successBody = { ok: true },
    timeoutMs = 2500,
    observationMs = 300,
  } = value;

  if (!isText(form) || !isText(submit) || !isText(endpoint) ||
    !/^\/(?![\/\\])[^?#\\]*$/.test(endpoint)) {
    throw new Error("Provide form and submit selectors and a same-origin endpoint path");
  }

  if (!Array.isArray(fields) || fields.length === 0) {
    throw new Error("Provide at least one required field");
  }

  if (!duration(timeoutMs, 100, 30_000) || !duration(observationMs, 100, 10_000)) {
    throw new Error("timeoutMs must be 100 to 30000 and observationMs must be 100 to 10000");
  }
  if (expectedJson !== undefined && (!isRecord(expectedJson) || !Object.keys(expectedJson).length)) {
    throw new Error("expectedJson must be a non-empty object of expected POST fields");
  }

  return {
    form, submit, endpoint,
    fields: parseFields(fields),
    serverError: parseMessage(serverError, "serverError"),
    success: parseMessage(success, "success"),
    failureBody, successBody, timeoutMs, observationMs,
    ...(expectedJson !== undefined && { expectedJson }),
  };
}
