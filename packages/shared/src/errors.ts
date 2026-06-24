export type ConstrueFormErrorCode =
  | "CONFIG"
  | "PARSE"
  | "PROVIDER"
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
