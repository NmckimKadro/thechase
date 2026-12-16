/**
 * AI car paint by series and car number. Every team runs its real team's car
 * numbers, so each number carries a parody of the sponsor that runs on that
 * number in real life (Nolan, 2026-12-16: "Do parodies on the driver sponsors
 * as well. And match them with the car number"), painted in that scheme's
 * colors (Nolan, 2026-12-08: "the 22 should be yellow and red, the 5 blue,
 * white and red").
 *
 * Hard rule 1: the names are jokes on the real ones (Home Despot, FedUp
 * Express), never the real name or a near spelling of it, and the logos come
 * from our own icon set, never a look-alike. The real sponsor each one nods
 * to is in the comment. The Premier Series keeps the well-known scheme its
 * number is famous for; the Truck and National series follow the 2026 team
 * charts. "best guess" marks a number with no famous sponsor.
 *
 * The paint belongs to the number, not the driver: a driver who moves teams
 * takes that team's number and its sponsor.
 *
 * From behind, the spoiler and the bumper band carry the second color, so
 * each scheme is picked for how the back of the car reads.
 */
import type { LogoIcon } from './logos';
import type { PaintPattern, Sponsor, SponsorMark } from './roster';

const W = '#f1f0ea';
const K = '#1d2024';

const p = (
  name: string,
  primary: string,
  secondary: string,
  accent: string,
  pattern: PaintPattern,
  mark: SponsorMark,
  logo: LogoIcon,
): Sponsor => ({ name, primary, secondary, accent, pattern, mark, logo });

export const PREMIER_PAINT: Readonly<Record<string, Sponsor>> = {
  '1': p('Antler Lodge', '#1c2f6b', '#d4a531', W, 'roof', 'dot', 'star'), // Chastain's Moose Fraternity
  '2': p('Grinder Lite', '#1c2f6b', W, '#d4a531', 'stripe', 'stripe', 'can'), // Miller Lite
  '3': p('Fairwrench Service', K, '#c0392b', '#c8ccd2', 'stripe', 'chevron', 'wrench'), // Goodwrench
  '4': p('Blush Light', '#3a8fd9', W, '#1c2f6b', 'twin', 'bars', 'mountain'), // Busch Light
  '5': p('HenHouseCars.com', '#1f4fb0', W, '#d0261e', 'stripe', 'split', 'house'), // HendrickCars.com
  '6': p('Castoff Oil', W, '#1f8a3c', '#d0261e', 'twin', 'diamond', 'drop'), // Castrol
  '7': p('Hollers Wings', '#f26a1b', W, K, 'stripe', 'ring', 'moon'), // Kulwicki's Hooters
  '8': p('Spudweiser', '#c8102e', W, W, 'stripe', 'stripe', 'can'), // Earnhardt Jr.'s Budweiser
  '9': p('Snooze Auto Parts', '#1b3f94', '#f5c400', '#f5c400', 'roof', 'bars', 'moon'), // NAPA
  '10': p('Low Tide Detergent', '#f26a1b', '#f5c400', '#1b3f94', 'twin', 'ring', 'wave'), // Tide
  '11': p('FedUp Express', '#4d2a8a', '#f26a1b', W, 'roof', 'chevron', 'truck'), // FedEx
  '12': p('Menagerie Home Center', '#f5c400', '#d0261e', '#1f8a3c', 'twin', 'split', 'house'), // Menards
  '15': p('Fr9 Auctions', W, K, '#d0261e', 'stripe', 'bars', 'truck'), // Fr8Auctions, best guess
  '16': p('Four N Tape', '#d0261e', W, '#1c2f6b', 'roof', 'diamond', 'wheel'), // Biffle's 3M
  '17': p('DeFault Power Tools', '#f5c400', K, K, 'roof', 'bars', 'bolt'), // Kenseth's DeWalt
  '19': p('Sitley Tools', K, '#f5c400', '#f5c400', 'stripe', 'chevron', 'wrench'), // Edwards' Stanley
  '20': p('Home Despot', '#f26a1b', W, K, 'stripe', 'split', 'house'), // Stewart's Home Depot
  '21': p('Motorcrafty', W, '#c8102e', '#d4a531', 'roof', 'stripe', 'gear'), // Wood Brothers' Motorcraft
  '22': p('Nickeloil', '#f6c915', '#d0261e', K, 'roof', 'chevron', 'drop'), // Pennzoil
  '23': p("McDougal's Burgers", '#d0261e', '#f5c400', '#f5c400', 'roof', 'ring', 'flame'), // McDonald's
  '24': p('DuPond Paint', '#1b3f94', '#e8762a', '#f5c400', 'twin', 'chevron', 'flame'), // DuPont flames
  '33': p('Bonnet Transportation', W, '#d0261e', '#1c2f6b', 'twin', 'stripe', 'truck'), // Bennett
  '34': p("Like's Travel Stops", '#f5c400', '#d0261e', '#d0261e', 'stripe', 'chevron', 'star'), // Love's
  '35': p('Mobster Energy', K, '#6ad13a', '#6ad13a', 'twin', 'chevron', 'bolt'), // Monster
  '38': p('TitleMin Loans', W, '#f26a1b', '#1c2f6b', 'stripe', 'dot', 'shield'), // TitleMax
  '41': p('Hoss Machine Tools', '#c8102e', K, W, 'twin', 'diamond', 'gear'), // Haas
  '42': p('Bullring Market', '#d0261e', W, W, 'plain', 'ring', 'star'), // Target
  '43': p('PTS Oil Treatment', '#4fa3e0', '#d0261e', W, 'stripe', 'split', 'drop'), // Petty's STP
  '45': p('Hopman Sneakers', K, '#d0261e', W, 'stripe', 'chevron', 'boot'), // Jordan Brand
  '47': p('Kroaker Market', '#1f4fb0', W, '#d0261e', 'roof', 'dot', 'leaf'), // Kroger
  '51': p('Esau Companies', '#7b4dd6', W, '#f5c400', 'stripe', 'bars', 'shield'), // Jacob Companies, best guess
  '54': p('Intrastate Batteries', '#1f6b3a', K, W, 'twin', 'bars', 'bolt'), // Interstate Batteries
  '60': p('BuildCanoes.com', '#1c2f6b', '#d4a531', W, 'stripe', 'chevron', 'wave'), // BuildSubmarines.com
  '71': p('Elsewhere Life', '#0f5c3a', '#d4a531', W, 'stripe', 'diamond', 'shield'), // Delaware Life
  '77': p("Chilly's Grill", '#c8102e', W, '#2f9e44', 'twin', 'stripe', 'flame'), // Hocevar's Chili's
  '78': p('Furniture Aisle', K, '#1f6feb', '#e8762a', 'roof', 'split', 'house'), // Furniture Row
  '84': p('Carvanity', '#1f6feb', '#f5c400', W, 'roof', 'dot', 'wheel'), // Carvana
  '97': p('Red Calf Energy', '#1b2a5e', '#d0261e', '#f5c400', 'twin', 'diamond', 'can'), // Red Bull
  '99': p('Aquack Insurance', W, '#1f6feb', '#e8762a', 'stripe', 'dot', 'shield'), // Edwards' Aflac
};

export const NATIONAL_PAINT: Readonly<Record<string, Sponsor>> = {
  '1': p('Trout Pro Shops', '#2f5d3a', '#d4a531', W, 'roof', 'chevron', 'wave'), // Bass Pro Shops
  '2': p("Wailin' Lights", '#d0261e', W, K, 'twin', 'bars', 'bolt'), // Whelen
  '3': p('Boot Shed', '#5a3a22', K, '#d4a531', 'stripe', 'stripe', 'boot'), // Boot Barn
  '4': p('Subprime Bites', '#f26a1b', K, W, 'stripe', 'dot', 'loaf'), // Prime Bites, best guess
  '5': p('Jabber Parts', '#1f6feb', W, K, 'roof', 'split', 'gear'), // Jobber
  '7': p('Brand X Farm Equipment', '#c8102e', W, W, 'stripe', 'stripe', 'leaf'), // Brandt
  '8': p('Copilot Travel Centers', '#d0261e', '#f5c400', K, 'twin', 'chevron', 'star'), // Pilot
  '9': p('Rotor-Tooter Plumbing', '#d0261e', '#1c2f6b', W, 'roof', 'ring', 'drop'), // Roto-Rooter
  '10': p('Nutrino Ag', '#2f9e44', W, K, 'stripe', 'diamond', 'leaf'), // Nutrien Ag, best guess
  '11': p('LeafSieve Gutters', '#1f4fb0', '#6ad13a', W, 'twin', 'bars', 'leaf'), // LeafFilter, best guess
  '14': p('Mondo Deodorant', K, '#f5c400', W, 'stripe', 'split', 'drop'), // Mando
  '16': p('Fahrenheit Energy', '#3a8fd9', '#f26a1b', W, 'roof', 'chevron', 'sun'), // Celsius
  '17': p('HenHouse Auto Mall', '#1f4fb0', '#d0261e', W, 'stripe', 'split', 'house'), // HendrickCars.com
  '19': p('Wax Filters', '#2f9e44', K, W, 'twin', 'diamond', 'gear'), // Wix Filters
  '20': p('Menagerie Mart', '#f5c400', '#d0261e', '#1f8a3c', 'twin', 'split', 'house'), // Menards
  '21': p('Bonnet Logistics', W, '#d0261e', '#1c2f6b', 'stripe', 'stripe', 'truck'), // Bennett
  '24': p('Dead Wrong Tools', K, '#d0261e', W, 'stripe', 'chevron', 'wrench'), // Dead On Tools
  '25': p('Worse Compute Works', '#3d3f45', '#14a3a3', W, 'roof', 'bars', 'bolt'), // Better Compute Works
  '26': p('Thumpson Pipe Group', '#1c2f6b', '#e8762a', W, 'twin', 'stripe', 'gear'), // Thompson Pipe Group
  '28': p('Howdy Hooch', '#f5c400', K, K, 'stripe', 'dot', 'can'), // Hiami Hooch
  '30': p('Rollin Smog Barbecue', K, '#e8762a', W, 'roof', 'chevron', 'flame'), // Rollin Smoke BBQ
  '31': p('Wanderer Trucking', '#f5c400', '#1c2f6b', K, 'stripe', 'bars', 'truck'), // Werner
  '32': p('UneasyCare Warranty', '#14a3a3', W, K, 'twin', 'ring', 'shield'), // EasyCare
  '35': p('Close Range Tequila', '#d4a531', K, K, 'roof', 'diamond', 'sun'), // Point Blank Tequila
  '36': p("Cherry's Molding", '#a8324a', W, W, 'stripe', 'dot', 'gear'), // Berry's Injection Molding, best guess
  '39': p('SciApes Instruments', W, '#1f6feb', K, 'stripe', 'split', 'bolt'), // SciAps
  '41': p('Inaudible Hearing', '#7b4dd6', W, W, 'roof', 'ring', 'wave'), // Audibel
  '42': p('Ziggler Auto Group', '#1b3f94', W, '#d0261e', 'stripe', 'chevron', 'wheel'), // Zeigler
  '44': p('Jamb Door Systems', '#3d3f45', '#f26a1b', W, 'twin', 'bars', 'house'), // Macc Door Systems
  '45': p('Rural Affairs Coalition', '#2f9e44', '#f5c400', K, 'stripe', 'stripe', 'leaf'), // Urban Affairs Coalition
  '48': p('Eyesore Eye Care', '#5ec2e8', '#1c2f6b', W, 'roof', 'dot', 'drop'), // Syfovre
  '51': p('All North Electric', '#1f6feb', '#f5c400', W, 'twin', 'chevron', 'bolt'), // All South Electric
  '53': p('Spots TV', '#d94f8a', W, K, 'stripe', 'dot', 'star'), // Stripes TV
  '54': p('Operation 299', '#1c2f6b', '#d0261e', W, 'twin', 'stripe', 'star'), // Operation 300
  '91': p('Success Unboxed', K, '#6ad13a', W, 'roof', 'diamond', 'star'), // Success Unlocked
  '92': p('Coaster Oil', '#2bb6a3', W, K, 'stripe', 'split', 'drop'), // Costa Oil
  '99': p('Stinkaway Spray', '#7b4dd6', '#6ad13a', W, 'twin', 'ring', 'leaf'), // Funkaway
};

export const TRUCK_PAINT: Readonly<Record<string, Sponsor>> = {
  '1': p('Dollar Shrub', '#2f9e44', W, W, 'roof', 'stripe', 'tree'), // Dollar Tree
  '2': p('Mohican Northeast', '#1c2f6b', W, '#d0261e', 'stripe', 'bars', 'house'), // Mohawk Northeast
  '4': p('Black Slingshot Coffee', K, W, W, 'plain', 'chevron', 'cup'), // Black Rifle Coffee
  '5': p('Speedy Broil Grills', K, '#d0261e', W, 'twin', 'split', 'flame'), // Hasty Bake
  '7': p('Tidbits Lumber', '#2f9e44', W, K, 'stripe', 'diamond', 'tree'), // Tibbetts Lumber
  '9': p('Granted County Mulch', '#6b4a2b', '#6ad13a', W, 'roof', 'dot', 'leaf'), // Grant County Mulch
  '10': p('Mopey Parts', '#0b4ea2', W, W, 'stripe', 'chevron', 'gear'), // Mopar
  '11': p('Shatterlite Auto Glass', '#1c2f6b', '#d0261e', '#f5c400', 'twin', 'ring', 'sun'), // Safelite
  '12': p('Goings Diesel', '#c8102e', K, W, 'roof', 'bars', 'gear'), // Cummins
  '13': p('Pacific Tiptruck', '#1f6feb', W, K, 'stripe', 'stripe', 'truck'), // Atlantic Tiltload
  '14': p('Dash Trucks', '#3d3f45', '#c8102e', W, 'twin', 'split', 'truck'), // Ram (Dash is our Ram)
  '17': p('Calzone America', '#0b4ea2', '#f5c400', W, 'stripe', 'diamond', 'pizza'), // Panini America
  '18': p('LUNA Laborers Union', '#e8762a', '#1c2f6b', W, 'roof', 'chevron', 'moon'), // LiUNA
  '19': p('Siesta Auto Parts', '#1b3f94', '#f5c400', '#f5c400', 'roof', 'bars', 'moon'), // NAPA
  '22': p('Ground Titans', '#5a7d2a', K, W, 'stripe', 'split', 'mountain'), // Aerial Titans
  '25': p('Dash Heavy Duty', K, '#c8102e', W, 'stripe', 'stripe', 'anvil'), // Ram
  '26': p('Rackety Roofing', '#1f6feb', W, K, 'twin', 'dot', 'house'), // Rackley Roofing
  '27': p("Raising Abel's Chicken", '#d0261e', '#f5c400', W, 'roof', 'chevron', 'flame'), // Raising Cane's
  '33': p('Morton & Morton Law', '#1c2f6b', '#d4a531', W, 'stripe', 'bars', 'shield'), // Morgan & Morgan
  '34': p("Short Jim Copper's Fish", '#f5c400', '#1b3f94', '#1b3f94', 'twin', 'ring', 'wave'), // Long John Silver's
  '38': p('Slowpoke Cash', '#2f9e44', '#f5c400', K, 'stripe', 'chevron', 'star'), // Speedy Cash
  '42': p('Runt Workwear', '#f5c400', K, K, 'roof', 'diamond', 'boot'), // BRUNT Workwear
  '44': p('Exceptions Insurance', '#1f4fb0', '#f26a1b', W, 'stripe', 'split', 'shield'), // Acceptance Insurance
  '45': p('Reds Hog Barbecue', '#c8102e', K, W, 'twin', 'stripe', 'flame'), // Blues Hog
  '52': p('Haulmore International', W, '#1c2f6b', '#d0261e', 'stripe', 'bars', 'truck'), // Halmar International
  '62': p('Wetdene Oil', '#14a3a3', K, W, 'roof', 'dot', 'drop'), // Drydene
  '66': p('MasterFarce Tools', '#c8102e', K, W, 'twin', 'chevron', 'wrench'), // Masterforce
  '71': p('Tollway Insurance', '#1f6feb', '#f5c400', W, 'stripe', 'diamond', 'shield'), // Freeway Insurance
  '77': p('Next Best Electronics', '#0046be', '#f5c400', W, 'roof', 'split', 'bolt'), // Best Buy
  '91': p('Catnap Auto Parts', '#1b3f94', W, '#f5c400', 'twin', 'stripe', 'paw'), // NAPA
  '97': p('Some Construction', '#f5c400', K, K, 'stripe', 'bars', 'anvil'), // All Construction
  '98': p('Gutter Records', K, '#e8762a', W, 'roof', 'ring', 'star'), // Curb Records
  '99': p('Overtime Tractors', '#e8762a', K, W, 'stripe', 'chevron', 'leaf'), // TYM tractors
};
