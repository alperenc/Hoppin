import type { Beer, Checkin, Experience, ExperienceCategory, NonBeerCategory, ExperienceSummary, TrailCategory, TrailItem } from '../types/hoppin';

type CategoryDefinition = {
  label: string; trailName: string; group: 'drinks' | 'food';
  nameLabel: string; example: string; prompt: string; detailLabel: string;
  choices: readonly string[]; celebration: string; ink: string; paper: string;
};

export const EXPERIENCE_DEFINITIONS = {
  beer: {label:'Beer',trailName:'beer',group:'drinks',nameLabel:'Beer name',example:'Cloud Lift IPA',prompt:'What are you drinking?',detailLabel:'Style',choices:[],celebration:'Cheers!',ink:'#754617',paper:'#F4DCAC'},
  wine: {label:'Wine',trailName:'wine',group:'drinks',nameLabel:'Wine name',example:'Pinot Noir',prompt:'What are you sipping?',detailLabel:'Wine style',choices:['Red','White','Rosé','Sparkling','Orange','Fortified','Dessert','Other'],celebration:'Cheers!',ink:'#79384D',paper:'#F5DCE5'},
  cocktail: {label:'Cocktails',trailName:'cocktail',group:'drinks',nameLabel:'Cocktail name',example:'Negroni',prompt:'What are you sipping?',detailLabel:'Cocktail style',choices:['Classic','Sour','Highball','Tiki','Spritz','Alcohol-free','Other'],celebration:'Cheers!',ink:'#7B471B',paper:'#FBE3C6'},
  whiskey: {label:'Whiskey',trailName:'whiskey',group:'drinks',nameLabel:'Whiskey name',example:'Single malt',prompt:'What are you sipping?',detailLabel:'Whiskey style',choices:['Scotch','Bourbon','Rye','Irish','Japanese','Other'],celebration:'Cheers!',ink:'#6B4228',paper:'#F1D9B9'},
  coffee: {label:'Coffee',trailName:'coffee',group:'drinks',nameLabel:'Coffee name',example:'Flat white',prompt:'What are you brewing or sipping?',detailLabel:'Coffee style',choices:['Espresso','Filter','Latte','Cappuccino','Cold brew','Turkish coffee','Other'],celebration:'Another great cup!',ink:'#684D38',paper:'#EADCCF'},
  pizza: {label:'Pizza',trailName:'pizza',group:'food',nameLabel:'Pizza name',example:'Margherita',prompt:'What did you try?',detailLabel:'Pizza style',choices:['Neapolitan','Roman','New York','Sicilian','Detroit','Other'],celebration:'Buon appetito!',ink:'#9B372B',paper:'#F8DED0'},
  burger: {label:'Burgers',trailName:'burger',group:'food',nameLabel:'Burger name',example:'Double smash',prompt:'What did you try?',detailLabel:'Burger style',choices:['Smash','Cheeseburger','Classic','Chicken','Plant-based','Other'],celebration:'Another delicious stop!',ink:'#814D26',paper:'#F3DCC2'},
  hot_dog: {label:'Hot dogs',trailName:'hot dog',group:'food',nameLabel:'Hot dog name',example:'Chicago dog',prompt:'What did you try?',detailLabel:'Hot dog style',choices:['Classic','Chicago','Coney','Chili dog','Bratwurst','Plant-based','Other'],celebration:'Another delicious stop!',ink:'#82431D',paper:'#FCE4C4'},
  taco: {label:'Tacos',trailName:'taco',group:'food',nameLabel:'Taco name',example:'Al pastor',prompt:'What did you try?',detailLabel:'Taco style',choices:['Al pastor','Carnitas','Birria','Asada','Fish','Vegetarian','Other'],celebration:'Another delicious stop!',ink:'#6D5A1A',paper:'#F3EABA'},
  ice_cream: {label:'Ice cream',trailName:'ice cream',group:'food',nameLabel:'Ice cream name',example:'Pistachio gelato',prompt:'What did you try?',detailLabel:'Ice cream style',choices:['Gelato','Soft serve','Sorbet','Frozen yogurt','Traditional','Other'],celebration:'Sweet discovery!',ink:'#775184',paper:'#EEE0F3'},
  bakery: {label:'Bakeries',trailName:'bakery',group:'food',nameLabel:'Pastry or bread name',example:'Butter croissant',prompt:'What did you try?',detailLabel:'Baked good',choices:['Croissant','Bread','Cake','Cookie','Pastry','Other'],celebration:'Fresh discovery!',ink:'#805527',paper:'#F6E7CE'},
} as const satisfies Record<ExperienceCategory, CategoryDefinition>;

export const EXPERIENCE_CATEGORIES: readonly ExperienceCategory[] = Object.keys(EXPERIENCE_DEFINITIONS) as ExperienceCategory[];
export const NON_BEER_CATEGORIES: readonly NonBeerCategory[] = EXPERIENCE_CATEGORIES.filter((category): category is NonBeerCategory => category !== 'beer');
export const experienceCategoryLabel = (category: TrailCategory) => category === 'mixed' ? 'Mixed' : EXPERIENCE_DEFINITIONS[category].label;
export const isExperienceCategory = (value: unknown): value is ExperienceCategory => typeof value === 'string' && Object.prototype.hasOwnProperty.call(EXPERIENCE_DEFINITIONS, value);
export type ExperienceCapabilities = Record<ExperienceCategory, boolean>;
export function experienceCapabilities(supported: readonly unknown[] = []): ExperienceCapabilities {
  return Object.fromEntries(EXPERIENCE_CATEGORIES.map(category => [category, category === 'beer' || supported.includes(category)])) as ExperienceCapabilities;
}
export function beerExperience(beer: Beer): Extract<Experience, { category: 'beer' }> {
  return { category: 'beer', name: beer.name, detail: beer.style, beer };
}
export function genericExperience(category: NonBeerCategory, name: string, detail?: string): Extract<Experience, {category: NonBeerCategory}> {
  if (!NON_BEER_CATEGORIES.includes(category)) throw new Error('Unsupported experience category.');
  const normalizedName = name.trim();
  const normalizedDetail = detail?.trim();
  if (!normalizedName || normalizedName.length > 120) throw new Error('Enter an experience name between 1 and 120 characters.');
  if (normalizedDetail && normalizedDetail.length > 120) throw new Error('Experience details must be at most 120 characters.');
  return { category, name: normalizedName, detail: normalizedDetail || undefined };
}
export const pizzaExperience = (name: string, detail?: string) => genericExperience('pizza', name, detail);
export function experienceSummary(experience: Experience): ExperienceSummary {
  return { category: experience.category, name: experience.name, detail: experience.detail };
}
export function trailCategory(items: readonly TrailItem[], fallback: TrailCategory = 'beer'): TrailCategory {
  const categories = new Set<ExperienceCategory>();
  for (const item of items) {
    const category = item.checkin?.experience.category ?? item.experience?.category;
    if (category) categories.add(category);
  }
  return categories.size > 1 ? 'mixed' : [...categories][0] ?? fallback;
}
export function countsByCategory(checkins: readonly Checkin[]): Record<ExperienceCategory, number> {
  const counts = Object.fromEntries(EXPERIENCE_CATEGORIES.map(category => [category, 0])) as Record<ExperienceCategory, number>;
  for (const checkin of checkins) counts[checkin.experience.category]++;
  return counts;
}
