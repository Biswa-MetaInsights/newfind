/** The website guide can return only these reviewed answers and internal links.
 * Model output selects an entry; it never becomes HTML, a URL or factual copy.
 * Keep this catalogue in step with the real routes and their availability.
 */
export interface GuideLink { label: string; href: string }
export interface GuideReply {
  reply: string;
  links: GuideLink[];
  source: "ai" | "navigation";
}

export const GUIDE_REFUSAL = "I'm sorry, I can't answer that. That subject is outside my knowledge area. I can help with NewFind and using its event website.";
const link = (label: string, href: string): GuideLink => ({label, href});

export const GUIDE_TOPICS = {
  welcome: { hint: "Greetings; what this assistant and NewFind can do", reply: "I can help you find your way around NewFind: events, bookings, tickets, private messages and organiser tools. What would you like to do?", links: [link("Explore Events", "/explore?view=events"), link("Help", "/help")] },
  explore: { hint: "Find, search, browse or filter events, categories, free events or dates", reply: "Open Explore Events, choose your city, then use the date, category and price filters. Open an event to check its details and availability.", links: [link("Explore Events", "/explore?view=events")] },
  online: { hint: "Online or virtual events, webinars, attending remotely", reply: "Open Online Events to browse events you can join remotely. Check each listing for its joining details, dates and admission.", links: [link("Online Events", "/explore?view=events&city=Online")] },
  location: { hint: "Change city, search radius, country, location selector", reply: "Use the city selector beside the search box, or choose a location on Explore. You can widen the distance there if you need more results.", links: [link("Explore Events", "/explore?view=events"), link("Events by City", "/events")] },
  event_details: { hint: "Current event venue, date, time, price, schedule, accessibility, FAQ or organiser; do not invent missing details", reply: "The event page contains its published date, time, venue, admission and organiser information. For imported listings, use the original listing button to confirm availability. If a detail is missing, ask the organiser.", links: [link("Explore Events", "/explore?view=events")] },
  book: { hint: "Book, reserve, register for or attend a NewFind event", reply: "Open the event you want, sign in and use its booking button when registration is available. Imported events link to their original provider instead of issuing a NewFind ticket.", links: [link("Explore Events", "/explore?view=events"), link("Sign In", "/auth")] },
  tickets: { hint: "Find booked tickets, QR codes, booking confirmation or My Dashboard", reply: "Sign in with the account you used to book, then open My Tickets in your dashboard. Your confirmed NewFind bookings are saved there.", links: [link("My Tickets", "/dashboard?tab=tickets")] },
  wishlist: { hint: "Saved events, favourites, hearts, wishlist", reply: "Use the heart on an event to save it. Sign in and open My Wishlist in your dashboard to find your saved events.", links: [link("My Wishlist", "/dashboard?tab=wishlist")] },
  private_messages: { hint: "Contact or privately chat with an organiser or an attendee; messages inbox", reply: "After booking a NewFind event, open its page and choose Message organiser privately. Organisers can choose Message privately beside a booked attendee. Your conversations are in Private messages; other attendees cannot read them.", links: [link("Private messages", "/chat"), link("Attendees", "/organizer/attendees")] },
  create_event: { hint: "Create, publish, list or host a free event; organiser onboarding and approval", reply: "Sign in, complete organiser onboarding and create your event. You can save a draft while your organiser profile is awaiting review; publishing requires verification.", links: [link("Create Event", "/organizer/create"), link("Organiser onboarding", "/organizer/onboarding")] },
  organiser_console: { hint: "Manage, edit, publish drafts or view own organised events and organiser dashboard", reply: "Open the organiser console to find your events, edit their details and manage drafts or published events. Sign in with the organiser account that owns them.", links: [link("Organizer Console", "/organizer/events")] },
  attendees: { hint: "Event guest list, attendance, check-in, booked attendees or message a guest", reply: "Open Attendees in the organiser console and choose your event. You can view its bookings and start a private conversation with an attendee there.", links: [link("Attendees", "/organizer/attendees")] },
  cancel_event: { hint: "Organiser cancels, archives or finds a cancelled event they own", reply: "Open your event in the organiser console to cancel it. Cancelled events move to Archived and stop appearing in public discovery; existing ticket history is retained.", links: [link("Organizer Console", "/organizer/events")] },
  payments: { hint: "Paid checkout, subscriptions, paying by card or selling paid tickets", reply: "NewFind currently supports free event bookings. Paid checkout is not available yet. Imported listings may charge through their original provider; check that listing for its price and booking terms.", links: [link("Explore Events", "/explore?view=events"), link("Help", "/help")] },
  refunds: { hint: "Attendee cancels a booking, requests a refund or asks about payment disputes", reply: "Check the event's published terms and contact its organiser about cancellation or refunds. For tickets bought on an external provider, use that provider's support. I cannot cancel a booking or issue a refund for you.", links: [link("My Tickets", "/dashboard?tab=tickets"), link("Private messages", "/chat"), link("Help", "/help")] },
  account: { hint: "Sign up, sign in, login problem, Google sign-in or account access", reply: "Use Sign In to access your account or create one. Use the same sign-in method and email as your original booking. If you have forgotten your password, open Reset password.", links: [link("Sign In", "/auth"), link("Reset password", "/forgot-password")] },
  profile: { hint: "Change profile, name, photo, interests, account settings or email verification", reply: "Open Profile in your dashboard to manage your name, photo, interests and available account settings. Sign in first if requested.", links: [link("Profile", "/dashboard?tab=profile")] },
  language: { hint: "Change website language, French, Dutch or English translation", reply: "Choose English, French or Dutch using the language selector at the top right. This changes website text; event descriptions remain in their original language.", links: [link("Home", "/")] },
  about: { hint: "What NewFind is, company, MetaInsights, how the website works", reply: "NewFind, developed by MetaInsights BV, helps people discover events and lets organisers publish and manage their events. Open About to learn more.", links: [link("About", "/about")] },
  privacy: { hint: "Personal data, privacy, data protection, AI processing or stored information", reply: "The Privacy Policy explains how NewFind handles personal data. This AI guide does not read your private organiser conversations or account records. Avoid including sensitive personal information in a question.", links: [link("Privacy Policy", "/privacy-policy")] },
  terms: { hint: "Terms, conditions, rules for using NewFind", reply: "Open Terms & Conditions for NewFind's rules. Each event or original ticket provider may also have its own admission and booking terms.", links: [link("Terms & Conditions", "/terms-and-conditions")] },
  assistant: { hint: "Difference between AI guide and human organiser chat, contact a real person", reply: "You are speaking to NewFind's AI website guide. To speak directly with an event organiser after booking, use Private messages. The AI guide and those private conversations are separate.", links: [link("Private messages", "/chat"), link("Help", "/help")] },
  help: { hint: "Website problem, broken page, missing booking or contact support", reply: "Open Help for support with NewFind. If you have a booking problem, also check My Tickets using the account you booked with.", links: [link("Help", "/help"), link("My Tickets", "/dashboard?tab=tickets")] },
  clarify: { hint: "A NewFind-related request is too vague to identify its page", reply: "Are you trying to find an event, manage a booking, contact an organiser or publish your own event? Choose a page below, or tell me a little more.", links: [link("Explore Events", "/explore?view=events"), link("My Tickets", "/dashboard?tab=tickets"), link("Create Event", "/organizer/create")] },
} as const;

export type GuideIntent = keyof typeof GUIDE_TOPICS | "off_topic";
export const GUIDE_INTENTS = [...Object.keys(GUIDE_TOPICS), "off_topic"];

export function guideAnswer(intent: unknown, currentPath = "", query = "", source: GuideReply["source"] = "navigation"): GuideReply {
  if (intent === "off_topic" || typeof intent !== "string" || !Object.hasOwn(GUIDE_TOPICS, intent)) {
    return {reply: GUIDE_REFUSAL, links: [], source};
  }
  const topic = GUIDE_TOPICS[intent as keyof typeof GUIDE_TOPICS];
  let links: GuideLink[] = topic.links.map(item => ({...item}));
  // Only a UUID event route is allowed as context; never a supplied URL/anchor.
  if (intent === "event_details" && /^\/event\/[a-f0-9-]{36}$/i.test(currentPath)) links = [link("View event details", currentPath)];
  if (intent === "explore" && query.trim()) {
    links[0].href = `/explore?${new URLSearchParams({view: "events", q: query.trim().slice(0, 100)})}`;
  }
  return {reply: topic.reply, links, source};
}

/** Navigation remains useful when the model is unavailable. No free-form answer. */
export function fallbackGuide(message: string, currentPath = ""): GuideReply {
  const m = message.toLowerCase();
  const rules: [RegExp, GuideIntent][] = [
    [/^(hi|hello|hey|bonjour|salut|hallo)[!.\s]*$/, "welcome"],
    [/\b(refund|rembours|terugbetal)\w*/, "refunds"],
    [/\b(privacy|personal data|donn[ée]es|privacybeleid)\b/, "privacy"],
    [/\b(terms|conditions|voorwaarden)\b/, "terms"],
    [/\b(password|wachtwoord|mot de passe)\b/, "account"],
    [/\b(my tickets?|mes billets|mijn tickets|qr code|booking confirmation)\b/, "tickets"],
    [/\b(wishlist|favourites?|favorites?|favorieten|favoris)\b/, "wishlist"],
    [/\b(private messages?|message.{0,15}organi[sz]er|contact.{0,15}organi[sz]er|priv[ée].{0,15}bericht)\b/, "private_messages"],
    [/\b(create|publish|host|cr[ée]er|organiser|aanmaken|publiceren)\b.{0,25}\b(event|[ée]v[ée]nement|evenement)\b/, "create_event"],
    [/\b(online events?|virtual events?|webinars?|en ligne)\b/, "online"],
    [/\b(explore|browse|find events?|search events?|evenementen zoeken)\b/, "explore"],
    [/\b(sign in|sign up|log in|login|inloggen|connexion|inscription)\b/, "account"],
    [/\b(profile|profiel|profil)\b/, "profile"],
    [/\b(language|taal|langue)\b/, "language"],
    [/\b(help|support|aide|hulp)\b/, "help"],
    [/\b(book|reserve|register|attend|join)\b.{0,30}\b(event|ticket|place|seat)\b/, "book"],
    [/\b(where|when|what time|how much)\b.{0,40}\b(event|venue|start|admission)\b/, "event_details"],
    [/\b(change|choose|switch)\b.{0,30}\b(city|location|country)\b/, "location"],
    [/\b(pay|paid|payment|card)\b.{0,30}\b(ticket|event|checkout)\b/, "payments"],
    [/\b(cancel)\b.{0,30}\b(booking|ticket|reservation)\b/, "refunds"],
    [/\b(events?|tickets?|organiser|organizer|newfind)\b/, "clarify"],
  ];
  return guideAnswer(rules.find(([pattern]) => pattern.test(m))?.[1] ?? "off_topic", currentPath);
}
