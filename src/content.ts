export type CaseStudy = {
  summary: string;
  points: string[];
};

export type Project = {
  id: string;
  title: string;
  role: string;
  description: string;
  stack: string[];
  url: string;
  cover: string | null;
  video: string | null;
  thumbs: string[];
  caseStudy: CaseStudy | null;
};

export type Link = {
  label: string;
  href: string;
};

const projects: Project[] = [
  {
    id: "001",
    title: "Nimmy",
    role: "",
    description: "A personal portfolio showcasing skills, projects, and professional experience.",
    stack: [],
    url: "https://nimmy.fr",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
  {
    id: "002",
    title: "SaveraaINT",
    role: "",
    description:
      "A global IT solutions provider offering innovative technology services and products.",
    stack: [],
    url: "https://saveraaintl.com/",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
  {
    id: "003",
    title: "Libras Chemical",
    role: "",
    description:
      "A leading supplier of electroplating chemicals and industrial solutions for various industries.",
    stack: [],
    url: "https://libraschemical.com.pk/",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
  {
    id: "004",
    title: "Nail Care Academy",
    role: "",
    description:
      "A leading supplier of electroplating chemicals and industrial solutions for various industries.",
    stack: [],
    url: "https://www.nailcareacademy.com/",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
  {
    id: "005",
    title: "Creta System",
    role: "",
    description:
      "A development studio building custom web apps, portals, CRMs and automations for businesses, alongside its own software products.",
    stack: [],
    url: "https://cretasystem.com/",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
  {
    id: "006",
    title: "Hoopoe",
    role: "",
    description:
      "An AI-powered school platform combining administration, a parent and teacher app, and an assistant that answers questions from a school's own documents.",
    stack: [],
    url: "https://hoopoe.info/",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
  {
    id: "007",
    title: "Khan Engineering Enterprises",
    role: "",
    description:
      "A Karachi-based engineering and construction firm that builds retail fuel outlets, from civil works to storage tanks and piping.",
    stack: [],
    url: "https://khanengineeringenterprises.com/",
    cover: null,
    video: null,
    thumbs: [],
    caseStudy: null,
  },
];

const email = "nabeel12sheikh@gmail.com";

export const content = {
  name: "Nabeel Sheikh",
  metaTitle: "Nabeel Sheikh — Web Developer Portfolio",
  metaDescription:
    "Freelance web developer building clean, responsive websites with WordPress, Shopify, and custom code.",
  role: [
    "Freelance web developer",
    "Clean, responsive, user-friendly websites",
    "WordPress · Shopify · Custom code",
  ],
  about: {
    text: "I am a freelance web developer with experience working on Shopify, WordPress, and custom-coded websites. I enjoy creating websites that are not only visually appealing but also functional and user-friendly. Currently, I am improving my skills in frontend development and building projects to gain more practical experience.",
    learnMore: { label: "Learn more", href: "https://github.com/Nabeelsheikh-22?tab=repositories" },
  },
  clients: {
    text: "Businesses and founders who need a website that works: Shopify stores, WordPress sites with custom themes and plugins, fully custom-coded builds, and SEO that helps people find them.",
    names: projects.map((project) => project.title),
    learnMore: { label: "Learn more", href: "#work" },
  },
  projects,
  email,
  links: [
    { label: "LinkedIn", href: "https://www.linkedin.com/feed?nis=true" },
    { label: "GitHub", href: "https://github.com/Nabeelsheikh-22?tab=repositories" },
    { label: "Mail", href: `mailto:${email}` },
  ] satisfies Link[],
  contact: {
    heading: "Let's talk about your next project",
    line: "Fill a quick form and I'll reach out within 24 hours",
  },
  formEndpoint: "",
  budgets: ["Under $500", "$500 – $1,500", "$1,500 – $5,000", "$5,000+"],
  privacy: [
    "This site does not use cookies, analytics or tracking.",
    "If you send the contact form, your name, email, budget and message are delivered to me so I can reply. They are not shared with anyone else or used for anything else.",
    `To have your message deleted, email ${email}.`,
  ],
  assets: {
    portrait: "/assets/portrait.jpg" as string | null,
    portraitDepth: null as string | null,
    tunnelVideo: null as string | null,
    alley: null as string | null,
    alleyDepth: null as string | null,
  },
};
