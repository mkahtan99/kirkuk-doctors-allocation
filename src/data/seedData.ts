import {
  AuditLogEntry,
  Doctor,
  DoctorGender,
  Specialty,
  SpecialtyTag,
  SystemState,
} from '../types/allocation';

export const INITIAL_SPECIALTIES: Specialty[] = [
  { id: 'spec_01', order: 1, name: 'الباطنية', seats: 10, tags: ['MAJOR'] },
  { id: 'spec_02', order: 2, name: 'الجراحة العامة', seats: 10, tags: ['MAJOR'] },
  { id: 'spec_03', order: 3, name: 'الأطفال', seats: 18, tags: ['MAJOR'] },
  { id: 'spec_04', order: 4, name: 'النسائية والتوليد', seats: 18, tags: ['MAJOR', 'حافز'] },
  { id: 'spec_05', order: 5, name: 'الجلدية', seats: 1, tags: ['MINOR'] },
  { id: 'spec_06', order: 6, name: 'العيون', seats: 2, tags: ['MINOR'] },
  { id: 'spec_07', order: 7, name: 'الأنف والأذن والحنجرة (ENT)', seats: 2, tags: ['MINOR'] },
  { id: 'spec_08', order: 8, name: 'الجراحة التجميلية', seats: 5, tags: ['MINOR'] },
  { id: 'spec_09', order: 9, name: 'البولية', seats: 9, tags: ['MINOR'] },
  { id: 'spec_10', order: 10, name: 'طب الجملة العصبية', seats: 2, tags: ['MINOR'] },
  { id: 'spec_11', order: 11, name: 'المفاصل', seats: 6, tags: ['MINOR'] },
  { id: 'spec_12', order: 12, name: 'الطب الطبيعي والتأهيل', seats: 0, tags: ['MINOR'] },
  { id: 'spec_13', order: 13, name: 'التنفسية', seats: 2, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_14', order: 14, name: 'الكلية للبالغين (أمراض الكلى)', seats: 2, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_15', order: 15, name: 'الأشعة التشخيصية', seats: 10, tags: ['MINOR'] },
  { id: 'spec_16', order: 16, name: 'الإيكو', seats: 5, tags: ['MINOR'] },
  { id: 'spec_17', order: 17, name: 'النسيج المرضي', seats: 5, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_18', order: 18, name: 'فسلجة الأعصاب', seats: 2, tags: ['MINOR'] },
  { id: 'spec_19', order: 19, name: 'أمراض الدم السريري', seats: 0, tags: ['MINOR'] },
  { id: 'spec_20', order: 20, name: 'الكسور', seats: 9, tags: ['MAJOR'] },
  { id: 'spec_21', order: 21, name: 'السمع والتخاطب', seats: 0, tags: ['MINOR'] },
  { id: 'spec_22', order: 22, name: 'التخدير', seats: 3, tags: ['MAJOR', 'شحيح', 'حافز'] },
  { id: 'spec_23', order: 23, name: 'طب الأسرة', seats: 5, tags: ['MAJOR', 'محفظة'] },
  { id: 'spec_24', order: 24, name: 'طب الطوارئ', seats: 0, tags: ['MAJOR', 'شحيح', 'حافز'] },
  { id: 'spec_25', order: 25, name: 'الطب النفسي', seats: 1, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_26', order: 26, name: 'الطب العدلي', seats: 0, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_27', order: 27, name: 'الطب النووي', seats: 0, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_28', order: 28, name: 'العلاج الإشعاعي', seats: 0, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_29', order: 29, name: 'الأورام', seats: 3, tags: ['MINOR', 'شحيح'] },
  {
    id: 'spec_30',
    order: 30,
    name: 'جراحة الصدر',
    seats: 2,
    tags: ['MINOR', 'شحيح'],
  },
  { id: 'spec_31', order: 31, name: 'جراحة الأطفال', seats: 2, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_32', order: 32, name: 'جراحة الجملة العصبية', seats: 4, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_33', order: 33, name: 'أمراض دم أطفال', seats: 1, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_34', order: 34, name: 'أمراض دم بالغين', seats: 3, tags: ['MINOR'] },
];

interface RawDoctorRecord {
  rank: number;
  accountNum?: number;
  fullName: string;
  gpa: number;
  gender: DoctorGender;
  residence: string;
  workplace: string;
  notes: string;
}

const RAW_DOCTORS_DATA: RawDoctorRecord[] = [
  { rank: 1, fullName: 'ژيار محسن جعفر محمد', gpa: 86.4169, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 2, fullName: 'شيماء حميد عزيز حمد', gpa: 84.3019, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 3, fullName: 'مروه سهيل خالد علي', gpa: 83.1642, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 4, fullName: 'قيس عبد الرحمن محمد محمود', gpa: 79.654, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 5, fullName: 'فاطمه فاروق شلاش خلف', gpa: 79.276, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة صلاح الدين', notes: 'مناطق هـ1' },
  { rank: 6, fullName: 'خنده خالد حمه شريف', gpa: 79.13, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 7, fullName: 'هه لويست نور الدين عمر شريف', gpa: 78.771, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 8, fullName: 'محمود مؤيد محمود احمد', gpa: 78.6638, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 9, fullName: 'مهند يونس حسن شيال', gpa: 78.1636, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 10, fullName: 'مريم صالح محمد زمام', gpa: 77.896, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 11, fullName: 'عبد الرحمن مجيد علي عبد الله', gpa: 77.265, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 12, fullName: 'ايه عبد الباسط هذال محمد', gpa: 77.199, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة صلاح الدين', notes: '' },
  { rank: 13, fullName: 'ايلاف عباس عادل جهاد', gpa: 76.5734, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 14, fullName: 'ابراهيم محمد ابوبكر محمود', gpa: 76.3036, gender: 'ذكر', residence: 'كركوك', workplace: 'غير منظم', notes: 'مضاف من قائمة غير المنظمين' },
  { rank: 15, fullName: 'حمزه سليمان عبد عواد', gpa: 75.681, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 16, fullName: 'ابراهيم مؤيد مصطفى عمر', gpa: 75.5374, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 17, fullName: 'مريم سردار علي حسن', gpa: 75.486, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 18, fullName: 'ميديا نوزاد محمد صالح عمر', gpa: 74.8631, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 19, fullName: 'زينب ايدن محمد نوري لطيف', gpa: 74.8373, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 20, fullName: 'شيماء رمضان احمد بهرام', gpa: 74.5994, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 21, fullName: 'ده شني جبار جلال توفيق', gpa: 74.4966, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ 2' },
  { rank: 22, fullName: 'هدى عدنان ولي محمد', gpa: 74.175, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ1' },
  { rank: 23, fullName: 'دعاء رفعت محمد يعقوب', gpa: 73.8472, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 24, fullName: 'محمد ريبوار فائق فريق', gpa: 73.8351, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 25, fullName: 'نبأ اياد كريم محمد', gpa: 73.625, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 26, fullName: 'امينة عصام عبد العزيز خضر', gpa: 73.5833, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 27, fullName: 'محمد نجم علي رضا محمد', gpa: 73.41, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 28, fullName: 'حسين خليل ابراهيم عطيه', gpa: 73.36, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 29, fullName: 'علي عباس احمد عبدالله', gpa: 73.31208, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 30, fullName: 'ريم اسماعيل ابراهيم عبدالله', gpa: 73.1585, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 31, fullName: 'نور جمال محمود علي مردان', gpa: 72.9439, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 32, fullName: 'مصطفى رافع محمد صالح حسين', gpa: 72.742, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 33, fullName: 'الن عبد الواحد احمد عزيز', gpa: 72.71, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ1' },
  { rank: 34, fullName: 'حوراء احمد حسن عسكر', gpa: 72.6589, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 35, fullName: 'ميمونه عطا الله جسام محمد', gpa: 72.578, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 36, fullName: 'حسن محمد عبد الأمير مصطفى', gpa: 72.562, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 37, fullName: 'اسماعيل عدنان انور حكمت', gpa: 72.54, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 38, fullName: 'نور عبد الوهاب حسن كاكي', gpa: 72.5379, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق ه1' },
  { rank: 39, fullName: 'عائشه سليمان مصطفى محمد', gpa: 72.521, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 40, fullName: 'هبه ملك ولي معروف', gpa: 72.076, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 41, fullName: 'حوراء صهيب تحسين انور', gpa: 71.9527, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 42, fullName: 'ريژوان نوزاد فاضل عبدالله', gpa: 71.81792, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 43, fullName: 'ايمان خليل ابراهيم عبد الله', gpa: 71.737, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 44, fullName: 'زينة صلاح رضا علي', gpa: 71.5044, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 45, fullName: 'زينة حسن علي مصطفى', gpa: 71.384, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 46, fullName: 'محمد قاسم زين العابدين محمد', gpa: 71.233, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 47, fullName: 'علي طارق فائق محمد', gpa: 71.0291, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ 2' },
  { rank: 48, fullName: 'بيكه رد وهاب ياسين رمضان', gpa: 71.0103, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 49, fullName: 'همام ابراهيم رمضان حسن', gpa: 70.967, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 50, fullName: 'مصطفى موسى عسكر محمد', gpa: 70.917, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 51, fullName: 'لارا يوسف ناصح سعيد', gpa: 70.6104, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 52, fullName: 'ايمان فاروق رفيق شفيق', gpa: 70.3895, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 53, fullName: 'أيمان شيت مطلك احمد', gpa: 69.972, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة صلاح الدين', notes: '' },
  { rank: 54, fullName: 'مصطفى جواد نعمت حسين', gpa: 69.96, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 55, fullName: 'هدى علي ابراهيم محمد', gpa: 69.841, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 56, fullName: 'محمد ايدن عمر محي الدين', gpa: 69.8027, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'المناطق الاحتجاز' },
  { rank: 57, fullName: 'ايمان لطيف عبدالرحمن خورشيد', gpa: 69.79, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ 2' },
  { rank: 58, fullName: 'هاله شهاب احمد محمد', gpa: 69.697, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 59, fullName: 'علي عباس حمدي بكتاش', gpa: 69.6895, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 60, fullName: 'داليا مسعود سليم كامل', gpa: 69.0858, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 61, fullName: 'زياد صالح غضيب احميد', gpa: 69.083, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 62, fullName: 'كابان فؤاد حسين نادر', gpa: 68.9393, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 63, fullName: 'عبد الحليم خليل حسين محمود', gpa: 68.4754, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 64, fullName: 'دانية عبد الله مصلح وهب', gpa: 68.1638, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 65, fullName: 'محمد خالد حسين عواد', gpa: 67.8729, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 66, fullName: 'طارق حمود خلف صالح', gpa: 67.808, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 67, fullName: 'حسام محمد حسين حمد', gpa: 67.699, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 68, fullName: 'أيه حمد امين جمعة حمد امين', gpa: 67.4006, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 69, fullName: 'رسل قحطان حسين جاسم', gpa: 67.3186, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 70, fullName: 'نرمين شيرزاد خطاب عبد الله', gpa: 67.189, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 71, fullName: 'هوازن عواد حسين عبد جميل', gpa: 67.062, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 72, fullName: 'جنة عبد الهادي صالح قادر', gpa: 66.5623, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 73, fullName: 'محمد قحطان رشاد زينل', gpa: 66.5602, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 74, fullName: 'كاظم مطشر خضر عباس', gpa: 66.47155, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 75, fullName: 'ألماس حسن احمد علي', gpa: 66.4253, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 76, fullName: 'نور محمد فتح الله مصطفى', gpa: 66.1834, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 77, fullName: 'اسامه محمد احمد سكران', gpa: 65.914, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 78, fullName: 'ساره عادل اسماعيل مولود', gpa: 65.7292, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 79, fullName: 'فريا فرهاد نوري امين', gpa: 65.3945, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 80, fullName: 'مصطفى محمد مصطفى زينل', gpa: 65.2408, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'المناطق الاحتجاز' },
  { rank: 81, fullName: 'نور علي مصطفى محمد', gpa: 64.698, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 82, fullName: 'رواسي عبد الحميد عبدالله حسين', gpa: 64.5006, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 83, fullName: 'بان احمد عباس فرحان', gpa: 64.319, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 84, fullName: 'أطياف عزيز عبدالله خضر', gpa: 64.27745, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 85, fullName: 'شاجوان كاميران فاضل عثمان', gpa: 64.2652, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 86, fullName: 'محمد فاضل حبيب محمود', gpa: 64.2426, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 87, fullName: 'ساره عبدالباسط عبد الستار كريم', gpa: 64.2152, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 88, fullName: 'هارون رشيد حمد منصور', gpa: 64.206, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ 2' },
  { rank: 89, fullName: 'يحيى عمر عباس احمد', gpa: 64.0191, gender: 'ذكر', residence: 'كركوك', workplace: 'غير منظم', notes: 'مضاف من قائمة غير المنظمين' },
  { rank: 90, fullName: 'سعيد مهدي صالح خليل', gpa: 63.728, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 91, fullName: 'لافان فتح الله عبد الله احمد', gpa: 63.7122, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 92, fullName: 'انور قيس شكور مجيد', gpa: 63.6941, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 93, fullName: 'احمد جاسم نادر سمايل', gpa: 63.23, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 94, fullName: 'رفل احمد مرشد شكور', gpa: 62.94443, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 95, fullName: 'محمد خالد فائق ياسين', gpa: 62.689, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: 'مناطق هـ 2' },
  { rank: 96, fullName: 'احمد ابراهيم خميس ثلج', gpa: 62.6761, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 97, fullName: 'واثق اسود حبيب حميد', gpa: 62.6516, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 98, fullName: 'تبارك احمد شوقي هزيم', gpa: 62.4147, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 99, fullName: 'ايمان شيركو قادر عبدالله', gpa: 62.2898, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 100, fullName: 'هه ناو شلال عبدل احمد', gpa: 62.2202, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 101, fullName: 'ساره حسن محمد نوري ساقي', gpa: 62.127, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 102, fullName: 'سحر اسماعيل علي امين', gpa: 62.1102, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 103, fullName: 'ساره ياسين صديق محمد', gpa: 62.0728, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 104, fullName: 'مينا نجم الدين غيب الله محمد رضا', gpa: 61.8429, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 105, fullName: 'احمد ابراهيم جاسم محمد', gpa: 61.69603, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 106, fullName: 'ايمان ساجد شكر محمد', gpa: 61.5831, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 107, fullName: 'اسامة علي احمد حمدامين', gpa: 61.5004, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 108, fullName: 'انسام عدنان دهام احمد', gpa: 61.3069, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 109, fullName: 'شيماء بكر مولود امين', gpa: 61.23, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 110, fullName: 'نور زين العابدين فائق محمد', gpa: 61.0929, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 111, fullName: 'شهد محمد صالح يوسف', gpa: 60.7457, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 112, fullName: 'اسمهان عاشور عبد احمد', gpa: 60.63, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 113, fullName: 'سراب هيوا نامق علي', gpa: 60.3862, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 114, fullName: 'عبدالله برجس صاحب عبدالله', gpa: 60.22, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 115, fullName: 'عدن عبد المعين شبيب حمد', gpa: 60.136, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 116, fullName: 'محمد حيدر عمر عبدالله', gpa: 60.1068, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 117, fullName: 'محمد عبدالله اسود خلف', gpa: 60.0801, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 118, fullName: 'حسين عبد النبي شكور محمد', gpa: 59.9656, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 119, fullName: 'محمد مزاحم جاسم توفيق', gpa: 59.6947, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 120, fullName: 'ريژين علي عبدالله امين', gpa: 59.6262, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 121, accountNum: 143, fullName: 'حراء زياد ادريس حسين', gpa: 59.568, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 122, accountNum: 121, fullName: 'دنيا احمد خالد عيسى', gpa: 59.502, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 123, accountNum: 122, fullName: 'شاد شوان عبدالله فرج', gpa: 59.27, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 124, accountNum: 123, fullName: 'سندس ميران علي احمد', gpa: 59.1734, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 125, accountNum: 124, fullName: 'غدير ادريس قاسم كاظم', gpa: 59.1526, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 126, accountNum: 125, fullName: 'فاطمه احمد خضير ساجت', gpa: 58.96, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 127, accountNum: 126, fullName: 'عبد الرحمن عبود شهاب حمد', gpa: 58.8376, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 128, accountNum: 127, fullName: 'اية طارق رشيد شريف', gpa: 58.7967, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 129, accountNum: 128, fullName: 'شه بول طه علي محمد', gpa: 58.6205, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 130, accountNum: 129, fullName: 'الاء اكرم فخرالدين خليفه', gpa: 58.23, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 131, accountNum: 130, fullName: 'اسيا عادل نايف سالم', gpa: 58.22915, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 132, accountNum: 131, fullName: 'ضحى حسين علي محمد', gpa: 58.006, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 133, accountNum: 132, fullName: 'ملاك اسكندر زين العابدين محمد', gpa: 57.6994, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 134, accountNum: 133, fullName: 'عامر خالد حمد حمادة', gpa: 57.203, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 135, accountNum: 134, fullName: 'ديرين زرار احمد ابراهيم', gpa: 57.0056, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 136, accountNum: 135, fullName: 'ساوين خورشيد قادر حسن', gpa: 56.9142, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 137, accountNum: 136, fullName: 'فاطمة حازم خليل توفيق', gpa: 56.74501, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 138, accountNum: 137, fullName: 'احمد فرمان بهرام عارف', gpa: 56.6962, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 139, accountNum: 138, fullName: 'دياري صديق محمود احمد', gpa: 54.5184, gender: 'ذكر', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 140, accountNum: 139, fullName: 'ظلال محمود حسين احمد', gpa: 54.4479, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 141, accountNum: 140, fullName: 'ديلان رمضان مصطفى نوري', gpa: 52.18, gender: 'أنثى', residence: 'كركوك', workplace: 'غير منظم', notes: 'مضاف من قائمة غير المنظمين' },
  { rank: 142, accountNum: 141, fullName: 'مريم هشام عزالدين سليمان', gpa: 51.86, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
  { rank: 143, accountNum: 142, fullName: 'لارا عبد الوهاب عمر محمد', gpa: 51.09, gender: 'أنثى', residence: 'كركوك', workplace: 'دائرة صحة كركوك', notes: '' },
];

function deterministicPassword(seq: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  let seed = seq * 7919 + 13579;
  for (let i = 0; i < 6; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    code += chars[seed % chars.length];
  }
  return `KRK-${code}`;
}

export const INITIAL_DOCTORS: Doctor[] = RAW_DOCTORS_DATA.map((rec) => {
  const accountIndex = rec.accountNum ?? rec.rank;
  const padded = String(accountIndex).padStart(3, '0');
  return {
    id: `doc_${padded}`,
    seq: rec.rank,
    fullName: rec.fullName,
    gpa: rec.gpa,
    gender: rec.gender,
    residence: rec.residence,
    workplace: rec.workplace,
    notes: rec.notes,
    username: `doc${padded}`,
    password: deterministicPassword(accountIndex),
    preferences: [],
  };
});

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'log_init_001',
    timestamp: '2026-12-03T08:00:00.000Z',
    actorRole: 'system',
    actorName: 'النظام الإلكتروني',
    actionType: 'SYSTEM_RESET',
    summary: `تهيئة النظام ببيانات دائرة صحة كركوك المعتمدة: ${INITIAL_SPECIALTIES.length} اختصاصاً (142 مقعداً) و${INITIAL_DOCTORS.length} طبيباً.`,
  },
];

export function createInitialSystemState(): SystemState {
  return {
    specialties: INITIAL_SPECIALTIES.map((s) => ({ ...s, tags: [...s.tags] })),
    doctors: INITIAL_DOCTORS.map((d) => ({ ...d, preferences: [...d.preferences] })),
    tieResolutions: {},
    settings: {
      submissionOpen: true,
      isFinalized: false,
      showTagsPublicly: true,
      adminPassword: 'admin',
      finalizedAt: null,
      minPreferences: 10,
      submissionDeadline: null,
    },
    adminUsers: [],
    auditLogs: [...INITIAL_AUDIT_LOGS],
  };
}

export function getTagStyle(tag: SpecialtyTag): { label: string; className: string } {
  switch (tag) {
    case 'MAJOR':
      return { label: 'MAJOR', className: 'bg-slate-800 text-white border-slate-800' };
    case 'MINOR':
      return { label: 'MINOR', className: 'bg-slate-100 text-slate-700 border-slate-300' };
    case 'حافز':
      return { label: 'حافز', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' };
    case 'شحيح':
      return { label: 'شحيح', className: 'bg-amber-50 text-amber-800 border-amber-300' };
    case 'محفظة':
      return { label: 'محفظة', className: 'bg-sky-50 text-sky-800 border-sky-300' };
  }
}
