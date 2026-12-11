/* M-Tech Local Reasoner v1.0 — deterministic, evidence-bound inspection analysis.
 * No network, no API keys, no score recalculation, no inferred defects.
 */
(function (root) {
  "use strict";
  const arr = v => Array.isArray(v) ? v : [];
  const txt = v => String(v == null ? "" : v).trim();
  const uniq = xs => [...new Set(xs.filter(Boolean))];
  const safe = v => txt(v).replace(/[<>]/g, "");
  const priorityRank = v => /فوري|عاجل|حرج|high|critical|rose/i.test(txt(v)) ? 3 :
    /قريب|عالية|مرتفع|medium|sky/i.test(txt(v)) ? 2 : 1;
  function analyze(payload) {
    const p = payload && typeof payload === "object" ? payload : {};
    const vehicle = p.vehicle || {};
    const local = p.localEvaluation || {};
    const scan = p.computerScan || {};
    const inspection = p.inspection && typeof p.inspection === "object" ? p.inspection : {};
    const entries = Object.entries(inspection);
    const deductions = arr(local.deductions);
    const priorities = arr(local.repairPriorities);
    const correlations = arr(local.correlations);
    const zincAlerts = arr(local.zincAlerts);
    const codes = uniq(arr(scan.dtcCodes).map(safe));
    const coreCodes = uniq(arr(scan.coreEngineDtcCodes).map(safe));
    const transCodes = uniq(arr(scan.transmissionDtcCodes).map(safe));
    const micron = local.micronReference || {};
    const coverage = Number(local.coveragePct);
    const confidence = Number(local.confidencePct);
    const score = Number(local.score);
    const hasScore = Number.isFinite(score);
    const model = safe(vehicle.carModel) || "لم يُحدد الموديل";
    const year = Number(vehicle.modelYear);
    const mileage = vehicle.carKm == null || vehicle.carKm === "" ? null : Number(vehicle.carKm);
    const knownNotes = [];
    const recorded = [];
    const missing = [];
    for (const [id, item] of entries) {
      const name = safe(item && item.name) || safe(id);
      const status = safe(item && item.status);
      const note = safe(item && item.note);
      const tags = arr(item && item.tags).map(safe).filter(Boolean);
      const dtcs = arr(item && item.dtcCodes).map(safe).filter(Boolean);
      if (status || note || tags.length || dtcs.length) {
        const bits = [status && ("الحالة: " + status), note && ("ملاحظة الفني: " + note),
          tags.length && ("وسوم: " + tags.join("، ")), dtcs.length && ("أكواد: " + dtcs.join("، "))].filter(Boolean);
        recorded.push(name + " — " + bits.join("؛ "));
      } else missing.push(name);
    }
    if (!entries.length) missing.push("تفاصيل بنود الفحص");
    const vehicleLine = "السيارة: " + model + (Number.isInteger(year) && year >= 1980 && year <= 2100 ? "، سنة الصنع " + year : "") +
      (mileage !== null && Number.isFinite(mileage) && mileage >= 0 ? "، العداد المسجل " + mileage.toLocaleString("en-US") + " كم" : "، العداد غير متاح");
    const scoreLine = hasScore ? "النتيجة الرقمية المسجلة: " + score + (local.grade ? " (" + safe(local.grade) + ")" : "") + ". لم يُعد المحرك حساب الدرجة." :
      "لا توجد درجة رقمية صالحة ضمن المدخلات؛ لا يمكن إصدار حكم رقمي.";
    const coverageLine = Number.isFinite(coverage) ? "تغطية الفحص المسجلة: " + coverage + "%." : "نسبة تغطية الفحص غير متاحة.";
    const confidenceLine = Number.isFinite(confidence) ? "مؤشر الثقة المسجل: " + confidence + "%." : "مؤشر الثقة غير متاح.";
    const scanLine = codes.length ? "الأكواد المسجلة: " + codes.join("، ") +
      (coreCodes.length ? ". أكواد المحرك/المنظومة الأساسية: " + coreCodes.join("، ") : "") +
      (transCodes.length ? ". أكواد ناقل الحركة: " + transCodes.join("، ") : "") :
      "لا توجد أكواد DTC مدخلة في بيانات هذا التقرير؛ غياب الأكواد المسجلة لا يثبت خلو الأنظمة من الأعطال.";
    const bodyLine = zincAlerts.length
      ? "تنبيهات الهيكل/الزنك المسجلة من محرك الفحص: " + zincAlerts.map(z => z && typeof z === "object" ? [z.title || z.part || z.panel, z.message || z.reason || z.note].map(safe).filter(Boolean).join(": ") : safe(z)).filter(Boolean).join("؛ ") +
        ". هذه التنبيهات تُعرض كما وردت ولا تعني وحدها إثبات إصلاح أو حادث."
      : "لا توجد تنبيهات زنك مسجلة. لا يستنتج المحرك وجود الزنك أو غيابه، ولا يعيد تفسير قراءات الميكرون.";
    const micronLine = micron.range ? "مرجع الميكرون المرفق بالتقرير: " + safe(micron.range) +
      (micron.manufacturer ? "؛ الشركة/المرجع: " + safe(micron.manufacturer) : "") +
      ". تم نقله كما هو دون تعديل أو إعادة تقييم." :
      "بيانات مرجع الميكرون غير متاحة في الحمولة؛ لا يصدر المحرك حكمًا على سماكات الدهان.";
    const priorityLines = priorities.map(x => {
      const tier = safe(x && x.tier) || "أولوية مسجلة";
      const items = safe(x && x.items);
      const action = safe(x && x.action);
      return tier + (items ? ": " + items : "") + (action ? " — الإجراء المقترح المسجل: " + action : "");
    }).filter(Boolean);
    const correlationLines = correlations.map(x => {
      const title = safe(x && x.title) || "ترابط مسجل";
      const detail = safe(x && x.details);
      const priority = safe(x && x.priority);
      return title + (priority ? " (الأولوية: " + priority + ")" : "") + (detail ? " — " + detail : "");
    }).filter(Boolean);
    const riskLines = deductions.map(x => {
      const title = safe(x && x.title) || "خصم مسجل";
      const reason = safe(x && x.reason);
      return title + (reason ? " — " + reason : "");
    }).filter(Boolean);
    const market = p.marketPrice || {};
    const marketLine = market.found
      ? "مقارنة السوق المتاحة: من " + Number(market.low || 0).toLocaleString("en-US") + " إلى " +
        Number(market.high || 0).toLocaleString("en-US") + " جنيه، ومتوسط مرجعي " +
        Number(market.average || market.median || 0).toLocaleString("en-US") +
        " جنيه. هذه بيانات مكتبة السوق وليست تقدير إصلاح."
      : "لا توجد مقارنة سوق مطابقة محفوظة في بيانات التحليل؛ لا يضع المحرك سعرًا افتراضيًا ولا يخترع تكلفة إصلاح.";
    const recommendation = !hasScore
      ? "التوصية: استكمال بيانات الفحص والنتيجة الرقمية قبل إصدار قرار شراء."
      : (riskLines.length || priorities.length || codes.length)
        ? "التوصية: مراجعة الملاحظات والأولويات والأكواد المسجلة مع الفني المختص، وربط كل بند باختبار تأكيدي قبل إتمام الشراء أو تحديد قيمة التفاوض. لا تكفي البيانات الحالية وحدها للحكم على عيب غير موثق."
        : "التوصية: لا تظهر في الحمولة ملاحظات أو أكواد مسجلة تستدعي تحذيرًا محددًا. يظل القرار مشروطًا باكتمال الفحص وتغطية الأنظمة الأساسية ومطابقة البيانات الفعلية.";
    const sections = [
      vehicleLine, scoreLine, coverageLine + " " + confidenceLine,
      "قراءة الفحص التفصيلية: " + (recorded.length ? recorded.join(" || ") : "لم تُرسل تفاصيل حالة البنود؛ لا يمكن وصفها بأنها سليمة أو معيبة."),
      "تشخيص الكمبيوتر: " + scanLine,
      "الهيكل والدهان والزنك: " + bodyLine + " " + micronLine,
      "أولويات الإصلاح المسجلة: " + (priorityLines.length ? priorityLines.join(" || ") : "لا توجد أولويات إصلاح مسجلة."),
      "الترابطات الهندسية المسجلة: " + (correlationLines.length ? correlationLines.join(" || ") : "لا توجد ترابطات مسجلة."),
      "عوامل المخاطرة/الخصومات المسجلة: " + (riskLines.length ? riskLines.join(" || ") : "لا توجد خصومات مسجلة."),
      "السوق: " + marketLine,
      "نواقص البيانات: " + (missing.length ? uniq(missing).join("، ") : "لم تُحدد بنود فارغة من البيانات المتاحة؛ هذا لا يغني عن التحقق الميداني.")
    ];
    const questions = [];
    if (!hasScore || !Number.isFinite(coverage) || coverage < 85) questions.push("استكمال البنود غير المفحوصة ورفع تغطية الفحص قبل اعتماد القرار.");
    if (!codes.length) questions.push("هل تم فحص وحدات المحرك والفتيس وABS وSRS وقراءة الأكواد الحالية والمعلقة والتاريخية؟");
    if (missing.length) questions.push("هل يمكن استكمال وتوثيق البنود التي لم تُسجل لها حالة أو ملاحظة؟");
    if (priorities.length || deductions.length) questions.push("هل تم تنفيذ اختبار تأكيدي لكل ملاحظة وتحديد عرض سعر مستقل قبل التفاوض؟");
    questions.push("هل تمت مطابقة سنة الصنع والفئة ومواصفات السيارة الفعلية قبل اعتماد أي توجيه خاص بالموديل؟");
    return {
      modelName: "mtech-local-reasoner-v1", serverId: "local_reasoner", serverLabel: "محرك M-Tech المحلي للاستدلال الهندسي",
      latencyMs: 0, verdictTitle: "تحليل هندسي محلي متعدد المحاور — " + model,
      grade: safe(local.grade) || (hasScore ? "النتيجة المسجلة " + score : "تقييم غير مكتمل"),
      adjustedFairnessNote: "تحليل محلي حتمي مبني فقط على بيانات التقرير المسجلة. لا يستخدم API ولا يضيف عيوبًا أو يعيد حساب الدرجة.",
      finalRecommendation: recommendation,
      negotiationStrategy: marketLine + (riskLines.length ? " تُناقش الملاحظات المثبتة فقط بعد تحديد تكلفة إصلاح فعلية." : " لا توجد ملاحظات مسجلة تسمح باقتراح خصم مالي محدد."),
      ageCalibrationNote: arr(p.ageCalibration && p.ageCalibration.ageNotes).map(safe).join("؛ ") ||
        (p.ageCalibration && p.ageCalibration.mileageAssessment ? safe(p.ageCalibration.mileageAssessment) : "لا توجد ملاحظات عمر/عداد إضافية مسجلة."),
      zincAndBodyAnalysis: bodyLine + " " + micronLine,
      dtcAnalysis: scanLine + (arr(scan.details).length ? " تفاصيل الأكواد: " + arr(scan.details).map(d => safe(d.description || d.title || d.code)).filter(Boolean).join("؛ ") : ""),
      mileageAssessment: p.ageCalibration && p.ageCalibration.mileageAssessment ? safe(p.ageCalibration.mileageAssessment) : "العداد: " + (mileage === null ? "غير متاح" : mileage.toLocaleString("en-US") + " كم") + "؛ لا توجد بيانات كافية لمقارنة الاستهلاك بمعيار مماثل.",
      estimatedRepairPriority: priorityLines.length ? priorityLines.join(" • ") : "لا توجد أولويات إصلاح مسجلة.",
      repairItems: priorities.map(x => ({
        system: safe(x.tier) || "بند مسجل",
        urgency: priorityRank(x.color || x.tier) === 3 ? "فوري" : priorityRank(x.color || x.tier) === 2 ? "قريب" : "مراجعة",
        estimatedCostEgp: "يُحدد بعرض سعر بعد التشخيص؛ لا توجد تكلفة موثقة في التقرير",
        note: safe(x.action || x.items || "مراجعة البند المسجل دون افتراض عيب إضافي")
      })),
      riskFactors: riskLines.length ? riskLines : ["لا توجد عوامل خصم مسجلة في نتيجة التقييم."],
      maintenanceAdvice: correlationLines.length ? correlationLines : ["الالتزام بالصيانة الدورية وفق جدول الشركة ومتابعة أي أعراض تظهر أثناء الاستخدام."],
      buyerQuestions: uniq(questions),
      localReasoning: sections
    };
  }
  root.MTechLocalReasoner = { analyze, version: "1.0.0" };
})(window);
