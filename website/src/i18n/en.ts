import type { Dict } from './pl';

export const en: Dict = {
  meta: {
    title: 'Travelo — the trip planner for the organizer',
    description:
      'Plan a trip with friends in one app: flights with layovers, an offline budget, places and a day plan. Only the organizer needs the app.',
  },
  nav: {
    how: 'How it works',
    features: 'Features',
    pro: 'PRO',
    faq: 'FAQ',
    cta: 'Get the app',
    langLabel: 'Language',
    skip: 'Skip to content',
  },
  hero: {
    eyebrow: 'Group trip planner',
    title: 'Plan the trip with your friends. Only you need the app.',
    lead: "Flights with layovers, an offline budget and expenses, places that fit your group's interests and a plan for every day. Add friends by name, no accounts needed.",
    badgesNote: 'The app is coming to the stores soon.',
    cards: {
      friendsTitle: '4 people, no accounts',
      interests: { a: 'museums', b: 'food', c: 'nature' },
      aiTitle: 'AI day plan',
      aiText: 'Only real places',
      flightRoute: 'WAW → CGK',
      layover: 'Layover 2 h 10 min',
      budgetLabel: 'Budget left',
      budgetValue: '5 400 PLN',
      offline: 'Works offline',
    },
    screenshotAlt: 'Trip details screen in the Travelo app',
  },
  stores: { comingSoon: 'Coming soon', googlePlay: 'Google Play', appStore: 'App Store' },
  footer: {
    privacy: 'Privacy policy',
    terms: 'Terms of service',
    deleteAccount: 'Delete your account',
    contact: 'Contact',
    rights: 'All rights reserved.',
    tagline: 'The trip planner for the organizer.',
  },
  how: {
    title: "How it works",
    one: {
      t: "Create the trip",
      d: "Add the destination, dates and flights. The app works out layovers and time zones.",
    },
    two: {
      t: "Add your friends",
      d: "Enter names and interests. Friends don't need to install the app or create an account.",
    },
    three: {
      t: "Plan and track",
      d: "Pick places, build the day plan and log expenses, even offline.",
    },
  },
  features: {
    title: "Everything the organizer needs",
    intro: "One app instead of a spreadsheet, notes and five group chats.",
    flights: {
      t: "Flights straight from the ticket",
      d: "Upload a PDF, a photo or a boarding pass barcode and the app fills in the flights. Layovers are worked out from local times at each airport.",
      alt: "Trip wizard flights screen in the Travelo app",
    },
    budget: {
      t: "Budget and expenses, offline",
      d: "Set a daily budget in the local currency, PLN, EUR or USD. Log expenses without signal; they sync when you're back online.",
      alt: "Budget and expenses screen in the Travelo app",
    },
    discover: {
      t: "Places for the whole group",
      d: "Suggestions from Google Maps matched to your friends' interests: museums, food, nature, nightlife.",
      alt: "Place discovery screen in the Travelo app",
    },
    plan: {
      t: "A day plan built from real places",
      d: "AI builds a timed plan for each day using only places that actually exist. One day doesn't work? Rebuild it with PRO.",
      alt: "Day plan screen in the Travelo app",
      badge: "AI",
    },
    friends: { t: "Friends without accounts", d: "Add them by name and interests. A friend with a Travelo account can follow the plan with a code." },
    trips: { t: "All your trips at hand", d: "Upcoming and past trips in the side panel.", alt: "Side panel with the trip list in the Travelo app" },
    photos: { t: "Private trip photos", d: "A cover and a photo gallery, with GPS location stripped from files." },
  },
  pro: {
    title: "Travelo PRO",
    lead: "The basics are free. PRO adds flexibility to your plan.",
    monthly: "Monthly",
    perMonth: "/ month",
    yearly: "Yearly",
    perYear: "/ year",
    yearlyNote: "The price of 5 months.",
    best: "Best value",
    freeTitle: "Free",
    free1: "Trip wizard and flights",
    free2: "Ticket import",
    free3: "Offline budget and expenses",
    free4: "Place discovery",
    free5: "AI day plan",
    proTitle: "PRO",
    pro1: "Everything in Free",
    pro2: "Rebuild any single day of the plan",
    fine: "Buy and cancel the subscription in the app, through Google Play or the App Store.",
  },
  faq: {
    title: "Frequently asked questions",
    q1: {
      q: "Do my friends need the app?",
      a: "No. Only the organizer has the app and adds friends by name and interests. A friend with a Travelo account can join with a friend code and view the plan.",
    },
    q2: {
      q: "Does the app work offline?",
      a: "The budget and expenses work offline and sync later. Place discovery, the AI plan and ticket import need a connection.",
    },
    q3: {
      q: "Where do the places in the plan come from?",
      a: "From Google Maps. The AI only picks and arranges places that actually exist; it doesn't make any up.",
    },
    q4: {
      q: "What does PRO include and how do I cancel?",
      a: "PRO lets you rebuild any single day of the plan. Cancel in your Google Play or App Store subscription settings.",
    },
    q5: {
      q: "When will the app be in the stores?",
      a: "Soon. Download links will appear here once the app is available.",
    },
    q6: {
      q: "How do I delete my account and data?",
      a: "In the app: Settings → Delete account. Details:",
      link: "Delete your account",
    },
  },
};
