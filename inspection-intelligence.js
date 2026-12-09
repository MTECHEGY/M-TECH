/* M-Tech Field Intelligence — model-aware, conservative technician guidance.
 * Priorities are inspection prompts, never automatic defect findings or score deductions.
 * Model/trim construction must be confirmed by VIN, factory data or physical inspection.
 */
(function (global) {
  "use strict";
  const clean = v => String(v == null ? "" : v).trim();
  const norm = v => clean(v).toLowerCase()
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
    .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776))
    .replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي")
    .replace(/[\u064B-\u065F\u0670ـ]/g,"")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g," ").replace(/\s+/g," ").trim();
  const has = (s,re) => re.test(s);
  const baseChecks = [
    {id:"front_structure",title:"الحوض والواجهة الأمامية",priority:"عالية",area:"البطاحات، صدر السيارة، قواعد الردياتير، نقاط تثبيت المقصات",why:"راجع تماثل الجانبين، آثار الشد أو اللحام، اختلاف السيلر، طيات الصاج، ومسامير الرفارف والواجهة. قارن يمين/شمال ولا تعتمد على شكل الدهان وحده.",terms:["حوض","بطاحات","صدر","واجهة","قواعد الردياتير"]},
    {id:"chassis_rails",title:"فرد الشاسيه الأمامية والخلفية",priority:"عالية",area:"نهايات الشاسيه، نقاط الرفع، قواعد التعليق، مناطق اللحام",why:"ابحث عن تجعيد أو فرد أو قطع وتركيب، لحامات غير منتظمة، اختلاف طبقة الحماية، أو آثار رفع خاطئ. افحص التماثل بين الناحيتين.",terms:["شاسيه","فردة","قرن","قنطرة","نقطة رفع"]},
    {id:"pillars_sills",title:"القوائم والعتب واللحامات",priority:"عالية",area:"قوائم A/B/C، العتب الداخلي والخارجي، أطراف السقف",why:"افحص نقاط اللحام الأصلية، استمرارية السيلر، آثار القطع أو السحب، التموجات الداخلية، واختلاف الفواصل. لا تعتبر اختلافًا منفردًا دليلاً كافيًا على حادث.",terms:["قايم","قائم","قوائم","عتب","سقف","لحام"]},
    {id:"wheel_arches",title:"بيوت العجل والرفارف الداخلية",priority:"عالية",area:"حواف الرفارف، بطانات العجل، تجاويف تجمع الطين",why:"نظّف موضع الرؤية قدر الإمكان، وافحص الحواف المطوية، آثار خبطة العجل، الشروخ في مانع التسرب، الصدأ أسفل البطانة، واختلاف طبقة الحماية.",terms:["رفرف","بيت العجل","بطانة","عجل"]},
    {id:"underbody_corrosion",title:"البرومة والتآكل أسفل السيارة",priority:"عالية",area:"الأرضية، العتب، نقاط الرفع، قواعد التعليق، اللحامات المكشوفة",why:"ميّز بين صدأ سطحي على طبقة خارجية وصدأ نافذ أو انتفاخ طبقات الصاج. ركّز على حواف التصريف ومناطق احتجاز الطين والمياه، ولا تصدر حكمًا من لون السطح فقط.",terms:["أرضية","أسفل","شاسيه","عتب","قواعد","قنطرة"]},
    {id:"rear_floor",title:"أرضية الشنطة والجزء الخلفي",priority:"متوسطة",area:"تجويف الاستبن، الزوايا الخلفية، نهايات الشاسيه، لحامات الخلفية",why:"ارفع الفرش عند السماح وافحص آثار مياه أو صدأ، تموجات أرضية الشنطة، لحامات غير مصنعّية، وآثار إصلاح خلفي أو تغيير باب الشنطة.",terms:["شنطة","استبن","خلفي","قرن الشاسيه"]},
    {id:"water_drainage",title:"مصارف المياه وآثار التسريب",priority:"متوسطة",area:"أسفل الزجاج، مجاري الأبواب، فتحات التصريف، أرضية الصالون والشنطة",why:"ابحث عن انسداد المصارف، ترسبات، رائحة رطوبة، آثار مياه أسفل الفرش، وصدأ حول نقاط دخول الأسلاك. لا تكتفِ بجفاف السطح وقت الفحص.",terms:["زجاج","سقف","فتحة","شنطة","أرضية"]},
    {id:"engine_mounts",title:"قواعد المحرك والتعليق",priority:"متوسطة",area:"قواعد المحرك والفتيس، قواعد المساعدين، مسامير الحوامل",why:"راجع آثار فك حديث أو عدم تماثل أو شرخ حول نقاط التثبيت، مع فحص تسريب السوائل وحالة الجلب. لا تحكم على القاعدة من الاهتزاز وحده.",terms:["محرك","موتور","فتيس","مساعد","قاعدة"]},
    {id:"transmission_general",title:"ناقل الحركة — فحص أساسي",priority:"عالية",area:"اختبار بارد وساخن، التعشيق، بيانات الأعطال وLive Data",why:"حدد نوع الفتيس أولاً، ثم راقب التأخير والنتش والانزلاق والأصوات وحرارة التشغيل. راجع مستوى/حالة الزيت بالطريقة المعتمدة لهذا الناقل، ولا تشخّصه من تجربة قصيرة وحدها.",terms:["فتيس","ناقل حركة","جير"]},
    {id:"panel_dents",title:"الخبطات والتطبيقات والتموجات",priority:"عالية",area:"خطوط جسم الأبواب والرفارف والكبوت والسقف وباب الشنطة والحواف السفلية",why:"افحص انعكاس الضوء على سطح الصاج، استقامة خطوط التصميم، انتظام الفواصل، آثار الطرق أو السحب، اختلاف الميكرون، ورذاذ الدهان خلف الحواف. افحص الجهة المقابلة للمقارنة، ولا تعتبر الخدش أو خبطة سطحية دليلًا على إصلاح هيكلي.",terms:["خبطة","تطبيق","بعجة","تموج","باب","رفرف","كبوت","سقف"]},
    {id:"fasteners_panels",title:"المسامير والفواصل وآثار الفك",priority:"متوسطة",area:"مفصلات الأبواب، الكبوت، الشنطة، الرفارف، أقفال الأبواب",why:"قارن علامات المفاتيح، ترتيب الورنيش حول المسامير، انتظام الفواصل، وتاريخ الزجاج عند الحاجة. الفك قد يكون صيانة عادية؛ اربطه بباقي الأدلة.",terms:["مسمار","فاصل","باب","كبوت","شنطة"]}
  ];
  const modelRules = [
    {id:"psa_materials",re:/(?:3008|5008|508|c5 aircross|سي 5 ايركروس|grandland|جراند لاند)/,title:"خامات الهيكل — عائلة PSA وبعض الطرازات المشتركة",priority:"عالية",area:"الكبوت والرفارف الأمامية وباب الشنطة",why:"توجد أجيال/فئات من هذه العائلة تستخدم ألومنيومًا في بعض الأجزاء الأمامية ومواد مركبة في باب الشنطة. تحقق من سنة الجيل والفئة ورقم VIN، ثم استخدم وضع NFe للألومنيوم والفحص البصري/UV للكمبوزيت؛ لا تفترض الخامة من اسم الموديل وحده.",verify:"تأكيد الخامة حسب الفئة والسنة قبل اعتماد قراءة الميكرون أو الزنك.",kind:"construction"},
    {id:"cvt_models",re:/(?:qashqai|قشقاي|juke|جوك|sentra|سنترا|x trail|اكس تريل|mitsubishi|ميتسوبيشي)/,title:"ناقل الحركة — تحقق من نوع الفتيس قبل الاختبار",priority:"عالية",area:"الفتيس، قواعده، بيانات Live Data وتجربة الطريق",why:"بعض نسخ هذه الطرازات تأتي بناقل CVT وأخرى قد تختلف حسب السنة والسوق. حدد النوع الفعلي أولاً، ثم اختبر التعشيق باردًا وساخنًا، تأخر الاستجابة، الانزلاق أو الأزيز، وسجل الأكواد وبيانات الحرارة/النسبة إن كانت متاحة.",verify:"لا تنسب عيب CVT للطراز قبل مطابقة سنة الصنع والفئة ورمز ناقل الحركة.",kind:"powertrain"},
    {id:"dct_models",re:/(?:octavia|اوكتافيا|golf|جولف|passat|باسات|tiguan|تيجوان|jetta|جيتا|leon|ليون|superb|سوبيرب)/,title:"ناقل DSG/DCT — فحص مطابق للنسخة",priority:"عالية",area:"الفتيس، القابض، وحدة التحكم، قواعد المحرك والفتيس",why:"تختلف نواقل الحركة بين الأجيال والفئات. تحقق من رمز الفتيس أولاً، ثم اختبر النقلات الباردة والساخنة والزحف والرجوع، واقرأ الأعطال وبيانات القابض/الحرارة والتكيفات إذا كان جهاز الفحص يدعمها.",verify:"لا تفترض وجود DSG في كل فئات أو سنوات هذا الاسم التجاري.",kind:"powertrain"},
    {id:"premium_aluminum",re:/(?:mercedes|مرسيدس|bmw|بي ام|audi|اودي|porsche|بورش|range rover|رينج روفر|land rover|لاند روفر|jaguar|جاكوار|volvo|فولفو|tesla|تيسلا)/,title:"القطع غير الحديدية في الفئات الأعلى",priority:"متوسطة",area:"الكبوت والرفارف والأبواب وباب الشنطة",why:"قد تختلف خامة القطع بين الفئات والسنوات؛ اختبر استجابة المغناطيس وتأكد من إعداد جهاز NFe عند ثبوت الألومنيوم، ولا تعتبر عدم قراءة الزنك على الألومنيوم أو الكمبوزيت عيبًا.",verify:"الخامة تُثبت لكل قطعة على حدة؛ لا تعمم خامة جزء على السيارة كلها.",kind:"construction"},
    {id:"ev_hybrid",re:/(?:electric|\bev\b|phev|bev|tesla|leaf|atto 3|dolphin|seal|yuan plus|e6|byd|zeekr|زيكر|كهربائي|كهربائية|هايبرد|هجين|ioniq|ايونيك|mg4)/,title:"منظومة الهايبرد/الكهرباء",priority:"عالية",area:"قاع السيارة وغطاء البطارية ونقاط التثبيت ونظام التبريد",why:"افحص من الخارج آثار الخبط أو الانبعاج أو التآكل حول غطاء حزمة البطارية، قواعدها، ومسارات التبريد الظاهرة، واقرأ أكواد النظام بوسيلة متوافقة. لا تفك أو تلمس موصلات الجهد العالي دون تأهيل وإجراءات عزل معتمدة.",verify:"تأكيد نوع المنظومة وإجراءات الشركة قبل أي تدخل؛ الفحص هنا بصري/تشخيصي آمن فقط.",kind:"safety"}
  ];
  function currentGuidance(fields, item, checks) {
    if (!item || !item.id) return null;
    const id=String(item.id), name=clean(item.name);
    const find=(...ids)=>checks.find(c=>ids.includes(c.id));
    const map={
      front_core_support:["front_structure"],
      engine_bay:["front_structure","engine_mounts"],
      chassis_leg_fr:["chassis_rails","underbody_corrosion"],
      chassis_leg_fl:["chassis_rails","underbody_corrosion"],
      chassis_leg_rr:["chassis_rails","underbody_corrosion"],
      chassis_leg_rl:["chassis_rails","underbody_corrosion"],
      pillar_fr:["pillars_sills"],pillar_fl:["pillars_sills"],
      pillar_mr:["pillars_sills"],pillar_ml:["pillars_sills"],
      pillar_rr:["pillars_sills"],pillar_rl:["pillars_sills"],
      sill_r:["pillars_sills","underbody_corrosion"],sill_l:["pillars_sills","underbody_corrosion"],
      trunk_floor:["rear_floor","underbody_corrosion"],
      engine_cond:["engine_mounts"],transmission_cond:["cvt_models","dct_models","transmission_general"],
      ext_hood:["panel_dents","psa_materials","premium_aluminum"],ext_fr_fender:["panel_dents","psa_materials","premium_aluminum"],
      ext_fl_fender:["panel_dents","psa_materials","premium_aluminum"],ext_trunk:["panel_dents","psa_materials"],
      ext_fr_door:["panel_dents","premium_aluminum"],ext_fl_door:["panel_dents","premium_aluminum"],
      ext_rr_door:["panel_dents","premium_aluminum"],ext_rl_door:["panel_dents","premium_aluminum"]
    };
    const candidates=(map[id]||[]).map(x=>find(x)).filter(Boolean);
    const generic = /باب|رفرف|كبوت|شنطة|قائم|عتب|شاسيه|حوض|موتور|فتيس|أرضية|بطاحة|قنطرة/i.test(name);
    if (!candidates.length && !generic) return null;
    const chosen=candidates[0]||find("fasteners_panels","underbody_corrosion");
    if (!chosen) return null;
    let extra="";
    if (/^ext_/.test(id)) extra="تأكد أولًا من خامة القطعة (حديد/ألومنيوم/كمبوزيت) قبل تفسير الميكرون أو الزنك.";
    if (/^pillar_|^sill_|^chassis_leg_|^trunk_floor/.test(id)) extra="صوّر أي أثر غير طبيعي، وقارن الجهة المقابلة قبل تحديد شدة الضرر.";
    if (id==="transmission_cond") extra="حدد نوع ورمز ناقل الحركة من بيانات السيارة قبل تطبيق أي قائمة أعطال خاصة.";
    return {title:"تركيز الفحص الحالي: "+name,area:chosen.area,why:chosen.why,extra,modelHint:candidates.find(x=>x.modelSpecific)?.title||""};
  }
  function build(fields, currentItem) {
    const f=fields||{}, model=clean(f.carModel), q=norm(model);
    const yearDigits=String(f.modelYear||"").replace(/[^0-9٠-٩۰-۹]/g,"")
      .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
      .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
    const year=Number(yearDigits), validYear=Number.isInteger(year)&&year>=1980&&year<=new Date().getFullYear()+1;
    const originRaw=clean(f.originRegion), zincRaw=clean(f.zincProfile);
    const origin=({asian_japanese:"آسيوي — ياباني",asian_korean:"آسيوي — كوري",chinese:"صيني",european:"أوروبي",american:"أمريكي",malaysian:"ماليزي",hybrid_ev:"هايبرد / كهربائي",russian_other:"روسي / منشأ آخر",other:"غير محدد"})[originRaw]||originRaw;
    const zinc=({full:"زنك كامل بالسيارة",doors_only:"أربع أبواب فقط",none:"غير مطبق من المصنع",manual:"تحديد يدوي بواسطة الفني"})[zincRaw]||zincRaw;
    const checks=baseChecks.map((r,i)=>({...r,rank:i+1,modelSpecific:false}));
    const notes=[];
    for(const r of modelRules) if((r.id==="ev_hybrid"&&originRaw==="hybrid_ev")||has(q,r.re)) checks.unshift({...r,rank:0,modelSpecific:true});
    if(/sunroof|بانوراما|فتحة سقف|فتحة/.test(q)) {
      checks.unshift({id:"sunroof_drains",title:"فتحة السقف البانورامية ومصارفها",priority:"عالية",area:"مجاري السقف والخراطيم والقوائم وبطانة السقف",why:"اختبر حركة الفتحة وإحكامها، وافحص مسارات التصريف وآثار البلل عند القوائم والفرش. لا تصب مياهًا بكميات كبيرة داخل المقصورة أثناء الفحص.",verify:"وجود فتحة سقف لا يعني وجود تسريب؛ يلزم اختبار فعلي آمن.",kind:"water",modelSpecific:true});
    }
    if(validYear && new Date().getFullYear()-year>=10) {
      notes.push("عمر السيارة "+(new Date().getFullYear()-year)+" سنة: ارفع أولوية فحص البرومة عند نقاط الرفع والعتب والأرضية وبيوت العجل وتجويف الاستبن. العمر وحده ليس عيبًا ولا يسبب خصمًا.");
    }
    if(zincRaw==="none") notes.push("ملف الزنك: غير مطبق من المصنع حسب البيانات المختارة. لا تسجل غياب الزنك كعيب؛ اعتمد على الميكرون واللحامات وUV، وتحقق من مواصفة الجزء عند الشك.");
    else if(zincRaw==="doors_only") notes.push("ملف الزنك: الأبواب الأربعة فقط حسب البيانات المختارة. اختبر الأبواب في نطاقها، ولا تعمم وجود الزنك على باقي الجسم.");
    else if(zincRaw==="manual") notes.push("ملف الزنك مضبوط يدويًا: لا تعتمد أي نتيجة مصنع قبل توثيق الأجزاء المتوقع جلفنتها لهذا الطراز.");
    else if(zincRaw==="full") notes.push("ملف الزنك: كامل السيارة حسب البيانات المختارة. تحقّق من مواصفة كل جزء وخامته؛ الألومنيوم والكمبوزيت لا يُعاملان كالصاج الحديدي.");
    if(origin) notes.push("المنشأ المسجل: "+origin+". استخدمه كسياق لتحديد مواصفات المصنع فقط؛ لا تستنتج منه وحده وجود صدأ أو غياب جلفنة.");
    if(validYear) notes.push("سنة الصنع "+year+". اربط أي توجيه بحدود الجيل والفئة ورقم VIN، خصوصًا عند اختلاف المكونات بين سنوات الطراز.");
    return {
      model,year:validYear?year:null,
      checks,
      currentFocus:currentGuidance(f,currentItem,checks),
      notes,
      disclaimer:"التوجيهات تحدد أماكن تستحق تركيزًا إضافيًا ولا تثبت وجود عيب. لا تُسجل عيبًا ولا تخصم من التقييم إلا بعد معاينة فعلية وتوثيق. أي معلومة تختلف حسب الفئة/السوق/سنة الجيل يجب تأكيدها برقم VIN أو مواصفة المصنع."
    };
  }
  global.MTechInspectionIntel={build,version:"2.0.0"};
})(window);
