import type { Song } from '../core/chart';
import { pancakes } from './pancakes';
import { simmer } from './simmer';
import { noodles } from './noodles';
import { cake } from './cake';

/** Song select order. */
export const SONGS: Song[] = [pancakes, simmer, noodles, cake];
