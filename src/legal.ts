export type LegalKey = "terms" | "privacy" | "guidelines" | "food-safety";

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDoc {
  key: LegalKey;
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

const updated = "November 30, 2026";

export const legalDocs: Record<LegalKey, LegalDoc> = {
  terms: {
    key: "terms",
    title: "Terms of Service",
    updated,
    intro:
      "These terms are the agreement between you and TABLE for using the app. They are written to be read, not to hide anything. If you do not agree with them, please do not use TABLE.",
    sections: [
      {
        heading: "1. Who we are",
        body: [
          "TABLE is a food video app: short cooking videos, recipes, and the places people actually eat. In these terms, “TABLE”, “we”, “us” and “our” mean the team that runs the app.",
          "You can reach us from Settings → Help & feedback inside the app.",
        ],
      },
      {
        heading: "2. Who can use TABLE",
        body: [
          "You must be at least 13 years old to create an account. If you are under 18, you need a parent or guardian's permission.",
          "You must give us accurate information when you sign up, and you are responsible for what happens on your account. Keep your password to yourself.",
        ],
      },
      {
        heading: "3. Your content",
        body: [
          "You own the videos, photos, captions, recipes and comments you post. Posting them does not transfer ownership to us.",
          "By posting, you give TABLE a non-exclusive, worldwide, royalty-free licence to host, store, reproduce, and show your content inside the app, and to make the small technical copies needed to deliver it (thumbnails, transcodes, backups). This licence ends when you delete the content, except for copies already made in backups for a short period.",
          "You confirm that you have the rights to everything you post, including the music, and that your content does not break anyone else's rights or the law.",
        ],
      },
      {
        heading: "4. How to behave",
        body: [
          "The community guidelines are part of these terms. In short: be a decent human, keep food safety real, do not harass people, do not spam, and do not post content that is illegal, hateful, or dangerous.",
          "We can remove content or suspend accounts that break these rules. Where we can, we tell you why.",
        ],
      },
      {
        heading: "5. Food is not medical advice",
        body: [
          "Recipes, techniques and nutrition claims on TABLE come from users, not from doctors or dietitians. They are not medical, allergy or dietary advice.",
          "You are responsible for how you handle and cook food, and for checking ingredients against your own allergies and restrictions. When in doubt, follow your local food-safety guidance.",
        ],
      },
      {
        heading: "6. Sponsored content",
        body: [
          "Some videos are paid partnerships. We ask creators to label them, and the app shows a sponsored tag where the creator has told us about the partnership.",
        ],
      },
      {
        heading: "7. Our app",
        body: [
          "The app, its design, and the TABLE name and logo belong to us. You may not copy, resell or reverse-engineer the app, or use it to build a competing service, except where the law says you may.",
        ],
      },
      {
        heading: "8. Ending your account",
        body: [
          "You can delete your account at any time in Settings → Delete account. Deleting removes your profile and your posts from the app.",
          "We may suspend or end your access if you seriously or repeatedly break these terms. If we do, you can ask us to review the decision.",
        ],
      },
      {
        heading: "9. Limits of liability",
        body: [
          "TABLE is provided as it is. We work to keep it available and correct, but we do not promise it will always be uninterrupted or error-free.",
          "To the extent the law allows, we are not liable for indirect or consequential losses, or for losses caused by content posted by other people. Nothing in these terms limits liability that cannot legally be limited.",
        ],
      },
      {
        heading: "10. Changes",
        body: [
          "If we make a material change to these terms, we will tell you in the app before it takes effect. Continuing to use TABLE after that means you accept the new terms.",
        ],
      },
    ],
  },
  privacy: {
    key: "privacy",
    title: "Privacy Policy",
    updated,
    intro:
      "This policy explains what TABLE collects, why, and what you can do about it. We do not sell your data, and we do not run third-party advertising trackers.",
    sections: [
      {
        heading: "What we collect",
        body: [
          "- Account: your email address, a password (stored only as a hash by our auth provider), and whether the email has been verified.",
          "- Profile: display name, username, bio, pronouns, links, avatar and banner, and your preference for showing likes publicly.",
          "- Content: the videos, photos, captions, recipes and comments you post, plus the times and counts attached to them.",
          "- Approximate location: the city or area you choose, and a radius. If you allow device location we keep an approximate area, not a street address.",
          "- Preferences: theme, notification choices, accessibility settings, and the lists you keep on this device (saves, likes, drafts, search history).",
        ],
      },
      {
        heading: "What we do not collect",
        body: [
          "We do not collect your contacts, your precise GPS track, your health data, or your payment card details. We do not use advertising identifiers or third-party tracking pixels.",
        ],
      },
      {
        heading: "Why we use it",
        body: [
          "To run your account and sign you in; to show your profile and posts; to rank the feed and local spots near you; to keep the community safe (handling reports and blocks); to answer support messages; and to understand, in aggregate, which features work.",
        ],
      },
      {
        heading: "Who processes it",
        body: [
          "Supabase provides our authentication, database and file storage. Cloudflare serves the app and its assets. These providers process data on our instructions and are not allowed to use it for their own purposes.",
          "We do not sell personal data, and we do not share it with advertisers.",
        ],
      },
      {
        heading: "Legal bases",
        body: [
          "Where the law requires a basis: we process account and content data to perform our agreement with you; safety and abuse data for our legitimate interest in keeping the community safe; and we ask for consent before reading device location.",
        ],
      },
      {
        heading: "How long we keep it",
        body: [
          "Your profile and posts stay until you delete them or delete your account. Backups roll off on a short schedule. Reports are kept while we investigate and for a limited period afterwards, so repeat abuse can be recognised.",
        ],
      },
      {
        heading: "Your controls",
        body: [
          "- Settings → Your data: export a copy of your profile, posts, saves and preferences, or clear your search history.",
          "- Settings → Privacy: turn the nearby feed off, or keep location at city level only.",
          "- Settings → Delete account: remove your account, profile and posts.",
          "If you cannot find a control you need, contact us from Settings → Help & feedback.",
        ],
      },
      {
        heading: "Location",
        body: [
          "Location is optional. You can type a city instead of allowing device location, and you can turn the nearby feed off entirely without losing the rest of the app. Your location is never shown on your profile.",
        ],
      },
      {
        heading: "Children",
        body: [
          "TABLE is not for children under 13. If we learn that a child under 13 has an account, we will delete it.",
        ],
      },
      {
        heading: "Security",
        body: [
          "Data is sent over HTTPS and access to rows is limited by database rules so that people can only change their own profile and posts. No system is perfectly secure, but we will tell you if a breach affects your account.",
        ],
      },
      {
        heading: "Storage on your device",
        body: [
          "The app keeps a small amount of data in your browser's local storage: your theme, drafts, saves and preferences, and your recent searches. You can clear the search history in Settings, and clearing site data removes the rest.",
        ],
      },
      {
        heading: "Changes",
        body: [
          "If this policy changes in a way that matters, we will say so in the app before the change takes effect.",
        ],
      },
    ],
  },
  guidelines: {
    key: "guidelines",
    title: "Community Guidelines",
    updated,
    intro:
      "TABLE is for people who cook and people who eat. These rules keep it useful. They apply to videos, photos, captions, comments and profiles.",
    sections: [
      {
        heading: "Cook it like you mean it",
        body: [
          "Show real food you made or really ate. Do not pass off stock footage, AI-generated dishes or someone else's recipe as your own.",
          "Credit the recipe, the restaurant, the cook and the music you use.",
        ],
      },
      {
        heading: "Food safety is not optional",
        body: [
          "Do not promote unsafe practices: raw chicken “washed” in the sink, meat left out for hours, unpasteurised advice for pregnant people, or anything that could make someone ill.",
          "Label the major allergens you know about, and say when a recipe is untested.",
        ],
      },
      {
        heading: "Be decent",
        body: [
          "No harassment, hate, threats, doxxing, or sexual content involving minors. Critique the dish, not the person.",
          "No spam, fake reviews, engagement bait, or paid promotion without the sponsored label.",
        ],
      },
      {
        heading: "Reviews and spots",
        body: [
          "Review places you actually visited. Do not post a review to hurt a business you have not been to, and do not post someone's home address.",
        ],
      },
      {
        heading: "Reporting and enforcement",
        body: [
          "Every video has a Report option. Reports are reviewed by a person. Depending on severity we may remove content, add a warning, limit distribution, or suspend the account.",
          "You can block an account from its profile. Blocked accounts do not appear in your feed.",
        ],
      },
    ],
  },
  "food-safety": {
    key: "food-safety",
    title: "Food-Safety Guidelines",
    updated,
    intro:
      "Short videos are a bad format for nuance, so here are the basics we expect every creator to respect. When local rules are stricter, follow them.",
    sections: [
      {
        heading: "Temperature",
        body: [
          "Cook poultry to 74°C / 165°F, ground meat to 71°C / 160°F, and whole cuts of pork, beef and lamb to at least 63°C / 145°F with rest time.",
          "Keep cold food below 4°C / 40°F and hot food above 60°C / 140°F. Do not leave perishables in the danger zone for more than two hours.",
        ],
      },
      {
        heading: "Cross-contamination",
        body: [
          "Use separate boards for raw meat and ready-to-eat food, or wash thoroughly in between. Never rinse raw poultry. It spreads bacteria around the sink.",
          "Wash hands for 20 seconds before cooking, after handling raw meat, and after touching your phone.",
        ],
      },
      {
        heading: "Allergens",
        body: [
          "Name the major allergens in a dish when you know them: milk, eggs, fish, shellfish, tree nuts, peanuts, wheat, soy, sesame.",
          "Do not claim a dish is “allergen-free” unless you can stand behind it, including shared equipment.",
        ],
      },
      {
        heading: "Fermentation, canning and raw dishes",
        body: [
          "Fermentation, home canning, cured meats, raw fish and raw dairy carry real risk. Say so in the video, and do not present them as beginner-safe.",
          "Never advise pregnant people, young children, older adults or immunocompromised people to eat high-risk raw foods.",
        ],
      },
      {
        heading: "If something looks wrong",
        body: [
          "If you see a video that could make someone seriously ill, report it with the “Unsafe food handling” reason. We treat those reports as urgent.",
        ],
      },
    ],
  },
};

export const legalList: LegalKey[] = ["terms", "privacy", "guidelines", "food-safety"];
