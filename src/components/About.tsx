import { content } from "@/content";

export default function About() {
  const { about } = content;

  return (
    <section id="about" data-scene="2" className="panel panel-about">
      <div className="panel-copy">
        <h2 className="display panel-heading" data-scramble>
          About me
        </h2>
        <p className="panel-text" data-scramble>
          {about.text}
        </p>
        <a href={about.learnMore.href} target="_blank" rel="noopener noreferrer" className="label link">
          &gt; {about.learnMore.label}
        </a>
      </div>
    </section>
  );
}
