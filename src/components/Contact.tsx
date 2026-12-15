import { content } from "@/content";
import ContactForm from "@/components/ContactForm";
import Footer from "@/components/Footer";

export default function Contact() {
  return (
    <section id="contact" data-scene="4" className="panel panel-contact">
      <div className="contact-copy">
        <h2 className="display contact-heading" data-scramble>
          {content.contact.heading}
        </h2>
        <div className="contact-line">
          <p className="label" data-scramble>
            {content.contact.line}
          </p>
          <ContactForm />
        </div>
        <ul className="contact-links label">
          {content.links.map((link) => {
            const external = !link.href.startsWith("mailto:");
            return (
              <li key={link.label}>
                <a
                  href={link.href}
                  className="link"
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                >
                  &gt; {link.label}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
      <Footer />
    </section>
  );
}
