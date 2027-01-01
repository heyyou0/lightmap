"""Chromium QA for fixed-appointment trips, using the measured archive in local server."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=os.environ.get('LIGHTMAP_QA_URL','http://localhost:8000/')
OUT=Path(os.environ.get('LIGHTMAP_QA_DIR','docs/evidence')); OUT.mkdir(parents=True,exist_ok=True)
BROWSER=os.environ.get('LIGHTMAP_QA_BROWSER','/usr/bin/chromium')
CAPTURE=os.environ.get('LIGHTMAP_QA_CAPTURE')
REPLAY=json.loads(Path(CAPTURE).read_text()) if CAPTURE else None
if REPLAY:REPLAY['version']=json.loads(Path('package.json').read_text())['version']
def scroll(page,selector,offset=105):
    page.locator(selector).evaluate('(el,y)=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-y,behavior:"instant"})',offset)
    page.wait_for_timeout(300)
def shot(page,name):page.screenshot(path=str(OUT/(name+'.jpg')),type='jpeg',quality=76,animations='disabled')
def check(page,selector,phrase):page.wait_for_function('([s,t])=>document.querySelector(s)?.innerText.includes(t)',arg=[selector,phrase],timeout=15000)
def no_overflow(page):assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=BROWSER,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    errors=[]
    def new(width,height,mobile):
        c=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=mobile,has_touch=mobile,locale='ko-KR',timezone_id='Asia/Seoul',accept_downloads=True)
        page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        if REPLAY:page.route('**/api/data',lambda route:route.fulfill(json=REPLAY))
        page.goto(URL,wait_until='domcontentloaded');page.wait_for_function("!document.querySelector('#heroApiState').innerText.includes('확인 중')",timeout=30000)
        return c,page
    c,page=new(390,844,True);no_overflow(page);shot(page,'v011-mobile-home')
    page.locator('.hero [data-preset="trip"]').click();check(page,'#journeyResult','27분');check(page,'#journeyResult','고정 일정 2/2개 유지')
    check(page,'#journeyResult','3 → 2개 목표');no_overflow(page);scroll(page,'#journeyResult');shot(page,'v011-mobile-result')
    scroll(page,'.trip-agenda-header');shot(page,'v011-mobile-agenda')
    # Verify schedule visibility and the actual chosen times, then save/share.
    assert page.locator('.trip-agenda-header + .trip-agenda .trip-fixed').count()==2
    assert page.locator('.trip-agenda-header + .trip-agenda .trip-fixed').first.inner_text().find('14:00')>=0
    assert page.locator('.trip-agenda-header + .trip-agenda .trip-fixed').last.inner_text().find('15:30')>=0
    page.locator('#saveTrip').click();check(page,'#fixedSaved','고정 일정 2개')
    with page.expect_download() as d:page.locator('#calendarTrip').click()
    content=Path(d.value.path()).read_text()
    assert content.count('BEGIN:VEVENT')==6 and '광화문 예약' in content and '동대문디자인플라자 필수 방문' in content
    page.locator('#shareTrip').click();share=page.locator('#tripShareURL').input_value();assert 'trip=1' in share and 'anchors=' in share
    page.goto(share,wait_until='domcontentloaded');check(page,'#journeyResult','고정 일정 2/2개 유지');check(page,'#journeyResult','27분')
    page.locator('#applyTrip').click();assert page.locator('#end').input_value()=='17:57';assert page.locator('#start').input_value()=='13:00';assert page.locator('#tripAfter').input_value()=='0'
    # edit, verify invalid overlap and no stale recommendation
    page.locator('#planDetails').evaluate('(el)=>el.open=true');page.locator('#tripStart2').evaluate("(el)=>{el.value='14:15';el.dispatchEvent(new Event('change'))}");page.locator('#tripEnd2').evaluate("(el)=>{el.value='14:45';el.dispatchEvent(new Event('change'))}")
    check(page,'#journeyResult','고정 일정이 겹칩니다');assert page.locator('#saveTrip').count()==0
    print('390px: example, actual question impact, saved itinerary, six-event ICS, share URL, applied boundary, overlap passed',flush=True);c.close()
    c,page=new(320,700,True);page.locator('.hero [data-preset="trip"]').click();check(page,'#journeyResult','27분');no_overflow(page)
    page.locator('#planDetails').evaluate('(el)=>el.open=true');no_overflow(page);scroll(page,'#tripControls');shot(page,'v011-mobile-editor');print('320px: editor and result no overflow',flush=True);c.close()
    c,page=new(1440,900,False);page.locator('.hero [data-preset="trip"]').click();check(page,'#journeyResult','3 → 2개 목표');no_overflow(page);scroll(page,'#journeyEvidence',78);shot(page,'v011-desktop-evidence');c.close()
    browser.close()
    assert not errors,errors
    print('Chromium QA passed; '+('real API response replay' if REPLAY else 'unmodified server response'),flush=True)
