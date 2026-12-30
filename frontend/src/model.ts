import { getLanguage, t, type Language } from './i18n';

export type Resident = { id: string; name: string; bed: string; context: string; created_at: string };
export function residentInfo(r: Resident) {
  // Only the generated quick profile uses the matching prefix of its own ID.
  const quick = r.name === 'Demo-' + r.id.slice(0, 8);
  const title = quick ? t('快速分析') : r.name;
  const detail = quick ? new Date(r.created_at).toLocaleString(getLanguage(), {
    timeZone: 'Asia/Taipei', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
  }) : r.bed;
  return { title, detail, label: detail ? title + ' · ' + detail : title };
}
export type Evidence = { id: string; video_id: string; track_id: number; kind: string; start: number; end: number; score: number; review: string; note: string; filename?: string; recorded_at?: string; resident_name?: string; signals: Record<string, unknown> };
export type Video = { id: string; resident_id: string; filename: string; status: string; recorded_at: string; created_at: string; progress: number; stage: string; duration: number; error: string | null; selected_track: number | null; events?: Evidence[]; daily_enabled: number; details: { tracks?: { id: number; samples: number }[]; assigned_tracks?: number[]; elapsed_seconds?: number; device?: string; note?: string } };
export type Answer = { answers: Record<Language, string>; answer: string; mode: string; warning?: string; warning_source?: string; plan: { kind: string }; evidence: Evidence[]; comparison_evidence: Evidence[]; scope: { start?: string; end?: string } };
export const labels: Record<string, string> = { standing: '站立', sitting: '坐姿', lying: '躺臥', fall: '疑似跌倒', normal_lying: '坐姿轉躺臥', eating: '進食候選' };
export const statusLabel: Record<string, string> = { queued: '等待分析', processing: '分析中', done: '已完成', error: '分析失敗', interrupted: '已中斷' };
export const reviewLabel: Record<string, string> = { pending: '待覆核', confirmed: '已確認', rejected: '已排除' };
export const stamp = (n: number) => `${Math.floor(n / 60).toString().padStart(2, '0')}:${Math.floor(n % 60).toString().padStart(2, '0')}`;
export const datetime = (v: string) => new Date(v).toLocaleString(getLanguage(), { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
export const localNow = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set('Accept-Language', getLanguage());
  let response: Response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('無法連線到 CareTrace。請確認服務已啟動，再重試。');
    }
    throw error;
  }
  if (!response.ok) { const value = await response.json().catch(() => ({})); throw new Error(value.error_source || value.error || t("請求失敗 ({0})", response.status)); }
  return response.status === 204 ? undefined as T : response.json();
}
export const post = (value: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

export const ongoing = (v: Video) => ['queued', 'processing'].includes(v.status);
export const eventTime = (e: Evidence) => new Date(Date.parse(e.recorded_at!) + e.start * 1000).toISOString();
export type Page = 'overview' | 'workspace' | 'records' | 'library';
export type OpenVideo = (id: string, at?: number) => void;
export function tracksFor(v: Video) {
  return v.details.assigned_tracks ?? (v.selected_track != null ? [v.selected_track] : []);
}
export function needsAssignment(v: Video) {
  return v.status === 'done' && !!v.details.tracks?.length && !tracksFor(v).length;
}
