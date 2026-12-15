import { content } from "@/content";

export default function Hero() {
  return (
    <section id="hero" data-scene="0" className="panel panel-hero">
      <h1 className="hero-name display" data-scramble>
        {content.name}
      </h1>
      <p className="hero-role label">
        {content.role.map((line) => (
          <span key={line} className="block" data-scramble>
            {line}
          </span>
        ))}
      </p>
    </section>
  );
}
