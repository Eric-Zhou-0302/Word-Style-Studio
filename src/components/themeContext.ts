import {createContext} from 'react';
import {defaultTheme,type Theme} from '../theme';
export const ThemeContext=createContext<Theme>(defaultTheme);

const colorLabels: Record<string, readonly [string,string]> = {
  dk1:['深色 1','Dark 1'],lt1:['浅色 1','Light 1'],dk2:['深色 2','Dark 2'],lt2:['浅色 2','Light 2'],
  hlink:['超链接','Hyperlink'],folHlink:['已访问的超链接','Followed hyperlink'],
};
export function colorSlotLabel(slot:string,locale:'zh'|'en') {
  const label=colorLabels[slot];
  if(label) return label[locale==='en'?1:0];
  return (locale==='en'?'Accent ':'强调色 ')+slot.slice('accent'.length);
}
