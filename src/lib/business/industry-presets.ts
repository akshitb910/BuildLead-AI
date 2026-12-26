export type IndustryPresetPack = {
  id: string;
  label: string;
  benchmarks: string[];
  applications: string[];
  segments: string[];
  clientTypes: string[];
  projectTypes: string[];
  roles: string[];
  keywords: string[];
  exampleProduct: string;
  exampleUsp: string;
  exampleGoal: string;
};

export const INDUSTRY_PACKS: IndustryPresetPack[] = [
  {
    id: "building-materials",
    label: "Building Materials & Tiles",
    benchmarks: [
      "Kajaria Ceramics",
      "Saint-Gobain",
      "Asian Paints",
      "Kohler",
      "Jaquar",
      "UltraTech",
      "Somany",
      "Pidilite",
    ],
    applications: [
      "Flooring",
      "Wall Cladding",
      "Commercial Interiors",
      "Lobby & Reception",
      "Bathrooms & Wet Areas",
      "Exterior Facade",
      "Parking & Outdoor",
    ],
    segments: [
      "Tile Retailers & Dealers",
      "Distributors",
      "Hotels",
      "Hospitals",
      "Real Estate Developers",
      "Builders",
      "Architects",
      "EPC Contractors",
    ],
    clientTypes: [
      "Multi-Brand Tile Showrooms & Retailers",
      "Regional Building Material Distributors",
      "5-Star & Boutique Hotel Chains",
      "Real Estate Developers",
      "Multi-Specialty Hospital Groups",
      "EPC & General Contractors",
      "Architecture & Interior Design Firms",
    ],
    projectTypes: [
      "Hospitality / Hotel",
      "Healthcare / Hospital",
      "Commercial Office",
      "Residential Township",
      "Retail Showroom / Mall",
      "Mixed-Use Development",
    ],
    roles: [
      "Head of Procurement",
      "Purchase Manager",
      "VP Projects",
      "Chief Architect",
      "Showroom Owner / Dealer",
      "Project Director",
    ],
    keywords: [
      "Tender",
      "Capex",
      "Groundbreaking",
      "Expansion",
      "Dealer Network",
      "Fit-out",
      "Vendor Empanelment",
    ],
    exampleProduct: "Glazed Vitrified & Porcelain Tiles",
    exampleUsp:
      "Factory-direct tile manufacturer with uniform batch consistency, competitive margins, and fast pan-India dispatch.",
    exampleGoal:
      "Onboard high-volume dealers/retailers and win bulk tile supply contracts for hotels, hospitals, and commercial projects across India.",
  },
  {
    id: "saas-it",
    label: "SaaS, Software & IT Services",
    benchmarks: [
      "Zoho",
      "Freshworks",
      "Salesforce",
      "HubSpot",
      "Atlassian",
      "TCS",
      "Infosys",
      "Razorpay",
    ],
    applications: [
      "Workflow Automation",
      "CRM & Sales Ops",
      "Cloud Migration",
      "AI & Data Analytics",
      "ERP Implementation",
      "Cybersecurity",
      "Custom Web & Mobile Apps",
    ],
    segments: [
      "Mid-Market Enterprises",
      "D2C & E-Commerce Brands",
      "FinTech & NBFCs",
      "Healthcare Networks",
      "Logistics Companies",
      "Manufacturing Groups",
      "Funded Startups",
    ],
    clientTypes: [
      "Series A–C Funded Startups",
      "Enterprise IT & Digital Teams",
      "E-Commerce & D2C Brands",
      "Banks, NBFCs & FinTechs",
      "Multi-Location Healthcare & Retail Chains",
      "Global GCCs in India",
    ],
    projectTypes: [
      "Digital Transformation",
      "Cloud & AI Rollout",
      "New Funding / Expansion",
      "ERP / CRM Upgrade",
      "Product Engineering Outsourcing",
      "Security & Compliance Audit",
    ],
    roles: [
      "CTO / VP Engineering",
      "CIO / Head of IT",
      "Founder / CEO",
      "Head of Product",
      "VP Operations",
      "Chief Digital Officer",
    ],
    keywords: [
      "Series A",
      "Series B",
      "Digital Transformation",
      "Cloud Migration",
      "AI Adoption",
      "Hiring Engineers",
      "RFP",
    ],
    exampleProduct: "Enterprise Automation & Cloud Platform",
    exampleUsp:
      "Rapid 30-day deployment, dedicated engineering pod, and measurable ROI with 99.9% SLA reliability.",
    exampleGoal:
      "Close 10+ mid-market B2B SaaS or enterprise digital transformation contracts every quarter across India, US, and UAE.",
  },
  {
    id: "manufacturing-industrial",
    label: "Manufacturing & Industrial Machinery",
    benchmarks: [
      "L&T",
      "Siemens",
      "Bosch",
      "ABB",
      "Thermax",
      "Bharat Forge",
      "Kirloskar",
      "Cummins",
    ],
    applications: [
      "Factory Automation",
      "CNC & Precision Components",
      "Material Handling",
      "Process Cooling & HVAC",
      "Power Distribution",
      "Industrial Filtration",
      "Heavy Fabrication",
    ],
    segments: [
      "Automotive OEMs",
      "Pharma Plants",
      "Food Processing Units",
      "Chemical & Refinery Plants",
      "EPC Contractors",
      "Textile Mills",
      "Steel & Cement Plants",
    ],
    clientTypes: [
      "Greenfield Factory & Plant Operators",
      "Automotive Tier-1 OEMs",
      "Industrial EPC Contractors",
      "Pharma & Chemical Manufacturers",
      "Cold Chain & Food Processing Plants",
      "Heavy Engineering Conglomerates",
    ],
    projectTypes: [
      "New Manufacturing Plant",
      "Factory Capacity Expansion",
      "Greenfield Capex Unit",
      "Plant Modernization",
      "Industrial Park / SEZ",
    ],
    roles: [
      "Plant Head",
      "VP Manufacturing",
      "Head of Procurement",
      "Chief Maintenance Officer",
      "Project Engineering Manager",
      "Managing Director",
    ],
    keywords: [
      "Greenfield",
      "Capex",
      "Plant Expansion",
      "Production Capacity",
      "Commissioning",
      "PLI Scheme",
      "Tender",
    ],
    exampleProduct: "Industrial Automation & Precision Assemblies",
    exampleUsp:
      "ISO-certified precision manufacturing with low rejection rate, custom engineering support, and guaranteed on-schedule commissioning.",
    exampleGoal:
      "Become an approved OEM supplier for new factories and capex plant expansions across Gujarat, Maharashtra, Tamil Nadu, and NCR.",
  },
  {
    id: "packaging-printing",
    label: "Packaging, Printing & Corrugation",
    benchmarks: [
      "Uflex",
      "Parksons Packaging",
      "ITC Packaging",
      "Huhtamaki",
      "EPL Limited",
      "TCPL Packaging",
    ],
    applications: [
      "Corrugated Shipping Cartons",
      "Flexible Pouches & Laminates",
      "Luxury Rigid Boxes",
      "Food-Grade Packaging",
      "Pharma Blister & Cartons",
      "Custom Labels & Sleeves",
    ],
    segments: [
      "FMCG Brands",
      "D2C Beauty & Wellness",
      "Food & Beverage Companies",
      "Pharmaceutical Companies",
      "E-Commerce Sellers",
      "Export Houses",
    ],
    clientTypes: [
      "Fast-Growing D2C Consumer Brands",
      "FMCG & Packaged Food Manufacturers",
      "Pharmaceutical & Nutraceutical Labs",
      "Cosmetics & Personal Care Brands",
      "Agricultural & Garment Exporters",
    ],
    projectTypes: [
      "New Product Line Launch",
      "Packaging Plant Expansion",
      "D2C Brand Scale-Up",
      "Export Order Fulfillment",
      "Sustainable Packaging Switch",
    ],
    roles: [
      "Head of Packaging",
      "Supply Chain Manager",
      "Procurement Lead",
      "Brand Founder",
      "Operations Director",
    ],
    keywords: [
      "New Launch",
      "Packaging",
      "FMCG Expansion",
      "Sustainable Packaging",
      "D2C Funding",
      "Export",
    ],
    exampleProduct: "Custom Printed Mono-Cartons & Flexible Pouches",
    exampleUsp:
      "Food-grade high-definition printing, low MOQ for growing brands, and high-speed bulk capacity with pan-India delivery.",
    exampleGoal:
      "Win recurring monthly packaging supply contracts with fast-scaling FMCG, D2C, and pharma brands across India.",
  },
  {
    id: "textiles-apparel",
    label: "Textiles, Fabrics & Apparel",
    benchmarks: [
      "Welspun",
      "Arvind",
      "Raymond",
      "Trident Group",
      "Vardhman",
      "Page Industries",
    ],
    applications: [
      "Hotel & Hospital Linen",
      "Corporate Uniforms",
      "Apparel Manufacturing (OEM)",
      "Technical & Industrial Fabrics",
      "Home Furnishings & Curtains",
      "Sustainable Cotton & Knits",
    ],
    segments: [
      "Fashion & Retail Brands",
      "Hotel Chains",
      "Hospital Groups",
      "International Buying Houses",
      "Corporate & School Networks",
      "E-Commerce Apparel Brands",
    ],
    clientTypes: [
      "Domestic & Global Apparel Brands",
      "Export Buying Houses",
      "Hospitality & Resort Chains",
      "Multi-Brand Retail Chains",
      "Corporate & Institutional Buyers",
    ],
    projectTypes: [
      "New Retail Store Expansion",
      "Private Label Sourcing",
      "Hotel / Resort Opening",
      "Apparel Line Launch",
      "Export Garment Contract",
    ],
    roles: [
      "Head of Sourcing",
      "Merchandising Director",
      "Procurement Manager",
      "Housekeeping / Linen Head",
      "Brand Founder",
    ],
    keywords: [
      "Private Label",
      "Sourcing",
      "New Collection",
      "Store Expansion",
      "Export",
      "Sustainable Fabric",
    ],
    exampleProduct: "Premium Cotton Fabrics & Private-Label Garments",
    exampleUsp:
      "Vertically integrated mill with consistent GSM, OEKO-TEX / GOTS compliant dyeing, and reliable bulk turnaround.",
    exampleGoal:
      "Partner with retail fashion brands, export buying houses, and hospitality chains for recurring bulk textile orders.",
  },
  {
    id: "food-fmcg",
    label: "Food, Beverage, HoReCa & FMCG",
    benchmarks: [
      "Nestle",
      "ITC Foods",
      "Haldiram's",
      "Britannia",
      "Amul",
      "Tata Consumer",
    ],
    applications: [
      "HoReCa Bulk Supply",
      "Private Label / Contract Manufacturing",
      "Ingredients & Spices",
      "Beverages & Premixes",
      "Corporate Pantry & Vending",
      "Retail Supermarket Distribution",
    ],
    segments: [
      "Supermarket Chains",
      "Cloud Kitchens & QSR Chains",
      "Hotels & Resorts",
      "Regional FMCG Distributors",
      "Corporate Cafeterias",
      "Export Importers",
    ],
    clientTypes: [
      "QSR, Cafe & Restaurant Chains",
      "Modern Trade & Supermarket Chains",
      "Regional FMCG Super-Stockists",
      "5-Star Hotels & Catering Groups",
      "Quick-Commerce & Grocery Platforms",
    ],
    projectTypes: [
      "New QSR / Outlet Rollout",
      "Food Park / Processing Unit",
      "Supermarket Chain Expansion",
      "Private Label Launch",
      "Export Supply Contract",
    ],
    roles: [
      "Head of Procurement",
      "Category Manager",
      "Executive Chef / F&B Director",
      "Supply Chain Head",
      "Distributor Owner",
    ],
    keywords: [
      "Outlet Expansion",
      "Cloud Kitchen",
      "Modern Trade",
      "FSSAI",
      "Distribution",
      "Private Label",
    ],
    exampleProduct: "FSSAI-Certified HoReCa & Retail Food Line",
    exampleUsp:
      "Consistent taste, long shelf stability, hygienic automated processing, and cold/ambient pan-India logistics.",
    exampleGoal:
      "Onboard super-stockists, QSR chains, and hospitality buyers for high-repeat monthly bulk food supply.",
  },
  {
    id: "healthcare-pharma",
    label: "Healthcare, Pharma & Medical Devices",
    benchmarks: [
      "Sun Pharma",
      "Cipla",
      "Dr. Reddy's",
      "Apollo",
      "Poly Medicure",
      "Siemens Healthineers",
    ],
    applications: [
      "Hospital Equipment & Diagnostics",
      "Surgical Consumables",
      "Third-Party Pharma Manufacturing",
      "Cold-Chain & Lab Infrastructure",
      "Digital Health / HMS Software",
      "Cleanroom & Modular OT",
    ],
    segments: [
      "Multi-Specialty Hospitals",
      "Diagnostic Lab Chains",
      "Pharma Distributors & Stockists",
      "Clinics & Dental Chains",
      "Medical Colleges",
      "Export Pharma Buyers",
    ],
    clientTypes: [
      "Multi-Specialty Hospital Chains",
      "Pathology & Diagnostic Networks",
      "Pharmaceutical Companies",
      "Medical Equipment Distributors",
      "Government & Private Medical Institutes",
    ],
    projectTypes: [
      "New Hospital Launch",
      "Hospital Bed Expansion",
      "Diagnostic Center Rollout",
      "Pharma Formulation Plant",
      "Cleanroom / OT Upgrade",
    ],
    roles: [
      "Medical Director",
      "Head of Biomedical / Procurement",
      "Hospital Administrator",
      "VP Supply Chain",
      "Purchase Head",
    ],
    keywords: [
      "New Hospital",
      "Bed Expansion",
      "Diagnostic",
      "WHO-GMP",
      "Medical Tender",
      "Healthcare Capex",
    ],
    exampleProduct: "Certified Medical Devices & Hospital Consumables",
    exampleUsp:
      "Regulatory-compliant quality, rapid biomedical service support, and reliable institutional bulk pricing.",
    exampleGoal:
      "Empanel with upcoming hospital chains, diagnostic networks, and regional medical distributors across India.",
  },
  {
    id: "solar-energy",
    label: "Solar, EV & Renewable Energy",
    benchmarks: [
      "Tata Power Solar",
      "Waaree",
      "Adani Solar",
      "Vikram Solar",
      "Schneider Electric",
      "Havells",
    ],
    applications: [
      "C&I Rooftop Solar EPC",
      "Solar Panels & Inverters",
      "EV Charging Infrastructure",
      "Energy Storage (BESS)",
      "Switchgear & Cables",
      "Energy Efficiency Audits",
    ],
    segments: [
      "Factories & Industrial Units",
      "Warehouses & Logistics Parks",
      "Commercial Tech Parks",
      "Hotels & Hospitals",
      "Residential Townships",
      "EV Fleet Operators",
    ],
    clientTypes: [
      "Power-Intensive Manufacturing Plants",
      "Cold Storage & Warehousing Operators",
      "IT Parks & Commercial Campuses",
      "Solar EPC Contractors & Integrators",
      "EV Fleet & Highway Charging Operators",
    ],
    projectTypes: [
      "Commercial Rooftop Solar",
      "Open-Access Solar Park",
      "EV Charging Hub Rollout",
      "Factory Green Energy Transition",
      "Industrial Substation",
    ],
    roles: [
      "Head of Sustainability / ESG",
      "Plant / Facility Head",
      "CFO",
      "VP Projects",
      "Procurement Manager",
    ],
    keywords: [
      "Net Zero",
      "Rooftop Solar",
      "EV Charging",
      "Green Energy",
      "MW",
      "Industrial Plant",
      "Tender",
    ],
    exampleProduct: "Turnkey C&I Rooftop Solar & EV Charging Solutions",
    exampleUsp:
      "Tier-1 components, rapid 3-year ROI payback, end-to-end net-metering approvals, and 25-year performance support.",
    exampleGoal:
      "Sign 10+ MW of C&I solar and EV infrastructure contracts with factories, warehouses, and tech parks.",
  },
  {
    id: "logistics-supply-chain",
    label: "Logistics, Freight & Warehousing",
    benchmarks: [
      "Delhivery",
      "Blue Dart",
      "DHL",
      "Maersk",
      "Allcargo",
      "TVS Supply Chain",
    ],
    applications: [
      "Pan-India PTL / FTL Freight",
      "Cold-Chain Transport",
      "3PL Fulfillment & Warehousing",
      "International Air & Sea Freight",
      "Customs Clearance",
      "D2C Last-Mile Delivery",
    ],
    segments: [
      "Manufacturers & Exporters",
      "E-Commerce & D2C Brands",
      "Pharma & Cold-Chain Companies",
      "Auto & Spare Parts Makers",
      "FMCG & Retail Chains",
    ],
    clientTypes: [
      "Export-Oriented Manufacturers",
      "High-Volume D2C & E-Commerce Brands",
      "FMCG & Pharma Companies",
      "Industrial Importers & Distributors",
      "Retail Chains Expanding Pan-India",
    ],
    projectTypes: [
      "New Warehouse / Distribution Center",
      "Factory Dispatch Expansion",
      "Export Shipment Contract",
      "Cold Chain Setup",
      "3PL Outsourcing",
    ],
    roles: [
      "VP Supply Chain",
      "Head of Logistics",
      "Export-Import Manager",
      "Operations Head",
      "Procurement Manager",
    ],
    keywords: [
      "Warehouse",
      "Distribution Center",
      "Export",
      "Supply Chain",
      "Fulfillment",
      "Cold Chain",
    ],
    exampleProduct: "3PL Warehousing & Express B2B Freight Network",
    exampleUsp:
      "Real-time GPS visibility, 98%+ on-time SLA, zero-damage handling, and competitive multi-lane B2B tariffs.",
    exampleGoal:
      "Win annual B2B freight and 3PL warehousing contracts with manufacturers, exporters, and D2C brands.",
  },
  {
    id: "furniture-interiors",
    label: "Furniture, Lighting & Interior Fit-Out",
    benchmarks: [
      "Godrej Interio",
      "Featherlite",
      "Philips Lighting",
      "Wipro Lighting",
      "Livspace",
      "Herman Miller",
    ],
    applications: [
      "Office Workstations & Seating",
      "Hotel Room & Lobby Furniture",
      "Architectural & LED Lighting",
      "Turnkey Interior Fit-Out",
      "Acoustic Panels & Partitions",
      "Modular Kitchens & Wardrobes",
    ],
    segments: [
      "Corporate Offices & Coworking",
      "Hotels & Resorts",
      "Architects & Interior Designers",
      "Real Estate Developers",
      "Universities & Schools",
      "Retail Chains",
    ],
    clientTypes: [
      "Commercial Interior & Design-Build Firms",
      "Coworking & Tech Park Operators",
      "Hotel & Hospitality Brands",
      "Corporate Real Estate Teams",
      "Retail Store Rollout Chains",
    ],
    projectTypes: [
      "Office Lease & Fit-Out",
      "New Hotel / Resort Interior",
      "Coworking Center Launch",
      "Retail Store Rollout",
      "Campus Furnishing",
    ],
    roles: [
      "Head of Workplace / Admin",
      "Principal Architect",
      "Interior Design Director",
      "Procurement Manager",
      "VP Projects",
    ],
    keywords: [
      "Office Lease",
      "Fit-out",
      "Workspace",
      "New Office",
      "Hotel Opening",
      "Interior",
      "Turnkey",
    ],
    exampleProduct: "Commercial Modular Furniture & Turnkey Fit-Out",
    exampleUsp:
      "BIFMA-standard ergonomics, custom architectural finishes, and turnkey delivery & installation across India.",
    exampleGoal:
      "Win bulk office fit-out, hospitality furnishing, and architectural lighting projects across metro hubs.",
  },
  {
    id: "b2b-agency-services",
    label: "Marketing, Consulting & B2B Services",
    benchmarks: [
      "Ogilvy",
      "McKinsey",
      "Deloitte",
      "Schbang",
      "WebEngage",
      "Bain",
    ],
    applications: [
      "Performance Marketing & SEO",
      "B2B Lead Generation",
      "Branding & Video Production",
      "HR & Executive Recruitment",
      "Financial & Legal Advisory",
      "Corporate Training",
    ],
    segments: [
      "Funded Startups",
      "D2C Consumer Brands",
      "B2B SaaS Companies",
      "Real Estate Developers",
      "Healthcare & EdTech",
      "SMEs Scaling Nationally",
    ],
    clientTypes: [
      "VC-Funded Startups",
      "Scaling D2C & Consumer Brands",
      "B2B SaaS & Tech Companies",
      "Real Estate & Hospitality Brands",
      "Mid-Market Enterprises",
    ],
    projectTypes: [
      "New Funding Round",
      "Product / Market Expansion",
      "Rebranding & Launch",
      "Hiring Spree / Team Scale",
      "New Regional Office",
    ],
    roles: [
      "Founder / CEO",
      "CMO / Head of Growth",
      "VP Marketing",
      "VP Sales",
      "Head of HR / People",
    ],
    keywords: [
      "Raises Funding",
      "Launches",
      "Expansion",
      "Rebrand",
      "New Market",
      "Growth",
    ],
    exampleProduct: "Full-Funnel Growth & B2B Revenue Retainer",
    exampleUsp:
      "Senior-led pods, transparent weekly ROI dashboards, and proven playbooks built for high-growth Indian & global brands.",
    exampleGoal:
      "Sign 8+ high-value monthly retainers with recently funded startups and scaling mid-market brands.",
  },
  {
    id: "chemicals-plastics",
    label: "Chemicals, Polymers & Raw Materials",
    benchmarks: [
      "SRF",
      "Pidilite",
      "Reliance Polymers",
      "BASF",
      "Tata Chemicals",
      "Aarti Industries",
    ],
    applications: [
      "Industrial Coatings & Adhesives",
      "Specialty Chemicals",
      "Polymer Masterbatches & Resins",
      "Water Treatment Chemicals",
      "Construction Chemicals",
      "Agro & Pharma Intermediates",
    ],
    segments: [
      "Packaging & Molding Plants",
      "Paint & Coating Makers",
      "Textile & Paper Mills",
      "Pharma & Agro Formulators",
      "Construction Contractors",
      "Water Treatment EPCs",
    ],
    clientTypes: [
      "Chemical & Paint Manufacturers",
      "Plastic Molding & Packaging Units",
      "Textile Processing & Dyeing Mills",
      "Pharma API Manufacturers",
      "Industrial Effluent & Water Plants",
    ],
    projectTypes: [
      "Chemical Plant Expansion",
      "New Production Line",
      "Import Substitution Sourcing",
      "Specialty Formulation Launch",
      "Industrial Capex",
    ],
    roles: [
      "Head of Raw Material Procurement",
      "R&D / Formulation Head",
      "Plant Director",
      "Supply Chain Manager",
      "Purchase Head",
    ],
    keywords: [
      "Chemical Plant",
      "Specialty Chemicals",
      "Capacity Expansion",
      "Formulation",
      "Bulk Supply",
      "Export",
    ],
    exampleProduct: "Industrial Specialty Chemicals & Polymer Additives",
    exampleUsp:
      "Consistent COA-verified purity, technical R&D formulation assistance, and reliable drum/tanker supply nationwide.",
    exampleGoal:
      "Secure annual rate contracts with manufacturing plants, formulators, and industrial distributors across India.",
  },
];

export const GENERAL_INDUSTRY_PACK: IndustryPresetPack = {
  id: "general",
  label: "Other / Custom B2B Industry",
  benchmarks: [
    "Tata Group",
    "Reliance",
    "L&T",
    "Zoho",
    "Siemens",
    "Bosch",
  ],
  applications: [
    "B2B Bulk Supply",
    "Enterprise Operations",
    "Commercial Deployment",
    "OEM / Private Label",
    "Turnkey Delivery",
    "Annual Maintenance / Retainer",
  ],
  segments: [
    "Enterprises",
    "Mid-Market Companies",
    "Retailers & Dealers",
    "Distributors",
    "Funded Startups",
    "Institutional Buyers",
  ],
  clientTypes: [
    "Mid-Market & Enterprise Companies",
    "Retail Chains & Authorized Dealers",
    "Regional Distributors & Wholesalers",
    "Funded High-Growth Startups",
    "Manufacturers & Industrial Plants",
    "Hospitality, Healthcare & Institutions",
  ],
  projectTypes: [
    "Business Expansion",
    "New Facility / Branch Launch",
    "Capex Investment",
    "Procurement Tender / RFP",
    "Product Line Launch",
    "Vendor Empanelment",
  ],
  roles: [
    "Head of Procurement",
    "Founder / Managing Director",
    "VP Operations",
    "Purchase Manager",
    "Head of Supply Chain",
    "Project Director",
  ],
  keywords: [
    "Expansion",
    "New Launch",
    "Capex",
    "Tender",
    "Investment",
    "Funding",
    "Partnership",
  ],
  exampleProduct: "Flagship B2B Product or Service",
  exampleUsp:
    "Direct quality control, competitive B2B pricing, and dependable nationwide delivery & support.",
  exampleGoal:
    "Win high-value B2B contracts and long-term commercial partnerships with fast-growing companies in our target regions.",
};

export function getIndustryPresetPack(industry: string): IndustryPresetPack {
  const lower = (industry || "").trim().toLowerCase();
  if (!lower) return GENERAL_INDUSTRY_PACK;

  const exact = INDUSTRY_PACKS.find(
    (p) => p.label.toLowerCase() === lower || p.id === lower
  );
  if (exact) return exact;

  if (/(tile|ceramic|porcelain|building|cement|paint|sanitary|bath|marble|granite|glass|facade|construction)/i.test(lower)) {
    return INDUSTRY_PACKS[0];
  }
  if (/(saas|software|it |tech|ai |cloud|cyber|erp|app|digital)/i.test(lower)) {
    return INDUSTRY_PACKS[1];
  }
  if (/(manufactur|machin|industrial|auto|steel|metal|cnc|mep|hvac|elevator|engineer|fabricat)/i.test(lower)) {
    return INDUSTRY_PACKS[2];
  }
  if (/(packag|print|box|carton|corrugat|label|pouch)/i.test(lower)) {
    return INDUSTRY_PACKS[3];
  }
  if (/(textile|fabric|apparel|garment|cloth|yarn|linen|fashion)/i.test(lower)) {
    return INDUSTRY_PACKS[4];
  }
  if (/(food|beverage|fmcg|horeca|spice|dairy|snack|coffee|tea|agro)/i.test(lower)) {
    return INDUSTRY_PACKS[5];
  }
  if (/(health|pharma|medical|hospital|diagnos|biotech|lab|dental)/i.test(lower)) {
    return INDUSTRY_PACKS[6];
  }
  if (/(solar|energy|ev |power|electrical|renewable|battery|cable|switchgear)/i.test(lower)) {
    return INDUSTRY_PACKS[7];
  }
  if (/(logistic|freight|warehous|cargo|shipping|transport|supply chain|3pl|cold chain)/i.test(lower)) {
    return INDUSTRY_PACKS[8];
  }
  if (/(furniture|interior|light|led|decor|kitchen|wardrobe|modular|seating)/i.test(lower)) {
    return INDUSTRY_PACKS[9];
  }
  if (/(market|agency|consult|advertis|recruit|hr |legal|finance|media|event|training)/i.test(lower)) {
    return INDUSTRY_PACKS[10];
  }
  if (/(chemical|polymer|plastic|resin|adhesive|coating|rubber|raw material)/i.test(lower)) {
    return INDUSTRY_PACKS[11];
  }

  return GENERAL_INDUSTRY_PACK;
}
