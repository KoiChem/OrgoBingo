// Run with Playwright MCP browser_run_code_unsafe(filename: "tests/settings.browser.js").
// Uses an in-memory editing baseline; GitHub save behavior is tested separately.
async (page) => {
  await page.setViewportSize({width:1024,height:768});
  await page.locator('#settings').click();
  await page.locator('#master-tab').click();
  await page.evaluate(() => {
    baseline={sha:'fixture',tree:'fixture',compounds:structuredClone(data.compounds),sets:structuredClone(data.sets),categories:structuredClone(data.categories)};
    renderSettings();
  });
  await page.locator('#master-rows button').first().click();
  const masterFilters=page.locator('#master-filters');
  const masterRows=page.locator('#master-rows tr');
  const groups=masterFilters.getByRole('button',{name:/^官能基・構造の分類：/});
  const tags=masterFilters.getByRole('button',{name:/^タグ：/});
  const allRows=await masterRows.count();
  const skeleton=masterFilters.getByRole('group',{name:'骨格分類'});
  const aromatic=skeleton.getByRole('checkbox',{name:'芳香族',exact:true});
  const aliphatic=skeleton.getByRole('checkbox',{name:'脂肪族',exact:true});
  for(const width of [1024,375]){
    await page.setViewportSize({width,height:768});
    const [keyword,first,second]=await Promise.all([
      masterFilters.getByRole('searchbox').boundingBox(),
      aromatic.locator('..').boundingBox(),
      aliphatic.locator('..').boundingBox()
    ]);
    if(!keyword||!first||!second||Math.abs(keyword.y-first.y)>1||first.y!==second.y||
      first.x-keyword.x-keyword.width<7||second.x-first.x-first.width<7||second.x+second.width>width)
      throw Error('Skeleton filters in the first row at '+width+'px');
  }
  await aromatic.check();
  const aromaticIds=await page.evaluate(()=>data.compounds.filter(c=>c.skeletonCategory==='芳香族').map(c=>c.id));
  if(JSON.stringify(await masterRows.locator('small').allTextContents())!==JSON.stringify(aromaticIds))throw Error('Aromatic filter');
  await aliphatic.check();
  if(await masterRows.count()!==allRows)throw Error('Combined skeleton filters');
  await aromatic.uncheck();
  if(await masterRows.count()!==allRows-aromaticIds.length)throw Error('Aliphatic filter');
  await aliphatic.uncheck();
  if(await masterRows.count()!==allRows)throw Error('Cleared skeleton filter');
  await page.setViewportSize({width:1024,height:768});
  async function checkModal(trigger,title,axis,value){
    await trigger.click({timeout:3000});
    const modal=page.getByRole('dialog',{name:title,exact:true});
    const choices=modal.getByRole('checkbox');
    const total=await page.evaluate(key=>data.categories[key].length,axis);
    if(await choices.count()!==total)throw Error(title+' options');
    await modal.getByRole('button',{name:'全選択',exact:true}).click();
    if(await modal.locator('input:checked').count()!==total||await masterRows.count()!==allRows)throw Error(title+' select all draft');
    await modal.getByRole('button',{name:'選択解除',exact:true}).click();
    if(await modal.locator('input:checked').count())throw Error(title+' clear draft');
    await modal.getByRole('checkbox',{name:value,exact:true}).check();
    await modal.getByRole('button',{name:'適用',exact:true}).click();
    const matches=await page.evaluate(({axis,value})=>data.compounds.filter(c=>c[axis].includes(value)).map(c=>c.id),{axis,value});
    const shown=await masterRows.locator('small').allTextContents();
    if(!matches.length||JSON.stringify(shown)!==JSON.stringify(matches)||!(await trigger.textContent()).includes('1件'))throw Error(title+' applied results');
    await trigger.click();
    if(!await modal.getByRole('checkbox',{name:value,exact:true}).isChecked())throw Error(title+' reopened selection');
    await modal.getByRole('button',{name:'選択解除',exact:true}).click();
    await page.keyboard.press('Escape');
    if(await modal.isVisible()||await masterRows.count()!==matches.length||!await trigger.evaluate(el=>el===document.activeElement))throw Error(title+' escape and focus');
    await trigger.click();
    await modal.getByRole('button',{name:'選択解除',exact:true}).click();
    await modal.getByRole('button',{name:'適用',exact:true}).click();
    if(await masterRows.count()!==allRows)throw Error(title+' clear results');
  }
  await checkModal(groups,'官能基・構造の分類','functionalGroups','アルコール');
  await checkModal(tags,'タグ','tags','高分子');
  await page.locator('#compound-editor input[type=text]').first().fill('編集確認');
  await page.locator('#compound-editor input[type=text]').nth(1).click();
  const checks=await page.evaluate(() => {
    const assert=(value,message)=>{if(!value)throw Error(message);};
    assert(document.querySelectorAll('#settings-dialog select').length===0,'Visible settings choices');
    assert(document.querySelectorAll('#compound-editor input[type=radio]').length===data.categories.skeletonCategories.length,'Skeleton radio choices');
    assert(data.compounds[0].nameJa==='編集確認'&&masterEditing===data.compounds[0].id,'Detail edit and selection preserved');
    const set=findSet(editing),order=[...set.compoundIds],previous=structuredClone(onOff),print=window.OrgoPrint;
    try{
      setActive(set.id,order[0],false);filterState.set.sort='nameJa';filterState.set.query='メタ';renderSettings();
      assert(JSON.stringify(order)===JSON.stringify(set.compoundIds),'Display sorting preserves registered order');
      let result;window.OrgoPrint={open:(items,options)=>result={ids:items.map(c=>c.id),options}};
      document.querySelector('#print-set').click();
      assert(JSON.stringify(result.ids)===JSON.stringify(order),'Print ignores search and sort');
      assert(!result.options.enabledIds.includes(order[0]),'Print preserves enabled selection');
      document.querySelector('#print-master').click();
      assert(result.ids.length===data.compounds.length&&result.options.mode==='master','Print full master');
    }finally{
      window.OrgoPrint=print;onOff=previous;saveOnOff();data.compounds=structuredClone(baseline.compounds);baseline=null;filterState.master.functionalGroups=[];filterState.set.query='';filterState.set.sort='original';renderSettings();
    }
    return 7;
  });
  await page.setViewportSize({width:768,height:1024});
  const geometry=await page.locator('#settings-dialog').evaluate(d=>({dialogWidth:d.offsetWidth,editorWidth:d.querySelector('#compound-editor').offsetWidth,listWidth:d.querySelector('.master-list').offsetWidth,overflow:document.documentElement.scrollWidth>innerWidth}));
  if(geometry.overflow||geometry.editorWidth<340||geometry.listWidth<240)throw Error('Tablet portrait geometry');
  await page.locator('[data-close=settings-dialog]').click();
  return {checks,geometry};
}
