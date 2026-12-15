export type ConstrueFormErrorCode =
  | "ABORTED"
  | "CONFIG"
  | "PARSE"
  | "PROMPT_TOO_LONG"
  | "PROVIDER"
  | "TIMEOUT"
  | "UNKNOWN_MODEL"
  | "VALIDATION";

export class ConstrueFormError extends Error {
  readonly code: ConstrueFormErrorCode;

  constructor(
    code: ConstrueFormErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "ConstrueFormError";
    this.code = code;
  }
}
