/* M-Tech Field Intelligence — conservative, model-aware inspection prompts.
 * Suggestions are inspection priorities only; they never create defects or alter scores.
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
  const rules = [
    {id:"underbody",title:"الأرضية وأسفل السيارة",priority:"عالية",why:"تحقق من آثار الرطوبة والصدأ السطحي أو المتقدم، خصوصًا عند نقاط الرفع واللحامات والحواف المكشوفة.",terms:["أرضية","شاسيه","عتب","قنطرة","قواعد","أسفل"]},
    {id:"wheelhouses",title:"بيوت العجل والرفارف الداخلية",priority:"عالية",why:"افحص بطانة الرفرف، الحواف المطوية، نقاط تجمع الطين، وأي اختلاف في طبقة الحماية أو مانع التسرب.",terms:["رفرف","بيت العجل","العجل","بطانة"]},
    {id:"drains",title:"مصارف المياه وحواف الزجاج",priority:"متوسطة",why:"تأكد من خلو فتحات التصريف ومجاري المياه من الانسداد، وابحث عن آثار رطوبة أو صدأ حول الحواف.",terms:["زجاج","سقف","فتحة","شنطة","أرضية الشنطة"]},
    {id:"sills",title:"العتب والقوائم ونقاط اللحام",priority:"عالية",why:"راجع الفواصل واللحامات الداخلية وحواف العتب والقوائم، مع التمييز بين آثار المصنع والإصلاح السابق.",terms:["عتب","قايم","قائم","لحام","فاصل","قائمة"]},
    {id:"enginebay",title:"حوض المحرك والبطاحات",priority:"متوسطة",why:"افحص قواعد البطاحات، نقاط تثبيت المساعدين، اللحامات، ومناطق تجمع المياه أو الأملاح.",terms:["حوض","بطاحات","مساعد","صدر","واجهة"]},
    {id:"rear",title:"أرضية الشنطة والجزء الخلفي",priority:"متوسطة",why:"ارفع فرش الشنطة إن أمكن وافحص تجويف الاستبن، اللحامات، الزوايا، ومصارف المياه.",terms:["شنطة","استبن","خلفي","قرن الشاسيه"]}
  ];
  function build(fields) {
    const f=fields||{}, model=clean(f.carModel), year=Number(String(f.modelYear||"").replace(/[^0-9٠-٩۰-۹]/g,"")
      .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)));
    const originRaw=clean(f.originRegion), zincRaw=clean(f.zincProfile);
    const origin=({
      asian_japanese:"آسيوي — ياباني",asian_korean:"آسيوي — كوري",chinese:"صيني",
      european:"أوروبي",american:"أمريكي",malaysian:"ماليزي",hybrid_ev:"هايبرد / كهربائي",
      russian_other:"روسي / منشأ آخر",other:"غير محدد"
    })[originRaw]||originRaw;
    const zinc=({
      full:"زنك كامل بالسيارة",doors_only:"أربع أبواب فقط",
      none:"غير مطبق من المصنع",manual:"تحديد يدوي بواسطة الفني"
    })[zincRaw]||zincRaw;
    const brand=norm(model).split(" ")[0]||"";
    const out=rules.map((r,i)=>({...r,rank:i+1}));
    const notes=[];
    if(/\\b(electric|ev|phev|bev|tesla|leaf)\\b|atto 3|dolphin|seal|yuan plus|e6|كهربائي|كهربائية|هايبرد/.test(norm(model))) {
      notes.push("لو السيارة كهربائية: افحص غطاء وحماية أرضية البطارية وآثار الخبط أو التآكل من الخارج فقط، ولا تفك أو تلمس مكونات الجهد العالي دون تأهيل وإجراءات عزل معتمدة.");
    }
    if(/sunroof|بانوراما|فتحة سقف/.test(norm(model))) {
      notes.push("بوجود فتحة سقف: اختبر تصريف المياه ومسارات الخراطيم وآثار البلل عند بطانة السقف والقوائم.");
    }
    if(zinc) notes.push("ملف الزنك المختار: "+zinc+". قارن قراءة الجهاز بمرجع هذا الطراز، ولا تعتبر غياب الزنك عيبًا إلا إذا كان وجوده مثبتًا كمواصفة مصنع لهذا الجزء.");
    if(origin) notes.push("منشأ السيارة المسجل: "+origin+". استخدمه كسياق فقط ولا تستنتج وجود صدأ أو غياب جلفنة من المنشأ وحده.");
    if(Number.isInteger(year)&&year>=1980) notes.push("سنة الصنع "+year+": راعِ العمر وظروف الاستخدام والتخزين عند تفسير آثار التآكل، ولا تخصم بسبب العمر وحده.");
    return {model,year:Number.isInteger(year)?year:null,checks:out,notes,disclaimer:"هذه توجيهات فحص احتمالية وليست تشخيصًا أو إثباتًا لعيب. لا تُسجل أي ملاحظة ولا تغيّر التقييم إلا بعد معاينة الفني وتوثيقه."};
  }
  global.MTechInspectionIntel={build};
})(window);
