/**
 * How the ground rises and falls round the road courses (Nolan, Dec 16: hills
 * and elevation change). Each list is 100 heights in real meters above the
 * lowest point, evenly spaced along the track's outline from where its lap
 * starts (`shape`'s first corner), the way the lap runs. They come from the
 * real circuit: the outline laid over the OpenStreetMap raceway and the ground
 * read from SRTM 30 m elevation data (OpenTopoData). `chaseTrack` scales them
 * to the game's lap, so the grades stay true, times `CHASE.hills.scale`.
 * A track with no list is flat (every oval).
 */
export const ELEVATION: Readonly<Record<string, readonly number[]>> = {
  // Hill Country (the Circuit of the Americas): up the frontstretch to the
  // hairpin at turn 1, the highest point, down through the esses, a second
  // rise to turn 11, the long back straight falling away, the stadium section
  // and down the hill onto the frontstretch.
  'hill-country': [
    3, 3, 6, 7, 7, 5, 7, 10, 9, 10, 14, 20, 26, 29, 31, 28, 25, 23, 19, 19, 17, 16, 17, 18, 19, 16,
    14, 15, 16, 16, 17, 18, 18, 16, 15, 17, 19, 23, 26, 31, 30, 26, 21, 16, 14, 14, 15, 17, 19, 18,
    13, 12, 12, 11, 13, 15, 19, 16, 15, 12, 12, 12, 12, 11, 11, 10, 10, 9, 11, 8, 9, 8, 9, 11, 11,
    12, 14, 15, 12, 13, 19, 18, 19, 18, 20, 20, 20, 20, 15, 12, 10, 10, 10, 7, 5, 2, 2, 2, 0, 0,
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
