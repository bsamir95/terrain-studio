# Optional real-browser regression: pip install playwright; playwright install chromium.
# CHROMIUM_EXECUTABLE, QA_PORT, QA_OUTPUT are optional.
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,subprocess,time,json,hashlib
root=Path(__file__).resolve().parents[1];out=Path(os.environ.get('QA_OUTPUT','/tmp/terrain-season-qa'));out.mkdir(parents=True,exist_ok=True)
port=int(os.environ.get('QA_PORT','4538'));server=subprocess.Popen(['node','painter-server.mjs'],cwd=root,env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL)
checks={}
def snap(page):
 with page.expect_download() as d:page.locator('#save-json').click()
 return Path(d.value.path()).read_bytes()
def canvas(page):return page.locator('#map').evaluate('c=>c.toDataURL()')
def ready(page):page.locator('[data-material=cobblestone]').wait_for()
def clickcenter(page,mat):
 page.locator('[data-material='+mat+']').click();r=page.locator('#map').bounding_box();page.mouse.click(r['x']+r['width']/2,r['y']+r['height']/2);page.wait_for_function("()=>!['Çəkilir…','Sahə silinir…'].includes(document.querySelector('#status').textContent)")
def waitseason(page):page.wait_for_function("()=>!document.querySelector('#season-select').disabled")
try:
 with sync_playwright() as p:
  launch={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
  if os.environ.get('CHROMIUM_EXECUTABLE'):launch['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
  b=p.chromium.launch(**launch);page=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
  errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  time.sleep(.25);page.goto(f'http://127.0.0.1:{port}');ready(page)
  page.locator('#new-map').click();page.locator('#new-width').fill('24');page.locator('#new-height').fill('18');page.locator('#create-map').click();page.wait_for_function("()=>document.querySelector('#status').textContent==='Boş xəritə hazırdır.'")
  clickcenter(page,'flagstone');before=snap(page);img=canvas(page);assert 'flagstone' in json.loads(before)['vertices'];assert page.locator('#undo').is_enabled()
  page.locator('#season-select').select_option('spring');waitseason(page)
  assert page.locator('#season-select').input_value()=='summer';assert snap(page)==before;assert canvas(page)==img;assert page.locator('#undo').is_enabled()
  checks['unsupportedActualMapRollback']=True
  # Inject a deterministic pause after the first prospective chunk. The
  # real app's renderer and user controls are otherwise unchanged.
  source=(root/'painter/chunk-renderer.mjs').read_text()
  needle='getChunk(cx,cy);if(++count%batchChunks===0)await yieldTask();'
  assert source.count(needle)==1
  probe=source.replace(needle,"getChunk(cx,cy);if(++count===1&&window.__probe){window.__probe.waiting=true;await new Promise(r=>window.__probe.release=r);if(window.__probe.fail)throw Error('QA forced prepare failure');}if(count%batchChunks===0)await yieldTask();")
  page.route('**/chunk-renderer.mjs',lambda route:route.fulfill(status=200,content_type='text/javascript',body=probe))
  page.goto(f'http://127.0.0.1:{port}?probe=1');ready(page)
  page.locator('#new-map').click();page.locator('#new-width').fill('128');page.locator('#new-height').fill('128');page.locator('#create-map').click();page.wait_for_function("()=>document.querySelector('#status').textContent==='Boş xəritə hazırdır.'")
  clickcenter(page,'cobblestone');before=snap(page);img=canvas(page);zoom=page.locator('#zoom-value').text_content();assert page.locator('#undo').is_enabled()
  page.evaluate('window.__probe={waiting:false,fail:true}');page.locator('#season-select').select_option('winter-heavy')
  page.wait_for_function('()=>window.__probe.waiting')
  assert page.locator('#save-json').is_disabled() and page.locator('#season-select').is_disabled();assert canvas(page)==img
  page.locator('#zoom-in').click();assert page.locator('#zoom-value').text_content()==zoom;assert canvas(page)==img
  page.evaluate('window.__probe.release()');waitseason(page)
  assert page.locator('#season-select').input_value()=='summer';assert canvas(page)==img;assert snap(page)==before;assert page.locator('#undo').is_enabled()
  checks['forcedPreparationFailurePreservesCanvasJSONHistory']=True;checks['inProgressOldCanvasAndZoomLocked']=True
  page.evaluate('window.__probe={waiting:false,fail:false}');page.locator('#season-select').select_option('winter-heavy');page.wait_for_function('()=>window.__probe.waiting')
  assert canvas(page)==img
  page.evaluate('window.__probe.release()');waitseason(page)
  result=snap(page);assert json.loads(result)['season']=='winter-heavy';assert json.loads(result)['vertices']==json.loads(before)['vertices'];assert canvas(page)!=img;assert page.locator('#undo').is_disabled()
  checks['successAtomicSeasonAndHistoryReset']=True
  # Native export remains real UI workflow and project reopen.
  with page.expect_download() as d:
   page.locator('#export-png').click();page.locator('#export-tiled').click()
  z=Path(d.value.path()).read_bytes();import zipfile,io
  f=zipfile.ZipFile(io.BytesIO(z));assert f.testzip() is None and 'map.tmj' in f.namelist()
  checks['tiledZipCRC']=True
  page.locator('#json-file').set_input_files({'name':'map.json','mimeType':'application/json','buffer':result})
  page.wait_for_function("()=>document.querySelector('#status').textContent==='Layihə açıldı.'");assert snap(page)==result
  checks['winterProjectReopenExact']=True
  checks['pageErrors']=errs;assert not errs;b.close()
finally:
 (out/'functional.json').write_text(json.dumps(checks,indent=2));server.terminate()
print(checks)
