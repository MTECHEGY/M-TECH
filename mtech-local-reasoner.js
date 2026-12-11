/* M-Tech Local Reasoner v1.1 — deterministic, evidence-bound multi-axis inspection analysis.
 * Offline only. No API, no score recalculation, no invented defects, prices, or repair costs.
 */
(function(root){
"use strict";
const arr=v=>Array.isArray(v)?v:[];
const txt=v=>String(v==null?"":v).trim();
const safe=v=>txt(v).replace(/[<>]/g,"");
const uniq=a=>[...new Set(a.filter(Boolean))];
const rank=v=>/فوري|عاجل|حرج|critical|urgent|high/i.test(txt(v))?3:/قريب|عالية|مرتفع|medium/i.test(txt(v))?2:1;
function confirmatory(name,note,tags){
 const s=(name+" "+note+" "+tags.join(" ")).toLowerCase();
 const rules=[
  [/تكييف|مكيف|ac|air.?condition|كمبروسر|تبريد المقصورة/,"قياس حرارة هواء فتحات التكييف، وفحص ضغطي الدائرة العالي والمنخفض بجهاز مناسب، والتحقق من تشغيل الضاغط والتحكم والمراوح. يُجرى اختبار تسريب عند وجود قرينة عليه."],
  [/محرك|موتور|engine|زيت المحرك/,"إعادة فحص مستوى وحالة الزيت والتسريبات، وقراءة Live Data أثناء التشغيل، ثم اختبار ضغط/أداء مناسب حسب العرض المسجل."],
  [/فتيس|ناقل|جيربوكس|transmission|gearbox/,"فحص مستوى/حالة زيت الناقل وفق إجراء الشركة، وقراءة أكواد الوحدة وبيانات التشغيل، وتجربة قيادة تسجل توقيت النقلات والأعراض."],
  [/فرامل|تيل|طنابير|abs|brake/,"قياس سمك التيل والأقراص وفحص التسريب، واختبار كفاءة الفرامل وقراءة ABS؛ لا يُستبدل جزء قبل القياس."],
  [/عفشة|مساعد|مقص|جلب|مقصات|suspension/,"فحص الخلوص والجلود والمساعدين على رافعة، ثم تجربة طريق لتأكيد الصوت أو الاهتزاز المسجل."],
  [/دركسيون|باور|توجيه|steering/,"فحص الخلوص والتسريب ومكونات التوجيه، وقراءة وحدة EPS إن وجدت، وتجربة تشغيل/طريق لتأكيد العرض."],
  [/كهرباء|بطارية|دينامو|شحن|starter|electrical/,"اختبار البطارية تحت الحمل وقياس جهد الشحن وهبوط الجهد، وفحص الدائرة المرتبطة بالملاحظة."],
  [/تبريد|حرارة|ردياتير|مياه|cooling/,"اختبار ضغط دورة التبريد وهي باردة، وفحص مستوى السائل والتسريبات وعمل المراوح ودرجة حرارة التشغيل."],
  [/كاوتش|إطار|اطارات|إطارات|tire/,"قياس عمق النقشة وضغط الإطارات وفحص التآكل غير المنتظم وتاريخ/حالة الإطار."],
  [/دهان|رش|سمكرة|هيكل|شاسيه|قائم|سقف|باب|رفرف|body|paint/,"إعادة فحص الجزء بصريًا وقياس السمك في نقاط متعددة ومقارنة التماثل والفواصل وآثار الفك؛ لا يُستنتج حادث أو إصلاح من قراءة منفردة."],
  [/زجاج|فانوس|إضاءة|نور|lamp|light/,"اختبار التشغيل والمحاذاة وفحص التثبيت والتوصيلات، وتوثيق موضع الكسر أو الضعف إن وُجد."]
 ];
 const hit=rules.find(r=>r[0].test(s));
 return hit?hit[1]:"إعادة فحص البند بالطريقة المناسبة لنوعه، وتوثيق القياس أو الاختبار الذي يؤكد الملاحظة قبل اعتماد قرار إصلاح أو تفاوض.";
}
function analyze(payload){
 const p=payload&&typeof payload==="object"?payload:{};
 const v=p.vehicle||{},l=p.localEvaluation||{},scan=p.computerScan||{},inspection=p.inspection&&typeof p.inspection==="object"?p.inspection:{};
 const entries=Object.entries(inspection),deductions=arr(l.deductions),priorities=arr(l.repairPriorities),correlations=arr(l.correlations),zinc=arr(l.zincAlerts);
 const codes=uniq([...arr(scan.dtcCodes),...arr(scan.coreEngineDtcCodes),...arr(scan.transmissionDtcCodes)].map(safe));
 const micron=l.micronReference||{},score=Number(l.score),hasScore=Number.isFinite(score);
 const coverage=Number(l.coveragePct),confidence=Number(l.confidencePct);
 const model=safe(v.carModel)||"لم يُحدد الموديل",year=Number(v.modelYear),km=v.carKm==null||v.carKm===""?null:Number(v.carKm);
 const recorded=[],missing=[],evidence=[];
 for(const [id,item0] of entries){
  const item=item0&&typeof item0==="object"?item0:{};
  const name=safe(item.name)||safe(id),status=safe(item.status),note=safe(item.note),tags=arr(item.tags).map(safe).filter(Boolean),dtcs=arr(item.dtcCodes).map(safe).filter(Boolean);
  if(status||note||tags.length||dtcs.length){
   const bits=[status&&"الحالة: "+status,note&&"ملاحظة الفني: "+note,tags.length&&"وسوم: "+tags.join("، "),dtcs.length&&"أكواد: "+dtcs.join("، ")].filter(Boolean);
   recorded.push(name+" — "+bits.join("؛ "));
   if(note||tags.length||(/ملاحظة|يحتاج|ضعيف|لا يعمل|تسريب|صوت|اهتزاز|غير سليم|متوسط|مرتفع|رش|فك|تآكل/i.test(status))) evidence.push({name,note:note||status,tags});
  }else missing.push(name);
 }
 if(!entries.length)missing.push("تفاصيل بنود الفحص");
 const vehicleLine="السيارة: "+model+(Number.isInteger(year)&&year>=1980&&year<=2100?"، سنة الصنع "+year:"")+(km!==null&&Number.isFinite(km)&&km>=0?"، العداد المسجل "+km.toLocaleString("en-US")+" كم":"، العداد غير متاح");
 const scoreLine=hasScore?"النتيجة الرقمية المسجلة: "+score+(l.grade?" ("+safe(l.grade)+")":"")+". لم يُعد المحرك حساب الدرجة.":"لا توجد درجة رقمية صالحة ضمن المدخلات؛ لا يمكن إصدار حكم رقمي.";
 const coverageLine=Number.isFinite(coverage)?"تغطية الفحص المسجلة: "+coverage+"%.":"نسبة تغطية الفحص غير متاحة.";
 const confidenceLine=Number.isFinite(confidence)?"مؤشر الثقة المسجل: "+confidence+"%.":"مؤشر الثقة غير متاح.";
 const scanLine=codes.length?"الأكواد المسجلة: "+codes.join("، ")+". يجب تفسير كل كود مع بيانات Freeze Frame والاختبار التأكيدي، ولا يثبت الكود وحده تلف قطعة.":"لا توجد أكواد DTC مدخلة في بيانات هذا التقرير؛ غياب الأكواد المسجلة لا يثبت خلو الأنظمة من الأعطال.";
 const bodyLine=zinc.length?"تنبيهات الهيكل/الزنك المسجلة: "+zinc.map(z=>z&&typeof z==="object"?[z.title||z.part||z.panel,z.message||z.reason||z.note].map(safe).filter(Boolean).join(": "):safe(z)).filter(Boolean).join("؛ ")+". تُعرض كما وردت ولا تثبت وحدها إصلاحًا أو حادثًا.":"لا توجد تنبيهات زنك مسجلة. لا يستنتج المحرك وجود الزنك أو غيابه، ولا يعيد تفسير قراءات الميكرون.";
 const micronLine=micron.range?"مرجع الميكرون المرفق بالتقرير: "+safe(micron.range)+(micron.manufacturer?"؛ الشركة/المرجع: "+safe(micron.manufacturer):"")+". تم نقله كما هو دون تعديل أو إعادة تقييم.":"بيانات مرجع الميكرون غير متاحة؛ لا يصدر المحرك حكمًا على سماكات الدهان.";
 const priorityLines=priorities.map(x=>{const tier=safe(x&&x.tier)||"أولوية مسجلة",items=safe(x&&x.items),action=safe(x&&x.action);return tier+(items?": "+items:"")+(action?" — الإجراء المسجل: "+action:"");}).filter(Boolean);
 const correlationLines=correlations.map(x=>(safe(x&&x.title)||"ترابط مسجل")+(x&&x.priority?" (الأولوية: "+safe(x.priority)+")":"")+(x&&x.details?" — "+safe(x.details):"")).filter(Boolean);
 const riskLines=deductions.map(x=>(safe(x&&x.title)||"ملاحظة مسجلة")+(x&&x.reason?" — "+safe(x.reason):"")).filter(Boolean);
 const repairItems=[];
 priorities.forEach(x=>{
  const detail=safe(x&&x.items),title=detail||safe(x&&x.tier)||"بند أولوية مسجل",tier=safe(x&&x.tier),action=safe(x&&x.action);
  const combined=[title,detail,action].filter(Boolean).join(" — ");
  repairItems.push({system:title,urgency:rank((x&&x.color)||tier||title)===3?"فوري":rank((x&&x.color)||tier||title)===2?"قريب":"مراجعة",estimatedCostEgp:"يُحدد بعرض سعر بعد التشخيص؛ لا توجد تكلفة موثقة في التقرير",note:(action||detail||"مراجعة البند المسجل دون افتراض عيب إضافي")+(combined?" — اختبار التأكيد: "+confirmatory(title,combined,[]):"")});
 });
 evidence.forEach(e=>{
  if(!repairItems.some(r=>(r.system+" "+r.note).includes(e.name))){
   repairItems.push({system:e.name,urgency:"مراجعة",estimatedCostEgp:"يُحدد بعرض سعر بعد التشخيص؛ لا توجد تكلفة موثقة في التقرير",note:"الملاحظة المسجلة: "+e.note+(e.tags.length?"؛ "+e.tags.join("، "):"")+" — اختبار التأكيد المقترح: "+confirmatory(e.name,e.note,e.tags)});
  }
 });
 const market=p.marketPrice||{},marketLine=market.found?"مقارنة السوق المحفوظة: من "+Number(market.low||0).toLocaleString("en-US")+" إلى "+Number(market.high||0).toLocaleString("en-US")+" جنيه، ومتوسط مرجعي "+Number(market.average||market.median||0).toLocaleString("en-US")+" جنيه.":"لا توجد مقارنة سوق مطابقة محفوظة؛ لا يضع المحرك سعرًا افتراضيًا ولا يخترع تكلفة إصلاح.";
 const hasRisks=riskLines.length||evidence.length||codes.length||priorities.length;
 const gradeText=safe(l.grade).toLowerCase();
 const goodGrade=/ممتاز|جيد جدا|جيد جدًا|excellent|very good/.test(gradeText)|| (hasScore&&score>=85);
 const consistencyNote=goodGrade&&hasRisks?"تنبيه اتساق: الدرجة العامة المسجلة مرتفعة، لكن توجد ملاحظات/أكواد مسجلة؛ الدرجة لا تعني خلو السيارة من الملاحظات ويجب مراجعة كل بند على حدة.":"";
 const recommendation=!hasScore?"استكمال بيانات الفحص والنتيجة الرقمية قبل إصدار قرار شراء.":hasRisks?"مراجعة كل ملاحظة وأولوية وكود مسجل مع الفني المختص، وتنفيذ اختبار تأكيدي موثق قبل الشراء أو تحديد قيمة التفاوض. لا يحكم المحرك على عيب غير موثق.":"لا تظهر في البيانات ملاحظات أو أكواد مسجلة تستدعي تحذيرًا محددًا؛ يظل القرار مشروطًا باكتمال الفحص وتغطية الأنظمة الأساسية ومطابقة بيانات السيارة.";
 const questions=[];
 if(!hasScore||!Number.isFinite(coverage)||coverage<85)questions.push("استكمال البنود غير المفحوصة ورفع تغطية الفحص قبل اعتماد القرار.");
 if(!codes.length)questions.push("هل تم فحص وحدات المحرك والفتيس وABS وSRS وقراءة الأكواد الحالية والمعلقة والتاريخية؟");
 if(missing.length)questions.push("هل يمكن استكمال وتوثيق البنود التي لم تُسجل لها حالة أو ملاحظة؟");
 if(hasRisks)questions.push("هل تم تنفيذ الاختبار التأكيدي المحدد لكل ملاحظة والحصول على عرض سعر مستقل قبل التفاوض؟");
 questions.push("هل تمت مطابقة سنة الصنع والفئة ومواصفات السيارة الفعلية قبل اعتماد أي توجيه خاص بالموديل؟");
 const sections=[vehicleLine,scoreLine,coverageLine+" "+confidenceLine,consistencyNote,"قراءة الفحص: "+(recorded.length?recorded.join(" || "):"لم تُرسل تفاصيل حالة البنود؛ لا يمكن وصفها بأنها سليمة أو معيبة."),"تشخيص الكمبيوتر: "+scanLine,"الهيكل والدهان والزنك: "+bodyLine+" "+micronLine,"أولويات الإصلاح: "+(priorityLines.length?priorityLines.join(" || "):"لا توجد أولويات إصلاح مسجلة."),"الترابطات الهندسية: "+(correlationLines.length?correlationLines.join(" || "):"لا توجد ترابطات مسجلة."),"عوامل المخاطرة: "+(riskLines.length?riskLines.join(" || "):"لا توجد خصومات مسجلة."),"السوق: "+marketLine,"نواقص البيانات: "+(missing.length?uniq(missing).join("، "):"لم تُحدد بنود فارغة من البيانات المتاحة؛ يلزم التحقق الميداني.")].filter(Boolean);
 return {
  modelName:"mtech-local-reasoner-v1.1",serverId:"local_reasoner",serverLabel:"محرك M-Tech المحلي للاستدلال الهندسي",latencyMs:0,
  verdictTitle:"تحليل هندسي محلي متعدد المحاور — "+model,
  grade:safe(l.grade)||(hasScore?"النتيجة المسجلة "+score:"تقييم غير مكتمل"),
  adjustedFairnessNote:"تحليل محلي حتمي مبني على بيانات التقرير المسجلة فقط. لا يستخدم API ولا يضيف عيوبًا أو يعيد حساب الدرجة.",
  finalRecommendation:recommendation+(consistencyNote?" "+consistencyNote:""),
  negotiationStrategy:marketLine+(hasRisks?" تُناقش الملاحظات المثبتة فقط بعد اختبارها وتحديد تكلفة إصلاح فعلية.":" لا توجد ملاحظات مسجلة تسمح باقتراح خصم مالي محدد."),
  ageCalibrationNote:arr(p.ageCalibration&&p.ageCalibration.ageNotes).map(safe).join("؛ ")||(p.ageCalibration&&p.ageCalibration.mileageAssessment?safe(p.ageCalibration.mileageAssessment):"لا توجد ملاحظات عمر/عداد إضافية مسجلة."),
  zincAndBodyAnalysis:bodyLine+" "+micronLine,
  dtcAnalysis:scanLine+(arr(scan.details).length?" تفاصيل الأكواد: "+arr(scan.details).map(d=>safe(d.description||d.title||d.code)).filter(Boolean).join("؛ "):""),
  mileageAssessment:p.ageCalibration&&p.ageCalibration.mileageAssessment?safe(p.ageCalibration.mileageAssessment):"العداد: "+(km===null?"غير متاح":km.toLocaleString("en-US")+" كم")+"؛ لا توجد بيانات كافية لمقارنة الاستهلاك بمعيار مماثل.",
  estimatedRepairPriority:repairItems.length?repairItems.map(r=>r.urgency+" — "+r.system).join(" • "):"لا توجد أولويات إصلاح مسجلة.",
  repairItems,riskFactors:riskLines.length?riskLines:(evidence.length?evidence.map(e=>e.name+" — "+e.note):["لا توجد عوامل خصم مسجلة في نتيجة التقييم."]),
  maintenanceAdvice:repairItems.length?repairItems.map(r=>r.system+": "+r.note):correlationLines.length?correlationLines:["الالتزام بالصيانة الدورية وفق جدول الشركة ومتابعة أي أعراض تظهر أثناء الاستخدام."],
  buyerQuestions:uniq(questions),localReasoning:sections
 };
}
root.MTechLocalReasoner={analyze,version:"1.1.1"};
})(window);
