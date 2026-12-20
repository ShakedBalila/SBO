import {test,expect} from '@playwright/test';
import {Client} from 'pg';
import {registerInvited} from './invitation-fixture';
function localDb(){const url=new URL(process.env.DATABASE_URL!);expect(['localhost','127.0.0.1']).toContain(url.hostname);return new Client({connectionString:url.href});}
async function showAllFuel(page:import('@playwright/test').Page){await page.getByRole('button',{name:'כל החודשים',exact:true}).click();const more=page.getByRole('button',{name:/^כל התדלוקים/});if(await more.count())await more.click();}
const headers={Origin:'http://localhost:3000'};
test('save now, complete measured kilometers later, independent cycles, partial mutations and ownership',async({page,browser})=>{
 test.setTimeout(120000);const email=`fuel-v3-${Date.now()}@example.test`,db=localDb();await db.connect();
 try{
  expect((await registerInvited(page.request,{headers,data:{name:'Fuel V3 QA',email,password:'OnlyTesting123!'}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/vehicles',{headers,data:{name:'MAZDA 3',year:2024,roadMonth:5,licensePlate:'123-45-678',odometerKm:87134,fuelTankLiters:70}})).ok()).toBeTruthy();
  const vehicleId=(await db.query('SELECT id FROM "Vehicle" WHERE "userId"=(SELECT id FROM "User" WHERE email=$1)',[email])).rows[0].id;
  const fuel={vehicleId,date:'2026-09-20',liters:39.5,isFullTank:true,totalCost:239.4,currentOdometerKm:87134,estimatedRangeKm:601};
  const add=async(data:object)=>{const response=await page.request.post('/api/modules/fuel',{headers,data});expect(response.ok(),await response.text()).toBeTruthy();};
  const entries=async()=> (await db.query('SELECT * FROM "FuelEntry" WHERE "vehicleId"=$1 ORDER BY date,"createdAt",id',[vehicleId])).rows;
  const clientRequestId=crypto.randomUUID();await add({...fuel,clientRequestId});await add({...fuel,clientRequestId});expect((await entries()).length).toBe(1);await page.setViewportSize({width:390,height:844});await page.goto('/car');await page.getByRole('button',{name:'כל החודשים',exact:true}).click();await expect(page.locator('.fuel-journal:visible')).toContainText('39.5 ל׳');
  await page.getByRole('button',{name:'הוספת תדלוק',exact:true}).click();const form=page.locator('.fuel-entry-modal[open]');await form.getByLabel('תאריך תדלוק').fill('2026-09-29');await form.getByLabel('ליטרים שתודלקו').fill('31.5');await form.getByLabel(/סכום ששולם/).fill('204.75');await form.getByLabel(/טווח קילומטר ממוצע/).fill('526');await expect(form.getByLabel(/קילומטר בפועל/)).toHaveCount(1);await form.getByRole('button',{name:'שמירת רשומה',exact:true}).click();await expect(form).toHaveCount(0);
  await add({...fuel,date:'2026-10-09',liters:34,currentOdometerKm:87771,totalCost:250,estimatedRangeKm:553});await page.reload();await showAllFuel(page);await expect(page.locator('.fuel-journal:visible').getByText('תדלוק נשמר · ממתין לק״מ בפועל',{exact:true})).toHaveCount(2);await expect(page.locator('.fuel-journal:visible')).not.toContainText('9.30');
  const row=page.locator('.fuel-journal:visible .journal-row').filter({hasText:'31.5 ל׳'});await row.getByRole('button',{name:/עריכת/}).click();let distance=page.locator('.fuel-entry-modal[open]');await expect(distance.getByLabel(/קילומטר בפועל/)).toHaveCount(1);await distance.getByRole('button',{name:'ביטול'}).click();await expect(distance).toHaveCount(0);expect((await entries()).length).toBe(3);
  await row.getByRole('button',{name:/עריכת/}).click();distance=page.locator('.fuel-entry-modal[open]');await distance.getByLabel(/קילומטר בפועל/).fill('293');await distance.getByRole('button',{name:'שמירת רשומה'}).click();await expect(distance).toHaveCount(0);await expect(row).toContainText('9.30 ק״מ/ל׳');await expect(page.locator('.fuel-journal:visible').getByText('תדלוק נשמר · ממתין לק״מ בפועל',{exact:true})).toHaveCount(1);
  await row.getByRole('button',{name:/עריכת/}).click();distance=page.locator('.fuel-entry-modal[open]');await distance.getByLabel(/קילומטר בפועל/).fill('294');await distance.getByRole('button',{name:'שמירת רשומה'}).click();await expect(distance).toHaveCount(0);await expect(row).toContainText('9.33 ק״מ/ל׳');await row.getByRole('button',{name:/עריכת/}).click();distance=page.locator('.fuel-entry-modal[open]');await distance.getByLabel(/קילומטר בפועל/).fill('293');await distance.getByRole('button',{name:'שמירת רשומה'}).click();await expect(distance).toHaveCount(0);
  const records=await entries(),patch=async(id:string,data:object)=>page.request.patch(`/api/modules/fuel-distance/${id}`,{headers,data});
  for(const value of [0,-1,100001])expect((await patch(records[2].id,{startRefuelId:records[1].id,actualDistanceKm:value,source:'TRIP_A',confirmed:true})).status()).toBe(400);
  expect((await patch(records[2].id,{startRefuelId:records[0].id,actualDistanceKm:344,source:'TRIP_A',confirmed:true})).status()).toBe(409);
  expect((await patch(records[2].id,{startRefuelId:records[1].id,actualDistanceKm:344,source:'TRIP_A',confirmed:false})).status()).toBe(400);
  expect((await patch(records[2].id,{startRefuelId:records[1].id,actualDistanceKm:344,source:'TRIP_A',confirmed:true})).ok()).toBeTruthy();await page.reload();await showAllFuel(page);await expect(page.locator('.fuel-journal:visible')).toContainText('10.12 ק״מ/ל׳');await expect(page.locator('.efficiency-chart:visible')).toHaveCount(0);await expect(page.locator('.module-stats:visible')).not.toContainText('צריכה בפועל בחודש');
  await add({...fuel,date:'2026-11-01',liters:40,currentOdometerKm:null});await add({...fuel,date:'2026-11-05',isFullTank:false,liters:10,currentOdometerKm:null});await add({...fuel,date:'2026-11-10',isFullTank:false,liters:15,currentOdometerKm:null});await add({...fuel,date:'2026-11-15',liters:20,currentOdometerKm:null});let rows=await entries(),end=rows.at(-1),start=rows.find(row=>row.date.toLocaleDateString('en-CA')==='2026-11-01');
  expect((await patch(end.id,{startRefuelId:start.id,actualDistanceKm:450,source:'MANUAL',confirmed:true})).ok()).toBeTruthy();await page.reload();await showAllFuel(page);await expect(page.locator('.fuel-journal:visible')).toContainText('10.00 ק״מ/ל׳');
  const partial=rows.find(row=>row.date.toLocaleDateString('en-CA')==='2026-11-05');expect((await page.request.delete(`/api/modules/fuel/${partial.id}`,{headers})).ok()).toBeTruthy();await page.reload();await showAllFuel(page);await expect(page.locator('.fuel-journal:visible')).toContainText('12.86 ק״מ/ל׳');
  expect((await page.request.patch(`/api/modules/fuel/${start.id}`,{headers,data:{...fuel,date:'2026-11-01',isFullTank:false,liters:40,currentOdometerKm:null}})).ok()).toBeTruthy();await page.reload();await showAllFuel(page);await expect(page.locator('.fuel-journal:visible')).not.toContainText('12.86');expect((await entries()).at(-1).distanceConfirmedAt).toBeNull();
  const anonymous=await browser.newContext();expect((await anonymous.request.patch(`http://localhost:3000/api/modules/fuel-distance/${end.id}`,{headers,data:{startRefuelId:start.id,actualDistanceKm:450,source:'MANUAL',confirmed:true}})).status()).toBe(401);await anonymous.close();
  const foreignEmail=`other-${email}`,other=await browser.newContext({baseURL:'http://localhost:3000'});try{await registerInvited(other.request,{headers,data:{name:'other',email:foreignEmail,password:'OnlyTesting123!'}});expect((await other.request.patch(`http://localhost:3000/api/modules/fuel-distance/${end.id}`,{headers,data:{startRefuelId:start.id,actualDistanceKm:450,source:'MANUAL',confirmed:true}})).status()).toBe(404);}finally{await other.close();await db.query('DELETE FROM "Invitation" WHERE email=$1',[foreignEmail]);await db.query('DELETE FROM "User" WHERE email=$1',[foreignEmail]);}
 }finally{await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);await db.query('DELETE FROM "User" WHERE email=$1',[email]);await db.end();}
});

test('compact tiles, native history CRUD, vehicle scoping, confirmed odometer and responsive charts',async({page})=>{
 test.setTimeout(120000);const email=`vehicle-ui-v3-${Date.now()}@example.test`,db=localDb();await db.connect();const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await registerInvited(page.request,{headers,data:{name:'Vehicle UI QA',email,password:'OnlyTesting123!'}});
  for(const name of ['MAZDA 3','Second Vehicle'])expect((await page.request.post('/api/modules/vehicles',{headers,data:{name,year:2024,roadMonth:5,licensePlate:'123-45-678',odometerKm:1000,fuelTankLiters:70}})).ok()).toBeTruthy();
  const cars=(await db.query('SELECT id,name FROM "Vehicle" WHERE "userId"=(SELECT id FROM "User" WHERE email=$1) ORDER BY "createdAt"',[email])).rows,vehicleId=cars[0].id,otherVehicleId=cars[1].id;
  for(const data of [{vehicleId,date:'2026-10-01',liters:40,isFullTank:true,pricePerLiter:7,currentOdometerKm:1000},{vehicleId,date:'2026-10-09',liters:30,isFullTank:true,pricePerLiter:7,currentOdometerKm:1300}])expect((await page.request.post('/api/modules/fuel',{headers,data})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/car-washes',{headers,data:{vehicleId,date:'2026-10-12',amount:90,washType:'InteriorExterior'}})).ok()).toBeTruthy();expect((await page.request.post('/api/modules/car-washes',{headers,data:{vehicleId:otherVehicleId,date:'2026-10-12',amount:999}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/expenses',{headers,data:{vehicleId,date:'2026-10-12',type:'Maintenance',title:'טיפול תקופתי',amount:150,nextServiceDate:'2027-10-12',reminderDays:30}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/expenses',{headers,data:{vehicleId,date:'2026-10-10',type:'Maintenance',title:'טיפול לפני הרכישה',amount:0,ownershipPeriod:'BEFORE_PURCHASE',paidBy:'PREVIOUS_OWNER',totalServiceCost:650,userPaidAmount:0,serviceOdometerKm:60000}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/expenses',{headers,data:{vehicleId,date:'2026-10-11',type:'Repair',title:'תיקון במימון אחר',amount:0,ownershipPeriod:'CURRENT_OWNERSHIP',paidBy:'THIRD_PARTY',totalServiceCost:900,userPaidAmount:0}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/expenses',{headers,data:{vehicleId,date:'2026-10-13',type:'Repair',title:'תשלום משותף',amount:300,ownershipPeriod:'CURRENT_OWNERSHIP',paidBy:'USER',totalServiceCost:1000,userPaidAmount:300}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/expenses',{headers,data:{vehicleId,date:'2026-12-12',type:'Maintenance',title:'תזכורת עתידית',amount:0,nextServiceDate:'2026-12-12'}})).ok()).toBeTruthy();
  await page.setViewportSize({width:390,height:844});await page.goto('/vehicle');await expect(page.getByRole('button',{name:'הוספת תדלוק',exact:true})).toBeEnabled();await page.getByLabel('רכב לתצוגה').selectOption(vehicleId);const summary=page.locator('.vehicle-cost-summary:visible');await summary.getByLabel('חודש הוצאות רכב').fill('2026-10');
  await expect(page.locator('[data-expense-tile=wash]>strong')).toHaveText(/90/);await expect(page.locator('[data-expense-tile=maintenance]>strong')).toHaveText(/450/);await expect(page.locator('[data-expense-tile=maintenance]')).toContainText('4 רשומות היסטוריה');await expect(page.locator('.fuel-comparison')).toHaveCount(0);
  const closingRow=page.locator('.fuel-journal:visible .journal-row').filter({hasText:'30 ל׳'});await closingRow.getByRole('button',{name:/עריכת/}).click();const distance=page.locator('.fuel-entry-modal[open]');await distance.getByLabel(/קילומטר בפועל/).fill('300');await distance.getByRole('button',{name:'שמירת רשומה'}).click();await expect(distance).toHaveCount(0);await expect(page.locator('.fuel-journal:visible')).toContainText('10.00 ק״מ/ל׳');
  const pair=page.locator('.vehicle-expense-mini-tiles:visible'),tiles=await pair.locator('section').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {y:r.y,w:r.width,h:r.height};}));expect(Math.abs(tiles[0].y-tiles[1].y)).toBeLessThan(1);expect(Math.abs(tiles[0].w-tiles[1].w)).toBeLessThan(1);expect(tiles[0].h).toBeCloseTo(tiles[1].h,0);
  await page.getByRole('button',{name:'היסטוריית טיפולים'}).click();const history=page.locator('.vehicle-history-modal[open]');await expect(history).toContainText('תזכורת עתידית');await expect(history).toContainText('הבעלים הקודם');await expect(history).toContainText('גורם אחר');await history.getByRole('button',{name:/עריכת טיפול תקופתי/}).click();const edit=page.locator('.record-modal[open]');await edit.getByLabel(/הסכום ששילמתי בפועל/).fill('175');await edit.getByRole('button',{name:'שמירת רשומה',exact:true}).click();await expect(edit).toHaveCount(0);await expect(history).toContainText('175');await page.keyboard.press('Escape');await expect(page.locator('[data-expense-tile=maintenance]>strong')).toHaveText(/475/);
  await page.getByLabel('רכב לתצוגה').selectOption(otherVehicleId);await expect(page.locator('[data-expense-tile=wash]>strong')).toHaveText(/999/);await expect(page.locator('[data-expense-tile=maintenance]>strong')).toHaveText(/0/);await expect(page.locator('.fuel-journal:visible .journal-row')).toHaveCount(0);await page.getByLabel('רכב לתצוגה').selectOption(vehicleId);
  for (const [action,dateLabel,fields] of [
   ['הוספת טסט','תאריך ביצוע הטסט',{'אגרת טסט':'100','עלות הטסט':'50'}],
   ['הוספת ביטוח','תאריך התחלה',{'עלות שנתית':'1200'}],
  ] as const){
   await page.getByRole('button',{name:action,exact:true}).click();
   const modal=page.locator('.record-modal[open]');
   await modal.getByLabel(dateLabel,{exact:true}).fill('2026-10-15');
   await modal.getByLabel(action==='הוספת טסט'?'תאריך גמר הטסט החדש':'תאריך סיום',{exact:true}).fill('2027-10-15');
   for(const [label,value] of Object.entries(fields))await modal.getByLabel(label,{exact:true}).fill(value);
   await modal.getByRole('button',{name:'שמירת רשומה',exact:true}).click();
   await expect(modal).toHaveCount(0);
  }
  await expect(page.locator('.vehicles-panel')).toContainText('2027');
  await page.getByRole('button',{name:'הוספת שטיפה',exact:true}).click();
  const wash=page.locator('.car-washes-panel .record-modal[open]');
  await wash.getByLabel('תאריך',{exact:true}).fill('2026-10-14');
  await wash.getByLabel('עלות השטיפה',{exact:true}).fill('56');
  await wash.getByRole('button',{name:'שמירת רשומה',exact:true}).click();
  await expect(wash).toHaveCount(0);
  await expect(page.locator('[data-expense-tile=wash]>strong')).toHaveText(/146/);
  await page.getByRole('button',{name:'היסטוריית שטיפות'}).click();
  await page.locator('.vehicle-history-modal[open] .journal-row').filter({hasText:'56'}).getByRole('button',{name:/מחיקת/}).click();
  await page.locator('.small-modal[open]').getByRole('button',{name:'מחיקה',exact:true}).click();
  await expect(page.locator('[data-expense-tile=wash]>strong')).toHaveText(/90/);
  await page.keyboard.press('Escape');
  for(const width of [320,360,390,430,507,834,1440]){await page.setViewportSize({width,height:width===320?568:900});expect(await page.locator('.workspace').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();for(const el of await page.locator('.vehicle-expense-mini-tile:visible,.cost-chart:visible').all())expect(await el.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBeTruthy();await pair.scrollIntoViewIfNeeded();await page.screenshot({path:`test-results/vehicle-v3-${width}.png`});await page.getByRole('button',{name:'הוספת שטיפה',exact:true}).click();const modal=page.locator('.car-washes-panel .record-modal[open]');expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();await page.keyboard.press('Escape');
   await page.getByRole('button',{name:'הוספת תדלוק',exact:true}).click();
   const fuelForm=page.locator('.fuel-entry-modal[open]');
   expect(await fuelForm.locator('.record-form-grid').evaluate(grid=>{
     const rect=grid.getBoundingClientRect();
     return [...grid.children].every(field=>{const bounds=field.getBoundingClientRect();return bounds.left>=rect.left-1&&bounds.right<=rect.right+1;});
   })).toBeTruthy();
   await page.screenshot({path:'test-results/fuel-form-'+width+'.png'});
   await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width:390,height:844});await page.locator('.workspace').evaluate(el=>el.scrollTop=el.scrollHeight);expect((await page.locator('.bottom-nav:visible').boundingBox())!.y+(await page.locator('.bottom-nav:visible').boundingBox())!.height).toBeCloseTo(844,0);await page.screenshot({path:'test-results/vehicle-v3-after-full.png',fullPage:true});expect(errors).toEqual([]);
  await page.getByRole('button',{name:'העברה לארכיון',exact:true}).click();
  const vehicleSelect=page.getByLabel('רכב לתצוגה');
  await expect(vehicleSelect.locator('option').filter({hasText:'MAZDA 3'})).toContainText('ארכיון');
  await vehicleSelect.selectOption(vehicleId);
  await expect(page.getByRole('button',{name:'שחזור מהארכיון'})).toBeVisible();
  await expect(page.getByRole('button',{name:'הוספת שטיפה',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'שחזור מהארכיון'}).click();
  await expect(page.getByRole('button',{name:'הוספת שטיפה',exact:true})).toBeEnabled();
 }finally{await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);await db.query('DELETE FROM "User" WHERE email=$1',[email]);await db.end();}
});

test('fuel dates drive the month and clearing an old distance after moving an entry',async({page})=>{
 const db=localDb(),email='fuel-dates-'+Date.now()+'@example.test';
 await db.connect();
 try{
  expect((await registerInvited(page.request,{headers,data:{name:'Fuel dates',email,password:'OnlyTesting123!'}})).ok()).toBeTruthy();
  expect((await page.request.post('/api/modules/vehicles',{headers,data:{name:'MAZDA 3',year:2024,roadMonth:5,licensePlate:'123-45-678',odometerKm:1000,fuelTankLiters:40}})).ok()).toBeTruthy();
  const vehicleId=(await db.query('SELECT id FROM "Vehicle" WHERE "userId"=(SELECT id FROM "User" WHERE email=$1)',[email])).rows[0].id;
  const add=async(date:string,liters:number,isFullTank:boolean,amount:number)=>page.request.post('/api/modules/fuel',{headers,data:{vehicleId,date,liters,isFullTank,totalCost:amount}});
  expect((await add('2026-10-02',30,true,210)).ok()).toBeTruthy();
  expect((await add('2026-09-30',40,true,280)).ok()).toBeTruthy();
  expect((await add('2026-10-01',10,false,70)).ok()).toBeTruthy();
  expect((await add('2026-10-04',40.01,false,300)).status()).toBe(400);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/car');
  await expect(page.getByRole('button',{name:'הוספת תדלוק',exact:true})).toBeEnabled();
  const month=page.getByLabel('חודש הוצאות רכב'),journal=page.locator('.fuel-journal');
  await month.fill('2026-10');
  await expect(journal.locator('.journal-row h3')).toHaveText([/^2 באוק.*30 ל׳/,/^1 באוק.*10 ל׳/]);
  await expect(page.locator('[data-cost=fuel]')).toContainText('280');
  const closing=journal.locator('.journal-row').filter({hasText:'30 ל׳'});
  await closing.getByRole('button',{name:/עריכת/}).click();
  const form=page.locator('.fuel-entry-modal[open]');
  const actual=form.getByLabel(/קילומטר בפועל/);
  await actual.fill('400');
  await form.getByRole('button',{name:'שמירת רשומה'}).click();
  await expect(closing).toContainText('10.00 ק״מ/ל׳');
  await closing.getByRole('button',{name:/עריכת/}).click();
  await form.getByLabel('תאריך תדלוק').fill('2026-11-01');
  await expect(actual).toHaveValue('');
  await form.getByRole('button',{name:'שמירת רשומה'}).click();
  await expect(month).toHaveValue('2026-11');
  await expect(closing).toContainText('ממתין לק״מ בפועל');
  await expect(page.locator('[data-cost=fuel]')).toContainText('210');
  await month.fill('2026-10');
  await expect(journal.locator('.journal-row')).toHaveCount(1);
  await expect(page.locator('[data-cost=fuel]')).toContainText('70');
  await page.getByRole('button',{name:'הוספת תדלוק',exact:true}).click();
  await form.getByLabel('תאריך תדלוק').fill('2026-09-01');
  await expect(actual).toHaveCount(0);
  await page.keyboard.press('Escape');
 }finally{await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);await db.query('DELETE FROM "User" WHERE email=$1',[email]);await db.end();}
});
