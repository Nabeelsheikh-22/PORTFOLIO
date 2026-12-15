"use client";

import { useEffect, useRef, useState } from "react";
import { content } from "@/content";
import { sections } from "@/sections";

export default function Header() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector("a")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <header className="site-header label">
        <a href="#hero">{content.name}</a>
        <nav aria-label="Primary">
          <a href="#contact">Let&apos;s talk ↗</a>
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls="menu"
            onClick={() => setOpen(true)}
            className="uppercase"
          >
            Menu ≡
          </button>
        </nav>
      </header>

      <div
        id="menu"
        ref={menuRef}
        className="menu"
        data-menu
        data-open={open ? "true" : "false"}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <button type="button" className="menu-close label" onClick={() => setOpen(false)}>
          Close ×
        </button>
        <ol>
          {sections.map((section, i) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="display" onClick={() => setOpen(false)}>
                <span className="menu-index">{String(i + 1).padStart(3, "0")}</span>
                {section.label}
              </a>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
