import { isForbiddenPiiField } from '../validation/schemeSchema.js';

/**
 * Bilingual question definitions for known rule fields.
 * Never includes Aadhaar, PAN, or bank account numbers.
 */
export const QUESTION_BANK = {
  currentClass: {
    field: 'currentClass',
    type: 'number',
    promptEn: 'Which class are you currently studying in? (e.g., 9)',
    promptHi: 'आप वर्तमान में किस कक्षा में पढ़ रहे हैं? (उदा. 9)',
  },
  schoolType: {
    field: 'schoolType',
    type: 'select',
    promptEn: 'What type of school are you studying in?',
    promptHi: 'आप किस प्रकार के विद्यालय में पढ़ रहे हैं?',
    options: [
      { value: 'government', labelEn: 'State Government school', labelHi: 'राज्य सरकारी विद्यालय' },
      { value: 'government_aided', labelEn: 'Government-aided school', labelHi: 'सरकारी सहायता प्राप्त विद्यालय' },
      { value: 'local_body', labelEn: 'Local body school', labelHi: 'स्थानीय निकाय विद्यालय' },
      { value: 'private_or_other', labelEn: 'Private / KVS / NVS / Residential school', labelHi: 'निजी / केवीएस / एनवीएस / आवासीय विद्यालय' },
    ],
  },
  class7Percentage: {
    field: 'class7Percentage',
    type: 'number',
    promptEn: 'What percentage of marks did you score in Class VII?',
    promptHi: 'कक्षा 7 में आपके कितने प्रतिशत अंक थे?',
  },
  annualFamilyIncome: {
    field: 'annualFamilyIncome',
    type: 'number',
    promptEn: 'What is your total annual family income (in ₹)?',
    promptHi: 'आपके परिवार की कुल वार्षिक आय (₹ में) कितनी है?',
  },
  gender: {
    field: 'gender',
    type: 'select',
    promptEn: 'What is the applicant’s gender?',
    promptHi: 'आवेदक का लिंग क्या है?',
    options: [
      { value: 'female', labelEn: 'Female', labelHi: 'महिला' },
      { value: 'male', labelEn: 'Male', labelHi: 'पुरुष' },
      { value: 'other', labelEn: 'Other', labelHi: 'अन्य' },
    ],
  },
  isAicteApprovedTechnicalCourse: {
    field: 'isAicteApprovedTechnicalCourse',
    type: 'boolean',
    promptEn: 'Are you admitted to an AICTE-approved Degree or Diploma technical course (1st year or 2nd year lateral entry)?',
    promptHi: 'क्या आप एआईसीटीई अनुमोदित डिग्री या डिप्लोमा तकनीकी पाठ्यक्रम (प्रथम वर्ष या द्वितीय वर्ष लेटरल एंट्री) में प्रवेशित हैं?',
  },
  girlChildRankInFamily: {
    field: 'girlChildRankInFamily',
    type: 'number',
    promptEn: 'How many girl children in your family (including you) are applying/availing this scholarship? (1 or 2, etc.)',
    promptHi: 'आपके परिवार में कितनी छात्राएं (आप सहित) इस छात्रवृत्ति का लाभ ले रही हैं? (1, 2 आदि)',
  },
  isDifferentlyAbled: {
    field: 'isDifferentlyAbled',
    type: 'boolean',
    promptEn: 'Is the applicant a differently abled student?',
    promptHi: 'क्या आवेदक दिव्यांग छात्र है?',
  },
  lostParentsToCovid: {
    field: 'lostParentsToCovid',
    type: 'boolean',
    promptEn: 'Did the child lose both parents, legal guardian, adoptive parents, or surviving parent due to COVID-19?',
    promptHi: 'क्या बच्चे ने कोविड-19 के कारण माता-पिता, कानूनी अभिभावक, दत्तक माता-पिता या जीवित माता/पिता को खोया है?',
  },
  educationStage: {
    field: 'educationStage',
    type: 'select',
    promptEn: 'What is the student’s current education stage?',
    promptHi: 'छात्र का वर्तमान शिक्षा स्तर क्या है?',
    options: [
      { value: 'school_class_1_to_12', labelEn: 'School (Class 1 to 12)', labelHi: 'स्कूल (कक्षा 1 से 12)' },
      { value: 'technical_higher_education', labelEn: 'AICTE Technical Education', labelHi: 'एआईसीटीई तकनीकी शिक्षा' },
      { value: 'other', labelEn: 'Other', labelHi: 'अन्य' },
    ],
  },
  hasCultivableLand: {
    field: 'hasCultivableLand',
    type: 'boolean',
    promptEn: 'Does your farmer family hold cultivable land?',
    promptHi: 'क्या आपके किसान परिवार के पास कृषि योग्य भूमि है?',
  },
  isIncomeTaxPayer: {
    field: 'isIncomeTaxPayer',
    type: 'boolean',
    promptEn: 'Did any member of the farmer family pay income tax in the last assessment year?',
    promptHi: 'क्या किसान परिवार के किसी सदस्य ने पिछले कर निर्धारण वर्ष में आयकर का भुगतान किया है?',
  },
  isGovtOrPsuEmployee: {
    field: 'isGovtOrPsuEmployee',
    type: 'boolean',
    promptEn: 'Is any family member a government employee, PSU employee, or constitutional post holder?',
    promptHi: 'क्या परिवार का कोई सदस्य सरकारी कर्मचारी, पीएसयू कर्मी या संवैधानिक पद धारक है?',
  },
  age: {
    field: 'age',
    type: 'number',
    promptEn: 'What is the applicant’s age (in years)?',
    promptHi: 'आवेदक की आयु (वर्षों में) कितनी है?',
  },
  landHoldingHectares: {
    field: 'landHoldingHectares',
    type: 'number',
    promptEn: 'How much cultivable land does the farmer own (in hectares)?',
    promptHi: 'किसान के पास कितनी कृषि योग्य भूमि (हेक्टेयर में) है?',
  },
  isFarmer: {
    field: 'isFarmer',
    type: 'boolean',
    promptEn: 'Are you a farmer cultivating crops?',
    promptHi: 'क्या आप फसल की खेती करने वाले किसान हैं?',
  },
  growsStateNotifiedCrop: {
    field: 'growsStateNotifiedCrop',
    type: 'boolean',
    promptEn: 'Are you growing crops in an area notified by your State Government for crop insurance?',
    promptHi: 'क्या आप फसल बीमा के लिए राज्य सरकार द्वारा अधिसूचित क्षेत्र में फसल उगा रहे हैं?',
  },
  occupationSector: {
    field: 'occupationSector',
    type: 'select',
    promptEn: 'Which agricultural or allied sector do you work in?',
    promptHi: 'आप किस कृषि या संबद्ध क्षेत्र में कार्य करते हैं?',
    options: [
      { value: 'crop_farming', labelEn: 'Crop farming', labelHi: 'फसल खेती' },
      { value: 'animal_husbandry', labelEn: 'Animal husbandry', labelHi: 'पशुपालन' },
      { value: 'dairy', labelEn: 'Dairy farming', labelHi: 'डेयरी पालन' },
      { value: 'fisheries', labelEn: 'Fisheries', labelHi: 'मत्स्य पालन' },
      { value: 'other', labelEn: 'Non-agricultural sector', labelHi: 'गैर-कृषि क्षेत्र' },
    ],
  },
  hasExistingLpgInHousehold: {
    field: 'hasExistingLpgInHousehold',
    type: 'boolean',
    promptEn: 'Does your household already have an LPG connection from any Oil Marketing Company (OMC)?',
    promptHi: 'क्या आपके परिवार में पहले से किसी ऑयल मार्केटिंग कंपनी (OMC) का एलपीजी कनेक्शन है?',
  },
  isPoorHousehold: {
    field: 'isPoorHousehold',
    type: 'boolean',
    promptEn: 'Does your household qualify as a poor/deprived household eligible to submit a deprivation declaration?',
    promptHi: 'क्या आपका परिवार निर्धारित वंचन घोषणा के अंतर्गत गरीब परिवार की श्रेणी में आता है?',
  },
  entrepreneurCategory: {
    field: 'entrepreneurCategory',
    type: 'select',
    promptEn: 'Which entrepreneur category does the applicant (or 51%+ controlling stake holder) belong to?',
    promptHi: 'आवेदक (या 51%+ हिस्सेदारी धारक) किस उद्यमी श्रेणी से संबंधित है?',
    options: [
      { value: 'woman', labelEn: 'Woman entrepreneur', labelHi: 'महिला उद्यमी' },
      { value: 'sc', labelEn: 'Scheduled Caste (SC)', labelHi: 'अनुसूचित जाति (SC)' },
      { value: 'st', labelEn: 'Scheduled Tribe (ST)', labelHi: 'अनुसूचित जनजाति (ST)' },
      { value: 'other', labelEn: 'General / Other (Male, non-SC/ST)', labelHi: 'सामान्य / अन्य (पुरुष, गैर-SC/ST)' },
    ],
  },
  isGreenfieldProject: {
    field: 'isGreenfieldProject',
    type: 'boolean',
    promptEn: 'Is this a first-time (greenfield) enterprise project?',
    promptHi: 'क्या यह पहली बार शुरू की जाने वाली (ग्रीनफील्ड) उद्यम परियोजना है?',
  },
  isBankDefaulter: {
    field: 'isBankDefaulter',
    type: 'boolean',
    promptEn: 'Is the borrower currently in default to any bank or financial institution?',
    promptHi: 'क्या उधारकर्ता वर्तमान में किसी बैंक या वित्तीय संस्थान का चूककर्ता (डिफॉल्टर) है?',
  },
  girlChildAge: {
    field: 'girlChildAge',
    type: 'number',
    promptEn: 'What is the girl child’s age (in years)?',
    promptHi: 'बालिका की आयु (वर्षों में) कितनी है?',
  },
  isGirlChildResidentIndian: {
    field: 'isGirlChildResidentIndian',
    type: 'boolean',
    promptEn: 'Is the girl child a resident Indian citizen?',
    promptHi: 'क्या बालिका भारत की निवासी नागरिक है?',
  },
  existingFamilySsyAccounts: {
    field: 'existingFamilySsyAccounts',
    type: 'number',
    promptEn: 'How many Sukanya Samriddhi accounts already exist in the family?',
    promptHi: 'परिवार में पहले से कितने सुकन्या समृद्धि खाते खुले हैं?',
  },
  isRuralHousehold: {
    field: 'isRuralHousehold',
    type: 'boolean',
    promptEn: 'Does the applicant belong to a rural household (outside Delhi and Chandigarh)?',
    promptHi: 'क्या आवेदक ग्रामीण परिवार (दिल्ली और चंडीगढ़ को छोड़कर) से संबंधित है?',
  },
  isShgMember: {
    field: 'isShgMember',
    type: 'boolean',
    promptEn: 'Is the applicant a member of a DAY-NRLM Self-Help Group (SHG)?',
    promptHi: 'क्या आवेदक DAY-NRLM स्वयं सहायता समूह (SHG) की सदस्य है?',
  },
  isAdmittedTop860NirfHei: {
    field: 'isAdmittedTop860NirfHei',
    type: 'boolean',
    promptEn: 'Have you secured admission in one of the top 860 NIRF-ranked Higher Education Institutions (HEIs)?',
    promptHi: 'क्या आपने एनआईआरएफ रैंकिंग के शीर्ष 860 उच्च शिक्षण संस्थानों (HEIs) में से किसी में प्रवेश प्राप्त किया है?',
  },
  isFarmingEntityOrGroup: {
    field: 'isFarmingEntityOrGroup',
    type: 'boolean',
    promptEn: 'Are you an eligible farmer, FPO, SHG, JLG, Water User Association, or Cooperative?',
    promptHi: 'क्या आप पात्र किसान, एफपीओ, एसएचजी, जेएलजी, जल उपयोगकर्ता संघ या सहकारी समिति हैं?',
  },
  isPostHarvestOrSolarPumpProject: {
    field: 'isPostHarvestOrSolarPumpProject',
    type: 'boolean',
    promptEn: 'Is the loan for post-harvest management infrastructure, community farming assets, or eligible solar pump convergence?',
    promptHi: 'क्या ऋण फसल-कटाई उपरांत प्रबंधन अवसंरचना, सामुदायिक कृषि परिसंपत्ति या पात्र सौर पंप अभिसरण के लिए है?',
  },
  wantsSolarPumpOrGridSolarPlant: {
    field: 'wantsSolarPumpOrGridSolarPlant',
    type: 'boolean',
    promptEn: 'Are you applying for a standalone solar pump, agricultural pump solarization, or a grid-connected solar plant (up to 2 MW)?',
    promptHi: 'क्या आप स्टैंडअलोन सौर पंप, कृषि पंप सौरीकरण या ग्रिड से जुड़े सौर ऊर्जा संयंत्र (2 मेगावाट तक) के लिए आवेदन कर रहे हैं?',
  },
  isPregnantOrLactatingMother: {
    field: 'isPregnantOrLactatingMother',
    type: 'boolean',
    promptEn: 'Is the applicant a pregnant woman or lactating mother seeking maternity benefits?',
    promptHi: 'क्या आवेदक मातृत्व लाभ चाहने वाली गर्भवती महिला या स्तनपान कराने वाली माता हैं?',
  },
  socialCategory: {
    field: 'socialCategory',
    type: 'select',
    promptEn: 'Which social category do you belong to? (Used to check official relaxation rules like SC/ST)',
    promptHi: 'आप किस सामाजिक श्रेणी से संबंधित हैं? (SC/ST छूट नियमों की जांच हेतु)',
    options: [
      { value: 'general', labelEn: 'General / Unreserved', labelHi: 'सामान्य / अनारक्षित' },
      { value: 'obc', labelEn: 'OBC', labelHi: 'अन्य पिछड़ा वर्ग (OBC)' },
      { value: 'sc', labelEn: 'Scheduled Caste (SC)', labelHi: 'अनुसूचित जाति (SC)' },
      { value: 'st', labelEn: 'Scheduled Tribe (ST)', labelHi: 'अनुसूचित जनजाति (ST)' },
    ],
  },
  hasTwinsOrTriplets: {
    field: 'hasTwinsOrTriplets',
    type: 'boolean',
    promptEn: 'Are the additional accounts being opened for twins or triplets? (Official exception check)',
    promptHi: 'क्या अतिरिक्त खाते जुड़वां या तिड़वां बच्चों के लिए खोले जा रहे हैं? (आधिकारिक अपवाद जांच)',
  },
  isMigrantOrDifferentAddress: {
    field: 'isMigrantOrDifferentAddress',
    type: 'boolean',
    promptEn: 'Is your current residing address different from the address on your Aadhaar?',
    promptHi: 'क्या आपका वर्तमान निवास पता आपके आधार कार्ड के पते से भिन्न है?',
  },
  isNationalTrustActDisability: {
    field: 'isNationalTrustActDisability',
    type: 'boolean',
    promptEn: 'Is the applicant covered under the National Trust Act (Autism, Cerebral Palsy, Intellectual Disability, or Multiple Disabilities)?',
    promptHi: 'क्या आवेदक राष्ट्रीय न्यास अधिनियम (ऑटिज्म, सेरेब्रल पाल्सी, बौद्धिक दिव्यांगता या बहु-दिव्यांगता) के अंतर्गत आता है?',
  },
  hasValidDisabilityCertificateOrUdid: {
    field: 'hasValidDisabilityCertificateOrUdid',
    type: 'boolean',
    promptEn: 'Does the applicant hold a valid disability certificate with a UDID Card or UDID enrolment number?',
    promptHi: 'क्या आवेदक के पास वैध दिव्यांगता प्रमाण पत्र और UDID कार्ड या UDID नामांकन संख्या है?',
  },
  isPersonWithDisability: {
    field: 'isPersonWithDisability',
    type: 'boolean',
    promptEn: 'Is the applicant a Person with Disability (PwD)?',
    promptHi: 'क्या आवेदक दिव्यांगजन (PwD) हैं?',
  },
  needsAssistiveDevice: {
    field: 'needsAssistiveDevice',
    type: 'boolean',
    promptEn: 'Does the applicant require certified aids or assistive devices (e.g., wheelchair, hearing aid, prostheses)?',
    promptHi: 'क्या आवेदक को प्रमाणित सहायक उपकरण (जैसे व्हीलचेयर, श्रवण यंत्र, कृत्रिम अंग) की आवश्यकता है?',
  },
  needsRespiteOrResidentialCare: {
    field: 'needsRespiteOrResidentialCare',
    type: 'boolean',
    promptEn: 'Does the applicant need respite or residential group-home care at a Samarth Centre?',
    promptHi: 'क्या आवेदक को समर्थ केंद्र में राहत या आवासीय समूह आवास देखभाल की आवश्यकता है?',
  },
};

function buildFallbackQuestion(rule) {
  const type =
    rule.operator === 'boolean'
      ? 'boolean'
      : ['lt', 'lte', 'gt', 'gte'].includes(rule.operator) || typeof rule.value === 'number'
        ? 'number'
        : Array.isArray(rule.value)
          ? 'select'
          : 'text';

  const base = {
    field: rule.field,
    type,
    promptEn: rule.labelEn || `Please provide: ${rule.field}`,
    promptHi: rule.labelHi || `कृपया जानकारी दें: ${rule.field}`,
  };

  if (type === 'select' && Array.isArray(rule.value)) {
    base.options = [
      ...rule.value.map((v) => ({ value: String(v), labelEn: String(v), labelHi: String(v) })),
      { value: 'other', labelEn: 'Other', labelHi: 'अन्य' },
    ];
  }

  return base;
}

/**
 * Returns ONLY the questions needed for this scheme's rules that have not yet been answered.
 * Never asks twice and strictly blocks Aadhaar, PAN, or bank number fields.
 */
export function getQuestionsForRules(rules = [], existingAnswers = {}) {
  const seenFields = new Set();
  const questions = [];

  for (const rule of rules) {
    const field = rule.field;
    if (!field || seenFields.has(field)) continue;
    seenFields.add(field);

    // Safety rule: never ask for Aadhaar, PAN, or bank numbers
    if (isForbiddenPiiField(field)) continue;

    // Never ask twice if already answered
    const current = existingAnswers[field];
    const isAnswered = current !== undefined && current !== null && current !== '';
    if (isAnswered) continue;

    const definition = QUESTION_BANK[field] || buildFallbackQuestion(rule);
    questions.push(definition);
  }

  return questions;
}
