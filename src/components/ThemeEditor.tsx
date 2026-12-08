import {colorSlotLabel} from './themeContext';
import {useI18n} from '../i18n';
import {colorSlots, defaultTheme, fontRoles, palette, themeFont, themeNames, type Theme} from '../theme';
import {Field, Section, Select, TextInput} from './Fields';

const colorLabels:Record<string,string>={
  Grayscale:'灰度','Blue Warm':'蓝色暖调',Blue:'蓝色','Blue II':'蓝色 II','Blue Green':'蓝绿色',
  Green:'绿色','Green Yellow':'黄绿色',Yellow:'黄色','Yellow Orange':'黄橙色',Orange:'橙色',
  'Orange Red':'橙红色','Red Orange':'红橙色',Red:'红色','Red Violet':'紫红色',Violet:'紫罗兰色',
  'Violet II':'紫罗兰色 II',Median:'中性',Paper:'纸张',Marquee:'字幕',Slipstream:'气流',Aspect:'视点',
};
export function ThemeEditor({theme=defaultTheme,onChange}:{theme?:Theme;onChange:(theme:Theme)=>void}) {
  const {t,locale}=useI18n();
  const labels=[t('标题','Headings'),t('正文','Body'),t('中文标题','Chinese headings'),t('中文正文','Chinese body')];
  return <Section title={t('文档主题','Document theme')}><div className="field-grid">
    {(['colors','fonts'] as const).map(key=>{
      const label=key==='colors'?t('颜色方案','Color scheme'):t('字体方案','Font scheme');
      const custom=key==='colors'?'palette':'typefaces';
      return <Field key={key} label={label}><Select label={label} value={theme[custom]?'custom':theme[key]}
        options={[...themeNames[key].map(name=>[name,locale==='zh' && key==='colors' ? colorLabels[name]??name : name] as const),['custom',t('自定义','Custom')]]}
        onChange={name=>onChange(name==='custom'?{...theme,[custom]:{}}:{...theme,[key]:name,[custom]:undefined})}/></Field>;
    })}
    {theme.palette && colorSlots.map(slot=><Field key={slot} label={colorSlotLabel(slot,locale)}><input type="color" aria-label={colorSlotLabel(slot,locale)} value={palette(theme)[slot]} onChange={e=>onChange({...theme,palette:{...theme.palette,[slot]:e.target.value}})}/></Field>)}
    {theme.typefaces && fontRoles.slice(0,locale==='en'?2:4).map((role,index)=><Field key={role} label={labels[index]}><TextInput label={labels[index]} value={theme.typefaces?.[role]??themeFont(role,theme)} onChange={face=>onChange({...theme,typefaces:{...theme.typefaces,[role]:face}})}/></Field>)}
  </div></Section>;
}
