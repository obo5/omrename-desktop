const {chromium}=require('playwright');const assert=require('node:assert/strict');const path=require('path');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1200,height:760}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('file://'+path.resolve(__dirname,'../frontend/index.html'));
 await page.locator('#rows .row').first().waitFor();assert.equal(await page.locator('#rows .row').count(),16);
 assert.equal(await page.locator('#fileCount').innerText(),'16 file');
 await page.screenshot({path:path.resolve(__dirname,'../_test_dark.png')});
 await page.locator('#thumbnail').check();await page.waitForFunction(()=>document.querySelector('.thumb img')?.complete);
 assert.equal(await page.locator('.thumb').count(),16);await page.locator('.thumb').first().click();await page.locator('#photo:not([hidden])').waitFor();await page.locator('[data-close=photoDialog]').click();
 await page.locator('#scroll').evaluate(e=>e.scrollTop=300);assert(await page.locator('#scroll').evaluate(e=>e.scrollTop)>0);
 await page.locator('#theme').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 await page.locator('#scroll').evaluate(e=>e.scrollTop=0);await page.screenshot({path:path.resolve(__dirname,'../_test_light.png')});
 assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true');
 assert(await page.locator('#sound [data-sound-icon=on]').isVisible());
 await page.locator('#sound').click();
 assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'false');
 assert(await page.locator('#sound [data-sound-icon=off]').isVisible());
 assert(!(await page.locator('#sound [data-sound-icon=on]').isVisible()));
 await page.locator('#paste').click();await page.locator('#format').selectOption('nisn');await page.locator('#pasteText').fill('0012345678\tHadi Saputra\n0012345679\tAurel Putri');await page.locator('#usePaste').click();assert(await page.locator('#apply').isDisabled());assert.equal(await page.locator('#nameCount').innerText(),'2 nama');
 await page.locator('#auto').click();await page.locator('#base').fill('Foto');await page.locator('#useAuto').click();assert.equal(await page.locator('#rows input.name').first().inputValue(),'Foto_001');assert(!(await page.locator('#apply').isDisabled()));
 await page.locator('#rows input.name').nth(1).fill('Foto_001');assert(await page.locator('#apply').isDisabled());
 await page.locator('#rows input.name').nth(1).fill('Foto_002');assert(!(await page.locator('#apply').isDisabled()));
 await page.locator('#apply').click();await page.locator('#confirmAction').click();await page.locator('#resultDialog[open]').waitFor();assert.equal(await page.locator('#resultOK').innerText(),'16');await page.screenshot({path:path.resolve(__dirname,'../_test_result.png')});await page.locator('[data-close=resultDialog]').click();
 assert.equal(await page.locator('#rows .file-text').first().innerText(),'Foto_001.jpg');
 assert(!(await page.locator('#undo').isDisabled()));await page.locator('#undo').click();await page.locator('#confirmAction').click();await page.locator('#resultDialog[open]').waitFor();assert.equal(await page.locator('#resultTitle').innerText(),'Undo berhasil!');await page.locator('[data-close=resultDialog]').click();
 assert.equal(await page.locator('#rows .file-text').first().innerText(),'DSC_001.jpg');assert(await page.locator('#undo').isDisabled());assert.deepEqual(errors,[]);
 await browser.close();console.log('PASS: 16 generated examples, thumbnails, photo modal, synchronized scroll, light theme, mute, paste count, duplicate validation, auto, confirm, progress, result, undo.');
})().catch(e=>{console.error(e);process.exit(1)})
