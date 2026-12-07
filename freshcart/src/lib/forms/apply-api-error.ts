import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiClientError } from "@/lib/api/browser-client";

/**
 * Maps a BFF error to inline field errors and/or a form-level message.
 * Field keys are ignored when the schema has no matching input.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
  setFormError: (message: string | null) => void,
) {
  if (!(error instanceof ApiClientError)) {
    setFormError("Something went wrong. Please try again.");
    return;
  }

  let handledField = false;

  if (error.fieldErrors) {
    for (const [key, message] of Object.entries(error.fieldErrors)) {
      if ((fields as readonly string[]).includes(key)) {
        setError(key as Path<T>, { type: "server", message });
        handledField = true;
      }
    }
  }

  setFormError(handledField ? null : error.message);
}
