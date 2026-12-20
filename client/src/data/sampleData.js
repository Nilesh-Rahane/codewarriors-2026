export const MAX_REQUEST_LENGTH = 5000;

export const EXAMPLE_REQUEST = `Hi team — following up from our quick call! We need a refresh of our Northstar Health member portal before the Q3 open enrollment window.

Right now members get lost trying to view claims, download tax forms (1095-B), and message their care coordinator. We definitely need:
- A clean mobile-responsive dashboard showing active coverage, deductible progress, and recent claims
- Self-service PDF download for tax forms and explanation of benefits (EOB)
- Secure messaging thread with care coordinators, ideally with file attachments

We also talked about maybe adding an appointment scheduler or syncing with Apple Health / Google Fit later, though not sure if that belongs in v1. Legal mentioned HIPAA audit logging has to be in place, but we haven't finalized retention rules or SSO provider (Okta vs Azure AD).

Timeline: hoping to launch pilot to 2,000 members in ~10 weeks. Budget is roughly aligned with last quarter's phase one, pending VP sign-off. Please put together a clear scope and let us know what decisions you need from us this week!`;

export const HERO_SAMPLE = {
  sender: "Maya Chen · VP Product, Northstar",
  channel: "Client Email",
  rawExcerpt:
    "We need a mobile-responsive member portal with deductible progress, PDF downloads for EOB & 1095-B forms, and coordinator messaging. Maybe appointment scheduling in v1? Still confirming Okta vs Azure AD and retention policy. Hoping to pilot in ~10 weeks.",
  extracted: [
    {
      category: "Confirmed",
      label: "Mobile-responsive portal with deductible & claims dashboard",
      tone: "emerald",
    },
    {
      category: "Confirmed",
      label: "Self-service PDF export for EOB and 1095-B tax forms",
      tone: "emerald",
    },
    {
      category: "Unclear",
      label: "In-app appointment scheduling scope (v1 vs phase 2)",
      tone: "amber",
    },
    {
      category: "Missing",
      label: "SSO identity provider selection (Okta vs Azure AD)",
      tone: "rose",
    },
  ],
};

export const FEATURE_CATEGORIES = [
  {
    id: "confirmed",
    title: "Confirmed Requirements",
    description:
      "Separates explicit, committed scope items from casual wishes so teams start execution with confidence.",
    icon: "CheckCircle2",
    accent: {
      badge: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
      iconWrap: "bg-emerald-50 text-emerald-600 ring-emerald-200/70",
      topBar: "bg-emerald-500",
      chip: "bg-emerald-50/80 text-emerald-700",
      dot: "bg-emerald-500",
    },
    previewLabel: "3 explicit items locked",
    previewText: "Deductible tracker, claims feed, and EOB PDF download.",
  },
  {
    id: "unclear",
    title: "Unclear Requirements",
    description:
      "Flags vague phrasing, conditional language, and tentative features before they turn into costly scope creep.",
    icon: "AlertTriangle",
    accent: {
      badge: "bg-amber-50 text-amber-700 ring-amber-200/80",
      iconWrap: "bg-amber-50 text-amber-600 ring-amber-200/70",
      topBar: "bg-amber-500",
      chip: "bg-amber-50/80 text-amber-700",
      dot: "bg-amber-500",
    },
    previewLabel: "2 ambiguous phrases flagged",
    previewText: "“Maybe appointment scheduling” and health-app sync.",
  },
  {
    id: "missing",
    title: "Missing Decisions",
    description:
      "Surfaces unmade technical, legal, and ownership choices that would otherwise block design or engineering.",
    icon: "GitBranch",
    accent: {
      badge: "bg-rose-50 text-rose-700 ring-rose-200/80",
      iconWrap: "bg-rose-50 text-rose-600 ring-rose-200/70",
      topBar: "bg-rose-500",
      chip: "bg-rose-50/80 text-rose-700",
      dot: "bg-rose-500",
    },
    previewLabel: "3 blockers identified",
    previewText: "SSO provider (Okta vs Azure AD) and audit retention.",
  },
  {
    id: "deliverables",
    title: "Deliverables Checklist",
    description:
      "Translates scattered requests into a structured, milestone-ready list of concrete outputs and handoffs.",
    icon: "ListChecks",
    accent: {
      badge: "bg-lavender text-violet-dark ring-lavender-border",
      iconWrap: "bg-lavender text-violet ring-lavender-border",
      topBar: "bg-violet",
      chip: "bg-lavender/80 text-violet-dark",
      dot: "bg-violet",
    },
    previewLabel: "6 phased outputs mapped",
    previewText: "UX wireframes, portal frontend, secure PDF service, QA.",
  },
  {
    id: "questions",
    title: "Client Questions",
    description:
      "Drafts direct, prioritized follow-up questions ready to send to stakeholders for fast written sign-off.",
    icon: "MessageSquareText",
    accent: {
      badge: "bg-sky-50 text-sky-700 ring-sky-200/80",
      iconWrap: "bg-sky-50 text-sky-600 ring-sky-200/70",
      topBar: "bg-sky-500",
      chip: "bg-sky-50/80 text-sky-700",
      dot: "bg-sky-500",
    },
    previewLabel: "4 crisp follow-ups ready",
    previewText: "Ordered by blocker impact for kickoff alignment.",
  },
  {
    id: "brief",
    title: "Editable Project Brief",
    description:
      "Compiles goals, constraints, timeline, and open items into one clean document your team can refine and share.",
    icon: "FileEdit",
    accent: {
      badge: "bg-indigo-50 text-indigo-700 ring-indigo-200/80",
      iconWrap: "bg-indigo-50 text-indigo-600 ring-indigo-200/70",
      topBar: "bg-midnight",
      chip: "bg-indigo-50/80 text-indigo-700",
      dot: "bg-indigo-500",
    },
    previewLabel: "Ready for review",
    previewText: "Structured summary with owner tags and launch window.",
  },
];

export const PRODUCT_PREVIEW_DATA = {
  projectTitle: "Northstar Health — Member Portal Redesign",
  client: "Northstar Health",
  targetWindow: "Q3 Pilot · ~10 Weeks",
  sourceLabel: "Email Thread · 186 words",
  sourceSegments: [
    {
      text: "We need a refresh of our Northstar Health member portal before the Q3 open enrollment window. We definitely need: ",
      type: "neutral",
    },
    {
      text: "a clean mobile-responsive dashboard showing active coverage, deductible progress, and recent claims",
      type: "confirmed",
      tag: "Confirmed",
    },
    {
      text: ", ",
      type: "neutral",
    },
    {
      text: "self-service PDF download for tax forms (1095-B) and EOBs",
      type: "confirmed",
      tag: "Confirmed",
    },
    {
      text: ", and ",
      type: "neutral",
    },
    {
      text: "secure messaging with care coordinators with file attachments",
      type: "confirmed",
      tag: "Confirmed",
    },
    {
      text: ". We also talked about ",
      type: "neutral",
    },
    {
      text: "maybe adding an appointment scheduler or syncing with Apple Health / Google Fit",
      type: "unclear",
      tag: "Unclear",
    },
    {
      text: ", though not sure if that belongs in v1. Legal mentioned HIPAA audit logging has to be in place, but we ",
      type: "neutral",
    },
    {
      text: "haven't finalized retention rules or SSO provider (Okta vs Azure AD)",
      type: "missing",
      tag: "Missing",
    },
    {
      text: ". Budget is roughly aligned with phase one, pending VP sign-off.",
      type: "neutral",
    },
  ],
  metrics: [
    { label: "Confirmed", value: "3", tone: "emerald" },
    { label: "Unclear", value: "2", tone: "amber" },
    { label: "Missing", value: "3", tone: "rose" },
    { label: "Deliverables", value: "5", tone: "violet" },
  ],
  confirmed: [
    {
      id: "REQ-01",
      title: "Mobile-responsive coverage & claims dashboard",
      detail: "Display active plan status, deductible progress bar, and recent claims list across desktop and mobile.",
      priority: "High",
    },
    {
      id: "REQ-02",
      title: "Self-service PDF downloads (1095-B & EOB)",
      detail: "Allow authenticated members to generate and download compliant tax forms and explanation of benefits PDFs.",
      priority: "High",
    },
    {
      id: "REQ-03",
      title: "Care coordinator messaging with attachments",
      detail: "Encrypted message thread supporting document uploads between members and assigned coordinators.",
      priority: "Medium",
    },
  ],
  unclear: [
    {
      id: "AMB-01",
      title: "Appointment scheduler in v1 vs phase 2",
      detail: "Mentioned as tentative (“maybe adding… not sure if it belongs in v1”). Requires explicit release boundary.",
      risk: "Scope expansion",
    },
    {
      id: "AMB-02",
      title: "Apple Health & Google Fit integration",
      detail: "No data types, sync frequency, or member privacy consent requirements specified.",
      risk: "Integration effort",
    },
  ],
  missing: [
    {
      id: "DEC-01",
      title: "SSO identity provider selection",
      owner: "IT / Security",
      detail: "Choice between Okta and Azure AD must be locked before authentication architecture begins.",
    },
    {
      id: "DEC-02",
      title: "HIPAA audit log retention policy",
      owner: "Legal / Compliance",
      detail: "Required storage duration, archival format, and access audit review cadence are undefined.",
    },
    {
      id: "DEC-03",
      title: "Final phase-two budget confirmation",
      owner: "VP Sponsor",
      detail: "Estimate referenced as “roughly aligned” pending formal executive sign-off.",
    },
  ],
  deliverables: [
    {
      phase: "Discovery",
      title: "Approved UX wireframes & responsive component specs",
      done: true,
    },
    {
      phase: "Platform",
      title: "Dashboard frontend for coverage, deductibles, and claims",
      done: false,
    },
    {
      phase: "Documents",
      title: "Signed PDF download flow for 1095-B & EOB records",
      done: false,
    },
    {
      phase: "Messaging",
      title: "Coordinator inbox with attachment validation & limits",
      done: false,
    },
    {
      phase: "Compliance",
      title: "HIPAA audit trail verification & pilot launch checklist",
      done: false,
    },
  ],
  questions: [
    {
      tag: "Blocker",
      question: "Will the portal authenticate through Okta or Azure AD for the 2,000-member pilot?",
      why: "Determines SSO setup, test accounts, and security review timeline.",
    },
    {
      tag: "Scope",
      question: "Should appointment scheduling and Apple Health / Google Fit sync move explicitly to Phase 2?",
      why: "Protects the 10-week open enrollment pilot target.",
    },
    {
      tag: "Compliance",
      question: "What audit log retention period and file-attachment size/type limits does Legal require?",
      why: "Prevents rework in storage and upload pipelines.",
    },
    {
      tag: "Budget",
      question: "When is VP sign-off expected so engineering sprint capacity can be reserved?",
      why: "Confirms kickoff date and resource allocation.",
    },
  ],
  briefSections: [
    {
      heading: "Objective",
      body: "Modernize the Northstar Health member portal before Q3 open enrollment so members can track coverage, retrieve tax/EOB documents, and communicate with care coordinators without friction.",
    },
    {
      heading: "Confirmed v1 Scope",
      body: "Responsive coverage & claims dashboard, self-service 1095-B and EOB PDF downloads, and encrypted coordinator messaging with file attachments.",
    },
    {
      heading: "Out of Scope / Deferred (Pending Confirmation)",
      body: "Appointment scheduling and Apple Health / Google Fit integrations are held outside v1 until stakeholder review confirms otherwise.",
    },
    {
      heading: "Target Milestone",
      body: "Controlled pilot launch for 2,000 members within approximately 10 weeks, gated by SSO decision, HIPAA retention sign-off, and VP budget approval.",
    },
  ],
};
