import { content } from "@/content";
import { storyLength } from "@/sections";
import Loader from "@/components/Loader";
import Experience from "@/components/Experience";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import Work from "@/components/Work";
import About from "@/components/About";
import Clients from "@/components/Clients";
import Contact from "@/components/Contact";

export default function Home() {
  return (
    <>
      <Loader />
      <Experience />
      <Header />
      <main className="story">
        <div
          className="story-track"
          data-story-track
          aria-hidden="true"
          style={{ height: `${(storyLength + 1) * 100}vh` }}
        />
        <Hero />
        <Work />
        <About />
        <Clients />
        <Contact />
      </main>
      {content.projects.map(
        (project) =>
          project.caseStudy && (
            <dialog key={project.id} id={`case-${project.id}`} className="modal" aria-label={project.title}>
              <div className="modal-head">
                <h2 className="label">{project.title}</h2>
                <form method="dialog">
                  <button className="label link">Close ×</button>
                </form>
              </div>
              <p className="modal-text">{project.caseStudy.summary}</p>
              <ul className="modal-text">
                {project.caseStudy.points.map((point) => (
                  <li key={point}>— {point}</li>
                ))}
              </ul>
              <a href={project.url} target="_blank" rel="noopener noreferrer" className="label link">
                &gt; Visit site
              </a>
            </dialog>
          ),
      )}
    </>
  );
}
