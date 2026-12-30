import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowRight, BookOpen, Check, ChevronDown, CircleAlert, Film, Globe2, House,
  LoaderCircle, Plus, ScanLine, Trash2, Upload, UserRound, X
} from 'lucide-react';
import { changeLanguage, getLanguage, systemMessage, t } from './i18n';
import {
  api, datetime, eventTime, labels, needsAssignment, ongoing, post, residentInfo, reviewLabel, stamp, statusLabel,
  type Answer, type Evidence, type Page, type Resident, type Video
} from './model';
import { Welcome, UploadForm, useDropFile } from './Upload';
import { DateRange, Empty, Journal, Query, VideoList } from './Records';
import { Overview } from './Overview';
import { Player, Progress } from './Player';
import './style.css';
import { Home } from './Home';

const pages = {
  overview: { label: '照護總覽', icon: House },
  workspace: { label: '影片分析', icon: ScanLine },
  records: { label: '照護紀錄', icon: BookOpen },
  library: { label: '影片與資料', icon: Film }
};
type HistoryItem = {status:string;note:string;created_at:string};
type Modal = 'upload' | 'resident' | 'review' | null;

function App() {
  const [locale,setLocale]=useState(getLanguage);
  const [page,setPage]=useState<Page>('overview');
  const [home,setHome]=useState(window.location.pathname === '/');
  const [residents,setResidents]=useState<Resident[]>([]);
  const [resident,setResident]=useState('');
  const [videos,setVideos]=useState<Video[]>([]);
  const [events,setEvents]=useState<Evidence[]>([]);
  const [video,setVideo]=useState<Video|null>(null);
  const [playback,setPlayback]=useState({id:0,at:0,showTracks:false});
  const [start,setStart]=useState('');
  const [end,setEnd]=useState('');
  const [filter,setFilter]=useState('');
  const [question,setQuestion]=useState('');
  const [answer,setAnswer]=useState<Answer|null>(null);
  const [asking,setAsking]=useState(false);
  const [modal,setModal]=useState<Modal>(null);
  const [file,setFile]=useState<File|null>(null);
  const [review,setReview]=useState<Evidence|null>(null);
  const [history,setHistory]=useState<HistoryItem[]>([]);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [assigning,setAssigning]=useState(false);
  const [revision,refresh]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const request=useRef(0);
  const queryId=useRef(0);
  const selected=residents.find(r=>r.id===resident);
  const pending=events.filter(e=>e.review==='pending');
  const unassigned=videos.find(needsAssignment);
  const logStart=page==='records' ? start : '';
  const logEnd=page==='records' ? end : '';
  const running=videos.some(ongoing) || !!(video && ongoing(video));
  const processingId=video && ongoing(video) ? video.id : '';
  const params=new URLSearchParams({resident_id:resident,start,end,lang:locale});
  const fail=(e:unknown)=>setError(e instanceof Error ? e.message : String(e));
  const reload=()=>refresh(n=>n+1);
  const invalidate=()=>{ queryId.current++;setAnswer(null);setAsking(false); };
  const language=<button type="button" className="language-toggle" onClick={()=>{
    const next=locale==='en'?'zh-TW':'en';changeLanguage(next);setLocale(next);
  }} aria-label={locale==='en'?'切換為繁體中文':'Switch to English'} lang={locale==='en'?'zh-TW':'en'}>
    <Globe2/>{locale==='en'?'繁體中文':'English'}
  </button>;

  useEffect(()=>{
    api<Resident[]>('/api/residents').then(r=>{setResidents(r);setResident(r[0]?.id || '');}).catch(fail);
    const onBack=()=>setHome(window.location.pathname === '/');
    window.addEventListener('popstate',onBack);
    return ()=>window.removeEventListener('popstate',onBack);
  },[]);
  useEffect(()=>{
    if (!resident) return;
    let active=true;
    let timer:number;
    // Ignore obsolete responses when the user switches resident, video or date range.
    async function update() {
      try {
        const [list,log,detail]=await Promise.all([
          api<Video[]>('/api/videos?resident_id='+resident),
          api<Evidence[]>('/api/log?'+new URLSearchParams({resident_id:resident,start:logStart,end:logEnd})),
          processingId ? api<Video>('/api/videos/'+processingId) : null
        ]);
        if (!active) return;
        setVideos(list);
        setEvents(log.sort((a,b)=>eventTime(b).localeCompare(eventTime(a))));
        if(detail) setVideo(old=>old?.id===detail.id && ongoing(old) ? detail : old);
        if (list.some(ongoing) || (detail && ongoing(detail))) timer=window.setTimeout(update,1600);
      } catch(e) {
        if (!active) return;
        fail(e);
        if(running) timer=window.setTimeout(update,3500);
      }
    }
    update();
    return ()=>{active=false;clearTimeout(timer);};
  },[resident,logStart,logEnd,revision,processingId,running]);
  useEffect(()=>{
    if (!notice) return;
    const timer=setTimeout(()=>setNotice(''),3200);
    return ()=>clearTimeout(timer);
  },[notice]);
  useEffect(()=>{ if(modal) dialog.current?.showModal(); },[modal]);
  useEffect(()=>{
    if (!review) return;
    let active=true;
    api<HistoryItem[]>('/api/events/'+review.id+'/reviews').then(h=>{if(active)setHistory(h);}).catch(e=>{if(active)fail(e);});
    return ()=>{active=false;};
  },[review]);

  function navigate(next:Page) {
    request.current++;
    if (home) {
      window.history.pushState(null,'','/workspace');
      setHome(false);
    }
    setPage(next);setError('');setFilter('');
    window.scrollTo(0,0);
  }
  function switchTo(id:string) {
    if (resident===id) return;
    request.current++;
    setResident(id);setVideo(null);setVideos([]);setEvents([]);invalidate();
    setQuestion('');setStart('');setEnd('');setFilter('');setError('');
  }
  function show(which:Modal) {setError('');setModal(which);}
  function close() {show(null);setReview(null);setFile(null);}
  function showUpload(chosen:File|null=null) {setFile(chosen);show('upload');}
  const quickDrop=useDropFile(showUpload);

  async function openVideo(id:string,at=0,showTracks=false) {
    const token=++request.current;
    try {
      const next=await api<Video>('/api/videos/'+id);
      if (token!==request.current || next.resident_id!==resident) return;
      setVideo(next);setPlayback(p=>({id:p.id+1,at,showTracks}));navigate('workspace');
    } catch(e) { if(token===request.current) fail(e); }
  }
  const actions={openVideo,openReview:(e:Evidence)=>{setReview(e);setHistory([]);show('review');}};
  function openPending() {
    invalidate();setQuestion('');setStart('');setEnd('');
    navigate('records');setFilter('pending');
  }
  async function upload(data:FormData) {
    setBusy(true);setError('');
    try {
      const next=await api<Video>('/api/videos',{method:'POST',body:data});
      if (data.get('quick')==='true') {
        setResidents(await api<Resident[]>('/api/residents'));
      }
      switchTo(next.resident_id);
      setVideo(next);setPlayback(p=>({id:p.id+1,at:0,showTracks:false}));
      invalidate();close();navigate('workspace');reload();
    } catch(e) {fail(e);} finally {setBusy(false);}
  }
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);setError('');
    try {
      if (review) {
        await api('/api/events/'+review.id+'/reviews',post(body));
        if(video?.id===review.video_id) setVideo(await api<Video>('/api/videos/'+video.id));
        invalidate();reload();setNotice('覆核結果已儲存，修改紀錄已保留');
      } else {
        const r=await api<Resident>('/api/residents',post(body));
        setResidents(old=>[...old,r]);switchTo(r.id);setNotice('住民資料已建立');
      }
      close();
    } catch(e) {fail(e);} finally {setBusy(false);}
  }
  async function ask(q:string) {
    if (!resident || !q.trim() || asking) return;
    const token=++queryId.current;
    setQuestion(q);setAsking(true);setError('');
    try {
      const result=await api<Answer>('/api/query',post({resident_id:resident,question:q,start,end,previous_kind:answer?.plan.kind}));
      if(token===queryId.current) setAnswer(result);
    } catch(e) {if(token===queryId.current) fail(e);}
    finally {if(token===queryId.current) setAsking(false);}
  }
  async function changeVideo(command:'assign'|'retry',ids?:number[]) {
    if(!video) return;
    const base='/api/videos/'+video.id;
    setAssigning(true);setError('');
    try {
      await api(base+'/'+command,ids ? post({track_ids:ids}) : {method:'POST'});
      const updated=await api<Video>(base);
      setVideo(old=>old?.id===updated.id?updated:old);
      invalidate();reload();
    } catch(e) {fail(e);} finally {setAssigning(false);}
  }
  async function remove(v?:Video) {
    if(!confirm(v ? t('刪除「{0}」？原始影片、骨架證據、事件及相關查詢紀錄會一併移除。',v.filename) : t('刪除住民資料？需先刪除所有相關影片。'))) return;
    try {
      await api(v?'/api/videos/'+v.id:'/api/residents/'+resident,{method:'DELETE'});
      if(v) {
        if(video?.id===v.id)setVideo(null);
        invalidate();reload();setNotice('影片與相關紀錄已刪除');
      } else {
        const remaining=residents.filter(r=>r.id!==resident);
        setResidents(remaining);switchTo(remaining[0]?.id || '');
      }
    } catch(e) {fail(e);}
  }

  const feedback=error && <div className="alert error" role="alert"><CircleAlert/>{systemMessage(error)}
    <button className="icon" aria-label={t('關閉錯誤')} onClick={()=>setError('')}><X/></button></div>;
  const uploadForm=<UploadForm key={home?'quick':resident} initial={file} resident={home?'':resident} {...{residents,busy}} submit={upload}/>;
  const newVideo=<button className="primary" onClick={()=>showUpload()}><Upload/>{t('新增影片')}</button>;
  const landing=page==='overview' && !videos.length;
  return <div className="shell">
    {home ? <Home language={language} select={showUpload}/> : <>
    <aside className="sidebar">
      <a href="/" className="brand" aria-label={t('CareTrace 首頁')}><img src="/favicon.svg" alt=""/>CareTrace</a>
      <nav aria-label={t('工作空間')}>
        {(Object.keys(pages) as Page[]).map(id=>{
          const {icon:Icon,label}=pages[id];
          return <button key={id} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}>
            <Icon/>{t(label)}{id==='records' && !!pending.length && <span className="count">{pending.length}</span>}
          </button>;
        })}
      </nav>
      {!!residents.length && <><div className="resident-heading"><span>{t('照護對象')}</span>
        <button className="icon" aria-label={t('新增住民')} onClick={()=>show('resident')}><Plus/></button>
      </div>
      <div className="residents">
        {residents.map(r=>{
          const {title,detail}=residentInfo(r);
          return <button key={r.id} className={resident===r.id?'selected':''} onClick={()=>switchTo(r.id)}>
            <span className="initial" aria-hidden="true">{Array.from(title)[0]}</span>
            <span>{title}{detail && <small>{detail}</small>}</span>
          </button>;
        })}
      </div></>}
    </aside>
    <main>
      <header>
        <a href="/" className="mobile-brand" aria-label={t('CareTrace 首頁')}><img src="/favicon.svg" alt=""/>CareTrace</a>
        {!!residents.length && <div className="resident-control">
          <UserRound/><select aria-label={t('切換住民')} value={resident} onChange={e=>switchTo(e.target.value)}>
            <option disabled value="">{t('尚未選擇住民')}</option>
            {residents.map(r=><option value={r.id} key={r.id}>{residentInfo(r).label}</option>)}
          </select><ChevronDown size={14}/>
          <button className="icon" aria-label={t('建立其他住民')} onClick={()=>show('resident')}><Plus/></button>
        </div>}
        <div className="header-actions">{language}
          {!resident && <button className="secondary" onClick={()=>show('resident')}><Plus/>{t('建立住民')}</button>}
          {resident && !landing && (page!=='workspace' || video) && newVideo}
        </div>
      </header>
      <div className="content">
        <div className="page-heading">
          <h1>{t(pages[page].label)}</h1>
          {page==='overview' && !landing && <button className="plain-link" onClick={()=>navigate('library')}>{t('全部影片')}<ArrowRight/></button>}
          {page==='records' && resident && <DateRange start={start} end={end} change={(from,to)=>{
            invalidate();setStart(from);setEnd(to);
          }}/>}
          {page==='library' && !resident && newVideo}
          {landing && resident && newVideo}
        </div>
        {!modal && feedback}
        {notice && <div className="notice" role="status"><Check/>{t(notice)}</div>}
        {page==='overview' && (landing ? <Welcome select={showUpload}/> :
          <div {...quickDrop}><Overview key={videos[0].id} {...{videos,events,actions,openPending}}
            assign={id=>openVideo(id,0,true)} openRecords={()=>navigate('records')}/></div>)}
        {page==='workspace' && <>
          {!!videos.length && <div className="video-picker"><Film/>
            <select aria-label={t('選擇影片')} value={video?.id || ''} onChange={e=>{
              if (e.target.value) openVideo(e.target.value); else setVideo(null);
            }}>
              <option value="">{t('選擇一段影片')}</option>
              {videos.map(v=><option key={v.id} value={v.id}>{v.filename} · {t(statusLabel[v.status])}</option>)}
            </select></div>}
          {!video ? <div className="inline-upload">
            <div><h2>{t('上傳影片')}</h2><p>{t('分析完成後，點選時間軸就能回看相關片段。')}</p></div>
            {uploadForm}
          </div> : video.status==='done' ?
            <Player key={video.id+'-'+playback.id} video={video} at={playback.at} showTracks={playback.showTracks} actions={actions}
              assigning={assigning} assign={ids=>changeVideo('assign',ids)} openRecords={()=>navigate('records')}/> :
            <Progress video={video} retry={()=>changeVideo('retry')}/>}
        </>}
        {page==='records' && (resident ? <>
          <Query {...{question,answer,asking,setQuestion,ask,actions}} clear={()=>{invalidate();setQuestion('');}}/>
          <Journal key={resident} {...{events,actions,filter,setFilter,params}}
            assign={unassigned && !start && !end ? ()=>openVideo(unassigned.id,0,true) : undefined}/>
        </> : <Empty title={t('尚未選擇住民')}><p>{t('上傳影片並完成追蹤對應後，證據會自動整理在這裡。')}</p>{newVideo}</Empty>)}
        {page==='library' && <>
          <VideoList videos={videos} openVideo={openVideo} remove={remove}/>
          {selected && <section className="profile">
            <h2>{t('照護背景與日常習慣')}</h2>
            <p>{selected.context || t('尚未填寫照護背景。')}</p>
            <div className="section-title">
              <small>{t('影片歸屬由使用者指定，不使用人臉辨識。資料留在此電腦。')}</small>
              <button className="plain-link danger" onClick={()=>remove()}><Trash2/>{t('刪除住民')}</button>
            </div>
          </section>}
        </>}
      </div>
    </main></>}

    {modal && <dialog ref={dialog} aria-labelledby="modal-title" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
      <div className="dialog-head">
        <h2 id="modal-title">{review ? t('人工覆核證據') : modal==='resident' ? t('建立照護對象') : t('新增影片紀錄')}</h2>
        {language}
        <button className="icon" aria-label={t('關閉視窗')} disabled={busy} onClick={close}><X/></button>
      </div>
      {feedback}
      {modal==='upload' ? uploadForm : <form onSubmit={save}>
        {review ? <>
          <p>{t(labels[review.kind])} · T{review.track_id} · {stamp(review.start)}–{stamp(review.end)}</p>
          <label>{t('覆核結果')}<select name="status" defaultValue={review.review}>
            <option value="pending">{t('待覆核')}</option><option value="confirmed">{t('人工確認')}</option>
            <option value="rejected">{t('排除／誤判')}</option>
          </select></label>
          <label>{t('備註')}<textarea name="note" maxLength={2000} defaultValue={review.note} placeholder={t('描述您在證據中看到的情況…')}/></label>
          <small>{t('模型分數')} {review.score.toFixed(3)} {t('· 不是行為正確機率')}</small>
          <details><summary>{t('辨識線索與覆核歷程')}</summary>
            <pre>{JSON.stringify({...review.signals,...(typeof review.signals.warning==='string'?{warning:systemMessage(review.signals.warning)}:{})},null,2)}</pre>
            {history.map((h,i)=><p key={i}>{datetime(h.created_at)} · {t(reviewLabel[h.status])} · {h.note || t('無備註')}</p>)}
          </details>
        </> : <>
          <p>{t('建議使用代號，資料僅保存在本機。')}</p>
          <label>{t('住民代號或名稱')}<input name="name" required maxLength={80} placeholder={t('例如：住民 A')} autoFocus/></label>
          <label>{t('床位／房間')}<input name="bed" maxLength={40} placeholder={t('例如：A 區 17 床')}/></label>
          <label>{t('照護背景與日常習慣')}<textarea name="context" maxLength={2000} placeholder={t('例如：午餐約 12 點、午後習慣休息。作為查詢背景，不自動作出照護決策。')}/></label>
        </>}
        <button className="primary wide" disabled={busy}>{busy ? <LoaderCircle className="spin"/> : <Check/>}
          {review ? t('儲存覆核') : t('建立住民')}</button>
      </form>}
    </dialog>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App/>);
