import { useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Menu, Plus, X } from 'lucide-react';
import { t } from './i18n';
import { useDropFile, videoTypes } from './Upload';
import './home.css';

function Wordmark() {
  return <a className="wordmark" href="#top" aria-label={t('CareTrace 首頁')}>
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M19 34C6 33 1 26 2 13c12 1 18 6 17 21Z" fill="#72a183"/>
      <path d="M21 34C35 33 39 24 38 11 26 12 20 21 21 34Z" fill="currentColor"/>
      <path d="M19 19C13 13 14 6 20 1c6 6 6 12-1 18Z" fill="#daa35e"/>
    </svg>CareTrace
  </a>;
}

function Scenarios() {
  const [active, setActive] = useState(0);
  const situations = [
    [t('用餐'), t('今天有進食紀錄嗎？'), t('選擇「姿態＋日常行為」，就能從手部動作和餐具等線索，找出可能的用餐片段。照護人員可以直接回看，確認當時的情況。')],
    [t('日常活動'), t('長輩什麼時候站起來？'), t('在時間軸上選取站立紀錄，就能回到那一刻。往前播放幾秒，還能看見長輩從哪裡起身、身旁有誰陪伴。')],
    [t('疑似跌倒'), t('當時發生了什麼事？'), t('從標記為疑似跌倒的片段開始，回看前後的姿勢變化。確認後，將判斷與備註留在照護紀錄，方便下一班接手。')]
  ];
  return <section id="care" className="home-section home-care">
    <img src="/afternoon.webp" loading="lazy" width="1254" height="1254" alt={t('照護人員在一旁陪伴閱讀的長輩')}/>
    <div>
      <div className="care-topics" role="group" aria-label={t('照護情境')}>
        {situations.map(([name], i) => <button key={i} aria-pressed={active === i}
          onClick={() => setActive(i)}>{name}</button>)}
      </div>
      <div aria-live="polite">
        <h2>{situations[active][1]}</h2>
        <p>{situations[active][2]}</p>
      </div>
      <a className="home-link" href="#how">{t('了解使用流程')}<ArrowDown/></a>
    </div>
  </section>;
}

type HomeProps = { language: ReactNode; select: (file: File) => void };

export function Home({language, select}: HomeProps) {
  const [menu, setMenu] = useState(false);
  const browse = useRef<HTMLInputElement>(null);
  const drop = useDropFile(select);
  const pick = () => browse.current?.click();
  const steps = [
    [t('選擇一段影片'), t('填入拍攝時間，選擇快速分析，或將影片加入住民的照護紀錄。')],
    [t('確認照護對象'), t('畫面中有多人時，對照影片勾選長輩的追蹤代號。')],
    [t('提問與回看'), t('輸入想查的問題，點選結果跳到對應畫面，留下覆核紀錄。')]
  ];
  const questions = [
    [t('需要先建立住民資料嗎？'), t('可以直接上傳影片，使用「快速分析」。這段影片會獨立儲存，日後可以從工作區的「影片與資料」刪除。')],
    [t('可以上傳哪些影片？'), t('支援 MP4、MOV、WebM 和 AVI。單支影片需小於 512 MB，長度最多 15 分鐘。')],
    [t('可以用影片確認跌倒或進食量嗎？'), t('系統會標出需要回看的片段，可能漏掉短暫或被遮擋的動作。跌倒需由照護人員確認，進食片段也無法判斷實際攝取量。')],
    [t('影片和紀錄會存在哪裡？'), t('原始影片與分析結果保存在執行 CareTrace 的電腦。回看時預設顯示骨架，需要確認細節時才切換到原始影片。')]
  ];
  return <div className="home" id="top">
    <nav className="masthead" aria-label={t('主選單')} onKeyDown={e=>{if(e.key==='Escape') setMenu(false);}}>
      <Wordmark/>
      <div className="home-nav" id="home-nav" data-open={menu} onClick={()=>setMenu(false)}>
        <a href="#care">{t('照護情境')}</a>
        <a href="#how">{t('使用流程')}</a>
        <a href="#faq">{t('常見問題')}</a>
      </div>
      <div className="home-actions">
        {language}
        <a className="home-enter" href="/workspace">{t('進入工作區')}<ArrowUpRight/></a>
        <button className="menu-toggle" onClick={()=>setMenu(!menu)} aria-controls="home-nav"
          aria-expanded={menu} aria-label={t('主選單')}>{menu ? <X/> : <Menu/>}</button>
      </div>
    </nav>
    <main>
      <section className="home-hero" {...drop}>
        <img src="/breakfast.webp" width="1817" height="866" alt="" fetchPriority="high"/>
        <div className="hero-copy">
          <h1>{t('照護影片，')}<br/>{t('也能用問的。')}</h1>
          <p>{t('想知道長輩今天有沒有用餐？')}<br/>{t('問問 CareTrace，直接回看相關的影片片段。')}</p>
          <div className="hero-links">
            <button className="home-upload" onClick={pick}>{t('上傳影片')}<ArrowRight/></button>
            <a className="home-link" href="#care">{t('探索照護情境')}<ArrowDown/></a>
          </div>
        </div>
        {drop['data-drag'] && <div className="home-drop">{t('放開以上傳影片')}</div>}
      </section>
      <Scenarios/>
      <section id="how" className="home-section home-how">
        <div>
          <h2>{t('使用流程')}</h2>
          <button className="home-upload" onClick={pick}>{t('選擇影片')}<ArrowRight/></button>
        </div>
        <ol>{steps.map(([title, text], i)=><li key={i}>
          <span aria-hidden="true">0{i+1}</span>
          <div><h3>{title}</h3><p>{text}</p></div>
        </li>)}</ol>
      </section>
      <section id="faq" className="home-section home-faq">
        <h2>{t('常見問題')}</h2>
        <div>{questions.map(([title, text], i)=><details key={i}>
          <summary>{title}<Plus/></summary><p>{text}</p>
        </details>)}</div>
      </section>
    </main>
    <footer><Wordmark/><a className="home-link" href="#top">{t('回到頂端')}<ArrowUp/></a></footer>
    <input hidden type="file" ref={browse} accept={videoTypes} onChange={e=>{
      if(e.target.files?.[0]) select(e.target.files[0]);
      e.target.value='';
    }}/>
  </div>;
}
