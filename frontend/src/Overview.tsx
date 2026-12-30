import { useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Film, LoaderCircle, Play } from 'lucide-react';
import { t } from './i18n';
import { datetime, needsAssignment, ongoing, stamp, statusLabel, type Video, type Evidence } from './model';
import { Events, type Actions } from './Records';

function Preview({ video, open }: { video: Video; open: ()=>void }) {
  const player=useRef<HTMLVideoElement>(null);
  const [started,setStarted]=useState(false);
  const [unavailable,setUnavailable]=useState(false);
  if (video.status!=='done' || unavailable) {
    return <button className="preview preview-state" onClick={open}>
      {ongoing(video) ? <><LoaderCircle className="spin"/>{Math.round(video.progress)}%</>
        : <><Film/>{t('查看影片')}</>}
    </button>;
  }
  return <div className="preview">
    <video ref={player} muted playsInline preload="metadata" controls={started}
      aria-label={t('骨架畫面')} src={`/media/${video.id}/skeleton`}
      onLoadedMetadata={e=>{e.currentTarget.currentTime=Math.min(.8,video.duration/4);}}
      onError={()=>setUnavailable(true)} onEnded={()=>setStarted(false)}/>
    {!started && <button className="preview-play" aria-label={t('播放骨架預覽')} onClick={()=>{
      const clip=player.current;
      if (!clip) return;
      clip.currentTime=0;
      setStarted(true);
      clip.play().catch(()=>setStarted(false));
    }}>
      <span><Play fill="currentColor"/>{t('播放預覽')}</span>
      <time>{stamp(video.duration)}</time>
    </button>}
  </div>;
}

type OverviewProps = {
  videos: Video[]; events: Evidence[]; actions: Actions;
  assign:(id:string)=>void; openPending:()=>void; openRecords:()=>void;
};

export function Overview({ videos, events, actions, assign, openPending, openRecords }: OverviewProps) {
  const [index,setIndex]=useState(0);
  const video=videos[index] ?? videos[0];
  const open=()=>actions.openVideo(video.id);
  const unassigned=needsAssignment(video);
  const related=events.filter(e=>e.video_id===video.id);
  const pending=events.filter(e=>e.review==='pending');
  const running=ongoing(video);
  const done=video.status==='done';

  return <>
    <section className="spotlight">
      <div className="clip">
        <Preview key={video.id} video={video} open={open}/>
        <div className="clip-caption">
          <span title={video.filename}>{video.filename}</span>
          {videos.length>1 && <>
            <button className="icon" aria-label={t('上一支影片')} disabled={!index} onClick={()=>setIndex(index-1)}><ChevronLeft/></button>
            <small>{index+1} / {videos.length}</small>
            <button className="icon" aria-label={t('下一支影片')} disabled={index>=videos.length-1} onClick={()=>setIndex(index+1)}><ChevronRight/></button>
          </>}
        </div>
      </div>
      <div className="clip-copy">
        <small>{index===0 ? t('最新影片') : t('影片')} · {datetime(video.recorded_at)}</small>
        <h2>{done ? t('影片分析完成') : t(statusLabel[video.status])}</h2>
        <p>{unassigned ? t('找到 {0} 個追蹤代號。請勾選屬於同一位照護對象的代號，將相關事件加入照護紀錄。',video.details.tracks?.length)
          : running ? t('分析會在背景繼續，您可以先瀏覽其他紀錄。')
          : !done ? t('開啟影片查看原因，或重新分析。')
          : related.length ? t('這段影片有 {0} 筆事件。點選時間軸上的片段，就能回看當時的畫面。',related.length)
          : t('這段影片沒有可加入照護紀錄的事件。您可以回看影片確認。')}</p>
        <button className="primary" onClick={unassigned ? ()=>assign(video.id) : open}>
          {unassigned ? t('指定照護對象') : running ? t('查看進度') : done ? t('查看分析結果') : t('查看影片')}<ArrowRight/>
        </button>
      </div>
    </section>
    {!!events.length && <section className="overview-events">
      <div className="section-title">
        <h2>{pending.length ? t('待覆核') : t('近期事件')} <small>{pending.length || ''}</small></h2>
        <button className="plain-link" onClick={pending.length ? openPending : openRecords}>
          {pending.length ? t('查看全部待覆核事件') : t('照護紀錄')}<ArrowRight/>
        </button>
      </div>
      <Events events={(pending.length ? pending : events).slice(0,3)} actions={actions}/>
    </section>}
  </>;
}
