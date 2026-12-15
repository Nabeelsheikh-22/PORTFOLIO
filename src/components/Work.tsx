import Image from "next/image";
import { content } from "@/content";

export default function Work() {
  const { projects } = content;

  return (
    <section id="work" data-scene="1" data-phase="a" className="panel panel-work">
      <div className="work-list">
        <h2 className="work-heading display" data-scramble>
          Selected work
        </h2>
        <ol>
          {projects.map((project, i) => (
            <li key={project.id} data-project={i} data-active={i === 0 ? "" : undefined}>
              <a href={project.url} target="_blank" rel="noopener noreferrer" className="label">
                <span className="work-marker" aria-hidden="true">
                  ▪
                </span>
                <span data-scramble>
                  {project.id} {project.title}
                </span>
              </a>
            </li>
          ))}
        </ol>
      </div>

      <div className="work-titles" aria-hidden="true">
        {projects.map((project, i) => (
          <p key={project.id} data-work-title={i} data-active={i === 0 ? "" : undefined} className="display">
            {project.title}
          </p>
        ))}
      </div>

      <div className="work-info">
        {projects.map((project, i) => (
          <article key={project.id} data-work-info={i} data-active={i === 0 ? "" : undefined}>
            <h3 className="display">{project.title}</h3>
            {project.role && <p className="label">{project.role}</p>}
            <p className="work-description">{project.description}</p>
            {project.stack.length > 0 && (
              <ul className="work-stack label">
                {project.stack.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {project.thumbs.length > 0 && (
              <div className="work-thumbs">
                {project.thumbs.slice(0, 3).map((src) => (
                  <Image key={src} src={src} alt="" width={160} height={100} />
                ))}
              </div>
            )}
            <a href={project.url} target="_blank" rel="noopener noreferrer" className="label link">
              &gt; Visit site
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
