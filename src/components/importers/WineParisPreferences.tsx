import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';

const options = {
  "price": [
    "Entry-level",
    "Mid-range",
    "Premium",
    "Super Premium"
  ],
  "region": [
    "Alsace",
    "Beaujolais",
    "Bordeaux",
    "Bourgogne",
    "Bretagne",
    "Champagne",
    "Cognac",
    "Corse",
    "Jura",
    "Languedoc",
    "Loire",
    "Lorraine",
    "Normandy",
    "Provence",
    "Roussillon",
    "Savoie",
    "Sud Ouest",
    "Vallée du Rhône"
  ],
  "culture": [
    "Biodynamic agriculture",
    "Conventional agriculture",
    "Environnemental certification",
    "In biodynamic conversion",
    "In organic conversion",
    "Kosher wine",
    "Organic agriculture",
    "Plain or natural",
    "Sustainable agriculture",
    "Traditional method",
    "Vegan",
    "Without added sulphites"
  ],
  "product": [
    "Beer",
    "Cider",
    "Cocktails/RTD",
    "No ABV",
    "Other Alcoholic Beverages",
    "Sparkling wine",
    "Spirits",
    "Still wine - Dry white",
    "Still wine - Red",
    "Still wine - Rose",
    "Still wine - Sweet white"
  ]
};
const fr: Record<string,string> = {
  "Entry-level":"Entrée de gamme","Mid-range":"Milieu de gamme","Super Premium":"Super premium",
  "Biodynamic agriculture":"Biodynamie","Conventional agriculture":"Conventionnel","Environnemental certification":"Certification environnementale",
  "In biodynamic conversion":"Conversion biodynamique","In organic conversion":"Conversion bio","Kosher wine":"Casher","Organic agriculture":"Bio",
  "Plain or natural":"Nature","Sustainable agriculture":"Agriculture durable","Traditional method":"Méthode traditionnelle","Without added sulphites":"Sans sulfites ajoutés",
  "Beer":"Bière","Cider":"Cidre","Cocktails/RTD":"Cocktails et prêts à boire","No ABV":"Sans alcool","Other Alcoholic Beverages":"Autres boissons alcoolisées",
  "Sparkling wine":"Effervescent","Spirits":"Spiritueux","Still wine - Dry white":"Blanc sec","Still wine - Red":"Rouge","Still wine - Rose":"Rosé",
  "Still wine - Sweet white":"Blanc doux","Bottle":"Bouteille","Can":"Canette","Importer":"Importateur","Specialized distributor":"Distributeur spécialisé",
  "Specialized wholesaler / Wine trade":"Grossiste spécialisé / négoce","Normandy":"Normandie","Wine merchant":"Caviste"
};
const fields = ['region','price','product','culture'] as const;
const labels: Record<string,string[]> = {region:['Région recherchée','Region'],price:['Gamme de prix','Price range'],product:['Type de produit','Product'],culture:['Culture et labels','Farming and labels'],volume:['Volume déclaré (bouteilles)','Reported volume (bottles)'],packaging:['Conditionnement','Packaging'],activity:['Activité','Activity'],origins:['Autres origines','Other origins']};
export type Criteria = Partial<Record<typeof fields[number],string>>;
export function WineParisFilters({value,onChange,disabled}:{value:Criteria;onChange:(next:Criteria)=>void;disabled:boolean}) {
  const en = useTranslation().i18n.language.startsWith('en');
  return <fieldset disabled={disabled} className="mt-3 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
    <legend className="px-2 text-sm font-semibold">Wine Paris 2027</legend>
    {fields.map(key=><label key={key} className="min-w-0 text-sm font-medium">{labels[key][Number(en)]}
      <select className="mt-1 h-10 w-full rounded-lg border bg-background px-2 text-sm" value={value[key] || ''} onChange={e=>onChange({...value,[key]:e.target.value})}>
        <option value="">{en?'All':'Tous les choix'}</option>
        {options[key].map(v=><option key={v} value={v}>{en?v:fr[v]||v}</option>)}
      </select>
    </label>)}
    <div className="col-span-full flex flex-wrap justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{en?'One participant must match all criteria.':'Un même participant doit réunir tous les critères.'}</span>
      <button type="button" className="font-semibold text-primary underline" onClick={()=>onChange({})}>{en?'Clear preferences':'Effacer les critères'}</button>
    </div>
  </fieldset>;
}

export function WineParisPreferences({id}:{id:string}) {
  const en = useTranslation().i18n.language.startsWith('en');
  const [rows,setRows] = useState<Record<string,string>[]>([]);
  useEffect(()=>{
    let active=true;
    (async()=>{
      const {data,error}=await (supabase.rpc as any)('wp27_preferences',{_contact:id});
      if(active && !error && Array.isArray(data)) setRows(data);
    })().catch(()=>{if(active)setRows([])});
    return ()=>{active=false};
  },[id]);
  if(!rows.length) return null;
  return <section className="space-y-3 rounded-[22px] border bg-card p-5">
    <h3 className="font-display text-[22px] font-bold text-primary">Wine Paris 2027</h3>
    <p className="text-sm text-muted-foreground">{en?'Preferences declared by company representatives. The listed email may belong to another person.':'Préférences déclarées par les représentants de cette société. L’adresse de la fiche peut appartenir à un autre interlocuteur.'}</p>
    {rows.map((r,i)=><div key={i} className="space-y-2 border-t pt-3">
      {rows.length>1 && <strong>{en?'Preference set':'Profil de recherche'} {i+1}</strong>}
      <dl className="space-y-2">{[...fields,'origins','packaging','volume','activity'].filter(k=>r[k]).map(k=>
        <div key={k}><dt className="text-xs font-medium text-muted-foreground">{labels[k][Number(en)]}</dt>
        <dd className="break-words text-sm">{r[k].split(k==='region'?'/':'; ').map(v=>en?v:fr[v]||v).join(' · ')}</dd></div>)}</dl>
    </div>)}
  </section>;
}
