"use client";

import { useRef, useState, type FormEvent } from "react";
import { content } from "@/content";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "success" }
  | { kind: "error"; message: string };

export default function ContactForm() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    // Honeypot: the field is hidden from people, so only bots fill it. Show success without sending.
    if (data.get("company")) {
      setStatus({ kind: "success" });
      form.reset();
      return;
    }

    if (!content.formEndpoint) {
      setStatus({
        kind: "error",
        message: `The form isn't connected yet. Please email me at ${content.email}.`,
      });
      return;
    }

    setStatus({ kind: "sending" });
    try {
      const response = await fetch(content.formEndpoint, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          budget: data.get("budget"),
          message: data.get("message"),
        }),
      });
      if (!response.ok) throw new Error(`the server answered ${response.status}`);
      setStatus({ kind: "success" });
      form.reset();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStatus({
        kind: "error",
        message: `Your message wasn't sent (${reason}). Please try again or email ${content.email}.`,
      });
    }
  }

  return (
    <>
      <button
        type="button"
        className="form-open"
        aria-haspopup="dialog"
        onClick={() => {
          setStatus({ kind: "idle" });
          dialogRef.current?.showModal();
        }}
      >
        <span aria-hidden="true">↗</span>
        <span className="sr-only">Open the contact form</span>
      </button>

      <dialog ref={dialogRef} className="modal" aria-labelledby="contact-form-title">
        <div className="modal-head">
          <h2 id="contact-form-title" className="label">
            Quick form
          </h2>
          <button type="button" className="label link" onClick={() => dialogRef.current?.close()}>
            Close ×
          </button>
        </div>

        {status.kind === "success" ? (
          <p className="form-status" role="status">
            Thanks. Your message is on its way and I&apos;ll reply within 24 hours.
          </p>
        ) : (
          <form className="form" onSubmit={handleSubmit}>
            <label className="label">
              Name
              <input name="name" type="text" autoComplete="name" required />
            </label>
            <label className="label">
              Email
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label className="label">
              Budget
              <select name="budget" required defaultValue="">
                <option value="" disabled>
                  Select a range
                </option>
                {content.budgets.map((budget) => (
                  <option key={budget} value={budget}>
                    {budget}
                  </option>
                ))}
              </select>
            </label>
            <label className="label">
              Message
              <textarea name="message" rows={4} required />
            </label>
            <label className="form-trap" aria-hidden="true">
              Company
              <input name="company" type="text" tabIndex={-1} autoComplete="off" />
            </label>

            {status.kind === "error" && (
              <p className="form-status form-status-error" role="alert">
                {status.message}
              </p>
            )}

            <button type="submit" className="form-submit label" disabled={status.kind === "sending"}>
              {status.kind === "sending" ? "Sending…" : "> Send message"}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
