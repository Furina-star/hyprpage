// The wallpaper catalog: ids, names and, for pictures, their credits; no DOM access.

import type { WallpaperId } from './types';

export interface Wallpaper {
  id: WallpaperId;
  name: string;
  // Only pictures carry credits; drawn wallpapers are part of the app.
  artist?: string;
  year?: string;
  licence?: string;
  source?: string;
}

export const CATALOG: readonly Wallpaper[] = [
  { id: 'ridges', name: 'Flat ridges' },
  { id: 'frames', name: 'Page frames' },
  { id: 'tiles', name: 'Tiled windows' },
  { id: 'stars', name: 'Night sky' },
  { id: 'contours', name: 'Contours' },
  {
    id: 'wave',
    name: 'The Great Wave off Kanagawa',
    artist: 'Katsushika Hokusai',
    year: 'c. 1831',
    licence: 'Public domain',
    source: 'https://commons.wikimedia.org/wiki/File:Katsushika_Hokusai_-_Thirty-Six_Views_of_Mount_Fuji-_The_Great_Wave_Off_the_Coast_of_Kanagawa_-_Google_Art_Project.jpg',
  },
  {
    id: 'rain',
    name: 'Night Rain at Karasaki',
    artist: 'Utagawa Hiroshige',
    year: 'c. 1834',
    licence: 'CC0 (The Met)',
    source: 'https://commons.wikimedia.org/wiki/File:%E8%BF%91%E6%B1%9F%E5%85%AB%E6%99%AF%E4%B9%8B%E5%86%85_%E5%94%90%E5%B4%8E%E5%A4%9C%E9%9B%A8-Night_Rain_at_Karasaki,_from_the_series_Eight_Views_of_%C5%8C-mi_MET_DP122118.jpg',
  },
  {
    id: 'redfuji',
    name: 'South Wind, Clear Sky (Red Fuji)',
    artist: 'Katsushika Hokusai',
    year: 'c. 1830',
    licence: 'CC0 (The Met)',
    source: 'https://commons.wikimedia.org/wiki/File:%E5%86%A8%E5%B6%BD%E4%B8%89%E5%8D%81%E5%85%AD%E6%99%AF_%E5%87%B1%E9%A2%A8%E5%BF%AB%E6%99%B4-South_Wind,_Clear_Sky_(Gaif%C5%AB_kaisei),_also_known_as_Red_Fuji,_from_the_series_Thirty-six_Views_of_Mount_Fuji_(Fugaku_sanj%C5%ABrokkei)_MET_DP141053.jpg',
  },
  {
    id: 'snow',
    name: 'Evening Snow at Kanbara',
    artist: 'Utagawa Hiroshige',
    year: 'c. 1833–34',
    licence: 'CC0 (The Met)',
    source: 'https://commons.wikimedia.org/wiki/File:%E6%9D%B1%E6%B5%B7%E9%81%93%E4%BA%94%E5%8D%81%E4%B8%89%E6%AC%A1%E4%B9%8B%E5%86%85_%E8%92%B2%E5%8E%9F_%E5%A4%9C%E3%81%AE%E9%9B%AA-Evening_Snow_MET_DP123229.jpg',
  },
  {
    id: 'wheat',
    name: 'Wheat Field with Cypresses',
    artist: 'Vincent van Gogh',
    year: '1889',
    licence: 'Public domain',
    source: 'https://commons.wikimedia.org/wiki/File:Wheat-Field-with-Cypresses-(1889)-Vincent-van-Gogh-Met.jpg',
  },
  {
    id: 'andes',
    name: 'Heart of the Andes',
    artist: 'Frederic Edwin Church',
    year: '1859',
    licence: 'CC0 (The Met)',
    source: 'https://commons.wikimedia.org/wiki/File:Heart_of_the_Andes_MET_DT78.jpg',
  },
];
