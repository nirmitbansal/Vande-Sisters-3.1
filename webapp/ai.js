const toggleKeyBtn = document.getElementById('toggleKeyBtn');
const resetChatBtn = document.getElementById('resetChatBtn');
const activeModelBadge = document.getElementById('activeModelBadge');
const railQuotaBadge = document.getElementById('railQuotaBadge');
const apiKeyPanel = document.getElementById('apiKeyPanel');
const geminiKeyInput = document.getElementById('geminiKeyInput');
const railRadarKeyInput = document.getElementById('railRadarKeyInput');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const clearKeyBtn = document.getElementById('clearKeyBtn');

const aiChatLog = document.getElementById('aiChatLog');
const aiImageAttachBar = document.getElementById('aiImageAttachBar');
const aiImageName = document.getElementById('aiImageName');
const aiRemoveImgBtn = document.getElementById('aiRemoveImgBtn');
const aiImageInput = document.getElementById('aiImageInput');
const aiPhotoBtn = document.getElementById('aiPhotoBtn');
const aiMicBtn = document.getElementById('aiMicBtn');
const aiPromptInput = document.getElementById('aiPromptInput');
const aiSendBtn = document.getElementById('aiSendBtn');

const IS_LOCAL_DEV =
  window.location.protocol === 'file:' ||
  ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

const GEMINI_KEY_STORAGE = 'vande_gemini_api_key_v31';
const RAILRADAR_KEY_STORAGE = 'vande_railradar_api_key_v31';
const RAILRADAR_QUOTA_STORAGE = 'vande_railradar_quota_v31';
const FAMILY_PASSCODE_STORAGE = 'vande_family_passcode_v31';
const CHAT_SESSION_STORAGE = 'vande_chat_session_v31';
const ROUTE_CACHE_STORAGE = 'vande_irctc_first_route_cache_v8';
const ROUTE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const WEEKDAY_BACKUP_CACHE_STORAGE = 'vande_weekday_route_backup_v1';
const WEEKDAY_BACKUP_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const TRAIN_HALTS_CACHE_STORAGE = 'vande_train_halts_cache_v1';
const TRAIN_HALTS_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const RAILRADAR_BASE = 'https://api.railradar.in/v1';
const MAX_AGENT_TOOL_STEPS = 2;
const TEXT_CALL_TIMEOUT_MS = 14500;
const MEDIA_CALL_TIMEOUT_MS = 18000;
const FAST_SEARCH_LLM_GRACE_MS = 6000;
const MODEL_COOLDOWN_MS = 2 * 60 * 1000;

const FREE_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen'
];

let preferredModelIdx = 0;
const modelCooldownUntil = new Map();
const localModelThinkingMode = new Map();

const VALID_MODES = new Set(['NORMAL', 'ARP']);
const VALID_QUOTAS = new Set(['GENERAL', 'TATKAL', 'PREMIUM TATKAL', 'LADIES', 'LOWER BERTH/SR.CITIZEN']);
const VALID_CLASSES = new Set(['SL', '3E', '3A', '2A', '1A', 'CC', 'EC', '2S']);
const VALID_PAYMENTS = new Set(['QR_SCAN', 'CREDIT_CARD', 'NETBANKING', 'E_WALLET']);
const VALID_FOOD = new Set(['WANT_FOOD', 'NO_FOOD']);
const VALID_BANKS = new Set([
  'City Union Bank',
  'Punjab National Bank',
  'IDFC First Bank',
  'Canara Bank',
  'Indian Bank',
  'Kotak Mahindra Bank',
  'Karur Vysya Bank',
  'State Bank of India'
]);

const AC_CLASSES_SET = new Set(['1A', '2A', '3A', '3E', 'CC', 'EC', 'EV']);
const TATKAL_EXCLUDED_CLASSES = new Set(['1A', 'EC', 'EA']);
const AC_TATKAL_CLASSES = ['2A', '3A', '3E', 'CC'];
const NON_AC_TATKAL_CLASSES = ['SL', '2S'];
const SECONDARY_SUBURBAN_CODES = new Set();

const FAST_CITY_MAP = {
  mumbai: ['CSMT', 'MMCT', 'LTT', 'BDTS', 'DR', 'DDR', 'BVI', 'ADH', 'TNA', 'KYN', 'PNVL', 'BSR'],
  bombay: ['CSMT', 'MMCT', 'LTT', 'BDTS', 'DR', 'DDR', 'BVI', 'ADH', 'TNA', 'KYN', 'PNVL', 'BSR'],
  'mumbai central': ['MMCT'],
  'navi mumbai': ['PNVL', 'LTT', 'CSMT'],
  panvel: ['PNVL'],
  borivali: ['BVI'],
  bandra: ['BDTS'],
  'bandra terminus': ['BDTS'],
  dadar: ['DR', 'DDR'],
  andheri: ['ADH'],
  kalyan: ['KYN'],
  thane: ['TNA'],
  vasai: ['BSR'],
  'vasai road': ['BSR'],
  'lokmanya tilak': ['LTT'],
  kurla: ['LTT'],
  csmt: ['CSMT'],
  cstm: ['CSMT'],
  'chhatrapati shivaji': ['CSMT'],
  vt: ['CSMT'],
  mmct: ['MMCT'],
  bdts: ['BDTS'],
  ltt: ['LTT'],
  delhi: ['NDLS', 'NZM', 'ANVT', 'DEE', 'DLI'],
  'new delhi': ['NDLS', 'NZM', 'ANVT'],
  'old delhi': ['DLI'],
  nizamuddin: ['NZM'],
  'hazrat nizamuddin': ['NZM'],
  'anand vihar': ['ANVT'],
  'sarai rohilla': ['DEE'],
  delhi_cantt: ['DEC'],
  ghaziabad: ['GZB'],
  noida: ['NDLS', 'ANVT', 'GZB'],
  faridabad: ['FDB'],
  gurgaon: ['GGN'],
  gurugram: ['GGN'],
  kolkata: ['HWH', 'SDAH', 'KOAA'],
  calcutta: ['HWH', 'SDAH', 'KOAA'],
  howrah: ['HWH'],
  sealdah: ['SDAH'],
  shalimar: ['SHM'],
  santragachi: ['SRC'],
  bengaluru: ['SBC', 'YPR', 'SMVB'],
  bangalore: ['SBC', 'YPR', 'SMVB'],
  banglore: ['SBC', 'YPR', 'SMVB'],
  yesvantpur: ['YPR'],
  yeshwanthpur: ['YPR'],
  krishnarajapuram: ['KJM'],
  chennai: ['MAS', 'MS', 'TBM'],
  madras: ['MAS', 'MS'],
  egmore: ['MS'],
  tambaram: ['TBM'],
  hyderabad: ['SC', 'HYB', 'KCG'],
  hydrabad: ['SC', 'HYB', 'KCG'],
  secunderabad: ['SC'],
  kachiguda: ['KCG'],
  lingampalli: ['LPI'],
  jaipur: ['JP'],
  gandhinagar_jaipur: ['GADJ'],
  durgapura: ['DPA'],
  pune: ['PUNE'],
  shivajinagar: ['SVJR'],
  dhaulpur: ['DHO'],
  dholpur: ['DHO'],
  agra: ['AGC', 'AF'],
  'agra cantt': ['AGC'],
  'agra fort': ['AF'],
  gwalior: ['GWL'],
  morena: ['MRA'],
  jhansi: ['VGLJ', 'JHS'],
  'virangana lakshmibai': ['VGLJ', 'JHS'],
  lakshmibai: ['VGLJ'],
  bhopal: ['BPL', 'RKMP'],
  'rani kamalapati': ['RKMP', 'BPL'],
  habibganj: ['RKMP', 'BPL'],
  itarsi: ['ET'],
  jabalpur: ['JBP'],
  katni: ['KTE'],
  satna: ['STA'],
  rewa: ['REWA'],
  sagar: ['SGO'],
  kota: ['KOTA'],
  bundi: ['BUDI'],
  ahmedabad: ['ADI', 'SBIB'],
  ahmedbad: ['ADI', 'SBIB'],
  amdavad: ['ADI', 'SBIB'],
  sabarmati: ['SBIB', 'ADI'],
  gandhinagar: ['GNC', 'ADI'],
  surat: ['ST', 'UDN'],
  udhna: ['UDN', 'ST'],
  vadodara: ['BRC'],
  vadodra: ['BRC'],
  baroda: ['BRC'],
  anand: ['ANND'],
  nadiad: ['ND'],
  bharuch: ['BH'],
  ankleshwar: ['AKV'],
  valsad: ['BL'],
  vapi: ['VAPI'],
  navsari: ['NVS'],
  rajkot: ['RJT'],
  jamnagar: ['JAM'],
  bhavnagar: ['BVC'],
  gandhidham: ['GIM'],
  bhuj: ['BHUJ'],
  junagadh: ['JND'],
  veraval: ['VRL'],
  dwarka: ['DWK'],
  okha: ['OKHA'],
  mehsana: ['MSH'],
  palanpur: ['PNU'],
  indore: ['INDB'],
  ujjain: ['UJN'],
  dewas: ['DWX'],
  ratlam: ['RTM'],
  nagda: ['NAD'],
  neemuch: ['NMH'],
  mandsaur: ['MDS'],
  khandwa: ['KNW'],
  burhanpur: ['BAU'],
  mathura: ['MTJ'],
  vrindavan: ['MTJ'],
  bharatpur: ['BTE'],
  gangapur: ['GGC'],
  sawaimadhopur: ['SWM'],
  'sawai madhopur': ['SWM'],
  udaipur: ['UDZ'],
  chittorgarh: ['COR'],
  chittaurgarh: ['COR'],
  bhilwara: ['BHL'],
  jodhpur: ['JU'],
  jaisalmer: ['JSM'],
  barmer: ['BME'],
  pali: ['PMY'],
  marwar: ['MJ'],
  falna: ['FA'],
  'abu road': ['ABR'],
  ajmer: ['AII'],
  pushkar: ['AII'],
  kishangarh: ['KSG'],
  phulera: ['FL'],
  bikaner: ['BKN'],
  alwar: ['AWR'],
  sikar: ['SIKR'],
  jhunjhunu: ['JJN'],
  churu: ['CUR'],
  ganganagar: ['SGNR'],
  'sri ganganagar': ['SGNR'],
  hanumangarh: ['HMH'],
  lucknow: ['LKO', 'LJN', 'GTNR'],
  'gomti nagar': ['GTNR', 'LKO'],
  kanpur: ['CNB', 'CPA'],
  varanasi: ['BSB', 'BSBS', 'DDU'],
  banaras: ['BSBS', 'BSB', 'DDU'],
  kashi: ['BSB', 'BSBS'],
  mughalsarai: ['DDU'],
  'deen dayal upadhyaya': ['DDU'],
  prayagraj: ['PRYJ', 'PCOI', 'SFG'],
  allahabad: ['PRYJ', 'PCOI', 'SFG'],
  allahbad: ['PRYJ', 'PCOI', 'SFG'],
  chheoki: ['PCOI'],
  subedarganj: ['SFG'],
  ayodhya: ['AYC', 'AY'],
  'ayodhya dham': ['AY', 'AYC'],
  faizabad: ['AYC', 'AY'],
  gorakhpur: ['GKP'],
  bareilly: ['BE'],
  moradabad: ['MB'],
  rampur: ['RMU'],
  shahjahanpur: ['SPN'],
  hardoi: ['HRI'],
  meerut: ['MTC', 'MUT'],
  muzaffarnagar: ['MOZ'],
  saharanpur: ['SRE'],
  aligarh: ['ALJN'],
  tundla: ['TDL'],
  etawah: ['ETW'],
  sultanpur: ['SLN'],
  pratapgarh: ['PBH'],
  jaunpur: ['JNU', 'JOP'],
  azamgarh: ['AMH'],
  ballia: ['BUI'],
  mau: ['MAU'],
  mirzapur: ['MZP'],
  banda: ['BNDA'],
  mahoba: ['MBA'],
  lalitpur: ['LAR'],
  patna: ['PNBE', 'DNR', 'RJPB', 'PPTA'],
  danapur: ['DNR', 'PNBE'],
  gaya: ['GAYA'],
  muzaffarpur: ['MFP'],
  darbhanga: ['DBG'],
  samastipur: ['SPJ'],
  barauni: ['BJU'],
  begusarai: ['BGS'],
  bhagalpur: ['BGP'],
  katihar: ['KIR'],
  purnia: ['PRNA'],
  kishanganj: ['KNE'],
  chhapra: ['CPR'],
  siwan: ['SV'],
  ara: ['ARA'],
  buxar: ['BXR'],
  sasaram: ['SSM'],
  hajipur: ['HJP'],
  nagpur: ['NGP'],
  wardha: ['WR'],
  chandrapur: ['CD'],
  ballharshah: ['BPQ'],
  gondia: ['G'],
  amravati: ['AMI'],
  akola: ['AK'],
  shegaon: ['SEG'],
  bhusaval: ['BSL'],
  bhusawal: ['BSL'],
  jalgaon: ['JL'],
  manmad: ['MMR'],
  nashik: ['NK'],
  nasik: ['NK'],
  kopargaon: ['KPG'],
  aurangabad: ['AWB'],
  sambhajinagar: ['AWB'],
  'chhatrapati sambhajinagar': ['AWB'],
  jalna: ['J'],
  nanded: ['NED'],
  parbhani: ['PBN'],
  latur: ['LUR'],
  solapur: ['SUR'],
  pandharpur: ['PVR'],
  kolhapur: ['KOP'],
  miraj: ['MRJ'],
  sangli: ['SLI'],
  satara: ['STR'],
  karad: ['KRD'],
  ratnagiri: ['RN'],
  chiplun: ['CHI'],
  kudal: ['KUDL'],
  sawantwadi: ['SWV'],
  raipur: ['R'],
  bilaspur: ['BSP'],
  durg: ['DURG'],
  bhilai: ['BIA', 'DURG'],
  raigarh: ['RIG'],
  korba: ['KRBA'],
  jagdalpur: ['JDB'],
  chandigarh: ['CDG'],
  mohali: ['SASN', 'CDG'],
  kalka: ['KLK'],
  amritsar: ['ASR'],
  beas: ['BEAS'],
  jalandhar: ['JUC', 'JRC'],
  phagwara: ['PGW'],
  ludhiana: ['LDH'],
  patiala: ['PTA'],
  bathinda: ['BTI'],
  firozpur: ['FZR'],
  pathankot: ['PTKC', 'PTK'],
  ambala: ['UMB'],
  kurukshetra: ['KKDE'],
  karnal: ['KUN'],
  panipat: ['PNP'],
  sonipat: ['SNP'],
  rohtak: ['ROK'],
  hisar: ['HSR'],
  rewari: ['RE'],
  jammu: ['JAT'],
  katra: ['SVDK'],
  'vaishno devi': ['SVDK'],
  udhampur: ['UHP'],
  haridwar: ['HW'],
  dehradun: ['DDN'],
  roorkee: ['RK'],
  haldwani: ['HDW', 'KGM'],
  kathgodam: ['KGM'],
  rudrapur: ['RUPC'],
  ramnagar: ['RMR'],
  goa: ['MAO', 'THVM', 'KRMI', 'VSG'],
  madgaon: ['MAO'],
  margao: ['MAO'],
  thivim: ['THVM'],
  karmali: ['KRMI'],
  vasco: ['VSG'],
  udupi: ['UD'],
  mangalore: ['MAQ', 'MAJN'],
  mangaluru: ['MAQ', 'MAJN'],
  mysore: ['MYS'],
  mysuru: ['MYS'],
  hubli: ['UBL'],
  hubballi: ['UBL'],
  dharwad: ['DWR'],
  belgaum: ['BGM'],
  belagavi: ['BGM'],
  hospet: ['HPT'],
  hosapete: ['HPT'],
  bellary: ['BAY'],
  ballari: ['BAY'],
  gulbarga: ['KLBG'],
  kalaburagi: ['KLBG'],
  bijapur: ['BJP'],
  vijayapura: ['BJP'],
  davangere: ['DVG'],
  shimoga: ['SMET'],
  shivamogga: ['SMET'],
  ernakulam: ['ERS', 'ERN'],
  kochi: ['ERS', 'ERN'],
  cochin: ['ERS', 'ERN'],
  aluva: ['AWY'],
  thrissur: ['TCR'],
  palakkad: ['PGT'],
  shoranur: ['SRR'],
  kozhikode: ['CLT'],
  calicut: ['CLT'],
  kannur: ['CAN'],
  kasaragod: ['KGQ'],
  kottayam: ['KTYM'],
  alappuzha: ['ALLP'],
  alleppey: ['ALLP'],
  kollam: ['QLN'],
  trivandrum: ['TVC', 'TVCN'],
  thiruvananthapuram: ['TVC', 'TVCN'],
  coimbatore: ['CBE'],
  mettupalayam: ['MTP'],
  tiruppur: ['TUP'],
  erode: ['ED'],
  salem: ['SA'],
  vellore: ['KPD'],
  katpadi: ['KPD'],
  madurai: ['MDU'],
  dindigul: ['DG'],
  trichy: ['TPJ'],
  tiruchirappalli: ['TPJ'],
  thanjavur: ['TJ'],
  kumbakonam: ['KMU'],
  tirunelveli: ['TEN'],
  tuticorin: ['TN'],
  rameswaram: ['RMM'],
  kanyakumari: ['CAPE'],
  kanniyakumari: ['CAPE'],
  nagercoil: ['NCJ'],
  visakhapatnam: ['VSKP'],
  vizag: ['VSKP'],
  vijayawada: ['BZA'],
  guntur: ['GNT'],
  nellore: ['NLR'],
  ongole: ['OGL'],
  rajahmundry: ['RJY'],
  kakinada: ['CCT', 'COA'],
  tirupati: ['TPTY', 'RU'],
  renigunta: ['RU', 'TPTY'],
  kurnool: ['KRNT'],
  anantapur: ['ATP'],
  guntakal: ['GTL'],
  warangal: ['WL', 'KZJ'],
  kazipet: ['KZJ', 'WL'],
  khammam: ['KMT'],
  nizamabad: ['NZB'],
  bhubaneswar: ['BBS'],
  cuttack: ['CTC'],
  puri: ['PURI'],
  rourkela: ['ROU'],
  sambalpur: ['SBP'],
  jharsuguda: ['JSG'],
  balasore: ['BLS'],
  berhampur: ['BAM'],
  brahmapur: ['BAM'],
  kharagpur: ['KGP'],
  durgapur: ['DGR'],
  asansol: ['ASN'],
  malda: ['MLDT'],
  siliguri: ['NJP', 'SGUJ'],
  'new jalpaiguri': ['NJP'],
  jalpaiguri: ['NJP'],
  ranchi: ['RNC', 'HTE'],
  hatia: ['HTE', 'RNC'],
  jamshedpur: ['TATA'],
  tatanagar: ['TATA'],
  dhanbad: ['DHN'],
  bokaro: ['BKSC'],
  deoghar: ['JSME', 'DGHR'],
  jasidih: ['JSME'],
  guwahati: ['GHY', 'KYQ'],
  kamakhya: ['KYQ', 'GHY'],
  dibrugarh: ['DBRG'],
  tinsukia: ['NTSK'],
  jorhat: ['JTTN'],
  silchar: ['SCL'],
  dimapur: ['DMV'],
  agartala: ['AGTL']
};

const FAST_CITY_KEYS_DESC = Object.keys(FAST_CITY_MAP).sort((a, b) => b.length - a.length);

const MONTH_NAME_TO_NUM = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

const STOP_WORDS_FOR_STATION_PARSE = new Set([
  'FOR', 'ON', 'IN', 'BY', 'AT', 'WITH', 'AND', 'OR', 'THE', 'BOOK', 'TICKET', 'TICKETS',
  'TRAIN', 'TRAINS', 'FROM', 'TO', 'SE', 'TOMORROW', 'TODAY', 'TONIGHT', 'KAL', 'AAJ', 'PARSO',
  'TATKAL', 'PREMIUM', 'GENERAL', 'LADIES', 'SLEEPER', 'AC', 'FIRST', 'SECOND', 'THIRD',
  'CHAIR', 'CAR', 'MORNING', 'EVENING', 'NIGHT', 'FASTEST', 'DIRECT', 'CONNECTING',
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'SEPT', 'OCT', 'NOV', 'DEC'
]);

const NON_PASSENGER_WORDS = new Set([
  'from', 'to', 'se', 'via', 'between', 'for', 'on', 'in', 'by', 'at', 'with', 'of', 'the', 'a', 'an',
  'please', 'plz', 'kindly', 'need', 'want', 'book', 'booking', 'ticket', 'tickets', 'train', 'trains',
  'search', 'find', 'show', 'check', 'list', 'options', 'option', 'tomorrow', 'tmrw', 'tmw', 'tommorow',
  'today', 'tonight', 'kal', 'aaj', 'parso', 'parson', 'day', 'after', 'next', 'this',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun',
  'jan', 'january', 'feb', 'february', 'mar', 'march', 'apr', 'april', 'may', 'jun', 'june',
  'jul', 'july', 'aug', 'august', 'sep', 'sept', 'september', 'oct', 'october', 'nov', 'november', 'dec', 'december',
  'tatkal', 'premium', 'general', 'ladies', 'quota', 'arp', 'normal', 'mode', 'immediate', 'rush',
  'sl', 'sleeper', '3a', '3ac', '3e', '2a', '2ac', '1a', '1ac', 'cc', 'ec', '2s', 'ac', 'nonac',
  'chair', 'car', 'executive', 'economy', 'first', 'second', 'third', 'sitting', 'class',
  'morning', 'subah', 'early', 'afternoon', 'evening', 'shaam', 'night', 'overnight', 'raat', 'late',
  'fast', 'fastest', 'quick', 'shortest', 'direct', 'connecting', 'split', 'stop',
  'berth', 'lower', 'upper', 'middle', 'side', 'window', 'preference', 'lb', 'ub', 'mb', 'su', 'ws', 'np',
  'upi', 'qr', 'scan', 'paytm', 'card', 'credit', 'debit', 'netbanking', 'wallet', 'ewallet', 'ipay',
  'food', 'no', 'without', 'passenger', 'passengers', 'psgn', 'name', 'names', 'only', 'switch',
  'change', 'select', 'load', 'does', 'go', 'goes', 'halt', 'halts', 'boarding', 'station', 'terminus',
  'terminal', 'jn', 'junction', 'central', 'cantt', 'express', 'superfast', 'sf', 'mail',
  'vande', 'bharat', 'rajdhani', 'shatabdi', 'duronto', 'tejas', 'garib', 'rath', 'sampark', 'kranti',
  'save', 'remember', 'as', 'alias', 'nickname', 'me', 'my', 'us', 'our',
  'male', 'female', 'transgender', 'age', 'yr', 'yrs', 'year', 'years', 'old',
  'non', 'bina', 'nahi', 'veg', 'nonveg', 'vegetarian', 'meal', 'meals', 'catering', 'khana',
  'tier', 'coach', 'compartment', 'bogie', 'sada', 'air', 'conditioned',
  'seat', 'seats', 'confirm', 'confirmed', 'cnf', 'waitlist', 'waitlisted', 'wl', 'rac', 'available', 'availability', 'avbl',
  'senior', 'citizen', 'sr', 'divyaang', 'return', 'onward', 'round', 'trip', 'oneway', 'wapas',
  'kardo', 'karna', 'chahiye', 'liye', 'mein', 'wala', 'wali', 'wale', 'aur', 'bhi', 'hai', 'hain',
  'bhim', 'gpay', 'phonepe', 'amazon', 'razorpay', 'sbi', 'hdfc', 'icici', 'axis', 'kotak', 'pnb', 'canara', 'idfc', 'bank', 'banking',
  'auto', 'upgradation', 'upgrade', 'insurance', 'same', 'atleast', 'least', 'compulsory',
  'adult', 'adults', 'person', 'persons', 'people', 'family'
]);

const DEFAULT_PROMPT_PLACEHOLDER =
  'e.g., from dhaulpur to mumbai for 26 jan 3ac nirmit bansal (↑/↓ history)';

const WELCOME_MSG =
  'Namaste! Ask me to plan a trip, check tomorrow\'s Tatkal trains, verify a train route (e.g., "Does 19666 go from Dhaulpur to Jaipur?"), check 60-day ARP dates, or save a family nickname.';

const TOOL_SEARCH_DIRECT = {
  name: 'search_direct_trains',
  description:
    'Search live Indian Railways direct trains between origin station code(s) and destination station code(s).',
  parameters: {
    type: 'OBJECT',
    properties: {
      fromStationCodes: { type: 'ARRAY', items: { type: 'STRING' } },
      toStationCodes: { type: 'ARRAY', items: { type: 'STRING' } },
      travelDate: { type: 'STRING' }
    },
    required: ['fromStationCodes', 'toStationCodes']
  }
};

const TOOL_INSPECT_SCHEDULE = {
  name: 'inspect_train_schedule',
  description:
    'Fetch the halt-by-halt timetable of a specific 5-digit train number to verify halts, travel direction, and Day-2/Day-3 boarding shifts.',
  parameters: {
    type: 'OBJECT',
    properties: {
      trainNumber: { type: 'STRING', description: '5-digit train number, e.g. "19666" or "12979".' },
      fromStation: { type: 'STRING' },
      toStation: { type: 'STRING' }
    },
    required: ['trainNumber']
  }
};

const TOOL_SAVE_NICKNAME = {
  name: 'save_family_nickname',
  description:
    'Save or update a persistent Family Memory Profile (nickname, IRCTC Master List name, default berth, preferred class, food preference, preferred city terminals, lower-berth guard, or elder comfort hours).',
  parameters: {
    type: 'OBJECT',
    properties: {
      nickname: { type: 'STRING' },
      masterName: { type: 'STRING', description: 'Exact uppercase IRCTC Master List name (optional if updating an existing nickname).' },
      defaultBerth: { type: 'STRING', description: 'Lower, Side Lower, Middle, Upper, Side Upper, or Window Side.' },
      preferredClass: { type: 'STRING', description: 'SL, 3E, 3A, 2A, 1A, CC, EC, or 2S.' },
      foodPreference: { type: 'STRING', description: 'NO_FOOD or WANT_FOOD.' },
      preferredTerminals: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Preferred station codes like ["BDTS","BVI"] or ["TNA"].' },
      requireLowerBerthGuard: { type: 'BOOLEAN' },
      seniorOrElder: { type: 'BOOLEAN' },
      notes: { type: 'STRING' }
    },
    required: ['nickname']
  }
};

const TOOL_PROBE_IRCTC_SEATS = {
  name: 'probe_irctc_live_seats',
  description:
    'Check live seat/waitlist availability and fare on IRCTC for a specific 5-digit train (auto-opens a parked background IRCTC tab if none is open, provided the agent is STOPPED).',
  parameters: {
    type: 'OBJECT',
    properties: {
      trainNumber: { type: 'STRING' },
      fromStation: { type: 'STRING' },
      toStation: { type: 'STRING' },
      travelDate: { type: 'STRING', description: 'DD/MM/YYYY' },
      quota: { type: 'STRING' },
      classesToProbe: { type: 'ARRAY', items: { type: 'STRING' } }
    },
    required: ['trainNumber']
  }
};

const INDIC_DIGIT_TR = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  '૦': '0', '૧': '1', '૨': '2', '૩': '3', '૪': '4', '૫': '5', '૬': '6', '૭': '7', '૮': '8', '૯': '9',
  '੦': '0', '੧': '1', '੨': '2', '੩': '3', '੪': '4', '੫': '5', '੬': '6', '੭': '7', '੮': '8', '੯': '9',
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4', '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
};

function normalizeMultilingualDigits(str) {
  return String(str || '').replace(/[०-९০-৯૦-૯੦-੯௦-௯٠-٩]/g, (d) => INDIC_DIGIT_TR[d] || d);
}

const MULTILINGUAL_LIVE_SEAT_RE =
  /(?:\b(?:live\s*seat|seat\s*avail|seats?\s+(?:for|in|on|of)|availab(?:le|ility)|berth\s*status|berths?\s+(?:for|in|on)|probe\s*seat|check\s*(?:live\s*)?seats?|wl\s*status|waitlist\s*status|khali\s*hai|kitni\s*seat|ticket\s*milega)\b|सीट|बर्थ|खाली|जगह|जागा|சீட்|সিট|సీటు|સીટ|ਸੀਟ|സീറ്റ്|ಸೀಟು|سیٹ)/i;

function selectToolsForTurn(promptText, hasImage, isVoice) {
  const txt = normalizeMultilingualDigits(promptText).trim();
  const decls = [];

  if (isVoice) {
    decls.push(TOOL_INSPECT_SCHEDULE, TOOL_SAVE_NICKNAME);
    return [{ functionDeclarations: decls }];
  }

  const hasTrainNo = /\b\d{5}\b/.test(txt);
  const asksRouteOrHalt =
    /\b(does|stop|stops|halt|halts|route|via|pass|passes|schedule|timetable|timing)\b/i.test(txt);
  const fuzzyNamedForRoute =
    !hasTrainNo && asksRouteOrHalt ? matchFuzzyTrainInPrompt(txt) : null;
  const asksSaveNickname =
    /\b(nick\s*name|alias|shortcut|save\s+.+\s+as|remember\s+.+\s+as|map\s+.+\s+to)\b/i.test(txt);

  const asksLiveSeats = MULTILINGUAL_LIVE_SEAT_RE.test(txt);
  const fuzzyNamedForSeats = !hasTrainNo && asksLiveSeats ? matchFuzzyTrainInPrompt(txt) : null;

  if (asksLiveSeats && !asksRouteOrHalt && !hasImage) {
    decls.push(TOOL_PROBE_IRCTC_SEATS);
  } else if (hasTrainNo || fuzzyNamedForRoute || fuzzyNamedForSeats || hasImage) {
    decls.push(TOOL_INSPECT_SCHEDULE);
    if ((hasTrainNo || fuzzyNamedForRoute) && !canUseIrctcExtensionForSearch()) {
      decls.push(TOOL_SEARCH_DIRECT);
    }
    if (hasTrainNo || asksLiveSeats) decls.push(TOOL_PROBE_IRCTC_SEATS);
  }
  if (asksSaveNickname) {
    decls.push(TOOL_SAVE_NICKNAME);
  }
  if (asksLiveSeats && !decls.includes(TOOL_PROBE_IRCTC_SEATS)) {
    decls.push(TOOL_PROBE_IRCTC_SEATS);
  }

  return decls.length > 0 ? [{ functionDeclarations: decls }] : null;
}

(function injectCardStyles() {
  if (document.getElementById('vandeCardStyles')) return;
  const style = document.createElement('style');
  style.id = 'vandeCardStyles';
  style.textContent = `
    .train-card {
      flex-direction: column !important;
      align-items: stretch !important;
      gap: 7px !important;
    }
    .train-card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .train-card-actions {
      display: flex;
      gap: 5px;
      flex-shrink: 0;
    }
    .train-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      min-width: 0;
    }
    .train-special-tag {
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 6px;
      border-radius: 999px;
      background: #fffbeb;
      color: #b45309;
      border: 1px solid #fde68a;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .train-window-badge {
      font-family: var(--font-mono, monospace);
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      flex-shrink: 0;
      letter-spacing: 0.01em;
    }
    .train-window-badge.open {
      background: rgba(16, 185, 129, 0.2);
      color: #6ee7b7;
      border: 1px solid rgba(52, 211, 153, 0.55);
    }
    .train-window-badge.upcoming {
      background: rgba(245, 158, 11, 0.2);
      color: #fde68a;
      border: 1px solid rgba(251, 191, 36, 0.55);
    }
    .train-window-badge.muted {
      background: rgba(148, 163, 184, 0.18);
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.38);
    }
    .train-window-badge.departed {
      background: rgba(239, 68, 68, 0.18);
      color: #fca5a5;
      border: 1px solid rgba(248, 113, 113, 0.42);
    }
    .stop-chips-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
    }
    .stop-chips-label {
      font-size: 10.5px;
      font-weight: 700;
      color: #5f6368;
    }
    .stop-chip {
      height: 20px;
      padding: 0 6px;
      font-size: 10.5px;
      font-weight: 700;
      border-radius: 4px;
      background: #fff;
      color: #174ea6;
      border: 1px solid #c6dafc;
    }
    .stop-chip.active {
      background: #174ea6;
      color: #fff;
      border-color: #174ea6;
    }
    .train-class-picker {
      margin-top: 6px;
      padding: 9px 10px;
      border-radius: 9px;
      background: linear-gradient(135deg, rgba(30, 58, 138, 0.55) 0%, rgba(124, 45, 18, 0.45) 100%);
      border: 1px solid rgba(251, 146, 60, 0.65);
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .train-class-picker.hidden {
      display: none !important;
    }
    .train-class-picker-head {
      font-size: 11.4px;
      font-weight: 800;
      color: #ffedd5;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }
    .train-class-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .train-class-chip {
      height: 25px;
      padding: 0 9px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 800;
      background: rgba(15, 23, 42, 0.86);
      color: #e2e8f0;
      border: 1px solid rgba(147, 197, 253, 0.45);
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .train-class-chip:hover {
      background: rgba(249, 115, 22, 0.35);
      color: #ffffff;
      border-color: rgba(253, 186, 116, 0.85);
    }
    .train-class-chip.active {
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #ffffff;
      border-color: #fdba74;
    }
    .train-class-note {
      font-size: 10.4px;
      color: #cbd5e1;
    }
  `;
  document.head.appendChild(style);
})();

(function injectAdvisorStyles() {
  if (document.getElementById('vandeAdvisorStyles')) return;
  const style = document.createElement('style');
  style.id = 'vandeAdvisorStyles';
  style.textContent = `
    .ai-thinking-bubble {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: #cbd5e1;
      font-size: 12.5px;
      font-weight: 600;
    }
    .ai-thinking-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #fb923c;
      box-shadow: 0 0 10px rgba(251, 146, 60, 0.8);
      animation: vandePulseDot 0.85s ease-in-out infinite alternate;
      flex-shrink: 0;
    }
    @keyframes vandePulseDot {
      from { opacity: 0.35; transform: scale(0.85); }
      to { opacity: 1; transform: scale(1.15); }
    }
    .ai-tool-traces {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-bottom: 8px;
    }
    .ai-tool-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 999px;
      font-family: var(--font-mono, monospace);
      font-size: 10px;
      font-weight: 700;
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
      border: 1px solid rgba(52, 211, 153, 0.36);
      letter-spacing: 0.01em;
    }
    .ai-tool-pill.warn {
      background: rgba(245, 158, 11, 0.18);
      color: #fde68a;
      border-color: rgba(251, 191, 36, 0.42);
    }
    .ai-advisor-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 11px;
      background: linear-gradient(135deg, rgba(30, 58, 138, 0.38) 0%, rgba(15, 23, 42, 0.76) 100%);
      border: 1px solid rgba(251, 146, 60, 0.45);
      color: #f1f5f9;
      font-size: 12.2px;
      line-height: 1.5;
    }
    .ai-advisor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 5px;
    }
    .ai-advisor-head-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ai-advisor-kicker {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #fdba74;
    }
    .ai-advisor-pick-btn {
      height: 26px;
      padding: 0 10px;
      border-radius: 7px;
      font-size: 11px;
      font-weight: 800;
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #ffffff;
      border: 1px solid rgba(253, 186, 116, 0.5);
      cursor: pointer;
    }
    .ai-advisor-pick-btn:hover {
      background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%);
    }
    .ai-advisor-action-btn {
      height: 26px;
      padding: 0 11px;
      border-radius: 7px;
      font-size: 11px;
      font-weight: 800;
      background: rgba(16, 185, 129, 0.22);
      color: #a7f3d0;
      border: 1px solid rgba(52, 211, 153, 0.58);
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .ai-advisor-action-btn:hover {
      background: rgba(16, 185, 129, 0.36);
      color: #ffffff;
    }
    .ai-advisor-action-btn.active {
      background: rgba(37, 99, 235, 0.32);
      color: #dbeafe;
      border-color: rgba(96, 165, 250, 0.65);
    }
    .ai-advisor-alert {
      padding: 7px 9px;
      margin-bottom: 6px;
      border-radius: 8px;
      background: rgba(249, 115, 22, 0.14);
      border: 1px solid rgba(251, 146, 60, 0.38);
      color: #ffedd5;
      font-weight: 600;
    }
    .ai-advisor-tip + .ai-advisor-verdict {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed rgba(148, 163, 184, 0.26);
    }
    .ai-clarify-box {
      margin-top: 10px;
      padding: 9px 11px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.36);
      color: #d1fae5;
      font-size: 12.2px;
      font-weight: 600;
    }
    .ai-reply-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 9px;
    }
    .ai-reply-chip {
      height: auto;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(37, 99, 235, 0.24);
      color: #dbeafe;
      border: 1px solid rgba(96, 165, 250, 0.45);
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .ai-reply-chip:hover {
      background: rgba(249, 115, 22, 0.32);
      color: #ffedd5;
      border-color: rgba(251, 146, 60, 0.62);
    }
    .ai-pick-badge {
      font-family: var(--font-mono, monospace);
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(249, 115, 22, 0.26);
      color: #fed7aa;
      border: 1px solid rgba(251, 146, 60, 0.6);
      flex-shrink: 0;
    }
    .train-card.ai-recommended {
      border-color: rgba(251, 146, 60, 0.65);
    }
  `;
  document.head.appendChild(style);
})();

(function injectPasscodeGateStyles() {
  if (document.getElementById('vandeGateStyles')) return;
  const style = document.createElement('style');
  style.id = 'vandeGateStyles';
  style.textContent = `
    .vande-gate-overlay {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(4, 10, 24, 0.84);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
    }
    .vande-gate-overlay.hidden { display: none !important; }
    .vande-gate-card {
      position: relative;
      width: 100%;
      max-width: 410px;
      padding: 28px 26px 24px;
      border-radius: 22px;
      background: linear-gradient(165deg, rgba(11, 24, 50, 0.94) 0%, rgba(6, 14, 30, 0.98) 100%);
      border: 1px solid rgba(147, 197, 253, 0.28);
      box-shadow: 0 30px 70px -16px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.16);
      color: #f8fafc;
      text-align: center;
      overflow: hidden;
    }
    .vande-gate-card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3.5px;
      background: linear-gradient(90deg, #f97316, #fbbf24, #3b82f6, #10b981);
    }
    .vande-gate-badge {
      width: 52px;
      height: 52px;
      margin: 0 auto 14px;
      border-radius: 15px;
      background: linear-gradient(135deg, #f97316 0%, #ea580c 42%, #2563eb 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-size: 22px;
      box-shadow: 0 8px 22px rgba(249, 115, 22, 0.4);
    }
    .vande-gate-card h2 {
      margin: 0 0 6px;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #ffffff;
    }
    .vande-gate-card p {
      margin: 0 0 18px;
      font-size: 13px;
      color: #cbd5e1;
      line-height: 1.5;
    }
    .vande-gate-input {
      width: 100%;
      height: 44px;
      padding: 0 14px;
      border-radius: 11px;
      border: 1.5px solid rgba(148, 163, 184, 0.34);
      background: rgba(4, 11, 26, 0.85);
      color: #ffffff;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-align: center;
      margin-bottom: 12px;
    }
    .vande-gate-input:focus {
      outline: none;
      border-color: #fb923c;
      box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.24);
    }
    .vande-gate-btn {
      width: 100%;
      height: 44px;
      border-radius: 11px;
      border: 1px solid rgba(253, 186, 116, 0.4);
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 6px 20px rgba(234, 88, 12, 0.4);
    }
    .vande-gate-btn:hover:not(:disabled) {
      background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%);
    }
    .vande-gate-err {
      margin-top: 11px;
      min-height: 18px;
      font-size: 12px;
      font-weight: 700;
      color: #fca5a5;
    }
  `;
  document.head.appendChild(style);
})();

let chatHistory = [];
let sessionMessages = [];
let promptHistory = [];
let promptNavIndex = -1;
let lastUserBubbleEl = null;
let activeThinkingBubbleEl = null;
let activeThinkingLabelEl = null;
let pendingImage = null;
let speechRec = null;
let mediaRecorder = null;
let mediaStream = null;
let audioChunks = [];
let recordAutoStopTimer = null;
let micListening = false;
let lastFromCodes = [];
let lastToCodes = [];
let sessionRequestedClass = '';
let pendingClassConfirmation = false;
let sessionRequestedQuota = '';
let activeAnalysisSeq = 0;

const knownTrainsByNumber = new Map();
const agentTrainScheduleCache = new Map();
const pendingSchedulePromises = new Map();
let turnSearchCache = {
  directSearch: null,
  connectingSearch: null,
  inspectedTrain: null,
  probedTrain: null
};

let gateOverlayEl = null;
let gateInputEl = null;
let gateBtnEl = null;
let gateErrEl = null;

function getGeminiKey() {
  return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
}

function getRailRadarKey() {
  return (localStorage.getItem(RAILRADAR_KEY_STORAGE) || '').trim();
}

function getFamilyPasscode() {
  return (localStorage.getItem(FAMILY_PASSCODE_STORAGE) || '').trim();
}

function clearFamilyPasscode() {
  localStorage.removeItem(FAMILY_PASSCODE_STORAGE);
}

function rememberTrainsInLookupMap(trains) {
  if (!Array.isArray(trains)) return;
  for (const tr of trains) {
    if (tr && tr.trainNumber) {
      knownTrainsByNumber.set(String(tr.trainNumber).trim(), tr);
    }
  }
}

function showThinkingBubble(initialText = '✨ Thinking...') {
  removeThinkingBubble();
  if (!aiChatLog) return;
  const div = document.createElement('div');
  div.className = 'chat-msg bot';
  const row = document.createElement('div');
  row.className = 'ai-thinking-bubble';
  const dot = document.createElement('span');
  dot.className = 'ai-thinking-dot';
  const lbl = document.createElement('span');
  lbl.textContent = initialText;
  row.append(dot, lbl);
  div.appendChild(row);
  aiChatLog.appendChild(div);
  aiChatLog.scrollTop = aiChatLog.scrollHeight;
  activeThinkingBubbleEl = div;
  activeThinkingLabelEl = lbl;
}

function updateThinkingBubble(nextText) {
  if (activeThinkingLabelEl && nextText) {
    activeThinkingLabelEl.textContent = nextText;
  }
}

function removeThinkingBubble() {
  if (activeThinkingBubbleEl) {
    activeThinkingBubbleEl.remove();
    activeThinkingBubbleEl = null;
    activeThinkingLabelEl = null;
  }
}

function ensurePasscodeGateDom() {
  if (gateOverlayEl) return;

  gateOverlayEl = document.createElement('div');
  gateOverlayEl.id = 'vandePasscodeGate';
  gateOverlayEl.className = 'vande-gate-overlay hidden';
  gateOverlayEl.innerHTML = `
    <div class="vande-gate-card" role="dialog" aria-modal="true" aria-labelledby="vandeGateTitle">
      <div class="vande-gate-badge" aria-hidden="true">🔒</div>
      <h2 id="vandeGateTitle">Vande Sisters 3.1</h2>
      <p>Private Family Rail Portal. Enter your family passcode to unlock the AI concierge.</p>
      <input
        id="vandeGateInput"
        class="vande-gate-input"
        type="password"
        placeholder="ENTER PASSCODE"
        autocomplete="current-password"
      />
      <button id="vandeGateUnlockBtn" class="vande-gate-btn" type="button">Unlock Portal</button>
      <div id="vandeGateError" class="vande-gate-err"></div>
    </div>
  `;
  document.body.appendChild(gateOverlayEl);

  gateInputEl = document.getElementById('vandeGateInput');
  gateBtnEl = document.getElementById('vandeGateUnlockBtn');
  gateErrEl = document.getElementById('vandeGateError');

  const submitPasscode = async () => {
    const code = (gateInputEl.value || '').trim();
    if (!code) {
      gateErrEl.textContent = 'Please enter your family passcode.';
      gateInputEl.focus();
      return;
    }

    gateBtnEl.disabled = true;
    gateBtnEl.textContent = 'Verifying...';
    gateErrEl.textContent = '';

    try {
      const resp = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': code
        },
        body: JSON.stringify({ passcode: code })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        gateErrEl.textContent = data.error || 'Incorrect family passcode.';
        gateInputEl.select();
        return;
      }

      localStorage.setItem(FAMILY_PASSCODE_STORAGE, code);
      gateInputEl.value = '';
      gateOverlayEl.classList.add('hidden');
      renderRailRadarQuotaBadge();
      if (window.VandeWatchdogUI) window.VandeWatchdogUI.refreshCloudTrips(false);
      showToast('Family portal unlocked!');
    } catch (err) {
      gateErrEl.textContent = `Connection failed: ${err.message}`;
    } finally {
      gateBtnEl.disabled = false;
      gateBtnEl.textContent = 'Unlock Portal';
    }
  };

  gateBtnEl.addEventListener('click', submitPasscode);
  gateInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitPasscode();
    }
  });
}

function showPasscodeGate(errorMessage = '') {
  if (IS_LOCAL_DEV) return;
  ensurePasscodeGateDom();
  gateErrEl.textContent = errorMessage;
  gateOverlayEl.classList.remove('hidden');
  setTimeout(() => gateInputEl && gateInputEl.focus(), 50);
}

async function initHostedAuth() {
  if (IS_LOCAL_DEV) return;

  if (apiKeyPanel) apiKeyPanel.classList.add('hidden');
  if (toggleKeyBtn) {
    toggleKeyBtn.textContent = '🔒 Lock';
    toggleKeyBtn.title = 'Lock portal & clear saved passcode on this device';
  }

  ensurePasscodeGateDom();
  const savedCode = getFamilyPasscode();

  if (!savedCode) {
    showPasscodeGate('');
    return;
  }

  gateOverlayEl.classList.remove('hidden');
  gateBtnEl.disabled = true;
  gateBtnEl.textContent = 'Checking saved access...';

  try {
    const resp = await fetch('/api/auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-family-passcode': savedCode
      },
      body: JSON.stringify({ passcode: savedCode })
    });
    if (resp.ok) {
      gateOverlayEl.classList.add('hidden');
      renderRailRadarQuotaBadge();
      if (window.VandeWatchdogUI) window.VandeWatchdogUI.refreshCloudTrips(false);
    } else {
      clearFamilyPasscode();
      showPasscodeGate('Passcode expired or changed. Please re-enter.');
    }
  } catch (_) {
    showPasscodeGate('Could not verify access right now. Try unlocking again.');
  } finally {
    gateBtnEl.disabled = false;
    gateBtnEl.textContent = 'Unlock Portal';
  }
}

function saveChatSession() {
  try {
    const stripFn = (msg) => {
      if (!msg || !msg.trainPayload || !msg.trainPayload.advisor) return msg;
      const cleanAdvisor = { ...msg.trainPayload.advisor };
      delete cleanAdvisor.quickActions;
      return {
        ...msg,
        trainPayload: {
          ...msg.trainPayload,
          advisor: cleanAdvisor
        }
      };
    };
    const payload = {
      messages: sessionMessages.slice(-40).map(stripFn),
      chatHistory: chatHistory.slice(-14),
      promptHistory: promptHistory.slice(-40),
      lastFromCodes,
      lastToCodes,
      sessionRequestedClass,
      pendingClassConfirmation,
      sessionRequestedQuota
    };
    sessionStorage.setItem(CHAT_SESSION_STORAGE, JSON.stringify(payload));
  } catch (_) {}
}

function scrollBubbleToTop(el) {
  if (!el || !aiChatLog) return;
  const targetTop =
    el.getBoundingClientRect().top - aiChatLog.getBoundingClientRect().top + aiChatLog.scrollTop - 8;
  aiChatLog.scrollTop = Math.max(0, targetTop);
}

function isIrctcInNightMaintenance(clock = getIstClockContext()) {
  // IRCTC daily CRIS maintenance window runs 11:45 PM – 12:20 AM IST (23:45 to 00:20)
  return clock.nowMins >= 23 * 60 + 45 || clock.nowMins < 20;
}

function isIrctcExtensionBridgeLinked() {
  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return false;
  return Boolean(
    (typeof extConnected !== 'undefined' && extConnected) ||
      (document.documentElement &&
        document.documentElement.dataset &&
        document.documentElement.dataset.vandeSisterExt)
  );
}

function canUseIrctcExtensionForSearch() {
  if (!isIrctcExtensionBridgeLinked()) return false;
  if (typeof currentArmed !== 'undefined' && currentArmed) return false;
  if (typeof currentWarmup !== 'undefined' && currentWarmup) return false;
  if (isIrctcInNightMaintenance()) return false;
  return true;
}

function renderRailRadarQuotaBadge(remainingOverride = null) {
  if (!railQuotaBadge) return;
  if (remainingOverride !== null && remainingOverride !== undefined && String(remainingOverride).trim() !== '') {
    localStorage.setItem(RAILRADAR_QUOTA_STORAGE, String(remainingOverride).trim());
  }

  const saved = (localStorage.getItem(RAILRADAR_QUOTA_STORAGE) || '').trim();
  if (isIrctcExtensionBridgeLinked()) {
    if (isIrctcInNightMaintenance()) {
      railQuotaBadge.textContent = saved
        ? `IRCTC Maint · Backup: ${saved} left`
        : 'IRCTC Maint · RailRadar Backup';
    } else {
      railQuotaBadge.textContent = saved
        ? `IRCTC Direct (Backup: ${saved})`
        : 'IRCTC Direct · Backup Standby';
    }
    railQuotaBadge.title =
      'Primary: Searches trains & live seats directly on IRCTC via extension. Backup: Uses RailRadar only if IRCTC is down, timed out, or ARMED.';
    railQuotaBadge.classList.remove('hidden');
    return;
  }

  if (IS_LOCAL_DEV && !getRailRadarKey()) {
    railQuotaBadge.classList.add('hidden');
    return;
  }

  railQuotaBadge.textContent = saved ? `RailRadar Backup: ${saved} left` : 'RailRadar Backup: Ready';
  railQuotaBadge.title = 'Desktop Chrome extension not detected — using RailRadar backup.';
  railQuotaBadge.classList.remove('hidden');
}

const LEGACY_STATION_CODE_MAP = {
  CSTM: 'CSMT',
  BCT: 'MMCT',
  JHS: 'VGLJ',
  MGS: 'DDU',
  ALD: 'PRYJ',
  HBJ: 'RKMP'
};

function normalizeStationCodeCanonical(rawCode) {
  const code = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return LEGACY_STATION_CODE_MAP[code] || code;
}

function sanitizeCodeList(arr, fallbackSingle = '') {
  const raw = Array.isArray(arr) ? arr : [];
  const cleaned = [];
  const seen = new Set();
  for (const item of raw) {
    const code = normalizeStationCodeCanonical(item);
    if (code && code.length <= 10 && !seen.has(code)) {
      seen.add(code);
      cleaned.push(code);
    }
  }
  if (cleaned.length === 0 && fallbackSingle) {
    const single = normalizeStationCodeCanonical(fallbackSingle);
    if (single) cleaned.push(single);
  }
  return cleaned;
}

function mergeAuthoritativeCityCodes(aiCodes, localCodes) {
  const cleanAi = sanitizeCodeList(aiCodes);
  const cleanLocal = sanitizeCodeList(localCodes);
  // If local parser matched a multi-station city cluster (e.g., Mumbai), keep its full ordered list first so CSMT is never dropped
  if (cleanLocal.length > 1) {
    return sanitizeCodeList([...cleanLocal, ...cleanAi]);
  }
  if (cleanAi.length > 0) return cleanAi;
  return cleanLocal;
}

function prioritizePrimaryTerminals(codes) {
  if (codes.length <= 1) return codes;
  const primary = codes.filter((c) => !SECONDARY_SUBURBAN_CODES.has(c));
  return primary.length > 0 ? primary : codes;
}

function addDaysToIsoString(iso, deltaDays) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

// --- Live IST Clock & Deterministic Date Window Helpers ---
function getIstClockContext() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const getNum = (t) => parseInt((parts.find((p) => p.type === t) || {}).value || '0', 10);
  const year = getNum('year');
  const month = getNum('month');
  const day = getNum('day');
  const hour = getNum('hour') % 24;
  const minute = getNum('minute');
  const nowMins = hour * 60 + minute;

  const pad = (n) => String(n).padStart(2, '0');
  const todayIso = `${year}-${pad(month)}-${pad(day)}`;
  const tomorrowIso = addDaysToIsoString(todayIso, 1);
  const dayAfterIso = addDaysToIsoString(todayIso, 2);
  const arp60DayIso = addDaysToIsoString(todayIso, 60);

  const fmtWithDay = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dt.getUTCDay()];
    return `${pad(d)}/${pad(m)}/${y} (${wd})`;
  };

  const hr12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour >= 12 ? 'PM' : 'AM';

  return {
    year,
    month,
    day,
    hour,
    minute,
    nowMins,
    time24h: `${pad(hour)}:${pad(minute)} IST`,
    time12h: `${hr12}:${pad(minute)} ${ampm} IST`,
    todayIso,
    tomorrowIso,
    dayAfterIso,
    arp60DayIso,
    todayIst: fmtWithDay(todayIso),
    tomorrowIst: fmtWithDay(tomorrowIso),
    dayAfterIst: fmtWithDay(dayAfterIso),
    arp60DayIst: fmtWithDay(arp60DayIso)
  };
}

function getTodayIstIsoString() {
  return getIstClockContext().todayIso;
}

// --- Phonetic + Damerau-Levenshtein Fuzzy Railway Spelling & Train Matcher ---
function damerauLevenshtein(a, b) {
  const la = a.length;
  const lb = b.length;
  if (a === b) return 0;
  if (!la) return lb;
  if (!lb) return la;

  const d = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, d[i - 2][j - 2] + 1);
      }
      d[i][j] = val;
    }
  }
  return d[la][lb];
}

function indianRailPhoneticKey(raw) {
  let s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!s) return '';
  s = s
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ou|au/g, 'o')
    .replace(/ai|ay/g, 'e')
    .replace(/y/g, 'i')
    .replace(/aa/g, 'a')
    .replace(/(?:pore|pr)$/, 'pur')
    .replace(/(?:gadh|grh)$/, 'garh')
    .replace(/ngr$/, 'nagar')
    .replace(/([a-z])\1+/g, '$1');
  return s;
}

function areInitialsPhoneticallyCompatible(c0, c1) {
  if (c0 === c1) return true;
  const groups = [
    ['c', 'k'],
    ['v', 'b'],
    ['j', 'g'],
    ['s', 'c']
  ];
  return groups.some((g) => g.includes(c0) && g.includes(c1));
}

function fuzzyRailSimilarity(query, target) {
  const q = String(query || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const t = String(target || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!q || !t) return 0;
  if (q === t) return 1;
  if (q.length < 4 || t.length < 4 || Math.abs(q.length - t.length) > 4) return 0;

  const pq = indianRailPhoneticKey(q);
  const pt = indianRailPhoneticKey(t);
  if (!pq || !pt || !areInitialsPhoneticallyCompatible(pq[0], pt[0])) return 0;

  const rawDl = damerauLevenshtein(q, t);
  const phonDl = damerauLevenshtein(pq, pt);
  const maxLen = Math.max(q.length, t.length);
  const maxPlen = Math.max(pq.length, pt.length);

  if (maxLen <= 6 && rawDl > 1 && phonDl > 0) return 0;

  const rawSim = 1 - rawDl / maxLen;
  const phonSim = 1 - phonDl / maxPlen - 0.03;
  const score = Math.max(rawSim, phonSim);
  const minReq = maxLen <= 6 ? 0.78 : 0.74;
  return score >= minReq ? score : 0;
}

const ALL_KNOWN_STATION_CODES = new Set(
  Object.values(FAST_CITY_MAP).flatMap((arr) => arr.map((c) => String(c).toUpperCase()))
);

const POPULAR_NAMED_TRAINS = [
  { aliases: ['golden temple', 'golden temple mail', 'frontier mail'], pairs: [{ no: '12903', from: 'MMCT', to: 'ASR', name: 'GOLDEN TEMPLE ML' }, { no: '12904', from: 'ASR', to: 'MMCT', name: 'GOLDEN TEMPLE ML' }] },
  { aliases: ['paschim', 'paschim express'], pairs: [{ no: '12925', from: 'MMCT', to: 'ASR', name: 'PASCHIM EXPRESS' }, { no: '12926', from: 'ASR', to: 'MMCT', name: 'PASCHIM EXPRESS' }] },
  { aliases: ['avantika', 'avantika express'], pairs: [{ no: '12961', from: 'MMCT', to: 'INDB', name: 'AVANTIKA EXP' }, { no: '12962', from: 'INDB', to: 'MMCT', name: 'AVANTIKA EXP' }] },
  { aliases: ['mumbai rajdhani', 'tejas rajdhani'], pairs: [{ no: '12951', from: 'MMCT', to: 'NDLS', name: 'MUMBAI RAJDHANI' }, { no: '12952', from: 'NDLS', to: 'MMCT', name: 'MUMBAI RAJDHANI' }] },
  { aliases: ['august kranti', 'august kranti rajdhani'], pairs: [{ no: '12953', from: 'MMCT', to: 'NZM', name: 'AUG KRANTI RAJ' }, { no: '12954', from: 'NZM', to: 'MMCT', name: 'AUG KRANTI RAJ' }] },
  { aliases: ['punjab mail'], pairs: [{ no: '12137', from: 'CSMT', to: 'FZR', name: 'PUNJAB MAIL' }, { no: '12138', from: 'FZR', to: 'CSMT', name: 'PUNJAB MAIL' }] },
  { aliases: ['sachkhand', 'sachkhand express'], pairs: [{ no: '12715', from: 'NED', to: 'ASR', name: 'SACHKHAND EXP' }, { no: '12716', from: 'ASR', to: 'NED', name: 'SACHKHAND EXP' }] },
  { aliases: ['karnavati', 'karnavati express'], pairs: [{ no: '12933', from: 'MMCT', to: 'ADI', name: 'KARNAVATI EXP' }, { no: '12934', from: 'ADI', to: 'MMCT', name: 'KARNAVATI EXP' }] },
  { aliases: ['suryanagari', 'suryanagari express'], pairs: [{ no: '12480', from: 'BDTS', to: 'JU', name: 'SURYANAGARI EXP' }, { no: '12479', from: 'JU', to: 'BDTS', name: 'SURYANAGARI EXP' }] },
  { aliases: ['ashram', 'ashram express'], pairs: [{ no: '12915', from: 'SBIB', to: 'DLI', name: 'ASHRAM EXPRESS' }, { no: '12916', from: 'DLI', to: 'SBIB', name: 'ASHRAM EXPRESS' }] },
  { aliases: ['mewar', 'mewar express'], pairs: [{ no: '12964', from: 'UDZ', to: 'NZM', name: 'MEWAR EXPRESS' }, { no: '12963', from: 'NZM', to: 'UDZ', name: 'MEWAR EXPRESS' }] },
  { aliases: ['chetak', 'chetak express'], pairs: [{ no: '20474', from: 'UDZ', to: 'DEE', name: 'CHETAK EXPRESS' }, { no: '20473', from: 'DEE', to: 'UDZ', name: 'CHETAK EXPRESS' }] },
  { aliases: ['mandore', 'mandore express'], pairs: [{ no: '22996', from: 'JU', to: 'DLI', name: 'MANDORE EXPRESS' }, { no: '22995', from: 'DLI', to: 'JU', name: 'MANDORE EXPRESS' }] },
  { aliases: ['deccan queen'], pairs: [{ no: '12123', from: 'CSMT', to: 'PUNE', name: 'DECCAN QUEEN' }, { no: '12124', from: 'PUNE', to: 'CSMT', name: 'DECCAN QUEEN' }] },
  { aliases: ['konkan kanya'], pairs: [{ no: '20111', from: 'CSMT', to: 'MAO', name: 'KONKAN KANYA EXP' }, { no: '20112', from: 'MAO', to: 'CSMT', name: 'KONKAN KANYA EXP' }] },
  { aliases: ['mandovi', 'mandovi express'], pairs: [{ no: '10103', from: 'CSMT', to: 'MAO', name: 'MANDOVI EXPRESS' }, { no: '10104', from: 'MAO', to: 'CSMT', name: 'MANDOVI EXPRESS' }] },
  { aliases: ['gitanjali', 'gitanjali express'], pairs: [{ no: '12859', from: 'CSMT', to: 'HWH', name: 'GITANJALI EXP' }, { no: '12860', from: 'HWH', to: 'CSMT', name: 'GITANJALI EXP' }] },
  { aliases: ['pushpak', 'pushpak express'], pairs: [{ no: '12534', from: 'CSMT', to: 'LJN', name: 'PUSHPAK EXPRESS' }, { no: '12533', from: 'LJN', to: 'CSMT', name: 'PUSHPAK EXPRESS' }] },
  { aliases: ['kushinagar', 'kushinagar express'], pairs: [{ no: '22538', from: 'LTT', to: 'GKP', name: 'KUSHINAGAR EXP' }, { no: '22537', from: 'GKP', to: 'LTT', name: 'KUSHINAGAR EXP' }] },
  { aliases: ['kamayani', 'kamayani express'], pairs: [{ no: '11071', from: 'LTT', to: 'BSB', name: 'KAMAYANI EXP' }, { no: '11072', from: 'BSB', to: 'LTT', name: 'KAMAYANI EXP' }] },
  { aliases: ['tulsi', 'tulsi express'], pairs: [{ no: '22129', from: 'LTT', to: 'AYC', name: 'TULSI EXPRESS' }, { no: '22130', from: 'AYC', to: 'LTT', name: 'TULSI EXPRESS' }] },
  { aliases: ['saket', 'saket express'], pairs: [{ no: '22183', from: 'LTT', to: 'AYC', name: 'SAKET EXPRESS' }, { no: '22184', from: 'AYC', to: 'LTT', name: 'SAKET EXPRESS' }] },
  { aliases: ['malwa', 'malwa express'], pairs: [{ no: '12919', from: 'DADN', to: 'SVDK', name: 'MALWA EXPRESS' }, { no: '12920', from: 'SVDK', to: 'DADN', name: 'MALWA EXPRESS' }] },
  { aliases: ['kerala express'], pairs: [{ no: '12625', from: 'TVC', to: 'NDLS', name: 'KERALA EXPRESS' }, { no: '12626', from: 'NDLS', to: 'TVC', name: 'KERALA EXPRESS' }] },
  { aliases: ['tamil nadu express', 'tamilnadu express'], pairs: [{ no: '12621', from: 'MAS', to: 'NDLS', name: 'TAMIL NADU EXP' }, { no: '12622', from: 'NDLS', to: 'MAS', name: 'TAMIL NADU EXP' }] },
  { aliases: ['telangana express'], pairs: [{ no: '12723', from: 'HYB', to: 'NDLS', name: 'TELANGANA EXP' }, { no: '12724', from: 'NDLS', to: 'HYB', name: 'TELANGANA EXP' }] },
  { aliases: ['karnataka express'], pairs: [{ no: '12627', from: 'SBC', to: 'NDLS', name: 'KARNATAKA EXP' }, { no: '12628', from: 'NDLS', to: 'SBC', name: 'KARNATAKA EXP' }] },
  { aliases: ['coromandel', 'coromandel express'], pairs: [{ no: '12841', from: 'SHM', to: 'MAS', name: 'COROMANDEL EXP' }, { no: '12842', from: 'MAS', to: 'SHM', name: 'COROMANDEL EXP' }] },
  { aliases: ['purushottam', 'purushottam express'], pairs: [{ no: '12801', from: 'PURI', to: 'NDLS', name: 'PURUSHOTTAM EXP' }, { no: '12802', from: 'NDLS', to: 'PURI', name: 'PURUSHOTTAM EXP' }] },
  { aliases: ['shiv ganga', 'shivganga'], pairs: [{ no: '12559', from: 'BSBS', to: 'NDLS', name: 'SHIV GANGA EXP' }, { no: '12560', from: 'NDLS', to: 'BSBS', name: 'SHIV GANGA EXP' }] },
  { aliases: ['vaishali', 'vaishali express'], pairs: [{ no: '12553', from: 'SHC', to: 'NDLS', name: 'VAISHALI EXP' }, { no: '12554', from: 'NDLS', to: 'SHC', name: 'VAISHALI EXP' }] },
  { aliases: ['netaji express', 'kalka mail'], pairs: [{ no: '12311', from: 'HWH', to: 'KLK', name: 'NETAJI EXPRESS' }, { no: '12312', from: 'KLK', to: 'HWH', name: 'NETAJI EXPRESS' }] },
  { aliases: ['mangala', 'mangala lakshadweep'], pairs: [{ no: '12617', from: 'ERS', to: 'NZM', name: 'MANGALA LKSDP' }, { no: '12618', from: 'NZM', to: 'ERS', name: 'MANGALA LKSDP' }] },
  { aliases: ['netravati', 'netravati express'], pairs: [{ no: '16346', from: 'TVC', to: 'LTT', name: 'NETRAVATI EXP' }, { no: '16345', from: 'LTT', to: 'TVC', name: 'NETRAVATI EXP' }] }
];

// Verified Mumbai MMR & Delhi NCR station halts for popular mainline express trains (0-credit local stop-chip enrichment)
const KNOWN_CITY_HALTS_BY_TRAIN = {
  '12951': ['MMCT', 'BVI', 'NDLS'],
  '12952': ['NDLS', 'BVI', 'MMCT'],
  '12953': ['MMCT', 'ADH', 'BVI', 'NZM'],
  '12954': ['NZM', 'BVI', 'ADH', 'MMCT'],
  '12903': ['MMCT', 'DDR', 'BVI', 'NZM', 'GZB'],
  '12904': ['GZB', 'NZM', 'BVI', 'DDR', 'MMCT'],
  '12925': ['MMCT', 'DDR', 'BVI', 'NZM', 'NDLS'],
  '12926': ['NDLS', 'NZM', 'BVI', 'DDR', 'MMCT'],
  '12955': ['MMCT', 'BVI'],
  '12956': ['BVI', 'MMCT'],
  '12979': ['BDTS', 'BVI'],
  '12980': ['BVI', 'BDTS'],
  '14701': ['BVI', 'ADH', 'BDTS'],
  '14702': ['BDTS', 'ADH', 'BVI'],
  '12479': ['BVI', 'BDTS'],
  '12480': ['BDTS', 'BVI'],
  '22473': ['BVI', 'BDTS'],
  '22474': ['BDTS', 'BVI'],
  '14707': ['BVI', 'ADH', 'DDR'],
  '14708': ['DDR', 'ADH', 'BVI'],
  '12933': ['MMCT', 'BVI'],
  '12934': ['BVI', 'MMCT'],
  '12961': ['MMCT', 'DDR', 'BVI'],
  '12962': ['BVI', 'DDR', 'MMCT'],
  '22915': ['BDTS', 'BVI'],
  '22916': ['BVI', 'BDTS'],
  '12995': ['BDTS', 'BVI'],
  '12996': ['BVI', 'BDTS'],
  '22901': ['BDTS', 'BVI'],
  '22902': ['BVI', 'BDTS'],
  '12215': ['DEE', 'GGN', 'BVI', 'BDTS'],
  '12216': ['BDTS', 'BVI', 'GGN', 'DEE'],
  '12909': ['BDTS', 'BVI', 'NZM'],
  '12910': ['NZM', 'BVI', 'BDTS'],
  '20901': ['MMCT', 'BVI'],
  '20902': ['BVI', 'MMCT'],
  '12137': ['CSMT', 'DR', 'TNA', 'KYN', 'FDB', 'NDLS'],
  '12138': ['NDLS', 'FDB', 'KYN', 'TNA', 'DR', 'CSMT'],
  '11057': ['CSMT', 'DR', 'TNA', 'KYN', 'FDB', 'NDLS'],
  '11058': ['NDLS', 'FDB', 'KYN', 'TNA', 'DR', 'CSMT'],
  '12533': ['KYN', 'DR', 'CSMT'],
  '12534': ['CSMT', 'DR', 'KYN'],
  '22537': ['KYN', 'TNA', 'LTT'],
  '22538': ['LTT', 'TNA', 'KYN'],
  '11071': ['LTT', 'TNA', 'KYN'],
  '11072': ['KYN', 'TNA', 'LTT'],
  '22177': ['CSMT', 'DR', 'TNA', 'KYN'],
  '22178': ['KYN', 'TNA', 'DR', 'CSMT'],
  '12859': ['CSMT', 'DR', 'KYN'],
  '12860': ['KYN', 'DR', 'CSMT'],
  '12809': ['CSMT', 'DR', 'TNA', 'KYN'],
  '12810': ['KYN', 'TNA', 'DR', 'CSMT'],
  '12321': ['KYN', 'DR', 'CSMT'],
  '12322': ['CSMT', 'DR', 'KYN'],
  '20111': ['CSMT', 'DR', 'TNA', 'PNVL'],
  '20112': ['PNVL', 'TNA', 'DR', 'CSMT'],
  '10103': ['CSMT', 'DR', 'TNA', 'PNVL'],
  '10104': ['PNVL', 'TNA', 'DR', 'CSMT'],
  '16345': ['LTT', 'TNA', 'PNVL'],
  '16346': ['PNVL', 'TNA', 'LTT'],
  '12617': ['PNVL', 'KYN', 'FDB', 'NZM'],
  '12618': ['NZM', 'FDB', 'KYN', 'PNVL'],
  '12123': ['CSMT', 'DR'],
  '12124': ['DR', 'CSMT'],
  '22129': ['LTT', 'TNA', 'KYN'],
  '22130': ['KYN', 'TNA', 'LTT'],
  '22183': ['LTT', 'TNA', 'KYN'],
  '22184': ['KYN', 'TNA', 'LTT'],
  '22221': ['CSMT', 'KYN', 'NZM'],
  '22222': ['NZM', 'KYN', 'CSMT']
};

function lookupPopularNamedTrainByNumber(trainNo) {
  const clean = String(trainNo || '').trim();
  if (!/^\d{5}$/.test(clean)) return null;
  for (const entry of POPULAR_NAMED_TRAINS) {
    for (const p of entry.pairs) {
      if (p.no === clean) {
        return {
          trainNumber: p.no,
          trainName: p.name,
          fromStation: p.from,
          toStation: p.to,
          depTime: '',
          arrTime: '',
          boardingDayNumber: 1
        };
      }
    }
  }
  return null;
}

window.VandeLookupKnownTrain = function lookupKnownTrainMetadata(trainNo, fromCode = '', toCode = '') {
  const clean = String(trainNo || '').trim();
  if (!clean) return null;
  const src = String(fromCode || '').trim().toUpperCase();
  const dst = String(toCode || '').trim().toUpperCase();
  const known = knownTrainsByNumber.get(clean);
  if (known) {
    const variants = Array.isArray(known.variants) && known.variants.length > 0 ? known.variants : [known];
    const matchedVar =
      variants.find((v) => (!src || v.fromStation === src) && (!dst || v.toStation === dst)) ||
      (!src && !dst ? variants[0] : null);
    if (matchedVar) {
      return {
        trainNumber: known.trainNumber,
        trainName: known.trainName || '',
        fromStation: matchedVar.fromStation || known.fromStation || src,
        toStation: matchedVar.toStation || known.toStation || dst,
        depTime: matchedVar.depTime && matchedVar.depTime !== '--:--' ? matchedVar.depTime : '',
        arrTime: matchedVar.arrTime && matchedVar.arrTime !== '--:--' ? matchedVar.arrTime : '',
        boardingDayNumber: matchedVar.boardingDayNumber || known.boardingDayNumber || 1,
        classes: known.classes || []
      };
    }
  }
  return lookupPopularNamedTrainByNumber(clean);
};

function matchFuzzyCityKey(candidatePhrase) {
  const cand = String(candidatePhrase || '').trim().toLowerCase();
  if (!cand || cand.length < 4 || NON_PASSENGER_WORDS.has(cand)) return null;

  let bestKey = '';
  let bestScore = 0;
  for (const cityKey of FAST_CITY_KEYS_DESC) {
    if (cityKey.length < 4) continue;
    const sc = fuzzyRailSimilarity(cand, cityKey);
    if (sc > bestScore) {
      bestScore = sc;
      bestKey = cityKey;
    }
  }
  if (!bestKey) return null;
  return { key: bestKey, codes: [...FAST_CITY_MAP[bestKey]], score: bestScore };
}

function resolveStationPhraseToCodes(phrase, allowRawStationCode = false, allowFuzzy = false) {
  const clean = String(phrase || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(junction|jn|terminus|terminal|station|cantt|city|central)\b/g, (m) =>
      m === 'central' ? 'central' : ''
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return { codes: [], label: '', correctedFrom: '' };

  if (FAST_CITY_MAP[clean]) {
    return { codes: [...FAST_CITY_MAP[clean]], label: clean.toUpperCase(), correctedFrom: '' };
  }

  const words = clean.split(' ').filter(Boolean);
  for (let span = Math.min(2, words.length); span >= 1; span--) {
    for (let i = 0; i + span <= words.length; i++) {
      const candidate = words.slice(i, i + span).join(' ');
      if (FAST_CITY_MAP[candidate]) {
        return { codes: [...FAST_CITY_MAP[candidate]], label: candidate.toUpperCase(), correctedFrom: '' };
      }
    }
  }

  if (allowRawStationCode && words.length === 1) {
    const upper = words[0].toUpperCase();
    if (ALL_KNOWN_STATION_CODES.has(upper)) {
      return { codes: [upper], label: upper, correctedFrom: '' };
    }
  }

  // Fuzzy phonetic + Damerau-Levenshtein typo recovery for misspelled city/station phrases
  if (allowFuzzy) {
    for (let span = Math.min(2, words.length); span >= 1; span--) {
      for (let i = 0; i + span <= words.length; i++) {
        const candidate = words.slice(i, i + span).join(' ');
        if (candidate.split(' ').every((w) => NON_PASSENGER_WORDS.has(w))) continue;
        const hit = matchFuzzyCityKey(candidate);
        if (hit) {
          return {
            codes: hit.codes,
            label: hit.key.toUpperCase(),
            correctedFrom: candidate
          };
        }
      }
    }
  }

  if (allowRawStationCode && words.length === 1) {
    const upper = words[0].toUpperCase();
    if (/^[A-Z]{2,5}$/.test(upper) && !STOP_WORDS_FOR_STATION_PARSE.has(upper)) {
      return { codes: [upper], label: upper, correctedFrom: '' };
    }
  }
  return { codes: [], label: '', correctedFrom: '' };
}

window.VandeFuzzyRail = {
  fuzzySimilarity: fuzzyRailSimilarity,
  resolveManualStationBox(rawVal) {
    const clean = String(rawVal || '').trim();
    if (!clean) return null;
    const upper = clean.toUpperCase();
    if (ALL_KNOWN_STATION_CODES.has(upper)) return null;
    const res = resolveStationPhraseToCodes(clean, false, true);
    if (!res || res.codes.length === 0) return null;
    if (res.codes.length === 1) {
      return { singleCode: res.codes[0], cityLabel: res.label };
    }
    return { singleCode: '', multiCodes: res.codes, cityLabel: res.label };
  }
};

function isValidCalendarYmd(year, mon, day) {
  if (!year || mon < 1 || mon > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, mon - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === mon - 1 && dt.getUTCDate() === day;
}

function getDaysInMonthUtc(year, mon) {
  return new Date(Date.UTC(year, mon, 0)).getUTCDate();
}

const CANONICAL_MONTH_LIST = [
  { name: 'january', short: 'jan', num: 1, label: 'January' },
  { name: 'february', short: 'feb', num: 2, label: 'February' },
  { name: 'march', short: 'mar', num: 3, label: 'March' },
  { name: 'april', short: 'apr', num: 4, label: 'April' },
  { name: 'may', short: 'may', num: 5, label: 'May' },
  { name: 'june', short: 'jun', num: 6, label: 'June' },
  { name: 'july', short: 'jul', num: 7, label: 'July' },
  { name: 'august', short: 'aug', num: 8, label: 'August' },
  { name: 'september', short: 'sep', num: 9, label: 'September' },
  { name: 'october', short: 'oct', num: 10, label: 'October' },
  { name: 'november', short: 'nov', num: 11, label: 'November' },
  { name: 'december', short: 'dec', num: 12, label: 'December' }
];

function matchMonthTokenFuzzy(rawTok) {
  const tok = String(rawTok || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!tok || tok.length < 3) return null;
  if (MONTH_NAME_TO_NUM[tok]) {
    const num = MONTH_NAME_TO_NUM[tok];
    return { num, label: CANONICAL_MONTH_LIST[num - 1].label, correctedFrom: '' };
  }
  if (tok.length < 4 || NON_PASSENGER_WORDS.has(tok)) return null;
  for (const m of CANONICAL_MONTH_LIST) {
    if (tok[0] !== m.name[0]) continue;
    const dlFull = damerauLevenshtein(tok, m.name);
    const dlShort = tok.length <= 4 ? damerauLevenshtein(tok, m.short) : 99;
    if (dlFull <= 2 || dlShort <= 1) {
      return { num: m.num, label: m.label, correctedFrom: tok };
    }
  }
  return null;
}

function parseLocalDateFromText(text, clock) {
  const lower = String(text || '').toLowerCase();

  if (/\b(day\s+after\s+tom[a-z]{3,6}|parso|parson)\b/.test(lower)) {
    return { isoDate: clock.dayAfterIso, relativeTag: 'DAY_AFTER', invalidDateWarning: '', monthTypo: '' };
  }
  if (/\b(tomorrow|tmrw|tmw|2mrw|tomm?or+ow|tomorow|kal)\b/.test(lower)) {
    return { isoDate: clock.tomorrowIso, relativeTag: 'TOMORROW', invalidDateWarning: '', monthTypo: '' };
  }
  if (/\b(today|tonight|2day|aaj)\b/.test(lower)) {
    return { isoDate: clock.todayIso, relativeTag: 'TODAY', invalidDateWarning: '', monthTypo: '' };
  }

  const pad = (n) => String(n).padStart(2, '0');

  const buildValidatedDateResult = (dayNum, monNum, yrExplicit, monthLabel, monthTypo = '') => {
    const baseYear = yrExplicit || clock.year;
    if (!isValidCalendarYmd(baseYear, monNum, dayNum)) {
      // Check if Feb 29 without explicit year is valid next year
      if (!yrExplicit && monNum === 2 && dayNum === 29 && isValidCalendarYmd(baseYear + 1, 2, 29)) {
        return {
          isoDate: `${baseYear + 1}-02-29`,
          relativeTag: 'EXPLICIT',
          invalidDateWarning: '',
          monthTypo
        };
      }
      const maxDay = getDaysInMonthUtc(baseYear, monNum);
      const lastValidIso = `${baseYear}-${pad(monNum)}-${pad(maxDay)}`;
      const nextMonIso = addDaysToIsoString(lastValidIso, 1);
      return {
        isoDate: '',
        relativeTag: 'INVALID_CALENDAR_DATE',
        invalidDateWarning: `${monthLabel} ${baseYear} only has ${maxDay} days (you typed "${dayNum} ${monthLabel}"). Did you mean ${isoToDdMmYyyy(lastValidIso)} or ${isoToDdMmYyyy(nextMonIso)}?`,
        suggestedDateOptions: [isoToDdMmYyyy(lastValidIso), isoToDdMmYyyy(nextMonIso)],
        monthTypo
      };
    }

    let candidateIso = `${baseYear}-${pad(monNum)}-${pad(dayNum)}`;
    if (!yrExplicit && candidateIso < clock.todayIso) {
      const nextYear = baseYear + 1;
      if (isValidCalendarYmd(nextYear, monNum, dayNum)) {
        candidateIso = `${nextYear}-${pad(monNum)}-${pad(dayNum)}`;
      }
    }
    return { isoDate: candidateIso, relativeTag: 'EXPLICIT', invalidDateWarning: '', monthTypo };
  };

  const isoMatch = lower.match(/\b(202\d)-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    const lbl = (CANONICAL_MONTH_LIST[m - 1] && CANONICAL_MONTH_LIST[m - 1].label) || `Month ${m}`;
    return buildValidatedDateResult(d, m, y, lbl);
  }

  const slashMatch = lower.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](202\d)\b/);
  if (slashMatch) {
    const d = parseInt(slashMatch[1], 10);
    const m = parseInt(slashMatch[2], 10);
    const y = parseInt(slashMatch[3], 10);
    const lbl = (CANONICAL_MONTH_LIST[m - 1] && CANONICAL_MONTH_LIST[m - 1].label) || `Month ${m}`;
    return buildValidatedDateResult(d, m, y, lbl);
  }

  // Match "16th feb", "16 feburary 2027", or "feburary 16th"
  const dayFirstRe = /\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,11})(?:\s+(202\d))?\b/gi;
  let dm;
  while ((dm = dayFirstRe.exec(lower)) !== null) {
    const d = parseInt(dm[1], 10);
    if (d < 1 || d > 31) continue;
    const mHit = matchMonthTokenFuzzy(dm[2]);
    if (mHit) {
      return buildValidatedDateResult(d, mHit.num, dm[3] ? parseInt(dm[3], 10) : 0, mHit.label, mHit.correctedFrom);
    }
  }

  const monFirstRe = /\b([a-z]{3,11})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(202\d))?\b/gi;
  let mmMatch;
  while ((mmMatch = monFirstRe.exec(lower)) !== null) {
    const d = parseInt(mmMatch[2], 10);
    if (d < 1 || d > 31) continue;
    const mHit = matchMonthTokenFuzzy(mmMatch[1]);
    if (mHit) {
      return buildValidatedDateResult(
        d,
        mHit.num,
        mmMatch[3] ? parseInt(mmMatch[3], 10) : 0,
        mHit.label,
        mHit.correctedFrom
      );
    }
  }

  return { isoDate: '', relativeTag: '', invalidDateWarning: '', monthTypo: '' };
}

const MULTI_WORD_RAIL_MODIFIER_RES = [
  /\bnon[\s\-]*ac(?:\s*(?:sleeper|sitting|chair|coach|class))?\b/gi,
  /\b(?:without|no|bina)\s+ac\b/gi,
  /\b(?:with|only)\s+ac\b/gi,
  /\bac\s*[123]\s*tier\b/gi,
  /\b[123]\s*tier(?:\s*(?:ac|economy))?\b/gi,
  /\b(?:three|two|first|second|third)\s+tier(?:\s*ac)?\b/gi,
  /\b[12]\s*lower(?:\s*berths?)?\b/gi,
  /\b1[\s\-]*stop\b/gi,
  /\b\d+\s*(?:days?|hrs?|hours?|mins?|minutes?|am|pm|tickets?|seats?|berths?|passengers?|people|persons?|adults?)\b/gi,
  /\bnon[\s\-]*veg\b/gi,
  /\b(?:without|no|skip)\s+food\b/gi,
  /\bdon'?t\s+want\s+food\b/gi,
  /\b(?:want|with|add|include)\s+food\b/gi,
  /\b(?:bina\s+khana|khana\s+nahi)\b/gi,
  /\bnon[\s\-]*stop\b/gi,
  /\bfirst\s+class\b/gi,
  /\bsecond\s+sitting\b/gi,
  /\bchair\s+car\b/gi,
  /\bsenior\s+citizen\b/gi,
  /\bsr\.?\s*citizen\b/gi,
  /\bsame\s+coach\b/gi,
  /\b(?:kar\s+do|book\s+kar|ke\s+liye|mere\s+liye)\b/gi
];

function cleanAiOrLocalPassengerName(rawName) {
  let s = String(rawName || '').trim();
  if (!s) return '';
  for (const re of MULTI_WORD_RAIL_MODIFIER_RES) {
    s = s.replace(re, ' ');
  }
  const words = (s.match(/[a-zA-Z]+/g) || []).filter(
    (w) => w.length >= 2 && !NON_PASSENGER_WORDS.has(w.toLowerCase())
  );
  return words.join(' ').trim().toUpperCase();
}

function sanitizePassengerObjects(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  const seen = new Set();
  for (const item of rawList) {
    const parsed = typeof item === 'string' ? parsePassengerLine(item) : item;
    if (!parsed || !parsed.name) continue;

    // If raw name matches a saved Family Nickname directly, resolve it first
    const directAlias = typeof resolveNickname === 'function' ? resolveNickname(parsed.name) : null;
    let finalName = directAlias
      ? String(directAlias.masterName || '').trim().toUpperCase()
      : cleanAiOrLocalPassengerName(parsed.name);

    if (!directAlias && finalName) {
      const scrubbedAlias = typeof resolveNickname === 'function' ? resolveNickname(finalName) : null;
      if (scrubbedAlias && scrubbedAlias.masterName) {
        finalName = String(scrubbedAlias.masterName).trim().toUpperCase();
      }
    }

    if (!finalName || finalName.length < 2 || seen.has(finalName)) continue;
    seen.add(finalName);

    // Infer berth if the model accidentally placed a berth word inside `name` (e.g., "NIRMIT LOWER")
    let berth = parsed.berth ? String(parsed.berth).trim() : '';
    if (!berth && typeof parsed.name === 'string') {
      const rawLow = parsed.name.toLowerCase();
      if (/\bside\s*lower\b/.test(rawLow)) berth = 'Side Lower';
      else if (/\b(side\s*upper|\bsu\b)\b/.test(rawLow)) berth = 'Side Upper';
      else if (/\b(lower\s*berth|\blb\b|\blower\b)\b/.test(rawLow)) berth = 'Lower';
      else if (/\b(upper\s*berth|\bub\b|\bupper\b)\b/.test(rawLow)) berth = 'Upper';
      else if (/\b(middle\s*berth|\bmb\b|\bmiddle\b)\b/.test(rawLow)) berth = 'Middle';
      else if (/\b(window\s*(?:side|seat)?|\bws\b)\b/.test(rawLow)) berth = 'Window Side';
    }

    if (!berth && window.VandeFamilyMemory && typeof window.VandeFamilyMemory.findProfile === 'function') {
      const memProf =
        window.VandeFamilyMemory.findProfile(parsed.name) || window.VandeFamilyMemory.findProfile(finalName);
      if (memProf && memProf.defaultBerth && memProf.defaultBerth !== 'No Preference') {
        berth = memProf.defaultBerth;
      }
    }

    out.push({
      name: finalName,
      age: parsed.age ? String(parsed.age).trim() : '',
      gender: parsed.gender ? String(parsed.gender).trim() : '',
      berth
    });
  }
  return out;
}

function detectMalformedTrainNumber(rawText) {
  const cleaned = String(rawText || '')
    .replace(/\b202\d-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]202\d\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ');

  const candidates = [];
  const contextualRe = /(?:#|\btrain(?:\s*(?:no|number))?\s*[:#-]?)\s*(\d{4}|\d{6})\b/gi;
  let m;
  while ((m = contextualRe.exec(cleaned)) !== null) {
    candidates.push(m[1]);
  }
  if (candidates.length === 0) {
    const bareSix = cleaned.match(/\b(\d{6})\b/);
    if (bareSix) candidates.push(bareSix[1]);
    const bareFour = cleaned.match(/\b(\d{4})\b/);
    if (bareFour && !/^202\d$/.test(bareFour[1]) && /\b(book|select|train|halt|stop|route|does)\b/i.test(cleaned)) {
      candidates.push(bareFour[1]);
    }
  }
  if (candidates.length === 0) return null;

  const badNo = candidates[0];
  const pool = [];
  for (const tr of knownTrainsByNumber.values()) {
    if (tr && tr.trainNumber) pool.push({ no: tr.trainNumber, name: tr.trainName || 'Express' });
  }
  for (const entry of POPULAR_NAMED_TRAINS) {
    for (const p of entry.pairs) {
      if (!pool.some((x) => x.no === p.no)) pool.push({ no: p.no, name: p.name });
    }
  }

  const matches = pool
    .filter((item) => {
      if (badNo.length === 4) return item.no.startsWith(badNo) || item.no.endsWith(badNo) || damerauLevenshtein(badNo, item.no) <= 1;
      return item.no === badNo.slice(0, 5) || item.no === badNo.slice(1) || damerauLevenshtein(badNo, item.no) <= 1;
    })
    .slice(0, 3);

  return {
    typedNumber: badNo,
    suggestions: matches,
    warning:
      matches.length > 0
        ? `Indian Railways train numbers have 5 digits (you typed "${badNo}"). Closest match(es): ${matches
            .map((x) => `#${x.no} ${x.name}`)
            .join(', ')}.`
        : `Indian Railways train numbers have 5 digits (you typed "${badNo}" — ${badNo.length} digits). Please confirm the 5-digit train number.`
  };
}

function matchFuzzyTrainInPrompt(rawText, fromCodes = [], toCodes = []) {
  const lower = String(rawText || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!lower || /\b\d{5}\b/.test(lower)) return null;

  const words = lower.split(' ').filter((w) => w.length >= 3);
  if (words.length === 0) return null;

  const fromSet = new Set(fromCodes.length > 0 ? fromCodes : lastFromCodes);
  const toSet = new Set(toCodes.length > 0 ? toCodes : lastToCodes);

  const scorePhraseAgainstWords = (aliasPhrase) => {
    const aliasWords = aliasPhrase
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w && !['exp', 'express', 'mail', 'ml', 'sf', 'superfast'].includes(w));
    if (aliasWords.length === 0) return { score: 0, matchedTokens: [] };

    const span = aliasWords.length;
    let best = 0;
    let bestTokens = [];
    if (words.length >= span) {
      for (let i = 0; i + span <= words.length; i++) {
        const slice = words.slice(i, i + span);
        const joined = slice.join(' ');
        const targetJoined = aliasWords.join(' ');
        const sc = joined === targetJoined ? 1 : fuzzyRailSimilarity(joined, targetJoined);
        if (sc > best) {
          best = sc;
          bestTokens = slice;
        }
      }
    }
    return { score: best, matchedTokens: bestTokens };
  };

  // 1. Check live trains already loaded in knownTrainsByNumber first
  let bestLive = null;
  let bestLiveScore = 0;
  for (const tr of knownTrainsByNumber.values()) {
    if (!tr || !tr.trainName) continue;
    const cleanName = tr.trainName.toLowerCase().replace(/\b(exp|express|mail|ml|sf|superfast)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanName.length < 4) continue;
    const { score, matchedTokens } = scorePhraseAgainstWords(cleanName);
    if (score >= 0.78) {
      let dirBonus = 0;
      if (fromSet.has(tr.fromStation)) dirBonus += 0.05;
      if (toSet.has(tr.toStation)) dirBonus += 0.05;
      if (score + dirBonus > bestLiveScore) {
        bestLiveScore = score + dirBonus;
        bestLive = {
          trainNumber: tr.trainNumber,
          trainName: tr.trainName,
          fromStation: tr.fromStation || '',
          toStation: tr.toStation || '',
          matchedPhrase: matchedTokens.join(' '),
          candidateNumbers: [tr.trainNumber]
        };
      }
    }
  }
  if (bestLive) return bestLive;

  // 2. Check built-in Popular Named Trains directory
  let bestNamed = null;
  let bestNamedScore = 0;
  for (const entry of POPULAR_NAMED_TRAINS) {
    for (const alias of entry.aliases) {
      const { score, matchedTokens } = scorePhraseAgainstWords(alias);
      if (score >= 0.78 && score > bestNamedScore) {
        bestNamedScore = score;
        let chosenPair = entry.pairs[0];
        for (const p of entry.pairs) {
          if (fromSet.has(p.from) || toSet.has(p.to)) {
            chosenPair = p;
            break;
          }
        }
        bestNamed = {
          trainNumber: chosenPair.no,
          trainName: chosenPair.name,
          fromStation: chosenPair.from,
          toStation: chosenPair.to,
          matchedPhrase: matchedTokens.join(' '),
          candidateNumbers: entry.pairs.map((p) => p.no)
        };
      }
    }
  }
  return bestNamed;
}

function extractLocalPassengers(rawText, matchedStationCodes, hasKnownRoute, extraStripTokens = []) {
  const raw = String(rawText || '').trim();
  if (!raw) return { passengers: [], aliasPassengers: [] };
  if (/\b(nick\s*name|alias|shortcut|save\s+.+\s+as|remember\s+.+\s+as)\b/i.test(raw)) {
    return { passengers: [], aliasPassengers: [] };
  }
  if (/\b(does|what|when|why|how|which|where|kab|kya)\b/i.test(raw)) {
    return { passengers: [], aliasPassengers: [] };
  }

  const found = [];
  const aliasFound = [];
  const seenNames = new Set();
  const pushPassenger = (rawCandidate, age = '', gender = '', berth = '', isAliasHit = false) => {
    const alias = typeof resolveNickname === 'function' ? resolveNickname(rawCandidate) : null;
    const finalName = String(
      alias ? alias.masterName : isAliasHit ? rawCandidate : cleanAiOrLocalPassengerName(rawCandidate)
    )
      .trim()
      .toUpperCase();
    if (finalName && finalName.length >= 2 && !seenNames.has(finalName)) {
      seenNames.add(finalName);
      const entry = { name: finalName, age, gender, berth };
      found.push(entry);
      if (isAliasHit || alias) aliasFound.push(entry);
    }
  };

  // 1. Check saved Family Nicknames first (high-confidence exact alias match)
  if (typeof familyAliases !== 'undefined' && Array.isArray(familyAliases)) {
    for (const entry of familyAliases) {
      const nick = String((entry && entry.nickname) || '').trim();
      if (!nick) continue;
      const esc = nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${esc}\\b`, 'i').test(raw)) {
        pushPassenger(entry.masterName || nick, '', '', '', true);
      }
    }
  }

  if (!hasKnownRoute && !/\bfor\s+[a-z]{2,}/i.test(raw)) {
    return { passengers: found, aliasPassengers: aliasFound };
  }

  let s = raw.toLowerCase();
  s = s.replace(/\b202\d-\d{2}-\d{2}\b/g, ' ');
  s = s.replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]202\d\b/g, ' ');
  s = s.replace(
    /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+202\d)?\b/gi,
    ' '
  );
  s = s.replace(
    /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+202\d)?\b/gi,
    ' '
  );
  for (const re of MULTI_WORD_RAIL_MODIFIER_RES) {
    s = s.replace(re, ' ');
  }
  // Strip 5-digit train numbers & class tokens like 3ac/2ac/1ac/2s/3e/3a/2a/1a while preserving 1-2 digit passenger ages!
  s = s.replace(/\b\d{4,6}\b/g, ' ');
  s = s.replace(/\b[123]\s*(?:ac|a|e|rd|nd|st)\b/gi, ' ');
  s = s.replace(/\b2s\b/gi, ' ');

  for (const cityKey of FAST_CITY_KEYS_DESC) {
    const esc = cityKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
  }
  for (const code of matchedStationCodes || []) {
    const esc = String(code).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (esc) s = s.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
  }
  for (const tok of extraStripTokens || []) {
    const cleanTok = String(tok || '').trim().toLowerCase();
    if (!cleanTok) continue;
    const esc = cleanTok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
  }

  const segments = s.split(/[,&+]|\band\b|\baur\b/i);
  for (const seg of segments) {
    const ageMatch = seg.match(/\b([1-9]\d?|1[01]\d)\b/);
    const segAge = ageMatch ? ageMatch[1] : '';
    let segGender = '';
    if (/\b(female|woman|girl)\b/i.test(seg) || (segAge && /\bf\b/i.test(seg))) segGender = 'Female';
    else if (/\b(male|man|boy)\b/i.test(seg) || (segAge && /\bm\b/i.test(seg))) segGender = 'Male';

    let segBerth = '';
    if (/\b(side\s*lower)\b/i.test(seg)) segBerth = 'Side Lower';
    else if (/\b(side\s*upper|\bsu\b)\b/i.test(seg)) segBerth = 'Side Upper';
    else if (/\b(lower\s*berth|\blb\b|\blower\b)\b/i.test(seg)) segBerth = 'Lower';
    else if (/\b(upper\s*berth|\bub\b|\bupper\b)\b/i.test(seg)) segBerth = 'Upper';
    else if (/\b(middle\s*berth|\bmb\b|\bmiddle\b)\b/i.test(seg)) segBerth = 'Middle';
    else if (/\b(window\s*(?:side|seat)?|\bws\b)\b/i.test(seg)) segBerth = 'Window Side';

    const words = (seg.replace(/\b\d+\b/g, ' ').match(/[a-z]+/g) || []).filter(
      (w) => w.length >= 2 && !NON_PASSENGER_WORDS.has(w)
    );
    if (words.length >= 1 && words.length <= 4) {
      pushPassenger(words.join(' '), segAge, segGender, segBerth, false);
    }
  }

  return { passengers: found, aliasPassengers: aliasFound };
}


function parseLocalRailwayIntent(promptText, clock = getIstClockContext()) {
  const raw = normalizeMultilingualDigits(promptText).trim();
  const lower = raw.toLowerCase();
  if (!raw) {
    return {
      fromCodes: [],
      toCodes: [],
      fromLabel: '',
      toLabel: '',
      isoDate: '',
      relativeTag: '',
      invalidDateWarning: '',
      suggestedDateOptions: [],
      explicitQuota: '',
      explicitClass: '',
      explicitFood: '',
      explicitTrainNo: '',
      fuzzyTrainHit: null,
      malformedTrainInfo: null,
      typoCorrections: [],
      isAdditivePassengerTurn: false,
      passengers: [],
      aliasPassengers: [],
      hasTrainNo: false,
      wantsConnecting: false,
      isPureTimingQuestion: false
    };
  }

  const typoCorrections = [];
  const extraStripTokens = [];

  const trainMatch = raw.match(/\b(\d{5})\b/);
  const explicitTrainNo = trainMatch ? trainMatch[1] : '';
  const malformedTrainInfo = !explicitTrainNo ? detectMalformedTrainNumber(raw) : null;
  const wantsConnecting = /\b(connecting|1[\s-]*stop|split\s+journey|break\s+journey)\b/i.test(raw);
  const isPureTimingQuestion =
    /\b(when\s+does|when\s+will|when\s+can|what\s+time|kab\s+khulega|opening\s+date)\b/i.test(raw) &&
    !/\b(book|set|switch|change|select)\b/i.test(raw);
  const isAdditivePassengerTurn =
    /\b(also\s+add|add\s+passenger|include\s+passenger|\badd\b[\s\S]{1,35}\b(?:also|too)\b)\b/i.test(raw) &&
    !/\b(nick\s*name|alias|shortcut|save\s+.+\s+as)\b/i.test(raw);

  let explicitQuota = '';
  if (!isPureTimingQuestion) {
    if (/\bpremium\s*tatk[a-z]{1,3}\b/i.test(raw)) explicitQuota = 'PREMIUM TATKAL';
    else if (/\b(tatkal|tatkl|tatkaal|taktal)\b/i.test(raw)) explicitQuota = 'TATKAL';
    else if (/\bladies(?:\s+quota)?\b/i.test(raw)) explicitQuota = 'LADIES';
    else if (/\b(senior\s*citizen|sr\.?\s*citizen|lower\s*berth\s*quota)\b/i.test(raw)) {
      explicitQuota = 'LOWER BERTH/SR.CITIZEN';
    } else if (/\b(general\s+quota|switch\s+to\s+general|in\s+general\s+quota)\b/i.test(raw)) {
      explicitQuota = 'GENERAL';
    }
  }

  let explicitClass = '';
  if (/\b(non[\s\-]*ac\s*(?:sitting|chair|2s)|2s|second\s*sitting|2nd\s*sitting)\b/i.test(raw)) {
    explicitClass = '2S';
  } else if (/\b(3e|3\s*ac\s*econom[yi]|ac\s*3\s*econom[yi]|3\s*tier\s*econom[yi]|econom[yi]\s*ac)\b/i.test(raw)) {
    explicitClass = '3E';
  } else if (/\b(3a|3ac|3rd\s*ac|third\s*ac|three\s*tier(?:\s*ac)?|3\s*tier(?:\s*ac)?|ac\s*3\s*tier)\b/i.test(raw)) {
    explicitClass = '3A';
  } else if (/\b(2a|2ac|2nd\s*ac|second\s*ac|two\s*tier(?:\s*ac)?|2\s*tier(?:\s*ac)?|ac\s*2\s*tier)\b/i.test(raw)) {
    explicitClass = '2A';
  } else if (/\b(1a|1ac|1st\s*ac|first\s*ac|first\s*class\s*ac)\b/i.test(raw)) {
    explicitClass = '1A';
  } else if (/\b(ec|exec(?:utive)?\s*chair|executive\s*class)\b/i.test(raw)) {
    explicitClass = 'EC';
  } else if (/\b(cc|chair\s*car|chaircar|ac\s*chair)\b/i.test(raw)) {
    explicitClass = 'CC';
  } else if (
    /\b(non[\s\-]*ac(?:\s*sleeper|\s*coach|\s*class)?|without\s+ac|no\s+ac|bina\s+ac|sl|sleeper|sleepr|slepper|slper)\b/i.test(
      raw
    )
  ) {
    explicitClass = 'SL';
  }

  let explicitFood = '';
  if (/\b(no\s+food|without\s+food|skip\s+food|don'?t\s+want\s+food|bina\s+khana|khana\s+nahi)\b/i.test(raw)) {
    explicitFood = 'NO_FOOD';
  } else if (/\b(want\s+food|with\s+food|add\s+food|include\s+food)\b/i.test(raw)) {
    explicitFood = 'WANT_FOOD';
  }

  const dateParsed = parseLocalDateFromText(raw, clock);
  const { isoDate, relativeTag } = dateParsed;
  const invalidDateWarning = dateParsed.invalidDateWarning || '';
  const suggestedDateOptions = dateParsed.suggestedDateOptions || [];
  if (dateParsed.monthTypo) {
    extraStripTokens.push(dateParsed.monthTypo);
    typoCorrections.push(`month "${dateParsed.monthTypo}" → ${isoDate || 'calendar month'}`);
  }

  let fromRes = { codes: [], label: '', correctedFrom: '' };
  let toRes = { codes: [], label: '', correctedFrom: '' };

  const toFromMatch = lower.match(
    /\bto\s+([a-z]{2,20}(?:\s+[a-z]{2,20})?)\s+from\s+([a-z]{2,20}(?:\s+[a-z]{2,20})?)\b/i
  );
  if (toFromMatch) {
    toRes = resolveStationPhraseToCodes(toFromMatch[1], true, true);
    fromRes = resolveStationPhraseToCodes(toFromMatch[2], true, true);
  }

  if (fromRes.codes.length === 0 || toRes.codes.length === 0) {
    const explicitFromTo = lower.match(
      /\bfrom\s+([a-z]{2,20}(?:\s+[a-z]{2,20})?)\s+(?:to|se|->|→)\s+([a-z]{2,20}(?:\s+[a-z]{2,20})?)\b/i
    );
    if (explicitFromTo) {
      fromRes = resolveStationPhraseToCodes(explicitFromTo[1], true, true);
      toRes = resolveStationPhraseToCodes(explicitFromTo[2], true, true);
    }
  }

  if (fromRes.codes.length === 0 || toRes.codes.length === 0) {
    const generalPair = lower.match(
      /(?:^|\s)([a-z]{2,20}(?:\s+[a-z]{2,20})?)\s+(?:to|se|->|→)\s+([a-z]{2,20}(?:\s+[a-z]{2,20})?)(?=\s|$)/i
    );
    if (generalPair) {
      const lhsWords = generalPair[1].trim().split(/\s+/);
      const rhsWords = generalPair[2].trim().split(/\s+/);
      const fTwo = resolveStationPhraseToCodes(lhsWords.slice(-2).join(' '), false, false);
      const fOneExact = fTwo.codes.length > 0 ? fTwo : resolveStationPhraseToCodes(lhsWords[lhsWords.length - 1], true, false);
      const fTry =
        fOneExact.codes.length > 0
          ? fOneExact
          : resolveStationPhraseToCodes(lhsWords.slice(-2).join(' '), false, true).codes.length > 0
          ? resolveStationPhraseToCodes(lhsWords.slice(-2).join(' '), false, true)
          : resolveStationPhraseToCodes(lhsWords[lhsWords.length - 1], true, true);

      const tTwo = resolveStationPhraseToCodes(rhsWords.slice(0, 2).join(' '), false, false);
      const tOneExact = tTwo.codes.length > 0 ? tTwo : resolveStationPhraseToCodes(rhsWords[0], true, false);
      const tTry =
        tOneExact.codes.length > 0
          ? tOneExact
          : resolveStationPhraseToCodes(rhsWords.slice(0, 2).join(' '), false, true).codes.length > 0
          ? resolveStationPhraseToCodes(rhsWords.slice(0, 2).join(' '), false, true)
          : resolveStationPhraseToCodes(rhsWords[0], true, true);

      if (fTry.codes.length > 0 && tTry.codes.length > 0) {
        fromRes = fTry;
        toRes = tTry;
      }
    }
  }

  // Fallback when "to"/"se" is omitted (e.g., "kota vadodra tatkal sleeper palash")
  if (fromRes.codes.length === 0 || toRes.codes.length === 0) {
    const cityHits = [];
    for (const cityKey of FAST_CITY_KEYS_DESC) {
      const esc = cityKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = new RegExp(`\\b${esc}\\b`, 'i').exec(lower);
      if (m) {
        const start = m.index;
        const end = start + m[0].length;
        const overlaps = cityHits.some((h) => start < h.end && end > h.start);
        if (!overlaps) {
          cityHits.push({ start, end, key: cityKey, codes: [...FAST_CITY_MAP[cityKey]] });
        }
      }
    }
    cityHits.sort((a, b) => a.start - b.start);
    if (cityHits.length >= 2 && cityHits[0].codes[0] !== cityHits[1].codes[0]) {
      fromRes = { codes: cityHits[0].codes, label: cityHits[0].key.toUpperCase(), correctedFrom: '' };
      toRes = { codes: cityHits[1].codes, label: cityHits[1].key.toUpperCase(), correctedFrom: '' };
    }
  }

  if (fromRes.correctedFrom) {
    typoCorrections.push(`origin "${fromRes.correctedFrom}" → ${fromRes.label} (${fromRes.codes.slice(0, 3).join('/')})`);
    extraStripTokens.push(...fromRes.correctedFrom.split(/\s+/));
  }
  if (toRes.correctedFrom) {
    typoCorrections.push(`destination "${toRes.correctedFrom}" → ${toRes.label} (${toRes.codes.slice(0, 3).join('/')})`);
    extraStripTokens.push(...toRes.correctedFrom.split(/\s+/));
  }

  const fromCodes = prioritizePrimaryTerminals(sanitizeCodeList(fromRes.codes));
  const toCodes = prioritizePrimaryTerminals(sanitizeCodeList(toRes.codes));
  const fuzzyTrainHit = !explicitTrainNo ? matchFuzzyTrainInPrompt(raw, fromCodes, toCodes) : null;
  if (fuzzyTrainHit && fuzzyTrainHit.matchedPhrase) {
    extraStripTokens.push(...fuzzyTrainHit.matchedPhrase.split(/\s+/));
  }

  const resolvedTrainNo =
    explicitTrainNo ||
    (fuzzyTrainHit && !/\b(does|stop|halt|where|route|schedule|timing)\b/i.test(raw)
      ? fuzzyTrainHit.trainNumber
      : '');
  const hasTrainNo = Boolean(explicitTrainNo || resolvedTrainNo);

  const hasKnownRoute =
    (fromCodes.length > 0 && toCodes.length > 0) ||
    Boolean(resolvedTrainNo) ||
    (lastFromCodes.length > 0 && lastToCodes.length > 0 && isAdditivePassengerTurn);

  const { passengers, aliasPassengers } = extractLocalPassengers(
    raw,
    [...fromCodes, ...toCodes],
    hasKnownRoute,
    extraStripTokens
  );

  return {
    fromCodes,
    toCodes,
    fromLabel: fromRes.label || (fromCodes[0] || ''),
    toLabel: toRes.label || (toCodes[0] || ''),
    isoDate,
    relativeTag,
    invalidDateWarning,
    suggestedDateOptions,
    explicitQuota,
    explicitClass,
    explicitFood,
    explicitTrainNo: resolvedTrainNo,
    fuzzyTrainHit,
    malformedTrainInfo,
    typoCorrections,
    isAdditivePassengerTurn,
    passengers,
    aliasPassengers,
    hasTrainNo,
    wantsConnecting,
    isPureTimingQuestion
  };
}

function buildLocalFallbackParsedPayload(localIntent, clock) {
  const fromCodes = localIntent.fromCodes.length > 0 ? localIntent.fromCodes : lastFromCodes;
  const toCodes = localIntent.toCodes.length > 0 ? localIntent.toCodes : lastToCodes;
  if (
    fromCodes.length === 0 &&
    toCodes.length === 0 &&
    !localIntent.isoDate &&
    !localIntent.explicitQuota &&
    !localIntent.explicitClass &&
    localIntent.passengers.length === 0
  ) {
    return null;
  }

  const planUpdates = {};
  if (fromCodes.length === 1) planUpdates.fromStation = fromCodes[0];
  if (toCodes.length === 1) planUpdates.toStation = toCodes[0];
  if (localIntent.isoDate) planUpdates.travelDate = isoToDdMmYyyy(localIntent.isoDate);
  if (localIntent.explicitClass) planUpdates.travelClass = localIntent.explicitClass;
  if (localIntent.explicitQuota) planUpdates.quota = localIntent.explicitQuota;
  if (localIntent.explicitFood) planUpdates.foodPreference = localIntent.explicitFood;
  if (localIntent.passengers.length > 0) planUpdates.passengers = localIntent.passengers;

  const routeStr =
    fromCodes.length > 0 && toCodes.length > 0
      ? `${localIntent.fromLabel || fromCodes.join('/')} → ${localIntent.toLabel || toCodes.join('/')}`
      : 'your trip';
  const dateStr = localIntent.isoDate ? ` on ${isoToDdMmYyyy(localIntent.isoDate)}` : '';
  const clsStr = localIntent.explicitClass ? ` in ${localIntent.explicitClass}` : '';
  const quotaStr = localIntent.explicitQuota ? ` (${localIntent.explicitQuota} Quota)` : '';
  const psgnStr =
    localIntent.passengers.length > 0
      ? ` for ${localIntent.passengers.map((p) => p.name).join(', ')}`
      : '';

  let tomorrowHint = '';
  if (localIntent.isoDate === clock.tomorrowIso && !localIntent.explicitQuota) {
    tomorrowHint =
      ' Checked live Tatkal status for tomorrow across all trains below (form kept on GENERAL — tap Switch Quota to TATKAL if needed).';
  }

  return {
    transcript: '',
    reply: `Set up ${routeStr}${dateStr}${clsStr}${quotaStr}${psgnStr}.${tomorrowHint}`,
    advisorTip:
      fromCodes.length > 1
        ? `Checked major departure terminals [${fromCodes.join(', ')}] in parallel.`
        : '',
    recommendedTrainNumber: '',
    analystVerdict: '',
    clarifyingQuestion: '',
    suggestedReplies: [],
    isNewTrip: localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0,
    applyToForm: true,
    searchTrains: fromCodes.length > 0 && toCodes.length > 0 && !localIntent.hasTrainNo,
    wantConnecting: Boolean(localIntent.wantsConnecting),
    fromStationCodes: fromCodes,
    toStationCodes: toCodes,
    suggestedHubs: [],
    planUpdates
  };
}

const liveSeatCacheBySig = new Map();
let liveSeatProbeChain = Promise.resolve();

function buildOrderedClassesForLiveProbe(preferredCls, trainMeta = null, activeQuota = 'GENERAL') {
  const cleanPref = String(preferredCls || '').trim().toUpperCase();
  const { classes } = getSelectableClassesForTrain(trainMeta, activeQuota);
  const ordered = [];
  if (cleanPref && VALID_CLASSES.has(cleanPref)) ordered.push(cleanPref);
  for (const c of classes) {
    if (!ordered.includes(c)) ordered.push(c);
    if (ordered.length >= 4) break;
  }
  return ordered.length > 0 ? ordered : ['3A', '2A', 'SL', '3E'];
}

function requestSerializedIrctcSeatProbe(args) {
  const sig = `${args.trainNumber || ''}|${args.fromStation || ''}|${args.toStation || ''}|${args.travelDate || ''}|${args.quota || 'GENERAL'}|${(args.classesToProbe || []).join(',')}`;
  const cached = liveSeatCacheBySig.get(sig);
  if (cached && Date.now() - cached.at < 45000) {
    return Promise.resolve(cached.outcome);
  }

  const nextTask = liveSeatProbeChain
    .catch(() => {})
    .then(async () => {
      const freshCached = liveSeatCacheBySig.get(sig);
      if (freshCached && Date.now() - freshCached.at < 45000) {
        return freshCached.outcome;
      }
      const outcome = await runToolProbeIrctcSeats(args);
      if (outcome && outcome.result && outcome.result.ok) {
        liveSeatCacheBySig.set(sig, { at: Date.now(), outcome });
      }
      return outcome;
    });

  liveSeatProbeChain = nextTask.catch(() => {});
  return nextTask;
}

function renderInlineCardLiveSeats(statusHost, probeResult, trainMeta, onSelectClassChip) {
  if (!statusHost) return;
  statusHost.replaceChildren();
  statusHost.classList.remove('hidden');

  if (!probeResult || !probeResult.ok || !Array.isArray(probeResult.results) || probeResult.results.length === 0) {
    const errEl = document.createElement('div');
    errEl.className = 'train-class-note';
    errEl.style.color = '#fca5a5';
    errEl.textContent = `⚠️ ${(probeResult && probeResult.error) || 'Live IRCTC seat status unavailable right now.'}`;
    statusHost.appendChild(errEl);
    return;
  }

  if (typeof window.VandeRenderFormLiveSeats === 'function') {
    window.VandeRenderFormLiveSeats(probeResult.trainNumber, probeResult.results);
  }

  const head = document.createElement('div');
  head.className = 'train-class-picker-head';
  head.textContent = `💺 Live IRCTC Status · ${probeResult.fromStation} → ${probeResult.toStation} (${probeResult.travelDate} · ${probeResult.quota || 'GENERAL'})`;
  statusHost.appendChild(head);

  const row = document.createElement('div');
  row.className = 'train-class-chips';
  for (const item of probeResult.results) {
    const chip = document.createElement('button');
    chip.type = 'button';
    const up = String(item.status || '').toUpperCase();
    const isAvl = /AVAILABLE|CURR_AVBL|AVBL|AVL/.test(up) && !/NOT\s*AVAILABLE/.test(up);
    const isRac = /\bRAC\b/.test(up);
    chip.className = `train-class-chip ${sessionRequestedClass === item.travelClass ? 'active' : ''}`.trim();
    if (isAvl) chip.style.borderColor = 'rgba(74, 222, 128, 0.75)';
    else if (isRac) chip.style.borderColor = 'rgba(251, 191, 36, 0.75)';
    chip.textContent = `${item.travelClass}: ${item.status}${item.fare ? ` · ${item.fare}` : ''}`;
    chip.addEventListener('click', () => {
      if (typeof onSelectClassChip === 'function') onSelectClassChip(item.travelClass, item);
    });
    row.appendChild(chip);
  }
  statusHost.appendChild(row);
}

async function autoAnnounceLiveSeatsForSelection({
  trainMeta,
  fromStation,
  toStation,
  travelDate,
  quota,
  selectedClass,
  cardStatusHost = null,
  announceInChat = true
}) {
  if (!trainMeta || !trainMeta.trainNumber) return null;
  if (typeof currentArmed !== 'undefined' && currentArmed) return null;

  const clock = getIstClockContext();
  const effectiveDate = travelDate || isoToDdMmYyyy(clock.tomorrowIso);
  const effectiveQuota = String(quota || readFormAsPlan().quota || 'GENERAL').toUpperCase();
  const classesToProbe = buildOrderedClassesForLiveProbe(selectedClass, trainMeta, effectiveQuota);

  if (cardStatusHost) {
    cardStatusHost.classList.remove('hidden');
    cardStatusHost.innerHTML = `<div class="train-class-note">🔎 Checking live IRCTC seats &amp; fare for #${trainMeta.trainNumber} (${selectedClass || classesToProbe[0]})...</div>`;
  }

  const outcome = await requestSerializedIrctcSeatProbe({
    trainNumber: trainMeta.trainNumber,
    fromStation,
    toStation,
    travelDate: effectiveDate,
    quota: effectiveQuota,
    classesToProbe
  });
  const res = (outcome && outcome.result) || { ok: false, error: 'Probe failed.' };

  if (cardStatusHost) {
    renderInlineCardLiveSeats(cardStatusHost, res, trainMeta, (pickedCls) => {
      lockExplicitTravelClass(pickedCls, { silentToast: false, trainLabel: `#${trainMeta.trainNumber}` });
    });
  } else if (res.ok && typeof window.VandeRenderFormLiveSeats === 'function') {
    window.VandeRenderFormLiveSeats(res.trainNumber, res.results);
  }

  if (announceInChat) {
    if (res.ok && Array.isArray(res.results) && res.results.length > 0) {
      const primaryHit =
        res.results.find((r) => r.travelClass === selectedClass) || res.results[0];
      const others = res.results
        .filter((r) => r !== primaryHit)
        .map((r) => `**${r.travelClass}**: \`${r.status}\`${r.fare ? ` (${r.fare})` : ''}`)
        .join(' · ');
      const md = `💺 **Live IRCTC Seat Status — #${res.trainNumber}${trainMeta.trainName ? ` ${trainMeta.trainName}` : ''}** (${res.fromStation} → ${res.toStation} on **${res.travelDate}**, ${effectiveQuota}):\n- Selected **${primaryHit.travelClass}**: **\`${primaryHit.status}\`**${primaryHit.fare ? ` · **${primaryHit.fare}**` : ''}${others ? `\n- Other classes: ${others}` : ''}`;
      addChatBubble('bot', md, { toolTraces: outcome && outcome.trace ? [outcome.trace] : [] });
    } else if (res.error) {
      addChatBubble(
        'bot',
        `⚠️ Could not read live IRCTC seats for **#${trainMeta.trainNumber}**: ${res.error}`,
        { toolTraces: outcome && outcome.trace ? [outcome.trace] : [] }
      );
    }
  }
  return res;
}

// --- Time, Day-Shift & Schedule Normalization Helpers ---
function minutesToHHMM(mins) {
  if (typeof mins !== 'number' || Number.isNaN(mins) || mins < 0) return '';
  const wrapped = Math.floor(mins) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function hhmmToMinutes(str) {
  const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return 9999;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh > 23 || mm > 59) return 9999;
  return hh * 60 + mm;
}

function parseDurationMinutes(minsOrStr) {
  if (typeof minsOrStr === 'number' && minsOrStr > 0) return Math.round(minsOrStr);
  if (typeof minsOrStr === 'string' && minsOrStr.trim()) {
    const hm = minsOrStr.match(/(\d+)\s*h\s*(\d+)?\s*m?/i);
    if (hm) return parseInt(hm[1], 10) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0);
    const colon = minsOrStr.match(/^(\d{1,2}):(\d{2})/);
    if (colon) return parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10);
    const num = parseInt(minsOrStr, 10);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  return 0;
}

function formatDuration(minsOrStr) {
  const mins = parseDurationMinutes(minsOrStr);
  if (mins > 0) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  return typeof minsOrStr === 'string' ? minsOrStr.trim() : '';
}

function extractTimeValue(val) {
  if (typeof val === 'number' && val >= 0) {
    return { hhmm: minutesToHHMM(val), mins: Math.floor(val) % 1440 };
  }
  if (typeof val === 'string' && val.trim()) {
    const s = val.trim();
    if (/^(src|dst|source|dest|na|n\/a|--|-)$/i.test(s)) return { hhmm: '', mins: 9999 };
    const isoTime = s.match(/T(\d{2}:\d{2})/);
    const hm = s.match(/(\d{1,2}):(\d{2})/);
    const hhmm = isoTime
      ? isoTime[1]
      : hm
      ? `${String(parseInt(hm[1], 10)).padStart(2, '0')}:${hm[2]}`
      : '';
    const mins = hhmmToMinutes(hhmm);
    if (mins < 9999) return { hhmm, mins };
  }
  return { hhmm: '', mins: 9999 };
}

function extractBoardingDayNumber(fromSched, rawItem) {
  const keys = ['day', 'dayNumber', 'dayCount', 'day_number', 'departureDay', 'fromDay', 'boardingDay'];
  for (const obj of [fromSched, rawItem]) {
    if (!obj || typeof obj !== 'object') continue;
    for (const k of keys) {
      const n = Number(obj[k]);
      if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
    }
  }
  return 1;
}

function extractTrainArrayFromPayload(payload) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  if (Array.isArray(inner)) return inner;
  if (!inner || typeof inner !== 'object') return [];

  const knownArrays = [
    inner.trains,
    inner.directTrains,
    inner.trainsBetween,
    inner.results,
    inner.items,
    inner.list
  ];
  const matched = knownArrays.find((arr) => Array.isArray(arr));
  if (matched) return matched;

  const fallbackArr = Object.values(inner).find(
    (v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object'
  );
  return fallbackArr || [];
}

function normalizeRailRadarTrain(rawItem, fallbackFrom, fallbackTo) {
  if (!rawItem || typeof rawItem !== 'object') return null;

  const nestedTrain = rawItem.train && typeof rawItem.train === 'object' ? rawItem.train : {};
  const item = { ...rawItem, ...nestedTrain };

  const trainNumber = String(
    item.trainNumber ||
      item.train_number ||
      item.number ||
      item.trainNo ||
      item.train_no ||
      rawItem.trainNumber ||
      rawItem.number ||
      ''
  ).trim();
  if (!trainNumber) return null;

  const trainName = String(
    item.trainName || item.train_name || item.name || rawItem.trainName || rawItem.name || 'Express'
  )
    .trim()
    .toUpperCase();

  const fromSched =
    rawItem.fromStationSchedule ||
    rawItem.from_station_schedule ||
    (typeof rawItem.fromStation === 'object' ? rawItem.fromStation : null) ||
    (typeof rawItem.from === 'object' ? rawItem.from : null) ||
    (typeof rawItem.source === 'object' ? rawItem.source : null) ||
    (typeof rawItem.boarding === 'object' ? rawItem.boarding : null) ||
    {};

  const toSched =
    rawItem.toStationSchedule ||
    rawItem.to_station_schedule ||
    (typeof rawItem.toStation === 'object' ? rawItem.toStation : null) ||
    (typeof rawItem.to === 'object' ? rawItem.to : null) ||
    (typeof rawItem.destination === 'object' ? rawItem.destination : null) ||
    (typeof rawItem.alighting === 'object' ? rawItem.alighting : null) ||
    {};

  const fromCode = normalizeStationCodeCanonical(
    fromSched.stationCode ||
      fromSched.station_code ||
      fromSched.code ||
      rawItem.fromStationCode ||
      rawItem.from_station_code ||
      rawItem.boardingStationCode ||
      rawItem.sourceCode ||
      (typeof rawItem.fromStation === 'string' ? rawItem.fromStation : '') ||
      (typeof rawItem.from === 'string' ? rawItem.from : '') ||
      fallbackFrom
  );

  const toCode = normalizeStationCodeCanonical(
    toSched.stationCode ||
      toSched.station_code ||
      toSched.code ||
      rawItem.toStationCode ||
      rawItem.to_station_code ||
      rawItem.alightingStationCode ||
      rawItem.destinationCode ||
      (typeof rawItem.toStation === 'string' ? rawItem.toStation : '') ||
      (typeof rawItem.to === 'string' ? rawItem.to : '') ||
      fallbackTo
  );

  const depCandidates = [
    fromSched.departureMinutes,
    fromSched.departure_minutes,
    fromSched.departureTime,
    fromSched.departure_time,
    fromSched.scheduledDeparture,
    fromSched.departure,
    fromSched.depTime,
    fromSched.std,
    rawItem.departureMinutes,
    rawItem.departure_minutes,
    rawItem.departureTime,
    rawItem.departure_time,
    rawItem.fromDepartureTime,
    rawItem.departure,
    rawItem.depTime,
    rawItem.std
  ];
  let dep = { hhmm: '', mins: 9999 };
  for (const c of depCandidates) {
    const parsed = extractTimeValue(c);
    if (parsed.mins < 9999) {
      dep = parsed;
      break;
    }
  }

  const arrCandidates = [
    toSched.arrivalMinutes,
    toSched.arrival_minutes,
    toSched.arrivalTime,
    toSched.arrival_time,
    toSched.scheduledArrival,
    toSched.arrival,
    toSched.arrTime,
    toSched.sta,
    rawItem.arrivalMinutes,
    rawItem.arrival_minutes,
    rawItem.arrivalTime,
    rawItem.arrival_time,
    rawItem.toArrivalTime,
    rawItem.arrival,
    rawItem.arrTime,
    rawItem.sta
  ];
  let arr = { hhmm: '', mins: 9999 };
  for (const c of arrCandidates) {
    const parsed = extractTimeValue(c);
    if (parsed.mins < 9999) {
      arr = parsed;
      break;
    }
  }

  const rawDuration =
    rawItem.travelTimeMinutes ||
    rawItem.durationMinutes ||
    rawItem.travel_time_minutes ||
    rawItem.duration ||
    rawItem.travelTime ||
    item.durationMinutes ||
    '';

  const durationMins = parseDurationMinutes(rawDuration);
  const duration = formatDuration(rawDuration);
  const boardingDayNumber = extractBoardingDayNumber(fromSched, rawItem);

  const rawCategory = String(
    item.category || item.trainCategory || item.type || item.trainType || rawItem.category || ''
  ).trim();

  const isSpecial =
    /^0/.test(trainNumber) ||
    /\b(special|spl|festival|suvidha|clone|holiday)\b/i.test(`${rawCategory} ${trainName}`);

  let classes = [];
  const rawClasses =
    rawItem.classes ||
    rawItem.availableClasses ||
    rawItem.coachClasses ||
    item.classes ||
    item.availableClasses;
  if (Array.isArray(rawClasses)) {
    classes = rawClasses
      .map((c) => (typeof c === 'string' ? c : c && (c.code || c.classCode || c.name)))
      .filter(Boolean)
      .map((c) => String(c).trim().toUpperCase())
      .filter((c) => VALID_CLASSES.has(c));
  }

  return {
    trainNumber,
    trainName,
    fromStation: fromCode || fallbackFrom,
    toStation: toCode || fallbackTo,
    depTime: dep.hhmm || '--:--',
    depMins: dep.mins,
    arrTime: arr.hhmm || '--:--',
    duration,
    durationMins,
    boardingDayNumber,
    category: rawCategory,
    isSpecial,
    classes
  };
}

function mergeTrainsAcrossCityStops(rawTrains) {
  const byTrain = new Map();

  for (const tr of rawTrains) {
    const key = tr.trainNumber;
    const variant = {
      fromStation: tr.fromStation,
      toStation: tr.toStation,
      depTime: tr.depTime,
      depMins: tr.depMins,
      arrTime: tr.arrTime,
      duration: tr.duration,
      durationMins: tr.durationMins,
      boardingDayNumber: tr.boardingDayNumber || 1
    };

    if (!byTrain.has(key)) {
      byTrain.set(key, {
        trainNumber: tr.trainNumber,
        trainName: tr.trainName,
        category: tr.category,
        isSpecial: tr.isSpecial,
        classes: [...(tr.classes || [])],
        variants: [variant]
      });
    } else {
      const existing = byTrain.get(key);
      for (const c of tr.classes || []) {
        if (!existing.classes.includes(c)) existing.classes.push(c);
      }
      const dup = existing.variants.some(
        (v) => v.fromStation === variant.fromStation && v.toStation === variant.toStation
      );
      if (!dup) existing.variants.push(variant);
    }
  }

  const merged = [];
  for (const entry of byTrain.values()) {
    entry.variants.sort((a, b) => {
      if (b.durationMins !== a.durationMins) return b.durationMins - a.durationMins;
      if (a.depMins !== b.depMins) return a.depMins - b.depMins;
      return a.toStation.localeCompare(b.toStation);
    });
    const primary = entry.variants[0];
    merged.push({
      ...entry,
      fromStation: primary.fromStation,
      toStation: primary.toStation,
      depTime: primary.depTime,
      depMins: primary.depMins,
      arrTime: primary.arrTime,
      duration: primary.duration,
      durationMins: primary.durationMins,
      boardingDayNumber: primary.boardingDayNumber || 1
    });
  }

  merged.sort((a, b) => {
    if (a.depMins !== b.depMins) return a.depMins - b.depMins;
    return a.trainNumber.localeCompare(b.trainNumber);
  });

  return merged;
}

// --- Silent Local Browser Cache ---
function readCache(storageKey, cacheKey, ttlMs) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const entry = map && map[cacheKey];
    if (!entry || Date.now() - entry.savedAt > ttlMs) return null;
    return entry.value;
  } catch (_) {
    return null;
  }
}

function writeCache(storageKey, cacheKey, value, maxEntries = 40) {
  try {
    const raw = localStorage.getItem(storageKey);
    const map = raw ? JSON.parse(raw) : {};
    map[cacheKey] = { savedAt: Date.now(), value };
    const keys = Object.keys(map);
    if (keys.length > maxEntries) {
      keys.sort((a, b) => (map[a].savedAt || 0) - (map[b].savedAt || 0));
      for (const oldKey of keys.slice(0, keys.length - maxEntries)) delete map[oldKey];
    }
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch (_) {}
}

const pendingTrainScoutResolvers = new Map();
const inFlightTrainSearchPromises = new Map();

const IRCTC_SCRAPED_STATION_NAME_TO_CODE = {
  'C SHIVAJI MAH T': 'CSMT',
  'C SHIVAJI TERM': 'CSMT',
  'CHHATRAPATI SHIVAJI MAHARAJ TERMINUS': 'CSMT',
  'MUMBAI CSMT': 'CSMT',
  'MUMBAI CST': 'CSMT',
  'MUMBAI CENTRAL': 'MMCT',
  'BANDRA TERMINUS': 'BDTS',
  'MUMBAI BANDRA TERMINUS': 'BDTS',
  'LOKMANYA TILAK': 'LTT',
  'LOKMANYA TILAK T': 'LTT',
  'LOKMANYA TILAK TERM': 'LTT',
  'MUMBAI DADAR CENTRAL': 'DR',
  'DADAR CENTRAL': 'DR',
  'MUMBAI DADAR WEST': 'DDR',
  'DADAR WESTERN': 'DDR',
  'BORIVALI': 'BVI',
  'ANDHERI': 'ADH',
  'THANE': 'TNA',
  'KALYAN': 'KYN',
  'KALYAN JN': 'KYN',
  'PANVEL': 'PNVL',
  'VASAI ROAD': 'BSR',
  'VIRAR': 'VR',
  'NEW DELHI': 'NDLS',
  'H NIZAMUDDIN': 'NZM',
  'HAZRAT NIZAMUDDIN': 'NZM',
  'ANAND VIHAR': 'ANVT',
  'ANAND VIHAR TRM': 'ANVT',
  'ANAND VIHAR TERMINAL': 'ANVT',
  'DELHI S ROHILLA': 'DEE',
  'SARAI ROHILLA': 'DEE',
  'OLD DELHI': 'DLI',
  'DELHI JN': 'DLI',
  'DELHI': 'DLI',
  'DELHI CANTT': 'DEC',
  'GHAZIABAD': 'GZB',
  'FARIDABAD': 'FDB',
  'GURGAON': 'GGN',
  'HOWRAH': 'HWH',
  'HOWRAH JN': 'HWH',
  'SEALDAH': 'SDAH',
  'KOLKATA': 'KOAA',
  'SHALIMAR': 'SHM',
  'SANTRAGACHI': 'SRC',
  'SANTRAGACHI JN': 'SRC',
  'KSR BENGALURU': 'SBC',
  'BENGALURU CITY': 'SBC',
  'YESVANTPUR': 'YPR',
  'YESVANTPUR JN': 'YPR',
  'SMVT BENGALURU': 'SMVB',
  'SIR M VISVESVARAYA': 'SMVB',
  'KRISHNARAJAPURAM': 'KJM',
  'MGR CHENNAI CTL': 'MAS',
  'MGR CHENNAI CENTRAL': 'MAS',
  'CHENNAI CENTRAL': 'MAS',
  'CHENNAI EGMORE': 'MS',
  'TAMBARAM': 'TBM',
  'SECUNDERABAD': 'SC',
  'SECUNDERABAD JN': 'SC',
  'HYDERABAD DECAN': 'HYB',
  'HYDERABAD': 'HYB',
  'KACHEGUDA': 'KCG',
  'KACHIGUDA': 'KCG',
  'JAIPUR': 'JP',
  'JAIPUR JN': 'JP',
  'DURGAPURA': 'DPA',
  'GANDHINAGAR JPR': 'GADJ',
  'PUNE': 'PUNE',
  'PUNE JN': 'PUNE',
  'SHIVAJINAGAR': 'SVJR',
  'AHMEDABAD': 'ADI',
  'AHMEDABAD JN': 'ADI',
  'SABARMATI': 'SBIB',
  'SABARMATI BG': 'SBIB',
  'SABARMATI JN': 'SBIB',
  'SURAT': 'ST',
  'UDHNA': 'UDN',
  'UDHNA JN': 'UDN',
  'VADODARA': 'BRC',
  'VADODARA JN': 'BRC',
  'KOTA': 'KOTA',
  'KOTA JN': 'KOTA',
  'RATLAM': 'RTM',
  'RATLAM JN': 'RTM',
  'INDORE': 'INDB',
  'INDORE JN': 'INDB',
  'INDORE JN BG': 'INDB',
  'UJJAIN': 'UJN',
  'UJJAIN JN': 'UJN',
  'BHOPAL': 'BPL',
  'BHOPAL JN': 'BPL',
  'RANI KAMALAPATI': 'RKMP',
  'HABIBGANJ': 'RKMP',
  'VIRANGANA LAKSHMIBAI': 'VGLJ',
  'V GLJ': 'VGLJ',
  'JHANSI': 'VGLJ',
  'AGRA CANTT': 'AGC',
  'AGRA FORT': 'AF',
  'MATHURA': 'MTJ',
  'MATHURA JN': 'MTJ',
  'GWALIOR': 'GWL',
  'GWALIOR JN': 'GWL',
  'DHAULPUR': 'DHO',
  'DHOLPUR': 'DHO',
  'PT DEEN DAYAL UPADHYAYA': 'DDU',
  'DD UPADHYAYA JN': 'DDU',
  'BANARAS': 'BSBS',
  'VARANASI': 'BSB',
  'VARANASI JN': 'BSB',
  'PRAYAGRAJ': 'PRYJ',
  'PRAYAGRAJ JN': 'PRYJ',
  'PRAYAGRAJ CHHEOKI': 'PCOI',
  'SUBEDARGANJ': 'SFG',
  'LUCKNOW NR': 'LKO',
  'LUCKNOW': 'LKO',
  'LUCKNOW JN': 'LJN',
  'LUCKNOW NE': 'LJN',
  'GOMTI NAGAR': 'GTNR',
  'KANPUR CENTRAL': 'CNB',
  'PATNA': 'PNBE',
  'PATNA JN': 'PNBE',
  'RAJENDRA NAGAR T': 'RJPB',
  'DANAPUR': 'DNR',
  'PATLIPUTRA': 'PPTA',
  'AMRITSAR': 'ASR',
  'AMRITSAR JN': 'ASR',
  'CHANDIGARH': 'CDG',
  'AMBALA CANTT': 'UMB',
  'LUDHIANA': 'LDH',
  'LUDHIANA JN': 'LDH',
  'JAMMU TAWI': 'JAT',
  'SMVD KATRA': 'SVDK',
  'SH MATA V DEVI KATRA': 'SVDK',
  'HARIDWAR': 'HW',
  'HARIDWAR JN': 'HW',
  'DEHRADUN': 'DDN',
  'MADGAON': 'MAO',
  'THIVIM': 'THVM',
  'KARMALI': 'KRMI',
  'NAGPUR': 'NGP',
  'NAGPUR JN': 'NGP'
};

const WESTERN_MUMBAI_CORRIDOR_CODES = new Set([
  'MMCT', 'BDTS', 'DDR', 'BVI', 'ADH', 'BSR', 'VAPI', 'BL', 'NVS', 'ST', 'UDN', 'AKV', 'BH',
  'BRC', 'ANND', 'ND', 'ADI', 'SBIB', 'GNC', 'MSH', 'PNU', 'ABR', 'FA', 'MJ', 'PMY', 'JU',
  'JSM', 'BME', 'BKN', 'SGNR', 'HMH', 'AII', 'KSG', 'FL', 'JP', 'GADJ', 'DPA', 'AWR', 'RE',
  'SIKR', 'JJN', 'CUR', 'UDZ', 'COR', 'BHL', 'SWM', 'GGC', 'BTE', 'MTJ', 'KOTA', 'BUDI',
  'RTM', 'NAD', 'DWX', 'UJN', 'INDB', 'NMH', 'MDS', 'NDLS', 'NZM', 'DEE', 'DLI', 'ANVT',
  'DEC', 'UMB', 'CDG', 'KLK', 'LDH', 'JUC', 'JRC', 'PGW', 'BEAS', 'ASR', 'PTKC', 'PTK',
  'JAT', 'UHP', 'SVDK', 'HW', 'DDN', 'RK', 'RJT', 'JAM', 'DWK', 'OKHA', 'BVC', 'JND', 'VRL',
  'GIM', 'BHUJ'
]);

function getCachedTrainHaltsSchedule(trainNo) {
  const clean = String(trainNo || '').trim();
  if (!clean) return null;
  if (agentTrainScheduleCache.has(clean)) {
    return agentTrainScheduleCache.get(clean);
  }
  const persisted = readCache(TRAIN_HALTS_CACHE_STORAGE, clean, TRAIN_HALTS_CACHE_TTL_MS);
  if (persisted && Array.isArray(persisted.stops) && persisted.stops.length > 0) {
    agentTrainScheduleCache.set(clean, persisted);
    return persisted;
  }
  return null;
}

function enrichSingleTrainWithCityHalts(tr, fromCodes, toCodes) {
  if (!tr || !tr.trainNumber) return tr;
  const fromSet = new Set(sanitizeCodeList(fromCodes, tr.fromStation));
  const toSet = new Set(sanitizeCodeList(toCodes, tr.toStation));
  if (fromSet.size <= 1 && toSet.size <= 1) return tr;

  const existingVariants =
    Array.isArray(tr.variants) && tr.variants.length > 0
      ? tr.variants.map((v) => ({ ...v }))
      : [
          {
            fromStation: tr.fromStation,
            toStation: tr.toStation,
            depTime: tr.depTime || '--:--',
            depMins: typeof tr.depMins === 'number' ? tr.depMins : hhmmToMinutes(tr.depTime || ''),
            arrTime: tr.arrTime || '--:--',
            duration: tr.duration || '',
            durationMins: tr.durationMins || 0,
            boardingDayNumber: tr.boardingDayNumber || 1
          }
        ];

  const addVariantIfMissing = (vObj) => {
    if (!vObj || !vObj.fromStation || !vObj.toStation || vObj.fromStation === vObj.toStation) return;
    const exists = existingVariants.some(
      (x) => x.fromStation === vObj.fromStation && x.toStation === vObj.toStation
    );
    if (!exists) existingVariants.push(vObj);
  };

  const baseVar = existingVariants[0];

  // 1. Exact cached halt-by-halt schedule (gives exact boarding/alighting times & day numbers for every Mumbai/Delhi stop!)
  const sched = getCachedTrainHaltsSchedule(tr.trainNumber);
  if (sched && Array.isArray(sched.stops) && sched.stops.length >= 2) {
    const matchedFromStops = sched.stops
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => fromSet.has(s.code));
    const matchedToStops = sched.stops
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => toSet.has(s.code));

    const effectiveFromStops =
      matchedFromStops.length > 0
        ? matchedFromStops
        : [{ s: { code: baseVar.fromStation, dep: baseVar.depTime, day: baseVar.boardingDayNumber || 1 }, idx: -1 }];
    const effectiveToStops =
      matchedToStops.length > 0
        ? matchedToStops
        : [{ s: { code: baseVar.toStation, arr: baseVar.arrTime, day: 1 }, idx: 99999 }];

    for (const fEntry of effectiveFromStops) {
      for (const tEntry of effectiveToStops) {
        if (fEntry.idx !== -1 && tEntry.idx !== 99999 && fEntry.idx >= tEntry.idx) continue;
        if (fEntry.s.code === tEntry.s.code) continue;
        const depTime = fEntry.s.dep && fEntry.s.dep !== '--:--' ? fEntry.s.dep : baseVar.depTime;
        const arrTime = tEntry.s.arr && tEntry.s.arr !== '--:--' ? tEntry.s.arr : baseVar.arrTime;
        addVariantIfMissing({
          fromStation: fEntry.s.code,
          toStation: tEntry.s.code,
          depTime,
          depMins: hhmmToMinutes(depTime),
          arrTime,
          duration: baseVar.duration || '',
          durationMins: baseVar.durationMins || 0,
          boardingDayNumber: fEntry.s.day || baseVar.boardingDayNumber || 1
        });
      }
    }
    return { ...tr, variants: existingVariants, hasFullCityHalts: true };
  }

  // 2. Built-in verified city halts map (0 API calls for major Mumbai & Delhi trains)
  const knownHalts = KNOWN_CITY_HALTS_BY_TRAIN[String(tr.trainNumber).trim()];
  if (Array.isArray(knownHalts) && knownHalts.length > 0) {
    const knownFromCodes = knownHalts.filter((c) => fromSet.has(c));
    const knownToCodes = knownHalts.filter((c) => toSet.has(c));
    const fList = knownFromCodes.length > 0 ? knownFromCodes : [baseVar.fromStation];
    const tList = knownToCodes.length > 0 ? knownToCodes : [baseVar.toStation];

    for (const fc of fList) {
      for (const tc of tList) {
        if (fc === tc) continue;
        const fPos = knownHalts.indexOf(fc);
        const tPos = knownHalts.indexOf(tc);
        if (fPos !== -1 && tPos !== -1 && fPos >= tPos) continue;
        addVariantIfMissing({
          fromStation: fc,
          toStation: tc,
          depTime: baseVar.depTime,
          depMins: baseVar.depMins,
          arrTime: baseVar.arrTime,
          duration: baseVar.duration || '',
          durationMins: baseVar.durationMins || 0,
          boardingDayNumber: baseVar.boardingDayNumber || 1
        });
      }
    }
    return { ...tr, variants: existingVariants, hasFullCityHalts: true };
  }

  return { ...tr, variants: existingVariants, hasFullCityHalts: false };
}

function enrichMergedTrainsWithCityHalts(trains, fromCodes, toCodes) {
  if (!Array.isArray(trains) || trains.length === 0) return [];
  return trains.map((t) => enrichSingleTrainWithCityHalts(t, fromCodes, toCodes));
}

function resolveIrctcScrapedStationCode(scrapedName, candidateCodes, fallbackCode, otherCorridorCodes = []) {
  const rawInput = String(scrapedName || '').toUpperCase();
  const parenCodeMatch = rawInput.match(/\(([A-Z]{2,5})\)/);
  if (parenCodeMatch && ALL_KNOWN_STATION_CODES.has(parenCodeMatch[1])) {
    return parenCodeMatch[1];
  }

  const raw = rawInput
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:MON|MONDAY|TUE|TUESDAY|WED|WEDNESDAY|THU|THURSDAY|FRI|FRIDAY|SAT|SATURDAY|SUN|SUNDAY)\b/g, ' ')
    .replace(/\b(?:JAN|JANUARY|FEB|FEBRUARY|MAR|MARCH|APR|APRIL|MAY|JUN|JUNE|JUL|JULY|AUG|AUGUST|SEP|SEPT|SEPTEMBER|OCT|OCTOBER|NOV|NOVEMBER|DEC|DECEMBER)\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^A-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (raw) {
    if (IRCTC_SCRAPED_STATION_NAME_TO_CODE[raw]) {
      return IRCTC_SCRAPED_STATION_NAME_TO_CODE[raw];
    }
    const stripped = raw
      .replace(/\b(?:JUNCTION|JN|TERMINUS|TERMINAL|TRM|TERM|CANTONMENT|CANTT|CANT|CENTRAL|CTL)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped === 'DADAR' || raw === 'DADAR') {
      const isWest = (otherCorridorCodes || []).some((c) => WESTERN_MUMBAI_CORRIDOR_CODES.has(c));
      if (isWest && candidateCodes.includes('DDR')) return 'DDR';
      if (candidateCodes.includes('DR')) return 'DR';
      return isWest ? 'DDR' : 'DR';
    }
    if (IRCTC_SCRAPED_STATION_NAME_TO_CODE[stripped]) {
      return IRCTC_SCRAPED_STATION_NAME_TO_CODE[stripped];
    }
    for (const [k, code] of Object.entries(IRCTC_SCRAPED_STATION_NAME_TO_CODE)) {
      if (k.length >= 5 && (raw.startsWith(k) || stripped === k)) {
        return code;
      }
    }
    const parsed = resolveStationPhraseToCodes(stripped || raw, true, false);
    if (parsed && parsed.codes.length > 0) {
      const hitInCandidates = parsed.codes.find((c) => candidateCodes.includes(c));
      if (hitInCandidates) return hitInCandidates;
      if (parsed.codes.length === 1) return parsed.codes[0];
    }
  }

  return fallbackCode || candidateCodes[0] || '';
}

function pickIrctcScoutTerminals(codes, otherSideCodes) {
  if (!Array.isArray(codes) || codes.length === 0) return [];
  if (codes.length === 1) return [codes[0]];

  const ordered = [];
  const prefSet = getActivePreferredTerminalsSet();
  for (const c of codes) {
    if (prefSet.has(c) && !ordered.includes(c)) ordered.push(c);
  }

  const isMumbaiCluster = codes.includes('CSMT') && codes.includes('MMCT');
  if (isMumbaiCluster) {
    const useWesternFirst = (otherSideCodes || []).some((c) => WESTERN_MUMBAI_CORRIDOR_CODES.has(c));
    const primaryPair = useWesternFirst ? ['MMCT', 'CSMT'] : ['CSMT', 'MMCT'];
    for (const c of primaryPair) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered.slice(0, 2);
  }

  const isDelhiCluster = codes.includes('NDLS') && codes.includes('NZM');
  if (isDelhiCluster) {
    for (const c of ['NDLS', 'NZM']) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered.slice(0, 2);
  }

  if (!ordered.includes(codes[0])) ordered.push(codes[0]);
  if (codes[1] && !ordered.includes(codes[1])) ordered.push(codes[1]);
  return ordered.slice(0, 2);
}

function requestSerializedIrctcTrainScout(scoutPayload) {
  const nextTask = liveSeatProbeChain
    .catch(() => {})
    .then(
      () =>
        new Promise((resolve) => {
          const requestId = `ai_scout_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const timer = setTimeout(() => {
            pendingTrainScoutResolvers.delete(requestId);
            resolve({ ok: false, skippedReason: 'TIMEOUT', error: 'IRCTC train search timed out.' });
          }, 33000);
          pendingTrainScoutResolvers.set(requestId, (data) => {
            clearTimeout(timer);
            resolve(data || { ok: false, error: 'Empty IRCTC scout response.' });
          });
          window.postMessage(
            { source: 'VANDE_WEB_31', action: 'SCOUT_IRCTC_TRAINS', requestId, scoutPayload },
            window.location.origin
          );
        })
    );

  liveSeatProbeChain = nextTask.catch(() => {});
  return nextTask;
}

function normalizeIrctcScoutedTrain(rawItem, fromCodes, toCodes, queriedFrom, queriedTo) {
  if (!rawItem || !rawItem.trainNumber) return null;
  const trainNumber = String(rawItem.trainNumber || '').trim();
  if (!trainNumber) return null;

  const trainName = String(rawItem.trainName || 'EXPRESS').trim().toUpperCase();
  const fromStation = resolveIrctcScrapedStationCode(rawItem.fromName, fromCodes, queriedFrom, toCodes);
  const toStation = resolveIrctcScrapedStationCode(rawItem.toName, toCodes, queriedTo, fromCodes);
  const dep = extractTimeValue(rawItem.depTime || '');
  const arr = extractTimeValue(rawItem.arrTime || '');
  const durationMins = parseDurationMinutes(rawItem.duration || '');
  const duration = formatDuration(rawItem.duration || '');
  const existingKnown = knownTrainsByNumber.get(trainNumber);
  const sched = getCachedTrainHaltsSchedule(trainNumber);
  let boardingDayNumber = (existingKnown && existingKnown.boardingDayNumber) || 1;
  if (sched && Array.isArray(sched.stops)) {
    const bStop = sched.stops.find((s) => s.code === (fromStation || queriedFrom));
    if (bStop && bStop.day) boardingDayNumber = bStop.day;
  }
  const isSpecial =
    /^0/.test(trainNumber) || /\b(special|spl|festival|suvidha|clone|holiday)\b/i.test(trainName);
  const classes = Array.isArray(rawItem.classes)
    ? rawItem.classes
        .map((c) => String(c || '').trim().toUpperCase())
        .filter((c, i, arr) => VALID_CLASSES.has(c) && arr.indexOf(c) === i)
    : [];

  return {
    trainNumber,
    trainName,
    fromStation: fromStation || queriedFrom,
    toStation: toStation || queriedTo,
    depTime: dep.hhmm || '--:--',
    depMins: dep.mins,
    arrTime: arr.hhmm || '--:--',
    duration,
    durationMins,
    boardingDayNumber,
    category: '',
    isSpecial,
    classes
  };
}

async function scoutTrainsDirectFromIrctc(fromCodes, toCodes, isoDate) {
  const clock = getIstClockContext();
  const effectiveIso = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : clock.tomorrowIso;
  const travelDate = isoToDdMmYyyy(effectiveIso);
  const currentPlan = typeof readFormAsPlan === 'function' ? readFormAsPlan() : {};
  const quota = String(currentPlan.quota || 'GENERAL').trim().toUpperCase();

  const fromCandidates = pickIrctcScoutTerminals(fromCodes, toCodes);
  const toCandidates = pickIrctcScoutTerminals(toCodes, fromCodes);
  if (fromCandidates.length === 0 || toCandidates.length === 0) {
    return { ok: false, skippedReason: 'MISSING_FIELDS', error: 'Missing station codes.' };
  }

  const attempts = [[fromCandidates[0], toCandidates[0]]];
  if (toCandidates.length > 1 && toCandidates[1] !== toCandidates[0]) {
    attempts.push([fromCandidates[0], toCandidates[1]]);
  } else if (fromCandidates.length > 1 && fromCandidates[1] !== fromCandidates[0]) {
    attempts.push([fromCandidates[1], toCandidates[0]]);
  }

  let lastResp = null;
  for (let i = 0; i < attempts.length; i++) {
    const [src, dst] = attempts[i];
    if (src === dst) continue;
    const resp = await requestSerializedIrctcTrainScout({
      fromStation: src,
      toStation: dst,
      travelDate,
      quota
    });
    lastResp = resp;

    if (resp && resp.ok && Array.isArray(resp.trains) && resp.trains.length > 0) {
      const normalized = resp.trains
        .map((item) => normalizeIrctcScoutedTrain(item, fromCodes, toCodes, src, dst))
        .filter(Boolean);
      const merged = enrichMergedTrainsWithCityHalts(
        mergeTrainsAcrossCityStops(normalized),
        fromCodes,
        toCodes
      );
      return { ok: true, trains: merged, source: 'IRCTC' };
    }

    // Only try secondary city terminal if IRCTC explicitly loaded and reported NO_TRAINS on the primary terminal
    if (!resp || resp.skippedReason !== 'NO_TRAINS') {
      break;
    }
  }

  if (lastResp && lastResp.skippedReason === 'NO_TRAINS') {
    return { ok: true, trains: [], source: 'IRCTC' };
  }
  return lastResp || { ok: false, skippedReason: 'UNAVAILABLE', error: 'IRCTC train search unavailable.' };
}

function buildWeekdayBackupKey(fromCodes, toCodes, isoDate) {
  let wdTag = 'ANY';
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split('-').map(Number);
    wdTag = `WD${new Date(Date.UTC(y, m - 1, d)).getUTCDay()}`;
  }
  return `${[...fromCodes].sort().join(',')}|${[...toCodes].sort().join(',')}|${wdTag}`;
}

async function queryBetweenPair(src, dst, isoDate, byCity, apiKey) {
  let resp;
  if (IS_LOCAL_DEV) {
    const params = new URLSearchParams();
    if (isoDate) params.set('date', isoDate);
    if (byCity) params.set('byCity', 'true');
    const url = `${RAILRADAR_BASE}/trains/between/${encodeURIComponent(src)}/${encodeURIComponent(dst)}?${params.toString()}`;
    resp = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
    });
  } else {
    const params = new URLSearchParams({ src, dst });
    if (isoDate) params.set('date', isoDate);
    if (byCity) params.set('byCity', 'true');
    resp = await fetch(`/api/railradar?${params.toString()}`, {
      method: 'GET',
      headers: { 'x-family-passcode': getFamilyPasscode(), Accept: 'application/json' }
    });
  }

  const remMonth = resp.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) renderRailRadarQuotaBadge(remMonth);

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (!IS_LOCAL_DEV && resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    const errMsg =
      (data && data.error && (data.error.message || data.error.code)) ||
      data.message ||
      `RailRadar HTTP ${resp.status}`;
    const err = new Error(errMsg);
    err.status = resp.status;
    throw err;
  }

  const rawList = extractTrainArrayFromPayload(data);
  return rawList.map((item) => normalizeRailRadarTrain(item, src, dst)).filter(Boolean);
}

async function fetchSortedTrains(fromCodesInput, toCodesInput, isoDate) {
  const rawFrom = sanitizeCodeList(fromCodesInput);
  const rawTo = sanitizeCodeList(toCodesInput);
  if (rawFrom.length === 0 || rawTo.length === 0) {
    return { ok: false, error: 'Missing origin or destination station codes.' };
  }

  const fromCodes = prioritizePrimaryTerminals(rawFrom);
  const toCodes = prioritizePrimaryTerminals(rawTo);
  const cacheKey = `${[...fromCodes].sort().join(',')}|${[...toCodes].sort().join(',')}|${isoDate || 'ANY'}`;
  const weekdayKey = buildWeekdayBackupKey(fromCodes, toCodes, isoDate);

  const cachedExact = readCache(ROUTE_CACHE_STORAGE, cacheKey, ROUTE_CACHE_TTL_MS);
  if (cachedExact) {
    const enrichedCached = enrichMergedTrainsWithCityHalts(cachedExact, fromCodes, toCodes);
    rememberTrainsInLookupMap(enrichedCached);
    renderRailRadarQuotaBadge();
    return {
      ok: true,
      trains: enrichedCached,
      checkedFromCodes: fromCodes,
      checkedToCodes: toCodes,
      cacheKey,
      source: 'CACHE'
    };
  }

  if (inFlightTrainSearchPromises.has(cacheKey)) {
    return inFlightTrainSearchPromises.get(cacheKey);
  }

  const runSearchTask = (async () => {
    let irctcFailureError = '';

    // 1. PRIMARY: Search live IRCTC directly via the linked Chrome extension (0 RailRadar credits!)
    if (canUseIrctcExtensionForSearch()) {
      const irctcRes = await scoutTrainsDirectFromIrctc(fromCodes, toCodes, isoDate);
      if (irctcRes && irctcRes.ok) {
        if (irctcRes.trains.length > 0) {
          writeCache(ROUTE_CACHE_STORAGE, cacheKey, irctcRes.trains);
          writeCache(WEEKDAY_BACKUP_CACHE_STORAGE, weekdayKey, irctcRes.trains);
        }
        rememberTrainsInLookupMap(irctcRes.trains);
        renderRailRadarQuotaBadge();
        return {
          ok: true,
          trains: irctcRes.trains,
          checkedFromCodes: fromCodes,
          checkedToCodes: toCodes,
          cacheKey,
          source: 'IRCTC'
        };
      }
      irctcFailureError = (irctcRes && irctcRes.error) || 'IRCTC background search did not respond.';
    }

    // 2. BACKUP CACHE: Before spending a RailRadar backup credit, check 14-day weekday timetable cache
    const cachedWeekday = readCache(WEEKDAY_BACKUP_CACHE_STORAGE, weekdayKey, WEEKDAY_BACKUP_CACHE_TTL_MS);
    if (cachedWeekday && cachedWeekday.length > 0) {
      const enrichedWd = enrichMergedTrainsWithCityHalts(cachedWeekday, fromCodes, toCodes);
      rememberTrainsInLookupMap(enrichedWd);
      renderRailRadarQuotaBadge();
      return {
        ok: true,
        trains: enrichedWd,
        checkedFromCodes: fromCodes,
        checkedToCodes: toCodes,
        cacheKey,
        source: 'WEEKDAY_BACKUP_CACHE'
      };
    }

    // 3. BACKUP API: Use RailRadar strictly when IRCTC is down (11:45 PM – 12:20 AM IST), timed out, ARMED, or on mobile
    const apiKey = IS_LOCAL_DEV ? getRailRadarKey() : '';
    if (IS_LOCAL_DEV && !apiKey) {
      return {
        ok: false,
        missingKey: !isIrctcExtensionBridgeLinked(),
        error:
          irctcFailureError ||
          (isIrctcInNightMaintenance()
            ? 'IRCTC is in nightly maintenance (11:45 PM – 12:20 AM IST). Add a backup RailRadar key or retry after 12:20 AM.'
            : 'IRCTC extension is busy or disconnected, and no backup RailRadar API key is configured.')
      };
    }
    if (!IS_LOCAL_DEV && !getFamilyPasscode()) {
      showPasscodeGate('Enter your family passcode to search trains.');
      return { ok: false, error: 'Family passcode required.' };
    }

    // Single 1-credit `byCity=true` call + local city-halt enrichment (replaces 16–17 parallel calls!)
    const useByCity = fromCodes.length > 1 || toCodes.length > 1;
    const primaryFrom = pickIrctcScoutTerminals(fromCodes, toCodes)[0] || fromCodes[0];
    const primaryTo = pickIrctcScoutTerminals(toCodes, fromCodes)[0] || toCodes[0];
    const collected = await queryBetweenPair(primaryFrom, primaryTo, isoDate, useByCity, apiKey);
    const mergedTrains = enrichMergedTrainsWithCityHalts(
      mergeTrainsAcrossCityStops(collected),
      fromCodes,
      toCodes
    );

    if (mergedTrains.length > 0) {
      writeCache(ROUTE_CACHE_STORAGE, cacheKey, mergedTrains);
      writeCache(WEEKDAY_BACKUP_CACHE_STORAGE, weekdayKey, mergedTrains);
    }
    rememberTrainsInLookupMap(mergedTrains);

    return {
      ok: true,
      trains: mergedTrains,
      checkedFromCodes: fromCodes,
      checkedToCodes: toCodes,
      cacheKey,
      source: 'RAILRADAR_BACKUP'
    };
  })();

  inFlightTrainSearchPromises.set(cacheKey, runSearchTask);
  try {
    return await runSearchTask;
  } finally {
    inFlightTrainSearchPromises.delete(cacheKey);
  }
}

// --- 1-Stop Connecting Journey Fetcher (/api/connect) ---
async function fetchConnectingJourneys(src, dst, isoDate, hubs = []) {
  if (IS_LOCAL_DEV) {
    return {
      ok: false,
      error: '1-Stop Connecting Journey search runs via your hosted Vercel website (/api/connect).'
    };
  }
  if (!getFamilyPasscode()) {
    showPasscodeGate('Enter your family passcode to search connecting trains.');
    return { ok: false, error: 'Family passcode required.' };
  }
  if (!src || !dst || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate || '')) {
    return { ok: false, error: 'Origin, destination, and journey date are required for connecting trains.' };
  }

  const params = new URLSearchParams({ src, dst, date: isoDate });
  if (Array.isArray(hubs) && hubs.length > 0) {
    params.set('hubs', hubs.slice(0, 3).join(','));
  }

  const resp = await fetch(`/api/connect?${params.toString()}`, {
    method: 'GET',
    headers: {
      'x-family-passcode': getFamilyPasscode(),
      Accept: 'application/json'
    }
  });

  const remMonth = resp.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) renderRailRadarQuotaBadge(remMonth);

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    return {
      ok: false,
      error: (data && data.error && data.error.message) || `Connect HTTP ${resp.status}`
    };
  }

  return {
    ok: true,
    connections: Array.isArray(data.connections) ? data.connections : [],
    hubsChecked: Array.isArray(data.hubsChecked) ? data.hubsChecked : []
  };
}

// --- Deterministic Tool Execution Implementations ---
function parseTrainTimetablePayload(payload) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  if (!inner || typeof inner !== 'object') return { trainName: '', stops: [] };
  const trainObj = inner.train && typeof inner.train === 'object' ? inner.train : inner;
  const trainName = String(
    trainObj.trainName || trainObj.train_name || trainObj.name || inner.trainName || ''
  )
    .trim()
    .toUpperCase();

  const candidates = [
    inner.route,
    inner.stops,
    inner.stations,
    inner.schedule,
    inner.timetable,
    trainObj.route,
    trainObj.stops,
    trainObj.stations,
    trainObj.schedule
  ];
  const rawStops = candidates.find((arr) => Array.isArray(arr) && arr.length > 0) || [];

  const getOrder = (s) => {
    for (const v of [s?.sequence, s?.seq, s?.stopNumber, s?.stop_number, s?.serialNo]) {
      if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) return Number(v);
    }
    return null;
  };

  const ordered = rawStops.slice();
  if (ordered.length > 1 && ordered.every((s) => getOrder(s) !== null)) {
    ordered.sort((a, b) => getOrder(a) - getOrder(b));
  }

  const normalizedStops = ordered
    .map((s, idx) => {
      const code = String(
        s?.stationCode || s?.station_code || s?.code || s?.stnCode || s?.station?.code || ''
      )
        .trim()
        .toUpperCase();
      if (!code) return null;
      const name = String(
        s?.stationName || s?.station_name || s?.name || s?.station?.name || code
      ).trim();

      let dep = '';
      let rawDepMins = null;
      for (const c of [
        s?.departureMinutes,
        s?.departure_minutes,
        s?.scheduledDepartureMinutes,
        s?.departureTime,
        s?.departure_time,
        s?.scheduledDeparture,
        s?.departure,
        s?.depTime
      ]) {
        const parsed = extractTimeValue(c);
        if (parsed.hhmm) {
          dep = parsed.hhmm;
          if (typeof c === 'number' && Number.isFinite(c)) rawDepMins = c;
          break;
        }
      }

      let arr = '';
      for (const c of [
        s?.arrivalMinutes,
        s?.arrival_minutes,
        s?.scheduledArrivalMinutes,
        s?.arrivalTime,
        s?.arrival_time,
        s?.scheduledArrival,
        s?.arrival,
        s?.arrTime
      ]) {
        const parsed = extractTimeValue(c);
        if (parsed.hhmm) {
          arr = parsed.hhmm;
          break;
        }
      }

      let day = extractBoardingDayNumber(s, null);
      if (day === 1 && typeof rawDepMins === 'number' && rawDepMins >= 1440) {
        day = Math.min(6, Math.floor(rawDepMins / 1440) + 1);
      }

      return { seq: idx + 1, code, name, arr: arr || '--:--', dep: dep || '--:--', day };
    })
    .filter(Boolean);

  return { trainName, stops: normalizedStops };
}

async function fetchAndCacheTrainSchedule(trainNo) {
  const persisted = getCachedTrainHaltsSchedule(trainNo);
  if (persisted) {
    return { ok: true, schedule: persisted };
  }
  if (pendingSchedulePromises.has(trainNo)) {
    return pendingSchedulePromises.get(trainNo);
  }

  const task = (async () => {
    try {
      let resp;
      if (IS_LOCAL_DEV) {
        const apiKey = getRailRadarKey();
        if (!apiKey) return { ok: false, error: 'RailRadar API key is not configured locally.' };
        resp = await fetch(`${RAILRADAR_BASE}/trains/${encodeURIComponent(trainNo)}?haltsOnly=true`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
        });
      } else {
        resp = await fetch(`/api/railradar?trainNo=${encodeURIComponent(trainNo)}`, {
          method: 'GET',
          headers: { 'x-family-passcode': getFamilyPasscode(), Accept: 'application/json' }
        });
      }

      const rem = resp.headers.get('X-RateLimit-Remaining-Month');
      if (rem !== null) renderRailRadarQuotaBadge(rem);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          ok: false,
          error: (data && data.error && data.error.message) || `RailRadar HTTP ${resp.status}`
        };
      }
      const schedule = parseTrainTimetablePayload(data);
      if (schedule && schedule.stops.length > 0) {
        agentTrainScheduleCache.set(trainNo, schedule);
        writeCache(TRAIN_HALTS_CACHE_STORAGE, trainNo, schedule, 120);
      }
      return { ok: true, schedule };
    } catch (err) {
      return { ok: false, error: err.message || 'Schedule fetch failed.' };
    } finally {
      pendingSchedulePromises.delete(trainNo);
    }
  })();

  pendingSchedulePromises.set(trainNo, task);
  return task;
}

function warmTrainSchedulesInBackground(promptText) {
  if (isIrctcExtensionBridgeLinked()) return;
  const matches = String(promptText || '').match(/\b\d{5}\b/g);
  if (!matches) return;
  for (const trNo of Array.from(new Set(matches)).slice(0, 1)) {
    fetchAndCacheTrainSchedule(trNo).catch(() => {});
  }
}

async function runToolInspectTrainSchedule(args) {
  const trainNo = String(args.trainNumber || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
  const fromCode = String(args.fromStation || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const toCode = String(args.toStation || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (!/^\d{5}$/.test(trainNo)) {
    return {
      trace: { label: `Route Check: ${trainNo || '?'}`, warn: true },
      result: { ok: false, error: 'Train number must be a 5-digit Indian Railways train number.' }
    };
  }

  const fetched = await fetchAndCacheTrainSchedule(trainNo);
  if (!fetched.ok) {
    return {
      trace: { label: `Route Check: ${trainNo}`, warn: true },
      result: { ok: false, error: fetched.error }
    };
  }

  const schedule = fetched.schedule;
  if (!schedule || schedule.stops.length === 0) {
    return {
      trace: { label: `Route Check: ${trainNo} (no data)`, warn: true },
      result: { ok: false, error: `No halt schedule returned for Train ${trainNo}.` }
    };
  }

  const stops = schedule.stops;
  const originStop = stops[0];
  const finalStop = stops[stops.length - 1];
  let routeCheck = { status: 'TIMETABLE_ONLY', validForBooking: true };
  let isWarn = false;

  if (fromCode || toCode) {
    const fromIdx = fromCode ? stops.findIndex((s) => s.code === fromCode) : 0;
    const toIdx = toCode ? stops.findIndex((s) => s.code === toCode) : -1;

    if (fromCode && fromIdx === -1) {
      isWarn = true;
      routeCheck = {
        status: 'NO_HALT_FROM',
        validForBooking: false,
        message: `Train ${trainNo} (${schedule.trainName}) does NOT halt at ${fromCode}. It runs ${originStop.code} -> ${finalStop.code}.`
      };
    } else if (toCode && toIdx === -1) {
      isWarn = true;
      routeCheck = {
        status: 'NO_HALT_TO',
        validForBooking: false,
        message: `Train ${trainNo} (${schedule.trainName}) halts at ${fromCode} but does NOT halt at ${toCode}. It runs ${originStop.code} -> ${finalStop.code}.`
      };
    } else if (fromCode && toCode && fromIdx >= toIdx) {
      isWarn = true;
      if (fromIdx === toIdx) {
        routeCheck = {
          status: 'SAME_STATION',
          validForBooking: false,
          message: `Origin and destination are both ${fromCode}.`
        };
      } else {
        const revFrom = stops[toIdx];
        const revTo = stops[fromIdx];
        routeCheck = {
          status: 'WRONG_DIRECTION',
          validForBooking: false,
          reversedDirection: true,
          actualDirection: `${toCode} -> ${fromCode}`,
          message: `REVERSED DIRECTION: Train ${trainNo} (${schedule.trainName}) runs ${originStop.code} -> ${finalStop.code}, halting at ${toCode} first (dep ${revFrom.dep}, Day ${revFrom.day}) and reaching ${fromCode} later (arr ${revTo.arr}, Day ${revTo.day}).`
        };
      }
    } else if (fromCode && fromIdx === stops.length - 1) {
      isWarn = true;
      routeCheck = {
        status: 'TERMINATES_AT_FROM',
        validForBooking: false,
        message: `Train ${trainNo} terminates at ${fromCode} and cannot be boarded there.`
      };
    } else {
      const bStop = stops[fromIdx];
      const aStop = toIdx !== -1 ? stops[toIdx] : finalStop;
      routeCheck = {
        status: 'OK',
        validForBooking: true,
        fromStation: bStop.code,
        toStation: aStop.code,
        depTimeAtFrom: bStop.dep,
        boardingDayNumber: bStop.day,
        arrTimeAtTo: aStop.arr,
        arrivalDayNumber: aStop.day,
        message: `Valid route: Train ${trainNo} (${schedule.trainName}) departs ${bStop.code} at ${bStop.dep} (Day ${bStop.day}) and reaches ${aStop.code} at ${aStop.arr} (Day ${aStop.day}).`
      };

      if (bStop.dep && bStop.dep !== '--:--') {
        knownTrainsByNumber.set(trainNo, {
          trainNumber: trainNo,
          trainName: schedule.trainName,
          fromStation: bStop.code,
          toStation: aStop.code,
          depTime: bStop.dep,
          arrTime: aStop.arr,
          boardingDayNumber: bStop.day,
          variants: [
            {
              fromStation: bStop.code,
              toStation: aStop.code,
              depTime: bStop.dep,
              arrTime: aStop.arr,
              boardingDayNumber: bStop.day
            }
          ]
        });
      }
    }
  }

  const cardFrom =
    routeCheck.status === 'OK' && routeCheck.fromStation ? routeCheck.fromStation : originStop.code;
  const cardTo =
    routeCheck.status === 'OK' && routeCheck.toStation ? routeCheck.toStation : finalStop.code;
  const cardDep =
    routeCheck.status === 'OK' && routeCheck.depTimeAtFrom ? routeCheck.depTimeAtFrom : originStop.dep || '--:--';
  const cardArr =
    routeCheck.status === 'OK' && routeCheck.arrTimeAtTo ? routeCheck.arrTimeAtTo : finalStop.arr || '--:--';
  const cardDay =
    routeCheck.status === 'OK' && routeCheck.boardingDayNumber ? routeCheck.boardingDayNumber : originStop.day || 1;

  const builtTrainCard = {
    trainNumber: trainNo,
    trainName: schedule.trainName || 'EXPRESS',
    fromStation: cardFrom,
    toStation: cardTo,
    depTime: cardDep,
    depMins: hhmmToMinutes(cardDep),
    arrTime: cardArr,
    duration: '',
    durationMins: 0,
    boardingDayNumber: cardDay,
    isSpecial: /^0/.test(trainNo),
    classes: [],
    variants: [
      {
        fromStation: cardFrom,
        toStation: cardTo,
        depTime: cardDep,
        depMins: hhmmToMinutes(cardDep),
        arrTime: cardArr,
        duration: '',
        boardingDayNumber: cardDay
      }
    ]
  };
  knownTrainsByNumber.set(trainNo, builtTrainCard);
  turnSearchCache.inspectedTrain = builtTrainCard;

  const routeSuffix = fromCode || toCode ? ` (${fromCode || originStop.code}→${toCode || finalStop.code})` : '';
  return {
    trace: { label: `Route Check: ${trainNo}${routeSuffix}`, warn: isWarn },
    result: {
      ok: true,
      trainNumber: trainNo,
      trainName: schedule.trainName,
      originCode: originStop.code,
      destinationCode: finalStop.code,
      originStation: `${originStop.code} (${originStop.name})`,
      destinationStation: `${finalStop.code} (${finalStop.name})`,
      totalHalts: stops.length,
      routeCheck,
      halts: stops.slice(0, 24)
    }
  };
}

async function runToolSearchDirectTrains(args) {
  const fromCodes = sanitizeCodeList(args.fromStationCodes);
  const toCodes = sanitizeCodeList(args.toStationCodes);
  const rawDate = String(args.travelDate || '').trim();
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : anyDateToIso(rawDate);

  const rr = await fetchSortedTrains(fromCodes, toCodes, isoDate);
  const routeLabel = `${fromCodes[0] || '?'}${fromCodes.length > 1 ? '+' : ''}→${toCodes[0] || '?'}${
    toCodes.length > 1 ? '+' : ''
  }`;

  if (!rr.ok) {
    return {
      trace: { label: `Train Search: ${routeLabel}`, warn: true },
      result: { ok: false, error: rr.error }
    };
  }

  turnSearchCache.directSearch = { rr, fromCodes, toCodes, isoDate };

  return {
    trace: { label: `Train Search: ${routeLabel} (${rr.trains.length})`, warn: rr.trains.length === 0 },
    result: {
      ok: true,
      totalDirectTrains: rr.trains.length,
      checkedFromCodes: rr.checkedFromCodes,
      checkedToCodes: rr.checkedToCodes,
      travelDateIso: isoDate || null,
      trains: summarizeTrainsForContext(rr.trains)
    }
  };
}

function getMatchedProfilesForPassengers(passengersList) {
  if (!window.VandeFamilyMemory || typeof window.VandeFamilyMemory.findProfile !== 'function') return [];
  const list = Array.isArray(passengersList) ? passengersList : [];
  const matched = [];
  const seenIds = new Set();
  for (const p of list) {
    const pName = typeof p === 'string' ? p : p && p.name;
    if (!pName) continue;
    const prof = window.VandeFamilyMemory.findProfile(pName);
    if (prof && !seenIds.has(prof.id)) {
      seenIds.add(prof.id);
      matched.push(prof);
    }
  }
  return matched;
}

function getActivePreferredTerminalsSet(passengersList = null) {
  const psgns = passengersList || (readFormAsPlan().passengers || []);
  const profiles = getMatchedProfilesForPassengers(psgns);
  const codes = new Set();
  for (const prof of profiles) {
    for (const c of prof.preferredTerminals || []) {
      if (c) codes.add(String(c).toUpperCase());
    }
  }
  return codes;
}

function applyAiMemoryUpdates(memoryUpdates) {
  if (!Array.isArray(memoryUpdates) || memoryUpdates.length === 0) return [];
  if (!window.VandeFamilyMemory || typeof window.VandeFamilyMemory.upsertProfile !== 'function') return [];
  const savedSummaries = [];
  for (const item of memoryUpdates) {
    if (!item || typeof item !== 'object') continue;
    const saved = window.VandeFamilyMemory.upsertProfile(item);
    if (saved) {
      const sum = window.VandeFamilyMemory.formatSummary(saved);
      savedSummaries.push(sum ? `${saved.nickname} (${sum})` : saved.nickname);
    }
  }
  return savedSummaries;
}

function runToolSaveFamilyNickname(args) {
  const nickname = String(args.nickname || '').trim().slice(0, 24);
  const existing =
    window.VandeFamilyMemory && typeof window.VandeFamilyMemory.findProfile === 'function'
      ? window.VandeFamilyMemory.findProfile(nickname)
      : familyAliases.find((a) => a.nickname.toLowerCase() === nickname.toLowerCase());
  const masterName = String(args.masterName || (existing && existing.masterName) || '')
    .trim()
    .toUpperCase()
    .slice(0, 80);

  if (!nickname || !masterName) {
    return {
      trace: { label: 'Save Family Profile (missing Master List name)', warn: true },
      result: {
        ok: false,
        error: 'Both nickname and exact IRCTC Master List name are required when creating a new family profile.'
      }
    };
  }

  let saved = null;
  if (window.VandeFamilyMemory && typeof window.VandeFamilyMemory.upsertProfile === 'function') {
    saved = window.VandeFamilyMemory.upsertProfile({ ...args, nickname, masterName });
  } else {
    const idx = familyAliases.findIndex((a) => a.nickname.toLowerCase() === nickname.toLowerCase());
    if (idx !== -1) familyAliases[idx] = { ...familyAliases[idx], nickname, masterName };
    else familyAliases.push({ id: `alias_${Date.now()}`, nickname, masterName });
    if (typeof renderAliasesUI === 'function') renderAliasesUI();
    if (typeof sendToExtension === 'function') {
      sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
    }
    saved = { nickname, masterName };
  }

  const traitSummary =
    saved && window.VandeFamilyMemory && typeof window.VandeFamilyMemory.formatSummary === 'function'
      ? window.VandeFamilyMemory.formatSummary(saved)
      : '';

  return {
    trace: {
      label: `Saved Memory: ${nickname} → ${masterName}${traitSummary ? ` (${traitSummary})` : ''}`,
      warn: false
    },
    result: { ok: true, profile: saved, traitSummary, totalProfiles: familyAliases.length }
  };
}

const pendingSeatProbeResolvers = new Map();

window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
  if (event.data.type === 'STATE_SYNC') {
    renderRailRadarQuotaBadge();
    return;
  }
  if (event.data.type === 'SCOUT_IRCTC_TRAINS_RESULT') {
    const reqId = String(event.data.requestId || '');
    const scoutResolver = pendingTrainScoutResolvers.get(reqId);
    if (scoutResolver) {
      pendingTrainScoutResolvers.delete(reqId);
      scoutResolver(event.data.payload || { ok: false, error: 'Empty scout response.' });
    }
    return;
  }
  if (event.data.type !== 'PROBE_IRCTC_SEATS_RESULT') return;
  const reqId = String(event.data.requestId || '');
  const resolver = pendingSeatProbeResolvers.get(reqId);
  if (resolver) {
    pendingSeatProbeResolvers.delete(reqId);
    resolver(event.data.payload || { ok: false, error: 'Empty probe response.' });
  }
});

async function runToolProbeIrctcSeats(args) {
  const plan = typeof readFormAsPlan === 'function' ? readFormAsPlan() : {};
  const clock = getIstClockContext();
  const trainNumber = String((args && args.trainNumber) || plan.trainNumber || '').trim();
  if (!/^\d{5}$/.test(trainNumber)) {
    return {
      trace: { label: 'Live Seat Probe (missing train #)', warn: true },
      result: { ok: false, error: 'Provide a valid 5-digit train number to probe live IRCTC seats.' }
    };
  }

  // Resolve origin/destination locally first (known IRCTC trains, cached halts, popular directory, explicit args, or matching form)
  let fromStation = String((args && args.fromStation) || '').trim().toUpperCase();
  let toStation = String((args && args.toStation) || '').trim().toUpperCase();
  let trainMeta =
    knownTrainsByNumber.get(trainNumber) ||
    (typeof window.VandeLookupKnownTrain === 'function' ? window.VandeLookupKnownTrain(trainNumber, fromStation, toStation) : null);

  if ((!fromStation || !toStation) && trainMeta && trainMeta.fromStation && trainMeta.toStation) {
    fromStation = fromStation || trainMeta.fromStation;
    toStation = toStation || trainMeta.toStation;
  }
  if (
    (!fromStation || !toStation) &&
    plan.fromStation &&
    plan.toStation &&
    (!plan.trainNumber || String(plan.trainNumber).trim() === trainNumber)
  ) {
    fromStation = fromStation || String(plan.fromStation).trim().toUpperCase();
    toStation = toStation || String(plan.toStation).trim().toUpperCase();
  }

  const cachedSched = getCachedTrainHaltsSchedule(trainNumber);
  const schedRes = cachedSched
    ? { ok: true, schedule: cachedSched }
    : !fromStation || !toStation
    ? await fetchAndCacheTrainSchedule(trainNumber).catch(() => ({ ok: false }))
    : { ok: false };
  const stops = schedRes && schedRes.ok && schedRes.schedule && Array.isArray(schedRes.schedule.stops)
    ? schedRes.schedule.stops
    : [];

  if (stops.length >= 2) {
    const originStop = stops[0];
    const finalStop = stops[stops.length - 1];
    const isValidPairOnTrain = (src, dst) => {
      if (!src || !dst) return false;
      const si = stops.findIndex((s) => s.code === src);
      const di = stops.findIndex((s) => s.code === dst);
      return si !== -1 && di !== -1 && si < di;
    };

    if (!isValidPairOnTrain(fromStation, toStation)) {
      if (isValidPairOnTrain(plan.fromStation, plan.toStation)) {
        fromStation = String(plan.fromStation).trim().toUpperCase();
        toStation = String(plan.toStation).trim().toUpperCase();
      } else {
        fromStation = originStop.code;
        toStation = finalStop.code;
      }
    }

    const fromStop = stops.find((s) => s.code === fromStation) || originStop;
    const toStop = stops.find((s) => s.code === toStation) || finalStop;
    trainMeta = {
      trainNumber,
      trainName: (schedRes.schedule && schedRes.schedule.trainName) || (trainMeta && trainMeta.trainName) || 'EXPRESS',
      fromStation: fromStop.code,
      toStation: toStop.code,
      depTime: fromStop.dep || '--:--',
      depMins: hhmmToMinutes(fromStop.dep || ''),
      arrTime: toStop.arr || '--:--',
      duration: '',
      durationMins: 0,
      boardingDayNumber: fromStop.day || 1,
      isSpecial: /^0/.test(trainNumber),
      classes: (trainMeta && trainMeta.classes) || [],
      variants: [
        {
          fromStation: fromStop.code,
          toStation: toStop.code,
          depTime: fromStop.dep || '--:--',
          depMins: hhmmToMinutes(fromStop.dep || ''),
          arrTime: toStop.arr || '--:--',
          duration: '',
          boardingDayNumber: fromStop.day || 1
        }
      ]
    };
    knownTrainsByNumber.set(trainNumber, trainMeta);
    turnSearchCache.probedTrain = trainMeta;
  } else {
    if (!fromStation) fromStation = String(plan.fromStation || '').trim().toUpperCase();
    if (!toStation) toStation = String(plan.toStation || '').trim().toUpperCase();
    if (!trainMeta && fromStation && toStation) {
      trainMeta = {
        trainNumber,
        trainName: 'EXPRESS',
        fromStation,
        toStation,
        depTime: '--:--',
        depMins: 9999,
        arrTime: '--:--',
        duration: '',
        durationMins: 0,
        boardingDayNumber: 1,
        isSpecial: /^0/.test(trainNumber),
        classes: [],
        variants: [
          {
            fromStation,
            toStation,
            depTime: '--:--',
            depMins: 9999,
            arrTime: '--:--',
            duration: '',
            boardingDayNumber: 1
          }
        ]
      };
    }
    if (trainMeta) {
      knownTrainsByNumber.set(trainNumber, trainMeta);
      turnSearchCache.probedTrain = trainMeta;
    }
  }

  const rawDate = String((args && args.travelDate) || plan.travelDate || '').trim();
  const resolvedIso = anyDateToIso(rawDate) || clock.tomorrowIso;
  const travelDate = isoToDdMmYyyy(resolvedIso);
  const usedDefaultTomorrow = !anyDateToIso(rawDate);

  if (typeof currentArmed !== 'undefined' && currentArmed) {
    return {
      trace: { label: `Live Seat Probe: ${trainNumber} (skipped: ARMED)`, warn: true },
      result: {
        ok: false,
        trainNumber,
        trainName: (trainMeta && trainMeta.trainName) || '',
        fromStation,
        toStation,
        travelDate,
        usedDefaultTomorrow,
        skippedReason: 'ARMED',
        error: 'Agent is ARMED — stop it first to probe live IRCTC seats.'
      }
    };
  }

  if (window.location.protocol === 'file:') {
    return {
      trace: { label: `Live Seat Probe: ${trainNumber} (local file)`, warn: true },
      result: {
        ok: false,
        trainNumber,
        trainName: (trainMeta && trainMeta.trainName) || '',
        fromStation,
        toStation,
        travelDate,
        usedDefaultTomorrow,
        skippedReason: 'NO_BRIDGE',
        error: 'Extension bridge requires http/https origin.'
      }
    };
  }

  const probePayload = {
    trainNumber,
    fromStation,
    toStation,
    travelDate,
    quota: String((args && args.quota) || plan.quota || 'GENERAL').trim().toUpperCase(),
    classesToProbe:
      args && Array.isArray(args.classesToProbe) && args.classesToProbe.length > 0
        ? args.classesToProbe
        : ['3A', '2A', '1A', '3E', 'SL', 'CC']
  };

  const requestId = `probe_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const resp = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingSeatProbeResolvers.delete(requestId);
      resolve({ ok: false, skippedReason: 'TIMEOUT', error: 'IRCTC tab took too long to respond.' });
    }, 34000);
    pendingSeatProbeResolvers.set(requestId, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
    window.postMessage(
      { source: 'VANDE_WEB_31', action: 'PROBE_IRCTC_SEATS', requestId, probePayload },
      window.location.origin
    );
  });

  if (!resp || !resp.ok) {
    const reasonCode = (resp && resp.skippedReason) || 'UNAVAILABLE';
    const shortStatus =
      reasonCode === 'NO_TAB'
        ? 'could not open IRCTC tab'
        : reasonCode === 'TIMEOUT'
        ? 'IRCTC timed out'
        : reasonCode === 'ARMED'
        ? 'skipped: ARMED'
        : reasonCode === 'UNREACHABLE' || reasonCode === 'BRIDGE_ERROR'
        ? 'refresh page / extension'
        : reasonCode === 'SEARCH_FILL_FAILED'
        ? 'station/date fill retry needed'
        : reasonCode === 'TRAIN_NOT_ON_DATE'
        ? 'not running on date'
        : (resp && resp.error && resp.error.slice(0, 34)) || 'probe unavailable';
    return {
      trace: { label: `Live Seat Probe: ${trainNumber} (${fromStation}→${toStation} · ${shortStatus})`, warn: true },
      result: {
        ok: false,
        trainNumber,
        trainName: (trainMeta && trainMeta.trainName) || '',
        fromStation,
        toStation,
        travelDate,
        usedDefaultTomorrow,
        skippedReason: reasonCode,
        error: (resp && resp.error) || 'Could not read live berth counts from IRCTC tab.'
      }
    };
  }

  if (trainMeta && Array.isArray(resp.availableClassesOnTrain) && resp.availableClassesOnTrain.length > 0) {
    trainMeta.classes = resp.availableClassesOnTrain;
  }
  if (Array.isArray(resp.results) && resp.results.length > 0 && typeof window.VandeRenderFormLiveSeats === 'function') {
    window.VandeRenderFormLiveSeats(trainNumber, resp.results);
  }

  return {
    trace: { label: `Live Seat Probe: ${trainNumber} (${(resp.results || []).length} classes)`, warn: false },
    result: {
      ...resp,
      trainName: (trainMeta && trainMeta.trainName) || '',
      fromStation,
      toStation,
      travelDate,
      usedDefaultTomorrow
    }
  };
}

async function executeAgentTool(toolName, args, onStatus) {
  try {
    if (toolName === 'inspect_train_schedule') {
      if (onStatus) onStatus(`🔧 Verifying Train ${args.trainNumber || ''}...`);
      return await runToolInspectTrainSchedule(args);
    }
    if (toolName === 'search_direct_trains') {
      if (onStatus) onStatus('🔧 Searching live trains...');
      return await runToolSearchDirectTrains(args);
    }
    if (toolName === 'save_family_nickname') {
      if (onStatus) onStatus(`🔧 Saving "${args.nickname || 'nickname'}"...`);
      return runToolSaveFamilyNickname(args);
    }
    if (toolName === 'probe_irctc_live_seats') {
      if (onStatus) onStatus(`🔧 Probing live IRCTC seats for ${args.trainNumber || ''}...`);
      return await runToolProbeIrctcSeats(args);
    }
    return {
      trace: { label: `Unknown Tool: ${toolName}`, warn: true },
      result: { ok: false, error: `Unknown tool ${toolName}` }
    };
  } catch (err) {
    return {
      trace: { label: `${toolName} failed`, warn: true },
      result: { ok: false, error: err.message || 'Tool execution failed.' }
    };
  }
}

const CLASS_DISPLAY_LABELS = {
  SL: 'SL · Sleeper',
  '2S': '2S · 2nd Sitting',
  '3E': '3E · AC 3 Econ',
  '3A': '3A · AC 3 Tier',
  '2A': '2A · AC 2 Tier',
  '1A': '1A · First AC',
  CC: 'CC · Chair Car',
  EC: 'EC · Exec Chair'
};

function getSelectableClassesForTrain(trainOrNo, quotaOverride = '') {
  let trObj = null;
  if (trainOrNo && typeof trainOrNo === 'object' && !Array.isArray(trainOrNo)) {
    trObj = trainOrNo;
  } else if (typeof trainOrNo === 'string' && trainOrNo.trim()) {
    trObj = knownTrainsByNumber.get(trainOrNo.trim()) || { trainNumber: trainOrNo.trim() };
  }

  const rawArr = Array.isArray(trainOrNo)
    ? trainOrNo
    : Array.isArray(trObj && trObj.classes)
    ? trObj.classes
    : [];
  const cleanKnown = rawArr
    .map((c) => String(c || '').trim().toUpperCase())
    .filter((c, i, arr) => VALID_CLASSES.has(c) && arr.indexOf(c) === i);

  const CANON_ORDER = ['SL', '2S', '3E', '3A', '2A', '1A', 'CC', 'EC'];
  let base = [];
  if (cleanKnown.length > 0) {
    base = CANON_ORDER.filter((c) => cleanKnown.includes(c));
    for (const c of cleanKnown) {
      if (!base.includes(c)) base.push(c);
    }
  } else {
    const tName = String((trObj && trObj.trainName) || '').toLowerCase();
    const durMins = Number((trObj && trObj.durationMins) || 0);
    if (/\b(vande\s*bharat|shatabdi|gatimaan|tejas\s*exp)\b/i.test(tName) && !/\brajdhani\b/i.test(tName)) {
      base = ['CC', 'EC'];
    } else if (/\b(jan\s*shatabdi)\b/i.test(tName)) {
      base = ['CC', '2S'];
    } else if (/\b(rajdhani|aug(?:ust)?\s*kranti)\b/i.test(tName)) {
      base = ['3A', '2A', '1A'];
    } else if (/\b(garib\s*rath)\b/i.test(tName)) {
      base = ['3A', 'CC'];
    } else if (/\b(humsafar)\b/i.test(tName)) {
      base = ['3A', 'SL'];
    } else if (
      durMins > 0 &&
      durMins <= 390 &&
      /\b(intercity|deccan|flying\s*ranee|pragati|sinhagad|indrayani|taj|gomti|double\s*decker)\b/i.test(tName)
    ) {
      base = ['CC', '2S'];
    } else {
      base = ['SL', '3E', '3A', '2A', '1A'];
    }
  }

  const currentForm = typeof readFormAsPlan === 'function' ? readFormAsPlan() : {};
  const activeQuota = String(quotaOverride || currentForm.quota || 'GENERAL').toUpperCase();
  const excludedForTatkal = [];
  let filtered = base;

  if (activeQuota.includes('TATKAL')) {
    filtered = base.filter((c) => {
      if (TATKAL_EXCLUDED_CLASSES.has(c)) {
        excludedForTatkal.push(c);
        return false;
      }
      return true;
    });
    if (filtered.length === 0) {
      filtered = ['3A', '2A', 'CC', 'SL'];
    }
  }

  return {
    classes: filtered,
    excludedForTatkal,
    hasExactTrainClasses: cleanKnown.length > 0
  };
}

function lockExplicitTravelClass(chosenClass, options = {}) {
  const { silentToast = false, trainLabel = '' } = options;
  const upper = String(chosenClass || '').trim().toUpperCase();
  if (!VALID_CLASSES.has(upper)) return false;

  sessionRequestedClass = upper;
  pendingClassConfirmation = false;

  const current = readFormAsPlan();
  fillFormFromPlan({ ...current, travelClass: upper });
  queueDraftSave();
  saveChatSession();

  if (window.VandeWatchdogUI && typeof window.VandeWatchdogUI.renderDualDateCard === 'function') {
    window.VandeWatchdogUI.renderDualDateCard();
  }

  if (!silentToast && typeof showToast === 'function') {
    const label = CLASS_DISPLAY_LABELS[upper] || upper;
    showToast(
      trainLabel ? `Class set to ${label} for ${trainLabel}!` : `Travel Class set to ${label}!`
    );
  }
  return true;
}

window.VandeClassState = {
  CLASS_DISPLAY_LABELS,
  hasExplicitClass: () => Boolean(sessionRequestedClass && VALID_CLASSES.has(sessionRequestedClass)),
  needsClassConfirmation: () => Boolean(pendingClassConfirmation && !sessionRequestedClass),
  getExplicitClass: () => sessionRequestedClass,
  getSelectableClassesForTrain,
  setExplicitClass: lockExplicitTravelClass,
  markClassPending: () => {
    if (!sessionRequestedClass) pendingClassConfirmation = true;
  }
};

function renderInlineClassPicker(hostEl, opts) {
  if (!hostEl) return;
  const {
    trainMeta,
    promptHtmlText,
    activeQuota,
    onPickClass
  } = opts || {};

  const { classes, excludedForTatkal } = getSelectableClassesForTrain(trainMeta, activeQuota);
  hostEl.replaceChildren();
  hostEl.classList.remove('hidden');

  const head = document.createElement('div');
  head.className = 'train-class-picker-head';
  head.textContent = promptHtmlText || '🎯 Which travel class do you want?';
  hostEl.appendChild(head);

  const chipsWrap = document.createElement('div');
  chipsWrap.className = 'train-class-chips';

  for (const cls of classes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `train-class-chip ${sessionRequestedClass === cls ? 'active' : ''}`.trim();
    btn.textContent = CLASS_DISPLAY_LABELS[cls] || cls;
    btn.addEventListener('click', () => {
      chipsWrap.querySelectorAll('.train-class-chip').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (typeof onPickClass === 'function') {
        onPickClass(cls, head);
      }
    });
    chipsWrap.appendChild(btn);
  }
  hostEl.appendChild(chipsWrap);

  const isTatkal = String(activeQuota || readFormAsPlan().quota || '').toUpperCase().includes('TATKAL');
  if (isTatkal || excludedForTatkal.length > 0) {
    const note = document.createElement('div');
    note.className = 'train-class-note';
    const exclBit =
      excludedForTatkal.length > 0 ? ` (${excludedForTatkal.join('/')} not offered in Tatkal)` : '';
    note.textContent = `⚡ Tatkal opens 10:00 AM IST for AC (2A/3A/3E/CC) · 11:00 AM IST for Non-AC (SL/2S)${exclBit}`;
    hostEl.appendChild(note);
  }
}

function loadLegIntoForm(leg, preferredClass) {
  const current = readFormAsPlan();
  const explicitKnown =
    (preferredClass && VALID_CLASSES.has(preferredClass) && preferredClass) ||
    (sessionRequestedClass && VALID_CLASSES.has(sessionRequestedClass) && sessionRequestedClass) ||
    '';

  let nextClass = explicitKnown || current.travelClass;
  if (explicitKnown && leg.classes && leg.classes.length > 0 && !leg.classes.includes(nextClass)) {
    const prefOrder = ['3A', '3E', '2A', 'CC', 'SL', '1A', 'EC', '2S'];
    nextClass = prefOrder.find((c) => leg.classes.includes(c)) || leg.classes[0];
  }
  if (!explicitKnown) {
    pendingClassConfirmation = true;
  }

  const nextPlan = {
    ...current,
    trainNumber: leg.trainNumber,
    fromStation: leg.fromStation,
    toStation: leg.toStation,
    travelDate: leg.boardingDate ? isoToDdMmYyyy(leg.boardingDate) : current.travelDate,
    travelClass: nextClass
  };
  fillFormFromPlan(nextPlan);
  queueDraftSave();

  if (window.VandeWatchdogUI) {
    window.VandeWatchdogUI.setSelectedTrainMeta({
      trainNumber: leg.trainNumber,
      trainName: leg.trainName,
      fromStation: leg.fromStation,
      toStation: leg.toStation,
      depTime: leg.depTime,
      boardingDayNumber: leg.boardingDayNumber || 1,
      forceAutoMode: true,
      silentAutoModeToast: false
    });
  }
  return Boolean(explicitKnown);
}

// --- Deterministic Per-Train Tatkal / ARP / Departure Readiness Engine ---
function evaluateVariantBookingWindow(variant, trainClasses, isoDate, requestedClass, clock) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;

  const dayNum = Math.max(1, Number((variant && variant.boardingDayNumber) || 1));
  const depMins =
    typeof (variant && variant.depMins) === 'number'
      ? variant.depMins
      : hhmmToMinutes((variant && variant.depTime) || '');

  const originDateIso = addDaysToIsoString(isoDate, -(dayNum - 1));
  const tatkalDateIso = addDaysToIsoString(originDateIso, -1);
  const arpDateIso = addDaysToIsoString(originDateIso, -60);

  const cls = String(requestedClass || '').trim().toUpperCase();
  const classesArr = Array.isArray(trainClasses) ? trainClasses : [];
  const hasAcTatkalClass =
    classesArr.length === 0 || classesArr.some((c) => AC_TATKAL_CLASSES.includes(c));
  const hasNonAcTatkalClass =
    classesArr.length === 0 || classesArr.some((c) => NON_AC_TATKAL_CLASSES.includes(c));
  const onlyExcludedClasses =
    classesArr.length > 0 && classesArr.every((c) => TATKAL_EXCLUDED_CLASSES.has(c));

  let tatkalOpenMins = 600;
  let openTimeLabel = '10:00 AM';
  if (cls) {
    if (NON_AC_TATKAL_CLASSES.includes(cls)) {
      tatkalOpenMins = 660;
      openTimeLabel = '11:00 AM';
    } else {
      tatkalOpenMins = 600;
      openTimeLabel = '10:00 AM';
    }
  } else if (!hasAcTatkalClass && hasNonAcTatkalClass) {
    tatkalOpenMins = 660;
    openTimeLabel = '11:00 AM';
  }

  const departedToday = isoDate === clock.todayIso && depMins < 9999 && depMins <= clock.nowMins + 5;
  const outsideArp =
    arpDateIso > clock.todayIso || (arpDateIso === clock.todayIso && clock.nowMins < 480);

  let tatkalState = 'FUTURE';
  let badge = null;

  if (departedToday) {
    tatkalState = 'DEPARTED';
    badge = { text: 'Departed Today', tone: 'departed', title: 'Scheduled departure time has passed today' };
  } else if (outsideArp) {
    tatkalState = 'OUTSIDE_ARP';
    const shortArp = isoToDdMmYyyy(arpDateIso).slice(0, 5);
    badge = {
      text: `ARP Opens ${shortArp} 8 AM`,
      tone: 'upcoming',
      title: `60-day Advance Reservation opens on ${isoToDdMmYyyy(arpDateIso)} at 08:00 AM IST`
    };
  } else if (onlyExcludedClasses || (cls && TATKAL_EXCLUDED_CLASSES.has(cls))) {
    tatkalState = 'CLASS_EXCLUDED';
  } else if (tatkalDateIso === clock.todayIso) {
    if (!cls && hasAcTatkalClass && hasNonAcTatkalClass && clock.nowMins >= 600 && clock.nowMins < 660) {
      tatkalState = 'OPEN_NOW';
      badge = {
        text: '⚡ AC Tatkal Open · SL 11 AM',
        tone: 'open',
        title: 'AC Tatkal opened at 10:00 AM IST; Sleeper/2S opens at 11:00 AM IST today'
      };
    } else if (clock.nowMins >= tatkalOpenMins) {
      tatkalState = 'OPEN_NOW';
      badge = {
        text: '⚡ Tatkal Open Now',
        tone: 'open',
        title: `Originates ${isoToDdMmYyyy(originDateIso)} — Tatkal opened today at ${openTimeLabel} IST`
      };
    } else {
      tatkalState = 'OPENS_TODAY';
      badge = {
        text: `⏰ Tatkal Today ${openTimeLabel}`,
        tone: 'upcoming',
        title: `Originates ${isoToDdMmYyyy(originDateIso)} — Tatkal opens today at ${openTimeLabel} IST`
      };
    }
  } else if (tatkalDateIso < clock.todayIso) {
    tatkalState = 'OPENED_EARLIER';
    if (isoDate === clock.tomorrowIso && dayNum > 1) {
      badge = {
        text: dayNum === 2 ? 'Tatkal Opened Yesterday' : `Tatkal Opened ${dayNum}d Ago`,
        tone: 'muted',
        title: `Train started on ${isoToDdMmYyyy(originDateIso)} (Day-${dayNum} at your boarding halt)`
      };
    }
  }

  return {
    dayNum,
    originDateIso,
    tatkalDateIso,
    arpDateIso,
    tatkalOpenMins,
    openTimeLabel,
    tatkalState,
    departedToday,
    outsideArp,
    badge
  };
}

function scoreAndPickBestTrain(trains, userText, isoDate, activeQuota, requestedClass, clock) {
  if (!Array.isArray(trains) || trains.length === 0) return { bestTrain: null, runnerUp: null };

  const lowerReq = String(userText || '').toLowerCase();
  const wantMorning = /\b(morning|subah|early)\b/.test(lowerReq);
  const wantEvening = /\b(evening|shaam|afternoon)\b/.test(lowerReq);
  const wantNight = /\b(night|overnight|raat|late)\b/.test(lowerReq);
  const wantFastest = /\b(fast|fastest|quick|shortest|vande\s*bharat|rajdhani|shatabdi)\b/.test(lowerReq);
  const wantCls = String(requestedClass || '').trim().toUpperCase();
  const isTatkalFocus =
    String(activeQuota || '').includes('TATKAL') || isoDate === clock.tomorrowIso;
  const currentPlanForMem = readFormAsPlan();
  const matchedProfiles = getMatchedProfilesForPassengers(currentPlanForMem.passengers);
  const prefTerminals = getActivePreferredTerminalsSet(currentPlanForMem.passengers);
  const hasSeniorTraveler =
    matchedProfiles.some((p) => p.seniorOrElder) || /\b(parents|elders|senior|mom|dad)\b/.test(lowerReq);

  const scored = trains.map((t) => {
    let score = 0;
    const win = evaluateVariantBookingWindow(t, t.classes, isoDate, wantCls, clock);

    if (win && win.departedToday) score -= 500;
    if (!t.isSpecial) score += 42;

    if (wantCls && Array.isArray(t.classes) && t.classes.length > 0) {
      score += t.classes.includes(wantCls) ? 45 : -45;
    }

    if (isTatkalFocus && win) {
      if (win.tatkalState === 'OPEN_NOW' || win.tatkalState === 'OPENS_TODAY') score += 48;
      else if (win.tatkalState === 'OPENED_EARLIER' && t.boardingDayNumber > 1) score -= 22;
    }

    if (/\b(vande\s*bharat|rajdhani|shatabdi|duronto|tejas)\b/i.test(t.trainName)) {
      score += wantFastest ? 32 : 14;
    }

    if (wantMorning && t.depMins >= 300 && t.depMins <= 720) score += 35;
    else if (wantEvening && t.depMins >= 900 && t.depMins <= 1230) score += 35;
    else if (wantNight && (t.depMins >= 1140 || t.depMins <= 120)) score += 35;
    else if (t.depMins >= 360 && t.depMins <= 1365) score += 16;

    if (prefTerminals.size > 0) {
      const variantsList = Array.isArray(t.variants) && t.variants.length > 0 ? t.variants : [t];
      const hitsPrefTerminal = variantsList.some(
        (v) => prefTerminals.has(v.fromStation) || prefTerminals.has(v.toStation)
      );
      if (hitsPrefTerminal) score += 28;
    }

    if (hasSeniorTraveler && !wantNight) {
      const arrMins = hhmmToMinutes(t.arrTime || '');
      const awkwardDep = t.depMins >= 45 && t.depMins <= 285;
      const awkwardArr = arrMins >= 45 && arrMins <= 285;
      if (awkwardDep) score -= 24;
      if (awkwardArr) score -= 28;
    }

    if (t.durationMins > 0) {
      score -= t.durationMins / (wantFastest ? 14 : 28);
    }

    return { train: t, win, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return {
    bestTrain: scored[0] ? scored[0].train : null,
    bestWin: scored[0] ? scored[0].win : null,
    runnerUp: scored[1] ? scored[1].train : null
  };
}

function userExplicitlyMentionedClassInText(rawPromptText, activeLocalIntent, parsedAiObj = null) {
  if (activeLocalIntent && activeLocalIntent.explicitClass) return true;
  if (parsedAiObj && parsedAiObj.userStatedClass === true) return true;
  const txt = normalizeMultilingualDigits(rawPromptText || '');
  if (
    /\b(non[\s-]*ac|sleeper|sleepr|sada|shayan|thanda|bina\s*ac|teen\s*ac|do\s*ac|ek\s*ac|sl|3a|3ac|3e|2a|2ac|1a|1ac|cc|ec|2s|chair\s*car|first\s*ac|second\s*ac|third\s*ac)\b/i.test(
      txt
    )
  ) {
    return true;
  }
  if (/\bac\b/i.test(txt)) return true;
  if (
    /(?:स्लीपर|शयनयान|एसी|वातानुकूलित|चेयर\s*कार|सेकंड\s*सिटिंग|जनरल|थर्ड\s*एसी|सेकंड\s*एसी|फर्स्ट\s*एसी|স্লিপার|এসি|ஸ்லீப்பர்|ஏசி|స్లీపర్|ఏసీ|ಸ್ಲೀಪರ್|ಎಸಿ|സ്ലീപ്പർ|എസി|સ્લીપર|એસી|ਸਲੀਪਰ|ਏਸੀ|سلیپر|اے\s*سی)/i.test(
      txt
    )
  ) {
    return true;
  }
  return false;
}

function hasExplicitProfilePreferredClassForTurn(updatesObj, activeLocalIntent) {
  const candidatePsgns = [
    ...(Array.isArray(updatesObj && updatesObj.passengers) ? updatesObj.passengers : []),
    ...(Array.isArray(activeLocalIntent && activeLocalIntent.passengers) ? activeLocalIntent.passengers : [])
  ];
  const matched = getMatchedProfilesForPassengers(candidatePsgns);
  return matched.some((p) => Boolean(p && p.preferredClass));
}

function injectMissingClassPromptIntoAdvisor(advisorObj, latestPlan) {
  if (!latestPlan || !latestPlan.trainNumber || sessionRequestedClass) return advisorObj;
  pendingClassConfirmation = true;
  const { classes } = getSelectableClassesForTrain(latestPlan.trainNumber, latestPlan.quota);
  const classChips = classes.slice(0, 4).map((c) => `Set class to ${c}`);
  const base = advisorObj && typeof advisorObj === 'object' ? { ...advisorObj } : {};
  const existingQ = String(base.clarifyingQuestion || '').trim();
  if (!existingQ || !/\bclass\b/i.test(existingQ)) {
    base.clarifyingQuestion = `Which travel class do you want for Train #${latestPlan.trainNumber} (${classes.join(' / ')})?`;
  }
  const existingReplies = Array.isArray(base.suggestedReplies) ? base.suggestedReplies : [];
  const mergedReplies = [...classChips];
  for (const r of existingReplies) {
    if (mergedReplies.length >= 4) break;
    if (!mergedReplies.includes(r)) mergedReplies.push(r);
  }
  base.suggestedReplies = mergedReplies.slice(0, 4);
  return base;
}

function buildProactiveAgentBriefing(userText, latestPlan, isoDate, explicitClass, trains, baseAdvisor, localIntent) {
  const clock = getIstClockContext();
  const activeQuota = String(latestPlan.quota || 'GENERAL').toUpperCase();
  const activeClass = String(explicitClass || latestPlan.travelClass || '').toUpperCase();
  const effectiveCheckClass = explicitClass ? activeClass : '';

  const quickActions = [];
  const alertLines = [];

  if (localIntent && localIntent.invalidDateWarning) {
    alertLines.push(`📅 Calendar Check: ${localIntent.invalidDateWarning}`);
  }
  if (localIntent && localIntent.malformedTrainInfo && localIntent.malformedTrainInfo.warning) {
    alertLines.push(`🔢 Train Number Check: ${localIntent.malformedTrainInfo.warning}`);
  }

  const windows = (trains || []).map((t) => ({
    train: t,
    win: evaluateVariantBookingWindow(t, t.classes, isoDate, effectiveCheckClass, clock)
  }));

  const openNowTrains = windows.filter((x) => x.win && x.win.tatkalState === 'OPEN_NOW').map((x) => x.train);
  const opensTodayTrains = windows.filter((x) => x.win && x.win.tatkalState === 'OPENS_TODAY').map((x) => x.train);
  const shiftedEarlierTrains = windows
    .filter((x) => x.win && x.win.tatkalState === 'OPENED_EARLIER' && x.win.dayNum > 1)
    .map((x) => x.train);
  const outsideArpEntries = windows.filter((x) => x.win && x.win.outsideArp);
  const upcomingTodayTrains = windows.filter((x) => x.win && !x.win.departedToday).map((x) => x.train);

  const fmtNos = (arr, limit = 4) =>
    arr
      .slice(0, limit)
      .map((t) => `#${t.trainNumber}`)
      .join(', ') + (arr.length > limit ? ` +${arr.length - limit} more` : '');

  if (activeQuota === 'TATKAL' || activeQuota === 'PREMIUM TATKAL') {
    const checkClsForRule = activeClass || latestPlan.travelClass || '';
    if (TATKAL_EXCLUDED_CLASSES.has(checkClsForRule)) {
      const fallbackCls = checkClsForRule === 'EC' ? 'CC' : '2A';
      alertLines.push(
        `⚠️ IRCTC does not offer ${activeQuota} in ${checkClsForRule}. Switch class to ${fallbackCls} or 3A before arming.`
      );
      quickActions.push({
        id: 'fix-tatkal-class',
        label: `⚡ Switch Class to ${fallbackCls}`,
        onClick: (btn) => {
          const cur = readFormAsPlan();
          fillFormFromPlan({ ...cur, travelClass: fallbackCls });
          sessionRequestedClass = fallbackCls;
          queueDraftSave();
          btn.classList.add('active');
          btn.textContent = `✓ Class Set to ${fallbackCls}`;
          showToast(`Switched Class to ${fallbackCls} for Tatkal!`);
        }
      });
    }

    const psgnCount = Array.isArray(latestPlan.passengers) ? latestPlan.passengers.length : 0;
    if (psgnCount > 4) {
      alertLines.push(
        `⚠️ IRCTC limits Tatkal bookings to 4 passengers per PNR (you currently have ${psgnCount}). Split into two PNRs or use General quota.`
      );
    }

    if (localIntent && localIntent.autoDefaultedTomorrowForTatkal) {
      alertLines.push(
        `📅 Quota set to ${activeQuota} and Journey Date set to tomorrow (${latestPlan.travelDate}).`
      );
    }

    if (trains && trains.length > 0 && isoDate) {
      if (openNowTrains.length > 0) {
        alertLines.push(
          `⚡ Tatkal Booking OPEN NOW (${clock.time12h}): ${openNowTrains.length} train(s) (${fmtNos(openNowTrains)}) have active Tatkal booking for ${latestPlan.travelDate}.`
        );
      } else if (opensTodayTrains.length > 0) {
        alertLines.push(
          `⏰ Tatkal Opens TODAY: ${opensTodayTrains.length} train(s) (${fmtNos(opensTodayTrains)}) open today at 10:00 AM IST (AC) / 11:00 AM IST (Non-AC).`
        );
      } else if (isoDate > clock.tomorrowIso) {
        const sampleWin = windows[0] && windows[0].win;
        const openDateStr = sampleWin ? isoToDdMmYyyy(sampleWin.tatkalDateIso) : '';
        alertLines.push(
          `ℹ️ Tatkal for ${latestPlan.travelDate} is not open yet — it opens ${openDateStr ? `on ${openDateStr} ` : '1 day before train origin '}at 10:00 AM IST (AC) / 11:00 AM IST (Non-AC). Check General Quota for currently open seats.`
        );
        quickActions.push({
          id: 'switch-general',
          label: 'Switch Quota to GENERAL',
          onClick: (btn) => {
            const cur = readFormAsPlan();
            const toggled = cur.quota === 'GENERAL' ? activeQuota : 'GENERAL';
            fillFormFromPlan({ ...cur, quota: toggled });
            sessionRequestedQuota = toggled;
            queueDraftSave();
            btn.classList.toggle('active', toggled === 'GENERAL');
            btn.textContent =
              toggled === 'GENERAL'
                ? `✓ Quota: GENERAL (Tap for ${activeQuota})`
                : 'Switch Quota to GENERAL';
            showToast(`Switched Quota to ${toggled}`);
          }
        });
      }
    }
  } else if (isoDate === clock.tomorrowIso && trains && trains.length > 0) {
    if (openNowTrains.length > 0) {
      const shiftNote =
        shiftedEarlierTrains.length > 0
          ? ` (${shiftedEarlierTrains.length} passing Day-2+ train(s) opened Tatkal earlier.)`
          : '';
      alertLines.push(
        `⚡ Tomorrow Tatkal Update (${clock.time12h}): ${openNowTrains.length} train(s) (${fmtNos(openNowTrains)}) have Tatkal booking OPEN right now for ${latestPlan.travelDate}.${shiftNote} Form Quota is GENERAL — tap below to switch to Tatkal.`
      );
    } else if (opensTodayTrains.length > 0) {
      alertLines.push(
        `⏰ Tomorrow Tatkal Update (${clock.time12h}): ${opensTodayTrains.length} train(s) (${fmtNos(opensTodayTrains)}) have Tatkal opening TODAY at 10:00 AM IST (AC) / 11:00 AM IST (Non-AC). Tap below if you want to arm Tatkal Quota.`
      );
    }

    if (openNowTrains.length > 0 || opensTodayTrains.length > 0) {
      quickActions.push({
        id: 'switch-tatkal-opt-b',
        label: '⚡ Switch Quota to TATKAL',
        onClick: (btn) => {
          const cur = readFormAsPlan();
          const nextQ = cur.quota === 'TATKAL' ? 'GENERAL' : 'TATKAL';
          fillFormFromPlan({ ...cur, quota: nextQ });
          sessionRequestedQuota = nextQ;
          queueDraftSave();
          btn.classList.toggle('active', nextQ === 'TATKAL');
          btn.textContent =
            nextQ === 'TATKAL'
              ? '✓ Quota: TATKAL (Tap for GENERAL)'
              : '⚡ Switch Quota to TATKAL';
          showToast(`Quota switched to ${nextQ}!`);
        }
      });
    }
  } else if (isoDate === clock.todayIso && trains && trains.length > 0) {
    const departedCount = trains.length - upcomingTodayTrains.length;
    if (upcomingTodayTrains.length > 0) {
      alertLines.push(
        `🕒 Same-Day Travel (${clock.time12h}): ${upcomingTodayTrains.length} train(s) still depart later today${
          departedCount > 0 ? ` (${departedCount} earlier train(s) already departed)` : ''
        }. Tatkal is closed for today's origin departures — check General or post-chart Current Availability (CURR_AVBL).`
      );
    } else {
      alertLines.push(
        `⚠️ All ${trains.length} listed direct train(s) for today (${latestPlan.travelDate}) appear to have departed before ${clock.time12h}. Consider searching for tomorrow.`
      );
    }
  } else if (outsideArpEntries.length > 0 && trains && trains.length > 0) {
    const earliestArpIso = outsideArpEntries.map((x) => x.win.arpDateIso).sort()[0];
    alertLines.push(
      `🔔 Outside 60-Day ARP Window: Booking for ${latestPlan.travelDate} opens on ${isoToDdMmYyyy(earliestArpIso)} at 08:00 AM IST (shifted earlier for Day-2/Day-3 trains). Click 🔔 on your preferred train card to arm a Cloud Watchdog email reminder.`
    );
  }

  let topTrainNo = (baseAdvisor && baseAdvisor.topTrainNo) || '';
  let verdict = (baseAdvisor && baseAdvisor.verdict) || '';

  if (trains && trains.length > 0) {
    const picked = scoreAndPickBestTrain(
      trains,
      userText,
      isoDate,
      activeQuota,
      effectiveCheckClass,
      clock
    );
    const best = picked.bestTrain;
    const runner = picked.runnerUp;

    if (best && (!topTrainNo || !trains.some((t) => t.trainNumber === topTrainNo))) {
      topTrainNo = best.trainNumber;
    }

    if (best && !verdict) {
      const clsInfo =
        effectiveCheckClass && best.classes && best.classes.includes(effectiveCheckClass)
          ? ` with ${effectiveCheckClass}`
          : best.classes && best.classes.length > 0
          ? ` (${best.classes.slice(0, 4).join('/')})`
          : '';
      const durInfo = best.duration ? ` in ${best.duration}` : '';
      const s1 = `Top pick: #${best.trainNumber} ${best.trainName} (${best.fromStation} ${best.depTime} → ${best.toStation} ${best.arrTime}${durInfo})${clsInfo}.`;

      let s2 = '';
      if (best.boardingDayNumber > 1) {
        s2 = `Note: Day-${best.boardingDayNumber} boarding halt — its ARP and Tatkal windows open ${
          best.boardingDayNumber - 1
        } day(s) earlier than Day-1 trains.`;
      } else if (runner) {
        const altDur = runner.duration ? ` (${runner.duration})` : '';
        s2 = `Strong backup: #${runner.trainNumber} ${runner.trainName} departing ${runner.fromStation} at ${runner.depTime}${altDur}.`;
      }
      verdict = `${s1}${s2 ? ` ${s2}` : ''}`;
    }
  }

  const baseReplies = (baseAdvisor && Array.isArray(baseAdvisor.suggestedReplies) && baseAdvisor.suggestedReplies) || [];
  let suggestedReplies = [...baseReplies];
  if (localIntent && Array.isArray(localIntent.suggestedDateOptions) && localIntent.suggestedDateOptions.length > 0) {
    for (const dOpt of localIntent.suggestedDateOptions) {
      const chip = `Set date to ${dOpt}`;
      if (!suggestedReplies.includes(chip)) suggestedReplies.unshift(chip);
    }
  }
  if (
    localIntent &&
    localIntent.malformedTrainInfo &&
    Array.isArray(localIntent.malformedTrainInfo.suggestions)
  ) {
    for (const sTr of localIntent.malformedTrainInfo.suggestions) {
      const chip = `Select Train #${sTr.no}`;
      if (!suggestedReplies.includes(chip)) suggestedReplies.unshift(chip);
    }
  }
  if (suggestedReplies.length === 0 && trains && trains.length > 1) {
    suggestedReplies = ['Show fastest morning train', 'Check 3A class options', 'Show 1-stop connecting trains'];
  }

  const tip = (baseAdvisor && baseAdvisor.tip) || '';
  const clarifyingQuestion = (baseAdvisor && baseAdvisor.clarifyingQuestion) || '';
  const agentAlert = alertLines.join(' ');

  if (
    !agentAlert &&
    !tip &&
    !verdict &&
    !topTrainNo &&
    !clarifyingQuestion &&
    suggestedReplies.length === 0 &&
    quickActions.length === 0
  ) {
    return null;
  }

  return {
    agentAlert,
    tip,
    verdict,
    topTrainNo,
    clarifyingQuestion,
    suggestedReplies: suggestedReplies.slice(0, 4),
    quickActions
  };
}

function extractAdvisorFromParsed(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  const rawTip = typeof parsed.advisorTip === 'string' ? parsed.advisorTip.trim() : '';
  const tip = /^(?:WRONG_DIRECTION|NO_HALT_FROM|NO_HALT_TO|SAME_STATION|TERMINATES_AT_FROM|NO_TAB|ARMED|TIMEOUT)$/i.test(rawTip)
    ? ''
    : rawTip;
  const rawVerdict = typeof parsed.analystVerdict === 'string' ? parsed.analystVerdict.trim() : '';
  const verdict = /^[A-Z0-9_]{10,}$/.test(rawVerdict) ? '' : rawVerdict;
  const topTrainNo =
    typeof parsed.recommendedTrainNumber === 'string' ? parsed.recommendedTrainNumber.trim() : '';
  const clarifyingQuestion =
    typeof parsed.clarifyingQuestion === 'string' ? parsed.clarifyingQuestion.trim() : '';
  const suggestedReplies = Array.isArray(parsed.suggestedReplies)
    ? parsed.suggestedReplies
        .map((s) => String(s || '').trim())
        .filter((s) => s.length > 0 && s.length <= 64)
        .slice(0, 4)
    : [];

  if (!tip && !verdict && !topTrainNo && !clarifyingQuestion && suggestedReplies.length === 0) {
    return null;
  }
  return { tip, clarifyingQuestion, suggestedReplies, topTrainNo, verdict };
}

function applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, listWrap, advisor) {
  if (!advisorHost || !clarifyHost || !chipsHost) return;

  advisorHost.replaceChildren();
  clarifyHost.replaceChildren();
  chipsHost.replaceChildren();

  const agentAlert = (advisor && advisor.agentAlert) || '';
  const tip = (advisor && advisor.tip) || '';
  const verdict = (advisor && advisor.verdict) || '';
  const topTrainNo = String((advisor && advisor.topTrainNo) || '').trim();
  const question = (advisor && advisor.clarifyingQuestion) || '';
  const replies = (advisor && Array.isArray(advisor.suggestedReplies) && advisor.suggestedReplies) || [];
  const quickActions = (advisor && Array.isArray(advisor.quickActions) && advisor.quickActions) || [];

  let matchedCard = null;
  if (listWrap) {
    listWrap.querySelectorAll('.train-card').forEach((c) => {
      const isPick = Boolean(topTrainNo) && c.dataset.trainNumber === topTrainNo;
      c.classList.toggle('ai-recommended', isPick);
      const badge = c.querySelector('.ai-pick-badge');
      if (badge) badge.classList.toggle('hidden', !isPick);
      if (isPick) matchedCard = c;
    });
  }

  if (agentAlert || tip || verdict || quickActions.length > 0 || (matchedCard && topTrainNo)) {
    const box = document.createElement('div');
    box.className = 'ai-advisor-box';

    const head = document.createElement('div');
    head.className = 'ai-advisor-head';

    const kicker = document.createElement('span');
    kicker.className = 'ai-advisor-kicker';
    kicker.textContent =
      verdict || topTrainNo || agentAlert ? '✨ AI Train & Quota Advisor' : '✨ AI Rail Advisor';
    head.appendChild(kicker);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'ai-advisor-head-actions';

    for (const act of quickActions) {
      if (!act || typeof act.onClick !== 'function') continue;
      const actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = 'ai-advisor-action-btn';
      actBtn.textContent = act.label;
      actBtn.addEventListener('click', () => act.onClick(actBtn));
      actionsWrap.appendChild(actBtn);
    }

    if (matchedCard && topTrainNo) {
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'ai-advisor-pick-btn';
      pickBtn.textContent = `✨ Select #${topTrainNo}`;
      pickBtn.title = `Load recommended train ${topTrainNo} into the booking form`;
      pickBtn.addEventListener('click', () => {
        const selBtn = matchedCard.querySelector('.train-select-primary');
        if (selBtn) selBtn.click();
      });
      actionsWrap.appendChild(pickBtn);
    }

    if (actionsWrap.children.length > 0) head.appendChild(actionsWrap);
    box.appendChild(head);

    if (agentAlert) {
      const alertEl = document.createElement('div');
      alertEl.className = 'ai-advisor-alert';
      alertEl.textContent = agentAlert;
      box.appendChild(alertEl);
    }

    if (tip) {
      const tipEl = document.createElement('div');
      tipEl.className = 'ai-advisor-tip';
      tipEl.textContent = tip;
      box.appendChild(tipEl);
    }

    if (verdict) {
      const verdictEl = document.createElement('div');
      verdictEl.className = 'ai-advisor-verdict';
      verdictEl.textContent = verdict;
      box.appendChild(verdictEl);
    }

    advisorHost.appendChild(box);
  }

  if (question) {
    const qBox = document.createElement('div');
    qBox.className = 'ai-clarify-box';
    qBox.textContent = `💬 ${question}`;
    clarifyHost.appendChild(qBox);
  }

  if (replies.length > 0) {
    const row = document.createElement('div');
    row.className = 'ai-reply-chips';
    for (const label of replies) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-reply-chip';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        const directClsMatch = String(label || '').match(/^(?:set\s+class\s+to|choose\s+class|class)\s+(SL|3E|3A|2A|1A|CC|EC|2S)\b/i);
        const curForm = typeof readFormAsPlan === 'function' ? readFormAsPlan() : {};
        if (directClsMatch && curForm.trainNumber) {
          const pickedCls = directClsMatch[1].toUpperCase();
          lockExplicitTravelClass(pickedCls, {
            silentToast: false,
            trainLabel: `#${curForm.trainNumber}`
          });
          row.querySelectorAll('.ai-reply-chip').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          clarifyHost.replaceChildren();
          const doneBox = document.createElement('div');
          doneBox.className = 'ai-clarify-box';
          doneBox.textContent = `✓ Travel Class set to ${CLASS_DISPLAY_LABELS[pickedCls] || pickedCls} for Train #${curForm.trainNumber} — checking live IRCTC seats...`;
          clarifyHost.appendChild(doneBox);
          const updatedForm = readFormAsPlan();
          const trMeta = knownTrainsByNumber.get(updatedForm.trainNumber) || {
            trainNumber: updatedForm.trainNumber,
            trainName: '',
            classes: []
          };
          autoAnnounceLiveSeatsForSelection({
            trainMeta: trMeta,
            fromStation: updatedForm.fromStation,
            toStation: updatedForm.toStation,
            travelDate: updatedForm.travelDate,
            quota: updatedForm.quota,
            selectedClass: pickedCls,
            announceInChat: true
          });
          return;
        }
        if (aiSendBtn.disabled) return;
        aiPromptInput.value = label;
        handleUserPrompt();
      });
      row.appendChild(btn);
    }
    chipsHost.appendChild(row);
  }
}

// --- Chat Rendering: Tool Traces, Live Window Badges, Direct Trains & 1-Stop Cards ---
function addChatBubble(role, text, trainPayload = null, options = {}) {
  const { persist = true, scroll = true } = options;
  const restoringChatBubble = !scroll;

  if (role !== 'user') {
    removeThinkingBubble();
  }

  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;

  if (role === 'bot' && trainPayload && Array.isArray(trainPayload.toolTraces) && trainPayload.toolTraces.length > 0) {
    const traceRow = document.createElement('div');
    traceRow.className = 'ai-tool-traces';
    for (const tr of trainPayload.toolTraces) {
      if (!tr || !tr.label) continue;
      const pill = document.createElement('span');
      pill.className = `ai-tool-pill ${tr.warn ? 'warn' : ''}`.trim();
      pill.textContent = `🛠️ ${tr.label}`;
      traceRow.appendChild(pill);
    }
    if (traceRow.children.length > 0) div.appendChild(traceRow);
  }

  const textNode = document.createElement('div');
  if (role === 'bot' && typeof window.__vandeRenderMarkdown === 'function') {
    window.__vandeRenderMarkdown(textNode, text);
  } else {
    textNode.textContent = text;
  }
  div.appendChild(textNode);

  const advisorHost = document.createElement('div');
  const clarifyHost = document.createElement('div');
  const chipsHost = document.createElement('div');

  if (role === 'bot') {
    div.appendChild(advisorHost);
  }

  const requestedClass = ((trainPayload && trainPayload.requestedClass) || '').toUpperCase();
  const renderClock = getIstClockContext();
  let directListWrap = null;

  if (trainPayload && Array.isArray(trainPayload.trains) && trainPayload.trains.length > 0) {
    const hdr = document.createElement('div');
    hdr.className = 'train-list-header';
    hdr.textContent = `${trainPayload.trains.length} Direct Train(s) — Ascending by Departure`;
    div.appendChild(hdr);

    const listWrap = document.createElement('div');
    listWrap.className = 'train-cards';
    directListWrap = listWrap;

    for (const tr of trainPayload.trains) {
      const card = document.createElement('div');
      card.className = 'train-card';
      card.dataset.trainNumber = String(tr.trainNumber || '').trim();

      const variants =
        Array.isArray(tr.variants) && tr.variants.length > 0
          ? tr.variants
          : [
              {
                fromStation: tr.fromStation,
                toStation: tr.toStation,
                depTime: tr.depTime,
                depMins: tr.depMins,
                arrTime: tr.arrTime,
                duration: tr.duration,
                boardingDayNumber: tr.boardingDayNumber || 1
              }
            ];
      const activePrefTerminals = getActivePreferredTerminalsSet();
      const preferredVariantIdx =
        activePrefTerminals.size > 0
          ? variants.findIndex(
              (v) => activePrefTerminals.has(v.fromStation) || activePrefTerminals.has(v.toStation)
            )
          : -1;
      const defaultVariantIdx = preferredVariantIdx !== -1 ? preferredVariantIdx : 0;
      let activeVariant = variants[defaultVariantIdx];

      const topRow = document.createElement('div');
      topRow.className = 'train-card-top';

      const timeCol = document.createElement('div');
      timeCol.className = 'train-time-col';
      const depDiv = document.createElement('div');
      depDiv.className = 'train-dep';
      const arrDiv = document.createElement('div');
      arrDiv.className = 'train-arr';
      timeCol.append(depDiv, arrDiv);

      const infoCol = document.createElement('div');
      infoCol.className = 'train-info-col';

      const titleRow = document.createElement('div');
      titleRow.className = 'train-title-row';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'train-title';
      titleDiv.textContent = `${tr.trainNumber} · ${tr.trainName}`;
      titleDiv.title = `${tr.trainNumber} ${tr.trainName}`;
      titleRow.appendChild(titleDiv);

      const aiPickTag = document.createElement('span');
      aiPickTag.className = 'ai-pick-badge hidden';
      aiPickTag.textContent = '★ AI Pick';
      titleRow.appendChild(aiPickTag);

      if (tr.isSpecial) {
        const splTag = document.createElement('span');
        splTag.className = 'train-special-tag';
        splTag.textContent = 'Special';
        titleRow.appendChild(splTag);
      }

      const dayShiftTag = document.createElement('span');
      dayShiftTag.className = 'wd-badge-shift hidden';
      titleRow.appendChild(dayShiftTag);

      const windowBadge = document.createElement('span');
      windowBadge.className = 'train-window-badge hidden';
      titleRow.appendChild(windowBadge);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'train-meta';
      infoCol.append(titleRow, metaDiv);

      const seatsBtn = document.createElement('button');
      seatsBtn.type = 'button';
      seatsBtn.className = 'btn-light train-select-btn';
      seatsBtn.textContent = '🔎 Seats';

      const refreshCardMeta = () => {
        depDiv.textContent = activeVariant.depTime || '--:--';
        arrDiv.textContent = `→ ${activeVariant.arrTime || '--:--'}`;
        const dayNum = Number(activeVariant.boardingDayNumber || 1);
        if (dayNum > 1) {
          dayShiftTag.textContent = `Day-${dayNum} Shift`;
          dayShiftTag.title = `Train originates ${dayNum - 1} day(s) earlier — ARP & Tatkal open earlier!`;
          dayShiftTag.classList.remove('hidden');
        } else {
          dayShiftTag.classList.add('hidden');
        }

        const winInfo = evaluateVariantBookingWindow(
          activeVariant,
          tr.classes,
          trainPayload.isoDate,
          requestedClass,
          renderClock
        );
        if (winInfo && winInfo.badge) {
          windowBadge.className = `train-window-badge ${winInfo.badge.tone}`;
          windowBadge.textContent = winInfo.badge.text;
          windowBadge.title = winInfo.badge.title || '';
        } else {
          windowBadge.className = 'train-window-badge hidden';
        }

        const metaParts = [`${activeVariant.fromStation} → ${activeVariant.toStation}`];
        if (activeVariant.duration) metaParts.push(activeVariant.duration);
        if (tr.classes && tr.classes.length > 0) metaParts.push(tr.classes.join(', '));
        metaDiv.textContent = metaParts.join(' · ');
        seatsBtn.title = `Check live IRCTC seat availability & fare (${activeVariant.fromStation} → ${activeVariant.toStation})`;
      };
      refreshCardMeta();

      const payloadFromList = Array.isArray(trainPayload.fromCodes) ? trainPayload.fromCodes : [];
      const payloadToList = Array.isArray(trainPayload.toCodes) ? trainPayload.toCodes : [];
      const isMultiCitySearch = payloadFromList.length > 1 || payloadToList.length > 1;

      if (variants.length > 1 || (isMultiCitySearch && !tr.hasFullCityHalts)) {
        const stopsRow = document.createElement('div');
        stopsRow.className = 'stop-chips-row';

        const rebuildStopsChips = (currVariants, showExpandBtn) => {
          stopsRow.replaceChildren();
          const lbl = document.createElement('span');
          lbl.className = 'stop-chips-label';
          lbl.textContent = 'Terminals:';
          stopsRow.appendChild(lbl);

          const sameOrigin = currVariants.every((v) => v.fromStation === currVariants[0].fromStation);
          const sameDest = currVariants.every((v) => v.toStation === currVariants[0].toStation);

          currVariants.forEach((v) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            const isAct =
              v.fromStation === activeVariant.fromStation && v.toStation === activeVariant.toStation;
            chip.className = `stop-chip ${isAct ? 'active' : ''}`.trim();
            chip.textContent =
              currVariants.length === 1
                ? payloadToList.length > 1
                  ? v.toStation
                  : v.fromStation
                : sameOrigin
                ? v.toStation
                : sameDest
                ? v.fromStation
                : `${v.fromStation}→${v.toStation}`;
            chip.title = `${v.fromStation} (${v.depTime}) → ${v.toStation} (${v.arrTime})`;
            chip.addEventListener('click', () => {
              activeVariant = v;
              stopsRow.querySelectorAll('.stop-chip').forEach((b) => b.classList.remove('active'));
              chip.classList.add('active');
              refreshCardMeta();
            });
            stopsRow.appendChild(chip);
          });

          if (showExpandBtn) {
            const moreBtn = document.createElement('button');
            moreBtn.type = 'button';
            moreBtn.className = 'stop-chip';
            moreBtn.textContent = '+ City Stops';
            moreBtn.title = 'Load all city halts where this train stops';
            moreBtn.addEventListener('click', async () => {
              moreBtn.disabled = true;
              moreBtn.textContent = '...';
              const res = await fetchAndCacheTrainSchedule(tr.trainNumber).catch(() => ({ ok: false }));
              if (res && res.ok && res.schedule) {
                const enriched = enrichSingleTrainWithCityHalts(tr, payloadFromList, payloadToList);
                tr.variants = enriched.variants;
                tr.hasFullCityHalts = true;
                knownTrainsByNumber.set(tr.trainNumber, tr);
                const matchAct =
                  enriched.variants.find(
                    (x) => x.fromStation === activeVariant.fromStation && x.toStation === activeVariant.toStation
                  ) || enriched.variants[0];
                activeVariant = matchAct;
                refreshCardMeta();
                rebuildStopsChips(enriched.variants, false);
              } else {
                moreBtn.remove();
              }
            });
            stopsRow.appendChild(moreBtn);
          }
        };

        rebuildStopsChips(variants, isMultiCitySearch && !tr.hasFullCityHalts);
        infoCol.appendChild(stopsRow);
      }

      const classPickerHost = document.createElement('div');
      classPickerHost.className = 'train-class-picker hidden';

      const liveSeatsHost = document.createElement('div');
      liveSeatsHost.className = 'train-class-picker hidden';

      seatsBtn.addEventListener('click', async () => {
        const current = readFormAsPlan();
        const probeDate =
          (trainPayload.isoDate && isoToDdMmYyyy(trainPayload.isoDate)) ||
          current.travelDate ||
          isoToDdMmYyyy(renderClock.tomorrowIso);
        seatsBtn.disabled = true;
        seatsBtn.textContent = 'Checking...';
        try {
          await autoAnnounceLiveSeatsForSelection({
            trainMeta: tr,
            fromStation: activeVariant.fromStation,
            toStation: activeVariant.toStation,
            travelDate: probeDate,
            quota: current.quota || 'GENERAL',
            selectedClass: requestedClass || sessionRequestedClass || '',
            cardStatusHost: liveSeatsHost,
            announceInChat: false
          });
        } finally {
          seatsBtn.disabled = false;
          seatsBtn.textContent = '🔎 Seats';
        }
      });

      const loadTrainRouteOntoForm = (explicitCls = '') => {
        listWrap.querySelectorAll('.train-card').forEach((c) => {
          c.classList.remove('selected');
          const otherPicker = c.querySelector('.train-class-picker');
          if (otherPicker && otherPicker !== classPickerHost) otherPicker.classList.add('hidden');
        });
        card.classList.add('selected');

        const current = readFormAsPlan();
        let nextClass = explicitCls || current.travelClass;
        if (explicitCls && tr.classes && tr.classes.length > 0 && !tr.classes.includes(explicitCls)) {
          const prefOrder =
            explicitCls === 'SL' || explicitCls === '2S'
              ? ['SL', '2S', '3E', '3A', 'CC', '2A', '1A', 'EC']
              : ['3A', '3E', '2A', 'CC', 'SL', '1A', 'EC', '2S'];
          nextClass = prefOrder.find((c) => tr.classes.includes(c)) || tr.classes[0];
        }

        const nextPlan = {
          ...current,
          trainNumber: tr.trainNumber,
          fromStation: activeVariant.fromStation,
          toStation: activeVariant.toStation,
          travelClass: nextClass
        };
        fillFormFromPlan(nextPlan);
        queueDraftSave();

        let autoModeInfo = null;
        if (window.VandeWatchdogUI) {
          autoModeInfo = window.VandeWatchdogUI.setSelectedTrainMeta({
            trainNumber: tr.trainNumber,
            trainName: tr.trainName,
            fromStation: activeVariant.fromStation,
            toStation: activeVariant.toStation,
            depTime: activeVariant.depTime,
            boardingDayNumber: activeVariant.boardingDayNumber || 1,
            forceAutoMode: true,
            silentAutoModeToast: true
          });
        }
        return { nextClass, autoModeInfo };
      };

      const executeCardWatchdogArm = async (chosenCls) => {
        if (!window.VandeWatchdogUI) {
          showToast('Watchdog UI is still loading.', true);
          return;
        }
        const current = readFormAsPlan();
        const isoDate = trainPayload.isoDate || anyDateToIso(current.travelDate);
        if (!isoDate) {
          showToast('Pick a Journey Date on the right before arming Watchdog.', true);
          return;
        }
        watchBtn.disabled = true;
        try {
          const trip = await window.VandeWatchdogUI.armSingleTrip({
            trainNumber: tr.trainNumber,
            trainName: tr.trainName,
            fromStation: activeVariant.fromStation,
            toStation: activeVariant.toStation,
            boardingDate: isoDate,
            depTime: activeVariant.depTime,
            boardingDayNumber: activeVariant.boardingDayNumber || 1,
            travelClass: chosenCls
          });
          if (trip) {
            showToast(`Cloud Watchdog armed for ${trip.trainNo} (${trip.travelClass} · ${trip.quota}) → ${trip.alertEmail}`);
          }
        } catch (err) {
          showToast(err.message, true);
        } finally {
          watchBtn.disabled = false;
        }
      };

      const openCardClassPrompt = (forWatchdog = false) => {
        pendingClassConfirmation = true;
        saveChatSession();
        const curQuota = readFormAsPlan().quota;
        renderInlineClassPicker(classPickerHost, {
          trainMeta: tr,
          activeQuota: curQuota,
          promptHtmlText: forWatchdog
            ? `🔔 Which class do you want to watch on #${tr.trainNumber}? (sets 10 AM AC vs 11 AM SL Tatkal alert)`
            : `🎯 Which class do you want for #${tr.trainNumber} (${activeVariant.fromStation} → ${activeVariant.toStation})?`,
          onPickClass: async (pickedCls, headEl) => {
            lockExplicitTravelClass(pickedCls, { silentToast: true });
            const { nextClass, autoModeInfo } = loadTrainRouteOntoForm(pickedCls);
            if (nextClass !== pickedCls) {
              lockExplicitTravelClass(nextClass, { silentToast: true });
            }
            selectBtn.textContent = `✓ ${nextClass}`;
            refreshCardMeta();
            headEl.textContent = `✓ Class locked: ${CLASS_DISPLAY_LABELS[nextClass] || nextClass} (tap another chip to switch)`;

            if (forWatchdog) {
              await executeCardWatchdogArm(nextClass);
            } else {
              const dayNote =
                Number(activeVariant.boardingDayNumber || 1) > 1
                  ? ` (Day-${activeVariant.boardingDayNumber} shift!)`
                  : '';
              const modeNote =
                autoModeInfo && autoModeInfo.opensToday
                  ? autoModeInfo.mode === 'ARP'
                    ? ' · Mode → ARP (opens 8 AM today)'
                    : ' · Mode → NORMAL (past 8 AM)'
                  : '';
              showToast(
                `Selected ${tr.trainNumber} (${activeVariant.fromStation} → ${activeVariant.toStation}, ${nextClass})${dayNote}${modeNote}`
              );
              const curAfterPick = readFormAsPlan();
              await autoAnnounceLiveSeatsForSelection({
                trainMeta: tr,
                fromStation: activeVariant.fromStation,
                toStation: activeVariant.toStation,
                travelDate:
                  (trainPayload.isoDate && isoToDdMmYyyy(trainPayload.isoDate)) || curAfterPick.travelDate,
                quota: curAfterPick.quota,
                selectedClass: nextClass,
                cardStatusHost: liveSeatsHost,
                announceInChat: true
              });
            }
          }
        });
      };

      const watchBtn = document.createElement('button');
      watchBtn.type = 'button';
      watchBtn.className = 'btn-saffron train-select-btn';
      watchBtn.textContent = '🔔';
      watchBtn.title = 'Arm Cloud Watchdog email alert for this train';
      watchBtn.addEventListener('click', async () => {
        if (!window.VandeWatchdogUI) {
          showToast('Watchdog UI is still loading.', true);
          return;
        }
        const current = readFormAsPlan();
        const isoDate = trainPayload.isoDate || anyDateToIso(current.travelDate);
        if (!isoDate) {
          showToast('Pick a Journey Date on the right before arming Watchdog.', true);
          return;
        }
        const knownExplicitCls =
          (requestedClass && VALID_CLASSES.has(requestedClass) && requestedClass) ||
          (sessionRequestedClass && VALID_CLASSES.has(sessionRequestedClass) && sessionRequestedClass) ||
          '';
        if (!knownExplicitCls) {
          loadTrainRouteOntoForm('');
          selectBtn.textContent = 'Pick Class ↓';
          openCardClassPrompt(true);
          showToast(`Tap your Travel Class on #${tr.trainNumber} to arm the exact Watchdog alert!`);
          return;
        }
        await executeCardWatchdogArm(knownExplicitCls);
      });

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'btn-blue train-select-btn train-select-primary';
      selectBtn.textContent = 'Select';
      selectBtn.addEventListener('click', () => {
        const preferred =
          (requestedClass && VALID_CLASSES.has(requestedClass) && requestedClass) ||
          (sessionRequestedClass && VALID_CLASSES.has(sessionRequestedClass) && sessionRequestedClass) ||
          '';

        if (!preferred) {
          loadTrainRouteOntoForm('');
          selectBtn.textContent = 'Pick Class ↓';
          openCardClassPrompt(false);
          showToast(`Train #${tr.trainNumber} loaded — please choose your travel class on the card!`);
          return;
        }

        pendingClassConfirmation = false;
        const { nextClass, autoModeInfo } = loadTrainRouteOntoForm(preferred);
        if (nextClass !== sessionRequestedClass) {
          lockExplicitTravelClass(nextClass, { silentToast: true });
        }
        classPickerHost.classList.add('hidden');
        selectBtn.textContent = `✓ ${nextClass}`;

        const dayNote =
          Number(activeVariant.boardingDayNumber || 1) > 1
            ? ` (Day-${activeVariant.boardingDayNumber} shift!)`
            : '';
        const modeNote =
          autoModeInfo && autoModeInfo.opensToday
            ? autoModeInfo.mode === 'ARP'
              ? ' · Mode → ARP (opens 8 AM today)'
              : ' · Mode → NORMAL (past 8 AM)'
            : '';
        showToast(
          `Selected ${tr.trainNumber} (${activeVariant.fromStation} → ${activeVariant.toStation}, ${nextClass})${dayNote}${modeNote}`
        );
        const curAfterSelect = readFormAsPlan();
        autoAnnounceLiveSeatsForSelection({
          trainMeta: tr,
          fromStation: activeVariant.fromStation,
          toStation: activeVariant.toStation,
          travelDate:
            (trainPayload.isoDate && isoToDdMmYyyy(trainPayload.isoDate)) || curAfterSelect.travelDate,
          quota: curAfterSelect.quota,
          selectedClass: nextClass,
          cardStatusHost: liveSeatsHost,
          announceInChat: true
        });
      });

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'train-card-actions';
      actionsDiv.append(seatsBtn, watchBtn, selectBtn);

      topRow.append(timeCol, infoCol, actionsDiv);
      card.append(topRow, classPickerHost, liveSeatsHost);

      if (
        !restoringChatBubble &&
        trainPayload.trains.length === 1 &&
        !requestedClass &&
        !sessionRequestedClass &&
        readFormAsPlan().trainNumber === String(tr.trainNumber || '').trim()
      ) {
        card.classList.add('selected');
        selectBtn.textContent = 'Pick Class ↓';
        openCardClassPrompt(false);
      }

      listWrap.appendChild(card);
    }

    div.appendChild(listWrap);

    const srcForConn =
      (Array.isArray(trainPayload.fromCodes) && trainPayload.fromCodes[0]) ||
      trainPayload.trains[0].fromStation;
    const dstForConn =
      (Array.isArray(trainPayload.toCodes) && trainPayload.toCodes[0]) ||
      trainPayload.trains[0].toStation;
    const dateForConn = trainPayload.isoDate || anyDateToIso(readFormAsPlan().travelDate);

    if (srcForConn && dstForConn && dateForConn) {
      const splitBtn = document.createElement('button');
      splitBtn.type = 'button';
      splitBtn.className = 'btn-sm btn-light';
      splitBtn.style.marginTop = '10px';
      splitBtn.style.width = '100%';
      splitBtn.textContent = `🔀 Direct Waitlisted? Find 1-Stop Connecting Trains (${srcForConn} → ${dstForConn})`;
      splitBtn.addEventListener('click', async () => {
        splitBtn.disabled = true;
        splitBtn.textContent = 'Scanning junction transfers...';
        try {
          const res = await fetchConnectingJourneys(
            srcForConn,
            dstForConn,
            dateForConn,
            trainPayload.suggestedHubs || []
          );
          if (!res.ok) {
            addChatBubble('err', `Connecting search failed: ${res.error}`);
            return;
          }
          if (res.connections.length === 0) {
            addChatBubble(
              'bot',
              `Checked intermediate junctions [${res.hubsChecked.join(', ')}] for ${srcForConn} → ${dstForConn} on ${dateForConn}, and found no 90m–6h transfers.`
            );
            return;
          }
          addChatBubble(
            'bot',
            `Found ${res.connections.length} split-journey option(s) for ${srcForConn} → ${dstForConn}. Load each leg to book or watch both legs in one click:`,
            {
              connections: res.connections,
              hubsChecked: res.hubsChecked,
              requestedClass: requestedClass || sessionRequestedClass
            }
          );
        } catch (err) {
          addChatBubble('err', `Connecting search error: ${err.message}`);
        } finally {
          splitBtn.disabled = false;
          splitBtn.textContent = `🔀 Direct Waitlisted? Find 1-Stop Connecting Trains (${srcForConn} → ${dstForConn})`;
        }
      });
      div.appendChild(splitBtn);
    }
  }

  if (trainPayload && Array.isArray(trainPayload.connections) && trainPayload.connections.length > 0) {
    const hubsLabel =
      Array.isArray(trainPayload.hubsChecked) && trainPayload.hubsChecked.length > 0
        ? ` via [${trainPayload.hubsChecked.join(', ')}]`
        : '';
    const hdr = document.createElement('div');
    hdr.className = 'train-list-header';
    hdr.textContent = `${trainPayload.connections.length} Split-Journey Option(s)${hubsLabel}`;
    div.appendChild(hdr);

    const connWrap = document.createElement('div');
    connWrap.className = 'train-cards';

    for (const conn of trainPayload.connections) {
      const card = document.createElement('div');
      card.className = 'conn-card';

      const head = document.createElement('div');
      head.className = 'conn-head';
      head.innerHTML = `
        <span>🔀 Via ${conn.hub}</span>
        <span>Total: ${conn.totalDurationText || '--'}</span>
      `;

      const l1 = conn.leg1;
      const l2 = conn.leg2;
      const l1Shift =
        Number(l1.boardingDayNumber) > 1
          ? ` <span class="wd-badge-shift">Day-${l1.boardingDayNumber}</span>`
          : '';
      const l2Shift =
        Number(l2.boardingDayNumber) > 1
          ? ` <span class="wd-badge-shift">Day-${l2.boardingDayNumber}</span>`
          : '';

      const leg1El = document.createElement('div');
      leg1El.className = 'conn-leg';
      leg1El.innerHTML = `
        <div><strong>Leg 1:</strong> ${l1.trainNumber} · ${l1.trainName}${l1Shift}</div>
        <div class="train-meta">${l1.fromStation} (${l1.depTime}) → ${l1.toStation} (${l1.arrTime}) · ${l1.boardingDate} · ${l1.duration || ''}</div>
      `;

      const layoverEl = document.createElement('div');
      layoverEl.className = `conn-layover ${conn.layoverMins < 150 ? 'tight' : ''}`.trim();
      layoverEl.textContent = `⏳ Layover at ${conn.hub}: ${conn.layoverText} · ${conn.bufferRating}`;

      const leg2El = document.createElement('div');
      leg2El.className = 'conn-leg';
      leg2El.innerHTML = `
        <div><strong>Leg 2:</strong> ${l2.trainNumber} · ${l2.trainName}${l2Shift}</div>
        <div class="train-meta">${l2.fromStation} (${l2.depTime}) → ${l2.toStation} (${l2.arrTime}) · ${l2.boardingDate} · ${l2.duration || ''}</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'conn-actions';

      const connClassPicker = document.createElement('div');
      connClassPicker.className = 'train-class-picker hidden';

      const promptConnClass = (targetLeg, labelText, onChosen) => {
        pendingClassConfirmation = true;
        renderInlineClassPicker(connClassPicker, {
          trainMeta: targetLeg,
          activeQuota: readFormAsPlan().quota,
          promptHtmlText: labelText,
          onPickClass: async (pickedCls, headEl) => {
            lockExplicitTravelClass(pickedCls, { silentToast: true });
            headEl.textContent = `✓ Class locked: ${CLASS_DISPLAY_LABELS[pickedCls] || pickedCls}`;
            await onChosen(pickedCls);
          }
        });
      };

      const loadL1Btn = document.createElement('button');
      loadL1Btn.type = 'button';
      loadL1Btn.className = 'btn-sm btn-blue';
      loadL1Btn.textContent = 'Load Leg 1';
      loadL1Btn.addEventListener('click', () => {
        const hasCls = loadLegIntoForm(l1, requestedClass);
        if (!hasCls) {
          promptConnClass(l1, `🎯 Which class for Leg 1 (#${l1.trainNumber})?`, (cls) => {
            loadLegIntoForm(l1, cls);
            showToast(`Loaded Leg 1: ${l1.trainNumber} (${l1.fromStation} → ${l1.toStation}, ${cls})`);
          });
          showToast(`Leg 1 (#${l1.trainNumber}) loaded — choose your travel class below!`);
          return;
        }
        connClassPicker.classList.add('hidden');
        showToast(`Loaded Leg 1: ${l1.trainNumber} (${l1.fromStation} → ${l1.toStation})`);
      });

      const loadL2Btn = document.createElement('button');
      loadL2Btn.type = 'button';
      loadL2Btn.className = 'btn-sm btn-light';
      loadL2Btn.textContent = 'Load Leg 2';
      loadL2Btn.addEventListener('click', () => {
        const hasCls = loadLegIntoForm(l2, requestedClass);
        if (!hasCls) {
          promptConnClass(l2, `🎯 Which class for Leg 2 (#${l2.trainNumber})?`, (cls) => {
            loadLegIntoForm(l2, cls);
            showToast(`Loaded Leg 2: ${l2.trainNumber} (${l2.fromStation} → ${l2.toStation}, ${cls})`);
          });
          showToast(`Leg 2 (#${l2.trainNumber}) loaded — choose your travel class below!`);
          return;
        }
        connClassPicker.classList.add('hidden');
        showToast(`Loaded Leg 2: ${l2.trainNumber} (${l2.fromStation} → ${l2.toStation})`);
      });

      const armBothConnLegs = async (chosenCls) => {
        if (!window.VandeWatchdogUI) return;
        watchBothBtn.disabled = true;
        watchBothBtn.textContent = 'Arming...';
        try {
          const ok = await window.VandeWatchdogUI.armConnectingJourney(conn, chosenCls);
          if (ok) showToast(`Cloud Watchdog armed for both legs via ${conn.hub} (${chosenCls})!`);
        } catch (err) {
          showToast(err.message, true);
        } finally {
          watchBothBtn.disabled = false;
          watchBothBtn.textContent = '🔔 Watch Both Legs';
        }
      };

      const watchBothBtn = document.createElement('button');
      watchBothBtn.type = 'button';
      watchBothBtn.className = 'btn-sm btn-saffron';
      watchBothBtn.textContent = '🔔 Watch Both Legs';
      watchBothBtn.addEventListener('click', async () => {
        if (!window.VandeWatchdogUI) return;
        const explicitCls = requestedClass || sessionRequestedClass || '';
        if (!explicitCls) {
          promptConnClass(
            l1,
            `🔔 Pick travel class to watch both legs via ${conn.hub}:`,
            async (cls) => {
              await armBothConnLegs(cls);
            }
          );
          showToast('Pick your Travel Class below to arm Watchdog for both legs!');
          return;
        }
        await armBothConnLegs(explicitCls);
      });

      actions.append(loadL1Btn, loadL2Btn, watchBothBtn);
      card.append(head, leg1El, layoverEl, leg2El, actions, connClassPicker);
      connWrap.appendChild(card);
    }

    div.appendChild(connWrap);
  }

  if (role === 'bot') {
    div.append(clarifyHost, chipsHost);
    if (trainPayload && trainPayload.advisor) {
      applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, directListWrap, trainPayload.advisor);
    }
  }

  aiChatLog.appendChild(div);

  if (role === 'user') {
    lastUserBubbleEl = div;
  }

  let sessionEntry = null;
  if (persist) {
    sessionEntry = { role, text, trainPayload: trainPayload || null };
    sessionMessages.push(sessionEntry);
    saveChatSession();
  }

  if (scroll) {
    const hasCards =
      trainPayload &&
      ((trainPayload.trains && trainPayload.trains.length > 0) ||
        (trainPayload.connections && trainPayload.connections.length > 0));
    if (role !== 'user' && lastUserBubbleEl && hasCards) {
      scrollBubbleToTop(lastUserBubbleEl);
    } else {
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    }
  }

  const updateAdvisor = (nextAdvisor) => {
    applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, directListWrap, nextAdvisor);
    if (sessionEntry) {
      sessionEntry.trainPayload = { ...(sessionEntry.trainPayload || {}), advisor: nextAdvisor };
      saveChatSession();
    }
  };

  return { div, textNode, sessionEntry, updateAdvisor };
}

function buildSystemInstruction(hasActiveTools = false) {
  const clock = getIstClockContext();
  const currentPlan = readFormAsPlan();
  const isFirstTurn = chatHistory.length === 0;

  const activeChatContext = {
    originCodes: lastFromCodes,
    destinationCodes: lastToCodes,
    classInChat: sessionRequestedClass || null,
    quotaInChat: sessionRequestedQuota || null,
    dateInChat: isFirstTurn ? null : currentPlan.travelDate || null
  };

  const compactSavedTrips = (savedTrips || []).slice(0, 10).map((t) => ({
    name: t.name,
    from: t.plan && t.plan.fromStation,
    to: t.plan && t.plan.toStation,
    train: t.plan && t.plan.trainNumber,
    cls: t.plan && t.plan.travelClass
  }));

  const formContextBlock = isFirstTurn
    ? `Unconfirmed Form Draft (DO NOT copy fields into a new chat unless user asks to edit current form): ${JSON.stringify(currentPlan)}`
    : `Current Dashboard Form: ${JSON.stringify(currentPlan)}`;

  const toolGuidance = hasActiveTools
    ? `Tool Rules:
- SPECIFIC TRAIN PRIORITY (CRITICAL): Whenever the user asks about a specific 5-digit train (e.g. "Check live seats for 12951", "seats in 12951", "details of 12951") WITHOUT explicitly stating origin/destination stations in the current message, treat THAT train as the user's new focus! Do NOT force an older trip's unrelated route (like ASR->MMCT or stale form stations) onto it and do NOT reject it as WRONG_DIRECTION. Call "inspect_train_schedule" with ONLY trainNumber (omit fromStation/toStation) or call "probe_irctc_live_seats" directly for that train, and answer specifically for THAT train using its real origin -> destination (e.g. MMCT -> NDLS for 12951). Put that train's trainNumber, fromStation, and toStation into planUpdates with isNewTrip: true so the form and card reflect the exact train the user requested.
- ROUTE VERIFICATION: Pass fromStation/toStation into "inspect_train_schedule" ONLY when the user explicitly names stations in the same message (e.g. "Does 19666 go from Dhaulpur to Jaipur?") or picks a train from the current route's train list. If WRONG_DIRECTION or NO_HALT on an explicitly requested route, warn clearly and suggest direct trains.
- LIVE SEAT PROBE: Whenever the user asks for live seats, seat availability, berth status, or waitlist status (in ANY language or script), OR selects/specifies both a 5-digit train AND a travel class, ALWAYS call "probe_irctc_live_seats" for that train. If it returns ok:true, present the exact class-by-class status & fare cleanly in the user's language. If it returns ok:false, still give the train's schedule & route for THAT exact train and mention in 1 concise line why live IRCTC berth counts couldn't be read (e.g. keep the agent STOPPED or click 🔎 Seats on the train card below). NEVER output placeholder uppercase strings like SCHEDULE_FETCHED_LIVE_SEATS_PENDING.
- NEVER put raw internal error codes like "WRONG_DIRECTION" or "NO_HALT_FROM" inside "advisorTip".
- Call "save_family_nickname" when asked to save/remember a family nickname or family memory profile.`
    : `Speed Note: Do NOT invent train numbers. Set "searchTrains": true whenever both origin and destination are known and no specific 5-digit trainNumber was selected, or "wantConnecting": true if 1-stop connecting trains are requested.`;

  return `You are Vande Sisters 3.1, a proactive, fast Indian Railways IRCTC AI Agent.
Live IST Clock: Today=${clock.todayIst} | Current Time=${clock.time12h} (${clock.time24h}) | Tomorrow=${clock.tomorrowIst} | Day-After=${clock.dayAfterIst} | 60-Day ARP Opening Cutoff=${clock.arp60DayIst}
Active Chat State: ${JSON.stringify(activeChatContext)}
Saved Family Nicknames: ${JSON.stringify(familyAliases || [])}
Saved Trips: ${JSON.stringify(compactSavedTrips)}
${formContextBlock}

${toolGuidance}
Popular Named Train Reference (for fuzzy/voice/halt checks): Golden Temple Mail=12903(MMCT->ASR)/12904(ASR->MMCT), Paschim Exp=12925(MMCT->ASR)/12926(ASR->MMCT), Avantika Exp=12961(MMCT->INDB)/12962(INDB->MMCT), Mumbai Rajdhani=12951/12952, August Kranti=12953/12954, Punjab Mail=12137/12138, Sachkhand=12715/12716, Pushpak=12534/12533, Kushinagar=22538/22537, Kamayani=11071/11072, Gitanjali=12859/12860, Konkan Kanya=20111/20112, Deccan Queen=12123/12124, Kerala Exp=12625/12626, Tamil Nadu Exp=12621/12622, Karnataka Exp=12627/12628, Coromandel=12841/12842.

Agent Rules:
1. UNIVERSAL MULTILINGUAL UNDERSTANDING: Understand ANY human language, script, regional Indian language (Hindi, Hinglish, Marathi, Gujarati, Punjabi, Bengali, Tamil, Telugu, Kannada, Malayalam, Odia, Urdu), foreign language, broken grammar, shorthand, slang, voice audio (put verbatim speech in "transcript", else ""), or ticket/timetable images. Reply naturally in the user's own language/script (or Hinglish/English matching how they wrote), while ALWAYS converting station codes (e.g. "JP", "MMCT", "CSMT", "NDLS"), dates ("DD/MM/YYYY"), class codes ("3A", "2A", "SL"), and passenger names (transliterated uppercase Latin letters for IRCTC Master List matching) into canonical IRCTC format inside JSON. Set "userStatedClass": true whenever the user expressed a class in any language or script.
2. IRCTC Booking Window Intelligence (calculated from Train Origin Date = Boarding Date minus (Day - 1)):
   - 60-Day ARP opens at 08:00 AM IST, 60 days prior to train origin date. If Train Origin Date equals ${clock.arp60DayIst}, check Current Time (${clock.time12h}): before 08:00 AM IST it opens at 08:00 AM IST today (mode "ARP"); after 08:00 AM IST it ALREADY opened at 08:00 AM IST today and immediate booking is open now (mode "NORMAL").
   - Tatkal opens 1 day prior to train origin date: 10:00 AM IST for AC (2A, 3A, 3E, CC) and 11:00 AM IST for Non-AC (SL, 2S). Tatkal is NOT offered in 1A or EC, and max 4 passengers are allowed per Tatkal PNR.
   - OPTION B FOR TOMORROW: If the user books for tomorrow (${clock.tomorrowIst}) WITHOUT mentioning Tatkal, keep quota as "GENERAL" (do NOT force TATKAL), and mention in "reply" whether Tatkal is already open right now (after 10/11 AM IST) or opening today at 10/11 AM IST so they can switch if needed.
   - EXPLICIT TATKAL: If the user says "tatkal" (or "premium tatkal"), you MUST set "quota": "TATKAL" (or "PREMIUM TATKAL") in "planUpdates". If no date was given for a Tatkal booking, set "travelDate" to tomorrow ("${isoToDdMmYyyy(clock.tomorrowIso)}").
3. Semantic Separation of Human Passengers vs. Class / Food / Berth Modifiers (CRITICAL):
   - Carefully separate WHO is traveling (person names or saved Family Nicknames) from HOW they want to travel:
     * "non ac", "non-ac", "without ac", "no ac", "bina ac", "sleeper", "sl" -> set "travelClass": "SL" (Sleeper), or "2S" if sitting/chair is mentioned ("non ac sitting"). NEVER attach "NON", "AC", "WITHOUT", "SLEEPER", or berth/food words to a passenger's name! (Example: "nirmit non ac" -> passenger name is "NIRMIT" and "travelClass" is "SL").
     * Generic "ac", "with ac", "ac class", "ac ticket" (without 1A/2A/3A/CC tier specified) -> set "travelClass": "3A".
     * "without food", "no food", "skip food", "bina khana" -> set "foodPreference": "NO_FOOD".
     * Berth next to a passenger (e.g. "nirmit lower", "mom side lower") -> put "berth": "Lower" / "Side Lower" in that passenger's object, NEVER inside "name".
   - IRCTC MASTER LIST RULE: Whenever a passenger name is mentioned WITHOUT age or gender (e.g. "nirmit"), ALWAYS output \`"passengers": [{"name": "NIRMIT", "age": "", "gender": "", "berth": ""}]\` in "planUpdates" immediately! Do NOT leave "passengers" empty and do NOT ask the user to confirm age/gender to proceed, because the Chrome extension auto-selects saved passengers from their IRCTC Master List (which auto-fills Age & Gender).
   - Missing origin -> "fromStationCodes": [], "fromStation": "", "searchTrains": false; ask in "clarifyingQuestion".
   - Missing destination -> "toStationCodes": [], "toStation": "", "searchTrains": false; ask in "clarifyingQuestion".
   - Only set "travelClass" in "planUpdates" if explicitly requested (including "non ac" -> "SL" or generic "ac" -> "3A"); otherwise "".
   - Set "isNewTrip": true for a brand-new trip request.
4. Multi-terminal cities — include primary express terminals and leave "fromStation"/"toStation" as "" in "planUpdates":
   - Mumbai: ["CSMT","MMCT","LTT","BDTS","DR","DDR","BVI","ADH","TNA","KYN","PNVL","BSR"]
   - Delhi: ["NDLS","NZM","ANVT","DEE","DLI"]
   - Kolkata: ["HWH","SDAH","KOAA"]
   - Bengaluru: ["SBC","YPR","SMVB"]
   - Chennai: ["MAS","MS"]
   - Hyderabad: ["SC","HYB","KCG"]
   - Single-station city/named terminal (e.g. Jaipur -> ["JP"], Pune -> ["PUNE"], Dhaulpur -> ["DHO"]): pass 1-element array and set that code in "planUpdates".
5. When both stations are known, include 2-3 intermediate junction codes in "suggestedHubs".
6. If user selects a train from lastShownTrains (or verified train), set "trainNumber", single "fromStation", single "toStation" in "planUpdates" and "searchTrains": false. CRITICAL CLASS PROMPT RULE: If "classInChat" in Active Chat State is null AND the user did NOT explicitly state a class in this message, leave "travelClass": "" in "planUpdates", ask which class they want in "clarifyingQuestion", and list one-tap options like ["Set class to 3A", "Set class to 2A", "Set class to SL", "Set class to 3E"] in "suggestedReplies".
7. Allowed "planUpdates" fields (include ONLY changed/stated fields):
   mode ("NORMAL"|"ARP"), quota ("GENERAL"|"TATKAL"|"PREMIUM TATKAL"|"LADIES"|"LOWER BERTH/SR.CITIZEN"), travelDate ("DD/MM/YYYY"), fromStation, toStation, trainNumber, travelClass ("SL"|"3E"|"3A"|"2A"|"1A"|"CC"|"EC"|"2S"|""), backupClass, paymentMethod ("QR_SCAN"|"CREDIT_CARD"|"NETBANKING"|"E_WALLET"), netbankingBank, foodPreference ("WANT_FOOD"|"NO_FOOD"), reservationChoice ("", "Book, only if all berths are allotted in same coach.", "Book, only if at least 1 lower berth is allotted.", "Book, only if 2 lower berths are allotted."), passengers ([{ "name": "UPPERCASE NAME", "age": "", "gender": "", "berth": "" }]).

Return ONLY valid JSON:
{"transcript":"","reply":"","userStatedClass":false,"advisorTip":"","recommendedTrainNumber":"","analystVerdict":"","clarifyingQuestion":"","suggestedReplies":[],"isNewTrip":false,"applyToForm":true,"searchTrains":false,"wantConnecting":false,"fromStationCodes":[],"toStationCodes":[],"suggestedHubs":[],"planUpdates":{}}`;
}

function extractJsonObject(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const asValidObj = (val) => (val && typeof val === 'object' && !Array.isArray(val) ? val : null);

  try {
    const direct = asValidObj(JSON.parse(trimmed));
    if (direct) return direct;
  } catch (_) {}

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const openFence = !fenced ? trimmed.match(/```(?:json)?\s*(\{[\s\S]*)$/i) : null;
  const source =
    fenced && fenced[1]
      ? fenced[1].trim()
      : openFence && openFence[1]
      ? openFence[1].trim()
      : trimmed;

  if (source !== trimmed) {
    try {
      const fromFence = asValidObj(JSON.parse(source));
      if (fromFence) return fromFence;
    } catch (_) {}
  }

  const start = source.indexOf('{');
  if (start === -1) return null;

  const chars = [];
  const stack = [];
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
        chars.push(ch);
      } else if (ch === '\\') {
        escaped = true;
        chars.push(ch);
      } else if (ch === '"') {
        inString = false;
        chars.push(ch);
      } else if (ch === '\n') {
        chars.push('\\n');
      } else if (ch === '\r') {
        chars.push('\\r');
      } else if (ch === '\t') {
        chars.push('\\t');
      } else {
        chars.push(ch);
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      chars.push(ch);
      continue;
    }

    if (ch === '{') {
      stack.push('}');
      chars.push(ch);
    } else if (ch === '[') {
      stack.push(']');
      chars.push(ch);
    } else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
        chars.push(ch);
        if (stack.length === 0) break;
      } else if (
        ch === '}' &&
        stack.length >= 2 &&
        stack[stack.length - 1] === ']' &&
        stack[stack.length - 2] === '}'
      ) {
        const rest = source.slice(i + 1).trimStart();
        if (!rest.startsWith(']')) {
          chars.push(']');
          stack.pop();
          stack.pop();
          chars.push('}');
          if (stack.length === 0) break;
        }
      }
    } else {
      chars.push(ch);
    }
  }

  if (inString) {
    if (escaped) chars.push('\\');
    chars.push('"');
  }
  while (stack.length > 0) {
    chars.push(stack.pop());
  }

  const candidate = chars.join('');
  for (const attempt of [candidate, candidate.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      const obj = asValidObj(JSON.parse(attempt));
      if (obj) return obj;
    } catch (_) {}
  }

  return null;
}

function salvageBrokenJsonPayload(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const looksLikeSchemaJson =
    /^(?:```(?:json)?\s*)?\{/i.test(trimmed) ||
    /"(?:reply|planUpdates|searchTrains|fromStationCodes)"\s*:/.test(trimmed);

  if (!looksLikeSchemaJson) return null;

  const replyMatch = trimmed.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)"/);
  let cleanReply = 'I processed your trip request — please check the form or try once more.';
  if (replyMatch && replyMatch[1]) {
    try {
      cleanReply = JSON.parse(`"${replyMatch[1]}"`);
    } catch (_) {
      cleanReply = replyMatch[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
  }

  return { transcript: '', reply: cleanReply, applyToForm: false, searchTrains: false };
}

function enforceDeterministicAgentRules(
  updates,
  localIntent,
  treatAsNewTrip,
  isFirstChatTurn,
  options = {}
) {
  const { isOptimisticPreview = false } = options;
  const next = updates && typeof updates === 'object' ? { ...updates } : {};
  const clock = getIstClockContext();
  const currentForm = readFormAsPlan();

  if (localIntent && localIntent.explicitQuota) {
    next.quota = localIntent.explicitQuota;
  } else if (
    localIntent &&
    localIntent.relativeTag === 'TOMORROW' &&
    !localIntent.explicitQuota &&
    (treatAsNewTrip || !sessionRequestedQuota)
  ) {
    next.quota = 'GENERAL';
  }

  if (localIntent && localIntent.isoDate && (!next.travelDate || !String(next.travelDate).trim())) {
    next.travelDate = isoToDdMmYyyy(localIntent.isoDate);
  }

  if (localIntent && localIntent.explicitClass && (!next.travelClass || !String(next.travelClass).trim())) {
    next.travelClass = localIntent.explicitClass;
  }

  if (localIntent && localIntent.explicitFood && (!next.foodPreference || !String(next.foodPreference).trim())) {
    next.foodPreference = localIntent.explicitFood;
  }

  // Guard against malformed train numbers (must be 5 digits) & invalid calendar dates (e.g. 30th Feb)
  if (next.trainNumber && !/^\d{5}$/.test(String(next.trainNumber).trim())) {
    delete next.trainNumber;
  }
  if (localIntent && localIntent.malformedTrainInfo) {
    delete next.trainNumber;
  }
  if (localIntent && localIntent.invalidDateWarning) {
    delete next.travelDate;
  }

  // If user named a train (even misspelled like "goldan tempel" or "pashchim exp"), fill its 5-digit number & terminal stops
  if (
    !isOptimisticPreview &&
    localIntent &&
    localIntent.explicitTrainNo &&
    (!next.trainNumber || !String(next.trainNumber).trim())
  ) {
    next.trainNumber = localIntent.explicitTrainNo;
    if (localIntent.fuzzyTrainHit) {
      if (!next.fromStation && localIntent.fuzzyTrainHit.fromStation) {
        next.fromStation = localIntent.fuzzyTrainHit.fromStation;
      }
      if (!next.toStation && localIntent.fuzzyTrainHit.toStation) {
        next.toStation = localIntent.fuzzyTrainHit.toStation;
      }
    }
  }

  // Always scrub any railway/class/food modifier words from AI-returned passengers first
  if (Array.isArray(next.passengers) && next.passengers.length > 0) {
    next.passengers = sanitizePassengerObjects(next.passengers);
  }

  if (!Array.isArray(next.passengers) || next.passengers.length === 0) {
    if (isOptimisticPreview) {
      // During 0ms pre-AI preview, ONLY preview exact saved Family Nicknames — wait ~1s for Gemini to parse free-form human names!
      if (localIntent && Array.isArray(localIntent.aliasPassengers) && localIntent.aliasPassengers.length > 0) {
        next.passengers = sanitizePassengerObjects(localIntent.aliasPassengers);
      }
    } else if (localIntent && Array.isArray(localIntent.passengers) && localIntent.passengers.length > 0) {
      next.passengers = sanitizePassengerObjects(localIntent.passengers);
    }
  }

  // Additive passenger turns ("also add palash 24 male", "add mom too") append to existing form passengers
  if (
    !treatAsNewTrip &&
    localIntent &&
    localIntent.isAdditivePassengerTurn &&
    Array.isArray(currentForm.passengers) &&
    currentForm.passengers.length > 0 &&
    Array.isArray(next.passengers) &&
    next.passengers.length > 0
  ) {
    next.passengers = sanitizePassengerObjects([...currentForm.passengers, ...next.passengers]);
  }

  // Recall Persistent Family Memory Profile defaults (explicit prompt choices ALWAYS win over saved memory!)
  const effectivePassengersForMemory =
    Array.isArray(next.passengers) && next.passengers.length > 0
      ? next.passengers
      : !treatAsNewTrip
      ? currentForm.passengers || []
      : [];
  const matchedMemoryProfiles = getMatchedProfilesForPassengers(effectivePassengersForMemory);

  if (matchedMemoryProfiles.length > 0) {
    const hasExplicitClassNow =
      Boolean(localIntent && localIntent.explicitClass) ||
      Boolean(next.travelClass && String(next.travelClass).trim());
    if (!hasExplicitClassNow && (treatAsNewTrip || !sessionRequestedClass)) {
      const explicitProfCls = matchedMemoryProfiles.map((p) => p.preferredClass).find(Boolean);
      if (explicitProfCls) {
        next.travelClass = explicitProfCls;
      }
    }

    const hasExplicitFoodNow =
      Boolean(localIntent && localIntent.explicitFood) ||
      Boolean(next.foodPreference && String(next.foodPreference).trim());
    if (!hasExplicitFoodNow) {
      if (matchedMemoryProfiles.some((p) => p.foodPreference === 'NO_FOOD')) {
        next.foodPreference = 'NO_FOOD';
      } else if (matchedMemoryProfiles.some((p) => p.foodPreference === 'WANT_FOOD')) {
        next.foodPreference = 'WANT_FOOD';
      }
    }

    if (!next.reservationChoice) {
      const lbGuardCount = matchedMemoryProfiles.filter((p) => p.requireLowerBerthGuard).length;
      if (lbGuardCount >= 2) {
        next.reservationChoice = 'Book, only if 2 lower berths are allotted.';
      } else if (lbGuardCount === 1) {
        next.reservationChoice = 'Book, only if at least 1 lower berth is allotted.';
      }
    }
  }

  const targetQuota = String(
    next.quota || (treatAsNewTrip ? 'GENERAL' : sessionRequestedQuota || currentForm.quota || 'GENERAL')
  ).toUpperCase();
  const existingDateStr =
    (next.travelDate && String(next.travelDate).trim()) ||
    (!treatAsNewTrip && !isFirstChatTurn ? currentForm.travelDate : '');

  if (
    (targetQuota === 'TATKAL' || targetQuota === 'PREMIUM TATKAL') &&
    !existingDateStr &&
    localIntent &&
    !localIntent.isPureTimingQuestion
  ) {
    next.travelDate = isoToDdMmYyyy(clock.tomorrowIso);
    localIntent.autoDefaultedTomorrowForTatkal = true;
  }

  const resolvedIso = anyDateToIso(next.travelDate || existingDateStr || '');
  if (targetQuota === 'TATKAL' || targetQuota === 'PREMIUM TATKAL') {
    next.mode = 'NORMAL';
  } else if (resolvedIso && resolvedIso === clock.arp60DayIso) {
    next.mode = clock.nowMins < 480 ? 'ARP' : 'NORMAL';
  } else if (resolvedIso && resolvedIso < clock.arp60DayIso && !next.mode) {
    next.mode = 'NORMAL';
  }

  return next;
}

function mergeAndApplyAiUpdates(
  updates,
  fromCodes = [],
  toCodes = [],
  clearTrainIfRouteChanged = true,
  treatAsNewTrip = false
) {
  const safeUpdates = updates && typeof updates === 'object' ? updates : {};
  const current = readFormAsPlan();
  const merged = { ...current };

  if (treatAsNewTrip) {
    merged.mode = 'NORMAL';
    merged.quota = 'GENERAL';
    merged.fromStation = '';
    merged.toStation = '';
    merged.travelDate = '';
    merged.trainNumber = '';
    merged.travelClass = 'SL';
    merged.backupClass = '';
    merged.passengers = [];
    sessionRequestedQuota = '';
  }

  if (safeUpdates.mode && VALID_MODES.has(String(safeUpdates.mode).toUpperCase())) {
    merged.mode = String(safeUpdates.mode).toUpperCase();
  }
  if (safeUpdates.quota && VALID_QUOTAS.has(String(safeUpdates.quota).toUpperCase())) {
    const q = String(safeUpdates.quota).toUpperCase();
    merged.quota = q;
    sessionRequestedQuota = q;
  }

  const prevFrom = current.fromStation;
  const prevTo = current.toStation;

  const hasChosenTrain = typeof safeUpdates.trainNumber === 'string' && /^\d{5}$/.test(safeUpdates.trainNumber.trim());

  if (hasChosenTrain && typeof safeUpdates.fromStation === 'string' && safeUpdates.fromStation.trim()) {
    merged.fromStation = safeUpdates.fromStation.trim().toUpperCase();
  } else if (fromCodes.length > 1) {
    merged.fromStation = '';
  } else if (fromCodes.length === 1) {
    merged.fromStation = fromCodes[0];
  } else if (!treatAsNewTrip && typeof safeUpdates.fromStation === 'string' && safeUpdates.fromStation.trim()) {
    merged.fromStation = safeUpdates.fromStation.trim().toUpperCase();
  }

  if (hasChosenTrain && typeof safeUpdates.toStation === 'string' && safeUpdates.toStation.trim()) {
    merged.toStation = safeUpdates.toStation.trim().toUpperCase();
  } else if (toCodes.length > 1) {
    merged.toStation = '';
  } else if (toCodes.length === 1) {
    merged.toStation = toCodes[0];
  } else if (!treatAsNewTrip && typeof safeUpdates.toStation === 'string' && safeUpdates.toStation.trim()) {
    merged.toStation = safeUpdates.toStation.trim().toUpperCase();
  }

  const routeChanged =
    merged.fromStation !== prevFrom ||
    merged.toStation !== prevTo ||
    fromCodes.length > 1 ||
    toCodes.length > 1;

  if (typeof safeUpdates.trainNumber === 'string' && safeUpdates.trainNumber.trim()) {
    merged.trainNumber = safeUpdates.trainNumber.trim();
  } else if (treatAsNewTrip || (routeChanged && clearTrainIfRouteChanged)) {
    merged.trainNumber = '';
  }

  if (typeof safeUpdates.travelDate === 'string' && safeUpdates.travelDate.trim()) {
    const iso = anyDateToIso(safeUpdates.travelDate.trim());
    if (iso) merged.travelDate = isoToDdMmYyyy(iso);
  }

  if (safeUpdates.travelClass && VALID_CLASSES.has(String(safeUpdates.travelClass).toUpperCase())) {
    const explicitCls = String(safeUpdates.travelClass).toUpperCase();
    merged.travelClass = explicitCls;
    sessionRequestedClass = explicitCls;
    pendingClassConfirmation = false;
  } else if (treatAsNewTrip) {
    sessionRequestedClass = '';
    pendingClassConfirmation = true;
  } else if (hasChosenTrain && !sessionRequestedClass) {
    pendingClassConfirmation = true;
  }

  if (typeof safeUpdates.backupClass === 'string') {
    const bk = safeUpdates.backupClass.trim().toUpperCase();
    merged.backupClass = VALID_CLASSES.has(bk) ? bk : '';
  }

  if (safeUpdates.paymentMethod && VALID_PAYMENTS.has(String(safeUpdates.paymentMethod).toUpperCase())) {
    merged.paymentMethod = String(safeUpdates.paymentMethod).toUpperCase();
  }
  if (typeof safeUpdates.netbankingBank === 'string') {
    merged.netbankingBank = VALID_BANKS.has(safeUpdates.netbankingBank) ? safeUpdates.netbankingBank : '';
  }
  if (safeUpdates.foodPreference && VALID_FOOD.has(String(safeUpdates.foodPreference).toUpperCase())) {
    merged.foodPreference = String(safeUpdates.foodPreference).toUpperCase();
  }
  if (typeof safeUpdates.reservationChoice === 'string') {
    merged.reservationChoice = safeUpdates.reservationChoice;
  }

  if (Array.isArray(safeUpdates.passengers) && safeUpdates.passengers.length > 0) {
    const cleaned = sanitizePassengerObjects(safeUpdates.passengers);
    if (cleaned.length > 0) merged.passengers = cleaned;
  }

  fillFormFromPlan(merged);
  queueDraftSave();

  if (merged.trainNumber && window.VandeWatchdogUI) {
    if (knownTrainsByNumber.has(merged.trainNumber)) {
      const known = knownTrainsByNumber.get(merged.trainNumber);
      const variants = Array.isArray(known.variants) ? known.variants : [];
      const matchedVariant =
        variants.find(
          (v) =>
            (!merged.fromStation || v.fromStation === merged.fromStation) &&
            (!merged.toStation || v.toStation === merged.toStation)
        ) || known;

      window.VandeWatchdogUI.setSelectedTrainMeta({
        trainNumber: known.trainNumber,
        trainName: known.trainName,
        fromStation: matchedVariant.fromStation || merged.fromStation,
        toStation: matchedVariant.toStation || merged.toStation,
        depTime: matchedVariant.depTime,
        boardingDayNumber: matchedVariant.boardingDayNumber || 1,
        forceAutoMode: true,
        silentAutoModeToast: false
      });
    } else if (typeof window.VandeWatchdogUI.syncMetaFromFormTrain === 'function') {
      window.VandeWatchdogUI.syncMetaFromFormTrain(true);
    }
  }

  return merged;
}

// --- Hedged-Server-Compatible Gemini Caller ---
function getOrderedModelsList() {
  const now = Date.now();
  const healthy = [];
  const cooling = [];
  const total = FREE_GEMINI_MODELS.length;

  for (let offset = 0; offset < total; offset++) {
    const idx = (preferredModelIdx + offset) % total;
    const model = FREE_GEMINI_MODELS[idx];
    if ((modelCooldownUntil.get(model) || 0) > now) cooling.push(model);
    else healthy.push(model);
  }
  return [...healthy, ...cooling];
}

function markModelUsed(modelName) {
  const idx = FREE_GEMINI_MODELS.indexOf(modelName);
  if (idx !== -1) preferredModelIdx = idx;
  if (modelName) {
    modelCooldownUntil.delete(modelName);
    if (activeModelBadge) activeModelBadge.textContent = modelName;
  }
}

function getThinkingLevelForModel(modelName) {
  if (localModelThinkingMode.has(modelName)) {
    return localModelThinkingMode.get(modelName);
  }
  const m = String(modelName || '').toLowerCase();
  if (m.startsWith('gemini-4') || m.startsWith('gemini-3.8')) return 'LOW';
  return 'MINIMAL';
}

async function callGeminiRaw(apiKey, modelName, contents, options = {}) {
  const {
    systemInstructionText = buildSystemInstruction(false),
    tools = null,
    toolMode = 'AUTO',
    jsonMode = true,
    maxOutputTokens = 680,
    timeoutMs = TEXT_CALL_TIMEOUT_MS,
    modelsList = null
  } = options;

  const generationConfig = {
    temperature: 0.1,
    maxOutputTokens
  };

  if (jsonMode && (!tools || tools.length === 0)) {
    generationConfig.responseMimeType = 'application/json';
  }

  const tMode = getThinkingLevelForModel(modelName);
  if (tMode === 'MINIMAL' || tMode === 'LOW') {
    generationConfig.thinkingConfig = { thinkingLevel: tMode };
  }

  const payload = {
    systemInstruction: { parts: [{ text: systemInstructionText }] },
    contents,
    generationConfig
  };

  if (Array.isArray(tools) && tools.length > 0) {
    payload.tools = tools;
    payload.toolConfig = { functionCallingConfig: { mode: toolMode } };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let resp;
  try {
    if (IS_LOCAL_DEV) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } else {
      resp = await fetch('/api/gemini', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': getFamilyPasscode()
        },
        body: JSON.stringify({
          model: modelName,
          models: Array.isArray(modelsList) ? modelsList : getOrderedModelsList(),
          ...payload
        }),
        signal: controller.signal
      });
    }
  } catch (fetchErr) {
    clearTimeout(timer);
    if (fetchErr && fetchErr.name === 'AbortError') {
      const timeoutErr = new Error(`${modelName} timed out after ${Math.round(timeoutMs / 1000)}s`);
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw fetchErr;
  }
  clearTimeout(timer);

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (!IS_LOCAL_DEV && resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    const msg = (data && data.error && data.error.message) || `HTTP ${resp.status}`;

    if (
      IS_LOCAL_DEV &&
      resp.status === 400 &&
      tMode !== 'NONE' &&
      /thinking|level|budget|unknown name|invalid value/i.test(msg)
    ) {
      const nextMode = tMode === 'MINIMAL' ? 'LOW' : 'NONE';
      localModelThinkingMode.set(modelName, nextMode);
      return callGeminiRaw(apiKey, modelName, contents, options);
    }

    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }

  const serverUsedModel =
    (data && data._activeModel) || resp.headers.get('X-Active-Gemini-Model') || modelName;
  markModelUsed(serverUsedModel);
  return data;
}

function extractTextFromCandidateData(data) {
  const parts =
    (data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts) ||
    [];
  const textParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
  return (textParts.length > 0 ? textParts : parts).map((p) => p.text || '').join('\n');
}

async function callGeminiWithFallback(
  apiKey,
  contents,
  customSystemInstruction = null,
  quietRetry = false,
  extraOpts = {}
) {
  const ordered = getOrderedModelsList();

  if (!IS_LOCAL_DEV) {
    const data = await callGeminiRaw(apiKey, ordered[0], contents, {
      systemInstructionText: customSystemInstruction || buildSystemInstruction(false),
      tools: null,
      jsonMode: true,
      modelsList: ordered,
      ...extraOpts
    });
    return extractTextFromCandidateData(data);
  }

  let lastErr = null;
  for (let i = 0; i < ordered.length; i++) {
    const model = ordered[i];
    try {
      if (i > 0 && !quietRetry) {
        aiSendBtn.textContent = `Switching model (${i + 1}/${ordered.length})...`;
        updateThinkingBubble('⚡ Switching to fastest available AI model...');
      }
      const data = await callGeminiRaw(apiKey, model, contents, {
        systemInstructionText: customSystemInstruction || buildSystemInstruction(false),
        tools: null,
        jsonMode: true,
        timeoutMs: 4800,
        ...extraOpts
      });
      return extractTextFromCandidateData(data);
    } catch (err) {
      lastErr = err;
      if (err.status === 401 || err.status === 403) throw err;
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
    }
  }
  throw lastErr || new Error('All free Gemini models are temporarily busy.');
}

async function runAgentLoop(apiKey, initialContents, activeTools, timeoutMs, onStatus) {
  const workingContents = [...initialContents];
  const toolTraces = [];
  const sysText = buildSystemInstruction(true);
  const ordered = getOrderedModelsList();

  for (let step = 0; step <= MAX_AGENT_TOOL_STEPS; step++) {
    const forceFinalAnswer = step === MAX_AGENT_TOOL_STEPS;
    const data = await callGeminiRaw(apiKey, ordered[0], workingContents, {
      systemInstructionText: sysText,
      tools: forceFinalAnswer ? null : activeTools,
      toolMode: forceFinalAnswer ? 'NONE' : 'AUTO',
      jsonMode: forceFinalAnswer,
      modelsList: ordered,
      timeoutMs
    });

    const candidateContent =
      data && data.candidates && data.candidates[0] && data.candidates[0].content;
    const parts = Array.isArray(candidateContent && candidateContent.parts)
      ? candidateContent.parts
      : [];
    const fnCallParts = parts.filter((p) => p && p.functionCall && p.functionCall.name);

    if (fnCallParts.length === 0 || forceFinalAnswer) {
      return { rawText: extractTextFromCandidateData(data), toolTraces };
    }

    workingContents.push(candidateContent);

    const outcomes = await Promise.all(
      fnCallParts.map((part) => {
        const fc = part.functionCall;
        const args = fc.args && typeof fc.args === 'object' ? fc.args : {};
        return executeAgentTool(fc.name, args, onStatus).then((outcome) => ({ name: fc.name, outcome }));
      })
    );

    const responseParts = [];
    for (const { name, outcome } of outcomes) {
      if (outcome && outcome.trace) toolTraces.push(outcome.trace);
      responseParts.push({
        functionResponse: {
          name,
          response: (outcome && outcome.result) || { ok: false, error: 'Empty tool response' }
        }
      });
    }

    workingContents.push({ role: 'user', parts: responseParts });
    if (onStatus) onStatus('Finalizing answer...');
  }

  return { rawText: '', toolTraces };
}

async function callGeminiSmart(apiKey, contents, activeTools, hasMedia, onStatus) {
  const timeoutMs = hasMedia ? MEDIA_CALL_TIMEOUT_MS : TEXT_CALL_TIMEOUT_MS;

  if (!activeTools || activeTools.length === 0) {
    const rawText = await callGeminiWithFallback(apiKey, contents, buildSystemInstruction(false), false, {
      timeoutMs,
      maxOutputTokens: 650
    });
    return { rawText, toolTraces: [] };
  }

  try {
    return await runAgentLoop(apiKey, contents, activeTools, timeoutMs, onStatus);
  } catch (err) {
    if (err.status === 401 || err.status === 403) throw err;
    const fallbackRaw = await callGeminiWithFallback(apiKey, contents, buildSystemInstruction(false), false, {
      timeoutMs
    });
    return { rawText: fallbackRaw, toolTraces: [] };
  }
}

function summarizeTrainsForContext(trains) {
  return (trains || []).slice(0, 10).map((t) => ({
    no: t.trainNumber,
    name: t.trainName,
    from: t.fromStation,
    to: t.toStation,
    dep: t.depTime,
    arr: t.arrTime,
    dur: t.duration,
    day: t.boardingDayNumber || 1,
    special: Boolean(t.isSpecial),
    classes: t.classes || []
  }));
}

function buildCompactHistorySnapshot(parsed, toolTraces, compactTrains = null) {
  const compact = {
    reply: parsed.reply || '',
    fromStationCodes: parsed.fromStationCodes || [],
    toStationCodes: parsed.toStationCodes || [],
    planUpdates: parsed.planUpdates || {}
  };
  if (parsed.recommendedTrainNumber) compact.recommendedTrainNumber = parsed.recommendedTrainNumber;
  if (toolTraces && toolTraces.length > 0) compact.toolsUsed = toolTraces.map((t) => t.label);
  if (compactTrains) compact.lastShownTrains = compactTrains;
  return compact;
}

function attachSearchContextToLastModelTurn(compactTrains, advisor = null) {
  for (let i = chatHistory.length - 1; i >= 0; i--) {
    if (chatHistory[i].role === 'model' && chatHistory[i].parts && chatHistory[i].parts[0]) {
      try {
        const obj = JSON.parse(chatHistory[i].parts[0].text || '{}');
        obj.lastShownTrains = compactTrains;
        if (advisor) {
          obj.analystPick = advisor.topTrainNo || '';
          obj.analystVerdict = advisor.verdict || '';
        }
        chatHistory[i].parts[0].text = JSON.stringify(obj);
        saveChatSession();
      } catch (_) {}
      break;
    }
  }
}

// --- Instant Optimistic Form Sync + Parallel Fast-Cutover Execution ---
async function runGeminiAndHandleResponse(
  userParts,
  displayMsg,
  isVoice = false,
  rawPromptText = '',
  hasImage = false
) {
  const geminiKey = IS_LOCAL_DEV ? getGeminiKey() : '';
  const isFirstChatTurn = chatHistory.length === 0;
  const prevRouteWasIncomplete = lastFromCodes.length === 0 || lastToCodes.length === 0;
  const clock = getIstClockContext();

  turnSearchCache = { directSearch: null, connectingSearch: null, inspectedTrain: null, probedTrain: null };

  if (rawPromptText) {
    warmTrainSchedulesInBackground(rawPromptText);
  }

  const localIntent =
    !isVoice && !hasImage && rawPromptText
      ? parseLocalRailwayIntent(rawPromptText, clock)
      : {
          fromCodes: [],
          toCodes: [],
          fromLabel: '',
          toLabel: '',
          isoDate: '',
          relativeTag: '',
          explicitQuota: '',
          explicitClass: '',
          explicitFood: '',
          explicitTrainNo: '',
          passengers: [],
          aliasPassengers: [],
          hasTrainNo: false,
          wantsConnecting: false,
          isPureTimingQuestion: false
        };

  let specFrom = localIntent.fromCodes;
  let specTo = localIntent.toCodes;
  if (specFrom.length === 0 && !isFirstChatTurn && lastFromCodes.length > 0 && specTo.length > 0) {
    specFrom = lastFromCodes;
  }
  if (specTo.length === 0 && !isFirstChatTurn && lastToCodes.length > 0 && specFrom.length > 0) {
    specTo = lastToCodes;
  }

  const currentFormBefore = readFormAsPlan();
  const specIsoDate =
    localIntent.isoDate ||
    (localIntent.explicitQuota === 'TATKAL' || localIntent.explicitQuota === 'PREMIUM TATKAL'
      ? !isFirstChatTurn && currentFormBefore.travelDate
        ? anyDateToIso(currentFormBefore.travelDate)
        : clock.tomorrowIso
      : !isFirstChatTurn && currentFormBefore.travelDate
      ? anyDateToIso(currentFormBefore.travelDate)
      : '');

  // 0ms Instant Form Sync: preview deterministic stations/date/class/quota/nicknames immediately while Gemini parses human names
  const hasOptimisticFormSignal =
    !localIntent.isPureTimingQuestion &&
    !localIntent.hasTrainNo &&
    (specFrom.length > 0 ||
      specTo.length > 0 ||
      Boolean(localIntent.isoDate) ||
      Boolean(localIntent.explicitQuota) ||
      Boolean(localIntent.explicitClass) ||
      Boolean(localIntent.explicitFood) ||
      (Array.isArray(localIntent.aliasPassengers) && localIntent.aliasPassengers.length > 0));

  if (hasOptimisticFormSignal) {
    const optimisticNewTrip =
      (isFirstChatTurn && (specFrom.length > 0 || specTo.length > 0 || Boolean(localIntent.isoDate))) ||
      (localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0);
    const previewUpdates = enforceDeterministicAgentRules(
      {},
      localIntent,
      optimisticNewTrip,
      isFirstChatTurn,
      { isOptimisticPreview: true }
    );
    mergeAndApplyAiUpdates(previewUpdates, specFrom, specTo, true, optimisticNewTrip);
  }

  let speculativeRailPromise = null;
  let speculativeKey = '';
  const hasFreshRouteOrDateSignal =
    localIntent.fromCodes.length > 0 ||
    localIntent.toCodes.length > 0 ||
    Boolean(localIntent.isoDate) ||
    Boolean(localIntent.explicitQuota);
  if (
    specFrom.length > 0 &&
    specTo.length > 0 &&
    hasFreshRouteOrDateSignal &&
    !localIntent.hasTrainNo &&
    !localIntent.explicitTrainNo &&
    !localIntent.isAdditivePassengerTurn &&
    !localIntent.wantsConnecting &&
    !localIntent.isPureTimingQuestion
  ) {
    speculativeKey = `${[...specFrom].sort().join(',')}|${[...specTo].sort().join(',')}|${specIsoDate || 'ANY'}`;
    speculativeRailPromise = fetchSortedTrains(specFrom, specTo, specIsoDate).catch(() => null);
  }

  const activeTools = selectToolsForTurn(rawPromptText, hasImage, isVoice);
  const hasMedia = Boolean(isVoice || hasImage);

  const userBubble = addChatBubble('user', displayMsg);
  showThinkingBubble(
    isVoice
      ? '🎤 Transcribing & planning...'
      : speculativeRailPromise
      ? '⚡ Loading trains & Tatkal/ARP windows...'
      : '✨ Thinking...'
  );

  const nextContents = [...chatHistory.slice(-6), { role: 'user', parts: userParts }];
  ++activeAnalysisSeq;

  aiSendBtn.disabled = true;
  aiMicBtn.disabled = true;
  aiSendBtn.textContent = isVoice ? 'Listening...' : 'Thinking...';

  try {
    let agentOut = null;
    let usedLocalFastCutover = false;

    const geminiPromise = callGeminiSmart(geminiKey, nextContents, activeTools, hasMedia, (statusText) => {
      aiSendBtn.textContent = statusText;
      updateThinkingBubble(statusText);
    });

    // If RailRadar already has live trains for a direct search, don't let a stalled LLM block the UI past 2.6s
    if (speculativeRailPromise && (!activeTools || activeTools.length === 0) && !hasMedia) {
      const preRail = await speculativeRailPromise;
      if (preRail && preRail.ok && preRail.trains.length > 0) {
        const raceOut = await Promise.race([
          geminiPromise.then((res) => ({ kind: 'gemini', res })).catch((err) => ({ kind: 'err', err })),
          new Promise((r) => setTimeout(() => r({ kind: 'cutover' }), FAST_SEARCH_LLM_GRACE_MS))
        ]);
        if (raceOut.kind === 'gemini') {
          agentOut = raceOut.res;
        } else {
          if (raceOut.kind === 'err' && raceOut.err && (raceOut.err.status === 401 || raceOut.err.status === 403)) {
            throw raceOut.err;
          }
          usedLocalFastCutover = true;
          const cutoverSeq = activeAnalysisSeq;
          geminiPromise
            .then((lateOut) => {
              if (cutoverSeq !== activeAnalysisSeq || (typeof currentArmed !== 'undefined' && currentArmed)) return;
              const lateParsed = extractJsonObject((lateOut && lateOut.rawText) || '');
              if (lateParsed && lateParsed.planUpdates && lateParsed.applyToForm !== false) {
                const lateEnforced = enforceDeterministicAgentRules(
                  lateParsed.planUpdates,
                  localIntent,
                  false,
                  false
                );
                mergeAndApplyAiUpdates(lateEnforced, [], [], false, false);
              }
            })
            .catch(() => {});
        }
      }
    }

    if (!agentOut && !usedLocalFastCutover) {
      try {
        agentOut = await geminiPromise;
      } catch (gemErr) {
        if (gemErr && (gemErr.status === 401 || gemErr.status === 403)) {
          throw gemErr;
        }
        const canRecoverLocally = !isVoice && !hasImage && buildLocalFallbackParsedPayload(localIntent, clock);
        if (canRecoverLocally) {
          usedLocalFastCutover = true;
        } else {
          throw gemErr;
        }
      }
    }

    let parsed = null;
    let toolTraces = [];

    if (usedLocalFastCutover) {
      parsed = buildLocalFallbackParsedPayload(localIntent, clock);
      if (activeModelBadge) activeModelBadge.textContent = 'Instant Rail Engine';
    } else {
      const rawJsonText = (agentOut && agentOut.rawText) || '';
      toolTraces = Array.isArray(agentOut && agentOut.toolTraces) ? agentOut.toolTraces : [];
      parsed = extractJsonObject(rawJsonText);

      if (!parsed && rawJsonText && rawJsonText.trim()) {
        const salvaged = salvageBrokenJsonPayload(rawJsonText);
        if (salvaged) {
          parsed = buildLocalFallbackParsedPayload(localIntent, clock) || salvaged;
        } else {
          parsed = {
            transcript: '',
            reply: rawJsonText.trim(),
            applyToForm: false,
            searchTrains: false
          };
        }
      }
    }

    if (!parsed) {
      if (isVoice && userBubble && userBubble.textNode) {
        userBubble.textNode.textContent = '🎤 Voice request';
        if (userBubble.sessionEntry) userBubble.sessionEntry.text = '🎤 Voice request';
        saveChatSession();
      }
      addChatBubble(
        'bot',
        'I processed that — please check the form.',
        toolTraces.length > 0 ? { toolTraces } : null
      );
      return;
    }

    let effectiveUserText = displayMsg;
    let activeLocalIntent = localIntent;
    if (isVoice) {
      const spoken = String(parsed.transcript || '').trim();
      const label = spoken ? `🎤 "${spoken}"` : '🎤 Voice request';
      if (userBubble && userBubble.textNode) userBubble.textNode.textContent = label;
      if (userBubble && userBubble.sessionEntry) userBubble.sessionEntry.text = label;
      if (spoken) {
        promptHistory.push(spoken);
        promptNavIndex = promptHistory.length;
        effectiveUserText = spoken;
        activeLocalIntent = parseLocalRailwayIntent(spoken, clock);
      }
    }

    const baseAdvisor = extractAdvisorFromParsed(parsed);
    const rawUpdates = parsed.planUpdates || {};
    let fromCodes = mergeAuthoritativeCityCodes(
      sanitizeCodeList(parsed.fromStationCodes, rawUpdates.fromStation),
      activeLocalIntent.fromCodes
    );
    let toCodes = mergeAuthoritativeCityCodes(
      sanitizeCodeList(parsed.toStationCodes, rawUpdates.toStation),
      activeLocalIntent.toCodes
    );
    const suggestedHubs = sanitizeCodeList(parsed.suggestedHubs);
    const wantConnecting = Boolean(parsed.wantConnecting || activeLocalIntent.wantsConnecting);

    if (fromCodes.length === 0 && turnSearchCache.directSearch) {
      fromCodes = turnSearchCache.directSearch.fromCodes;
    }

    if (toCodes.length === 0 && turnSearchCache.directSearch) {
      toCodes = turnSearchCache.directSearch.toCodes;
    }

    const hasAnyRouteOrDateInput =
      fromCodes.length > 0 ||
      toCodes.length > 0 ||
      Boolean(rawUpdates.travelDate && String(rawUpdates.travelDate).trim()) ||
      Boolean(activeLocalIntent.isoDate) ||
      Boolean(rawUpdates.trainNumber && String(rawUpdates.trainNumber).trim());

    const treatAsNewTrip =
      (isFirstChatTurn && hasAnyRouteOrDateInput) ||
      (Boolean(parsed.isNewTrip) && !prevRouteWasIncomplete && hasAnyRouteOrDateInput);

    if (treatAsNewTrip) {
      lastFromCodes = [];
      lastToCodes = [];
    }

    const hadClassBeforeTurn = Boolean(sessionRequestedClass && !treatAsNewTrip);
    if (
      !hadClassBeforeTurn &&
      !userExplicitlyMentionedClassInText(effectiveUserText, activeLocalIntent, parsed) &&
      !hasExplicitProfilePreferredClassForTurn(rawUpdates, activeLocalIntent)
    ) {
      delete rawUpdates.travelClass;
    }

    const enforcedUpdates = enforceDeterministicAgentRules(
      rawUpdates,
      activeLocalIntent,
      treatAsNewTrip,
      isFirstChatTurn
    );
    parsed.planUpdates = enforcedUpdates;

    const historySnapshot = buildCompactHistorySnapshot(parsed, toolTraces);
    chatHistory.push({ role: 'user', parts: [{ text: effectiveUserText }] });
    chatHistory.push({ role: 'model', parts: [{ text: JSON.stringify(historySnapshot) }] });

    let latestPlan = readFormAsPlan();
    const shouldApplyForm =
      parsed.applyToForm !== false || Boolean(activeLocalIntent.explicitQuota || activeLocalIntent.isoDate);
    if (shouldApplyForm && !activeLocalIntent.isPureTimingQuestion) {
      latestPlan = mergeAndApplyAiUpdates(
        enforcedUpdates,
        fromCodes,
        toCodes,
        Boolean(parsed.searchTrains),
        treatAsNewTrip
      );
    }

    if (fromCodes.length > 0) {
      lastFromCodes = fromCodes;
    } else if (!treatAsNewTrip) {
      fromCodes =
        lastFromCodes.length > 0
          ? lastFromCodes
          : latestPlan.fromStation
          ? [latestPlan.fromStation]
          : [];
    }

    if (toCodes.length > 0) {
      lastToCodes = toCodes;
    } else if (!treatAsNewTrip) {
      toCodes =
        lastToCodes.length > 0
          ? lastToCodes
          : latestPlan.toStation
          ? [latestPlan.toStation]
          : [];
    }

    saveChatSession();

    const isoDate = anyDateToIso(latestPlan.travelDate);

    if (
      (wantConnecting || turnSearchCache.connectingSearch) &&
      fromCodes.length > 0 &&
      toCodes.length > 0 &&
      isoDate
    ) {
      aiSendBtn.textContent = 'Finding connections...';
      updateThinkingBubble('🔀 Scanning 1-stop junction transfers...');
      const connRes =
        turnSearchCache.connectingSearch &&
        turnSearchCache.connectingSearch.src === fromCodes[0] &&
        turnSearchCache.connectingSearch.dst === toCodes[0]
          ? turnSearchCache.connectingSearch.res
          : await fetchConnectingJourneys(fromCodes[0], toCodes[0], isoDate, suggestedHubs);

      if (!connRes.ok) {
        addChatBubble(
          'bot',
          `${parsed.reply || 'Updated details on the right.'}\n\nNote: ${connRes.error}`,
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }
      if (connRes.connections.length === 0) {
        addChatBubble(
          'bot',
          `${parsed.reply || ''} Checked hubs [${connRes.hubsChecked.join(', ')}] for ${fromCodes[0]} → ${toCodes[0]} on ${latestPlan.travelDate}, with no 90m–6h transfers found.`,
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }
      addChatBubble(
        'bot',
        parsed.reply ||
          `Found ${connRes.connections.length} connecting option(s) for ${fromCodes[0]} → ${toCodes[0]}:`,
        {
          connections: connRes.connections,
          hubsChecked: connRes.hubsChecked,
          requestedClass: sessionRequestedClass,
          advisor: baseAdvisor,
          toolTraces
        }
      );
      showToast(`Found ${connRes.connections.length} 1-stop connecting option(s)!`);
      return;
    }

    const completedPendingRoute =
      !isFirstChatTurn &&
      prevRouteWasIncomplete &&
      fromCodes.length > 0 &&
      toCodes.length > 0 &&
      !latestPlan.trainNumber;

    const shouldFetchTrains =
      fromCodes.length > 0 &&
      toCodes.length > 0 &&
      !activeLocalIntent.isPureTimingQuestion &&
      (Boolean(parsed.searchTrains) ||
        completedPendingRoute ||
        Boolean(
          (activeLocalIntent.fromCodes.length > 0 || activeLocalIntent.explicitQuota || activeLocalIntent.isoDate) &&
            !enforcedUpdates.trainNumber &&
            !latestPlan.trainNumber
        ) ||
        Boolean(turnSearchCache.directSearch && !latestPlan.trainNumber));

    if (!shouldFetchTrains) {
      const focusedTrain = turnSearchCache.probedTrain || turnSearchCache.inspectedTrain || null;
      const focusedList = focusedTrain ? [focusedTrain] : [];
      const effectiveCardIso = isoDate || (focusedTrain ? clock.tomorrowIso : '');
      const noSearchAdvisor = injectMissingClassPromptIntoAdvisor(
        buildProactiveAgentBriefing(
          effectiveUserText,
          latestPlan,
          effectiveCardIso,
          sessionRequestedClass,
          focusedList,
          baseAdvisor,
          activeLocalIntent
        ),
        latestPlan
      );
      const cardPayload =
        focusedList.length > 0
          ? {
              trains: focusedList,
              requestedClass: sessionRequestedClass,
              fromCodes: [focusedTrain.fromStation],
              toCodes: [focusedTrain.toStation],
              isoDate: effectiveCardIso,
              advisor: noSearchAdvisor,
              toolTraces
            }
          : noSearchAdvisor || toolTraces.length > 0
          ? { advisor: noSearchAdvisor, toolTraces }
          : null;
      addChatBubble('bot', parsed.reply || 'Updated your trip details.', cardPayload);
      showToast(
        focusedTrain
          ? `Loaded Train #${focusedTrain.trainNumber} (${focusedTrain.fromStation} → ${focusedTrain.toStation})`
          : 'Processed request!'
      );
      if (
        !turnSearchCache.probedTrain &&
        latestPlan &&
        /^\d{5}$/.test(String(latestPlan.trainNumber || '')) &&
        Boolean(sessionRequestedClass) &&
        latestPlan.fromStation &&
        latestPlan.toStation &&
        latestPlan.travelDate &&
        !(typeof currentArmed !== 'undefined' && currentArmed)
      ) {
        const trMeta = focusedTrain || knownTrainsByNumber.get(latestPlan.trainNumber) || {
          trainNumber: latestPlan.trainNumber,
          trainName: '',
          classes: []
        };
        autoAnnounceLiveSeatsForSelection({
          trainMeta: trMeta,
          fromStation: latestPlan.fromStation,
          toStation: latestPlan.toStation,
          travelDate: latestPlan.travelDate,
          quota: latestPlan.quota,
          selectedClass: sessionRequestedClass,
          announceInChat: true
        });
      }
      return;
    }

    aiSendBtn.textContent = 'Finding trains...';
    updateThinkingBubble('🚄 Loading live direct trains...');

    try {
      const normFrom = prioritizePrimaryTerminals(sanitizeCodeList(fromCodes));
      const normTo = prioritizePrimaryTerminals(sanitizeCodeList(toCodes));
      const finalKey = `${[...normFrom].sort().join(',')}|${[...normTo].sort().join(',')}|${isoDate || 'ANY'}`;

      let rr = null;
      if (turnSearchCache.directSearch && turnSearchCache.directSearch.rr && turnSearchCache.directSearch.rr.ok) {
        rr = turnSearchCache.directSearch.rr;
      } else if (speculativeRailPromise && speculativeKey === finalKey) {
        rr = await speculativeRailPromise;
      }
      if (!rr) {
        rr = await fetchSortedTrains(normFrom, normTo, isoDate);
      }

      if (!rr.ok) {
        if (rr.missingKey && IS_LOCAL_DEV) apiKeyPanel.classList.remove('hidden');
        addChatBubble(
          'bot',
          `${parsed.reply || 'Details filled on the right.'}\n\nNote: ${rr.error}`,
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }

      if (rr.trains.length === 0) {
        if (isoDate && !IS_LOCAL_DEV) {
          aiSendBtn.textContent = 'Checking 1-stop hubs...';
          updateThinkingBubble('🔀 No direct trains — checking 1-stop junctions...');
          const connRes = await fetchConnectingJourneys(normFrom[0], normTo[0], isoDate, suggestedHubs);
          if (connRes.ok && connRes.connections.length > 0) {
            addChatBubble(
              'bot',
              `No direct trains found between [${rr.checkedFromCodes.join(', ')}] and [${rr.checkedToCodes.join(', ')}] on ${latestPlan.travelDate}. Here are the best 1-stop connecting routes:`,
              {
                connections: connRes.connections,
                hubsChecked: connRes.hubsChecked,
                requestedClass: sessionRequestedClass,
                advisor: baseAdvisor,
                toolTraces
              }
            );
            showToast(`No direct trains — found ${connRes.connections.length} connecting route(s)!`);
            return;
          }
        }

        addChatBubble(
          'bot',
          `${parsed.reply || 'Details filled.'} Checked [${rr.checkedFromCodes.join(', ')}] → [${rr.checkedToCodes.join(', ')}]${
            latestPlan.travelDate ? ` on ${latestPlan.travelDate}` : ''
          }, and no direct or 1-stop connecting trains were returned.`,
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }

      const fullAdvisor = buildProactiveAgentBriefing(
        effectiveUserText,
        latestPlan,
        isoDate,
        sessionRequestedClass,
        rr.trains,
        baseAdvisor,
        activeLocalIntent
      );

      attachSearchContextToLastModelTurn(summarizeTrainsForContext(rr.trains), fullAdvisor);

      addChatBubble(
        'bot',
        parsed.reply || 'Details filled! Click 🔎 Seats, 🔔 Watch, or Select to load a train:',
        {
          trains: rr.trains,
          requestedClass: sessionRequestedClass,
          fromCodes: rr.checkedFromCodes,
          toCodes: rr.checkedToCodes,
          isoDate,
          suggestedHubs,
          advisor: fullAdvisor,
          toolTraces
        }
      );
      showToast(
        `Found ${rr.trains.length} train(s) across [${rr.checkedToCodes.join(', ')}] — click 🔎 Seats, 🔔, or Select!`
      );
    } catch (rrErr) {
      addChatBubble('err', `Details filled on the right, but train search failed: ${rrErr.message}`);
    }
  } catch (err) {
    if (isVoice && userBubble && userBubble.textNode) {
      userBubble.textNode.textContent = '🎤 Voice request (failed)';
      if (userBubble.sessionEntry) userBubble.sessionEntry.text = '🎤 Voice request (failed)';
      saveChatSession();
    }
    addChatBubble('err', `Gemini API Error: ${err.message}`);
  } finally {
    removeThinkingBubble();
    aiSendBtn.disabled = false;
    aiMicBtn.disabled = false;
    aiSendBtn.textContent = 'Ask AI';
  }
}

async function handleUserPrompt() {
  const geminiKey = IS_LOCAL_DEV ? getGeminiKey() : '';
  if (IS_LOCAL_DEV && !geminiKey) {
    apiKeyPanel.classList.remove('hidden');
    geminiKeyInput.focus();
    showToast('Paste your free Gemini API key first.', true);
    return;
  }
  if (!IS_LOCAL_DEV && !getFamilyPasscode()) {
    showPasscodeGate('Please enter your family passcode first.');
    return;
  }

  const promptText = aiPromptInput.value.trim();
  if (!promptText && !pendingImage) return;

  if (promptText) {
    promptHistory.push(promptText);
    promptNavIndex = promptHistory.length;
  }

  const hadImage = Boolean(pendingImage);
  const displayMsg = pendingImage
    ? `${promptText || 'Read this ticket / timetable image'} [📷 ${pendingImage.name}]`
    : promptText;

  const userParts = [];
  if (pendingImage) {
    userParts.push({
      inlineData: {
        mimeType: pendingImage.mimeType,
        data: pendingImage.base64
      }
    });
  }
  userParts.push({
    text:
      promptText ||
      'Extract stations, date, train, class, and passenger details from this image, verify any 5-digit train route with inspect_train_schedule, and fill the form.'
  });

  aiPromptInput.value = '';
  pendingImage = null;
  aiImageAttachBar.classList.add('hidden');
  aiImageInput.value = '';

  if (
    !hadImage &&
    promptText &&
    typeof window.__vandeTryConversationalPlanner === 'function' &&
    window.__vandeTryConversationalPlanner(promptText)
  ) {
    await window.__vandeRunConversationalPlanner(promptText);
    return;
  }

  await runGeminiAndHandleResponse(userParts, displayMsg, false, promptText, hadImage);
}

// --- API Key Panel (Local Dev) / Lock Button (Vercel Hosted) ---
toggleKeyBtn.addEventListener('click', () => {
  if (!IS_LOCAL_DEV) {
    clearFamilyPasscode();
    showPasscodeGate('Portal locked. Enter your family passcode to unlock.');
    return;
  }

  apiKeyPanel.classList.toggle('hidden');
  if (!apiKeyPanel.classList.contains('hidden')) {
    geminiKeyInput.value = getGeminiKey();
    railRadarKeyInput.value = getRailRadarKey();
    geminiKeyInput.focus();
  }
});

saveKeyBtn.addEventListener('click', () => {
  const gKey = geminiKeyInput.value.trim();
  const rKey = railRadarKeyInput.value.trim();
  if (!gKey) {
    showToast('Paste your Gemini API key first.', true);
    geminiKeyInput.focus();
    return;
  }

  const prevRKey = getRailRadarKey();
  localStorage.setItem(GEMINI_KEY_STORAGE, gKey);
  if (rKey) {
    localStorage.setItem(RAILRADAR_KEY_STORAGE, rKey);
    if (rKey !== prevRKey) localStorage.removeItem(RAILRADAR_QUOTA_STORAGE);
  } else {
    localStorage.removeItem(RAILRADAR_KEY_STORAGE);
    localStorage.removeItem(RAILRADAR_QUOTA_STORAGE);
  }

  if (typeof sendToExtension === 'function') {
    sendToExtension({
      action: 'SYNC_NOTIFY_AUTH',
      apiOrigin: window.location.origin,
      localGeminiKey: gKey
    });
  }
  renderRailRadarQuotaBadge();
  apiKeyPanel.classList.add('hidden');
  showToast(
    rKey
      ? 'Both Gemini & RailRadar keys saved!'
      : 'Gemini key saved! Add RailRadar key anytime for train lists.'
  );
});

clearKeyBtn.addEventListener('click', () => {
  localStorage.removeItem(GEMINI_KEY_STORAGE);
  localStorage.removeItem(RAILRADAR_KEY_STORAGE);
  localStorage.removeItem(RAILRADAR_QUOTA_STORAGE);
  geminiKeyInput.value = '';
  railRadarKeyInput.value = '';
  renderRailRadarQuotaBadge();
  showToast('Cleared saved API keys.');
});

resetChatBtn.addEventListener('click', () => {
  activeAnalysisSeq++;
  removeThinkingBubble();
  sessionRequestedQuota = '';
  chatHistory = [];
  sessionMessages = [];
  promptHistory = [];
  promptNavIndex = -1;
  lastUserBubbleEl = null;
  lastFromCodes = [];
  lastToCodes = [];
  sessionRequestedClass = '';
  pendingClassConfirmation = false;
  try {
    sessionStorage.removeItem(CHAT_SESSION_STORAGE);
  } catch (_) {}
  aiChatLog.replaceChildren();
  addChatBubble('bot', WELCOME_MSG, null, { persist: false });
});

if (typeof classSelect !== 'undefined' && classSelect) {
  classSelect.addEventListener('change', () => {
    sessionRequestedClass = (classSelect.value || '').trim().toUpperCase();
    pendingClassConfirmation = false;
    if (window.VandeWatchdogUI && typeof window.VandeWatchdogUI.renderDualDateCard === 'function') {
      window.VandeWatchdogUI.renderDualDateCard();
    }
    saveChatSession();
  });
}

if (typeof savedTripsSelect !== 'undefined' && savedTripsSelect) {
  savedTripsSelect.addEventListener('change', () => {
    setTimeout(() => {
      if (savedTripsSelect.value && typeof classSelect !== 'undefined' && classSelect) {
        sessionRequestedClass = (classSelect.value || '').trim().toUpperCase();
        pendingClassConfirmation = false;
        saveChatSession();
      }
    }, 20);
  });
}

[document.getElementById('armBtn'), document.getElementById('armOpenIrctcBtn')].forEach((btn) => {
  if (!btn) return;
  btn.addEventListener(
    'click',
    (e) => {
      if (!pendingClassConfirmation || sessionRequestedClass) return;
      const cur = typeof readFormAsPlan === 'function' ? readFormAsPlan() : {};
      if (!cur.trainNumber) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const openPicker = document.querySelector('.train-card.selected .train-class-picker:not(.hidden)');
      if (openPicker) {
        openPicker.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (typeof classSelect !== 'undefined' && classSelect) {
        classSelect.scrollIntoView({ behavior: 'smooth', block: 'center' });
        classSelect.focus();
      }
      if (typeof showToast === 'function') {
        showToast(
          `Please pick your Travel Class (SL / 3A / 2A...) for Train #${cur.trainNumber} before arming!`,
          true
        );
      }
    },
    true
  );
});

// --- Photo / Ticket Screenshot Upload ---
aiPhotoBtn.addEventListener('click', () => aiImageInput.click());

aiImageInput.addEventListener('change', () => {
  const file = aiImageInput.files && aiImageInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const res = String(reader.result || '');
    const commaIdx = res.indexOf(',');
    if (commaIdx === -1) return;
    pendingImage = {
      mimeType: file.type || 'image/jpeg',
      base64: res.slice(commaIdx + 1),
      name: file.name
    };
    aiImageName.textContent = `📷 ${file.name}`;
    aiImageAttachBar.classList.remove('hidden');
    aiPromptInput.focus();
  };
  reader.readAsDataURL(file);
});

aiRemoveImgBtn.addEventListener('click', () => {
  pendingImage = null;
  aiImageInput.value = '';
  aiImageAttachBar.classList.add('hidden');
});

// --- High-Accuracy Voice Input (Gemini Direct Audio with Clean Fallback) ---
function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { recorder: 'audio/webm;codecs=opus', clean: 'audio/webm' },
    { recorder: 'audio/webm', clean: 'audio/webm' },
    { recorder: 'audio/mp4', clean: 'audio/mp4' },
    { recorder: 'audio/ogg;codecs=opus', clean: 'audio/ogg' }
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.recorder)) return c;
  }
  return { recorder: '', clean: 'audio/webm' };
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx !== -1 ? res.slice(idx + 1) : '');
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function cleanupMicStream() {
  if (recordAutoStopTimer) {
    clearTimeout(recordAutoStopTimer);
    recordAutoStopTimer = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  micListening = false;
  aiMicBtn.classList.remove('listening');
  aiMicBtn.title = 'Click to speak trip in English, Hindi, or Hinglish';
  aiPromptInput.placeholder = DEFAULT_PROMPT_PLACEHOLDER;
}

async function handleVoiceRecording(base64Audio, cleanMimeType) {
  const userParts = [
    {
      inlineData: {
        mimeType: cleanMimeType || 'audio/webm',
        data: base64Audio
      }
    },
    {
      text: 'Listen carefully to this voice message in English, Hindi, or Hinglish. Put the exact spoken words into "transcript" (accurately recognizing Indian Railways station names, train numbers, dates, classes like 3A/3AC/SL/CC, quotas like Tatkal/ARP, and any saved Family Nicknames). Use your tools if needed, then return the required JSON.'
    }
  ];

  await runGeminiAndHandleResponse(userParts, '🎤 Transcribing your voice...', true, '', false);
}

function startFallbackSpeechRec() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    showToast('Voice input is not supported in this browser.', true);
    return;
  }

  speechRec = new SpeechRec();
  speechRec.lang = 'en-IN';
  speechRec.continuous = true;
  speechRec.interimResults = true;

  speechRec.onstart = () => {
    micListening = true;
    aiMicBtn.classList.add('listening');
    aiPromptInput.placeholder = 'Listening... click mic again when done, then review & press Ask AI';
  };

  speechRec.onresult = (e) => {
    const chunks = [];
    for (let i = 0; i < e.results.length; i++) {
      const part = String(e.results[i][0].transcript || '').trim();
      if (part) chunks.push(part);
    }
    aiPromptInput.value = chunks.join(' ').replace(/\s+/g, ' ').trim();
  };

  speechRec.onerror = () => {
    micListening = false;
    aiMicBtn.classList.remove('listening');
    aiPromptInput.placeholder = DEFAULT_PROMPT_PLACEHOLDER;
  };

  speechRec.onend = () => {
    micListening = false;
    aiMicBtn.classList.remove('listening');
    aiPromptInput.placeholder = DEFAULT_PROMPT_PLACEHOLDER;
    aiPromptInput.focus();
  };

  speechRec.start();
}

aiMicBtn.addEventListener('click', async () => {
  if (micListening) {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    } else if (speechRec) {
      speechRec.stop();
    }
    return;
  }

  if (IS_LOCAL_DEV && !getGeminiKey()) {
    apiKeyPanel.classList.remove('hidden');
    geminiKeyInput.focus();
    showToast('Paste your free Gemini API key first.', true);
    return;
  }
  if (!IS_LOCAL_DEV && !getFamilyPasscode()) {
    showPasscodeGate('Please enter your family passcode first.');
    return;
  }

  const picked = pickSupportedAudioMime();
  if (!picked || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    startFallbackSpeechRec();
    return;
  }

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = picked.recorder
      ? new MediaRecorder(mediaStream, { mimeType: picked.recorder })
      : new MediaRecorder(mediaStream);

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
    };

    mediaRecorder.onstop = async () => {
      const chunks = audioChunks;
      audioChunks = [];
      const rawMime = (mediaRecorder && mediaRecorder.mimeType) || picked.clean || 'audio/webm';
      const cleanMime = rawMime.split(';')[0].trim();
      cleanupMicStream();

      const blob = new Blob(chunks, { type: cleanMime });
      if (blob.size < 1000) {
        showToast('Recording too short — click mic, speak your trip, then click mic again.', true);
        return;
      }

      try {
        const base64 = await blobToBase64(blob);
        if (!base64) {
          showToast('Could not read voice recording. Please try again.', true);
          return;
        }
        await handleVoiceRecording(base64, cleanMime);
      } catch (err) {
        showToast(err.message || 'Voice recording failed.', true);
      }
    };

    mediaRecorder.onerror = () => {
      cleanupMicStream();
      showToast('Microphone recording error. Please try again.', true);
    };

    mediaRecorder.start();
    micListening = true;
    aiMicBtn.classList.add('listening');
    aiMicBtn.title = 'Click again to stop recording & send';
    aiPromptInput.placeholder = 'Recording... speak your trip, then click mic again to send';

    recordAutoStopTimer = setTimeout(() => {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
    }, 25000);
  } catch (err) {
    cleanupMicStream();
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    showToast(
      denied
        ? 'Microphone blocked — click the lock/tune icon in Chrome address bar and allow Microphone.'
        : `Could not start microphone: ${err.message}`,
      true
    );
  }
});

// --- Send & Up/Down Prompt History Recall ---
aiSendBtn.addEventListener('click', handleUserPrompt);
aiPromptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleUserPrompt();
    return;
  }
  if (e.key === 'ArrowUp' && promptHistory.length > 0) {
    e.preventDefault();
    promptNavIndex = Math.max(0, promptNavIndex - 1);
    aiPromptInput.value = promptHistory[promptNavIndex] || '';
    return;
  }
  if (e.key === 'ArrowDown' && promptHistory.length > 0) {
    e.preventDefault();
    promptNavIndex = Math.min(promptHistory.length, promptNavIndex + 1);
    aiPromptInput.value = promptNavIndex < promptHistory.length ? promptHistory[promptNavIndex] : '';
  }
});

// --- Clean Fresh-State Init on Every Page Reload ---
if (IS_LOCAL_DEV) {
  if (!getGeminiKey()) {
    apiKeyPanel.classList.remove('hidden');
    geminiKeyInput.value = getGeminiKey();
    railRadarKeyInput.value = getRailRadarKey();
  }
  if (getGeminiKey() && typeof sendToExtension === 'function') {
    sendToExtension({
      action: 'SYNC_NOTIFY_AUTH',
      apiOrigin: window.location.origin,
      localGeminiKey: getGeminiKey()
    });
  }
  renderRailRadarQuotaBadge();
} else {
  initHostedAuth();
}

try {
  sessionStorage.removeItem(CHAT_SESSION_STORAGE);
} catch (_) {}
addChatBubble('bot', WELCOME_MSG, null, { persist: false });

// === ADDITIVE CONVERSATIONAL TRIP-PLANNING AGENT & MULTI-LEG ITINERARY ENGINE ===
(function initVandeConversationalTripPlanner() {
  const PLANNER_SESSION_KEY = 'vande_planner_session_v32';
  const ACTION_OPEN_TAG = '<<<VANDE_PLAN_JSON>>>';
  const ACTION_CLOSE_TAG = '<<<END_VANDE_PLAN_JSON>>>';

  let activeTripItinerary = null;
  let restoringSession = false;

  // 1. Register non-station tourist railheads & ensure full 12-halt Mumbai MMR map
  const RAILHEAD_GUIDE_MAP = {
    nainital: { codes: ['KGM', 'HDW'], note: 'Nainital has no railway station — nearest railhead is Kathgodam (KGM), ~35 km / 1–1.5 hrs by taxi.' },
    bhimtal: { codes: ['KGM'], note: 'Nearest railhead for Bhimtal is Kathgodam (KGM), ~22 km / 45 mins by road.' },
    'jim corbett': { codes: ['RMR', 'KGM'], note: 'Nearest railhead for Jim Corbett is Ramnagar (RMR), ~12 km from park gates.' },
    corbett: { codes: ['RMR', 'KGM'], note: 'Nearest railhead for Jim Corbett is Ramnagar (RMR).' },
    manali: { codes: ['CDG', 'UMB'], note: 'Manali has no broad-gauge station — travel by train to Chandigarh (CDG), then ~6.5–7.5 hrs by cab/Volvo.' },
    kasol: { codes: ['CDG', 'UMB'], note: 'Nearest major railhead for Kasol/Parvati Valley is Chandigarh (CDG), ~6.5 hrs by road.' },
    shimla: { codes: ['KLK', 'CDG'], note: 'Broad-gauge trains run to Kalka (KLK) — connect via the Kalka–Shimla Toy Train or a ~2.5–3 hr cab.' },
    mussoorie: { codes: ['DDN', 'HW'], note: 'Nearest railhead for Mussoorie is Dehradun (DDN), ~35 km / 1.5 hrs uphill by taxi.' },
    rishikesh: { codes: ['YNRK', 'HW'], note: 'Nearest railheads are Yog Nagari Rishikesh (YNRK) and Haridwar (HW, ~25 km / 45 mins).' },
    kedarnath: { codes: ['YNRK', 'HW'], note: 'Nearest railheads for Kedarnath are Yog Nagari Rishikesh (YNRK) & Haridwar (HW), followed by road travel to Sonprayag/Gaurikund.' },
    badrinath: { codes: ['YNRK', 'HW'], note: 'Nearest railheads for Badrinath are Yog Nagari Rishikesh (YNRK) & Haridwar (HW).' },
    darjeeling: { codes: ['NJP'], note: 'Nearest major railhead for Darjeeling is New Jalpaiguri (NJP), ~70 km / 3 hrs by taxi or Toy Train.' },
    gangtok: { codes: ['NJP'], note: 'Sikkim has no railway station yet — take a train to New Jalpaiguri (NJP), ~120 km / 4–4.5 hrs by cab.' },
    ooty: { codes: ['MTP', 'CBE'], note: 'Mainline trains go to Coimbatore (CBE) or Mettupalayam (MTP, Nilgiri Mountain Railway / 1.5–2.5 hr cab).' },
    coonoor: { codes: ['MTP', 'CBE'], note: 'Nearest mainline railheads are Mettupalayam (MTP) and Coimbatore (CBE).' },
    munnar: { codes: ['AWY', 'ERS'], note: 'Munnar has no station — nearest railheads are Aluva (AWY) & Ernakulam (ERS), ~110–125 km / 3.5–4 hrs by road.' },
    coorg: { codes: ['MYS'], note: 'Coorg (Madikeri) has no station — nearest railhead is Mysuru (MYS), ~115 km / 2.5–3 hrs by cab.' },
    kodaikanal: { codes: ['KQN', 'MDU'], note: 'Nearest railheads are Kodai Road (KQN, ~80 km / 2 hrs) and Madurai (MDU, ~115 km / 3 hrs).' },
    'mount abu': { codes: ['ABR'], note: 'Nearest railhead for Mount Abu is Abu Road (ABR), ~28 km / 45–60 mins uphill.' },
    ranthambore: { codes: ['SWM'], note: 'Nearest railhead for Ranthambore National Park is Sawai Madhopur (SWM), ~11 km from safari zones.' },
    shirdi: { codes: ['SNSI', 'KPG', 'MMR'], note: 'Direct station is Sainagar Shirdi (SNSI), with frequent mainline halts at Kopargaon (KPG, 16 km) & Manmad (MMR, 58 km).' },
    mahabaleshwar: { codes: ['PUNE', 'STR'], note: 'Nearest major railhead is Pune (PUNE, ~120 km / 3 hrs) or Satara (STR, ~55 km).' },
    lonavala: { codes: ['LNL'], note: 'Direct railway station: Lonavala (LNL).' },
    'statue of unity': { codes: ['EKNR', 'BRC'], note: 'Direct station is Ekta Nagar (EKNR), or Vadodara (BRC, ~90 km / 1.5 hrs by road).' },
    kevadia: { codes: ['EKNR', 'BRC'], note: 'Direct station is Ekta Nagar (EKNR), or Vadodara (BRC).' },
    khajuraho: { codes: ['KURJ', 'JHS'], note: 'Direct station is Khajuraho (KURJ), or Virangana Lakshmibai Jhansi (JHS, ~175 km / 3.5 hrs).' },
    hampi: { codes: ['HPT'], note: 'Nearest railhead for Hampi is Hosapete (HPT), ~13 km / 25 mins away.' },
    pondicherry: { codes: ['PDY', 'VM', 'MS'], note: 'Direct station is Puducherry (PDY), with frequent connections via Villupuram (VM, 38 km) or Chennai.' },
    puducherry: { codes: ['PDY', 'VM', 'MS'], note: 'Direct station is Puducherry (PDY), or Villupuram (VM).' },
    tirupati: { codes: ['TPTY', 'RU'], note: 'Direct station is Tirupati (TPTY) and major junction Renigunta (RU, 10 km).' },
    somnath: { codes: ['VRL'], note: 'Nearest major station for Somnath is Veraval (VRL), ~7 km / 15 mins.' },
    dwarka: { codes: ['DWK'], note: 'Direct railway station: Dwarka (DWK).' },
    kashmir: { codes: ['SVDK', 'JAT'], note: 'Mainline express trains run to Shri Mata Vaishno Devi Katra (SVDK) & Jammu Tawi (JAT) for onward Kashmir Valley connections.' },
    srinagar: { codes: ['SVDK', 'JAT'], note: 'Mainline express railheads are Katra (SVDK) and Jammu Tawi (JAT).' },
    dharamshala: { codes: ['PTKC', 'PTK'], note: 'Nearest major broad-gauge railhead is Pathankot Cantt (PTKC), ~85 km / 2.5–3 hrs by taxi.' },
    mcleodganj: { codes: ['PTKC', 'PTK'], note: 'Nearest major broad-gauge railhead is Pathankot Cantt (PTKC), ~90 km / 3 hrs by road.' }
  };

  if (typeof FAST_CITY_MAP !== 'undefined') {
    for (const [place, info] of Object.entries(RAILHEAD_GUIDE_MAP)) {
      if (!FAST_CITY_MAP[place]) FAST_CITY_MAP[place] = info.codes;
    }
    if (typeof FAST_CITY_KEYS_DESC !== 'undefined' && Array.isArray(FAST_CITY_KEYS_DESC)) {
      FAST_CITY_KEYS_DESC.splice(
        0,
        FAST_CITY_KEYS_DESC.length,
        ...Object.keys(FAST_CITY_MAP).sort((a, b) => b.length - a.length)
      );
    }
  }

  try {
    if (!localStorage.getItem('vande_mumbai_cache_migrated_v6')) {
      localStorage.removeItem('vande_railradar_route_cache_v5');
      localStorage.setItem('vande_mumbai_cache_migrated_v6', '1');
    }
  } catch (_) {}

  // 2. Inject Rich Markdown & Multi-Leg Itinerary Styles
  if (!document.getElementById('vandePlannerStyles')) {
    const st = document.createElement('style');
    st.id = 'vandePlannerStyles';
    st.textContent = `
      .vande-md p { margin: 0 0 8px; line-height: 1.55; }
      .vande-md p:last-child { margin-bottom: 0; }
      .vande-md h3, .vande-md h4 {
        margin: 10px 0 5px;
        font-size: 13.2px;
        font-weight: 800;
        color: #fdba74;
        letter-spacing: 0.01em;
      }
      .vande-md h3:first-child, .vande-md h4:first-child { margin-top: 0; }
      .vande-md ul, .vande-md ol { margin: 5px 0 9px 18px; padding: 0; }
      .vande-md li { margin-bottom: 4px; line-height: 1.48; }
      .vande-md code {
        font-family: var(--font-mono, monospace);
        font-size: 11.2px;
        font-weight: 700;
        padding: 1px 5px;
        border-radius: 5px;
        background: rgba(30, 58, 138, 0.45);
        color: #bfdbfe;
        border: 1px solid rgba(96, 165, 250, 0.35);
      }
      .vande-md blockquote {
        margin: 7px 0;
        padding: 6px 10px;
        border-left: 3px solid #fb923c;
        background: rgba(249, 115, 22, 0.1);
        border-radius: 0 7px 7px 0;
        color: #ffedd5;
        font-size: 12px;
      }
      .vande-md-table-wrap { overflow-x: auto; margin: 8px 0; }
      .vande-md table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11.5px;
        background: rgba(15, 23, 42, 0.55);
        border-radius: 8px;
        overflow: hidden;
      }
      .vande-md th, .vande-md td {
        padding: 5px 8px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        text-align: left;
      }
      .vande-md th { background: rgba(30, 58, 138, 0.42); color: #fed7aa; font-weight: 800; }
      .vande-itinerary-board {
        margin-top: 10px;
        padding: 11px 12px;
        border-radius: 12px;
        background: linear-gradient(155deg, rgba(15, 23, 42, 0.92) 0%, rgba(23, 37, 84, 0.68) 100%);
        border: 1px solid rgba(96, 165, 250, 0.45);
      }
      .vande-itin-title {
        font-size: 12px;
        font-weight: 800;
        color: #93c5fd;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 8px;
      }
      .vande-itin-leg {
        padding: 9px 10px;
        border-radius: 9px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.25);
        margin-bottom: 7px;
      }
      .vande-itin-leg:last-child { margin-bottom: 0; }
      .vande-itin-leg.loaded { border-color: rgba(52, 211, 153, 0.7); }
      .vande-itin-leg-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }
      .vande-itin-leg-name { font-size: 12.2px; font-weight: 800; color: #f8fafc; }
      .vande-itin-leg-meta { font-size: 11.4px; color: #cbd5e1; margin-top: 3px; }
      .vande-itin-leg-note { font-size: 11.2px; color: #fed7aa; margin-top: 4px; }
      .vande-itin-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
    `;
    document.head.appendChild(st);
  }

  // 3. Safe DOM-Only Rich Markdown Renderer (Zero raw innerHTML)
  function appendInlineMarkdown(parent, text) {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(text)) !== null) {
      if (m.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
      }
      const tok = m[0];
      if (tok.startsWith('**') && tok.endsWith('**')) {
        const b = document.createElement('strong');
        b.textContent = tok.slice(2, -2);
        parent.appendChild(b);
      } else if (tok.startsWith('`') && tok.endsWith('`')) {
        const c = document.createElement('code');
        c.textContent = tok.slice(1, -1);
        parent.appendChild(c);
      } else if (tok.startsWith('*') && tok.endsWith('*')) {
        const em = document.createElement('em');
        em.textContent = tok.slice(1, -1);
        parent.appendChild(em);
      }
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  function renderSafeMarkdownInto(container, rawText) {
    if (!container) return;
    container.replaceChildren();
    container.classList.add('vande-md');

    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    let i = 0;

    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        i++;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const h = document.createElement(hMatch[1].length <= 2 ? 'h3' : 'h4');
        appendInlineMarkdown(h, hMatch[2].trim());
        container.appendChild(h);
        i++;
        continue;
      }

      if (trimmed.startsWith('>')) {
        const bq = document.createElement('blockquote');
        const parts = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          parts.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        appendInlineMarkdown(bq, parts.join(' '));
        container.appendChild(bq);
        continue;
      }

      if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|\s*[-:]+/.test(lines[i + 1].trim())) {
        const parseRow = (r) =>
          r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        const headers = parseRow(lines[i]);
        i += 2;
        const wrap = document.createElement('div');
        wrap.className = 'vande-md-table-wrap';
        const tbl = document.createElement('table');
        const thead = document.createElement('thead');
        const trH = document.createElement('tr');
        headers.forEach((hTxt) => {
          const th = document.createElement('th');
          appendInlineMarkdown(th, hTxt);
          trH.appendChild(th);
        });
        thead.appendChild(trH);
        tbl.appendChild(thead);

        const tbody = document.createElement('tbody');
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          const cells = parseRow(lines[i]);
          const tr = document.createElement('tr');
          cells.forEach((cTxt) => {
            const td = document.createElement('td');
            appendInlineMarkdown(td, cTxt);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
          i++;
        }
        tbl.appendChild(tbody);
        wrap.appendChild(tbl);
        container.appendChild(wrap);
        continue;
      }

      const isUl = /^[-*•]\s+/.test(trimmed);
      const isOl = /^\d+[.)]\s+/.test(trimmed);
      if (isUl || isOl) {
        const listEl = document.createElement(isOl ? 'ol' : 'ul');
        while (i < lines.length) {
          const cur = lines[i].trim();
          const mItem = isOl ? cur.match(/^\d+[.)]\s+(.+)$/) : cur.match(/^[-*•]\s+(.+)$/);
          if (!mItem) break;
          const li = document.createElement('li');
          appendInlineMarkdown(li, mItem[1]);
          listEl.appendChild(li);
          i++;
        }
        container.appendChild(listEl);
        continue;
      }

      const pLines = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (
          !cur ||
          /^#{1,4}\s+/.test(cur) ||
          cur.startsWith('>') ||
          cur.startsWith('|') ||
          /^[-*•]\s+/.test(cur) ||
          /^\d+[.)]\s+/.test(cur)
        ) {
          break;
        }
        pLines.push(cur);
        i++;
      }
      if (pLines.length > 0) {
        const p = document.createElement('p');
        appendInlineMarkdown(p, pLines.join(' '));
        container.appendChild(p);
      }
    }
  }

  // 4. Interactive Multi-Leg / Round-Trip Itinerary Card Renderer
  function computeLegWindowBadge(travelDateStr, travelClass, clock) {
    const iso = anyDateToIso(travelDateStr || '');
    if (!iso) return null;
    const arpIso = addDaysToIsoString(iso, -60);
    const tatkalIso = addDaysToIsoString(iso, -1);
    const isNonAc = ['SL', '2S'].includes(String(travelClass || '').toUpperCase());
    const tatkalOpenMins = isNonAc ? 660 : 600;
    const openLbl = isNonAc ? '11:00 AM' : '10:00 AM';

    if (arpIso > clock.todayIso || (arpIso === clock.todayIso && clock.nowMins < 480)) {
      return { text: `ARP Opens ${isoToDdMmYyyy(arpIso)} 8 AM`, tone: 'upcoming' };
    }
    if (tatkalIso === clock.todayIso) {
      return clock.nowMins >= tatkalOpenMins
        ? { text: '⚡ Tatkal Open Now', tone: 'open' }
        : { text: `⏰ Tatkal Today ${openLbl}`, tone: 'upcoming' };
    }
    if (iso >= clock.todayIso) {
      return { text: '✓ General Open Now', tone: 'open' };
    }
    return null;
  }

  function renderItineraryBoardInto(hostEl, itinerary) {
    if (!hostEl || !itinerary || !Array.isArray(itinerary.legs) || itinerary.legs.length === 0) return;
    hostEl.replaceChildren();

    const clock = getIstClockContext();
    const wrap = document.createElement('div');
    wrap.className = 'vande-itinerary-board';

    const title = document.createElement('div');
    title.className = 'vande-itin-title';
    title.textContent = `🗺️ ${itinerary.title || 'Staged Multi-Leg Trip Plan'}`;
    wrap.appendChild(title);

    itinerary.legs.forEach((leg, idx) => {
      const card = document.createElement('div');
      card.className = 'vande-itin-leg';

      const top = document.createElement('div');
      top.className = 'vande-itin-leg-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'vande-itin-leg-name';
      const fromLbl = leg.fromCity || (leg.fromStationCodes && leg.fromStationCodes[0]) || leg.fromStation || '?';
      const toLbl = leg.toCity || (leg.toStationCodes && leg.toStationCodes[0]) || leg.toStation || '?';
      nameEl.textContent = `${leg.legLabel || `Leg ${idx + 1}`}: ${fromLbl} → ${toLbl}`;
      top.appendChild(nameEl);

      const badgeInfo = computeLegWindowBadge(leg.travelDate, leg.travelClass, clock);
      if (badgeInfo) {
        const b = document.createElement('span');
        b.className = `train-window-badge ${badgeInfo.tone}`;
        b.textContent = badgeInfo.text;
        top.appendChild(b);
      }
      card.appendChild(top);

      const meta = document.createElement('div');
      meta.className = 'vande-itin-leg-meta';
      const metaBits = [
        leg.travelDate ? `📅 ${leg.travelDate}` : '📅 Date TBD',
        leg.travelClass ? `Class: ${leg.travelClass}` : '',
        leg.quota ? `Quota: ${leg.quota}` : '',
        leg.trainNumber ? `Train #${leg.trainNumber}` : ''
      ].filter(Boolean);
      meta.textContent = metaBits.join(' · ');
      card.appendChild(meta);

      if (leg.notes) {
        const noteEl = document.createElement('div');
        noteEl.className = 'vande-itin-leg-note';
        noteEl.textContent = `💡 ${leg.notes}`;
        card.appendChild(noteEl);
      }

      const actions = document.createElement('div');
      actions.className = 'vande-itin-actions';

      const fromCodes = sanitizeCodeList(leg.fromStationCodes, leg.fromStation);
      const toCodes = sanitizeCodeList(leg.toStationCodes, leg.toStation);

      if (fromCodes.length > 0 && toCodes.length > 0) {
        const showTrainsBtn = document.createElement('button');
        showTrainsBtn.type = 'button';
        showTrainsBtn.className = 'btn-sm btn-light';
        showTrainsBtn.textContent = '🚄 Show Live Trains';
        showTrainsBtn.addEventListener('click', async () => {
          showTrainsBtn.disabled = true;
          showTrainsBtn.textContent = 'Loading trains...';
          try {
            const iso = anyDateToIso(leg.travelDate || '');
            const rr = await fetchSortedTrains(fromCodes, toCodes, iso);
            if (!rr.ok || rr.trains.length === 0) {
              showToast(rr.error || `No direct trains found for ${fromLbl} → ${toLbl}.`, true);
              return;
            }
            lastFromCodes = rr.checkedFromCodes;
            lastToCodes = rr.checkedToCodes;
            if (leg.travelClass && VALID_CLASSES.has(leg.travelClass)) {
              sessionRequestedClass = leg.travelClass;
            }
            const legPlan = {
              ...readFormAsPlan(),
              travelDate: leg.travelDate || readFormAsPlan().travelDate,
              quota: leg.quota || 'GENERAL',
              travelClass: leg.travelClass || readFormAsPlan().travelClass
            };
            const legAdvisor = buildProactiveAgentBriefing(
              `${fromLbl} to ${toLbl}`,
              legPlan,
              iso,
              leg.travelClass || sessionRequestedClass,
              rr.trains,
              null,
              null
            );
            const headingMd = `Live direct trains for **${leg.legLabel || `Leg ${idx + 1}`} (${fromLbl} → ${toLbl})**${
              leg.travelDate ? ` on **${leg.travelDate}**` : ''
            }:`;
            const b = addChatBubble('bot', headingMd, {
              trains: rr.trains,
              requestedClass: leg.travelClass || sessionRequestedClass,
              fromCodes: rr.checkedFromCodes,
              toCodes: rr.checkedToCodes,
              isoDate: iso,
              advisor: legAdvisor
            });
            renderSafeMarkdownInto(b.textNode, headingMd);
            persistPlannerSession();
          } finally {
            showTrainsBtn.disabled = false;
            showTrainsBtn.textContent = '🚄 Show Live Trains';
          }
        });
        actions.appendChild(showTrainsBtn);
      }

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn-sm btn-blue';
      loadBtn.textContent = '📋 Load into IRCTC Form';
      loadBtn.addEventListener('click', () => {
        const cur = readFormAsPlan();
        const iso = anyDateToIso(leg.travelDate || '');
        const nextQuota =
          leg.quota && VALID_QUOTAS.has(String(leg.quota).toUpperCase())
            ? String(leg.quota).toUpperCase()
            : cur.quota || 'GENERAL';
        const nextMode = nextQuota.includes('TATKAL')
          ? 'NORMAL'
          : iso && iso === clock.arp60DayIso && clock.nowMins < 480
          ? 'ARP'
          : 'NORMAL';

        const nextPlan = {
          ...cur,
          mode: nextMode,
          quota: nextQuota,
          fromStation: leg.fromStation || (fromCodes.length === 1 ? fromCodes[0] : fromCodes[0] || cur.fromStation),
          toStation: leg.toStation || (toCodes.length === 1 ? toCodes[0] : toCodes[0] || cur.toStation),
          travelDate: iso ? isoToDdMmYyyy(iso) : cur.travelDate,
          trainNumber: leg.trainNumber || '',
          travelClass:
            leg.travelClass && VALID_CLASSES.has(String(leg.travelClass).toUpperCase())
              ? String(leg.travelClass).toUpperCase()
              : cur.travelClass
        };
        if (Array.isArray(itinerary.passengers) && itinerary.passengers.length > 0) {
          nextPlan.passengers = itinerary.passengers;
        }
        fillFormFromPlan(nextPlan);
        queueDraftSave();

        wrap.querySelectorAll('.vande-itin-leg').forEach((el) => el.classList.remove('loaded'));
        wrap.querySelectorAll('.btn-blue').forEach((b) => {
          b.textContent = '📋 Load into IRCTC Form';
        });
        card.classList.add('loaded');
        const hasExplicitLegCls = Boolean(
          (leg.travelClass && VALID_CLASSES.has(String(leg.travelClass).toUpperCase())) ||
            sessionRequestedClass
        );
        if (!hasExplicitLegCls) {
          pendingClassConfirmation = true;
          let itinPicker = card.querySelector('.train-class-picker');
          if (!itinPicker) {
            itinPicker = document.createElement('div');
            itinPicker.className = 'train-class-picker';
            card.appendChild(itinPicker);
          }
          renderInlineClassPicker(itinPicker, {
            trainMeta: leg.trainNumber || '',
            activeQuota: nextQuota,
            promptHtmlText: `🎯 Which class for ${leg.legLabel || `Leg ${idx + 1}`} (${nextPlan.fromStation} → ${nextPlan.toStation})?`,
            onPickClass: (pickedCls, headEl) => {
              lockExplicitTravelClass(pickedCls, { silentToast: false });
              headEl.textContent = `✓ Class locked: ${CLASS_DISPLAY_LABELS[pickedCls] || pickedCls}`;
            }
          });
          loadBtn.textContent = 'Pick Class ↓';
          showToast(`Loaded ${leg.legLabel || `Leg ${idx + 1}`} — choose your travel class on the card!`);
          return;
        }
        loadBtn.textContent = '✓ Loaded in Form';
        showToast(`Loaded ${leg.legLabel || `Leg ${idx + 1}`} (${nextPlan.fromStation} → ${nextPlan.toStation}) into form!`);
      });
      actions.appendChild(loadBtn);

      card.appendChild(actions);
      wrap.appendChild(card);
    });

    hostEl.appendChild(wrap);
  }

  // 5. Persistent Session Save & Restore Across Page Refreshes (Until Reset Is Clicked)
  function persistPlannerSession() {
    if (restoringSession) return;
    try {
      const stripActions = (msg) => {
        if (!msg) return msg;
        const copy = { ...msg };
        if (copy.trainPayload && copy.trainPayload.advisor) {
          const cleanAdv = { ...copy.trainPayload.advisor };
          delete cleanAdv.quickActions;
          copy.trainPayload = { ...copy.trainPayload, advisor: cleanAdv };
        }
        return copy;
      };
      localStorage.setItem(
        PLANNER_SESSION_KEY,
        JSON.stringify({
          messages: sessionMessages.slice(-28).map(stripActions),
          chatHistory: chatHistory.slice(-18),
          promptHistory: promptHistory.slice(-40),
          lastFromCodes,
          lastToCodes,
          sessionRequestedClass,
          pendingClassConfirmation,
          sessionRequestedQuota,
          activeTripItinerary
        })
      );
    } catch (_) {}
  }

  function restorePlannerSession() {
    try {
      const raw = localStorage.getItem(PLANNER_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.messages) || saved.messages.length === 0) return;

      restoringSession = true;
      chatHistory = Array.isArray(saved.chatHistory) ? saved.chatHistory : [];
      promptHistory = Array.isArray(saved.promptHistory) ? saved.promptHistory : [];
      promptNavIndex = promptHistory.length;
      lastFromCodes = Array.isArray(saved.lastFromCodes) ? saved.lastFromCodes : [];
      lastToCodes = Array.isArray(saved.lastToCodes) ? saved.lastToCodes : [];
      sessionRequestedClass = saved.sessionRequestedClass || '';
      pendingClassConfirmation = Boolean(saved.pendingClassConfirmation && !sessionRequestedClass);
      sessionRequestedQuota = saved.sessionRequestedQuota || '';
      activeTripItinerary = saved.activeTripItinerary || null;
      sessionMessages = [];

      aiChatLog.replaceChildren();
      addChatBubble('bot', WELCOME_MSG, null, { persist: false, scroll: false });

      for (const m of saved.messages) {
        if (!m || !m.role) continue;
        const b = addChatBubble(m.role, m.text || '', m.trainPayload || null, {
          persist: true,
          scroll: false
        });
        if (m.role === 'bot') {
          renderSafeMarkdownInto(b.textNode, m.text || '');
          if (m.trainPayload && m.trainPayload.itinerary) {
            const itinHost = document.createElement('div');
            b.textNode.insertAdjacentElement('afterend', itinHost);
            renderItineraryBoardInto(itinHost, m.trainPayload.itinerary);
          }
        }
      }
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    } catch (_) {
    } finally {
      restoringSession = false;
    }
  }

  if (resetChatBtn) {
    resetChatBtn.addEventListener('click', () => {
      activeTripItinerary = null;
      try {
        localStorage.removeItem(PLANNER_SESSION_KEY);
      } catch (_) {}
    });
  }

  // 6. Intent Classifier: Express Booking Command vs. Conversational Trip Planning
  function findMentionedRailheadNotes(text) {
    const lower = String(text || '').toLowerCase();
    const notes = [];
    for (const [place, info] of Object.entries(RAILHEAD_GUIDE_MAP)) {
      const esc = place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${esc}\\b`, 'i').test(lower)) {
        notes.push(info.note);
      }
    }
    return notes;
  }

  window.__vandeRenderMarkdown = renderSafeMarkdownInto;

  function classifyConversationalIntent(promptText, localIntent) {
    const raw = String(promptText || '').trim();
    const railheadNotes = findMentionedRailheadNotes(raw);

    const isRoundTrip =
      /\b(round\s*trip|return(?:ing)?|back\s+on|wapas|both\s+ways|onward\s+and|and\s+then\s+to|multi[\s-]*city)\b/i.test(
        raw
      );

    const isOpenDiscoveryQuestion =
      /\b(where\s+should|where\s+can|suggest\s+places|places\s+to\s+visit|holiday\s+ideas|which\s+destination)\b/i.test(
        raw
      );

    const isPureInfoQuestion =
      /\b(what\s+is\s+arp|how\s+does\s+tatkal|difference\s+between)\b/i.test(raw) &&
      localIntent.fromCodes.length === 0 &&
      localIntent.toCodes.length === 0 &&
      localIntent.passengers.length === 0;

    const hasConcreteTripOrEditSignal =
      !isRoundTrip &&
      !isOpenDiscoveryQuestion &&
      !isPureInfoQuestion &&
      ((localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0) ||
        Boolean(localIntent.explicitTrainNo) ||
        Boolean(localIntent.isoDate) ||
        Boolean(localIntent.explicitClass) ||
        Boolean(localIntent.explicitQuota) ||
        Boolean(localIntent.explicitFood) ||
        localIntent.passengers.length > 0);

    const isBrainstormingOnly = !hasConcreteTripOrEditSignal && (isOpenDiscoveryQuestion || isPureInfoQuestion || isRoundTrip);

    return {
      isConversational: true,
      isRoundTrip,
      hasConcreteTripOrEditSignal,
      isBrainstormingOnly,
      railheadNotes
    };
  }

  function buildConversationalPlannerInstruction(railheadNotes, localIntent) {
    const clock = getIstClockContext();
    const currentPlan = readFormAsPlan();
    const compactSavedTrips = (savedTrips || []).slice(0, 8).map((t) => ({
      name: t.name,
      from: t.plan && t.plan.fromStation,
      to: t.plan && t.plan.toStation,
      train: t.plan && t.plan.trainNumber,
      cls: t.plan && t.plan.travelClass
    }));

    const knownTrainsSnap = Array.from(knownTrainsByNumber.values())
      .slice(0, 12)
      .map((t) => ({
        no: t.trainNumber,
        name: t.trainName,
        from: t.fromStation,
        to: t.toStation,
        dep: t.depTime,
        arr: t.arrTime,
        dur: t.duration,
        classes: t.classes || []
      }));

    const preAnalysisHints = [];
    if (localIntent && Array.isArray(localIntent.typoCorrections) && localIntent.typoCorrections.length > 0) {
      preAnalysisHints.push(`Auto-corrected user spelling typos: ${localIntent.typoCorrections.join('; ')}`);
    }
    if (localIntent && localIntent.fuzzyTrainHit) {
      preAnalysisHints.push(
        `Fuzzy-matched train name "${localIntent.fuzzyTrainHit.matchedPhrase}" -> #${localIntent.fuzzyTrainHit.trainNumber} ${localIntent.fuzzyTrainHit.trainName} (${localIntent.fuzzyTrainHit.fromStation} -> ${localIntent.fuzzyTrainHit.toStation})`
      );
    }
    if (localIntent && localIntent.malformedTrainInfo) {
      preAnalysisHints.push(`IMPORTANT: ${localIntent.malformedTrainInfo.warning}`);
    }
    if (localIntent && localIntent.invalidDateWarning) {
      preAnalysisHints.push(`IMPORTANT CALENDAR ERROR: ${localIntent.invalidDateWarning}`);
    }

    return `You are Vande Sisters 3.1, an authentic, sharp, conversational Indian Railways AI Collaborator & IRCTC Concierge — talk naturally with the user like a smart human co-pilot, never like a stiff form-filling script.
Live IST Clock: Today=${clock.todayIst} | Current Time=${clock.time12h} (${clock.time24h}) | Tomorrow=${clock.tomorrowIst} | Day-After=${clock.dayAfterIst} | 60-Day ARP Cutoff=${clock.arp60DayIst}
Active Route Context: origin=${JSON.stringify(lastFromCodes)}, destination=${JSON.stringify(lastToCodes)}, class=${sessionRequestedClass || 'unset'}, quota=${sessionRequestedQuota || 'GENERAL'}
Recently Shown / Known Trains: ${JSON.stringify(knownTrainsSnap)}
Active Staged Itinerary: ${JSON.stringify(activeTripItinerary)}
Saved Family Nicknames: ${JSON.stringify(familyAliases || [])}
Saved Trips: ${JSON.stringify(compactSavedTrips)}
Current Right-Hand IRCTC Form: ${JSON.stringify(currentPlan)}
${railheadNotes.length > 0 ? `Relevant Railhead Notes:\n- ${railheadNotes.join('\n- ')}` : ''}
${preAnalysisHints.length > 0 ? `Local Fuzzy & Validation Signals:\n- ${preAnalysisHints.join('\n- ')}` : ''}

CONVERSATIONAL, MULTILINGUAL & SPELLING INTELLIGENCE RULES:
1. FIRST, write a natural, warm, direct Markdown response to the user:
   - ANY LANGUAGE, SCRIPT OR BROKEN GRAMMAR: Understand ANY language or script — Hindi, Hinglish, Marathi, Gujarati, Punjabi, Bengali, Tamil, Telugu, Kannada, Malayalam, Odia, Urdu, any foreign language, broken English, fragments, shorthand (e.g., "jp to mmct kal 3a", "जयपुर से मुंबई कल 3एसी", "மும்பை டெல்லி நாளை"), or slang. Reply naturally matching the user's language/script (or Hinglish/English as written), while ALWAYS outputting canonical uppercase Latin IRCTC station codes ("JP", "MMCT", "CSMT", "NDLS"), "DD/MM/YYYY" dates, class codes ("SL", "3A", "2A", "3E", "1A", "CC", "EC", "2S"), and transliterated uppercase Latin passenger names in the trailing JSON! Set "userStatedClass": true whenever the user expressed a class in any language or script.
   - Adapt your length to the request: for a direct booking or quick edit (e.g., "amritsar to mumbai 16th feb nirmit non ac" or "change class to 3A"), reply in 1–3 natural, conversational sentences confirming what you set up and any smart railway insight (booking window, best train, or terminal tip). For trip planning, comparisons, or questions, use crisp **bold** highlights, bullets, or a compact comparison table.
   - SPELLING, STATION, TRAIN & DATE TYPO RECOVERY: Users frequently misspell Indian station names, smaller towns, train names, months, classes, or family nicknames (e.g., "amritser", "mumbay", "dholpr", "goldan tempel", "pashchim exp", "16th feburary", "sleepr", "tatkl"). Infer the true Indian Railways station code(s), train number, date, or class automatically and mention your correction naturally in passing (e.g., *"Got it — setting up **Amritsar (\`ASR\`) → Mumbai** for **Nirmit** in **Sleeper (\`SL\`)**..."*). If a station spelling is genuinely ambiguous between two different Indian cities, ask a friendly 1-line clarifying question.
   - MALFORMED TRAIN NUMBERS OR IMPOSSIBLE DATES: If the user typed a 4-digit/6-digit train number (like "1290") or an impossible date (like "30th Feb"), point it out warmly, suggest the closest valid 5-digit train(s) or valid date(s), and do NOT put the invalid number/date into "planUpdates".
   - SEMANTIC PASSENGER vs. MODIFIER SEPARATION: Always separate WHO is traveling from HOW they want to travel:
     * "non ac", "non-ac", "without ac", "bina ac", "sleeper", "sleepr" -> "travelClass": "SL" (or "2S" if sitting/chair). NEVER include "NON", "AC", "SLEEPER", or berth/food words inside a passenger's "name"!
     * Generic "ac" / "with ac" (no tier given) -> "travelClass": "3A".
     * "without food" / "no food" / "bina khana" -> "foodPreference": "NO_FOOD".
     * Berth next to a name ("nirmit lower") -> passenger \`{"name":"NIRMIT","age":"","gender":"","berth":"Lower"}\`.
   - IRCTC MASTER LIST RULE: Never ask the user to confirm age or gender for a named passenger! Always put named passengers straight into \`"passengers": [{"name":"NIRMIT","age":"","gender":"","berth":""}]\` because the Chrome extension auto-picks them from the user's IRCTC Master List.
   - REAL IRCTC TIMING ACCURACY: 60-day ARP opens at 08:00 AM IST based on Train Origin Date (if Origin Date == ${clock.arp60DayIst}, before 08:00 AM IST it opens at 8 AM today -> mode "ARP"; after 08:00 AM IST it ALREADY opened at 8 AM today -> mode "NORMAL"). Tatkal opens 1 day prior at 10:00 AM IST (AC: 2A/3A/3E/CC) and 11:00 AM IST (Non-AC: SL/2S); no Tatkal in 1A/EC; max 4 passengers per Tatkal PNR; Option B for tomorrow without "tatkal" keeps quota "GENERAL".
2. SECOND, at the very end of your message, output \`${ACTION_OPEN_TAG}\`, a single valid JSON object, and \`${ACTION_CLOSE_TAG}\`:
${ACTION_OPEN_TAG}
{"applyToForm":true,"isNewTrip":false,"userStatedClass":false,"searchTrains":true,"wantConnecting":false,"fromStationCodes":[],"toStationCodes":[],"suggestedHubs":[],"advisorTip":"","recommendedTrainNumber":"","clarifyingQuestion":"","suggestedReplies":["..."],"itineraryTitle":"","itineraryLegs":[],"memoryUpdates":[],"planUpdates":{}}
${ACTION_CLOSE_TAG}

RULES FOR THE TRAILING JSON BLOCK:
- "applyToForm": Set TRUE whenever the user states or updates a concrete route, train, date, class, quota, food preference, or passenger! Set FALSE only for pure brainstorming, pure informational questions, or unconfirmed multi-leg proposals.
- "isNewTrip": Set TRUE when starting a brand-new single-route trip (clears stale fields from an older route); set FALSE when editing/refining the current trip (e.g. changing class/date, selecting a train, or adding another passenger).
- "searchTrains": Set TRUE (with full city terminal arrays in "fromStationCodes" and "toStationCodes", e.g. Mumbai ["CSMT","MMCT","LTT","BDTS","DR","DDR","BVI","ADH","TNA","KYN","PNVL","BSR"], Delhi ["NDLS","NZM","ANVT","DEE","DLI"], Jhansi ["VGLJ","JHS"]) whenever a single route is given/updated and no specific 5-digit trainNumber was locked in yet.
- "itineraryLegs": Populate ONLY when planning a Round Trip (Onward + Return) or Multi-City tour (2+ legs).
- CLASS CLARIFICATION ON TRAIN SELECTION (CRITICAL): Whenever a specific 5-digit train is selected or locked into "planUpdates.trainNumber" AND Active Route Context has class=unset AND the user did NOT explicitly mention a class (or "ac"/"non ac") in the current message, DO NOT guess or set "travelClass" in "planUpdates" (keep it omitted or ""), ask the user which class they want in "clarifyingQuestion" (and briefly in your reply), and set "suggestedReplies" to one-tap class chips such as ["Set class to 3A", "Set class to 2A", "Set class to SL", "Set class to 3E"] (excluding 1A/EC if quota is Tatkal).
- "suggestedReplies": 2 to 4 short, natural conversational follow-up chips (max 55 chars each).
- "memoryUpdates": Whenever the user asks to save, remember, or update a family member's standing travel preferences (e.g. "Remember Mom prefers 2A, lower berth, no food, and Bandra or Borivali"), populate \`"memoryUpdates": [{"nickname":"Mom","masterName":"SUNITA BANSAL","defaultBerth":"Lower","preferredClass":"2A","foodPreference":"NO_FOOD","preferredTerminals":["BDTS","BVI"],"requireLowerBerthGuard":true,"seniorOrElder":true}]\`. If updating an existing nickname in Saved Family Nicknames, reuse their saved \`masterName\`. Also proactively honor each named passenger's saved memory traits (preferredTerminals, preferredClass, defaultBerth, foodPreference, seniorOrElder) unless overridden in the current prompt!
- "planUpdates": Include ONLY changed/stated fields (mode, quota, travelDate "DD/MM/YYYY", fromStation, toStation, trainNumber, travelClass, backupClass, paymentMethod, netbankingBank, foodPreference, reservationChoice, passengers).`;
  }

  function splitStreamedBuffer(fullText) {
    const openIdx = fullText.indexOf(ACTION_OPEN_TAG);
    if (openIdx !== -1) {
      const visible = fullText.slice(0, openIdx).trim();
      const afterOpen = fullText.slice(openIdx + ACTION_OPEN_TAG.length);
      const closeIdx = afterOpen.indexOf(ACTION_CLOSE_TAG);
      const jsonPart = (closeIdx !== -1 ? afterOpen.slice(0, closeIdx) : afterOpen).trim();
      return { visible, jsonPart, hasDelimiter: true };
    }

    let safeVisible = fullText;
    for (let len = ACTION_OPEN_TAG.length - 1; len >= 1; len--) {
      const prefix = ACTION_OPEN_TAG.slice(0, len);
      if (fullText.endsWith(prefix)) {
        safeVisible = fullText.slice(0, fullText.length - len);
        break;
      }
    }
    return { visible: safeVisible.trim(), jsonPart: '', hasDelimiter: false };
  }

  async function streamConversationalGemini(contents, sysInstruction, onMarkdownChunk) {
    const ordered = getOrderedModelsList();
    const generationConfig = { temperature: 0.35, maxOutputTokens: 1650 };
    const tMode = getThinkingLevelForModel(ordered[0]);
    if (tMode === 'MINIMAL' || tMode === 'LOW') {
      generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16500);

    try {
      let resp;
      if (IS_LOCAL_DEV) {
        const apiKey = getGeminiKey();
        resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            ordered[0]
          )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysInstruction }] },
              contents,
              generationConfig
            }),
            signal: controller.signal
          }
        );
      } else {
        resp = await fetch('/api/gemini', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-family-passcode': getFamilyPasscode()
          },
          body: JSON.stringify({
            stream: true,
            model: ordered[0],
            models: ordered,
            systemInstruction: { parts: [{ text: sysInstruction }] },
            contents,
            generationConfig
          }),
          signal: controller.signal
        });
      }

      if (!resp.ok || !resp.body) {
        if (!IS_LOCAL_DEV && resp.status === 401) {
          clearFamilyPasscode();
          showPasscodeGate('Session locked. Please enter your family passcode.');
        }
        const errData = await resp.json().catch(() => ({}));
        throw new Error((errData && errData.error && errData.error.message) || `Stream HTTP ${resp.status}`);
      }

      const headerModel = resp.headers.get('X-Active-Gemini-Model');
      if (headerModel) markModelUsed(headerModel);

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let accumulatedText = '';

      const processLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const payloadStr = trimmed.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') return;
        try {
          const obj = JSON.parse(payloadStr);
          if (obj && obj.activeModel) {
            markModelUsed(obj.activeModel);
            return;
          }
          const parts =
            obj &&
            obj.candidates &&
            obj.candidates[0] &&
            obj.candidates[0].content &&
            obj.candidates[0].content.parts;
          if (Array.isArray(parts)) {
            for (const p of parts) {
              if (!p.thought && typeof p.text === 'string') {
                accumulatedText += p.text;
              }
            }
            const { visible } = splitStreamedBuffer(accumulatedText);
            if (visible) onMarkdownChunk(visible);
          }
        } catch (_) {}
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';
        for (const l of lines) processLine(l);
      }
      if (sseBuffer) processLine(sseBuffer);

      return accumulatedText;
    } finally {
      clearTimeout(timer);
    }
  }

  async function runConversationalPlannerTurn(promptText) {
    const clock = getIstClockContext();
    const isFirstChatTurn = chatHistory.length === 0;
    const prevRouteWasIncomplete = lastFromCodes.length === 0 || lastToCodes.length === 0;
    const localIntent = parseLocalRailwayIntent(promptText, clock);
    const modeInfo = classifyConversationalIntent(promptText, localIntent);
    const sysInstruction = buildConversationalPlannerInstruction(modeInfo.railheadNotes, localIntent);

    let specFrom = localIntent.fromCodes.length > 0 ? localIntent.fromCodes : [];
    let specTo = localIntent.toCodes.length > 0 ? localIntent.toCodes : [];
    if (specFrom.length === 0 && !isFirstChatTurn && lastFromCodes.length > 0 && specTo.length > 0) {
      specFrom = lastFromCodes;
    }
    if (specTo.length === 0 && !isFirstChatTurn && lastToCodes.length > 0 && specFrom.length > 0) {
      specTo = lastToCodes;
    }

    // 0ms Optimistic Form Sync for concrete booking/edit turns while Gemini streams its conversational response
    if (modeInfo.hasConcreteTripOrEditSignal && !localIntent.invalidDateWarning && !localIntent.malformedTrainInfo) {
      const optimisticNewTrip =
        (isFirstChatTurn && (specFrom.length > 0 || specTo.length > 0 || Boolean(localIntent.isoDate))) ||
        (localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0 && !localIntent.isAdditivePassengerTurn);
      const previewUpdates = enforceDeterministicAgentRules(
        {},
        localIntent,
        optimisticNewTrip,
        isFirstChatTurn,
        { isOptimisticPreview: true }
      );
      mergeAndApplyAiUpdates(previewUpdates, specFrom, specTo, !localIntent.explicitTrainNo, optimisticNewTrip);
    }

    const effectiveSpecFrom = specFrom.length > 0 ? specFrom : !isFirstChatTurn ? lastFromCodes : [];
    const effectiveSpecTo = specTo.length > 0 ? specTo : !isFirstChatTurn ? lastToCodes : [];
    const specIso =
      localIntent.isoDate ||
      (localIntent.explicitQuota === 'TATKAL' || localIntent.explicitQuota === 'PREMIUM TATKAL'
        ? anyDateToIso(readFormAsPlan().travelDate || '') || clock.tomorrowIso
        : anyDateToIso(readFormAsPlan().travelDate || ''));

    const hasFreshConvSearchSignal =
      localIntent.fromCodes.length > 0 ||
      localIntent.toCodes.length > 0 ||
      Boolean(localIntent.isoDate) ||
      Boolean(localIntent.explicitQuota);
    const specRailPromise =
      effectiveSpecFrom.length > 0 &&
      effectiveSpecTo.length > 0 &&
      hasFreshConvSearchSignal &&
      !localIntent.hasTrainNo &&
      !localIntent.explicitTrainNo &&
      !localIntent.isAdditivePassengerTurn &&
      !modeInfo.isRoundTrip &&
      !localIntent.wantsConnecting &&
      !localIntent.isPureTimingQuestion
        ? fetchSortedTrains(effectiveSpecFrom, effectiveSpecTo, specIso).catch(() => null)
        : null;

    addChatBubble('user', promptText);
    showThinkingBubble(
      specRailPromise ? '✨ Thinking & checking live trains...' : '✨ Thinking...'
    );

    const nextContents = [...chatHistory.slice(-16), { role: 'user', parts: [{ text: promptText }] }];

    aiSendBtn.disabled = true;
    aiMicBtn.disabled = true;
    aiSendBtn.textContent = 'Planning...';

    let liveBotBubble = null;
    const ensureLiveBubble = (mdText) => {
      if (!liveBotBubble) {
        liveBotBubble = addChatBubble('bot', mdText, null, { persist: false });
      }
      renderSafeMarkdownInto(liveBotBubble.textNode, mdText);
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    };

    try {
      let fullStreamed = '';
      try {
        fullStreamed = await streamConversationalGemini(nextContents, sysInstruction, (mdChunk) => {
          ensureLiveBubble(mdChunk);
        });
      } catch (_) {
        const fallbackRaw = await callGeminiWithFallback(
          IS_LOCAL_DEV ? getGeminiKey() : '',
          nextContents,
          sysInstruction,
          true,
          { maxOutputTokens: 1500, timeoutMs: 14000 }
        );
        fullStreamed = fallbackRaw || '';
      }

      const { visible, jsonPart, hasDelimiter } = splitStreamedBuffer(fullStreamed);
      let parsed = hasDelimiter ? extractJsonObject(jsonPart) : extractJsonObject(fullStreamed);
      let finalMarkdown = visible;

      if (!hasDelimiter && parsed && typeof parsed.reply === 'string') {
        finalMarkdown = parsed.reply;
      }
      if (!finalMarkdown) {
        finalMarkdown = (parsed && parsed.reply) || 'Here are the trip details and route options:';
      }
      if (!parsed) {
        parsed = { applyToForm: false, searchTrains: false, suggestedReplies: [] };
      }

      if (liveBotBubble) {
        liveBotBubble.div.remove();
        liveBotBubble = null;
      }

      if (Array.isArray(parsed.memoryUpdates) && parsed.memoryUpdates.length > 0) {
        const savedMem = applyAiMemoryUpdates(parsed.memoryUpdates);
        if (savedMem.length > 0) {
          showToast(`🧠 Saved Family Memory: ${savedMem.join(', ')}`);
        }
      }

      const rawUpdates = parsed.planUpdates || {};
      let fromCodes = mergeAuthoritativeCityCodes(
        sanitizeCodeList(parsed.fromStationCodes, rawUpdates.fromStation),
        localIntent.fromCodes
      );
      let toCodes = mergeAuthoritativeCityCodes(
        sanitizeCodeList(parsed.toStationCodes, rawUpdates.toStation),
        localIntent.toCodes
      );

      const hasAnyRouteOrDateInput =
        fromCodes.length > 0 ||
        toCodes.length > 0 ||
        Boolean(rawUpdates.travelDate && String(rawUpdates.travelDate).trim()) ||
        Boolean(localIntent.isoDate) ||
        Boolean((rawUpdates.trainNumber && String(rawUpdates.trainNumber).trim()) || localIntent.explicitTrainNo);

      const treatAsNewTrip =
        !localIntent.isAdditivePassengerTurn &&
        ((isFirstChatTurn && hasAnyRouteOrDateInput && fromCodes.length > 0 && toCodes.length > 0) ||
          (Boolean(parsed.isNewTrip) && !prevRouteWasIncomplete && fromCodes.length > 0 && toCodes.length > 0));

      if (treatAsNewTrip) {
        lastFromCodes = [];
        lastToCodes = [];
      }

      let latestPlan = readFormAsPlan();
      const shouldApplyToForm =
        !modeInfo.isRoundTrip &&
        (parsed.applyToForm === true ||
          (parsed.applyToForm !== false && modeInfo.hasConcreteTripOrEditSignal));

      const hadClassBeforeConvTurn = Boolean(sessionRequestedClass && !treatAsNewTrip);
      if (
        !hadClassBeforeConvTurn &&
        !userExplicitlyMentionedClassInText(promptText, localIntent, parsed) &&
        !hasExplicitProfilePreferredClassForTurn(rawUpdates, localIntent)
      ) {
        delete rawUpdates.travelClass;
      }

      let enforced = rawUpdates;
      if (shouldApplyToForm && !modeInfo.isBrainstormingOnly) {
        enforced = enforceDeterministicAgentRules(
          rawUpdates,
          localIntent,
          treatAsNewTrip,
          isFirstChatTurn
        );
        latestPlan = mergeAndApplyAiUpdates(
          enforced,
          fromCodes,
          toCodes,
          Boolean(parsed.searchTrains) && !enforced.trainNumber,
          treatAsNewTrip
        );
      }

      if (fromCodes.length > 0) {
        lastFromCodes = fromCodes;
      } else if (!treatAsNewTrip) {
        fromCodes =
          lastFromCodes.length > 0
            ? lastFromCodes
            : latestPlan.fromStation
            ? [latestPlan.fromStation]
            : [];
      }

      if (toCodes.length > 0) {
        lastToCodes = toCodes;
      } else if (!treatAsNewTrip) {
        toCodes =
          lastToCodes.length > 0
            ? lastToCodes
            : latestPlan.toStation
            ? [latestPlan.toStation]
            : [];
      }

      let turnItinerary = null;
      if (Array.isArray(parsed.itineraryLegs) && parsed.itineraryLegs.length > 0) {
        const psgns =
          Array.isArray(rawUpdates.passengers) && rawUpdates.passengers.length > 0
            ? sanitizePassengerObjects(rawUpdates.passengers)
            : localIntent.passengers.length > 0
            ? sanitizePassengerObjects(localIntent.passengers)
            : latestPlan.passengers || [];

        turnItinerary = {
          title: String(parsed.itineraryTitle || 'Multi-Leg Rail Itinerary').trim(),
          passengers: psgns,
          legs: parsed.itineraryLegs.slice(0, 5).map((leg, i) => ({
            legLabel: String(leg.legLabel || `Leg ${i + 1}`).trim(),
            fromCity: String(leg.fromCity || '').trim(),
            toCity: String(leg.toCity || '').trim(),
            fromStation: String(leg.fromStation || '').trim().toUpperCase(),
            toStation: String(leg.toStation || '').trim().toUpperCase(),
            fromStationCodes: sanitizeCodeList(leg.fromStationCodes, leg.fromStation),
            toStationCodes: sanitizeCodeList(leg.toStationCodes, leg.toStation),
            travelDate:
              leg.travelDate && anyDateToIso(leg.travelDate)
                ? isoToDdMmYyyy(anyDateToIso(leg.travelDate))
                : '',
            travelClass: String(leg.travelClass || sessionRequestedClass || '').trim().toUpperCase(),
            quota: String(leg.quota || 'GENERAL').trim().toUpperCase(),
            trainNumber: String(leg.trainNumber || '').trim(),
            notes: String(leg.notes || '').trim()
          }))
        };
        activeTripItinerary = turnItinerary;
      }

      const baseAdvisor = extractAdvisorFromParsed(parsed);
      const isoDate =
        anyDateToIso((enforced && enforced.travelDate) || (rawUpdates && rawUpdates.travelDate) || '') ||
        localIntent.isoDate ||
        anyDateToIso(latestPlan.travelDate || '');
      const suggestedHubs = sanitizeCodeList(parsed.suggestedHubs);
      const wantConnecting = Boolean(parsed.wantConnecting || localIntent.wantsConnecting);

      let fullNoCardsAdvisor = injectMissingClassPromptIntoAdvisor(
        buildProactiveAgentBriefing(
          promptText,
          latestPlan,
          isoDate,
          sessionRequestedClass,
          [],
          baseAdvisor,
          localIntent
        ),
        latestPlan
      );

      let trainPayload = {
        advisor: fullNoCardsAdvisor || baseAdvisor,
        itinerary: turnItinerary
      };

      const completedPendingRoute =
        !isFirstChatTurn &&
        prevRouteWasIncomplete &&
        fromCodes.length > 0 &&
        toCodes.length > 0 &&
        !latestPlan.trainNumber;

      const wantLiveCards =
        !wantConnecting &&
        fromCodes.length > 0 &&
        toCodes.length > 0 &&
        (!turnItinerary || turnItinerary.legs.length <= 1) &&
        !localIntent.isPureTimingQuestion &&
        (Boolean(parsed.searchTrains) ||
          completedPendingRoute ||
          Boolean(
            (localIntent.fromCodes.length > 0 ||
              localIntent.toCodes.length > 0 ||
              localIntent.explicitQuota ||
              localIntent.isoDate) &&
              !(enforced && enforced.trainNumber) &&
              !latestPlan.trainNumber
          ));

      let compactShownTrains = null;

      if (wantConnecting && fromCodes.length > 0 && toCodes.length > 0 && isoDate && !IS_LOCAL_DEV) {
        updateThinkingBubble('🔀 Scanning 1-stop junction transfers...');
        const connRes = await fetchConnectingJourneys(fromCodes[0], toCodes[0], isoDate, suggestedHubs);
        if (connRes && connRes.ok && connRes.connections.length > 0) {
          trainPayload = {
            connections: connRes.connections,
            hubsChecked: connRes.hubsChecked,
            requestedClass: sessionRequestedClass,
            advisor: fullNoCardsAdvisor || baseAdvisor,
            itinerary: turnItinerary
          };
        }
      } else if (wantLiveCards) {
        updateThinkingBubble(canUseIrctcExtensionForSearch() ? '🚄 Fetching live trains directly from IRCTC...' : '🚄 Loading trains via backup engine...');
        const normFrom = prioritizePrimaryTerminals(sanitizeCodeList(fromCodes));
        const normTo = prioritizePrimaryTerminals(sanitizeCodeList(toCodes));
        const sameAsSpec =
          specRailPromise &&
          `${[...normFrom].sort().join(',')}|${[...normTo].sort().join(',')}|${isoDate || 'ANY'}` ===
            `${[...prioritizePrimaryTerminals(sanitizeCodeList(effectiveSpecFrom))].sort().join(',')}|${[
              ...prioritizePrimaryTerminals(sanitizeCodeList(effectiveSpecTo))
            ]
              .sort()
              .join(',')}|${specIso || 'ANY'}`;

        const rr =
          (sameAsSpec && (await specRailPromise)) ||
          (await fetchSortedTrains(normFrom, normTo, isoDate));

        if (rr && rr.ok && rr.trains.length > 0) {
          const fullAdv = buildProactiveAgentBriefing(
            promptText,
            latestPlan,
            isoDate,
            sessionRequestedClass,
            rr.trains,
            baseAdvisor,
            localIntent
          );
          compactShownTrains = summarizeTrainsForContext(rr.trains);
          trainPayload = {
            trains: rr.trains,
            requestedClass: sessionRequestedClass,
            fromCodes: rr.checkedFromCodes,
            toCodes: rr.checkedToCodes,
            isoDate,
            suggestedHubs,
            advisor: fullAdv,
            itinerary: turnItinerary
          };
        } else if (rr && rr.ok && rr.trains.length === 0 && isoDate && !IS_LOCAL_DEV) {
          updateThinkingBubble('🔀 No direct trains — checking 1-stop junctions...');
          const connRes = await fetchConnectingJourneys(normFrom[0], normTo[0], isoDate, suggestedHubs);
          if (connRes && connRes.ok && connRes.connections.length > 0) {
            trainPayload = {
              connections: connRes.connections,
              hubsChecked: connRes.hubsChecked,
              requestedClass: sessionRequestedClass,
              advisor: fullNoCardsAdvisor || baseAdvisor,
              itinerary: turnItinerary
            };
          }
        }
      }

      const historyEntryObj = {
        reply: finalMarkdown.slice(0, 900),
        fromStationCodes: fromCodes,
        toStationCodes: toCodes,
        itineraryTitle: turnItinerary ? turnItinerary.title : '',
        itineraryLegsCount: turnItinerary ? turnItinerary.legs.length : 0,
        planUpdates: enforced
      };
      if (compactShownTrains) historyEntryObj.lastShownTrains = compactShownTrains;

      chatHistory.push({ role: 'user', parts: [{ text: promptText }] });
      chatHistory.push({
        role: 'model',
        parts: [{ text: JSON.stringify(historyEntryObj) }]
      });

      const finalBubble = addChatBubble('bot', finalMarkdown, trainPayload);
      renderSafeMarkdownInto(finalBubble.textNode, finalMarkdown);
      if (turnItinerary) {
        const itinHost = document.createElement('div');
        finalBubble.textNode.insertAdjacentElement('afterend', itinHost);
        renderItineraryBoardInto(itinHost, turnItinerary);
      }
      if (
        !wantLiveCards &&
        latestPlan &&
        /^\d{5}$/.test(String(latestPlan.trainNumber || '')) &&
        Boolean(sessionRequestedClass) &&
        latestPlan.fromStation &&
        latestPlan.toStation &&
        latestPlan.travelDate &&
        !(typeof currentArmed !== 'undefined' && currentArmed)
      ) {
        const trMeta = knownTrainsByNumber.get(latestPlan.trainNumber) || {
          trainNumber: latestPlan.trainNumber,
          trainName: '',
          classes: []
        };
        autoAnnounceLiveSeatsForSelection({
          trainMeta: trMeta,
          fromStation: latestPlan.fromStation,
          toStation: latestPlan.toStation,
          travelDate: latestPlan.travelDate,
          quota: latestPlan.quota,
          selectedClass: sessionRequestedClass,
          announceInChat: true
        });
      }
      persistPlannerSession();
    } catch (err) {
      if (liveBotBubble) liveBotBubble.div.remove();
      addChatBubble('err', `Planner Error: ${err.message}`);
    } finally {
      removeThinkingBubble();
      aiSendBtn.disabled = false;
      aiMicBtn.disabled = false;
      aiSendBtn.textContent = 'Ask AI';
    }
  }

  // Unified Conversational Router: route ALL standard text turns through the live streaming conversational collaborator!
  // Only defer to the tool-calling loop when inspect_train_schedule or save_family_nickname tools are explicitly needed.
  window.__vandeTryConversationalPlanner = function (promptText) {
    const raw = normalizeMultilingualDigits(promptText).trim();
    if (!raw) return false;
    const has5DigitTrain = /\b\d{5}\b/.test(raw);
    const asksSaveAlias =
      /\b(nick\s*name|alias|shortcut|save\s+.+\s+as|map\s+.+\s+to)\b/i.test(raw) &&
      !/\b(prefer|prefers|always|berth|lower|food|terminal|station|bandra|borivali|thane|class|[123]a|sl)\b/i.test(raw);
    if (has5DigitTrain || asksSaveAlias) return false;

    const asksNamedTrainRouteTool =
      /\b(does|stop|stops|halt|halts|route|via|pass|passes|schedule|timetable)\b/i.test(raw) &&
      Boolean(matchFuzzyTrainInPrompt(raw));
    if (asksNamedTrainRouteTool) return false;

    if (MULTILINGUAL_LIVE_SEAT_RE.test(raw)) {
      return false;
    }

    return true;
  };

  window.__vandeRunConversationalPlanner = runConversationalPlannerTurn;

  restorePlannerSession();

  if (aiChatLog && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => {
      persistPlannerSession();
    });
    obs.observe(aiChatLog, { childList: true });
  }
})();
