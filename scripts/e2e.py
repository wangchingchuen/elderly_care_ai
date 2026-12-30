"""Browser acceptance against REAL YOLO/OmDet and local LLM. Requires local sample video."""
import argparse
import re
import json
import os
import subprocess
import sys
import time
import uuid
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--language', choices=['zh-TW', 'en'], default='zh-TW')
LANG = parser.parse_args().language
CATALOG = json.loads((ROOT/'caretrace/locales/en.json').read_text(encoding='utf-8'))
def ui(text):
    return CATALOG.get(text, text) if LANG == 'en' else text


def check_english(page):
    if LANG != 'en':
        return
    # Test fixtures use English user content. The language switch intentionally uses Chinese.
    text = page.locator('body').inner_text().replace('繁體中文', '')
    assert not re.search(r'[\u3400-\u9fff]', text), text
    for element in page.locator('[placeholder], [aria-label], [title]').all():
        if 'language-toggle' in (element.get_attribute('class') or ''):
            continue
        for attribute in ['placeholder', 'aria-label', 'title']:
            value = element.get_attribute(attribute) or ''
            assert not re.search(r'[\u3400-\u9fff]', value), value


def toggle_twice(page, scope=None):
    scope = scope or page
    button = scope.locator('button.language-toggle')
    button.click()
    expect(page.locator('html')).to_have_attribute('lang', 'zh-TW' if LANG == 'en' else 'en')
    button.click()
    expect(page.locator('html')).to_have_attribute('lang', LANG)

OUT = ROOT/'artifacts'/('e2e-'+uuid.uuid4().hex[:8])
OUT.mkdir(parents=True)
env = {**os.environ, 'CARETRACE_DATA_DIR': str(OUT/'data'), 'CARETRACE_PORT': '5057', 'PYTHONUTF8': '1'}
url = 'http://127.0.0.1:5057'
report = {'language': LANG, 'checks': [], 'errors': []}
log = (OUT/'server.log').open('w', encoding='utf-8')

def start_server():
    proc = subprocess.Popen([sys.executable, '-u', '-m', 'caretrace.app'], cwd=ROOT, env=env, stdout=log, stderr=log)
    for _ in range(100):
        try:
            if urlopen(url+'/api/health', timeout=1).status == 200: return proc
        except Exception:
            if proc.poll() is not None: raise RuntimeError('Server failed; see '+str(OUT/'server.log'))
            time.sleep(.2)
    proc.terminate()
    raise TimeoutError('Server startup timeout')

proc = start_server()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1440, 'height': 1000}, device_scale_factor=1)
        page.on('pageerror', lambda error: report['errors'].append(str(error)))
        page.goto(url)
        if LANG == 'en':
            page.get_by_role('button', name='Switch to English').click()
        expect(page.locator('html')).to_have_attribute('lang', LANG)
        expect(page.get_by_role('button', name=ui('上傳影片'), exact=True)).to_be_visible()
        check_english(page)
        page.screenshot(path=str(OUT/'00-home.png'))
        page.get_by_role('link', name=ui('進入工作區')).click()
        expect(page.get_by_role('heading', name=ui('照護總覽'))).to_be_visible()
        page.screenshot(path=str(OUT/'01-empty.png'), full_page=True)
        page.get_by_role('button', name=ui('建立住民'), exact=True).click()
        page.get_by_label(ui('住民代號或名稱')).fill('Demo resident A')
        page.get_by_label(ui('床位／房間')).fill('Ward A, bed 17')
        page.get_by_label(ui('照護背景與日常習慣')).fill('Anonymous test resident. Lunch at noon.')
        check_english(page)
        toggle_twice(page, page.get_by_role('dialog'))
        expect(page.get_by_label(ui('住民代號或名稱'))).to_have_value('Demo resident A')
        expect(page.get_by_label(ui('床位／房間'))).to_have_value('Ward A, bed 17')
        report['checks'].append('switching languages preserves unsaved resident form')
        page.get_by_role('button', name=ui('建立住民'), exact=True).last.click()
        expect(page.get_by_role('dialog')).not_to_be_visible()
        report['checks'].append('resident creation')
        page.get_by_role('button', name=ui('新增影片'), exact=True).click()
        chosen_file = page.get_by_role('dialog').locator('input[type=file]')
        chosen_file.set_input_files(str(ROOT/'test_videos/fall_event.mp4'))
        page.get_by_label(ui('實際拍攝開始時間')).fill('2026-09-28T10:00')
        check_english(page)
        toggle_twice(page, page.get_by_role('dialog'))
        assert chosen_file.evaluate('(el) => el.files[0].name') == 'fall_event.mp4'
        expect(page.get_by_label(ui('實際拍攝開始時間'))).to_have_value('2026-09-28T10:00')
        page.get_by_role('button', name=ui('上傳並開始分析')).click()
        expect(page.get_by_role('dialog')).not_to_be_visible(timeout=60000)
        page.locator('video').or_(page.get_by_role('heading', name=ui('分析失敗'), exact=True)).wait_for(timeout=600000)
        if not page.locator('video').count():
            raise RuntimeError('Video analysis failed: '+page.locator('.analysis-state').inner_text())
        page.locator('video').evaluate('(v) => new Promise((resolve, reject) => { if(v.readyState >= 1) return resolve(true); v.addEventListener("loadedmetadata", () => resolve(true), {once:true}); v.addEventListener("error", reject, {once:true}); })')
        details = page.request.get(url+'/api/videos').json()[0]
        vid = details['id']
        details = page.request.get(url+f'/api/videos/{vid}').json()
        report['video'] = {k:v for k,v in details.items() if k in ('status','duration','details','selected_track','events')}
        assert details['status'] == 'done'
        tracks = [t['id'] for t in details['details']['tracks']]
        def toggle_track(track_id, checked):
            box = page.get_by_role('checkbox', name=f'T{track_id}', exact=True)
            with page.expect_response('**/assign'):
                box.set_checked(checked)
            expect(box).to_be_enabled()
            expect(box).to_be_checked(checked=checked)
        if details['selected_track'] is None and tracks:
            toggle_track(tracks[0], True)
        if len(tracks) > 1:
            toggle_track(tracks[1], True)
            assigned = page.request.get(url+f'/api/videos/{vid}').json()['details']['assigned_tracks']
            assert sorted(assigned) == sorted(tracks[:2])
            toggle_track(tracks[1], False)
            report['checks'].append('manual multi-track assignment UI')
        report['checks'].append('real upload, progress, YOLO + OmDet analysis, playable skeleton')
        for bar in page.locator('.segment').all():
            start, end = map(float, bar.get_attribute('title').split(' · ')[-1].rstrip('s').split('–'))
            left_pct, width_pct = bar.evaluate('(el) => [parseFloat(el.style.left), parseFloat(el.style.width)]')
            assert abs(left_pct - 100 * start / details['duration']) < .01
            assert abs(width_pct - 100 * (end-start) / details['duration']) < .01
        report['checks'].append('timeline position and length match source time')
        if page.locator('.segment.fall').count():
            target = [e for e in details['events'] if e['kind']=='fall' and e['track_id']==details['details']['tracks'][0]['id']][-1]['start']
            page.locator('.segment.fall').last.click()
            assert abs(page.locator('video').evaluate('(v) => v.currentTime')-target) < .3
            report['checks'].append('timeline seeks to actual evidence timestamp')
        page.screenshot(path=str(OUT/'02-workspace.png'), full_page=True)
        check_english(page)
        expect(page.get_by_label(ui('照護問題'))).to_have_count(0)
        expect(page.get_by_role('button', name=ui('全部日期'))).to_have_count(0)
        playback = page.locator('video').evaluate('(v) => v.currentTime')
        source = page.locator('video').get_attribute('src')
        toggle_twice(page)
        assert page.locator('video').get_attribute('src') == source
        assert abs(page.locator('video').evaluate('(v) => v.currentTime')-playback) < .1
        report['checks'].append('switching languages preserves playback in Video analysis')
        page.get_by_role('navigation').get_by_role('button', name=ui('照護紀錄')).click()
        expect(page.get_by_role('heading', name=ui('照護紀錄'), exact=True)).to_be_visible()
        expect(page.get_by_label(ui('照護問題'))).to_have_count(1)
        expect(page.get_by_role('button', name=ui('全部日期'))).to_be_visible()
        report['checks'].append('only Care records displays the question field and date filter')
        page.get_by_label(ui('照護問題')).fill(ui('有疑似跌倒嗎？'))
        with page.expect_response('**/api/query', timeout=180000) as response:
            page.get_by_role('button', name=ui('送出問題')).click()
        result = response.value.json()
        assert result['plan']['kind'] == 'fall', result
        report['query'] = result
        assert result['mode'] == 'local_llm', result
        expect(page.locator('.answer')).to_be_visible()
        expect(page.locator('.answer > p').first).to_have_text(result['answers'][LANG])
        other = 'zh-TW' if LANG == 'en' else 'en'
        page.locator('button.language-toggle').click()
        expect(page.locator('.answer > p').first).to_have_text(result['answers'][other])
        page.locator('button.language-toggle').click()
        expect(page.locator('.answer > p').first).to_have_text(result['answers'][LANG])
        expect(page.get_by_label(ui('照護問題'))).to_have_value(ui('有疑似跌倒嗎？'))
        check_english(page)
        report['checks'].append('existing answer translates without a new query')
        report['checks'].append('real local LLM question and evidence response')
        if details['events']:
            if result['evidence']:
                page.locator('.answer .event-main').first.click()
            else:
                page.get_by_role('button', name=ui('回看證據'), exact=True).click()
            expect(page.locator('video')).to_be_visible()
            expect(page.get_by_label(ui('照護問題'))).to_have_count(0)
            page.locator('.event-card').first.get_by_role('button', name=ui('人工覆核')).click()
            page.get_by_label(ui('覆核結果')).select_option('confirmed')
            page.get_by_label(ui('備註'), exact=True).fill('Replay checked for workflow testing, not a clinical assessment.')
            page.get_by_text(ui('辨識線索與覆核歷程'), exact=True).click()
            check_english(page)
            toggle_twice(page, page.get_by_role('dialog'))
            expect(page.get_by_label(ui('覆核結果'))).to_have_value('confirmed')
            expect(page.get_by_label(ui('備註'), exact=True)).to_have_value('Replay checked for workflow testing, not a clinical assessment.')
            page.get_by_role('button', name=ui('儲存覆核')).click()
            expect(page.get_by_role('dialog')).not_to_be_visible()
            report['checks'].append('evidence navigation and review persistence')
        page.get_by_role('navigation').get_by_role('button', name=ui('照護紀錄')).click()
        expect(page.get_by_role('heading', name=ui('照護紀錄'), exact=True)).to_be_visible()
        expect(page.get_by_label(ui('照護問題'))).to_have_value(ui('有疑似跌倒嗎？'))
        expect(page.get_by_role('heading', name=ui('事件明細'))).to_be_visible()
        page.get_by_role('button', name=ui('搜尋事件')).click()
        expect(page.get_by_role('searchbox', name=ui('搜尋事件'))).to_be_visible()
        page.get_by_role('button', name=ui('搜尋事件')).click()
        page.get_by_label(ui('覆核狀態'), exact=True).select_option('confirmed')
        expect(page.get_by_role('button', name=ui('回看證據'), exact=True)).to_be_visible()
        page.get_by_label(ui('覆核狀態'), exact=True).select_option('')
        report['checks'].append('questions, event search and review filter share Care records')
        with page.expect_download() as download:
            page.get_by_role('link', name=ui('匯出 CSV')).click()
        download.value.save_as(OUT/'records.csv')
        assert (OUT/'records.csv').stat().st_size > 0
        assert (OUT/'records.csv').read_text(encoding='utf-8-sig').startswith('Event ID,Resident' if LANG == 'en' else '事件編號,住民')
        check_english(page)
        report['checks'].append('CSV export')
        page.screenshot(path=str(OUT/'03-records.png'), full_page=True)
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang', LANG)
        expect(page.get_by_label(ui('切換住民'))).to_have_value(details['resident_id'])
        proc.terminate(); proc.wait(timeout=20)
        proc = start_server()
        page.reload()
        persisted = page.request.get(url+f'/api/videos/{vid}').json()
        assert persisted['status'] == 'done'
        assert any(e['review'] == 'confirmed' for e in persisted['events'])
        expect(page.get_by_role('button', name=ui('播放骨架預覽'))).to_be_visible()
        expect(page.get_by_role('button', name=ui('查看分析結果'))).to_be_visible()
        report['checks'].append('service restart retains video, events and review')
        page.screenshot(path=str(OUT/'04-overview.png'), full_page=True)
        for width, height, name in [(834,1112,'tablet'),(390,844,'mobile')]:
            page.set_viewport_size({'width':width,'height':height})
            expect(page.get_by_label(ui('切換住民'))).to_be_visible()
            expect(page.get_by_role('button', name=ui('建立其他住民'))).to_be_visible()
            expect(page.locator('button.language-toggle')).to_be_visible()
            toggle_twice(page)
            check_english(page)
            page.screenshot(path=str(OUT/f'05-{name}.png'), full_page=True)
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), name
        report['checks'].append('tablet and mobile have no horizontal overflow')
        page.set_viewport_size({'width':1440,'height':1000})
        page.get_by_role('button', name=ui('影片與資料')).click()
        check_english(page)
        page.on('dialog', lambda dialog: dialog.accept())
        page.get_by_role('button', name=ui('刪除 {0}').replace('{0}', 'fall_event.mp4')).click()
        expect(page.get_by_role('heading', name=ui('還沒有上傳影片'))).to_be_visible()
        assert page.request.get(url+f'/api/videos/{vid}').status == 404
        report['checks'].append('delete removes video and evidence')
        rid = page.request.get(url+'/api/residents').json()[0]['id']
        response = page.request.post(url+'/api/videos', multipart={'resident_id':rid,'recorded_at':'2026-09-28T12:00:00+08:00','video':{'name':'corrupt.mp4','mimeType':'video/mp4','buffer':b'not a real video'}})
        assert response.status == 202
        bad_id = response.json()['id']
        for _ in range(100):
            bad = page.request.get(url+f'/api/videos/{bad_id}').json()
            if bad['status']=='error': break
            time.sleep(.1)
        assert bad['status']=='error' and bad['error']
        page.reload()
        page.get_by_role('button', name=ui('影片與資料')).click()
        page.get_by_role('button', name=ui('查看'), exact=False).last.click()
        expect(page.get_by_role('heading',name=ui('分析失敗'),exact=True)).to_be_visible()
        check_english(page)
        assert page.request.delete(url+f'/api/videos/{bad_id}').status == 204
        report['checks'].append('corrupt video produces visible failure and remains deletable')
        assert not report['errors'], report['errors']
        browser.close()
except Exception as exc:
    report['failure'] = repr(exc)
    raise
finally:
    proc.terminate()
    proc.wait(timeout=20)
    log.close()
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Acceptance artifacts:', OUT, flush=True)
    print(json.dumps({'checks':report['checks'], 'errors':report['errors'], 'failure':report.get('failure')},ensure_ascii=False), flush=True)
