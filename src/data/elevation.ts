/**
 * How the ground rises and falls round the road courses (Nolan, Dec 16: hills
 * and elevation change). Each list is heights in real meters (100, or 50 for Hill Country) above the
 * lowest point, evenly spaced along the track's outline from where its lap
 * starts (`shape`'s first corner), the way the lap runs. They come from the
 * real circuit: the outline laid over the OpenStreetMap raceway and the ground
 * read from SRTM 30 m elevation data (OpenTopoData). `chaseTrack` scales them
 * to the game's lap, so the grades stay true, times `CHASE.hills.scale`.
 * A track with no list is flat (every oval).
 */
export const ELEVATION: Readonly<Record<string, readonly number[]>> = {
  // Hill Country (the Circuit of the Americas), 50 heights from the start of
  // the frontstretch: the climb to turn 1, the highest point, down the hill
  // through the esses, a rise to turn 10, down to the hairpin, the back
  // straight easing down, the stadium section and down the hill through 19
  // and 20 onto the frontstretch (Dec 16 retrace).
  'hill-country': [
    0, 4, 8, 5, 11, 14, 27, 36, 26, 20, 19, 17, 19, 16, 16, 16, 18, 16, 19, 26, 31, 22, 14, 16, 22,
    20, 14, 12, 17, 13, 11, 13, 13, 11, 11, 8, 8, 13, 12, 15, 15, 18, 18, 20, 19, 13, 11, 7, 3, 1,
  ],
  // Seneca Hollow (Watkins Glen): down the frontstretch to the Ninety, the
  // esses climbing out of the hollow onto the back straight, still rising to
  // the Outer Loop at the top of the hill, then down the long diagonal and
  // through turn 11 onto the frontstretch.
  'seneca-hollow': [
    32, 29, 29, 28, 27, 27, 27, 28, 29, 28, 27, 26, 25, 24, 25, 22, 17, 15, 13, 13, 11, 10, 7, 3, 1,
    1, 1, 0, 1, 3, 7, 10, 14, 17, 18, 20, 21, 19, 19, 19, 20, 19, 20, 22, 24, 23, 23, 25, 30, 31,
    30, 31, 33, 35, 36, 35, 35, 35, 37, 35, 36, 36, 37, 39, 39, 40, 40, 40, 39, 38, 36, 31, 29, 30,
    30, 30, 32, 31, 30, 31, 29, 31, 32, 30, 28, 27, 27, 28, 28, 29, 30, 31, 30, 28, 29, 27, 26, 26,
    29, 31,
  ],
};
