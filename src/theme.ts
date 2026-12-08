import { z } from 'zod';
import catalog from './themePresets.json';

export const colorSlots = ['dk1','lt1','dk2','lt2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'] as const;
export type ColorSlot = typeof colorSlots[number];
type FontGroup = Record<string,string>;
export const colorPresets: Record<string,Record<ColorSlot,string>> = catalog.colors;
export const fontPresets: Record<string,Record<'major'|'minor',FontGroup>> = catalog.fonts;
export const defaultTheme = { colors:'Office', fonts:'Office' };
const face = z.string().min(1).max(255).regex(/^[^\u0000-\u001F\uFFFE\uFFFF]+$/u);
export const fontRoles = ['majorAscii','minorAscii','majorEastAsia','minorEastAsia'] as const;
export const themeSchema = z.strictObject({
  colors:z.enum(Object.keys(colorPresets)), fonts:z.enum(Object.keys(fontPresets)),
  palette:z.partialRecord(z.enum(colorSlots),z.string().regex(/^#[0-9a-f]{6}$/i)).optional(),
  typefaces:z.partialRecord(z.enum(fontRoles),face).optional(),
});
export type Theme = z.infer<typeof themeSchema>;
export function palette(theme:Theme = defaultTheme) {
  return {...colorPresets[theme.colors],...theme.palette};
}
export function fontGroups(theme:Theme = defaultTheme) {
  const groups = structuredClone(fontPresets[theme.fonts]);
  for (const role of fontRoles) {
    const face = theme.typefaces?.[role];
    if (face) {
      const group = groups[role.startsWith('major')?'major':'minor'];
      if (role.endsWith('Ascii')) group.latin = face;
      else {group.Hans = face; if(group.ea) group.ea = face;}
    }
  }
  return groups;
}
export function themeFont(role:string,theme?:Theme) {
  const group=fontGroups(theme)[role.startsWith('major')?'major':'minor'];
  return role.endsWith('EastAsia') ? group.ea || group.Hans || group.latin : group.latin;
}
export function fontRole(value?:string) {
  return fontRoles.find(role=>value==='theme:'+role);
}
export const wordColor:Record<ColorSlot,string> = {dk1:'dark1',lt1:'light1',dk2:'dark2',lt2:'light2',accent1:'accent1',accent2:'accent2',accent3:'accent3',accent4:'accent4',accent5:'accent5',accent6:'accent6',hlink:'hyperlink',folHlink:'followedHyperlink'};
export function colorRole(value:string) {return colorSlots.find(slot=>value==='theme:'+slot);}
export const themeNames = { colors:Object.keys(colorPresets), fonts:Object.keys(fontPresets) };

export function themeTarget(rels?:Document) {
  const entries=Array.from(rels?.documentElement.getElementsByTagNameNS('*','Relationship')??[]);
  const found=entries.find(e=>e.getAttribute('Type')?.endsWith('/theme'));
  if (!found) return;
  const target=found.getAttribute('Target')??'';
  if (found.getAttribute('TargetMode')==='External'||!/^\/?[\w ./%-]+\.xml$/i.test(target)||target.split('/').includes('..')) throw new Error('Unsupported theme relationship target');
  return target.startsWith('/')?target.slice(1):'word/'+target.replace(/^\.\//,'');
}
