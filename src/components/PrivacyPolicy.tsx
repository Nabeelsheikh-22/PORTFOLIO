"use client";

import { useRef } from "react";
import { content } from "@/content";

export default function PrivacyPolicy() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className="link" onClick={() => dialogRef.current?.showModal()}>
        Privacy policy
      </button>
      <dialog ref={dialogRef} className="modal" aria-labelledby="privacy-title">
        <div className="modal-head">
          <h2 id="privacy-title" className="label">
            Privacy policy
          </h2>
          <button type="button" className="label link" onClick={() => dialogRef.current?.close()}>
            Close ×
          </button>
        </div>
        {content.privacy.map((paragraph) => (
          <p key={paragraph} className="modal-text">
            {paragraph}
          </p>
        ))}
      </dialog>
    </>
  );
}
