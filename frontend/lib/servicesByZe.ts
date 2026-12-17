export interface ServiceCategoryItem {
  code: string;
  slug: string;
  title: string;
  summary: string;
  scopes: string[];
}

export const SERVICES_BY_ZE_CONTACT = {
  email: "services@zecreatives.com", // Replace with your Services by Zë contact email
  phone: "+234 000 000 0000", // Replace with your Services by Zë contact phone number
  phoneHref: "tel:+2340000000000",
};

export const SERVICES_BY_ZE_INTRO =
  "Services by Zë is the professional services offering of Zë Creative Studio. It brings together strategic, creative, production and digital capabilities to help clients develop ideas, build brands and execute projects.";

export const SERVICES_BY_ZE_CATEGORIES: ServiceCategoryItem[] = [
  {
    code: "01",
    slug: "brand-development-management",
    title: "Brand Development & Management",
    summary: "Building, positioning and managing brands.",
    scopes: [
      "Brand strategy and positioning",
      "Brand identity development",
      "Brand management",
      "Brand consulting",
      "Brand communication",
      "Rebranding and brand development",
    ],
  },
  {
    code: "02",
    slug: "creative-direction-design",
    title: "Creative Direction & Design",
    summary:
      "Developing creative concepts and translating ideas into visual experiences.",
    scopes: [
      "Creative direction",
      "Art direction",
      "Graphic design",
      "Visual identity design",
      "Digital and web design",
      "Packaging design",
      "Fashion and editorial design",
      "Campaign concepts and visual development",
    ],
  },
  {
    code: "03",
    slug: "marketing-media-communications",
    title: "Marketing, Media & Communications",
    summary:
      "Helping brands reach, communicate with and engage their audiences.",
    scopes: [
      "Marketing strategy",
      "Digital marketing",
      "Social media management",
      "Content strategy and creation",
      "Public relations",
      "Advertising and campaigns",
      "Influencer marketing",
      "Media planning and communications",
    ],
  },
  {
    code: "04",
    slug: "event-planning-production-management",
    title: "Event Planning, Production & Management",
    summary:
      "Planning, coordinating and delivering events from concept development through execution.",
    scopes: [
      "Event concept development and planning",
      "Event coordination and management",
      "Event production and execution",
      "Run-of-show and programme development",
      "Venue and vendor sourcing",
      "Guest experience and event logistics",
      "Creative direction and styling for events",
      "Event branding and promotional materials",
      "On-site production and coordination",
    ],
  },
  {
    code: "05",
    slug: "production-project-execution",
    title: "Production & Project Execution",
    summary:
      "Turning concepts and creative ideas into completed projects.",
    scopes: [
      "Creative production",
      "Project management",
      "Fashion production",
      "Photography and video production",
      "Exhibition and installation production",
      "Campaign execution",
      "Production coordination",
      "Creative team and supplier coordination",
    ],
  },
  {
    code: "06",
    slug: "sourcing-procurement",
    title: "Sourcing & Procurement",
    summary:
      "Finding, acquiring and coordinating the resources required to bring projects to life.",
    scopes: [
      "Creative sourcing",
      "Materials sourcing",
      "Vendor and supplier sourcing",
      "Procurement management",
      "Production sourcing",
      "Supplier coordination",
      "Product and merchandise sourcing",
      "Logistics coordination",
    ],
  },
  {
    code: "07",
    slug: "digital-technology-solutions",
    title: "Digital & Technology Solutions",
    summary:
      "Developing digital tools, platforms and technology-driven solutions for businesses.",
    scopes: [
      "Website development",
      "E-commerce solutions",
      "Application development",
      "Digital product development",
      "UI/UX design",
      "Business automation",
      "Digital transformation",
      "Technology consulting",
    ],
  },
];
