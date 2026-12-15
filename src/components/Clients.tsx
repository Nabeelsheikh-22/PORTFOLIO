import { content } from "@/content";

export default function Clients() {
  const { clients } = content;

  return (
    <section id="clients" data-scene="3" className="panel panel-clients">
      <div className="panel-copy">
        <h2 className="display panel-heading" data-scramble>
          Who I work with
        </h2>
        <p className="panel-text" data-scramble>
          {clients.text}
        </p>
        {clients.names.length > 0 && (
          <div className="marquee" aria-label="Clients">
            {/* Rendered twice so the CSS loop can wrap without a gap. */}
            {[0, 1].map((copy) => (
              <ul key={copy} className="marquee-track display" aria-hidden={copy === 1 ? "true" : undefined}>
                {clients.names.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ))}
          </div>
        )}
        <a href={clients.learnMore.href} className="label link">
          &gt; {clients.learnMore.label}
        </a>
      </div>
    </section>
  );
}
