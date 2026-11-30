'use client';
import featureStyles from './home-features.module.css';
import homeStyles from './home-dashboard.module.css';
import {useState} from 'react';
import {ArrowRight,Box,Calculator,FolderOpen,Layers3,Ruler,ScanLine,type LucideIcon} from 'lucide-react';
import {MobileHeroRobot} from './mobile-hero-robot';
import type {RecordRow} from './shared';
const features=[
 {title:'O‘lchash',text:'Xona, bino va maydonlarni aniq o‘lchang.',action:'O‘lchashni boshlash',icon:ScanLine,tone:'measure',art:'measure',page:1},
 {title:'Materiallarni sanash',text:'Kerakli qurilish materiallari miqdorini avtomatik aniqlang.',action:'Sanashni boshlash',icon:Layers3,tone:'count',art:'materials',page:2},
 {title:'Dizayn',text:'Uyingizni 2D/3D formatda loyihalang va jihozlang.',action:'Dizaynni boshlash',icon:Box,tone:'design',art:'design',page:3},
 {title:'Smeta (hisob-kitob)',text:'Qurilish xarajatlarini tez va aniq hisoblang.',action:'Hisob-kitobni boshlash',icon:Calculator,tone:'estimate',art:'estimate',page:4},
];

type ToolLink = {index: number; name: string; icon: LucideIcon};

export function HomeDashboard({name,records,loading,navigate,tools}:{name:string;records:RecordRow[];loading:boolean;navigate:(page:number)=>void;tools:ToolLink[]}){
 const [toolsExpanded, setToolsExpanded] = useState(false);
 const statistics=[
  {label:'Loyihalarim',mobileLabel:'Loyihalarim',kind:'plan',icon:FolderOpen,page:5},
  {label:'O‘lchovlar',mobileLabel:'O‘lchov',kind:'measurement',icon:Ruler,page:1},
  {label:'Material sanash',mobileLabel:'Sanoq',kind:'materials',icon:Layers3,page:2},
  {label:'Smetalar',mobileLabel:'Smeta',kind:'estimate',icon:Calculator,page:4},
 ];
 return <div className="home-dashboard">
  <section className={`home-hero ${homeStyles.hero}`} aria-labelledby="hero-greeting">
   <div className={homeStyles.heroCopy}>
    <p className={homeStyles.salutation}><span aria-hidden>👋</span> Assalomu alaykum,</p>
    <h1 id="hero-greeting">{name}!</h1>
    <p>Qurilish, dizayn, hisob-kitob va materiallarni sanash — barchasi bir platformada!</p>
   </div>
   <div className={homeStyles.heroVisual}>
    <img className={`home-hero-house ${homeStyles.house}`} src="/homepage/villa.webp" width={1672} height={941} alt="Yoritilgan zamonaviy ikki qavatli uy" fetchPriority="high" draggable={false} onError={event=>{event.currentTarget.hidden=true;}}/>
    <div className={homeStyles.light} aria-hidden/>
    <div className={homeStyles.robot}>
     <img className="home-hero-robot" src="/homepage/robot.webp" width={549} height={1000} alt="USTA PRO quruvchi roboti" draggable={false}/>
     <span className={homeStyles.blink} aria-hidden/>
     <span className={`${homeStyles.blink} ${homeStyles.rightEye}`} aria-hidden/>
    </div>
    <div className={homeStyles.mobileRobot}><MobileHeroRobot/></div>
   </div>
  </section>
  <div className={`home-statistics ${homeStyles.shortcuts}`}>
   {statistics.map(({label,mobileLabel,kind,icon:Icon,page},index)=>(
    <button type="button" key={kind} className={`home-stat home-stat-${index}`} onClick={()=>navigate(page)}>
     <Icon size={21} aria-hidden/>
     {loading ? <span className={`home-skeleton ${homeStyles.statCount}`} aria-hidden/> : <strong className={homeStyles.statCount}>{records.filter(row=>row.data.kind===kind).length}</strong>}
     <span className={homeStyles.desktopStatLabel}>{label}</span>
     <span className={homeStyles.mobileStatLabel}>{mobileLabel}</span>
    </button>
   ))}
  </div>
  <section aria-labelledby="home-features-title">
   <div className={`home-section-heading ${homeStyles.sectionHeading}`}>
    <h2 id="home-features-title">Asosiy imkoniyatlar</h2>
    <button type="button" aria-expanded={toolsExpanded} aria-controls="home-tools" onClick={()=>setToolsExpanded(!toolsExpanded)}>
     {toolsExpanded ? 'Yig‘ish' : 'Barchasini ko‘rish'} <ArrowRight size={15} aria-hidden/>
    </button>
   </div>
   <nav id="home-tools" className={homeStyles.tools} aria-label="Barcha imkoniyatlar" hidden={!toolsExpanded}>
    {tools.map(({index,name:label,icon:Icon})=><button key={index} type="button" onClick={()=>navigate(index)}><Icon size={18} aria-hidden/>{label}</button>)}
   </nav>
   <div className={featureStyles.grid}>
    {features.map(({title,text,action,icon:Icon,tone,art,page})=>(
     <button type="button" key={page} className={`home-feature ${featureStyles.card} ${featureStyles[tone]}`} onClick={()=>navigate(page)} aria-label={action} aria-describedby={`feature-description-${page}`}>
      <span className={featureStyles.copy}>
       <span className={featureStyles.icon} aria-hidden><Icon size={20}/></span>
       <strong className={featureStyles.title}>{title}</strong>
       <span id={`feature-description-${page}`} className={featureStyles.description}>{text}</span>
       <span className={featureStyles.action}>{action}<ArrowRight size={15} aria-hidden/></span>
      </span>
      <span className={featureStyles.art} aria-hidden><img src={`/feature-cards/${art}.webp`} width={1672} height={941} alt="" loading="lazy" decoding="async" draggable={false}/></span>
     </button>
    ))}
   </div>
  </section>
 </div>;
}
