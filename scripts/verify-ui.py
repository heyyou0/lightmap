"""Optional real Chromium reproduction. HTTP faults are deliberately injected only in the test browser."""
import os, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright

URL=os.environ.get('LIGHTMAP_QA_URL','http://localhost:8000/').rstrip('/')+'/'
OUTPUT=Path(os.environ.get('LIGHTMAP_QA_DIR','docs/evidence'))
OUTPUT.mkdir(parents=True, exist_ok=True)
CAPTURE=os.environ.get('LIGHTMAP_QA_CAPTURE')
VERSION=json.loads(Path('package.json').read_text())['version']

def shot(page, name):
    page.screenshot(path=str(OUTPUT/(name+'.jpg')),type='jpeg',quality=76,animations='disabled')
def scroll(page, selector):
    page.locator(selector).evaluate("(el)=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-102,behavior:'instant'})")
    page.wait_for_timeout(250)
def check(page, selector, phrase):
    page.wait_for_function("([s,t])=>document.querySelector(s)?.innerText.includes(t)",arg=[selector,phrase],timeout=25000)
def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'horizontal overflow'
def context(browser,width=390,height=844,mobile=True):
    return browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=mobile,has_touch=mobile,locale='ko-KR',timezone_id='Asia/Seoul',ignore_https_errors=True)
def open_case(page):
    page.goto(URL,wait_until='domcontentloaded')
    check(page,'#heroApiState','GenRank')
    page.wait_for_function("!document.querySelector('#heroApiState').innerText.includes('확인 중') && !document.querySelector('#heroApiState').innerText.includes('지연')",timeout=80000)
def case_conditions(page):
    page.locator('[data-preset="four"]').first.click()
    page.locator('#planDetails').evaluate("(el)=>el.open=true")
    page.locator('#date').evaluate("el=>{el.value='2027-01-01';el.dispatchEvent(new Event('change'))}")
    page.locator('#measurementWeek').evaluate("el=>{el.value='2026-12-27';el.dispatchEvent(new Event('change'))}")
    page.locator('#planDetails').evaluate("(el)=>el.open=false")
    check(page,'#journeyFinding','0/11개 실제 AI 답변')
    check(page,'#journeyFinding','17:42')
    scroll(page,'#journeySection')

with sync_playwright() as p:
    config=dict(headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--ignore-certificate-errors'])
    if os.environ.get('LIGHTMAP_QA_BROWSER'): config['executable_path']=os.environ['LIGHTMAP_QA_BROWSER']
    if os.environ.get('HTTPS_PROXY'): config['proxy']={'server':os.environ['HTTPS_PROXY'],'bypass':'localhost,127.0.0.1'}
    b=p.chromium.launch(**config)
    c=context(b); page=c.new_page(); errors=[]
    page.on('pageerror',lambda err: errors.append(str(err)))
    if CAPTURE:
        payload=json.loads(Path(CAPTURE).read_text());payload['version']=VERSION
        page.route('**/api/data',lambda r:r.fulfill(json=payload))
    open_case(page)
    if not CAPTURE:
        response=page.request.get(URL+'api/data',timeout=80000)
        assert response.ok
        payload=response.json()
    assert payload['version']==VERSION and payload['source']=='genrank_api_v2' and len(payload['answers'])>0
    assert page.locator('#planDetails').get_attribute('open') is None
    no_overflow(page)
    shot(page,'mobile-home')
    case_conditions(page)
    no_overflow(page); shot(page,'mobile-journey')
    print('actual case:',page.locator('#journeyFinding').inner_text()[:850],flush=True)
    c.close()
    c=context(b,1440,900,False);page=c.new_page();page.on('pageerror',lambda err:errors.append(str(err)))
    if CAPTURE:page.route('**/api/data',lambda r:r.fulfill(json=payload))
    open_case(page);case_conditions(page);no_overflow(page)
    scroll(page,'#journeyEvidence');shot(page,'desktop-discovery');print('desktop case checked',flush=True)
    c.close()
    c=context(b,320,700);page=c.new_page()
    if CAPTURE:page.route('**/api/data',lambda r:r.fulfill(json=payload))
    open_case(page);no_overflow(page);case_conditions(page);no_overflow(page);print('320px no overflow',flush=True);c.close()
    # Fault injection #1: HTTP 503 followed by the verified response.
    c=context(b);page=c.new_page();calls=[]
    def failure(r):
        calls.append(1)
        if len(calls)==1:r.fulfill(status=503,content_type='application/json',body='{"error":"injected HTTP 503"}')
        else:r.fulfill(json=payload)
    page.route('**/api/data',failure)
    page.goto(URL,wait_until='domcontentloaded');check(page,'#heroApiState','서버 응답을 확인하지 못했습니다')
    check(page,'#heroApiDetail','마지막 확인 자료');scroll(page,'#apiStrip');shot(page,'error-503')
    page.locator('#retryApi').click();check(page,'#heroApiState','GenRank API 직접 수집 완료' if payload['status']=='live' else 'GenRank 완료 주 보존 응답')
    print('HTTP 503 and retry recovery checked',flush=True);c.close()
    # Fault injection #2: hold network response >4 seconds, then fulfill.
    c=context(b);page=c.new_page();pending=[]
    page.route('**/api/data',lambda r:pending.append(r));page.goto(URL,wait_until='domcontentloaded')
    check(page,'#heroApiState','원본 확인이 지연');scroll(page,'#apiStrip');shot(page,'error-slow')
    pending[0].fulfill(json=payload);check(page,'#heroApiState','GenRank API 직접 수집 완료' if payload['status']=='live' else 'GenRank 완료 주 보존 응답')
    print('slow response and recovery checked',flush=True);c.close()
    # Fault injection #3: successful response with no observations.
    c=context(b);page=c.new_page()
    empty={**payload,'records':0,'historyWeeks':0,'sites':[],'answers':[],'editions':[],'latest':None,'measurementWeeks':[],'unavailable':[]}
    page.route('**/api/data',lambda r:r.fulfill(json=empty));page.goto(URL,wait_until='domcontentloaded')
    check(page,'#heroApiDetail','정상 AI 답변이 없어')
    check(page,'#benchmarkResults','비교하지 못합니다')
    scroll(page,'#apiStrip');shot(page,'error-empty')
    print('empty response clears previous recommendations and benchmark',flush=True);c.close()
    assert not errors,errors
    b.close()
    print('Browser QA passed:',payload['records'],'question-week records,',len(payload['answers']),'actual answers;','replayed real response' if CAPTURE else 'live site')
