/**
 * Premier Series paint: every car echoes one well-known real scheme for its
 * number (Nolan, 2026-12-08: "the 22 should be yellow and red, the 5 blue,
 * white and red"). Colors and layout only. The sponsor names are made up and
 * the logos come from our own icon set (hard rule 1); the real scheme each one
 * nods to is in the comment. Numbers with no famous scheme are best guesses.
 *
 * From behind, the spoiler and the bumper band carry the second color, so
 * each scheme is picked for how the back of the car reads.
 */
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
): Sponsor => ({ name, primary, secondary, accent, pattern, mark });

export const PREMIER_PAINT: Readonly<Record<string, Sponsor>> = {
  '1': p('Juniper Farms', '#2f9e44', '#e8455c', W, 'roof', 'dot'), // Chastain's watermelon
  '2': p('Silverline Light', '#1c2f6b', W, '#d4a531', 'stripe', 'stripe'), // Miller Lite
  '3': p('Cinder Service', K, '#c0392b', '#c8ccd2', 'stripe', 'chevron'), // Goodwrench
  '4': p('Big Sky Light', '#3a8fd9', W, '#1c2f6b', 'twin', 'bars'), // Busch Light
  '5': p('Mile Marker Auto Sales', '#1f4fb0', W, '#d0261e', 'stripe', 'split'), // HendrickCars.com
  '6': p('Ironclad Oil', W, '#1f8a3c', '#d0261e', 'twin', 'diamond'), // Castrol
  '7': p('Wildcat Wings', '#f26a1b', W, K, 'stripe', 'ring'), // Kulwicki's Hooters
  '8': p('Redbud Lager', '#c8102e', W, W, 'stripe', 'stripe'), // Earnhardt Jr.'s Budweiser
  '9': p('Two Rivers Auto Parts', '#1b3f94', '#f5c400', '#f5c400', 'roof', 'bars'), // NAPA
  '10': p('Bluebonnet Detergent', '#f26a1b', '#f5c400', '#1b3f94', 'twin', 'ring'), // Tide
  '11': p('Overland Express', '#4d2a8a', '#f26a1b', W, 'roof', 'chevron'), // FedEx
  '12': p('Hightop Home Center', '#f5c400', '#d0261e', '#1f8a3c', 'twin', 'split'), // Menards
  '15': p('Switchyard Rail', W, K, '#d0261e', 'stripe', 'bars'), // best guess
  '16': p('Honeycomb Tape', '#d0261e', W, '#1c2f6b', 'roof', 'diamond'), // Biffle's 3M
  '17': p('Steelhead Power Tools', '#f5c400', K, K, 'roof', 'bars'), // Kenseth's DeWalt
  '19': p('Anvil Tools', K, '#f5c400', '#f5c400', 'stripe', 'chevron'), // Edwards' Stanley
  '20': p('Timberline Home Store', '#f26a1b', W, K, 'stripe', 'split'), // Stewart's Home Depot
  '21': p('Old Mill Motor Co.', W, '#c8102e', '#d4a531', 'roof', 'stripe'), // Wood Brothers
  '22': p('Yellowjacket Motor Oil', '#f6c915', '#d0261e', K, 'roof', 'chevron'), // Pennzoil
  '23': p('Smokehouse Burgers', '#d0261e', '#f5c400', '#f5c400', 'roof', 'ring'), // McDonald's
  '24': p('Firefly Paint', '#1b3f94', '#e8762a', '#f5c400', 'twin', 'chevron'), // DuPont flames
  '33': p('Wagon Wheel Freight', W, '#d0261e', '#1c2f6b', 'twin', 'stripe'), // Bennett
  '34': p('Crossroads Travel Stops', '#f5c400', '#d0261e', '#d0261e', 'stripe', 'chevron'), // Love's
  '35': p('Rattler Energy', K, '#6ad13a', '#6ad13a', 'twin', 'chevron'), // Monster
  '38': p('Paddlewheel Fish Fry', W, '#f26a1b', '#1c2f6b', 'stripe', 'dot'), // best guess
  '41': p('Quarry Machine Tools', '#c8102e', K, W, 'twin', 'diamond'), // Haas
  '42': p('Bullring Market', '#d0261e', W, W, 'plain', 'ring'), // Target
  '43': p('Starlight Oil', '#4fa3e0', '#d0261e', W, 'stripe', 'split'), // Petty blue and STP red
  '45': p('Jackrabbit Sneakers', K, '#d0261e', W, 'stripe', 'chevron'), // Jordan
  '47': p('Lakeside Grocers', '#1f4fb0', W, '#d0261e', 'roof', 'dot'), // Kroger
  '51': p('Nightjar Vending', '#7b4dd6', W, '#f5c400', 'stripe', 'bars'), // best guess
  '54': p('Porchlight Batteries', '#1f6b3a', K, W, 'twin', 'bars'), // Interstate Batteries
  '60': p('Gravel Road Diesel', '#3d3f45', '#a6e22e', W, 'stripe', 'chevron'), // best guess
  '71': p('Sawmill Staffing', '#0f5c3a', '#d4a531', W, 'stripe', 'diamond'), // best guess
  '77': p('Sundown Auto Group', '#14a3a3', K, W, 'twin', 'stripe'), // best guess
  '78': p('Cottonwood Furniture', K, '#1f6feb', '#e8762a', 'roof', 'split'), // Furniture Row
  '84': p('Overpass Car Lot', '#1f6feb', '#f5c400', W, 'roof', 'dot'), // Carvana
  '97': p('Starlight Energy', '#1b2a5e', '#d0261e', '#f5c400', 'twin', 'diamond'), // Red Bull
  '99': p('Sky Harbor Insurance', W, '#1f6feb', '#e8762a', 'stripe', 'dot'), // Edwards' Aflac
};
