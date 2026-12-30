import { useRef, useState, type ReactNode } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, ChevronRight, FileVideo, FolderOpen, LoaderCircle, Play, Search, Trash2, X } from 'lucide-react';
import { getLanguage, systemMessage, t } from './i18n';
import { datetime, eventTime, labels, needsAssignment, ongoing, reviewLabel, stamp, statusLabel, type Answer, type Evidence, type OpenVideo, type Video } from './model';

export type Actions = { openVideo: OpenVideo; openReview: (e: Evidence) => void };
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><FolderOpen size={34} strokeWidth={1.3}/><h3>{title}</h3>{children}</div>;
}

export function DateRange({start,end,change}: {start:string; end:string; change:(from:string,to:string)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [from,setFrom]=useState(start);
  const [to,setTo]=useState(end);
  return <>
    <button className="plain-link dates" aria-haspopup="dialog" onClick={()=>{
      setFrom(start);setTo(end);dialog.current?.showModal();
    }}>
      <CalendarDays/>{start||end ? (start || t('最早紀錄'))+' – '+(end || t('最新紀錄')) : t('全部日期')}<ChevronDown/>
    </button>
    <dialog ref={dialog} className="date-range" aria-label={t('紀錄範圍')}>
      <form method="dialog" onSubmit={()=>change(from,to)}>
        <div className="dialog-head">
          <h2>{t('紀錄範圍')}</h2>
          <button className="icon" type="button" aria-label={t('關閉視窗')} onClick={()=>dialog.current?.close()}><X/></button>
        </div>
        <div className="fields">
          <label>{t('開始日期')}<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
          <label>{t('結束日期')}<input type="date" value={to} min={from || undefined} onChange={e=>setTo(e.target.value)}/></label>
        </div>
        <div className="section-title">
          <button className="plain-link" type="button" onClick={()=>{change('','');dialog.current?.close();}}>{t('清除日期')}</button>
          <button className="primary">{t('套用日期')}</button>
        </div>
      </form>
    </dialog>
  </>;
}

export function VideoList({ videos, openVideo, remove }: {
  videos: Video[]; openVideo: OpenVideo; remove?: (v:Video)=>void;
}) {
  if (!videos.length) return <Empty title={t('還沒有上傳影片')}>
    <p>{t('分析後，你可以在這裡回看影片與辨識結果。')}</p>
  </Empty>;
  return <div className="video-list">{videos.map(v=>{
    const unassigned = needsAssignment(v);
    return <div className="video-row" key={v.id}>
      <button className="video-entry" onClick={()=>openVideo(v.id)}>
        <FileVideo size={22}/>
        <span className="file-name"><strong>{v.filename}</strong>
          <small>{datetime(v.recorded_at)} · {v.daily_enabled ? t('姿態＋日常行為') : t('僅姿態')}</small>
        </span>
        <span className="duration">{v.duration ? stamp(v.duration) : '—'}</span>
        <span className={'status '+(unassigned ? 'pending' : v.status)}>
          {unassigned ? t('待指定追蹤') : t(statusLabel[v.status])}{ongoing(v) && ' '+Math.round(v.progress)+'%'}
        </span>
        <span className="row-link">{t('查看')} <ChevronRight size={15}/></span>
      </button>
      {remove && <button className="icon danger" disabled={ongoing(v)} aria-label={t('刪除 {0}',v.filename)} onClick={()=>remove(v)}><Trash2/></button>}
    </div>;
  })}</div>;
}

export function Events({ events, actions, active }: { events: Evidence[]; actions: Actions; active?: number }) {
  return <div className="events">{events.map((e,i)=><article key={e.id}
    className={'event-card '+(active !== undefined && e.start<=active && active<e.end ? 'playing' : '')}>
    <div className="event-actions">
      <button className="event-main" onClick={()=>actions.openVideo(e.video_id,e.start)} aria-label={t('回看證據 {0}', i+1)}>
        <span className={'event-symbol '+e.kind}><Play size={14}/></span>
        <span><strong>{t(labels[e.kind])}</strong> <span className="track-tag">T{e.track_id}</span>
          <small>{e.recorded_at && datetime(eventTime(e))+' · '}{stamp(e.start)}–{stamp(e.end)}</small>
          {e.note && <span className="note">{e.note}</span>}
        </span>
      </button>
      <button onClick={()=>actions.openReview(e)} className={'review-button '+e.review} aria-label={t('人工覆核')}>
        {t(reviewLabel[e.review])}<ChevronRight size={14}/>
      </button>
    </div>
  </article>)}</div>;
}

export function Journal({ events, actions, params, filter, setFilter, assign }: {
  events: Evidence[]; actions: Actions; params: URLSearchParams;
  filter:string; setFilter:(s:string)=>void; assign?:()=>void;
}) {
  const [searching,setSearching]=useState(false);
  const [search,setSearch]=useState('');
  const [chosen,select]=useState('');
  const matches=events.filter(e=>(!filter || e.review===filter) &&
    [labels[e.kind],t(labels[e.kind]),e.kind,e.filename,e.note].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const current=matches.find(e=>e.id===chosen) ?? matches[0];
  return <section className="journal">
    <div className="journal-tools">
      <h2>{t('事件明細')} {!!events.length && <small>{matches.length}</small>}</h2>
      <button className="icon" title={t('搜尋事件')} aria-label={t('搜尋事件')} aria-expanded={searching}
        onClick={()=>{setSearching(!searching);setSearch('');}}>{searching ? <X/> : <Search/>}</button>
      <select value={filter} aria-label={t('覆核狀態')} onChange={e=>setFilter(e.target.value)}>
        <option value="">{t('全部狀態')}</option>
        {Object.entries(reviewLabel).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
      </select>
      {params.get('resident_id') && <a className="plain-link" href={'/api/export?'+params} title={t('匯出所選住民與日期的全部事件')}><ArrowDownToLine/>{t('匯出 CSV')}</a>}
    </div>
    {searching && <label className="search"><Search/><input type="search" autoFocus aria-label={t('搜尋事件')} placeholder={t('搜尋行為、影片或備註…')}
      value={search} onChange={e=>setSearch(e.target.value)}/></label>}
    {current ? <div className="split-log">
      <div className="entry-index">{matches.map(e=><button key={e.id} className={e.id===current.id?'chosen':''} onClick={()=>select(e.id)}>
        <span><strong>{t(labels[e.kind])}</strong><small>{datetime(eventTime(e))} · T{e.track_id}</small></span>
        <span className={'status '+e.review}>{t(reviewLabel[e.review])}</span>
      </button>)}</div>
      <div className="entry-detail">
        <h2>{t(labels[current.kind])}</h2>
        <dl>{[
          [t('事件時間（台灣）'), datetime(eventTime(current))], [t('影片'), current.filename],
          [t('影片時間'), stamp(current.start)+'–'+stamp(current.end)+' · T'+current.track_id],
          [t('覆核狀態'), t(reviewLabel[current.review])], [t('備註'), current.note || t('無備註')]
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="button-row">
          <button className="primary" onClick={()=>actions.openVideo(current.video_id,current.start)}><Play/>{t('回看證據')}</button>
          <button className="secondary" onClick={()=>actions.openReview(current)}><Check/>{t('人工覆核')}</button>
        </div>
      </div>
    </div> : !events.length && assign ? <Empty title={t('影片尚未指定照護對象')}>
      <p>{t('對照影片勾選追蹤代號，就能在這裡查詢和覆核事件。')}</p>
      <button className="primary" onClick={assign}>{t('指定照護對象')}<ArrowRight/></button>
    </Empty> : <Empty title={t('這個範圍尚無照護紀錄')}>
      <p>{search || filter || params.get('start') || params.get('end') ? t('試著調整日期或篩選條件。') : t('上傳影片並完成追蹤對應後，證據會自動整理在這裡。')}</p>
    </Empty>}
  </section>;
}

export function Query({ question, answer, asking, setQuestion, ask, actions, clear }: {
  question:string; answer:Answer|null; asking:boolean; setQuestion:(q:string)=>void;
  ask:(q:string)=>void; actions:Actions; clear:()=>void;
}) {
  return <section className="query">
    <form className="question" onSubmit={e=>{e.preventDefault();ask(question);}}>
      <Search/><input aria-label={t('照護問題')} maxLength={1000} placeholder={t('例如：這週有疑似跌倒嗎？')}
        value={question} onChange={e=>setQuestion(e.target.value)}/>
      {(question || answer) && <button className="icon" type="button" disabled={asking} onClick={clear} aria-label={t('清除查詢')}><X/></button>}
      <button className="primary" aria-label={t('送出問題')} disabled={asking || !question.trim()}>{asking ? <LoaderCircle className="spin"/> : <ArrowRight/>}</button>
    </form>
    {asking ? <p role="status">{t('正在整理證據，首次載入模型可能較久…')}</p> :
    answer ? <div className="answer" aria-live="polite">
      <p>{answer.answers[getLanguage()] ?? answer.answer}</p>
      {answer.warning && <p className="warning">{systemMessage(answer.warning_source ?? answer.warning)}</p>}
      <small>{answer.scope.start || t('最早紀錄')} → {answer.scope.end || t('最新紀錄')}</small>
      <Events events={answer.evidence.slice(0,30)} actions={actions}/>
      {answer.evidence.length>30 && <p>{t('其餘證據可在「照護紀錄」的事件明細查看。')}</p>}
      {!!answer.comparison_evidence.length && <details><summary>{t('對照期間證據（')}{answer.comparison_evidence.length}{getLanguage()==='en'?')':'）'}</summary>
        <Events events={answer.comparison_evidence.slice(0,30)} actions={actions}/></details>}
    </div> : <div className="suggestions">{[t('有進食紀錄嗎？'),t('有疑似跌倒嗎？'),t('整理照護紀錄')].map(q=>
      <button key={q} className="plain-link" onClick={()=>ask(q)}>{q}<ArrowUpRight/></button>)}</div>}
    {answer && <p className="hint">{t('未找到紀錄不代表沒有發生。最終判斷由照護者保留。')}</p>}
  </section>;
}
