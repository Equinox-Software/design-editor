export interface JsonFormsIssue {
  severity: "error" | "warning";
  message: string;
  /** Where in the form, e.g. "Search places / City". */
  path: string;
}
