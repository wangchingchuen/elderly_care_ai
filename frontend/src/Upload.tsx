import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ArrowRight, FileVideo, LoaderCircle, Upload, UploadCloud } from 'lucide-react';
import { t } from './i18n';
import { localNow, residentInfo, type Resident } from './model';

export function useDropFile(receive: (file: File) => void) {
  const [drag, setDrag] = useState(false);
  return {
    'data-drag': drag,
    onDragOver(e: DragEvent) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setDrag(true);
    },
    onDragLeave(e: DragEvent) {
      if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDrag(false);
    },
    onDrop(e: DragEvent) {
      e.preventDefault();
      setDrag(false);
      if (e.dataTransfer.files[0]) receive(e.dataTransfer.files[0]);
    }
  };
}

export const videoTypes = '.mp4,.mov,.webm,.avi';

export function Welcome({ select }: { select: (file: File) => void }) {
  const browse = useRef<HTMLInputElement>(null);
  return <section className="welcome" {...useDropFile(select)}>
    <div className="welcome-copy">
      <h2>{t('分析照護影片')}</h2>
      <p>{t('拖放影片到這裡，辨識姿態與疑似跌倒片段。')}</p>
      <button className="primary" onClick={() => browse.current?.click()}>
        <Upload size={17}/>{t('選擇影片')}
      </button>
      <input hidden type="file" ref={browse} accept={videoTypes} onChange={e => {
        if (e.target.files?.[0]) select(e.target.files[0]);
        e.target.value = '';
      }}/>
      <small>{t("MP4 / MOV / WebM / AVI · 512 MB · 15 分鐘")}</small>
    </div>
  </section>;
}

type UploadProps = {
  initial: File | null; residents: Resident[]; resident: string; busy: boolean;
  submit: (body: FormData) => void;
};

export function UploadForm({ initial, residents, resident, busy, submit }: UploadProps) {
  const [file, setFile] = useState(initial);
  const [target, setTarget] = useState(resident);
  const [daily, setDaily] = useState(true);
  const drop = useDropFile(setFile);
  const invalid = !file ? '' : !/\.(mp4|mov|webm|avi)$/i.test(file.name) ? t('支援 MP4、MOV、WebM 與 AVI')
    : file.size === 0 ? t('影片是空檔案') : file.size >= 512 * 1024 * 1024 ? t('影片需小於 512 MB') : '';
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || invalid || busy) return;
    const data = new FormData(event.currentTarget);
    data.set('video', file);
    data.set('quick', String(!target));
    data.set('daily_enabled', String(daily));
    data.set('recorded_at', new Date(String(data.get('recorded_at'))).toISOString());
    submit(data);
  }
  return <form onSubmit={upload} className="upload-form">
    <label className="file-picker" {...drop}>
      {file ? <FileVideo size={31}/> : <UploadCloud size={31}/>}
      <strong>{file?.name || t('拖放影片或點此選檔')}</strong>
      <span>{file ? (file.size / 1048576).toFixed(1) + ' MB · ' + t('重新選擇') : t("MP4 / MOV / WebM / AVI · 512 MB · 15 分鐘")}</span>
      <input type="file" aria-label={t('選擇本機影片')} accept={videoTypes} disabled={busy}
        onChange={e => { if (e.target.files?.[0]) setFile(e.target.files[0]); }}/>
    </label>
    {invalid && <p className="error" role="alert">{invalid}</p>}
    <div className="fields">
      <label>{t('照護對象')}<select name="resident_id" value={target} onChange={e=>setTarget(e.target.value)}>
        <option value="">{t('快速分析')}</option>
        {residents.map(r=><option key={r.id} value={r.id}>{residentInfo(r).label}</option>)}
      </select></label>
      <label>{t("實際拍攝開始時間")}<input type="datetime-local" name="recorded_at" defaultValue={localNow()} required/></label>
    </div>
    <p className="hint">{target ? t('請確認這段影片屬於所選住民。多個追蹤對象需於分析完成後人工指定。')
      : t('影片和結果會另存為獨立紀錄，可在「影片與資料」刪除。')}</p>
    <fieldset>
      <legend>{t('分析模式')}</legend>
      <label className="choice"><input type="radio" name="mode" checked={!daily} onChange={()=>setDaily(false)}/>
        <span>{t('姿態與跌倒')}<small>{t('標記站立、坐姿、躺臥和疑似跌倒片段。')}</small></span>
      </label>
      <label className="choice"><input type="radio" name="mode" checked={daily} onChange={()=>setDaily(true)}/>
        <span>{t('姿態＋日常行為')}<small>{t('同時尋找可能的用餐片段，首次使用需下載模型。')}</small></span>
      </label>
    </fieldset>
    <button className="primary wide" disabled={busy || !file || !!invalid}>
      {busy ? <LoaderCircle className="spin"/> : <ArrowRight/>}{busy ? t('處理中…') : t('上傳並開始分析')}
    </button>
  </form>;
}
