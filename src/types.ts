export type Diet =
  | "Vegan"
  | "Vegetarian"
  | "Halal"
  | "Gluten-free"
  | "Dairy-free"
  | "Pescatarian"
  | "Nut-free";

export type Price = 1 | 2 | 3 | 4;

export type VideoKind =
  | "reel"
  | "recipe"
  | "review"
  | "tutorial"
  | "hack"
  | "culture"
  | "shop"
  | "challenge";

export interface Creator {
  id: string;
  name: string;
  handle: string;
  bio: string;
  location: string;
  followers: number;
  color: string;
  verified?: boolean;
}

export interface Ingredient {
  qty: number | null;
  unit: string;
  item: string;
  aisle: "Produce" | "Meat & seafood" | "Dairy & eggs" | "Pantry" | "Bakery" | "Frozen";
}

export interface Recipe {
  id: string;
  title: string;
  servings: number;
  prepMin: number;
  cookMin: number;
  difficulty: "Easy" | "Medium" | "Advanced";
  cuisine: string;
  note: string;
  ingredients: Ingredient[];
  steps: string[];
}

export interface Video {
  id: string;
  poster: string;
  /** Present only for posts with a real uploaded video; seeds use a still. */
  videoUrl?: string;
  creatorId: string;
  caption: string;
  tags: string[];
  cuisine: string;
  diets: Diet[];
  allergens: string[];
  price?: Price;
  kind: VideoKind;
  likes: number;
  comments: number;
  saves: number;
  shares: number;
  views: number;
  duration: number;
  sound: string;
  locationLabel: string;
  posted: string;
  recipeId?: string;
  spotId?: string;
  cultureId?: string;
  tutorialId?: string;
  challengeId?: string;
  productId?: string;
  rating?: number;
  badges?: string[];
  sponsored?: boolean;
  /** Dollars per serving on a real post, from the composer. */
  pricePerServing?: number;
  /** Duet: the post this one answers. */
  parentPostId?: string;
  /** Real post with comments turned off by its author. */
  commentsOff?: boolean;
  /** Seeded video, shown to fill a thin live feed. */
  demo?: boolean;
  /** Real post that does not allow duets. */
  duetsOff?: boolean;
}

export interface Spot {
  id: string;
  name: string;
  type: "Restaurant" | "Food truck" | "Hidden gem" | "Market stall" | "Bakery" | "Wine bar";
  cuisine: string;
  price: Price;
  rating: number;
  reviews: number;
  distanceKm: number;
  openNow: boolean;
  hours: string;
  address: string;
  photo: string;
  pos: { x: number; y: number };
  tags: string[];
  dishes: string[];
  blurb: string;
}

export interface Challenge {
  id: string;
  hashtag: string;
  title: string;
  blurb: string;
  entries: number;
  prize: string;
  ends: string;
  cover: string;
  leaderboard: { creatorId: string; score: string; views: number }[];
}

export interface Tutorial {
  id: string;
  videoId: string;
  title: string;
  skill: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  chapters: { at: string; label: string }[];
}

export interface Culture {
  id: string;
  name: string;
  country: string;
  region: string;
  blurb: string;
  cover: string;
  creatorId: string;
  dishes: string[];
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  price: number;
  category: "Knives" | "Cookware" | "Pantry" | "Tableware" | "Appliances";
  rating: number;
  sponsored: boolean;
  image: string;
  videoId: string;
  commission: string;
}

export interface Hack {
  id: string;
  title: string;
  category: "Prep" | "Storage" | "Heat" | "Baking" | "Cleanup" | "Shopping";
  blurb: string;
  videoId: string;
}

export interface Comment {
  id: string;
  videoId: string;
  author: string;
  handle: string;
  text: string;
  time: string;
  likes: number;
}

export interface SponsorDeal {
  id: string;
  brand: string;
  category: string;
  budget: string;
  deliverables: string;
  deadline: string;
  match: number;
}
