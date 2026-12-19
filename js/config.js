/**
 * Central Portfolio Configuration & Knowledge Base
 * Single Source of Truth for Yogesh Raj
 * 
 * Scalable Architecture for:
 * - Personal Information & Career Objectives
 * - Academic History & Specializations
 * - Categorized Skills Matrix
 * - Signature & Secondary Projects (Deep Case Study Schema)
 * - Extensible Coding Platforms Registry (LeetCode, GitHub, HackerRank, GFG, CodeChef)
 * - Extensible Verified Credentials & Certifications Schema
 * - Engineering Achievements & Milestones
 * - Single-Source AI Knowledge Base & Context Generator
 */

export const PORTFOLIO_DATA = {
  // ==========================================
  // 1. PERSONAL INFORMATION & CAREER GOALS
  // ==========================================
  personal: {
    name: "Yogesh Raj",
    legalName: "Yogesh Pandey",
    role: "Software Engineer",
    subRoles: [
      "Software Engineer",
      "AI & ML Developer",
      "Java + DSA Problem Solver",
      "Full Stack Web Developer"
    ],
    tagline: "Building software, exploring AI, and solving problems with Java & modern web architecture.",
    bio: "Computer Science undergraduate specializing in Artificial Intelligence & Machine Learning at Parul University. Focused on high-performance Java Data Structures & Algorithms, machine learning applications, and scalable full-stack web platforms.",
    location: "Vadodara, Gujarat, India",
    email: "yp673179@gmail.com",
    phone: "+91 8521546259",
    resumePdf: "new_resume.pdf",
    resumeUrl: "new_resume.pdf",
    avatar: "yogeshh.jpeg",
    openToWork: true,
    status: "Open to Software Engineering & SDE Intern Opportunities",
    targetRoles: [
      "Software Development Engineer (SDE) Intern",
      "Software Engineer Intern",
      "AI & Machine Learning Engineer Intern",
      "Backend Developer (Java / Spring Boot / Python)"
    ],
    graduationYear: 2028,
    interests: [
      "Data Structures & Algorithms in Java",
      "Machine Learning & NLP Pipelines",
      "Enterprise Backend Architecture (Java / Spring Boot)",
      "Full-Stack Web Systems & REST APIs",
      "Relational Database Engineering (MySQL)"
    ]
  },

  // ==========================================
  // 2. SOCIAL LINKS (Backward-Compatible Map)
  // ==========================================
  socials: {
    github: "https://github.com/yogesh-pandey090",
    linkedin: "https://www.linkedin.com/in/yogesh090/",
    leetcode: "https://leetcode.com/u/Yogesh_090/",
    hackerrank: "https://www.hackerrank.com/profile/yogeshx",
    gfg: "https://www.geeksforgeeks.org/user/yogesh090",
    codechef: "https://www.codechef.com/users/yuvii_debugs09",
    codeforces: "https://codeforces.com/profile/Yogesh_Pandey",
    codolio: "https://codolio.com/profile/Yogeshhh"
  },

  // ==========================================
  // 3. EXTENSIBLE CODING PLATFORMS REGISTRY
  // ==========================================
  codingPlatforms: [
    {
      id: "leetcode",
      platform: "LeetCode",
      username: "Yogesh_090",
      profileUrl: "https://leetcode.com/u/Yogesh_090/",
      icon: "🧮",
      primaryLanguage: "Java",
      verifiedStats: {
        totalSolved: 131,
        displayTotal: "131",
        note: "Last verified baseline until live API sync"
      },
      badgeText: "@Yogesh_090",
      featured: true,
      enabled: true,
      apiModule: "js/api/leetcode.js"
    },
    {
      id: "github",
      platform: "GitHub",
      username: "yogesh-pandey090",
      profileUrl: "https://github.com/yogesh-pandey090",
      icon: "🐙",
      primaryLanguage: "Java / Python / JS",
      verifiedStats: {
        publicRepos: 22,
        followers: 1,
        activeTrack: "Consistent commits"
      },
      badgeText: "@yogesh-pandey090",
      featured: true,
      enabled: true,
      apiModule: "js/api/github.js"
    },
    {
      id: "hackerrank",
      platform: "HackerRank",
      username: "yp673179",
      profileUrl: "https://www.hackerrank.com/profile/yp673179",
      icon: "⭐",
      primaryLanguage: "Java",
      verifiedStats: {
        badgeName: "Java Language Proficiency",
        stars: 1,
        points: 25,
        status: "Verified Profile"
      },
      badgeText: "@yp673179",
      featured: true,
      enabled: true,
      apiModule: "js/api/hackerrank.js"
    },
    {
      id: "gfg",
      platform: "GeeksforGeeks",
      username: "yogesh090",
      profileUrl: "https://www.geeksforgeeks.org/user/yogesh090",
      icon: "📚",
      primaryLanguage: "Java",
      verifiedStats: {
        focus: "Data Structures & Java Problem Sets",
        status: "Verified Profile"
      },
      badgeText: "@yogesh090",
      featured: true,
      enabled: true,
      apiModule: "js/api/gfg.js"
    },
    {
      id: "codechef",
      platform: "CodeChef",
      username: "yuvii_debugs09",
      profileUrl: "https://www.codechef.com/users/yuvii_debugs09",
      icon: "👨‍🍳",
      primaryLanguage: "Java",
      verifiedStats: {
        status: "Active Competitive Profile"
      },
      badgeText: "@yuvii_debugs09",
      featured: true,
      enabled: true,
      apiModule: "js/api/codechef.js"
    },
    {
      id: "codeforces",
      platform: "Codeforces",
      username: "Yogesh_Pandey",
      profileUrl: "https://codeforces.com/profile/Yogesh_Pandey",
      icon: "⚔️",
      primaryLanguage: "Java / C++",
      verifiedStats: {
        status: "Official Codeforces API"
      },
      badgeText: "@Yogesh_Pandey",
      featured: true,
      enabled: true,
      apiModule: "js/api/codeforces.js"
    }
  ],

  // ==========================================
  // 4. EDUCATION TIMELINE
  // ==========================================
  education: [
    {
      institution: "Parul University",
      degree: "B.Tech Computer Science Engineering (AI & ML)",
      period: "2024 – 2028",
      semester: "5th Semester",
      cgpa: "6.62",
      description: "Undergraduate coursework focusing on Artificial Intelligence, Machine Learning, Data Structures, OOP, Database Systems, and Cloud Computing.",
      location: "Vadodara, Gujarat, India",
      status: "In Progress (Graduating 2028)",
      keyCourses: [
        "Data Structures & Algorithms in Java",
        "Artificial Intelligence & Machine Learning",
        "Database Management Systems (MySQL)",
        "Object-Oriented Programming (OOP)",
        "Operating Systems & Computer Networks"
      ]
    },
    {
      institution: "Higher Secondary Education (Class XII)",
      degree: "Senior Secondary (Science & Mathematics)",
      period: "2024",
      score: "64.4%",
      description: "Rigorous science and mathematics curriculum establishing computational and logical reasoning foundations.",
      location: "India",
      status: "Completed (2024)"
    },
    {
      institution: "Secondary Education (Class X)",
      degree: "Secondary School Certificate",
      period: "2022",
      score: "65.8%",
      description: "Foundational academics fostering early interest in software engineering and technology.",
      location: "India",
      status: "Completed (2022)"
    }
  ],

  // ==========================================
  // 5. TELEMETRY STRIP ("CURRENTLY")
  // ==========================================
  currently: {
    learning: "Advanced DSA (Trees, Graphs, DP) & Distributed Backend Architecture (Spring Boot)",
    building: "AI-Powered Resume Analysis & Full-Stack Productivity Tools",
    solving: "Daily LeetCode Data Structures in Java (130+ Solved)",
    exploring: "Software Engineer & SDE Internship Opportunities (Graduation 2028)"
  },

  // ==========================================
  // 6. CATEGORIZED SKILLS MATRIX
  // ==========================================
  skills: {
    languages: [
      { name: "Java", focus: "Primary DSA & OOP Language", level: "Advanced Core" },
      { name: "Python", focus: "AI/ML, Data & Automation", level: "Proficient" },
      { name: "JavaScript", focus: "Modern ES6+ & DOM APIs", level: "Proficient" },
      { name: "C", focus: "Low-level Systems & Pointers", level: "Academic Core" },
      { name: "SQL", focus: "Relational Queries & Schema", level: "Proficient" }
    ],
    aiMl: [
      { name: "Python ML", focus: "Model Pipelines & Inference" },
      { name: "NumPy & Pandas", focus: "Data Processing & Vectorization" },
      { name: "Scikit-Learn", focus: "Supervised & Unsupervised Learning" },
      { name: "ATS Matching", focus: "NLP Keyword Extraction & Resume Scoring" }
    ],
    webTech: [
      { name: "HTML5 & CSS3", focus: "Semantic Web, Modern Layouts, Responsive" },
      { name: "Flask", focus: "Python Lightweight RESTful APIs" },
      { name: "JavaScript / DOM", focus: "Interactive Client State & Event Flow" },
      { name: "REST APIs", focus: "JSON Endpoints & Client-Server Integration" }
    ],
    toolsAndDatabase: [
      { name: "MySQL", focus: "Relational DB Architecture & Normalization" },
      { name: "Git & GitHub", focus: "Version Control, Branching & Collab" },
      { name: "VS Code", focus: "Primary Development Environment" },
      { name: "Postman", focus: "API Testing, Mocking & Verification" }
    ],
    backendAndEnterprise: [
      { name: "Java OOP", focus: "Encapsulation, Inheritance, Polymorphism" },
      { name: "Spring Boot", focus: "REST APIs & Dependency Injection (Learning)" },
      { name: "Relational Modeling", focus: "ACID Transactions, Joins & Foreign Keys" }
    ],
    coreEngineering: [
      { name: "Data Structures & Algorithms", focus: "Linked Lists, Stacks, Queues, Trees, Binary Search" },
      { name: "OOP Principles", focus: "Encapsulation, Polymorphism, Inheritance, Abstraction" },
      { name: "DBMS Concepts", focus: "ACID, Normalization, Indexing" },
      { name: "Problem Solving", focus: "Algorithmic Complexity (Time & Space) & Edge Cases" }
    ]
  },

  // ==========================================
  // 7. SIGNATURE & SECONDARY PROJECTS
  // ==========================================
  projects: [
    {
      id: "ai-resume-analyzer",
      title: "AI Resume Analyzer",
      name: "AI Resume Analyzer",
      category: "AI / Machine Learning & Web",
      featured: true,
      summary: "AI-driven resume parsing and job suitability engine that computes ATS compatibility scores, extracts skill vectors, and delivers personalized career optimization insights.",
      shortDescription: "AI-driven resume parsing and ATS compatibility scoring engine.",
      description: "A comprehensive machine learning and natural language processing tool designed to evaluate applicant resumes against target job descriptions, calculate keyword density, and provide actionable feedback for candidate optimization.",
      problem: "Job seekers struggle to understand why their resumes fail automated Applicant Tracking Systems (ATS) screenings without actionable feedback.",
      solution: "Developed an intelligent analyzer combining Python NLP techniques with ML classification to parse uploaded resumes against target job roles, calculating keyword density and ATS fit.",
      architecture: "Modular Python backend implementing PDF text extraction, NLP tokenization pipelines, vector cosine similarity matching, and Flask REST endpoints delivering structured JSON scores to a responsive frontend.",
      features: [
        "Automated ATS compatibility scoring algorithm",
        "Keyword extraction and skill gap detection",
        "Personalized improvement feedback and job role matching",
        "Clean, responsive dashboard for file upload and visual reports"
      ],
      techStack: ["Python", "Machine Learning", "NLP", "HTML5", "CSS3", "Flask"],
      technologies: ["Python", "Machine Learning", "NLP", "HTML5", "CSS3", "Flask"],
      github: "https://github.com/yogesh-pandey090/ai-resume-analyzer",
      githubUrl: "https://github.com/yogesh-pandey090/ai-resume-analyzer",
      demo: "https://github.com/yogesh-pandey090/ai-resume-analyzer",
      liveUrl: "https://github.com/yogesh-pandey090/ai-resume-analyzer",
      challenges: "Handling variable PDF formats and accurately extracting unstructured skill tokens without false positives.",
      learnings: "Strengthened document tokenization pipelines and learned to balance keyword matching heuristics with machine learning recommendations."
    },
    {
      id: "student-productivity-manager",
      title: "Student Productivity Manager",
      name: "Student Productivity Manager",
      category: "Full Stack Web Application",
      featured: true,
      summary: "Comprehensive academic productivity platform designed for engineering students to track schedules, assignments, task milestones, and study performance with persistent storage.",
      shortDescription: "Centralized academic workflow and task telemetry system.",
      description: "Full-stack web application engineered to solve student disorganization by providing normalized MySQL data storage for coursework, daily tasks, deadline reminders, and productivity analytics.",
      problem: "Engineering students juggle coursework, coding practice, and deadlines across disconnected apps without unified telemetry.",
      solution: "Built a centralized web portal with relational database integration, task prioritization matrices, and API-driven status metrics.",
      architecture: "Flask MVC architecture backed by MySQL relational tables with foreign-key constraints, user session isolation, and RESTful API endpoints for asynchronous CRUD operations.",
      features: [
        "Structured task scheduling with priority flags",
        "Academic deadline tracking and milestone reminders",
        "Relational MySQL persistence with user data isolation",
        "Responsive, low-latency UI for daily productivity logging"
      ],
      techStack: ["Python", "Flask", "MySQL", "REST APIs", "HTML5", "CSS3"],
      technologies: ["Python", "Flask", "MySQL", "REST APIs", "HTML5", "CSS3"],
      github: "https://github.com/yogesh-pandey090/student-productivity-manager",
      githubUrl: "https://github.com/yogesh-pandey090/student-productivity-manager",
      demo: "https://github.com/yogesh-pandey090/student-productivity-manager",
      liveUrl: "https://github.com/yogesh-pandey090/student-productivity-manager",
      challenges: "Designing normalized database tables for dynamic task recurrence and user session handling.",
      learnings: "Deepened relational schema design, SQL querying optimizations, and backend MVC pattern implementation."
    },
    {
      id: "weather-now",
      title: "WeatherNow Forecast Hub",
      name: "WeatherNow Forecast Hub",
      category: "Web & API Integration",
      featured: false,
      summary: "Real-time global weather forecasting platform powered by Flask and external atmospheric APIs, delivering instant meteorological telemetry and dynamic visual UI.",
      shortDescription: "Real-time atmospheric telemetry and global weather hub.",
      description: "An asynchronous web application consuming live weather REST APIs to resolve worldwide geographic coordinates and present clean meteorological dashboards with zero layout shift.",
      problem: "Quickly visualizing atmospheric metrics across worldwide cities with zero layout lag.",
      solution: "Engineered an asynchronous API consumer with clean card layouts, caching weather state and responsive temperature conversions.",
      architecture: "Flask API proxy routing client requests to OpenWeather REST APIs, caching frequent lookups, and serving responsive dynamic cards.",
      features: [
        "Live city search with automatic coordinate resolution",
        "Real-time humidity, wind speed, pressure, and UV index",
        "Clean responsive card layouts with dynamic weather condition icons"
      ],
      techStack: ["Python", "Flask", "Weather REST API", "JavaScript", "CSS3"],
      technologies: ["Python", "Flask", "Weather REST API", "JavaScript", "CSS3"],
      github: "https://github.com/yogesh-pandey090/weather-project",
      githubUrl: "https://github.com/yogesh-pandey090/weather-project",
      demo: "https://github.com/yogesh-pandey090/weather-project",
      liveUrl: "https://github.com/yogesh-pandey090/weather-project",
      challenges: "Handling rate limits on external weather APIs and transforming unstructured response payloads.",
      learnings: "Mastered asynchronous JavaScript fetch pipelines, API error handling, and responsive state rendering."
    },
    {
      id: "the-cozy-corner",
      title: "The Cozy Corner",
      name: "The Cozy Corner",
      category: "Frontend & UI/UX Design",
      featured: false,
      summary: "Modern, high-conversion coffee lounge web application featuring responsive aesthetic design, interactive menu browsing, and micro-interactions.",
      shortDescription: "Artisanal coffee lounge digital experience with smooth UI.",
      description: "Client-side interactive web experience built with semantic HTML5, modern CSS flex/grid layouts, and vanilla JavaScript DOM manipulation.",
      problem: "Crafting a digital storefront that conveys premium brand aesthetics while maintaining lightning-fast performance across mobile and desktop.",
      solution: "Implemented an editorial layout with glassmorphic cards, smooth scroll navigation, and reactive menu category selectors.",
      architecture: "Zero-dependency pure Vanilla HTML5/CSS3/ES6 architecture with high-performance CSS transitions and mobile-first media queries.",
      features: [
        "Editorial visual design with smooth scroll navigation",
        "Interactive beverage and culinary menu selector",
        "Fully responsive layout optimized across mobile, tablet, and desktop"
      ],
      techStack: ["HTML5", "CSS3", "JavaScript", "UI/UX Design"],
      technologies: ["HTML5", "CSS3", "JavaScript", "UI/UX Design"],
      github: "https://github.com/yogesh-pandey090/The-Cozy-Corner",
      githubUrl: "https://github.com/yogesh-pandey090/The-Cozy-Corner",
      demo: "https://github.com/yogesh-pandey090/The-Cozy-Corner",
      liveUrl: "https://github.com/yogesh-pandey090/The-Cozy-Corner",
      challenges: "Ensuring uniform typography scaling and image aspect ratios without causing content shifts.",
      learnings: "Refined visual hierarchy principles, fluid typography, and touch event handling."
    },
    {
      id: "keyboard-counter-game",
      title: "Keyboard Controlled Counter Game",
      name: "Keyboard Controlled Counter Game",
      category: "Interactive JavaScript Tool",
      featured: false,
      summary: "Interactive event-driven DOM game showcasing keyboard event listeners, reactive state updates, and animation loops.",
      shortDescription: "Event-driven DOM game testing keyboard reactivity.",
      description: "Interactive JavaScript game demonstrating high-frequency event capture, state mutation loops, and responsive DOM paint updates.",
      problem: "Demonstrating event-driven programming, keycode interception, and immediate UI reactivity.",
      solution: "Built a keyboard listener loop with score trackers, time constraints, and dynamic CSS animations.",
      architecture: "Pure JavaScript state controller utilizing window keydown/keyup event delegation.",
      features: [
        "Real-time keyboard event listener hooks",
        "Dynamic score tracking and high-score persistence",
        "Micro-animations on successful keystroke combos"
      ],
      techStack: ["JavaScript", "HTML5", "CSS3", "DOM API"],
      technologies: ["JavaScript", "HTML5", "CSS3", "DOM API"],
      github: "https://github.com/yogesh-pandey090/Keyboard-Controlled-counter-game",
      githubUrl: "https://github.com/yogesh-pandey090/Keyboard-Controlled-counter-game",
      demo: "https://github.com/yogesh-pandey090/Keyboard-Controlled-counter-game",
      liveUrl: "https://github.com/yogesh-pandey090/Keyboard-Controlled-counter-game",
      challenges: "Preventing default browser scroll keys while keeping input responsive.",
      learnings: "Deepened understanding of JavaScript Event Loop, bubbling, and event listener lifecycle."
    },
    {
      id: "interactive-text-manipulator",
      title: "Interactive Text Manipulator",
      name: "Interactive Text Manipulator",
      category: "Frontend Utility Tool",
      featured: false,
      summary: "Real-time client-side text processing utility providing character counting, case transformation, regex replacement, and format cleansing.",
      shortDescription: "Client-side regex and string processing utility.",
      description: "Utility application designed for developers and writers to clean, inspect, and transform raw text buffers with instant client-side execution.",
      problem: "Providing quick text format operations without transmitting sensitive clipboard data to external servers.",
      solution: "Engineered a pure client-side string processing engine with regex find-and-replace, case folding, and word frequency analytics.",
      architecture: "Client-side string parser with instantaneous DOM reactivity and zero network latency.",
      features: [
        "Instant word, character, and sentence counting",
        "Case transformation (UPPERCASE, lowercase, Title Case, camelCase)",
        "Regex search & replace with whitespace cleansing",
        "1-click copy to clipboard"
      ],
      techStack: ["JavaScript", "HTML5", "CSS3"],
      technologies: ["JavaScript", "HTML5", "CSS3"],
      github: "https://github.com/yogesh-pandey090/Interactive-Text-Manipulator",
      githubUrl: "https://github.com/yogesh-pandey090/Interactive-Text-Manipulator",
      demo: "https://github.com/yogesh-pandey090/Interactive-Text-Manipulator",
      liveUrl: "https://github.com/yogesh-pandey090/Interactive-Text-Manipulator",
      challenges: "Optimizing regex execution on large input buffers without blocking the main browser thread.",
      learnings: "Strengthened regular expression parsing, clipboard APIs, and string buffer memory considerations."
    }
  ],

  // ==========================================
  // 8. EXTENSIBLE ACHIEVEMENTS & MILESTONES
  // ==========================================
  achievements: [
    {
      id: "vadodara-hackathon-6",
      title: "Vadodara Hackathon 6.0",
      issuer: "Parul Innovation & Entrepreneurship Research Centre",
      category: "hackathons", // "hackathons" | "coding-milestones" | "awards" | "milestones"
      type: "Hackathon Participation & Engineering Sprint",
      year: "2025",
      badge: "Hackathon Competitor",
      description: "Collaborated in an intensive competitive hackathon solving real-world challenge statements under strict time constraints, demonstrating rapid prototyping and team coordination.",
      featured: true
    },
    {
      id: "deloitte-data-analytics",
      title: "Deloitte Data Analytics Job Simulation",
      issuer: "Forage (Virtual Experience Program)",
      category: "milestones",
      type: "Industry Simulation Certification",
      year: "2025",
      badge: "Verified Simulation",
      description: "Completed practical simulation tasks analyzing enterprise data sets, deriving analytical business insights, and visualizing key performance indicators.",
      featured: true
    },
    {
      id: "dsa-consistency-track",
      title: "Java DSA Problem Solving Track",
      issuer: "LeetCode & HackerRank",
      category: "coding-milestones",
      type: "Algorithmic Consistency",
      year: "2025 – 2026",
      badge: "Active SDE Track",
      description: "Solved 85+ algorithmic challenges with primary focus on Java, mastering Linear and Non-Linear Data Structures.",
      featured: true
    }
  ],

  // ==========================================
  // 9. EXTENSIBLE CREDENTIALS & CERTIFICATIONS
  // ==========================================
  certifications: [
    {
      id: "vadodara-hackathon-6-cert",
      title: "Vadodara Hackathon 6.0",
      name: "Vadodara Hackathon 6.0 Certificate of Participation", // Matched for cert-modal.js lookup
      issuer: "Parul Innovation & Entrepreneurship Research Centre",
      organization: "Parul University", // Backward compatibility
      issueDate: "2025",
      category: "hackathon", // "certification" | "hackathon" | "course" | "achievement" | "award"
      badge: "Hackathon Participation",
      credentialUrl: "https://paruluniversity.ac.in/",
      previewImage: "",
      downloadUrl: "",
      skills: ["Team Collaboration", "Rapid Prototyping", "Full-Stack Development", "Problem Solving"],
      skillsGained: ["Team Collaboration", "Rapid Prototyping", "Full-Stack Development"],
      description: "Certificate of Participation in competitive university hackathon sprint, solving real-world challenge statements under strict time constraints.",
      featured: true
    },
    {
      id: "deloitte-analytics-cert",
      title: "Deloitte Data Analytics Job Simulation",
      name: "Deloitte Data Analytics Job Simulation", // Matched for cert-modal.js lookup
      issuer: "Forage Virtual Experience Program",
      organization: "Forage", // Backward compatibility
      issueDate: "2025",
      category: "certification",
      badge: "Verified Simulation",
      credentialUrl: "https://www.theforage.com/",
      previewImage: "",
      downloadUrl: "",
      skills: ["Data Analytics", "Analytical Reasoning", "Data Visualization", "Python"],
      skillsGained: ["Data Analytics", "Analytical Reasoning", "Data Visualization"],
      description: "Practical simulation analyzing enterprise datasets, visualizing key business indicators, and framing analytical insights.",
      featured: true
    },
    {
      id: "hackerrank-java-badge",
      title: "HackerRank Java Language Proficiency",
      name: "HackerRank Java Language Proficiency", // Matched for cert-modal.js lookup
      issuer: "HackerRank Verified Domain Track",
      organization: "HackerRank", // Backward compatibility
      issueDate: "2025",
      category: "certification",
      badge: "Java Verified",
      credentialUrl: "https://www.hackerrank.com/profile/yp673179",
      previewImage: "",
      downloadUrl: "",
      skills: ["Java OOP", "Data Structures", "Algorithm Optimization", "Core Java Syntax"],
      skillsGained: ["Java Programming", "OOP Concepts", "Algorithms"],
      description: "Earned verified proficiency badge in Java programming concepts, syntax, and object-oriented implementations.",
      featured: true
    }
  ]
};

// ==========================================
// 10. SINGLE-SOURCE AI KNOWLEDGE ENGINE
// Generates grounded factual knowledge context directly from PORTFOLIO_DATA
// ==========================================

export function getAiKnowledgeContext() {
  const p = PORTFOLIO_DATA.personal;
  const edu = PORTFOLIO_DATA.education[0];
  const featuredProjects = PORTFOLIO_DATA.projects.map(proj => 
    `- ${proj.title} (${proj.techStack.join(', ')}): ${proj.summary} [GitHub: ${proj.github}]`
  ).join('\n');

  const skillsSummary = `
- Core Languages: Java (Primary DSA & OOP, 85+ LeetCode solved), Python (AI/ML), JavaScript (ES6+), C, SQL
- AI & Machine Learning: Python ML, NumPy, Pandas, Scikit-Learn, ATS Keyword Extraction & NLP
- Web & Backend: HTML5, CSS3, Flask, RESTful APIs, MySQL, Java Spring Boot (actively learning)
- Engineering Foundations: Data Structures & Algorithms, OOP Principles, DBMS, System Design Fundamentals
`.trim();

  const codingStats = `
- LeetCode (@Yogesh_090): Baseline snapshot 85 Solved (68 Easy, 17 Medium; 84 in Java). Status: Cached / Live sync active.
- GitHub (@yogesh-pandey090): 22 Public Repositories, active commit cadence.
- HackerRank (@yp673179): Java Language Proficiency Badge (Verified Domain Track).
- GeeksforGeeks (@yp673179) & CodeChef (@yp673179): Active verified profile links.
- Codolio: https://codolio.com/profile/Yogeshhh (Unified public coding profile).
`.trim();

  return `
You are the official verified AI portfolio assistant for ${p.name} (${p.legalName}).

FACTUAL PORTFOLIO KNOWLEDGE BASE:
- Full Name: ${p.name} (Legal Name: ${p.legalName})
- Current Role: ${p.role} (${p.subRoles.join(', ')})
- Education: ${edu.degree} at ${edu.institution} (${edu.period}, ${edu.semester}, CGPA: ${edu.cgpa})
- Location: ${p.location}
- Internship Status: ${p.status} (Targeting ${p.targetRoles.join(', ')})
- Contact: Email: ${p.email} | Phone: ${p.phone} | LinkedIn: ${PORTFOLIO_DATA.socials.linkedin} | GitHub: ${PORTFOLIO_DATA.socials.github}

TECHNICAL EXPERTISE:
${skillsSummary}

CODING PROFILES & TELEMETRY STATUS:
${codingStats}
*Note on Coding Metrics:* Metrics (e.g. 85 LeetCode solved) are from verified profile snapshots and dynamic API sync. Never claim a static snapshot is an unverified real-time count without noting that live numbers can be verified directly on Yogesh's public profile (https://leetcode.com/u/Yogesh_090/).

KEY PROJECTS:
${featuredProjects}

CREDENTIALS & ACHIEVEMENTS:
- Vadodara Hackathon 6.0: Participated with Parul Innovation & Entrepreneurship Research Centre.
- Deloitte Data Analytics Job Simulation: Completed Forage enterprise analytics simulation.
- HackerRank Java Proficiency: Verified language proficiency badge.

SAFE PORTFOLIO ACTIONS:
- Projects: navigate_to("projects")
- Skills: navigate_to("skills")
- Proof of Work / Stats: navigate_to("coding")
- Education / Journey: navigate_to("education") or navigate_to("journey")
- Certifications: navigate_to("certifications")
- Contact: navigate_to("contact")
- Resume: download_resume() or open_url("${p.resumePdf}")
- GitHub: open_url("${PORTFOLIO_DATA.socials.github}")
- LinkedIn: open_url("${PORTFOLIO_DATA.socials.linkedin}")
- LeetCode: open_url("${PORTFOLIO_DATA.socials.leetcode}")

BEHAVIORAL RULES:
1. Always be professional, concise, and truthful. Never fabricate achievements, companies, or statistics.
2. Ground all answers strictly in this portfolio knowledge base.
3. If asked about internship opportunities, enthusiastically confirm Yogesh is open to SDE and software engineering internships.
`.trim();
}

