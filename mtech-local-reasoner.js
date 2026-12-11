/* M-Tech Local Reasoner v2.6 — offline, evidence-bound multi-axis engineering synthesis.
 * No network/API, no invented defects/costs, no score or micron/zinc recalculation.
 */
(function(root){
"use strict";
const A=v=>Array.isArray(v)?v:[];
const O=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const S=v=>String(v==null?"":v).replace(/[<>]/g,"").replace(/\s+/g," ").trim();
const U=a=>[...new Set(a.map(S).filter(Boolean))];
const N=v=>{const n=Number(v);return Number.isFinite(n)?n:null};
const has=(s,re)=>re.test(S(s));
const displayName=name=>S(name).replace(/\s*[\(（][^()（）]*[\)）]\s*/g," ").replace(/\s+/g," ").trim()||S(name);
const statusLabel=s=>({red:"غير سليم / حرج",yellow:"ملاحظة تحتاج متابعة",green:"سليم حسب التسجيل",blue:"تم الفحص المتقدم"}[S(s).toLowerCase()]||S(s)||"غير مسجل");
const severity=(status,note,tags)=>{
 const st=S(status).toLowerCase();
 // The recorded inspection status is authoritative: a green result must not become a defect because its descriptive note contains words such as weld, leak, or UV.
 if(/^(green|سليم|جيد|طبيعي)/.test(st))return 0;
 if(/^(red|حرج|خطر)/.test(st))return 3;
 const t=[status,note,...A(tags)].join(" ").toLowerCase();
 if(/red|حرج|خطر|تالف|لا يعمل|لا تعمل|تسريب شديد|سخونة|دخان|بخرة|خلط مياه|كسر|قطع|لحام|تغيير شاسيه|تلف/.test(t))return 3;
 if(/yellow|ملاحظة|يحتاج|ضعيف|متوسط|مرتفع|رش|معجون|فك|صوت|اهتزاز|تسريب|ترشيح|تآكل|تغيير قريب/.test(t))return 2;
 return 1;
};
const tests={
 engine:"فحص مستوى وحالة الزيت والتسريبات، قراءة Live Data وFuel Trim وحرارة التشغيل، ثم اختبار ضغط/تسريب أو اختبار ميكانيكي مناسب حسب العرض المثبت.",
 transmission:"قراءة وحدات الفتيس وبيانات الحرارة والتعشيق، مراجعة حالة/مستوى الزيت حسب إجراء الشركة، وتجربة طريق لتوثيق توقيت النقلات والعرض.",
 brakes:"قياس سمك التيل والأقراص وفحص التسريب، واختبار كفاءة الفرامل وABS؛ لا يُستبدل جزء قبل القياس.",
 suspension:"فحص الخلوص والجلود والمساعدين على رافعة، ثم تجربة طريق لتأكيد الصوت أو الاهتزاز المسجل.",
 steering:"فحص الخلوص والتسريب ومكونات التوجيه وقراءة EPS إن وجدت، ثم اختبار تشغيل/طريق.",
 electrical:"اختبار البطارية تحت الحمل وقياس جهد الشحن وهبوط الجهد وفحص الدائرة المرتبطة بالملاحظة.",
 cooling:"اختبار ضغط دورة التبريد وهي باردة، وفحص مستوى السائل والتسريبات وعمل المراوح وحرارة التشغيل.",
 tires:"قياس عمق النقشة وضغط الإطارات وفحص التآكل غير المنتظم وحالة كل إطار على حدة.",
 body:"مراجعة موضع الملاحظة المحدد بصريًا ومطابقته بالصور والفواصل وآثار الفك أو الإصلاح؛ لا يُستنتج حادث من مؤشر منفرد.",
 ac:"قياس حرارة هواء الفتحات وضغطي الدائرة العالي والمنخفض والتحقق من تشغيل الضاغط والمراوح والتحكم.",
 lighting:"اختبار التشغيل والمحاذاة والتثبيت والتوصيلات وتوثيق موضع الكسر أو الضعف."
};
function testFor(name,text){
 const t=(name+" "+text).toLowerCase();
 if(/تكييف|مكيف|air.?condition|كمبروسر/.test(t))return tests.ac;
 if(/فتيس|ناقل|جيربوكس|transmission|gearbox/.test(t))return tests.transmission;
 if(/محرك|موتور|engine|زيت المحرك/.test(t))return tests.engine;
 if(/فرامل|تيل|طنابير|abs|brake/.test(t))return tests.brakes;
 if(/عفشة|مساعد|مقص|جلب|suspension/.test(t))return tests.suspension;
 if(/دركسيون|باور|توجيه|steering/.test(t))return tests.steering;
 if(/بطارية|دينامو|شحن|كهرباء|starter|electrical/.test(t))return tests.electrical;
 if(/تبريد|حرارة|ردياتير|مياه|cooling/.test(t))return tests.cooling;
 if(/كاوتش|إطار|اطارات|إطارات|tire/.test(t))return tests.tires;
 if(/دهان|رش|سمكرة|هيكل|شاسيه|قائم|سقف|باب|رفرف|body|paint|زنك/.test(t))return tests.body;
 if(/تكييف|مكيف|air.?condition|كمبروسر/.test(t))return tests.ac;
 if(/زجاج|فانوس|إضاءة|نور|lamp|light/.test(t))return tests.lighting;
 return "إعادة فحص البند بالطريقة المناسبة لنوعه، وتوثيق القياس أو الاختبار الذي يؤكد الملاحظة قبل اعتماد قرار إصلاح أو تفاوض.";
}
function analyze(payload){
 const p=O(payload),v=O(p.vehicle),l=O(p.localEvaluation),scan=O(p.computerScan),insp=O(p.inspection);
 const model=S(v.carModel)||"لم يُحدد الموديل",year=N(v.modelYear),km=N(v.carKm);
 const score=N(l.score),coverage=N(l.coveragePct),confidence=N(l.confidencePct);
 const deductions=A(l.deductions),priorities=A(l.repairPriorities),correlations=A(l.correlations),zinc=A(l.zincAlerts);
 const coreParts=A(l.coreParts);
 const CORE_IDS=new Set(["engine_cond","transmission_cond","pillar_rr","pillar_mr","pillar_fr","pillar_fl","pillar_ml","pillar_rl","sill_r","sill_l","chassis_leg_fr","chassis_leg_fl","chassis_leg_rr","chassis_leg_rl","front_core_support","engine_bay","trunk_floor"]);
 const coreStatus=x=>S(x&&x.status).toLowerCase();
 const coreMatched=coreParts.filter(x=>coreStatus(x)==="green"||/^(سليم|مطابق|جيد|طبيعي)/.test(coreStatus(x)));
 const coreFlagged=coreParts.filter(x=>/^(yellow|red|ملاحظة|غير سليم|حرج|خطر)/.test(coreStatus(x)));
 const coreRedParts=coreParts.filter(x=>/^(red|غير سليم|حرج|خطر)/.test(coreStatus(x)));
 const coreAdvanced=coreParts.filter(x=>coreStatus(x)==="blue");
 const coreUninspected=coreParts.filter(x=>!coreStatus(x));
 const coreAllMatched=coreParts.length>0&&coreUninspected.length===0&&coreFlagged.length===0&&coreAdvanced.length===0&&coreMatched.length===coreParts.length;
 const coreAssessment=coreParts.length?(coreAllMatched?"الأجزاء الجوهرية مطابقة للسوق المصري وفق نتيجة الفحص المسجلة ("+coreMatched.length+" جزءًا)؛ لم يُعد المحرك فحصها أو تغيير حكمها.":"الأجزاء الجوهرية المسجلة: "+coreMatched.length+" مطابقة حسب التسجيل، "+coreFlagged.length+" بها ملاحظات، "+coreAdvanced.length+" عليها حالة فحص متقدم دون اعتمادها تلقائيًا كمطابقة، "+coreUninspected.length+" غير مفحوصة."):"لم تُمرر بيانات ملخص الأجزاء الجوهرية إلى محرك التحليل؛ لا يصدر حكمًا مستقلًا عليها.";
 const codes=U([...A(scan.dtcCodes),...A(scan.coreEngineDtcCodes),...A(scan.transmissionDtcCodes),...A(scan.minorSensorDtcCodes)]);
 const entries=Object.entries(insp),records=[],issues=[],missing=[],green=[],blue=[];
 for(const [id,raw] of entries){
  const x=O(raw),name=S(x.name)||id,st=S(x.status).toLowerCase(),note=S(x.note),tags=U(A(x.tags)),dtcs=U(A(x.dtcCodes));
  if(!st&&!note&&!tags.length&&!dtcs.length&&!x.microns&&!x.zincPresent) {missing.push(name);continue}
  const sev=severity(st,note,tags),desc=[note,tags.join("، "),dtcs.join("، ")].filter(Boolean).join(" — ");
  const r={id,name,status:st,statusText:statusLabel(st),note,tags,dtcs,description:desc,severity:sev,section:S(x.section),microns:S(x.microns),panelMaterial:S(x.panelMaterial),zincPresent:x.zincPresent};
  records.push(r);
  if(sev>=2)issues.push(r);else if(st==="green"||/green|سليم/.test(st))green.push(r);else if(st==="blue")blue.push(r);
 }
 const priorityIsGreen=x=>{const h=[S(x.tier),S(x.items),S(x.action)].join(" ");return records.some(r=>r.severity===0&&(h.includes(r.name)||r.name.includes(S(x.items))))};
 const activePriorities=priorities.map(O).filter(x=>!priorityIsGreen(x));
 const priorityText=activePriorities.map(x=>[S(x.tier),S(x.items),S(x.action)].filter(Boolean).join(" — ")).filter(Boolean);
 const deductionText=deductions.map(x=>{x=O(x);return [S(x.title),S(x.reason)].filter(Boolean).join(" — ")}).filter(Boolean);
 const correlationText=correlations.map(x=>{x=O(x);return [S(x.title),S(x.priority),S(x.details)].filter(Boolean).join(" — ")}).filter(Boolean);
 const issueLines=issues.map(x=>displayName(x.name)+" — "+x.statusText+(x.note?"؛ "+x.note:""));
 const coreIssues=issues.filter(x=>CORE_IDS.has(x.id));
 const STRUCTURAL_IDS=new Set(["pillar_rr","pillar_mr","pillar_fr","pillar_fl","pillar_ml","pillar_rl","sill_r","sill_l","chassis_leg_fr","chassis_leg_fl","chassis_leg_rr","chassis_leg_rl","front_core_support","engine_bay","trunk_floor"]);
 const structuralIssues=issues.filter(x=>STRUCTURAL_IDS.has(x.id));
 const cosmeticIssues=issues.filter(x=>/^ext_|باب|رفرف|كبوت|اكصدام|إكصدام|دهان|رش|سمكرة|سقف|شنطة خارجية/i.test(x.id+" "+x.name));
 const safety=issues.filter(x=>/فرامل|abs|airbag|srs|وسادة|توجيه|دركسيون|إطار|كاوتش/i.test(x.name+" "+x.description)||STRUCTURAL_IDS.has(x.id));
 const engine=issues.filter(x=>/محرك|موتور|engine|زيت|حرارة المحرك|سخونة المحرك|نظام تبريد المحرك/i.test(x.name+" "+x.description));
 const trans=issues.filter(x=>/فتيس|ناقل|جيربوكس|transmission/i.test(x.name+" "+x.description));
 const body=structuralIssues;
 const electrical=issues.filter(x=>/بطارية|دينامو|كهرباء|كمبيوتر|obd|كهرب/i.test(x.name+" "+x.description));
 const links=[];
 if(engine.length&&codes.length)links.push("توجد ملاحظات مسجلة بمجموعة المحرك مع أكواد كمبيوتر؛ يلزم مطابقة كل كود مع الوحدة وبيانات Freeze Frame والقراءات الحية. الكود وحده لا يثبت تلف قطعة.");
 if(trans.length&&A(scan.transmissionDtcCodes).length)links.push("توجد ملاحظة بالفتيس وأكواد مسجلة بناقل الحركة؛ تُراجع علاقة العرض بالكود وحرارة الزيت والتعشيق قبل تقدير الإصلاح.");
 if(safety.length)links.push("توجد ملاحظات ضمن أنظمة السلامة/التحكم أو الهيكل؛ تُعامل كأولوية تحقق قبل الاستخدام أو الشراء، وفق نوع البند ونتيجة اختباره.");
 if(body.length)links.push("توجد ملاحظة في جزء جوهري من الهيكل مسجلة بالتقرير؛ تُراجع النقطة المحددة وصورها وآثار الإصلاح وقياسات الفحص قبل قرار الشراء.");
 if(cosmeticIssues.length)links.push("توجد ملاحظات في أجزاء خارج قائمة الأجزاء الجوهرية؛ تُعامل كملاحظات شكلية منفصلة ولا تُصنّف وحدها كضرر شاسيه أو ضرر هيكلي جوهري.");
 if(electrical.length&&codes.length)links.push("تُراجع ملاحظات الكهرباء مع جهد البطارية والشحن والتغذية والأرضي قبل إدانة وحدة إلكترونية.");
 if(!links.length&&correlationText.length)links.push(...correlationText);
 const market=O(p.marketPrice),marketLine=market.found?
 "مقارنة السوق المحفوظة: من "+Number(market.low||0).toLocaleString("en-US")+" إلى "+Number(market.high||0).toLocaleString("en-US")+" جنيه، ومتوسط مرجعي "+Number(market.average||market.median||0).toLocaleString("en-US")+" جنيه. هذه مقارنة استرشادية وليست سعر بيع مضمون.":
 "لا توجد مقارنة سوق مطابقة محفوظة للموديل والسنة؛ لا يضع المحرك سعرًا افتراضيًا ولا يخترع تكلفة إصلاح.";
 const micron=O(l.micronReference);
 const micronLine=micron.range?"مرجع الميكرون كما ورد بالتقرير: "+S(micron.range)+(micron.manufacturer?"؛ المرجع: "+S(micron.manufacturer):"")+". لم يُعد المحرك تفسيره أو تغييره.":"بيانات مرجع الميكرون غير متاحة؛ لا يصدر المحرك حكمًا على سماكات الدهان.";
 const zincLine=zinc.length?"تنبيهات الهيكل/الزنك المسجلة: "+zinc.map(z=>typeof z==="object"?[z.title||z.part,z.message||z.reason||z.note].map(S).filter(Boolean).join(": "):S(z)).filter(Boolean).join("؛ ")+". تُنقل كما سُجلت دون استنتاج إضافي.":
 "لا توجد تنبيهات زنك مسجلة؛ لا يستنتج المحرك وجود الزنك أو غيابه ولا يعيد تفسير قياساته.";
 const age=A(O(p.ageCalibration).ageNotes),ageLine=age.map(S).filter(Boolean).join("؛ ")||S(O(p.ageCalibration).mileageAssessment)||"لا توجد معايرة عمر/عداد إضافية مسجلة.";
 const evidenceOf=x=>U([x.note,...A(x.tags),...A(x.dtcs)].map(S)).join("؛ ");
 const repairItems=[];
 activePriorities.forEach(x=>{
  x=O(x);
  const system=displayName(S(x.items)||S(x.tier)||"بند أولوية مسجل"),tier=S(x.tier),act=S(x.action);
  const matched=issues.find(i=>system.includes(displayName(i.name))||displayName(i.name).includes(system)||system.includes(i.id));
  const observed=matched?evidenceOf(matched):"";
  const proof=observed|| (matched?matched.statusText:"لا توجد ملاحظة وصفية إضافية مسجلة");
  const actionText=act?" الإجراء المسجل: "+act.replace(/[.،؛\\s]+$/g,"")+".":"";
  repairItems.push({system,urgency:/فوري|حرج|عاجل|rose|critical/i.test(tier+" "+x.color)?"فوري":/قريب|مرتفع|amber|yellow/i.test(tier+" "+x.color)?"قريب":"قريب",estimatedCostEgp:"يُحدد بعرض سعر بعد التشخيص؛ لا توجد تكلفة موثقة في التقرير",note:"الدليل المدخل: "+proof+"."+actionText+" اختبار تأكيدي: "+testFor(system,proof)});
 });
 issues.forEach(x=>{
  const name=displayName(x.name);
  if(repairItems.some(r=>displayName(r.system)===name||displayName(r.system).includes(name)||name.includes(displayName(r.system))))return;
  const proof=evidenceOf(x)||x.statusText;
  repairItems.push({system:name,urgency:x.severity===3?"فوري":"قريب",estimatedCostEgp:"يُحدد بعد الاختبار وعرض السعر؛ لا توجد تكلفة موثقة",note:"الدليل المدخل: "+proof+". اختبار تأكيدي: "+testFor(name,proof)});
 });
 const activeDeductionText=deductionText.filter(d=>issues.some(i=>d.includes(i.name)||i.name.includes(d)));
 const risks=issues.map(x=>{const proof=evidenceOf(x)||x.statusText;const cosmetic=cosmeticIssues.includes(x);const impact=cosmetic?"ملاحظة شكلية خارج قائمة الأجزاء الجوهرية؛ تُقيّم من ناحية الشكل والتكلفة فقط ولا تُعد دليلًا على ضرر شاسيه.":x.severity===3?"قد يؤثر على السلامة أو صلاحية الاستخدام بحسب موضعه، ويستلزم تحققًا قبل الشراء.":"ملاحظة تستلزم اختبارًا لتحديد أثرها الفعلي، ولا تكفي وحدها لإدانة قطعة أو تحديد تكلفة.";return displayName(x.name)+" — الدليل: "+proof+". "+impact});
 const questions=[];
 if(missing.length||coverage!==null&&coverage<85)questions.push("استكمال نطاق الفحص؛ التغطية المسجلة "+(coverage===null?"غير متاحة":coverage+"%")+(missing.length?"، مع "+missing.length+" بندًا غير مكتمل":"")+" قبل اعتماد قرار نهائي، مع إعطاء الأولوية لبنود السلامة.");
 if(!codes.length)questions.push("هل تم فحص وحدات المحرك والفتيس وABS وSRS وقراءة الأكواد الحالية والمعلقة والتاريخية؟");
 if(codes.length)questions.push("هل تم حفظ Freeze Frame وLive Data لكل كود، ومسح الأكواد ثم إعادة الاختبار بعد معالجة السبب؟");
 if(engine.length)questions.push("هل تم توثيق حرارة التشغيل وضغط/حالة الزيت وأي اختبار ميكانيكي يؤكد ملاحظات المحرك؟");
 if(trans.length)questions.push("هل تمت تجربة الفتيس باردًا وساخنًا وتوثيق النقلات وحرارة الزيت وأكواد TCM؟");
 if(body.length)questions.push("هل تمت مراجعة الجزء الجوهري الذي ظهرت به الملاحظة ومطابقة الصور والفواصل وآثار الإصلاح مع نتيجة الفحص؟");
 if(cosmeticIssues.length)questions.push("هل توجد فواتير أو تفاصيل إصلاحات سابقة للأجزاء الخارجية/الشكلية المسجلة بالملاحظات؟");
 if(safety.length)questions.push("هل اجتازت أنظمة السلامة والفرامل والتوجيه الاختبار الوظيفي بعد معالجة الملاحظات؟");
 issues.forEach(x=>{const t=(x.name+" "+evidenceOf(x)).toLowerCase();if(/تكييف|مكيف|air.?condition|كمبروسر/.test(t))questions.push("هل سبق إصلاح دائرة التكييف أو شحنها أو تغيير أي جزء بها؟ وهل توجد فاتورة أو تشخيص سابق يوضح سبب ضعف التبريد؟");else if(/فتيس|ناقل|جيربوكس|transmission/.test(t))questions.push("هل توجد صيانة أو إصلاحات سابقة للفتيس؟ وهل يمكن توفير فواتيرها وتجربة السيارة باردًا وساخنًا؟");else if(/محرك|موتور|engine|زيت/.test(t))questions.push("هل توجد إصلاحات سابقة للمحرك أو استهلاك زيت/مياه؟ وهل تتوفر فواتير الصيانة والاختبارات؟");else if(/فرامل|abs|airbag|srs|وسادة|شاسيه|قائم|توجيه|دركسيون/.test(t))questions.push("هل سبق إصلاح أو استبدال أي جزء متعلق بالسلامة أو الهيكل؟ وهل توجد مستندات أو فواتير؟");});
 questions.push("هل تمت مطابقة رقم الشاسيه وسنة الصنع والفئة والمواصفات الفعلية مع بيانات السيارة؟");
 const scoreText=score===null?"لا توجد درجة رقمية صالحة؛ لا يصدر المحرك حكمًا رقميًا.":"الدرجة المسجلة "+score+"%"+(l.grade?" ("+S(l.grade)+")":"")+". لم يُعد المحرك حسابها.";
 const coverageText=coverage===null?"تغطية الفحص غير متاحة.":"تغطية الفحص المسجلة "+coverage+"%.";
 const confidenceText=confidence===null?"مؤشر الثقة غير متاح.":"مؤشر الثقة المسجل "+confidence+"%.";
 const highRisk=issues.filter(x=>x.severity===3);
 const coreHighRisk=coreIssues.filter(x=>x.severity===3);
 const coreCriticalCount=Math.max(coreHighRisk.length,coreRedParts.length);
 const recommendation=score===null?"استكمال بيانات الفحص والنتيجة الرقمية قبل إصدار قرار شراء.":
 (coreHighRisk.length||coreRedParts.length)?"عدم اعتماد الشراء قبل فحص الملاحظة الحرجة المسجلة في جزء جوهري وإجراء الاختبارات التأكيدية وتحديد تكلفة الإصلاح بعرض مستقل.":
 (coreIssues.length||coreFlagged.length)?"الشراء مشروط بمراجعة الملاحظات المسجلة في الأجزاء الجوهرية واختبارها وتوثيق تكلفة الإصلاح والتفاوض على أساس النتائج الفعلية.":
 issues.some(x=>!cosmeticIssues.includes(x))?"الشراء مشروط بمراجعة الملاحظات الفنية المسجلة خارج الأجزاء الجوهرية واختبارها وتوثيق تكلفة الإصلاح والتفاوض على أساس النتائج الفعلية.":
 cosmeticIssues.length?"الأجزاء الجوهرية "+(coreAllMatched?"مطابقة حسب نتائج الفحص المسجلة":"لا تتوافر بيانات مكتملة تكفي لتأكيد مطابقة جميع الأجزاء الجوهرية")+". توجد ملاحظات شكلية تُراجع وتُسعّر منفصلة، ولا تُعامل كضرر هيكلي جوهري.":
 (coreUninspected.length||coreAdvanced.length)?"لا يمكن تأكيد مطابقة جميع الأجزاء الجوهرية؛ يوجد "+coreUninspected.length+" جزء غير مفحوص و"+coreAdvanced.length+" بحالة فحص متقدم غير مصنفة كمطابقة. استكمال التحقق قبل قرار الشراء النهائي.":
 (missing.length||coverage!==null&&coverage<85)?"النتيجة الحالية لا تُظهر ملاحظات سلبية مسجلة، لكن تغطية الفحص غير مكتملة ("+(coverage===null?"غير متاحة":coverage+"%")+"); استكمال الفحص قبل قرار الشراء النهائي.":
 "لا تظهر في البيانات ملاحظات سلبية مسجلة تستدعي تحذيرًا محددًا؛ يظل القرار مشروطًا باكتمال التغطية ومطابقة الهوية وتجربة الطريق.";
 const consistency=score!==null&&score>=85&&issues.some(x=>!cosmeticIssues.includes(x))?"تنبيه اتساق: الدرجة المسجلة مرتفعة رغم وجود ملاحظات فنية مدخلة؛ الدرجة لا تعني خلو السيارة منها ويجب تقييم كل ملاحظة على حدة.":"";
 const overview=[
 "ملخص المركبة: "+model+(Number.isInteger(year)&&year>=1980&&year<=2100?"، سنة الصنع "+year:"")+(km!==null&&km>=0?"، العداد "+km.toLocaleString("en-US")+" كم":"، العداد غير متاح")+".",
 scoreText,coverageText,confidenceText,
 "نطاق الفحص: "+records.length+" بندًا؛ "+issues.length+" ملاحظة فعلية و"+missing.length+" غير مكتمل.",
 coreAssessment,
 "الكمبيوتر: "+(codes.length?codes.length+" كود مسجل يحتاج تفسيرًا تأكيديًا.":"لا توجد أكواد مسجلة؛ وهذا لا يثبت خلو الأنظمة من الأعطال."),
 "الأولويات: "+(priorityText.join("؛ ")||"لا توجد أولويات إصلاح مثبتة."),
 "الترابطات: "+(links.join(" ")||"لا توجد قرائن كافية لإثبات علاقة سببية بين بنود مختلفة."),
 "السوق: "+marketLine
 ];
 const localReasoning=[
 "ملخص الحالة: "+model+(Number.isInteger(year)&&year>=1980&&year<=2100?"، "+year:"")+(km!==null&&km>=0?"، "+km.toLocaleString("en-US")+" كم":"")+". الدرجة المسجلة "+(score===null?"غير متاحة":score+"%")+"، وتغطية الفحص "+(coverage===null?"غير متاحة":coverage+"%")+". عدد البنود "+records.length+"؛ الملاحظات الفعلية "+issues.length+".",
 "الأجزاء الجوهرية: "+coreAssessment,
 "الملاحظات المسجلة: "+(issueLines.join("؛ ")||"لا توجد ملاحظات سلبية مثبتة في البيانات.")+". تفاصيل الاختبار والإجراء موضحة في بنود الصيانة أدناه.",
 "الترابطات الفنية: "+(links.join(" ")||"لا توجد علاقة فنية إضافية مثبتة من البيانات."),
 "قرار الفحص: "+recommendation+(consistency?" "+consistency:""),
 "التفاوض: "+marketLine+(issues.length?" تُستخدم الملاحظات الفعلية فقط بعد تأكيدها وتحديد تكلفة موثقة.":" لا توجد ملاحظة مثبتة تبرر خصمًا محددًا.")
 ];
 return {
  modelName:"mtech-local-reasoner-v2.6",serverId:"local_reasoner",serverLabel:"M-Tech Local Expert v2.6",latencyMs:0,
  verdictTitle:"التحليل الهندسي المحلي المتقدم — "+model,
  grade:S(l.grade)||(score!==null?"النتيجة المسجلة "+score:"تقييم غير مكتمل"),
  adjustedFairnessNote:"محرك استدلال محلي يعمل دون إنترنت أو API. حلّل "+records.length+" بندًا مسجلًا، وقرأ ملخص الأجزاء الجوهرية من نفس نتيجة الفحص، وفصلها عن الملاحظات الشكلية دون اختراع عيوب أو تغيير الدرجة أو الميكرون والزنك.",
  finalRecommendation:recommendation+(consistency?" "+consistency:""),
  negotiationStrategy:marketLine+(issues.length?" تُستخدم الملاحظات المثبتة في التفاوض بعد اختبارها وتحديد تكلفة إصلاح موثقة.":" لا توجد ملاحظات مسجلة تسمح باقتراح خصم مالي محدد."),
  ageCalibrationNote:ageLine,
  zincAndBodyAnalysis:"",
  dtcAnalysis:codes.length?"الأكواد المسجلة ("+codes.length+"): "+codes.join("، ")+". يلزم تفسيرها مع Freeze Frame وLive Data والاختبار التأكيدي؛ الكود وحده لا يثبت تلف قطعة.":"لا توجد أكواد DTC مدخلة في بيانات هذا التقرير؛ غياب الأكواد المسجلة لا يثبت خلو الأنظمة من الأعطال.",
  mileageAssessment:S(O(p.ageCalibration).mileageAssessment)||(km!==null?"العداد المسجل: "+km.toLocaleString("en-US")+" كم؛ لا تتوافر مقارنة موثقة كافية لمعيار مماثل.":"العداد غير متاح."),
  estimatedRepairPriority:repairItems.map(r=>r.urgency+" — "+r.system).join(" • ")||"لا توجد أولويات إصلاح مسجلة.",
  repairItems,riskFactors:U(risks),
  maintenanceAdvice:U([...priorityText,...correlationText]),
  buyerQuestions:U(questions),
  localReasoning,coreAssessment,analysisMetrics:{recorded:records.length,issues:issues.length,critical:highRisk.length,coreIssues:coreIssues.length,coreCritical:coreCriticalCount,coreMatched:coreMatched.length,coreUninspected:coreUninspected.length,coreAdvanced:coreAdvanced.length,cosmeticIssues:cosmeticIssues.length,missing:missing.length,codes:codes.length,coverage}
 };
}
root.MTechLocalReasoner={analyze,version:"2.6.0"};
})(window);
