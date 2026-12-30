import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CircleAlert, Eye, LoaderCircle, RotateCcw, ScanLine } from 'lucide-react';
import { t, systemMessage } from './i18n';
import { labels, needsAssignment, ongoing, stamp, tracksFor, type Video } from './model';
import { Empty, Events, type Actions } from './Records';

export function Progress({ video, retry }: { video:Video; retry:()=>void }) {
  const running=ongoing(video);
  return <div className="analysis-state" role="status">
    {running ? <LoaderCircle className="spin"/> : <CircleAlert/>}
    <h2>{video.stage==='載入預訓練模型' ? t('正在準備影片分析') : systemMessage(video.stage)}</h2>
    <p>{video.filename}</p>
    {running ? <>
      <progress max="100" value={video.progress}/><strong>{Math.round(video.progress)}%</strong>
      <p>{t('分析會在背景繼續，您可以先瀏覽其他紀錄。')}</p>
    </> : <>
      <p className="error">{systemMessage(video.error || '')}</p>
      <button className="secondary" onClick={retry}><RotateCcw/>{t("重新分析")}</button>
    </>}
  </div>;
}

type PlayerProps = {
  video: Video; at: number; showTracks: boolean; actions: Actions;
  assigning: boolean; assign: (ids:number[])=>void; openRecords:()=>void;
};
export function Player({ video, at, showTracks, actions, assigning, assign, openRecords }: PlayerProps) {
  const player = useRef<HTMLVideoElement>(null);
  // Keep the picker in place while the user selects several tracks.
  const [assignFirst]=useState(()=>showTracks || needsAssignment(video));
  const trackPicker = useRef<HTMLFieldSetElement>(null);
  useEffect(()=>{
    if (showTracks && trackPicker.current) {
      trackPicker.current.focus({preventScroll:true});
      trackPicker.current.scrollIntoView({block:'nearest'});
    }
  },[showTracks]);
  const [original, setOriginal]=useState(false);
  const [current, setCurrent]=useState(at);
  const [failure,setFailure]=useState<'original'|'skeleton'|null>(null);
  const seekTo=useRef(at);
  const tracks=video.details.tracks ?? [];
  const assigned=tracksFor(video);
  const {events, lanes}=useMemo(()=>{
    const ids=tracksFor(video);
    const events=(video.events ?? []).filter(e=>!ids.length || ids.includes(e.track_id));
    const lanes=new Map<string,typeof events>();
    for (const event of events) {
      const key=event.track_id+'-'+event.kind;
      if (!lanes.has(key)) lanes.set(key,[]);
      lanes.get(key)!.push(event);
    }
    return {events,lanes:Array.from(lanes.values())};
  },[video]);
  const percent=(s:number)=>Math.min(100,100*s/Math.max(.001,video.duration))+'%';
  function seek(time:number) {
    seekTo.current=time;
    if(player.current) player.current.currentTime=time;
    setCurrent(time);
  }
  const replay: Actions = {...actions,openVideo:(_,time=0)=>seek(time)};
  const picker=!!tracks.length && <fieldset ref={trackPicker} tabIndex={-1} className="assign" disabled={assigning}>
    <legend>{t('此住民對應的追蹤代號（可複選）')}</legend>
    <div className="track-options">{tracks.map(tr=><label key={tr.id}>
      <input type="checkbox" checked={assigned.includes(tr.id)} aria-label={'T'+tr.id}
        onChange={e=>assign(e.target.checked ? [...assigned,tr.id] : assigned.filter(i=>i!==tr.id))}/>
      T{tr.id} <small>{tr.samples} {t('個取樣')}</small>
    </label>)}</div>
    <p className="hint">{t('僅勾選同一位住民的追蹤代號。若追蹤中斷，可複選多段。')}</p>
    {!assigned.length ? <p className="warning">{t('指定照護對象後，這段影片的事件才會加入照護紀錄。')}</p>
      : <button className="plain-link" onClick={openRecords}>{t('查看照護紀錄')}<ArrowRight/></button>}
  </fieldset>;
  return <>
    <div className={assignFirst ? 'studio picking' : 'studio'}>
      <div className="monitor">
        <div className="player-tools">
          <span>{original ? t('原始影片') : t('骨架畫面')}</span>
          <button onClick={()=>{
            if (failure!=='skeleton') seekTo.current=player.current?.currentTime ?? current;
            setFailure(null);setOriginal(!original);
          }}>{original ? <ScanLine/> : <Eye/>}{original ? t('回到骨架') : t('查看原始影片')}</button>
        </div>
        <video key={original?'original':'skeleton'} ref={player} controls playsInline preload="metadata"
          src={`/media/${video.id}/${original ? 'original' : 'skeleton'}`}
          onLoadedMetadata={()=>seek(seekTo.current)}
          onTimeUpdate={e=>setCurrent(e.currentTarget.currentTime)} onError={()=>{
            setFailure(original?'original':'skeleton');
            if (original) setOriginal(false);
          }}/>
        {failure && <p role="alert" className="warning">{failure==='original'
          ? t('無法播放原片，已切回骨架畫面。建議使用 H.264 編碼的 MP4。')
          : t('無法播放骨架影片，請重新整理或查看原始影片。')}</p>}
        <div className="timeline">
          <div className="timeline-head"><strong>{t('行為時間軸')}</strong>
            <span>{stamp(current)} / {stamp(video.duration)}</span>
          </div>
          <div className="lanes">{lanes.map(lane=>{
            const {kind,track_id}=lane[0];
            const label=t(labels[kind])+' · T'+track_id;
            return <div className="timeline-row" key={track_id+'-'+kind}>
            <span>{label}</span>
            <div className="lane">
              {lane.map(e=>
                <button key={e.id} className={'segment '+kind}
                  style={{left:percent(e.start),width:percent(e.end-e.start)}}
                  title={label+' · '+e.start+'–'+e.end+'s'}
                  aria-label={label+' '+stamp(e.start)} onClick={()=>seek(e.start)}/>)}
              <i style={{left:percent(current)}}/>
            </div>
          </div>;
          })}</div>
          <input type="range" aria-label={t('影片時間')} min={0} max={video.duration} step={0.01}
            value={Math.min(video.duration,current)} onChange={e=>seek(Number(e.target.value))}/>
        </div>
      </div>
      <section className="inspector">
        {assignFirst && picker}
        <h2>{t('影片事件')} <small>{events.length}</small></h2>
        {!!events.length && <small>{t('點選色塊即可回看')}</small>}
        <div className="event-scroll">
          {events.length ? <Events events={events} actions={replay} active={current}/> :
            <Empty title={t('尚無足夠行為證據')}><p>{t('可查看骨架影片，確認畫面涵蓋與模型取樣狀況。')}</p></Empty>}
        </div>
      </section>
    </div>
    {!assignFirst && picker}
    <p className="hint">{t('取樣與追蹤可能漏失短暫或遮擋動作。模型分數並非行為正確機率。')}</p>
  </>;
}
