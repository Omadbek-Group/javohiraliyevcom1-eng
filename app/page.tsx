'use client';

import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import dynamic from 'next/dynamic';
import type {CommandResult} from './assistant';
import type {PlannerAssistantHandle} from './planner';
import {answerArea, answerAreaCost, createHouse, readAssistantCommand} from './assistant-commands';
import type {FurnitureStoreStart} from './furniture-store';
import {HomeDashboard} from './home-dashboard';
import {HomeSearch} from './home-search';
import homeHeader from './home-header.module.css';
import {AuthScreen,type UserProfile} from './auth-screen';
import {Brand} from './branding';
import {Startup,type StartupDestination} from './startup';
import {Crown} from 'lucide-react';
import sidebarStyles from './home-sidebar.module.css';
import {ArrowDownToLine, ArrowLeft, ArrowRight, Bell, Banknote, Bot, Box, Calculator, ChevronDown, ClipboardList, FolderOpen, House, Layers3, LogOut, Menu, ScanLine, Settings, ShieldCheck, Sparkles, X} from 'lucide-react';
import {Heart, ShoppingBag} from 'lucide-react';
import {api, fmt, id, json, type Entry, type RecordRow, type Save} from './shared';

function ToolLoading() {
  return <p className="panel" role="status">Bo‘lim yuklanmoqda…</p>;
}

const CameraTool = dynamic(() => import('./camera').then(module => module.CameraTool), {ssr: false, loading: ToolLoading});
const MeasurementTool = dynamic(() => import('./measurement-tool').then(module => module.MeasurementTool), {ssr: false, loading: ToolLoading});
const Planner = dynamic(() => import('./planner').then(module => module.Planner), {ssr: false, loading: ToolLoading});
const Assistant = dynamic(() => import('./assistant').then(module => module.Assistant), {
  ssr: false,
  loading: () => <p className="assistant-loading" role="status">AI Usta ochilmoqda…</p>,
});
const FurnitureStore = dynamic(() => import('./furniture-store').then(module => module.FurnitureStore), {ssr: false, loading: ToolLoading});
const Estimate = dynamic(() => import('./estimate').then(module => module.Estimate), {ssr: false, loading: ToolLoading});
const Payments = dynamic(() => import('./payments').then(module => module.Payments), {ssr: false, loading: ToolLoading});

const pages = [
  {name:'Bosh sahifa', icon:House, tone:'violet'},
  {name:'Uy maydonini o‘lchash', icon:ScanLine, tone:'blue', desc:'Surat yoki o‘lchamlardan maydon va perimetrni hisoblang.'},
  {name:'Kamera 2 — Sanash', icon:Layers3, tone:'green', desc:'Qurilish materiallarini aniqlang va dona hisobini yuriting.'},
  {name:'Uy dizayni', icon:Box, tone:'violet', desc:'Uyingiz rejasini 2D chizing va 3D ko‘rinishda tekshiring.'},
  {name:'Kalkulyator', icon:Calculator, tone:'amber', desc:'Material sarfi, ish haqi va yakuniy smetani hisoblang.'},
  {name:'Loyihalarim', icon:FolderOpen, tone:'violet'},
  {name:'Hisobotlar', icon:ClipboardList, tone:'blue'},
  {name:'Sozlamalar', icon:Settings, tone:'green'},
  {name:'AI Usta yordamchi',icon:Bot,tone:'violet',desc:'Qurilish bo‘yicha savol va hisoblar uchun yordamchi.'},
  {name:'Mebel do‘koni',icon:Box,tone:'amber'},
  {name:'Balans va pul yechish',icon:Banknote,tone:'green',desc:'Balansni kuzating, ish haqini ko‘ring va pul yechish arizasi yuboring.'},
];
const mobilePages = [[0, 'Bosh'], [1, 'Maydon'], [2, 'Sanoq'], [3, 'Dizayn'], [4, 'Smeta']] as const;
const homeMenu = [0, 1, 2, 3, 4, 9, 8, 7, 5, 6, 10];
const workspaceMenu = [0, 1, 2, 3, 4, 9, 5, 6, 8, 7, 10];
const compactHeaderQuery = '(max-width: 800px)';

function subscribeCompactHeader(notify: () => void) {
  const media = window.matchMedia(compactHeaderQuery);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

function isCompactHeader() {
  return window.matchMedia(compactHeaderQuery).matches;
}

function serverCompactHeader() {
  return false;
}

export default function Home() {
  const compactHeader = useSyncExternalStore(subscribeCompactHeader, isCompactHeader, serverCompactHeader);
  const [page, setPage] = useState(0);
  const [intro, setIntro] = useState(true);
  const [menu, setMenu] = useState(false);
  const [user, setUser] = useState('');
  const [profile,setProfile]=useState<UserProfile>();
  const [guest,setGuest]=useState(true);
  const [notifications,setNotifications]=useState(false);
  const [profileMenu,setProfileMenu]=useState(false);
  const [assistantMounted, setAssistantMounted] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [furnitureStart,setFurnitureStart]=useState<FurnitureStoreStart>();
  const [recordsLoading,setRecordsLoading]=useState(false);
  const [auth, setAuth] = useState<'login'|'reset'|null>(null);
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [notice, setNotice] = useState('');

  const [resetToken,setResetToken] = useState('');
  const [opened, setOpened] = useState<Entry>();
  const plannerActions = useRef<PlannerAssistantHandle>(null);
  const [selected, setSelected] = useState('');
  const active = records.find(row => row.data.id === selected);
  const reportRows = active ? [active] : records;

  useEffect(() => {
    if (page === 0 && menu && matchMedia('(max-width: 800px)').matches) {
      document.querySelector<HTMLButtonElement>('#workspace-menu [aria-current="page"]')?.focus();
    }
  }, [menu, page]);

  const signedIn = useCallback((account:UserProfile) => {
    setProfile(account);setUser(account.email||account.phone||String(account.id));
    setGuest(false);setAuth(null);setPage(0);
  }, []);

  const finishIntro = useCallback((destination: StartupDestination) => {
    if (destination.kind === 'home') signedIn(destination.account);
    else if (destination.kind === 'offline') {
      setGuest(true);
      setAuth(null);
      setPage(0);
    }
    else if (destination.kind === 'reset') {
      setResetToken(destination.token);
      setAuth('reset');
      history.replaceState(history.state, '', location.pathname + location.search);
    } else setAuth('login');
    setIntro(false);
  }, [signedIn]);

  useEffect(() => {
    if (!user) return;
    let current = true;
    setRecordsLoading(true);
    api<RecordRow[]>('projects').then(rows => {if (current) setRecords(rows);}).catch((error: Error) => {if (current) setNotice(error.message);}).finally(()=>{if(current)setRecordsLoading(false);});
    return () => {current = false;};
  }, [user]);

  function openAssistant() {
    setAssistantMounted(true);
    setAssistantOpen(true);
    setMenu(false);
    setNotifications(false);
    setProfileMenu(false);
  }

  function closeAssistant() {
    setAssistantOpen(false);
    requestAnimationFrame(() => document.getElementById('assistant-trigger')?.focus());
  }

  function go(index: number, entry?: Entry, storeStart?: FurnitureStoreStart) {
    if (index === 8) {
      openAssistant();
      return;
    }
    setAssistantOpen(false);
    if(guest&&[5,6,10].includes(index)){setAuth('login');return;}
    setOpened(entry);
    if(index===9)setFurnitureStart(storeStart);
    setPage(index);
    setMenu(false);
    setNotifications(false);
    setProfileMenu(false);
    setNotice('');
  }

  const save: Save = async (kind, title, rows, payload, entryId) => {
    if (!user) {
      setAuth('login');
      throw new Error('Loyihani saqlash uchun hisobga kiring va qayta saqlang.');
    }
    await api('projects', json('PUT', {id: entryId ?? id(), title, kind, rows, payload}));
    setRecords(await api<RecordRow[]>('projects'));
    setNotice('Loyiha saqlandi.');
  };

  function runAssistantCommand(text: string): CommandResult {
    const command = readAssistantCommand(text);
    if (!command) return null;

    switch (command.kind) {
      case 'open':
        go(command.page);
        return {message: `${pages[command.page].name} ochildi.`};
      case 'area':
        return {message: answerArea(command.width, command.depth)};
      case 'area-cost':
        return {message: answerAreaCost(command)};
      case 'estimate':
        return {message: 'Maydon smetasi uchun o‘lcham va narxni kiriting. Masalan, «Smeta 12 × 8 metr, birlik narxi 60 000 so‘m, ish haqi 200 000 so‘m».'};
      case 'clarify':
        return {message: command.message};
      case 'create': {
        const {width, depth, floors} = command;
        return {
          message: `${fmt(width)} × ${fmt(depth)} m, ${floors} qavatli zamonaviy uy uchun yangi qoralama ochilsinmi? Birinchi qavatda uchta xona yaratiladi.`,
          confirm: () => {
            const plan = createHouse(command);
            go(3, {id: id(), title: `${floors} qavatli zamonaviy uy`, kind: 'plan', rows: [], payload: {plan}});
            return 'Yangi qoralama uy muharririda ochildi.';
          },
        };
      }
      default: {
        const draftKey = plannerActions.current?.draftKey;
        if (!draftKey) return {message: 'O‘zgartirmoqchi bo‘lgan uy rejasini oching va buyruqni shu sahifada takrorlang.'};
        const action = command.kind === 'balcony' ? `${command.floor + 1}-qavatning old tomoniga balkon` : command.kind === 'window' ? 'old devorga katta deraza' : 'xonaga tanlangan mebel';
        return {
          message: `Joriy rejaga ${action} qo‘shilsinmi?`,
          confirm: () => {
            const planner = plannerActions.current;
            if (!planner || planner.draftKey !== draftKey) throw new Error('Reja almashgan. Buyruqni kerakli rejada takrorlang.');
            const message = planner.apply(command);
            closeAssistant();
            return message;
          },
        };
      }
    }
  }

  async function logout() {
    try {
      await api('logout', {method:'POST'});
      setUser('');
      setProfile(undefined);setGuest(true);
      setRecords([]);
      setSelected('');
      go(0);
    } catch (error) {setNotice((error as Error).message);}
  }

  async function remove(entryId: string) {
    if (!confirm('Loyihani o‘chirasizmi?')) return;
    try {
      await api('projects/' + entryId, {method:'DELETE'});
      setRecords(previous => previous.filter(row => row.data.id !== entryId));
      setNotice('Loyiha o‘chirildi.');
    } catch (error) {setNotice((error as Error).message);}
  }

  const openIndex = {measurement:1, materials:2, plan:3, estimate:4};
  if(intro)return <Startup onComplete={finishIntro}/>;
  if(!user&&(!guest||auth))return <AuthScreen onLogin={signedIn} resetToken={resetToken}
    initialMethod={auth==='reset'?'reset':'login'} onGuest={()=>{setGuest(true);setAuth(null);setPage(0);}}/>;
  const displayName=profile?.name||profile?.email?.split('@')[0]||profile?.phone||'Usta';
  const isHome=page===0;
  const showHeaderActions = !(isHome && compactHeader);
  const assistantInHeader = [1, 2, 3, 9].includes(page);
  const assistantTrigger = <button
    id="assistant-trigger"
    type="button"
    hidden={assistantOpen}
    className={'assistant-fab' + (assistantInHeader ? ' assistant-fab--header' : '')}
    aria-label="AI Usta yordamchini ochish"
    aria-haspopup="dialog"
    aria-expanded={assistantOpen}
    title="AI Usta"
    onClick={openAssistant}
  ><Bot size={23} aria-hidden="true"/></button>;
  const searchTools=pages.map(({name,desc},index)=>({name,index,desc:index===4?`${desc} Smeta va hisob-kitob`:desc}))
    .filter(({index})=>index!==0&&!(guest&&[5,6,10].includes(index)));
  const profilePanel=profileMenu&&<div className={'profile-popover '+(isHome?homeHeader.popoverAnchor:'')}><strong>{displayName}</strong><small>{profile?.email||profile?.phone}</small><button onClick={()=>go(7)}>Profil va sozlamalar</button><button onClick={()=>{setProfileMenu(false);void logout();}}><LogOut size={16}/> Chiqish</button></div>;
  const notificationPanel=notifications&&<div className={'notification-popover '+(isHome?homeHeader.popoverAnchor:'')}><h2>So‘nggi saqlangan ishlar</h2>{!records.length&&<p>Hozircha bildirishnomalar yo‘q.</p>}{records.slice(0,4).map(({data,updated})=><button key={data.id} onClick={()=>go(openIndex[data.kind],data)}><strong>{data.title}</strong><small>{new Date(updated).toLocaleString('uz-UZ')}</small></button>)}</div>;
  return <div className={page===0?'shell home-active':'shell'}>
    {menu && <button className="menu-backdrop" aria-label="Menyuni yopish" onClick={() => {
      setMenu(false);
      if (page === 0) document.getElementById('menu-toggle')?.focus();
    }}/>}
    <aside
      id="workspace-menu"
      className={`sidebar ${menu ? 'visible' : ''} ${page === 0 ? sidebarStyles.sidebar : ''}`}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setMenu(false);
          document.getElementById('menu-toggle')?.focus();
        }
      }}
    >
      <Brand/>
      <div className="nav-label">ISH MAYDONI</div>
      <nav aria-label="Asosiy menyu">
        {(page === 0 ? homeMenu : workspaceMenu).filter(index => index !== 8).map(index => {
          const {name, icon: Icon} = pages[index];
          return (
            <button
              hidden={guest && [5, 6, 10].includes(index)}
              key={name}
              onClick={() => go(index)}
              className={page === index ? 'nav active' : 'nav'}
              aria-current={page === index ? 'page' : undefined}
            >
              <Icon size={18} aria-hidden="true"/>{name}
            </button>
          );
        })}
      </nav>
      {page === 0 ? (
        <div className={sidebarStyles.premium}>
          <span className={sidebarStyles.crown}><Crown size={20} aria-hidden="true"/></span>
          <strong>USTA PRO Premium</strong>
          <p>Cheksiz loyihalar, AI va keng imkoniyatlar!</p>
          <small>Premium obunasi hali mavjud emas.</small>
        </div>
      ) : (
        <div className="sidebar-foot"><div className="dot"/><span>USTA PRO</span></div>
      )}
    </aside>
    <div className="main">
      <header className={'topbar '+(isHome?homeHeader.header:'')}>
        <button id="menu-toggle" className="icon-button mobile" aria-label={menu ? 'Menyuni yopish' : 'Menyuni ochish'} aria-expanded={menu} aria-controls="workspace-menu" onClick={() => setMenu(!menu)}>{menu ? <X size={22}/> : <Menu size={22}/>}</button>
        {!isHome && <button type="button" className="workspace-back" aria-label="Bosh sahifaga qaytish" title="Bosh sahifaga qaytish" onClick={() => {
          go(0);
          window.scrollTo(0, 0);
        }}><ArrowLeft size={19} aria-hidden="true"/><span>Orqaga</span></button>}
        <div className="header-brand"><Brand/></div>
        {isHome ? !compactHeader && <>
          <HomeSearch
            tools={searchTools}
            records={records}
            onTool={go}
            onRecord={entry=>go(openIndex[entry.kind],entry)}
            onFurniture={name=>go(9,undefined,{view:'search',name})}
            onFocusSearch={()=>{setNotifications(false);setProfileMenu(false);}}
          />
          <button type="button" className={homeHeader.action} aria-label="Mebel sevimlilari" title="Sevimlilar" onClick={()=>go(9,undefined,{view:'favorites'})}><Heart size={19} aria-hidden/></button>
          <button type="button" className={homeHeader.action} aria-label="Mebel savati" title="Savat" onClick={()=>go(9,undefined,{view:'chosen'})}><ShoppingBag size={19} aria-hidden/></button>
        </> : <div className="crumb"><span className="crumb-prefix">Ish maydoni /</span> <b>{pages[page].name}</b></div>}
        {assistantInHeader && assistantTrigger}
        {showHeaderActions && <>
          <button className={'notification-button '+(isHome?homeHeader.action:'')} aria-label="Bildirishnomalar" aria-expanded={notifications} onClick={()=>{setNotifications(!notifications);if(isHome)setProfileMenu(false);}}><Bell size={19}/></button>
          <button className="profile" aria-label="Profil menyusi" aria-expanded={profileMenu} onClick={() => {
            if(!user){setAuth('login');return;}
            if(isHome)setNotifications(false);
            setProfileMenu(!profileMenu);
          }}>
            <span className="avatar">{profile?.avatar?<img src={profile.avatar} alt="" referrerPolicy="no-referrer"/>:displayName[0].toUpperCase()}</span><span>{guest?'Kirish':displayName}</span><ChevronDown size={15}/>
          </button>
          {isHome&&<>{profilePanel}{notificationPanel}</>}
        </>}
      </header>
      {!isHome&&<>{profilePanel}{notificationPanel}</>}
      <main className="content">
      {notice && <div role="status" className="notice">{notice}<button aria-label="Yopish" onClick={() => setNotice('')}><X size={16}/></button></div>}
      {page === 0 ? <HomeDashboard name={displayName} records={records} loading={recordsLoading} navigate={go} tools={homeMenu.filter(index=>index !== 0 && (!guest || ![5,6,10].includes(index))).map(index=>({index,...pages[index]}))}/> : <>
        {page !== 1 && <div className="section-title page-title"><div><h1>{pages[page].name}</h1></div></div>}
        {page === 1 && <MeasurementTool key={opened?.id ?? 'measure'} initial={opened} signedIn={Boolean(user)} save={save}/>}
        {page === 2 && <CameraTool key={opened?.id ?? 'count'} mode="materials" initial={opened} save={save}/>}
        {page === 3 && <Planner key={(opened?.id??'plan')+user} initial={opened} save={save} owner={profile?String(profile.id):'offline'} assistantActions={plannerActions}/>}
        {page === 4 && <Estimate key={opened?.id ?? 'estimate'} initial={opened} save={save}/>}
        {page === 5 && <section className="panel">
          {!user && <button className="primary" onClick={() => setAuth('login')}>Hisobga kirish</button>}
          {recordsLoading&&<p role="status">Loyihalar yuklanmoqda…</p>}
          {user && !recordsLoading && !records.length && <p>Saqlangan loyihalar yo‘q.</p>}
          {records.map(({data,updated}) => <div className="record" key={data.id}><div><strong>{data.title}</strong><small>{new Date(updated).toLocaleString('uz-UZ')}</small></div><button onClick={() => go(openIndex[data.kind], data)}>Ochish</button><button onClick={() => {setSelected(data.id); go(6);}}>Hisobot</button><button onClick={() => remove(data.id)}>O‘chirish</button></div>)}
        </section>}
        {page === 6 && <section className="panel report">
          <div className="toolbar no-print"><select aria-label="Hisobot tanlash" value={selected} onChange={event => setSelected(event.target.value)}><option value="">Barcha hisobotlar</option>{records.map(({data}) => <option key={data.id} value={data.id}>{data.title}</option>)}</select><button disabled={!reportRows.length} onClick={() => {location.href = "/api/report.pdf" + (active ? "?project=" + active.data.id : "");}}><ArrowDownToLine size={17}/> PDF yuklash</button><button disabled={!reportRows.length} onClick={() => window.print()}>Chop etish</button></div>
          {!reportRows.length && <p>Hisobot uchun avval loyiha yoki hisobni saqlang.</p>}
          {reportRows.map(({data, updated}) => <article key={data.id}><h2>{data.title}</h2><p>{new Date(updated).toLocaleString('uz-UZ')}</p><table><tbody>{data.rows.map(([label,value], index) => <tr key={index}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody></table></article>)}
          {reportRows.length > 0 && <p>{fmt(reportRows.length)} ta saqlangan natija</p>}
        </section>}
        {page===9&&<FurnitureStore records={records} owner={profile?String(profile.id):'offline'} start={furnitureStart} onCreate={()=>go(3)} onPlace={entry=>{
          const owner=profile?String(profile.id):'offline';
          const draft=entry.id==='draft';
          const key='usta-planner-draft:'+owner+(draft?'':':'+entry.id);
          try{localStorage.setItem(key,JSON.stringify(entry.payload.plan));}catch{}
          go(3,draft?{...entry,id:'draft'}:entry);
        }}/>}
        {page === 10 && <Payments profile={profile as UserProfile}/>}
        {page === 7 && <section className="panel"><h2><ShieldCheck size={20}/> Hisob va sessiya</h2><p>{displayName}</p><p>{profile?.email||profile?.phone||'Oflayn rejim'}</p>{user ? <button onClick={logout}><LogOut size={16}/> Chiqish</button> : <button onClick={() => setAuth('login')}>Kirish</button>}</section>}
      </>}
      </main>
    </div>
    <nav className={`bottom-nav ${isHome ? homeHeader.navigation : ''}`} aria-label="Mobil navigatsiya">{mobilePages.map(([index, label]) => {
      const Icon = pages[index].icon;
      return <button type="button" key={index} aria-current={page === index ? 'page' : undefined} onClick={() => go(index)}><Icon size={19} aria-hidden="true"/>{label}</button>;
    })}</nav>
    {!assistantInHeader && assistantTrigger}
    {assistantMounted && <Assistant
      mode="dock"
      open={assistantOpen}
      accountId={profile ? String(profile.id) : undefined}
      onClose={closeAssistant}
      onMinimize={closeAssistant}
      onCommand={runAssistantCommand}
    />}
  </div>;
}
