export type CardRarity = "common" | "uncommon" | "rare" | "ultra" | "legendary";
export interface JokerDefinition { id: string; name: string; rarity: CardRarity; description: string; stackable?: boolean; active?: boolean; }
export interface LuckDefinition { id: string; name: string; rarity: CardRarity; description: string; }

export const JOKERS: readonly JokerDefinition[] = [
  {id:"joker",name:"Court Fool",rarity:"common",description:"Draw one additional piece card every turn.",stackable:true},
  {id:"anti_joker",name:"The Starved Smile",rarity:"rare",description:"The opposing court draws one fewer card."},
  {id:"fear_response",name:"Coward's Instinct",rarity:"uncommon",description:"Threatened pieces may move without a card."},
  {id:"bloodthirst",name:"Crimson Appetite",rarity:"uncommon",description:"Captures may be played without a card."},
  {id:"atomic",name:"Cinder Saint",rarity:"rare",description:"Your captures explode adjacent non-pawns."},
  {id:"crazyhouse",name:"Grave Quartermaster",rarity:"legendary",description:"Captured pieces enter your reserve."},
  {id:"three_check",name:"Bell-Toller",rarity:"legendary",description:"Three consecutive checks claim the throne."},
  {id:"opening_theory",name:"Royal Theorist",rarity:"rare",description:"Your next five moves require no card."},
  {id:"pawn_shop",name:"Pauper's Broker",rarity:"common",description:"Pawn cards appear twice as often."},
  {id:"horsepower",name:"Spurmaster",rarity:"rare",description:"Knight moves draw an extra card."},
  {id:"royal_insurance",name:"Queen's Testament",rarity:"ultra",description:"Losing your queen draws three cards."},
  {id:"emergency_funds",name:"Last Treasury",rarity:"rare",description:"A depleted army draws an extra card."},
  {id:"refunds",name:"Echoing Seal",rarity:"common",description:"Repeating a piece type refunds its card.",stackable:true},
  {id:"bunny_bishop",name:"Leaping Prelate",rarity:"legendary",description:"Bishops may vault one obstruction."},
  {id:"heavy_rook",name:"Siege Rook",rarity:"ultra",description:"Rooks may drive an enemy backward."},
  {id:"black_market",name:"Midnight Market",rarity:"rare",description:"Trade four cards for occult power.",active:true},
  {id:"cloning",name:"Mirror Scribe",rarity:"rare",description:"Copy a card by discarding two others.",active:true},
  {id:"ghost_queen",name:"Spectral Queen",rarity:"ultra",description:"The queen may phase through pieces once."},
  {id:"occult_joker",name:"Masked Heretic",rarity:"ultra",description:"Your two rightmost Jokers are hidden."},
  {id:"piece_insurance",name:"Soldier's Testament",rarity:"common",description:"A lost piece returns as its card."},
  {id:"checklist",name:"Black Ledger",rarity:"rare",description:"Checks increase future draws.",stackable:true},
  {id:"terror_joker",name:"The Dread Visage",rarity:"legendary",description:"Destroy rival engines at a terrible price.",active:true},
  {id:"wilson",name:"Lantern Warden",rarity:"common",description:"Each capture draws an extra card.",stackable:true},
  {id:"woodie",name:"Iron Forester",rarity:"uncommon",description:"A pawn may march like a rook once.",active:true},
  {id:"warly",name:"Banquet Alchemist",rarity:"uncommon",description:"Protect one non-king piece for a turn.",active:true},
  {id:"walter",name:"Young Huntsman",rarity:"uncommon",description:"Threatened pieces feed your hand.",stackable:true},
  {id:"wes",name:"The Silent Fool",rarity:"rare",description:"Trade this mask for another Joker.",active:true},
  {id:"wigfrid",name:"Valkyrie Exile",rarity:"rare",description:"Transmute a pawn into a minor piece.",active:true},
  {id:"wortox",name:"Horned Courtier",rarity:"rare",description:"Teleport one piece to safety.",active:true},
  {id:"wolfgang",name:"Titan Vassal",rarity:"ultra",description:"Your pieces may crush an adjacent enemy."},
  {id:"wickerbottom",name:"Forbidden Archivist",rarity:"ultra",description:"Improve high-rarity reward odds.",active:true},
  {id:"webber",name:"Silk Heir",rarity:"ultra",description:"Captures leave binding web traps."},
  {id:"winona",name:"Siege Artisan",rarity:"ultra",description:"Build a delayed royal catapult.",active:true},
  {id:"wormwood",name:"Briar Saint",rarity:"ultra",description:"Captures bloom into protection."},
  {id:"wurt",name:"Mire Princess",rarity:"ultra",description:"Captures awaken the flooded court."},
  {id:"wendy",name:"Mourning Twin",rarity:"legendary",description:"Haunt a piece so its captor also falls.",active:true},
  {id:"wx78",name:"Clockwork Heretic",rarity:"legendary",description:"Steal the rival's next quiet turn.",active:true},
  {id:"maxwell",name:"Shadow Regent",rarity:"legendary",description:"Unleash a twenty-turn sanity curse.",active:true},
  {id:"wanda",name:"Last Chronomancer",rarity:"legendary",description:"Let the king traverse time for three turns.",active:true}
];

export const LUCK_CARDS: readonly LuckDefinition[] = [
  {id:"clover_3",name:"Three-Petal Omen",rarity:"common",description:"Improves Uncommon odds."},
  {id:"clover_4",name:"Four-Petal Omen",rarity:"uncommon",description:"Improves Rare odds."},
  {id:"clover_5",name:"Five-Petal Omen",rarity:"rare",description:"Improves Ultra-Rare odds."},
  {id:"clover_6",name:"Six-Petal Omen",rarity:"ultra",description:"Improves Legendary odds."}
];
