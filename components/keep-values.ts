import { startTransition, type FormEvent } from "react";

/**
 * onSubmit handler for a form driven by useActionState. React resets a form
 * after its action runs, which would clear what was typed when the server sends
 * back errors. Running the action from onSubmit instead keeps every field as is.
 * The form keeps action={formAction} too, so it still submits before hydration.
 */
export function keepValues(formAction: (form: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(form));
  };
}
