"""Chromium QA. Optional CAPTURE replays previously captured genuine API data in local development; fault injection is browser-only."""
import json, os
from pathlib import Path
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright
URL=os.environ.get('LIGHTMAP_QA_URL','http://localhost:8000/')
OUT=Path(os.environ.get('LIGHTMAP_QA_DIR','docs/evidence')); OUT.mkdir(parents=True,exist_ok=True)
FAULT=Path(os.environ.get('LIGHTMAP_QA_FAULT_DIR','public/assets/qa-v012')); FAULT.mkdir(parents=True,exist_ok=True)
BROWSER=os.environ.get('LIGHTMAP_QA_BROWSER','/usr/bin/chromium')
CAPTURE=os.environ.get('LIGHTMAP_QA_CAPTURE')
REPLAY=json.loads(Path(CAPTURE).read_text()) if CAPTURE else None
if REPLAY:REPLAY['version']=json.loads(Path('package.json').read_text())['version']
def scroll(page,selector,offset=100):
    page.locator(selector).evaluate('(el,y)=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-y,behavior:"instant"})',offset)
    page.wait_for_timeout(250)
def shot(page,name,out=OUT):page.screenshot(path=str(out/(name+'.jpg')),type='jpeg',quality=74,animations='disabled')
def check(page,selector,phrase):page.wait_for_function('([s,t])=>document.querySelector(s)?.innerText.includes(t)',arg=[selector,phrase],timeout=25000)
def no_overflow(page):assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
with sync_playwright() as p:
    kw={}
    if os.environ.get('LIGHTMAP_QA_PROXY'):kw['proxy']={'server':os.environ['LIGHTMAP_QA_PROXY']}
    browser=p.chromium.launch(executable_path=BROWSER,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],**kw)
    errors=[]
    def new(width=390,height=844,mobile=True,replay=True,js=True):
        c=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=mobile,has_touch=mobile,locale='ko-KR',timezone_id='Asia/Seoul',accept_downloads=True,java_script_enabled=js,ignore_https_errors=bool(kw))
        page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        if replay and REPLAY:page.route('**/api/data',lambda route:route.fulfill(json=REPLAY))
        return c,page
    def open_home(page):
        page.goto(URL,wait_until='domcontentloaded');page.wait_for_function("!document.querySelector('#heroApiState').innerText.includes('확인 중')",timeout=35000)
    c,page=new();open_home(page);no_overflow(page)
    assert page.locator('.quick-submit').bounding_box()['y']+page.locator('.quick-submit').bounding_box()['height'] <= 844, 'CTA below fold'
    shot(page,'v012-mobile-home')
    page.locator('#quickCity').select_option(label='서울')
    page.locator('#quickDate').fill('2027-01-01');page.locator('#quickFrom').fill('13:00');page.locator('#quickTo').fill('17:30')
    page.locator('.quick-submit').click();check(page,'#planSummary','13:00–17:30');check(page,'#journeyResult','4가지 빛')
    check(page,'#journeySourceBar','국내 관광 명소');no_overflow(page)
    page.locator('#quickTo').fill('12:00');page.locator('.quick-submit').click();check(page,'#quickError','확인')
    check(page,'#planSummary','13:00–17:30')
    page.locator('.hero [data-preset="trip"]').click();check(page,'#journeyResult','27분');check(page,'#journeyResult','고정 일정 2/2개 유지');no_overflow(page)
    scroll(page,'#journeyResult');shot(page,'v012-mobile-result')
    scroll(page,'#tripActions');shot(page,'v012-mobile-actions')
    assert page.locator('#tripActions').bounding_box()['y'] < page.locator('#tripAgenda').bounding_box()['y']
    page.locator('#saveTrip').click();check(page,'#fixedSaved','고정 일정 2개');check(page,'#savedCount','1')
    with page.expect_download() as d:page.locator('#calendarTrip').click()
    assert Path(d.value.path()).read_text().count('BEGIN:VEVENT')==6
    page.locator('#shareTrip').click();share=page.locator('#tripShareURL').input_value();assert 'trip=1' in share and 'anchors=' in share
    page.goto(share,wait_until='domcontentloaded');check(page,'#journeyResult','고정 일정 2/2개 유지');check(page,'#journeyResult','27분')
    print('390px: first-screen CTA, quick input, validation, evidence, fixed result/actions, storage, 6 calendar events, share passed',flush=True);c.close()
    c,page=new(320,700);open_home(page);no_overflow(page);page.locator('.hero [data-preset="trip"]').click();check(page,'#journeyResult','27분');no_overflow(page);c.close()
    c,page=new(1440,900,False);open_home(page);no_overflow(page);shot(page,'v012-desktop-home');c.close()
    c,page=new(390,844,True,False,False)
    page.goto(urljoin(URL,'/examples/fixed-trip/'),wait_until='domcontentloaded');check(page,'body','+27분');check(page,'body','고정 일정 2/2개 유지');no_overflow(page);shot(page,'v012-case')
    page.goto(urljoin(URL,'/explore/'),wait_until='domcontentloaded');assert page.locator('a[href^="/places/"]').count()>=27;no_overflow(page);shot(page,'v012-directory');c.close()
    print('320px/1440px layouts and JS-disabled static case/directory passed',flush=True)
    if REPLAY and not os.environ.get('LIGHTMAP_QA_SKIP_FAULT'):
        for mode in ('503','slow','empty'):
            c,page=new(replay=False);attempts=[0]
            def handle(route):
                attempts[0]+=1
                if attempts[0]>1:route.fulfill(json=REPLAY);return
                if mode=='503':route.fulfill(status=503,body='unavailable');return
                if mode=='slow':
                    # Keep the browser request pending until the UI reports a delay.
                    page.wait_for_timeout(4900)
                    scroll(page,'#apiStrip');check(page,'#heroApiState','지연');shot(page,'error-slow',FAULT)
                    route.fulfill(json=REPLAY);return
                empty={**REPLAY,'records':0,'historyWeeks':0,'sites':[],'answers':[],'editions':[],'latest':None,'measurementWeeks':[],'unavailable':[],'status':'live'}
                route.fulfill(json=empty)
            page.route('**/api/data',handle);page.goto(URL,wait_until='domcontentloaded')
            if mode=='503':
                check(page,'#heroApiState','서버 응답을 확인하지 못했습니다');scroll(page,'#apiStrip');shot(page,'error-503',FAULT)
            elif mode=='empty':
                check(page,'#heroApiState','정상 AI 답변 없음');check(page,'#journeyResult','현재 조건의 촬영 후보가 없습니다');assert page.locator('#saveJourney').count()==0
                scroll(page,'#apiStrip');shot(page,'error-empty',FAULT)
            if mode!='slow':page.locator('#retryApi').click()
            check(page,'#heroApiState','완료 주 보존 응답');c.close()
            print(mode+' browser-only fault + recovery passed',flush=True)
    browser.close();assert not errors,errors
    print('Chromium QA passed ('+('captured genuine API response replay' if REPLAY else 'unmodified response')+')',flush=True)
