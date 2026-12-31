import type { MRSequenceLabel, ParsedDicomSummary, SeriesClassification } from "../dicom/types";

interface RegionRule {
  label: string;
  pattern: RegExp;
}

const REGION_RULES: RegionRule[] = [
  {
    label: "Brain",
    pattern:
      /\b(BRAIN|HEAD|CRANI|CEREBR|NEURO|ENCEPH|HIPPO|SELLA|PITUITARY|ORBIT|IAC|MRA.?BRAIN|TOF)\b/i,
  },
  { label: "Cervical", pattern: /\b(C[\s_-]?SPINE|CERVICAL|CSPIN)\b/i },
  { label: "Thoracic", pattern: /\b(T[\s_-]?SPINE|THORACIC|TSPIN)\b/i },
  { label: "Lumbar", pattern: /\b(L[\s_-]?SPINE|LUMBAR|LSPIN)\b/i },
  { label: "Spine", pattern: /\b(SPINE|SPINAL|WHOLE.?SPINE)\b/i },
  { label: "Heart", pattern: /\b(HEART|CARDIAC|MYOCARD|CMR|CORONARY)\b/i },
  { label: "Chest", pattern: /\b(CHEST|THORAX|LUNG|PULMONARY)\b/i },
  { label: "Breast", pattern: /\b(BREAST|MAMMO)\b/i },
  { label: "Liver", pattern: /\b(LIVER|HEPATIC|MRCP|BILIARY)\b/i },
  { label: "Abdomen", pattern: /\b(ABDOMEN|ABDOMINAL|KIDNEY|RENAL|PANCREAS)\b/i },
  { label: "Prostate", pattern: /\b(PROSTAT)\b/i },
  { label: "Pelvis", pattern: /\b(PELVIS|PELVIC|RECTUM|UTERUS|OVARY)\b/i },
  { label: "Knee", pattern: /\b(KNEE)\b/i },
  { label: "Shoulder", pattern: /\b(SHOULDER)\b/i },
  { label: "Hip", pattern: /\b(HIP)\b/i },
  { label: "Ankle", pattern: /\b(ANKLE|FOOT)\b/i },
  { label: "Wrist", pattern: /\b(WRIST|HAND)\b/i },
  { label: "Neck", pattern: /\b(NECK|CAROTID)\b/i },
];

function normalizeTokens(text: string): string {
  return text.replace(/[_\-/.]+/g, " ").trim();
}

function inferRegion(summary: ParsedDicomSummary): {
  region: string | null;
  evidence: string | null;
} {
  const bodyPart = normalizeTokens(summary.bodyPartExamined);
  if (bodyPart) {
    for (const rule of REGION_RULES) {
      if (rule.pattern.test(bodyPart)) {
        return {
          region: rule.label,
          evidence: `BodyPartExamined:${summary.bodyPartExamined.trim()}`,
        };
      }
    }
  }

  const combinedText = normalizeTokens(`${summary.seriesDescription} ${summary.protocolName}`);
  for (const rule of REGION_RULES) {
    if (rule.pattern.test(combinedText)) {
      return { region: rule.label, evidence: `TextHint:${rule.label}` };
    }
  }

  return { region: null, evidence: null };
}

function inferAcquisition(summary: ParsedDicomSummary): {
  acquisition: "2D" | "3D" | null;
  evidence: string | null;
} {
  if (summary.mrAcquisitionType === "3D") {
    return { acquisition: "3D", evidence: "MRAcquisitionType:3D" };
  }
  if (summary.mrAcquisitionType === "2D") {
    return { acquisition: "2D", evidence: "MRAcquisitionType:2D" };
  }

  const text = normalizeTokens(
    `${summary.seriesDescription} ${summary.protocolName} ${summary.sequenceName}`,
  );
  if (/\b(3D|MPRAGE|MP\s?RAGE|BRAVO|SPGR|FSPGR|TFE|SPACE|CUBE|VISTA|FLAIR3D|ISO)\b/i.test(text)) {
    return { acquisition: "3D", evidence: "SequenceHint:3D" };
  }
  if (/\b(2D|EP2D|SE2D|TSE2D)\b/i.test(text)) {
    return { acquisition: "2D", evidence: "SequenceHint:2D" };
  }

  return { acquisition: null, evidence: null };
}

function classifyMRSequence(summary: ParsedDicomSummary): {
  label: MRSequenceLabel;
  evidence: string[];
} {
  const text = normalizeTokens(
    [summary.seriesDescription, summary.protocolName, summary.sequenceName, summary.imageType]
      .filter(Boolean)
      .join(" "),
  );
  const upper = text.toUpperCase();
  const evidence: string[] = [];

  // 1. Localizer / Scout (check first so localizers aren't misclassified as T1/T2)
  if (/\b(LOCALIZER|LOC|SCOUT|AAHSCOUT|SURVEY|3[\s_-]?PLANE|PLANNING|CALIB)\b/i.test(upper)) {
    evidence.push("Pattern:Localizer");
    return { label: "Localizer", evidence };
  }

  // 2. ADC (check before generic DWI because ADC descriptions often include "DWI_ADC")
  if (/\b(ADC|APPARENT[\s_-]?DIFFUSION|DADC|EADC)\b/i.test(upper)) {
    evidence.push("Pattern:ADC");
    return { label: "ADC", evidence };
  }

  // 3. DWI / DTI
  if (/\b(DWI|DIFF|DIFFUSION|DTI|TRACEW?|B0|B1000|B800|EP2D[\s_-]?DIFF|RESOLVE)\b/i.test(upper)) {
    evidence.push("Pattern:DWI");
    return { label: "DWI", evidence };
  }

  // 4. FLAIR (check before T2 since FLAIR often includes T2_FLAIR)
  if (/\b(FLAIR|TIRM|DARK[\s_-]?FLUID|FLUID[\s_-]?ATTEN)\b/i.test(upper)) {
    evidence.push("Pattern:FLAIR");
    return { label: "FLAIR", evidence };
  }

  // 5. SWI / Susceptibility
  if (/\b(SWI|SWAN|SUSCEPT|VEN[\s_-]?BOLD|T2\*|T2STAR|QSM)\b/i.test(upper)) {
    evidence.push("Pattern:SWI");
    return { label: "SWI", evidence };
  }

  // 6. TOF / MR Angiography
  if (/\b(TOF|TIME[\s_-]?OF[\s_-]?FLIGHT|MRA|ANGIO|COW)\b/i.test(upper)) {
    evidence.push("Pattern:TOF");
    return { label: "TOF", evidence };
  }

  // 7. Proton Density (PD)
  if (/\b(PD|PDW|PROTON[\s_-]?DENS)\b/i.test(upper)) {
    evidence.push("Pattern:PD");
    return { label: "PD", evidence };
  }

  // 8. T1-weighted patterns
  const hasT1Hint =
    /\b(T1|T1W|MPRAGE|MP[\s_-]?RAGE|MP2RAGE|BRAVO|FSPGR|SPGR|TFE|VIBE|LAVA|THRIVE|FLASH)\b/i.test(
      upper,
    );
  const hasT2Hint =
    /\b(T2|T2W|SPACE|CUBE|VISTA|HASTE|SSFSE|FRFSE|FIESTA|CISS|BLADE|PROPELLER)\b/i.test(upper);

  if (hasT1Hint && !hasT2Hint) {
    evidence.push("Pattern:T1");
    return { label: "T1", evidence };
  }
  if (hasT2Hint && !hasT1Hint) {
    evidence.push("Pattern:T2");
    return { label: "T2", evidence };
  }
  if (hasT1Hint && hasT2Hint) {
    // Disambiguate contradictory text using timing parameters if available
    if (summary.echoTime !== null && summary.echoTime >= 60) {
      evidence.push("ContradictoryText+LongTE");
      return { label: "T2", evidence };
    }
    if (summary.echoTime !== null && summary.echoTime <= 20) {
      evidence.push("ContradictoryText+ShortTE");
      return { label: "T1", evidence };
    }
    evidence.push("ContradictoryText");
    return { label: "Unknown", evidence };
  }

  // 9. Physics-based fallback from TR / TE / TI when text descriptors are absent or cryptic
  const { repetitionTime: tr, echoTime: te, inversionTime: ti } = summary;
  if (tr !== null && te !== null) {
    // FLAIR typically has long TR (>= 4500ms), long TE (>= 70ms), and TI ~ 1600-2800ms
    if (ti !== null && ti >= 1400 && ti <= 3000 && tr >= 4000 && te >= 60) {
      evidence.push(`Timing:TR=${tr},TE=${te},TI=${ti}`);
      return { label: "FLAIR", evidence };
    }
    // Classic T1: short TR (< 900ms) and short TE (< 30ms), or IR-prepared T1 (TI 400-1200ms, TE < 15ms)
    if ((tr <= 900 && te <= 30) || (ti !== null && ti >= 350 && ti <= 1300 && te <= 15)) {
      evidence.push(`Timing:TR=${tr},TE=${te}`);
      return { label: "T1", evidence };
    }
    // Classic T2: long TR (>= 2000ms) and long TE (>= 65ms)
    if (tr >= 2000 && te >= 65) {
      evidence.push(`Timing:TR=${tr},TE=${te}`);
      return { label: "T2", evidence };
    }
    // Proton Density: long TR (>= 1800ms) and short TE (<= 35ms)
    if (tr >= 1800 && te <= 35 && ti === null) {
      evidence.push(`Timing:TR=${tr},TE=${te}`);
      return { label: "PD", evidence };
    }
  }

  return { label: "Unknown", evidence: ["InsufficientEvidence"] };
}

export function classifySeries(summary: ParsedDicomSummary): SeriesClassification {
  const modality = (summary.modality || "OT").toUpperCase().replace(/[^A-Z0-9]/g, "") || "OT";
  const regionRes = inferRegion(summary);
  const evidence: string[] = [];

  if (regionRes.evidence) {
    evidence.push(regionRes.evidence);
  }

  if (modality === "MR") {
    const seqRes = classifyMRSequence(summary);
    const acqRes = inferAcquisition(summary);
    evidence.push(...seqRes.evidence);
    if (acqRes.evidence) evidence.push(acqRes.evidence);
    return {
      modality,
      sequence: seqRes.label,
      acquisition: acqRes.acquisition,
      region: regionRes.region,
      evidence,
    };
  }

  // Non-MR modalities (e.g., CT, PT, NM): do not force MR sequence labels
  return {
    modality,
    sequence: null,
    acquisition: null,
    region: regionRes.region,
    evidence: evidence.length > 0 ? evidence : [`Modality:${modality}`],
  };
}
