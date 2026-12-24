// ============================================================================
// 🧠 هسته فرماندهی دستیار هوشمند پشتیبانی (sidepanel.js) - نسخه ۴۹.۵.۰ پایدار
// ویژگی‌های کلیدی و تضمین‌شده این نسخه:
// ۱. انحصار کامل روی مدل‌های مجاز: gemini-3.5-flash-lite، gemini-3.1-flash-lite و gemini-3.5-flash
// ۲. ویس مرورگر بدون تکرار در لحظه توقف و بدون حذف پارت‌های قبلی (State-Locked Buffer)
// ۳. ویس رمبلر پارت‌به‌پارت (16kHz Mono WAV + FIFO Queue) با حفظ ۱۰۰٪ پارت‌های اول تا آخر
// ۴. تشخیص آنی و حساس ۲۵ کارتریج و تگ‌های گپیفای به محض تایپ/پیست در رادار یا ایده خام
// ۵. سوییچ خودکار دوطرفه (Direct <-> Cloudflare Worker) و Failover بین مدل‌های ۳.۵ و ۳.۱ جهت حذف کامل تایم‌اوت
// ۶. ساعت زنده لپ‌تاپ در هدر + آگاهی زمانی پنهان از سیکل‌های ساتنا/پایا و ساعات کاری بانک
// ۷. پالایشگر لحن v3.4 مجهز به محافظ گیومه «...»، حذف عبارات دستوری/اداری و قفل ضمیر «شما»
// ============================================================================

const STORAGE_API_KEY_NAME = "gemini_active_api_key";
const LEGACY_STORAGE_KEYS = [
    "geminiApiKey", "googleAiStudioKey", "apiKey", "userApiKey",
    "gemini_api_key", "google_api_key", "api_key", "apiToken"
];

const CONFIG = {
    DEFAULT_MODEL: "gemini-3.5-flash-lite",
    FAILOVER_MODEL: "gemini-3.1-flash-lite",
    AI_ROUTER_MODEL: "gemini-3.1-flash-lite",
    FALLBACK_MODELS_CHAIN: [
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash"
    ],
    VOICE_PRIMARY_MODEL: "gemini-3.5-flash-lite",
    VOICE_FALLBACK_MODELS: [
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash"
    ],
    WORKER_ENDPOINT: "https://small-rain-69cb.a-sanaye.workers.dev",
    DIRECT_ENDPOINT: "https://generativelanguage.googleapis.com",
    REQUEST_TIMEOUT_MS: 15000,     // تایم‌اوت ۱۵ ثانیه‌ای برای هر تلاش جهت جلوگیری از قفل شدن
    RAMBLER_MIN_CHUNK_MS: 14000,   // شروع رصد مکث پس از ۱۴ ثانیه صحبت
    RAMBLER_MAX_CHUNK_MS: 26000,   // برش اجباری پارت در ثانیه ۲۶ حتی بدون مکث
    RAMBLER_SILENCE_RMS: 0.020,    // آستانه سکوت بین جملات
    RAMBLER_SILENCE_HOLD_MS: 380   // مدت مکث طبیعی برای برش تمیز بین کلمات
};

// ============================================================================
// 🎯 ۱. جدول مسیریابی وزنی ۲۵ کارتریج (CARTRIDGE_ROUTING_TABLE) - هماهنگ با ۱۰ فایل Google Docs
// ============================================================================
const CARTRIDGE_ROUTING_TABLE = [
    {
        id: "CART_01",
        aliases: ["CART_01", "CART_01_FIAT_DEPOSIT", "CART_01_FIAT_GATEWAY_SHABA"],
        folderId: "FOLDER_01_FIAT_DEPOSIT",
        type: "CORE",
        label: "💳 ۱. واریز ریالی و مستقیم",
        gapifyTags: { base: "آموزش", main: ["واریز-ریالی"], sub: ["کارت-به-کارت", "واریز-مستقیم"] },
        anchors: ["واریز ریالی", "کارت به کارت", "حساب به حساب", "واریز مستقیم", "وندار", "سنا ایمن مبادله", "از حسابم کم شده", "از کارتم کم شده", "برگشت نخورده", "شناسه واریز", "واریز با شناسه", "پول ریختم", "حسابم شارژ نشده", "واریز تومانی", "واریز تومان", "شارژ ریالی", "واریز از درگاه", "درگاه بانکی"],
        keywords: ["سامانه پل", "انتقال پل", "ساتنا", "15 میلیون", "45 دقیقه", "فیش واریزی", "رسید بانکی", "درگاه پرداخت", "کسر شده", "واریز کردم نیومده", "واریز ریال", "شارژ تومانی", "شاپرک", "واریز مستقیم"],
        negatives: ["تتر", "txid", "هش تراکنش", "برداشت ریالی", "ممو"]
    },
    {
        id: "CART_02",
        aliases: ["CART_02", "CART_02_FIAT_THIRD_PARTY_IBAN", "CART_02_THIRD_PARTY_DEPOSIT"],
        folderId: "FOLDER_01_FIAT_DEPOSIT",
        type: "CORE",
        label: "💳 ۲. کارت ثبت‌نشده و واریز غیر",
        gapifyTags: { base: "آموزش", main: ["مالی", "واریز-ریالی"], sub: ["رابط-کاربری"] },
        anchors: ["کارت ثبت نشده", "شبا ثبت نشده", "کارت مادرم", "کارت همسرم", "کارت پدرم", "کارت دوستم", "کارت شخص دیگر", "حساب غیر", "کارت غیر", "زیر 18 سال", "به نام خودم نیست", "کارت یکی دیگه", "افزودن کارت", "افزودن شبا", "ثبت کارت بانکی", "ثبت شبا", "شماره شبا"],
        keywords: ["اطلاعات بانکی", "بانک تجارت", "شبای جدید", "4 رقم آخر", "چهار رقم آخر", "عودت وجه", "مالک کارت", "تایید کارت بانکی", "کارت جدید", "شماره کارت جدید", "کارت بانکی رد شده"],
        negatives: ["تتر", "رمزارز", "هش تراکنش", "ممو", "txid"]
    },
    {
        id: "CART_03",
        aliases: ["CART_03", "CART_03_FIAT_WITHDRAW", "CART_03_FIAT_WITHDRAW_PAYA"],
        folderId: "FOLDER_02_FIAT_WITHDRAW",
        type: "CORE",
        label: "🏦 ۳. برداشت ریالی و پایا",
        gapifyTags: { base: "عملیات", main: ["برداشت-ریالی"], sub: [] },
        anchors: ["برداشت ریالی", "برداشت تومانی", "سقف برداشت روزانه", "در انتظار ارسال به بانک", "ارسال به بانک", "سیکل پایا", "به حسابم نخوابیده", "کد رهگیری بانک", "برداشت زدم نیومده", "تسویه ریالی", "پولم کی واریز میشه", "برداشت تومان", "تسویه تومانی"],
        keywords: ["200 میلیون", "واریز آنی", "پرداخت یار", "پایا", "برداشت وجه", "انتقال به بانک", "واریز به حساب بانکی", "برداشت پول", "کی به حسابم میشینه", "سیکل بانکی"],
        negatives: ["txid", "هش تراکنش", "شبکه trc20", "تتر", "واریز ریالی"]
    },
    {
        id: "CART_04",
        aliases: ["CART_04", "CART_04_FATA_72H_SECURITY_LOCKS", "CART_04_SECURITY_72H", "CART_05_SECURITY_72H_LIMIT", "CART_06_FATA_JUDICIAL_BLOCK"],
        folderId: "FOLDER_03_FATA_SECURITY",
        type: "CORE",
        label: "🔒 ۴. محدودیت ۷۲ ساعته و فتا",
        gapifyTags: { base: "عملیات", main: ["پندینگ", "اعتراض-به-۷۲-ساعت"], sub: [] },
        anchors: ["72 ساعت", "محدودیت سه روزه", "پلیس فتا", "محدودیت برداشت ارزی", "برداشت ارزی منو کنسل", "برداشتمو لغو کن", "حساب اجاره ای", "محدودیت 24 ساعته", "fndk", "ecasb", "مسدودی قضایی", "حسابم مسدود شده", "محدودیت برداشت"],
        keywords: ["در حال پردازش", "در حال بررسی مانده", "کار در منزل", "فیشینگ", "حکم قضایی", "لغو برداشت", "قفل برداشت", "بررسی امنیتی", "محدودیت زمانی", "رفع مسدودی", "مسدود شده", "فتا"],
        negatives: ["استیکینگ", "کارت هدیه"]
    },
    {
        id: "CART_05",
        aliases: ["CART_05", "CART_05_CRYPTO_DEPOSIT_ISSUES", "CART_07_CRYPTO_DEPOSIT_TXID"],
        folderId: "FOLDER_04_CRYPTO_DEPOSIT",
        type: "CORE",
        label: "📥 ۵. واریز ارزی و توکن فیک",
        gapifyTags: { base: "آموزش", main: ["واریز-ارزی"], sub: [] },
        anchors: ["توکن فیک", "bep20 token", "اسمارت کانترکت", "تتر واریز کردم نیومده", "ارز واریز کردم نیومده", "هش چیه", "کد هش", "اتریوم روی شبکه base", "txid", "هش تراکنش", "واریز رمزارز", "واریز ارزی", "واریز ارز", "واریز تتر", "واریز به کیف پول بیت پین", "شارژ ارزی"],
        keywords: ["آوالانچ", "beacon chain", "آربیتروم", "لایتنینگ", "کانفرم شبکه", "به کیف پولم ننشسته", "تایید شبکه", "آدرس واریز", "لینک تراکنش", "شناسه تراکنش", "bscscan", "tronscan", "etherscan", "tonscan", "solscan"],
        negatives: ["شبا", "پایا", "درگاه بانکی", "کارت به کارت", "این برداشت شما", "برداشت از بیت پین"]
    },
    {
        id: "CART_06",
        aliases: ["CART_06", "CART_06_CRYPTO_RECOVERY_MEMO", "CART_08_MEMO_TAG_WRONG_NETWORK"],
        folderId: "FOLDER_04_CRYPTO_DEPOSIT",
        type: "CORE",
        label: "📥 ۶. ریکاوری ممو و شبکه اشتباه",
        gapifyTags: { base: "عملیات", main: ["واریز-ارزی"], sub: ["شبکه-تون", "پیگیری"] },
        anchors: ["واریز بدون ممو", "ممو رو نزدم", "ممو نزدم", "تگ نزدم", "کد ممو اشتباه", "اسکرین ریکورد", "شبکه اشتباه", "opbnb", "هزینه ریکاوری", "txid مرجوع", "شناسه هش بازگشت وجه", "برگشت خورده به ولت صرافی", "بازیابی ارز", "ریکاوری ارز", "فراموشی ممو"],
        keywords: ["15 تتر", "20 تتر", "3 تا 6 ماه", "کنترل ریسک", "ممو", "memo", "tag", "تگ ممو", "عودت ارز", "ممو یادم رفت", "ریکاوری"],
        negatives: ["پایا", "شبا", "درگاه بانکی"]
    },
    {
        id: "CART_07",
        aliases: ["CART_07", "CART_07_CRYPTO_WITHDRAW_NETWORKS", "CART_09_CRYPTO_WITHDRAW_STATUS"],
        folderId: "FOLDER_05_CRYPTO_WITHDRAW",
        type: "CORE",
        label: "📤 ۷. برداشت ارزی و شبکه‌ها",
        gapifyTags: { base: "آموزش", main: ["برداشت-ارزی", "کارمزد"], sub: [] },
        anchors: ["برداشت ترون غیر فعال", "فقط انتقال داخلی فعاله", "موبایل یا ایمیل اشتباه است", "آدرس نامعتبره", "بیت پین به بیت پین", "انتقال داخلی", "از سمت شما تایید شده ولی کیف پولم شارژ نشده", "برداشت رمزارز", "برداشت ارزی", "برداشت ارز", "برداشت تتر", "این برداشت شما", "برداشت شما از بیت پین", "در شبکه هم موفق", "انتقال به کیف پول", "bscscan.com/tx", "tronscan.org", "etherscan.io", "tonscan.org", "solscan.io", "arbiscan.io"],
        keywords: ["شبکه trc20", "کارمزد برداشت", "بدون ممو", "انتقال تتر", "کارمزد شبکه", "انتقال ارز", "آدرس مقصد", "شبکه انتقال", "شبکه bep20", "شبکه erc20", "شبکه بایننس", "شبکه تون", "bscscan", "tronscan", "etherscan", "tonscan", "solscan", "arbiscan", "polygonscan", "txid", "هش تراکنش", "لینک تراکنش", "تایید شبکه", "کانفرم شبکه", "برداشت موفق"],
        negatives: ["پایا", "ساتنا", "شبا", "درگاه بانکی", "کارت به کارت"]
    },
    {
        id: "CART_08",
        aliases: ["CART_08", "CART_08_SANCTIONS_FLAG_WALLET", "CART_10_SANCTIONS_BANNED_ADDRESS"],
        folderId: "FOLDER_05_CRYPTO_WITHDRAW",
        type: "CORE",
        label: "🛡️ ۸. تحریم، فلگ و ولت واسط",
        gapifyTags: { base: "آموزش", main: ["فلگ"], sub: [] },
        anchors: ["بیت پین تحریم شده", "لیست صرافی های تحریم شده", "خزانه داری آمریکا", "کیف پول واسط", "ولت واسط", "مستقیم به صرافی خارجی", "احتمال فریز شدن تتر", "تراکنش پرریسک", "آدرس ممنوعه", "فلگ شده"],
        keywords: ["کوینکس", "توبیت", "بایننس", "بیتیونیکس", "صرافی تحریم", "فلگ", "تراست ولت", "صرافی خارجی", "تحریم", "فریز تتر"],
        negatives: ["پایا", "درگاه بانکی"]
    },
    {
        id: "CART_09",
        aliases: ["CART_09", "CART_09_KYC_LEVELS_FOREIGN_NATIONALS", "CART_11_KYC_VERIFICATION_LEVELS"],
        folderId: "FOLDER_06_KYC_ACCOUNT_AUTH",
        type: "CORE",
        label: "🪪 ۹. مدارک احراز و اتباع",
        gapifyTags: { base: "آموزش", main: ["احراز-هویت"], sub: [] },
        anchors: ["احراز هویت", "اهراز هویت", "سطح پیشرفته", "سطح پایه", "سطح دو", "رسید کارت ملی", "کارت ملی هوشمند", "کادر تعهد نامه باز نمیشود", "ویدیو باصدا", "کارت آمایش", "رد شدن احراز", "ارتقای سطح", "تایید هویت"],
        keywords: ["گواهینامه", "کارت پایان خدمت", "تلفظ", "اتباع", "هولوگرام", "کارت ملی", "شناسنامه", "ویدیو احراز", "احراز", "سطح کاربری"],
        negatives: ["هش تراکنش", "txid", "لیکویید"]
    },
    {
        id: "CART_10",
        aliases: ["CART_10", "CART_10_ACCOUNT_CHANGE_ZERO_DEPOSIT"],
        folderId: "FOLDER_06_KYC_ACCOUNT_AUTH",
        type: "CORE",
        label: "👤 ۱۰. کدملی تکراری و تغییر حساب",
        gapifyTags: { base: "آموزش", main: ["ورود-و-ثبت-نام", "تغییر-مشخصات"], sub: [] },
        anchors: ["کد ملی قبلا ثبت شده", "شماره جدید قبلا ثبت شده", "با کدوم شماره ثبت نام کردم", "کیف پولم صفر شده", "خطم رو فروختم", "فرم تغییر شماره", "حذف حساب کاربری", "انصراف از عضویت", "دپازیت سطح صفر", "تغییر شماره موبایل", "تغییر شماره", "کد ملی تکراری"],
        keywords: ["شماره خاموشه", "تغییر مشخصات", "اکانت قبلی", "حساب قبلی", "سیمکارت ندارم", "تغییر خط", "فراموشی شماره"],
        negatives: ["لیکویید", "استیکینگ"]
    },
    {
        id: "CART_11",
        aliases: ["CART_11", "CART_11_AUTH_2FA_SMS_EMAIL", "CART_12_2FA_SMS_PHONE_CHANGE"],
        folderId: "FOLDER_06_KYC_ACCOUNT_AUTH",
        type: "CORE",
        label: "🔑 ۱۱. کد دوعاملی، پیامک و ایمیل",
        gapifyTags: { base: "آموزش", main: ["ورود-دومرحله-ای", "پیامک"], sub: [] },
        anchors: ["گوگل آتنتیکیتور", "اتنتیکیتور", "authenticator", "به کد دو مرحله ای دسترسی ندارم", "تایید دو مرحله ای", "برنامه رمز ساز", "50003139103", "کد تاییدی ایمیل نمیاد", "پیامک نمیاد", "کد دوعاملی", "شناسایی دوعاملی", "دو عاملی", "حذف دوعاملی", "فراموشی رمز"],
        keywords: ["عدد 12", "پوشه هرزنامه", "اسمس نمیاد", "کد پیامک", "کد ایمیل", "گوشیم فرمت شده", "رمز دوعاملی", "کد دو مرحله ای"],
        negatives: ["پایا", "ممو"]
    },
    {
        id: "CART_12",
        aliases: ["CART_12", "CART_12_SPOT_TRADING_ORDERS", "CART_14_EASY_TRADE_SPOT_ORDERS"],
        folderId: "FOLDER_07_TRADING_SPOT_MARGIN",
        type: "CORE",
        label: "📊 ۱۲. اسپات، سفارش باز و کارنامه",
        gapifyTags: { base: "آموزش", main: ["معاملات", "کیف-پول"], sub: [] },
        anchors: ["برای خرید زدن میزنه صفر", "فریز شده صد درصد پول", "سفارش باز", "سفارش مکمل", "تبدیل ته مانده", "بخش کارنامه", "سود و زیان از اول", "فایل اکسل", "قفل شدن موجودی در سفارش", "لغو سفارش", "معامله اسپات"],
        keywords: ["اسپات", "عرضه و تقاضا", "سفارش لیمیت", "سفارش مارکت", "oco", "موجودی در معامله", "فریز موجودی", "تاریخچه سفارشات", "بازار اسپات"],
        negatives: ["لیکویید", "وجه ضمانت", "ضریب تعهدی"]
    },
    {
        id: "CART_13",
        aliases: ["CART_13", "CART_13_OTC_EASY_BUY_TOKEN_ETFS"],
        folderId: "FOLDER_07_TRADING_SPOT_MARGIN",
        type: "CORE",
        label: "⚡ ۱۳. خرید آسان و توکن‌های ETF",
        gapifyTags: { base: "آموزش", main: ["خرید-آسان"], sub: [] },
        anchors: ["در خرید آسان کارمزد رایگان هست", "0e-8", "ارز نسا", "ارز نایک", "فروش این ارز امکان نداره", "توکن نفت", "تتر گلد", "پکس گلد", "خرید آسان", "فروش آسان"],
        keywords: ["فارکس", "تبدیل سریع", "سفارش خرید آسان", "قیمت خرید آسان"],
        negatives: ["شبا", "پایا", "لیکویید"]
    },
    {
        id: "CART_14",
        aliases: ["CART_14", "CART_14_MARGIN_TRADING_POOL", "CART_15_MARGIN_LEVERAGE_LIQUIDATION"],
        folderId: "FOLDER_07_TRADING_SPOT_MARGIN",
        type: "CORE",
        label: "📈 ۱۴. معاملات تعهدی و استخر",
        gapifyTags: { base: "آموزش", main: ["معاملات", "کارمزد"], sub: ["معاملات-تعهدی"] },
        anchors: ["معامله تعهدی", "معاملات تعهدی", "موقعیت شورت", "پوزیشن لانگ", "بالای نقطه ورود من هنوز تو ضررم", "کارمزد استخر", "کارمزد تمدید", "سقف استخر", "وجه ضمانت", "قیمت معیار", "لیکویید", "تعهدی", "پوزیشن تعهدی"],
        keywords: ["ایزوله", "ضریب", "اهرم", "اعتبار استخر", "لوریج", "حد سود", "حد ضرر", "نقطه لیکویید"],
        negatives: ["پایا", "شبا", "کارت ملی"]
    },
    {
        id: "CART_15",
        aliases: ["CART_15", "CART_15_EARN_STAKING_DCA_LOAN", "CART_16_STAKING_EARN", "CART_17_CRYPTO_LOAN_CREDIT"],
        folderId: "FOLDER_08_EARN_REFERRAL_TECH",
        type: "CORE",
        label: "💰 ۱۵. استیکینگ، سرمایه‌گذاری و وام",
        gapifyTags: { base: "آموزش", main: ["استیکینگ", "سرمایه-گذاری-آسان", "بیت-لون"], sub: [] },
        anchors: ["55 درصد", "طرح 3 روزه", "اس سن بی 500", "s&p 500", "سرمایه گذاری آسان", "غول تکنولوژی", "طرح فعالم را لغو", "استیکینگ", "بیت لون", "وثیقه وام", "ونسی", "وام رمزارزی", "استیک"],
        keywords: ["کسب درآمد", "apr", "پاداش استیک", "اقساط وام", "تثبیت درآمد", "لغو استیکینگ", "خرید خودکار", "وام"],
        negatives: ["تعهدی", "پلیس فتا"]
    },
    {
        id: "CART_16",
        aliases: ["CART_16", "CART_16_REFERRAL_PINCLUB_CAMPAIGNS", "CART_18_BBOT_TRADING_BOTS"],
        folderId: "FOLDER_08_EARN_REFERRAL_TECH",
        type: "CORE",
        label: "🎁 ۱۶. دعوت دوست، پین‌کلاب و ۱ تتر",
        gapifyTags: { base: "آموزش", main: ["بیت-پین-لند", "دعوت-دوست"], sub: [] },
        anchors: ["هدیه 1تتر", "هدیه 1 تتر", "پاداش 1 تتری", "نصب اپلیکیشن برام تیک نمیخوره", "3 نفر از دوستانم رو دعوت کردم", "کد ریفرال", "پین کلاب", "پین وین", "گردونه", "لیگ تعهدی", "دعوت دوستان", "دعوت دوست"],
        keywords: ["کد تخفیف", "کد دعوت", "ریفرال", "کارت هدیه", "جایزه", "کمپین", "امتیاز پین کلاب", "ربات معامله گر"],
        negatives: ["پلیس فتا", "شبا"]
    },
    {
        id: "CART_17",
        aliases: ["CART_17", "CART_17_DELIST_REBRAND_AIRDROPS"],
        folderId: "FOLDER_07_TRADING_SPOT_MARGIN",
        type: "CORE",
        label: "🔄 ۱۷. دی‌لیست و ری‌برند ارزها",
        gapifyTags: { base: "محصول", main: ["آپگرید"], sub: ["دیلیست"] },
        anchors: ["دی لیست", "فروش تسلا", "اسپیس ایکس", "میم فای", "پپه 2", "فانتوم", "سونیک", "به گرام تغییر", "یو اس دی اس", "مانترا", "ریبرند", "دیلیست"],
        keywords: ["ارز دای", "سواپ", "حذف ارز", "تبدیل خودکار ارز", "توکن سهام"],
        negatives: ["پایا", "درگاه بانکی"]
    },
    {
        id: "CART_18",
        aliases: ["CART_18", "CART_18_ZARPIN_PLATFORM"],
        folderId: "FOLDER_08_EARN_REFERRAL_TECH",
        type: "CORE",
        label: "🪙 ۱۸. پلتفرم طلای زرپین",
        gapifyTags: { base: "آموزش", main: ["زرپین"], sub: [] },
        anchors: ["زرپین", "سنا زر مبادله", "طلای 18 عیار", "سوت طلا", "شمش طلا", "زربد", "خالی فروشی", "تحویل فیزیکی طلا"],
        keywords: ["خرید طلا", "عیار طلا", "فاکتور طلا", "گرم طلا", "فروش طلا"],
        negatives: ["txid", "ممو"]
    },
    {
        id: "CART_19",
        aliases: ["CART_19", "CART_19_TECH_ISSUES_CHART_API", "CART_19_TECH_APP_VPN_API"],
        folderId: "FOLDER_08_EARN_REFERRAL_TECH",
        type: "CORE",
        label: "🛠️ ۱۹. اختلال سایت، چارت و API",
        gapifyTags: { base: "محصول", main: ["لود-نشدن-سایت", "مشکل-چارت"], sub: [] },
        anchors: ["ارور certificate", "آیفون بالا نمی اید", "صفحه سفید", "تعداد خیلی زیاد اندیکاتور", "کندلها میرور شده", "زیر ابر ایچی", "invert scale", "نمودار حرکت نمیکنه", "سنجاق عمل نمیکنه", "عکس آپلود نمی شود", "مستندات api", "bitpin.org", "سایت باز نمیشه", "برنامه باز نمیشه"],
        keywords: ["آپدیت اپلیکیشن", "باز نمیشه سایت", "فیلترشکن", "vpn", "پاک کردن کش", "کلید api", "چارت", "مشکل نمودار", "کندی برنامه"],
        negatives: ["پایا", "ممو"]
    },
    {
        id: "HELPER_20",
        aliases: ["HELPER_20", "HELPER_20_UI_NAVIGATION_ICONS", "HELPER_20_UI_ICONS", "CART_20", "CART_25"],
        folderId: "FOLDER_09_TEMPLATES_UI",
        type: "HELPER",
        label: "📱 ۲۰. کمکی: مسیر آیکون‌ها و منوها",
        gapifyTags: { base: "آموزش", main: [], sub: ["رابط-کاربری"] },
        anchors: ["آیکون", "کجای سایت", "کجای برنامه", "کدوم قسمت", "مسیرش کجاست", "پیدا نمیکنم", "از کجا ببینم", "تاریخچه کجاست", "کجا برم", "کدوم دکمه"],
        keywords: ["منوی", "قسمت کیف پول", "تنظیمات کجاست", "کجا بزنم", "کجاست"],
        negatives: []
    },
    {
        id: "HELPER_21",
        aliases: ["HELPER_21", "HELPER_21_CRISIS_TONE_DEESCALATION", "HELPER_21_CALM_CRISIS", "CART_21"],
        folderId: "FOLDER_09_TEMPLATES_UI",
        type: "HELPER",
        label: "🔥 ۲۱. کمکی: مود آرام‌سازی",
        gapifyTags: { base: "عملیات", main: [], sub: ["نارضایتی", "شکایت"] },
        anchors: ["پولم خورده شد", "کلاهبردار", "شکایت میکنم", "اعتماد ندارم", "نگرانم", "افتضاحه", "پاسخگو نیستید"],
        keywords: ["نارضایتی", "شکایت", "عصبانی", "خسته شدم", "مسخره کردید"],
        negatives: []
    },
    {
        id: "HELPER_22",
        aliases: ["HELPER_22", "HELPER_22_COMMITMENT_FORMS", "CART_25_FORMS"],
        folderId: "FOLDER_09_TEMPLATES_UI",
        type: "HELPER",
        label: "📝 ۲۲. کمکی: فرمت تعهدنامه‌ها و سلفی",
        gapifyTags: { base: "آموزش", main: ["تغییر-مشخصات"], sub: [] },
        anchors: ["متن تعهدنامه", "فرم تعهدنامه", "تعهدنامه دست نویس", "عکس سلفی با تعهدنامه", "عدم دسترسی به سیمکارت", "تعهدنامه", "تعهد نامه"],
        keywords: ["دست نویس", "سلفی", "امضا و تاریخ", "عدم دسترسی"],
        negatives: []
    },
    {
        id: "LIVE_22",
        aliases: ["LIVE_22", "LIVE_22_BANK_GATEWAY_OUTAGES", "CART_22", "LIVE_22_BANK_SHAPARAK_OUTAGE"],
        folderId: "LIVE_INCIDENT",
        type: "LIVE",
        label: "🚨 ۲۲. اختلال درگاه و بانک‌ها",
        gapifyTags: { base: "عملیات", main: ["واریز-ریالی"], sub: ["انسداد_بانک"] },
        anchors: ["اختلال بانک", "اختلال شاپرک", "تاخیر سراسری پایا", "انسداد بانک"],
        keywords: ["اختلال درگاه", "بانک مرکزی اختلال"],
        negatives: []
    },
    {
        id: "LIVE_23",
        aliases: ["LIVE_23", "LIVE_23_TETHER_MARKET_CURFEW", "CART_23"],
        folderId: "LIVE_INCIDENT",
        type: "LIVE",
        label: "🚨 ۲۳. محدودیت شبانه و سقف تتر",
        gapifyTags: { base: "آموزش", main: ["تعطیلی_بازار_تتر"], sub: [] },
        anchors: ["محدودیت شبانه تتر", "بازار تتر بسته", "تعطیلی بازار تتر", "سقف خرید تتر"],
        keywords: ["خرید تتر شب", "فروش تتر شب", "2000 تتر"],
        negatives: []
    },
    {
        id: "LIVE_24",
        aliases: ["LIVE_24", "LIVE_24_NATIONAL_INTERNET_EMERGENCY", "CART_24", "LIVE_24_NATIONAL_NET_SMS"],
        folderId: "LIVE_INCIDENT",
        type: "LIVE",
        label: "🚨 ۲۴. شرایط اضطراری و نت ملی",
        gapifyTags: { base: "آموزش", main: ["لود-نشدن-سایت"], sub: [] },
        anchors: ["اینترنت ملی", "اختلال سراسری پیامک", "اختلال مخابرات", "شرایط اضطراری"],
        keywords: ["قطعی اینترنت", "اختلال اپراتور"],
        negatives: []
    }
];

const CARTRIDGE_BY_ID = {};
CARTRIDGE_ROUTING_TABLE.forEach(item => {
    CARTRIDGE_BY_ID[item.id] = item;
    if (Array.isArray(item.aliases)) {
        item.aliases.forEach(al => { CARTRIDGE_BY_ID[al] = item; });
    }
});

function resolveCanonicalCartridgeId(rawId) {
    if (!rawId) return "";
    const trimmed = String(rawId).trim();
    if (CARTRIDGE_BY_ID[trimmed]) return CARTRIDGE_BY_ID[trimmed].id;
    const prefixMatch = trimmed.match(/^((?:CART|HELPER|LIVE)_\d{2})/);
    if (prefixMatch && CARTRIDGE_BY_ID[prefixMatch[1]]) {
        return CARTRIDGE_BY_ID[prefixMatch[1]].id;
    }
    return trimmed;
}

// ============================================================================
// 👤 تشخیص خودکار جنسیت از روی نام کوچک مشتری (detectGenderFromFirstName)
// ============================================================================
const FEMALE_FIRST_NAMES = new Set([
    "فاطمه", "زهرا", "مریم", "سارا", "زینب", "مرضیه", "صدیقه", "طاهره", "سمیه", "معصومه",
    "لیلا", "نرگس", "نازنین", "مهسا", "ستاره", "بهاره", "نگار", "نیلوفر", "الهام", "الناز",
    "سحر", "ساناز", "شقایق", "شیرین", "فرزانه", "فرشته", "پریسا", "پرستو", "پگاه", "ترانه",
    "تینا", "حدیث", "حنا", "خدیجه", "دریا", "دنیا", "راضیه", "رویا", "ریحانه", "رقیه",
    "زهره", "سمانه", "سمیرا", "سهیلا", "سیما", "شادی", "شبنم", "شهلا", "شیما", "شیوا",
    "صبا", "عاطفه", "غزاله", "غزل", "فائزه", "فرناز", "فهیمه", "کیمیا", "گلناز", "لادن",
    "مارال", "مبینا", "محدثه", "محبوبه", "مژگان", "مژده", "منصوره", "مونا", "میترا", "مینا",
    "نادیا", "ناهید", "نجمه", "ندا", "نسرین", "نسترن", "نسیم", "نوشین", "هانیه", "هدی",
    "هدیه", "هستی", "هلیا", "هما", "هنگامه", "یاسمن", "یاسمین", "یلدا", "آزاده", "آرزو",
    "آرمیتا", "آتنا", "آتوسا", "آیدا", "آیناز", "باران", "بیتا", "بهناز", "مهناز", "گلرخ",
    "سولماز", "فریده", "ملیحه", "مهدیه", "نفیسه", "اکرم", "اعظم", "اشرف", "افسانه", "بنفشه"
]);

const MALE_FIRST_NAMES = new Set([
    "محمد", "علی", "حسین", "حسن", "رضا", "مهدی", "امیر", "سعید", "حمید", "وحید",
    "مجید", "جواد", "سجاد", "باقر", "صادق", "کاظم", "ابراهیم", "اسماعیل", "اسحاق", "یعقوب",
    "یوسف", "موسی", "عیسی", "داوود", "سلیمان", "ایوب", "یونس", "زکریا", "یحیی", "احمد",
    "محمود", "مسعود", "منصور", "ناصر", "یاسر", "عمار", "میثم", "مرتضی", "مصطفی", "مجتبی",
    "امیرحسین", "امیررضا", "امیرمهدی", "امیرعلی", "محمدرضا", "محمدحسین", "محمدمهدی", "محمدجواد", "محمدامین", "محمدطاها",
    "علیرضا", "غلامرضا", "حمیدرضا", "سعیدرضا", "احسان", "ایمان", "آرمان", "آرش", "آبتین", "آرمین",
    "بابک", "بهرام", "بهمن", "بهنام", "بهزاد", "بهروز", "پدرام", "پارسا", "پویا", "پوریا",
    "پیمان", "پیام", "توحید", "جلال", "جمشید", "جهانگیر", "حامد", "حسام", "خسرو", "خشایار",
    "دانیال", "داریوش", "رامین", "رحیم", "رحمان", "رسول", "روزبه", "سامان", "سروش", "سهراب",
    "سپهر", "سیامک", "سیاوش", "سینا", "شهاب", "شهرام", "شهریار", "شایان", "شاهین", "صابر",
    "صمد", "طاها", "عرفان", "عباس", "عادل", "عبدالله", "فرهاد", "فرزاد", "فرشید", "فرید",
    "فرامرز", "قاسم", "کامران", "کامیار", "کاوه", "کیوان", "کیان", "کورش", "کوروش", "مازیار",
    "ماهان", "مهران", "مهرداد", "مهدیار", "میلاد", "نادر", "نیما", "نوید", "هادی", "همایون", "هومن", "یاشار"
]);

function detectGenderFromFirstName(rawNameInput) {
    if (!rawNameInput || typeof rawNameInput !== "string") return null;
    const clean = normalizePersianText(rawNameInput)
        .replace(/^(?:آقای|اقای|آقا|اقا|خانم|سرکار خانم|جناب آقای|جناب|دکتر|مهندس)\s+/i, "")
        .trim();

    if (!clean) return null;
    const tokens = clean.split(/\s+/);
    const firstToken = tokens[0];
    const twoTokens = tokens.slice(0, 2).join("");

    if (FEMALE_FIRST_NAMES.has(firstToken) || FEMALE_FIRST_NAMES.has(twoTokens)) return "female";
    if (MALE_FIRST_NAMES.has(firstToken) || MALE_FIRST_NAMES.has(twoTokens)) return "male";

    if (/^(?:فاطمه|زهرا|سارا|مریم|نازنین|مهسا|پری|گل|ناز)/.test(firstToken)) return "female";
    if (/^(?:محمد|امیر|علی|حسین|رضا|مهدی|غلام|عبد)/.test(firstToken)) return "male";

    return null;
}

// ============================================================================
// 🕒 ساعت زنده لپ‌تاپ در سایدپنل و موتور آگاهی زمانی پنهان (ساتنا/پایا/بانکی)
// ============================================================================
let laptopClockInterval = null;

function getLaptopTemporalIntelligence() {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const totalMinutes = hours * 60 + minutes;
    const dayOfWeek = now.getDay(); // 5 = جمعه، 4 = پنجشنبه

    const timeStr = now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
    const weekdayName = now.toLocaleDateString('fa-IR', { weekday: 'long' });

    const isFriday = (dayOfWeek === 5);
    const isThursday = (dayOfWeek === 4);

    // ساعات کاری سامانه ساتنا و سیکل‌های بانکی (روزهای عادی ۰۸:۰۰ تا ۱۴:۳۰، پنجشنبه‌ها تا ۱۲:۳۰)
    const satnaStartMin = 8 * 60;
    const satnaEndMin = isThursday ? (12 * 60 + 30) : (14 * 60 + 30);
    const isWithinSatnaBankingHours = !isFriday && (totalMinutes >= satnaStartMin && totalMinutes <= satnaEndMin);
    const isBeforeBankingHours = !isFriday && (totalMinutes < satnaStartMin);
    const isAfterBankingHours = !isFriday && (totalMinutes > satnaEndMin);

    // بازه شبانه تتر (۲۳:۰۰ شب تا ۱۱:۳۰ صبح)
    const isTetherNightWindow = (totalMinutes >= 23 * 60 || totalMinutes <= (11 * 60 + 30));

    let bankingStatusShort = "ساعت اداری بانک";
    if (isFriday) {
        bankingStatusShort = "تعطیل رسمی (جمعه)";
    } else if (isBeforeBankingHours) {
        bankingStatusShort = "قبل از شروع ساتنا/بانک";
    } else if (isAfterBankingHours) {
        bankingStatusShort = "خارج از ساعت ساتنا/بانک";
    }

    const silentAiPromptContext =
        `🕒 [آگاهی زمانی پنهان از ساعت فعلی سیستم کارشناس (صرفاً جهت درک منطقی وضعیت؛ هرگز ساعت دقیق لپ‌تاپ را به کاربر اعلام نکنید!)]:\n` +
        `- روز هفته فعلی: ${weekdayName} | وضعیت زمانی بانک‌های کشور در این لحظه: «${bankingStatusShort}».\n` +
        `- قانون درک زمانی ساتنا/پایا/بانکی: اگر کاربر درباره عدم نشستن واریز یا برداشت «ساتنا»، «پایا» یا «حساب به حساب بانکی» سوال دارد و در حال حاضر در وضعیت «قبل از شروع ساتنا/بانک» (نیمه‌شب یا بامداد)، «خارج از ساعت ساتنا/بانک» (عصر یا شب) یا «تعطیل رسمی» هستیم، بدون اینکه بگویید «الان ساعت فلان است»، با درک این موضوع به صورت طبیعی توضیح دهید که پردازش ساتنا و پایا فقط در ساعات کاری و سیکل‌های روزانه بانک مرکزی انجام می‌شه و به محض شروع سیکل کاری بانک در روز کاری، تراکنش از سمت بانک پردازش و در حساب می‌شینه.\n`;

    return {
        now,
        hours,
        minutes,
        totalMinutes,
        timeStr,
        weekdayName,
        isWithinSatnaBankingHours,
        isTetherNightWindow,
        bankingStatusShort,
        silentAiPromptContext
    };
}

function initLiveLaptopClockWidget() {
    const headerSwitch = document.getElementById('global-mode-switch');
    if (!headerSwitch) return;

    let clockBadge = document.getElementById('live-laptop-clock-badge');
    if (!clockBadge) {
        clockBadge = document.createElement('div');
        clockBadge.id = 'live-laptop-clock-badge';
        clockBadge.style.cssText = `
            display: flex; align-items: center; gap: 4px;
            background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.09);
            border-radius: 14px; padding: 3px 7px; font-size: 9.5px; font-weight: 700;
            color: #cbd5e1; white-space: nowrap; flex-shrink: 0; cursor: help;
        `;
        headerSwitch.insertAdjacentElement('afterend', clockBadge);
    }

    const updateClockUI = () => {
        const info = getLaptopTemporalIntelligence();
        const dotColor = info.isWithinSatnaBankingHours ? '#10b981' : '#fbbf24';
        clockBadge.innerHTML = `<span style="width:6px;height:6px;border-radius:50%;background:${dotColor};display:inline-block;"></span><span>${info.timeStr}</span>`;
        clockBadge.title = `ساعت زنده سیستم (${info.weekdayName}) | وضعیت بانکی: ${info.bankingStatusShort}\n(دستیار به صورت خودکار و بدون اعلام مستقیم ساعت، وضعیت سیکل‌های ساتنا و پایا را درک می‌کند)`;
    };

    updateClockUI();
    if (laptopClockInterval) clearInterval(laptopClockInterval);
    laptopClockInterval = setInterval(updateClockUI, 15000);
}

const MAX_SLOTS = 3;
let activeSlotIndex = 0;

// متغیرهای شبکه و پروکسی
let isProxyEnabled = false;
let customProxyUrl = CONFIG.WORKER_ENDPOINT;

// متغیرهای موتور ویس و تفکر خودکار (پیش‌فرض تفکر اتوماتیک: خاموش)
let activeVoiceEngine = 'browser'; // 'browser' | 'gemini'
let isAutoThoughtEnabled = false;
let autoThoughtTimer = null;
let autoThoughtAbortController = null;

// ============================================================================
// 🎙️ متغیرهای مدیریت وضعیت موتور صوتی ۱ (مرورگر - بدون پاک شدن و بدون تکرار)
// ============================================================================
let isRecordingActive = false;
let speechRecognitionInstance = null;
let browserSpeechRestartTimeout = null;
let browserNetworkErrorCount = 0;
let browserBaseCommittedText = "";   // متن قطعی قبل از شروع سشن فعلی
let browserSessionFinalText = "";    // جملات نهایی‌شده در سشن جاری
let browserSessionInterimText = "";  // کلمات در حال گفتن (موقت) در سشن جاری
let isUpdatingDraftProgrammatically = false;

// ============================================================================
// ⚡ متغیرهای مدیریت وضعیت موتور صوتی ۲ (رمبلر پارت‌به‌پارت + صف ترتیبی FIFO)
// ============================================================================
let geminiMediaStream = null;
let mediaRecorderInstance = null;
let chunkStartTime = 0;
let ramblerChunkMonitorInterval = null;
let ramblerAudioContext = null;
let ramblerAnalyserNode = null;
let ramblerSilenceStart = 0;
let ramblerPartCounter = 0;
let ramblerTaskQueue = [];
let isProcessingRamblerQueue = false;

// وضعیت رویدادهای زنده شیفت (کارتریج‌های LIVE_22, LIVE_23, LIVE_24)
let activeLiveIncidentCartridges = new Set();

// تعاریف لحن‌های چهارگانه
const ARCHETYPES = {
    normal: {
        label: 'عادی',
        instruction: 'لحن ۱۰۰٪ عامیانه، شکسته، روان و صمیمی اما کاملاً محترمانه و فقط با ضمیر دوم‌شخص جمع «شما» باشد (می‌تونید، هستید، ثبت کنید، حسابتون). استفاده از ضمیر مفرد «تو» (می‌تونی، هستی، کنی، حسابت)، کلمه «را» (به جای «رو») و افعال کتابی (می‌باشد، گردیده است) مطلقاً ممنوع است.'
    },
    formal: {
        label: 'رسمی',
        instruction: 'لحن رسمی، موقر، اداری و کاملاً محترمانه با ضمیر «شما» باشد، اما از افعال ثقیل قاجاری پرهیز شود. بدون کلمه باید، بدون اموجی و بدون تنوین.'
    },
    empathy: {
        label: 'همدلانه',
        instruction: 'لحن با تمرکز عمیق بر همدلی، آرام‌سازی دغدغه و احترام بالا با ضمیر «شما» باشد (می‌تونید، خیالتون راحت باشه، کنارتون هستیم). بدون کلمه باید، بدون اموجی و بدون تنوین.'
    },
    concise: {
        label: 'کوتاه',
        instruction: 'پاسخ کاملاً کپسولی، خلاصه و متمرکز (حداکثر ۳ تا ۴ خط) با لحن عامیانه محترمانه (ضمیر شما) باشد. فقط اصل راه‌حل و اعداد کلیدی درج شود.'
    }
};

function createEmptySlot(index) {
    return {
        id: index,
        conversationId: null,
        history: [],
        extractedTurns: [],
        extractedTurnsCount: 0,
        hasPreviousAgentReplyInCRM: false,
        hasGreetedBefore: false,
        rawHistoryInput: '',
        draftInput: '',
        customerFirstName: '',
        customerName: '',
        customerGender: 'male',
        selectedModel: CONFIG.DEFAULT_MODEL,
        lastQuickOutput: 'منتظر دریافت اطلاعات...',
        lastDetailedOutput: 'منتظر دریافت اطلاعات...',
        originalQuickOutput: '',
        originalDetailedOutput: '',
        blackboardEditedQuick: '',
        blackboardEditedDetailed: '',
        activeTab: 'quick',
        activeArchetype: 'normal',
        ticketScope: 'AUTO',
        interactionMode: 'chat',
        isRocketMode: false,
        revisions: [],
        autoThoughtScenario: '',
        autoThoughtSolution: '',
        isAutoThoughtDismissed: false,
        activeCartridges: [],
        lockedCartridges: [],
        dismissedCartridges: [],
        gapifyTags: { base: 'آموزش', main: [], sub: [] },
        ambiguityWarning: null,
        turnStatusTag: '[وضعیت نوبت: اولین پاسخ اصلی]',
        isStreaming: false,
        hasUnreadResult: false,
        lastPromptCache: '',
        lastSystemKnowledgeCache: ''
    };
}

let slots = [createEmptySlot(0), createEmptySlot(1), createEmptySlot(2)];
let slotSafetyTimers = [null, null, null];

function getActiveSlot() {
    if (!slots[activeSlotIndex]) slots[activeSlotIndex] = createEmptySlot(activeSlotIndex);
    return slots[activeSlotIndex];
}

function recordSlotRevision(slot, typeLabel, typeIcon, textDetailed, textQuick) {
    if (!slot.revisions) slot.revisions = [];
    if (!textDetailed && !textQuick) return;

    const lastRev = slot.revisions[slot.revisions.length - 1];
    if (lastRev && lastRev.detailed === textDetailed && lastRev.quick === textQuick) return;

    slot.revisions.push({
        id: Date.now(),
        time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
        typeLabel: typeLabel,
        typeIcon: typeIcon,
        detailed: textDetailed,
        quick: textQuick || slot.lastQuickOutput
    });

    if (slot.revisions.length > 8) slot.revisions.shift();
}

function saveSlotsState() {
    try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            const serializableSlots = slots.map(s => ({
                ...s,
                isStreaming: false
            }));
            chrome.storage.local.set({
                appSlotsState: serializableSlots,
                isProxyEnabled: isProxyEnabled,
                customProxyUrl: customProxyUrl,
                activeVoiceEngine: activeVoiceEngine,
                isAutoThoughtEnabled: isAutoThoughtEnabled,
                activeLiveIncidentCartridges: Array.from(activeLiveIncidentCartridges)
            });
        }
    } catch (e) {
        console.warn("Storage save warning:", e);
    }
}

function loadSlotsState(callback) {
    try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.get([
                'appSlotsState', 'isProxyEnabled', 'customProxyUrl',
                'activeVoiceEngine', 'isAutoThoughtEnabled', 'activeLiveIncidentCartridges'
            ], (res) => {
                if (res.appSlotsState && Array.isArray(res.appSlotsState)) {
                    slots = res.appSlotsState.map((s, i) => {
                        const base = createEmptySlot(i);
                        if (!s) return base;
                        // اطمینان از اینکه مدل انتخابی فقط یکی از ۳ مدل مجاز است
                        const validModel = CONFIG.FALLBACK_MODELS_CHAIN.includes(s.selectedModel)
                            ? s.selectedModel
                            : CONFIG.DEFAULT_MODEL;
                        return {
                            ...base,
                            ...s,
                            selectedModel: validModel,
                            activeCartridges: Array.isArray(s.activeCartridges) ? s.activeCartridges.map(resolveCanonicalCartridgeId) : [],
                            lockedCartridges: Array.isArray(s.lockedCartridges) ? s.lockedCartridges.map(resolveCanonicalCartridgeId) : [],
                            dismissedCartridges: Array.isArray(s.dismissedCartridges) ? s.dismissedCartridges.map(resolveCanonicalCartridgeId) : [],
                            gapifyTags: (s.gapifyTags && typeof s.gapifyTags === 'object' && !Array.isArray(s.gapifyTags))
                                ? {
                                    base: s.gapifyTags.base || 'آموزش',
                                    main: Array.isArray(s.gapifyTags.main) ? s.gapifyTags.main : [],
                                    sub: Array.isArray(s.gapifyTags.sub) ? s.gapifyTags.sub : []
                                }
                                : { base: 'آموزش', main: [], sub: [] },
                            isStreaming: false,
                            hasUnreadResult: false
                        };
                    });
                }
                if (res.isProxyEnabled !== undefined) isProxyEnabled = Boolean(res.isProxyEnabled);
                if (res.customProxyUrl) customProxyUrl = res.customProxyUrl;
                if (res.activeVoiceEngine) activeVoiceEngine = res.activeVoiceEngine;
                isAutoThoughtEnabled = res.isAutoThoughtEnabled === true;
                if (Array.isArray(res.activeLiveIncidentCartridges)) {
                    activeLiveIncidentCartridges = new Set(res.activeLiveIncidentCartridges.map(resolveCanonicalCartridgeId));
                }

                updateVoiceEngineUI();
                updateAutoThoughtToggleUI();
                updateLiveIncidentPillsUI();
                updateProxyUI();
                updateSlotTabsStatusUI();
                if (callback) callback();
            });
        } else if (callback) {
            callback();
        }
    } catch (e) {
        if (callback) callback();
    }
}

function getActiveApiKey(callback) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
        return callback("");
    }
    chrome.storage.local.get([STORAGE_API_KEY_NAME, ...LEGACY_STORAGE_KEYS], (res) => {
        let key = res[STORAGE_API_KEY_NAME] || "";
        if (!key) {
            for (const lk of LEGACY_STORAGE_KEYS) {
                if (res[lk] && typeof res[lk] === 'string' && res[lk].trim().length > 15) {
                    key = res[lk].trim();
                    const mig = {};
                    mig[STORAGE_API_KEY_NAME] = key;
                    chrome.storage.local.set(mig);
                    break;
                }
            }
        }
        callback(key.trim());
    });
}

function maskApiKey(key) {
    if (!key || typeof key !== 'string') return "ثبت نشده";
    const clean = key.trim();
    if (clean.length < 10) return "کلید نامعتبر";
    return `${clean.slice(0, 6)}••••••••${clean.slice(-5)}`;
}

function updateKeyDisplayUI() {
    getActiveApiKey((key) => {
        const lbl = document.getElementById('label-masked-api-key');
        if (lbl) {
            lbl.textContent = maskApiKey(key);
            lbl.style.color = key ? 'var(--accent-green)' : 'var(--accent-red)';
        }
    });
}

function openMicPermissionHelperTab() {
    showToast("🎙️ در حال باز کردن صفحه فعال‌سازی مجوز میکروفون...");
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
        chrome.tabs.create({ url: chrome.runtime.getURL('permission.html') });
    } else {
        window.open('permission.html', '_blank');
    }
}

// ============================================================================
// 🧹 موتور پاکسازی، تصحیح دیکته صوتی (هش، Bitpin.org، BEP20) و پالایشگر لحن
// ============================================================================

function normalizePersianText(str) {
    if (!str) return '';
    return str
        .replace(/[\u064A\u0649]/g, 'ی')
        .replace(/[\u0643]/g, 'ک')
        .replace(/\u0629/g, 'ه')
        .replace(/[\u200B-\u200D\uFEFF]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizeForRouting(str) {
    if (!str) return '';
    const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    const arabicDigits  = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    let s = String(str);
    for (let i = 0; i < 10; i++) {
        s = s.replace(new RegExp(persianDigits[i], 'g'), String(i))
             .replace(new RegExp(arabicDigits[i], 'g'), String(i));
    }
    return s
        .replace(/[\u064A\u0649]/g, 'ی')
        .replace(/[\u0643]/g, 'ک')
        .replace(/\u0629/g, 'ه')
        .replace(/[\u0623\u0625]/g, 'ا')
        .replace(/[\u064B-\u0652\u0640]/g, '')
        .replace(/[\u200B-\u200D\uFEFF]/g, ' ')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function matchRoutingTerm(normSegment, spacelessSegment, rawTerm) {
    if (!normSegment || !rawTerm) return false;
    const normTerm = normalizeForRouting(rawTerm);
    if (!normTerm) return false;

    if (normTerm.length <= 3) {
        const escaped = normTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const boundaryRegex = new RegExp(`(?:^|[\\s،,.:؛!؟?()\\[\\]«»\\-/])${escaped}(?:$|[\\s،,.:؛!؟?()\\[\\]«»\\-/])`, 'i');
        return boundaryRegex.test(normSegment);
    }

    if (normSegment.includes(normTerm)) return true;

    if (normTerm.includes(' ') && normTerm.length >= 5) {
        const spacelessTerm = normTerm.replace(/\s+/g, '');
        if (spacelessSegment && spacelessSegment.includes(spacelessTerm)) return true;
    }

    return false;
}

function cleanCRMHistory(rawText) {
    if (!rawText) return '';
    const timeStampRegex = /(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)\s+\d{1,2}[،,]\s+\d{1,2}:\d{2}\s*(ق\.ظ\.|ب\.ظ\.|AM|PM)?/g;
    const standardTimeRegex = /\d{4}\/\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}(:\d{2})?/g;
    const persianTimeRegex = /([۰-۹]{1,2}:[۰-۹]{2}(?::[۰-۹]{2})?|\d{1,2}:\d{2}(?::\d{2})?)/g;
    const gapifyArtifacts = /^(JPEG|file\.jpeg|PNG|png\.شات|مشاهده|avatar)$/gmi;

    return rawText
        .replace(timeStampRegex, '')
        .replace(standardTimeRegex, '')
        .replace(persianTimeRegex, '')
        .replace(gapifyArtifacts, '')
        .replace(/^\s*[\r\n]/gm, '')
        .trim();
}

function cleanCryptotext(text) {
    if (!text) return '';
    return text
        .replace(/(?:سایت\s+)?(?:بیت\s*پین|بیتپین|بیت\s*بین|بیت\s*کوین|bit\s*pin)\s*(?:دات|نقطه|\.)\s*(?:ارگ|اورگ|آرگ|ورگ|org)/gi, 'Bitpin.org')
        .replace(/bitpin\s*\.\s*org/gi, 'Bitpin.org')
        .replace(/(?:سایت|صرافی)\s*بیت\s*کوین/gi, 'صرافی بیت‌پین')
        .replace(/(?:سایت|صرافی)\s*بیتکوین/gi, 'صرافی بیت‌پین')
        .replace(/بیت\s*بین/gi, 'بیت‌پین')
        .replace(/بیتپین/gi, 'بیت‌پین')
        .replace(/bit\s*pin/gi, 'بیت‌پین')
        .replace(/\bحش\b/g, 'هش')
        .replace(/\bحشِ\b/g, 'هش')
        .replace(/\b(?:کد|لینک|شناسه|آیدی|متن)\s*(?:8|۸|هشت)\b/g, 'کد هش')
        .replace(/\b(?:8|۸|هشت)\s+(تراکنش|تراکنشتون|واریز|برداشت|انتقال|شبکه)\b/g, 'هش $1')
        .replace(/\b(?:8|۸)\s+(?=رو\s+بفرست|رو\s+ارسال|تراکنش)/g, 'هش ')
        .replace(/بایننس\s*اسمارت\s*(?:چین|چِین|شین|چين)/gi, 'بایننس اسمارت چین (BEP20)')
        .replace(/\b(?:بی\s*ای\s*پی|بپ|بیپ|بي\s*اي\s*پي)\s*(?:۲۰|20|بیست)\b/gi, 'BEP20')
        .replace(/\bbep\s*[-_ ]?\s*20\b/gi, 'BEP20')
        .replace(/\(BEP20\)\s*\(BEP20\)/gi, '(BEP20)');
}

function sanitizeStreamData(rawText) {
    if (!rawText) return '';
    let clean = rawText.trim()
        .replace(/^\{"success"\s*:\s*true\s*,\s*"reply"\s*:\s*"/g, '')
        .replace(/"\s*\}\s*$/g, '')
        .replace(/\\n/g, '\n')
        .replace(/\\"|""/g, '"')
        .replace(/\\r/g, '')
        .replace(/\\/g, '');

    // ۱. ذخیره و ماسک کردن متون داخل گیومه فرانسوی «...» (محافظت از تعهدنامه‌ها)
    const quoteMasks = [];
    clean = clean.replace(/«[\s\S]*?»/g, (matchedQuote) => {
        const maskToken = `__QUOTE_MASK_${quoteMasks.length}__`;
        quoteMasks.push(matchedQuote);
        return maskToken;
    });

    // ۲. حذف ستاره‌های مارک‌داون (** و *) و هشتگ‌های ابتدای خط (#) و اموجی‌ها
    clean = clean
        .replace(/\*\*\[کوتاه\]\*\*/g, '[کوتاه]')
        .replace(/\*\*\[تشریحی\]\*\*/g, '[تشریحی]')
        .replace(/\*\*/g, '')
        .replace(/\*/g, '')
        .replace(/^\s*#+\s*/gm, '');

    clean = clean.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{2B55}\u{200D}\u{FE0F}]/gu, '');

    // ۳. حذف معرفی نام کارشناس («من امیر هستم») و جملات دستوری/اداری («همون‌طور که گفتم» / «حصول نتیجه»)
    clean = clean
        .replace(/(?:من\s+)?امیر\s+هستم(?:\s*از\s*پشتیبانی\s*بیت\s*پین)?[،,.\s]*/gi, '')
        .replace(/\bهمون\s*طور\s+که\s+(?:قبلا\s+)?(?:گفتم|عرض\s+کردم|توضیح\s+دادم|اشاره\s+کردم)[،,\s]*/g, '')
        .replace(/\bهمان\s*طور\s+که\s+(?:قبلا\s+)?(?:گفتم|عرض\s+کردم|توضیح\s+دادم|اشاره\s+شد)[،,\s]*/g, '')
        .replace(/\bتا\s+حصول\s+نتیجه(?:\s+نهایی)?\b/g, 'تا زمان برطرف شدن کامل موضوع')
        .replace(/\bحصول\s+نتیجه(?:\s+نهایی)?\b/g, 'رسیدن به نتیجه')
        .replace(/\bحصول\s+اطمینان\b/g, 'اطمینان کامل');

    // ۴. اعمال قواعد لحن، تبدیل «را» به «رو»، اصلاح املای گذاشتن و قفل ضمیر «شما»
    clean = clean
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[\u064B\u064C\u064D\u064E\u064F\u0650\u0651\u0652]/g, '')
        .replace(/اصلاً/g, 'اصلا').replace(/حتماً/g, 'حتما').replace(/واقعاً/g, 'واقعا').replace(/معمولاً/g, 'معمولا')
        .replace(/لطفاً/g, 'لطفا').replace(/دقیقاً/g, 'دقیقا').replace(/کاملاً/g, 'کاملا').replace(/قبلاً/g, 'قبلا')
        .replace(/نهایتاً/g, 'نهایتا').replace(/مجدداً/g, 'مجددا').replace(/سریعاً/g, 'سریعا')
        .replace(/اً/g, 'ا')
        .replace(/؛/g, '،')
        .replace(/\bباید\b/g, 'لازمه که')
        .replace(/\bالزاماً\b/g, 'حتما')
        .replace(/\bالزاما\b/g, 'حتما')
        .replace(/\bبر\s+روی\b/g, 'روی')
        .replace(/\bبزارید\b/g, 'بذارید')
        .replace(/\bبذارین\b/g, 'بذارید')
        .replace(/\bبزارین\b/g, 'بذارید')
        .replace(/\bبزار\b/g, 'بذارید')
        .replace(/\bبذار\b/g, 'بذارید')
        .replace(/\bمیزاره\b/g, 'می‌ذاره')
        .replace(/\bمیذاره\b/g, 'می‌ذاره')
        .replace(/\bمیزارید\b/g, 'می‌ذارید')
        .replace(/\bمیذارید\b/g, 'می‌ذارید')
        .replace(/\bمیزارم\b/g, 'می‌ذارم')
        .replace(/\bگزاشتن\b/g, 'گذاشتن')
        .replace(/\bگزاشته\b/g, 'گذاشته')
        .replace(/\bگزاشتید\b/g, 'گذاشتید')
        .replace(/\s+را(?=[\s،.!\n؟?؛:]|$)/g, ' رو')
        .replace(/\bارسال گردیده است\b/g, 'ارسال شده')
        .replace(/\bانجام گردیده است\b/g, 'انجام شده')
        .replace(/\bثبت گردیده است\b/g, 'ثبت شده')
        .replace(/\bگردیده است\b/g, 'شده')
        .replace(/\bشده است\b/g, 'شده')
        .replace(/\bآمده است\b/g, 'اومده')
        .replace(/\bخورده است\b/g, 'خورده')
        .replace(/\bکرده است\b/g, 'کرده')
        .replace(/\bنشده است\b/g, 'نشده')
        .replace(/\bاست\b/g, 'هست')
        .replace(/\bمی‌شود\b/g, 'می‌شه')
        .replace(/\bنمی‌شود\b/g, 'نمی‌شه')
        .replace(/\bمی‌گردد\b/g, 'می‌شه')
        .replace(/\bنمی‌گردد\b/g, 'نمی‌شه')
        .replace(/\bمی‌شوند\b/g, 'می‌شن')
        .replace(/\bنمی‌شوند\b/g, 'نمی‌شن')
        .replace(/\bمی‌باشند\b/g, 'هستن')
        .replace(/\bمی‌باشد\b/g, 'هست')
        .replace(/\bمی‌باشید\b/g, 'هستید')
        .replace(/\bهستند\b/g, 'هستن')
        .replace(/\bنیستند\b/g, 'نیستن')
        .replace(/\bمی‌توانید\b/g, 'می‌تونید')
        .replace(/\bنمی‌توانید\b/g, 'نمی‌تونید')
        .replace(/\bمی‌توانیم\b/g, 'می‌تونیم')
        .replace(/\bمی‌توانم\b/g, 'می‌تونم')
        .replace(/\bمی‌تواند\b/g, 'می‌تونه')
        .replace(/\bمی‌خواهید\b/g, 'می‌خواید')
        .replace(/\bمی‌خواهم\b/g, 'می‌خوام')
        .replace(/\bمی‌خواهد\b/g, 'می‌خواد')
        .replace(/\bواریز شود\b/g, 'واریز بشه')
        .replace(/\bواریز خواهد شد\b/g, 'واریز می‌شه')
        .replace(/\bانجام شود\b/g, 'انجام بشه')
        .replace(/\bبررسی شود\b/g, 'بررسی بشه')
        .replace(/\bدارایی‌تان\b/g, 'دارایی‌تون')
        .replace(/\bحسابتان\b/g, 'حسابتون')
        .replace(/\bخودتان\b/g, 'خودتون')
        .replace(/\bکارتتان\b/g, 'کارتتون')
        .replace(/\bمی‌تونی\b/g, 'می‌تونید')
        .replace(/\bمیتونی\b/g, 'می‌تونید')
        .replace(/\bنمی‌تونی\b/g, 'نمی‌تونید')
        .replace(/\bنمیتونی\b/g, 'نمی‌تونید')
        .replace(/\bبتونی\b/g, 'بتونید')
        .replace(/\bنتونی\b/g, 'نتونید')
        .replace(/\bمی‌خوای\b/g, 'می‌خواید')
        .replace(/\bمیخوای\b/g, 'می‌خواید')
        .replace(/\bبخوای\b/g, 'بخواید')
        .replace(/\bهستی\b/g, 'هستید')
        .replace(/\bنیستی\b/g, 'نیستید')
        .replace(/\bباشی\b/g, 'باشید')
        .replace(/\bداشتی\b/g, 'داشتید')
        .replace(/\bنداری\b/g, 'ندارید')
        .replace(/\bداری\b/g, 'دارید')
        .replace(/\bکنی\b/g, 'کنید')
        .replace(/\bبکنی\b/g, 'بکنید')
        .replace(/\bنکنی\b/g, 'نکنید')
        .replace(/\bمی‌کنی\b/g, 'می‌کنید')
        .replace(/\bمیکنی\b/g, 'می‌کنید')
        .replace(/\bبزنی\b/g, 'بزنید')
        .replace(/\bمی‌زنی\b/g, 'می‌زنید')
        .replace(/\bبری\b/g, 'برید')
        .replace(/\bمی‌ری\b/g, 'می‌رید')
        .replace(/\bبگذاری\b/g, 'بذارید')
        .replace(/\bبگیری\b/g, 'بگیرید')
        .replace(/\bمی‌گیری\b/g, 'می‌گیرید')
        .replace(/\bبفرستی\b/g, 'بفرستید')
        .replace(/\bببینی\b/g, 'ببینید')
        .replace(/\bمی‌بینی\b/g, 'می‌بینید')
        .replace(/\bبشی\b/g, 'بشید')
        .replace(/\bمی‌شی\b/g, 'می‌شید')
        .replace(/\bبدهی\b/g, 'بدید')
        .replace(/\bبدی\b/g, 'بدید')
        .replace(/\bحسابت\b/g, 'حسابتون')
        .replace(/\bکارتت\b/g, 'کارتتون')
        .replace(/\bکیف پولت\b/g, 'کیف پولتون')
        .replace(/\bدارایی‌ت\b/g, 'دارایی‌تون')
        .replace(/\bداراییت\b/g, 'دارایی‌تون')
        .replace(/\bدسترسی‌ت\b/g, 'دسترسی‌تون')
        .replace(/\bدسترسیت\b/g, 'دسترسی‌تون')
        .replace(/\bخیالت\b/g, 'خیالتون')
        .replace(/\bمشکلت\b/g, 'مشکلتون')
        .replace(/\bسفارشت\b/g, 'سفارشتون')
        .replace(/\bتراکنشت\b/g, 'تراکنشتون')
        .replace(/\bمدارکت\b/g, 'مدارکتون')
        .replace(/\bاحرازت\b/g, 'احرازتون')
        .replace(/\bکنارت\b/g, 'کنارتون')
        .replace(/\bبرات\b/g, 'براتون')
        .replace(/\bازت\b/g, 'ازتون')
        .replace(/\bبهت\b/g, 'بهتون')
        .replace(/[^\n.؟!]*?(?:سوالی\s+(?:در\s*مورد|از\s*بخش|درباره)\s+(?:معاملات\s+)?اسپات|راهنمایی\s+بخش\s+اسپات)[^\n.؟!]*\.?/gi, '')
        .replace(/خوشحال\s+می\s*شم\s+بازم\s+کمکتون\s+کنم\.?/g, '')
        .replace(/امیدوارم\s+روز\s+خوبی\s+داشته\s+باشید\.?/g, '')
        .replace(/اگر\s+(?:جایی\s+از\s+این\s+مراحل\s+براتون\s+مبهم\s+بود|سوالی\s+داشتی[ند]|هرگونه\s+سوالی\s+دارید)[،\s]*.*$/s, '')
        .replace(/سوالی\s+(?:هم\s+)?بود\s+در\s*خدمتم\.?/g, '')
        .replace(/حتما\s+بهم\s+بگید\s+تا\s+(?:بیشتر\s+)?راهنماییتون\s+کنم\.?/g, '');

    clean = clean.replace(/(\[تشریحی\]|\[کوتاه\]|^|\n)\s*ای\s+/g, '$1');
    if (clean.startsWith('"')) clean = clean.substring(1);
    if (clean.endsWith('"')) clean = clean.substring(0, clean.length - 1);

    // بازگرداندن متون داخل گیومه فرانسوی «...»
    quoteMasks.forEach((originalQuote, idx) => {
        clean = clean.replace(`__QUOTE_MASK_${idx}__`, originalQuote);
    });

    return clean.trim();
}

// ============================================================================
// 🧭 ۲. موتور تشخیص مرز نوبت ۳ دروازه‌ای، استخراج نوبت‌های رادار و برشگر کارتریج‌ها
// ============================================================================

const HOLD_PATTERNS = [
    /صبر\s*کنید/i,
    /چند\s*لحظه/i,
    /بررسی\s*کنم/i,
    /در\s*حال\s*بررسی/i,
    /صبوری\s*شما/i,
    /منتظر\s*بمانید/i,
    /منتظر\s*بمونید/i,
    /اجازه\s*بدید/i,
    /الان\s*چک\s*می\s*کنم/i
];

const INQUIRY_KEYWORDS = [
    "کد ملی", "کدملی", "شماره موبایل", "شماره تلفن", "شماره تماس", "شماره همراه",
    "هش", "txid", "اسکرین", "عکس", "تصویر", "ویدیو", "چهار رقم", "۴ رقم", "4 رقم",
    "شماره کارت", "شماره شبا", "مبلغ", "تاریخ واریز", "ساعت واریز", "آدرس ایمیل"
];

function isSubstantiveAgentReply(text) {
    if (!text || typeof text !== "string") return false;
    const clean = normalizePersianText(text);
    if (clean.length < 60) return false;

    if (clean.length < 160 && HOLD_PATTERNS.some(rx => rx.test(clean))) {
        return false;
    }

    if (clean.length < 180) {
        const hasInquiryWord = INQUIRY_KEYWORDS.some(kw => clean.includes(kw));
        if (hasInquiryWord) return false;
    }

    return true;
}

function parseConversationTurnsFromRawHistory(rawHistoryText, existingTurns = null) {
    if (Array.isArray(existingTurns) && existingTurns.length > 0) {
        return existingTurns
            .filter(t => t && t.text && String(t.text).trim())
            .map(t => ({
                role: (t.role === 'پشتیبان' || t.role === 'agent' || t.role === 'کارشناس' || t.role === 'support') ? 'پشتیبان' : 'کاربر',
                text: String(t.text).trim()
            }));
    }

    const cleaned = cleanCRMHistory(rawHistoryText || "");
    if (!cleaned) return [];

    const lines = cleaned.split(/\r?\n/);
    const turns = [];
    let currentRole = null;
    let currentBuffer = [];

    const userPrefixRx = /^(?:کاربر|مشتری|user|customer|client)\s*[:：\-]\s*(.*)/i;
    const agentPrefixRx = /^(?:پشتیبان|کارشناس|اپراتور|ادمین|agent|support|admin)\s*[:：\-]\s*(.*)/i;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const userMatch = line.match(userPrefixRx);
        const agentMatch = line.match(agentPrefixRx);

        if (userMatch) {
            if (currentRole && currentBuffer.length > 0) {
                turns.push({ role: currentRole, text: currentBuffer.join("\n").trim() });
            }
            currentRole = 'کاربر';
            currentBuffer = userMatch[1] ? [userMatch[1].trim()] : [];
        } else if (agentMatch) {
            if (currentRole && currentBuffer.length > 0) {
                turns.push({ role: currentRole, text: currentBuffer.join("\n").trim() });
            }
            currentRole = 'پشتیبان';
            currentBuffer = agentMatch[1] ? [agentMatch[1].trim()] : [];
        } else {
            if (!currentRole) {
                currentRole = 'کاربر';
            }
            currentBuffer.push(line);
        }
    }

    if (currentRole && currentBuffer.length > 0) {
        turns.push({ role: currentRole, text: currentBuffer.join("\n").trim() });
    }

    return turns;
}

function detectIsFirstSupportTurn(slot, cleanedHistoryText) {
    if (!slot) return true;

    slot.hasGreetedBefore = false;

    if (Array.isArray(slot.history) && slot.history.length > 0) {
        const hasSubstantiveModelTurn = slot.history.some(
            h => h && h.role === 'model' && isSubstantiveAgentReply(typeof h.parts === 'string' ? h.parts : '')
        );
        if (hasSubstantiveModelTurn) {
            return false;
        }
    }

    const rawToInspect = cleanedHistoryText || slot.rawHistoryInput || "";
    const turns = parseConversationTurnsFromRawHistory(
        rawToInspect,
        (rawToInspect && rawToInspect.trim().length > 0) ? null : slot.extractedTurns
    );

    let foundSubstantiveReply = false;
    const greetingRx = /(?:^|[\s،,])(?:سلام|درود|وقت\s*بخیر|وقتتون\s*بخیر|خسته\s*نباشید|روز\s*بخیر|شب\s*بخیر)/i;

    for (const turn of turns) {
        if (turn.role === 'پشتیبان') {
            if (greetingRx.test(turn.text)) {
                slot.hasGreetedBefore = true;
            }
            if (isSubstantiveAgentReply(turn.text)) {
                foundSubstantiveReply = true;
            }
        }
    }

    if (foundSubstantiveReply) {
        return false;
    }

    return true;
}

function sanitizeGreetingsAndCustomerName(text, currentMode, hasCustomerName, isFirstTurn, targetGreeting, hasGreetedBefore = false) {
    if (!text) return '';
    let body = text.trim();

    const normalizedTargetName = normalizePersianText(targetGreeting);

    const greetingPatt = /^(?:(?:سلام|درود|وقت(?:تون)?\s*بخیر|صبح\s*بخیر|عصر\s*بخیر|شب\s*بخیر)[،,\s]*)?(?:(?:آقا(?:ی)?|خانم)\s*)?[^\n،,!؟.]{1,30}?\s*(?:عزیز|گرامی|محترم)[،,!\s]*\n*/i;

    let safetyCounter = 0;
    while (greetingPatt.test(body) && safetyCounter < 4) {
        safetyCounter++;
        const match = body.match(greetingPatt);
        if (!match || match[0].trim().length === 0) break;
        const normMatch = normalizePersianText(match[0]);
        if (
            normMatch.includes('سلام') ||
            normMatch.includes('درود') ||
            normMatch.includes('عزیز') ||
            normMatch.includes('گرامی') ||
            (normalizedTargetName && normMatch.includes(normalizedTargetName))
        ) {
            body = body.substring(match[0].length).trim();
        } else {
            break;
        }
    }

    body = body.replace(/^(?:سلام\s*و?\s*درود|سلام|درود)(?:\s*وقت(?:تون)?\s*بخیر)?[،,.\s]+\n*/i, '').trim();

    const leadInlinePatt = /^(?:(?:آقا(?:ی)?|خانم)\s*)?[^\n،,]{2,25}\s*(?:عزیز|گرامی|محترم)[،,\s]+/i;
    if (leadInlinePatt.test(body)) {
        const match = body.match(leadInlinePatt);
        if (match) {
            const normMatch = normalizePersianText(match[0]);
            if (normMatch.includes('عزیز') || (normalizedTargetName && normMatch.includes(normalizedTargetName))) {
                body = body.substring(match[0].length).trim();
            }
        }
    }

    if (!isFirstTurn || !hasCustomerName || !targetGreeting) {
        return body;
    }

    if (hasGreetedBefore) {
        return `${targetGreeting} عزیز،\n\n${body}`;
    }

    const singleGreetingLine = currentMode === 'ticket'
        ? `سلام ${targetGreeting} عزیز، وقتتون بخیر.\n\n`
        : `${targetGreeting} عزیز،\n\n`;

    return singleGreetingLine + body;
}

function cleanCartridgeBodyForAI(rawCartridgeText) {
    if (!rawCartridgeText) return "";
    let cleaned = rawCartridgeText
        .replace(/\[\[START:[A-Z0-9_]+\]\]/g, "")
        .replace(/\[\[END:[A-Z0-9_]+\]\]/g, "")
        .trim();

    const startOfFactsIdx = cleaned.search(/\[?[۱1][\.\-]\s*فکت/);
    if (startOfFactsIdx !== -1) {
        return cleaned.slice(startOfFactsIdx).trim();
    }
    return cleaned;
}

function sliceActiveCartridgesForPrompt(knowledgeShelfFiles, activeCartridgeIds) {
    if (!activeCartridgeIds || activeCartridgeIds.length === 0 || !Array.isArray(knowledgeShelfFiles)) return "";

    const cartridgeMap = {};

    const registerCartridgeSlice = (rawId, rawBody) => {
        if (!rawId || !rawBody) return;
        const trimmedId = rawId.trim();
        const canonicalId = resolveCanonicalCartridgeId(trimmedId);
        const cleanedBody = cleanCartridgeBodyForAI(rawBody);
        cartridgeMap[trimmedId] = cleanedBody;
        if (canonicalId) {
            cartridgeMap[canonicalId] = cleanedBody;
        }
    };

    knowledgeShelfFiles.forEach(fileObj => {
        const rawContent = typeof fileObj === "string" ? fileObj : (fileObj?.content || "");
        if (!rawContent) return;
        const content = rawContent.replace(/\r\n/g, "\n");

        const explicitTagRegex = /\[\[START:([A-Z0-9_]+)\]\]([\s\S]*?)\[\[END:\1\]\]/g;
        let match;
        let foundExplicit = false;
        while ((match = explicitTagRegex.exec(content)) !== null) {
            foundExplicit = true;
            registerCartridgeSlice(match[1], match[2]);
        }

        if (!foundExplicit) {
            const headerRegex = /(?:^|\n)(#?\s*={10,}\s*\n?\s*کارتریج\s+[^\n]+(?:\n={10,})?)\n/g;
            const matches = [...content.matchAll(headerRegex)];
            if (matches.length > 0) {
                for (let i = 0; i < matches.length; i++) {
                    const blockStartIdx = matches[i].index + matches[i][0].length;
                    const blockEndIdx = (i + 1 < matches.length) ? matches[i + 1].index : content.length;
                    const blockText = content.slice(blockStartIdx, blockEndIdx).trim();
                    const idMatch = blockText.match(/-\s*کد کارتریج:\s*([A-Z0-9_]+)/);
                    if (idMatch) {
                        registerCartridgeSlice(idMatch[1], blockText);
                    }
                }
            } else {
                const singleIdMatch = content.match(/-\s*کد کارتریج:\s*([A-Z0-9_]+)/);
                if (singleIdMatch) {
                    registerCartridgeSlice(singleIdMatch[1], content);
                }
            }
        }
    });

    const extractedSlices = [];
    const seenCanonicalIds = new Set();

    activeCartridgeIds.forEach(id => {
        const canonicalId = resolveCanonicalCartridgeId(id);
        if (seenCanonicalIds.has(canonicalId)) return;

        const sliceText = cartridgeMap[canonicalId] || cartridgeMap[id];
        if (sliceText) {
            seenCanonicalIds.add(canonicalId);
            const meta = CARTRIDGE_BY_ID[canonicalId];
            const titleLabel = meta ? `${canonicalId} (${meta.label})` : canonicalId;
            extractedSlices.push(`--- [سند مرجع فعال: ${titleLabel}] ---\n${sliceText}`);
        }
    });

    return extractedSlices.join("\n\n");
}

// ============================================================================
// 🎯 ۳. اسکنر وزنی ۲۵ کارتریج (runLocalCartridgeRouter) - حساس به رادار و ایده خام
// ============================================================================

function runLocalCartridgeRouter(slot, syncFromDom = false) {
    if (!slot) slot = getActiveSlot();
    if (!slot) return;

    // فقط در رویدادهای تایپ/پیست دستی روی صفحه، مقدار را از DOM بخوانیم تا هنگام تزریق از CRM به صندلی ۱ پاک نشود
    if (syncFromDom && slots[activeSlotIndex]?.id === slot.id) {
        const domHist = document.getElementById('history-raw-input');
        const domDraft = document.getElementById('draft-input');
        if (domHist && domHist.value !== undefined) slot.rawHistoryInput = domHist.value;
        if (domDraft && domDraft.value !== undefined) slot.draftInput = domDraft.value;
    }

    const rawHist = slot.rawHistoryInput || "";
    const rawDraft = slot.draftInput || "";
    const normalizedDraft = normalizeForRouting(rawDraft);
    const normalizedHist = normalizeForRouting(cleanCRMHistory(rawHist) || rawHist);
    const combinedAllText = `${normalizedHist} ${normalizedDraft}`.trim();

    const turns = parseConversationTurnsFromRawHistory(
        rawHist,
        (rawHist && rawHist.trim().length > 0) ? null : slot.extractedTurns
    );

    const isFirstTurn = detectIsFirstSupportTurn(slot, rawHist);
    slot.turnStatusTag = isFirstTurn
        ? "[وضعیت نوبت: اولین پاسخ اصلی]"
        : "[وضعیت نوبت: میانه گفتگو - بدون سلام و بدون نام]";

    let lastSubstantiveAgentIdx = -1;
    for (let i = turns.length - 1; i >= 0; i--) {
        if (turns[i].role === 'پشتیبان' && isSubstantiveAgentReply(turns[i].text)) {
            lastSubstantiveAgentIdx = i;
            break;
        }
    }

    let block1Text = "";
    let block2CustomerText = "";
    let block2AgentText = "";
    let block3OlderText = "";

    if (lastSubstantiveAgentIdx !== -1) {
        block2AgentText = normalizeForRouting(turns[lastSubstantiveAgentIdx].text);
        const afterTurns = turns.slice(lastSubstantiveAgentIdx + 1).filter(t => t.role === 'کاربر');
        block1Text = normalizeForRouting(afterTurns.map(t => t.text).join(" "));

        const beforeCustomerTurns = turns.slice(0, lastSubstantiveAgentIdx).filter(t => t.role === 'کاربر');
        if (beforeCustomerTurns.length > 0) {
            const recentBefore = beforeCustomerTurns.slice(-3);
            const olderBefore = beforeCustomerTurns.slice(0, -3);
            block2CustomerText = normalizeForRouting(recentBefore.map(t => t.text).join(" "));
            block3OlderText = normalizeForRouting(olderBefore.map(t => t.text).join(" "));
        }

        if (block1Text.length < 15) {
            block1Text = `${block1Text} ${block2CustomerText} ${block2AgentText}`.trim();
        }
    } else {
        const customerTurns = turns.filter(t => t.role === 'کاربر');
        if (customerTurns.length > 0) {
            const recentCustomerTurns = customerTurns.slice(-5);
            const olderCustomerTurns = customerTurns.slice(0, -5);
            block1Text = normalizeForRouting(recentCustomerTurns.map(t => t.text).join(" "));
            block2CustomerText = normalizeForRouting(olderCustomerTurns.map(t => t.text).join(" "));
        } else {
            block1Text = normalizedHist;
        }
    }

    if (!block1Text && normalizedHist) {
        block1Text = normalizedHist;
    }

    const hasCryptoOrChainContext = (seg) => {
        return /(?:bscscan|tronscan|etherscan|tonscan|tonviewer|solscan|arbiscan|polygonscan|blockchair|tx\/0x|0x[a-f0-9]{16,}|txid|هش|تتر|usdt|ترون|trx|بیت کوین|اتریوم|رمزارز|کیف پول|ولت|شبکه|bep20|trc20|erc20)/i.test(seg);
    };
    const hasFiatContext = (seg) => {
        return /(?:پایا|ساتنا|شبا|درگاه بانکی|کارت به کارت|واریز ریالی|برداشت ریالی|تومانی)/i.test(seg);
    };

    const scoreTextSegment = (segmentText, cartridge) => {
        if (!segmentText) return 0;
        const spacelessSeg = segmentText.replace(/\s+/g, '');
        let pts = 0;
        (cartridge.anchors || []).forEach(anchor => {
            if (matchRoutingTerm(segmentText, spacelessSeg, anchor)) pts += 5;
        });
        (cartridge.keywords || []).forEach(kw => {
            if (matchRoutingTerm(segmentText, spacelessSeg, kw)) pts += 2.5;
        });
        (cartridge.negatives || []).forEach(neg => {
            if (matchRoutingTerm(segmentText, spacelessSeg, neg)) pts -= 3.0;
        });

        // قانون هم‌وقوعی هوشمند برای تشخیص فوری برداشت ارزی (CART_07) و واریز ارزی (CART_05)
        if (cartridge.id === "CART_07") {
            if (/(?:برداشت|انتقال به کیف پول|از بیت پین موفق)/.test(segmentText) && hasCryptoOrChainContext(segmentText) && !hasFiatContext(segmentText)) {
                pts += 7.5;
            }
        } else if (cartridge.id === "CART_05") {
            if (/(?:واریز|شارژ)/.test(segmentText) && hasCryptoOrChainContext(segmentText) && !hasFiatContext(segmentText) && !/(?:برداشت)/.test(segmentText)) {
                pts += 6.5;
            }
        }

        return pts;
    };

    const selectedFolder = slot.ticketScope || "AUTO";
    const dismissedSet = new Set((slot.dismissedCartridges || []).map(resolveCanonicalCartridgeId));
    const lockedSet = new Set((slot.lockedCartridges || []).map(resolveCanonicalCartridgeId));

    const evaluateCandidates = (useFullRadarFallback = false) => {
        const cores = [];
        const helpers = [];

        CARTRIDGE_ROUTING_TABLE.forEach(cart => {
            if (cart.type === "LIVE") return;
            if (dismissedSet.has(cart.id)) return;

            let totalScore = 0;
            if (useFullRadarFallback) {
                totalScore += scoreTextSegment(normalizedDraft, cart) * 5.0;
                totalScore += scoreTextSegment(normalizedHist, cart) * 3.0;
            } else {
                totalScore += scoreTextSegment(normalizedDraft, cart) * 5.0;
                totalScore += scoreTextSegment(block1Text, cart) * 3.0;
                totalScore += scoreTextSegment(block2CustomerText, cart) * 2.0;
                totalScore += scoreTextSegment(block2AgentText, cart) * 1.2;
                totalScore += scoreTextSegment(block3OlderText, cart) * 1.0;
            }

            if (selectedFolder !== "AUTO" && cart.folderId === selectedFolder) {
                totalScore += 8;
            }

            if (totalScore >= 2.5) {
                if (cart.type === "CORE") cores.push({ id: cart.id, score: totalScore });
                else if (cart.type === "HELPER") helpers.push({ id: cart.id, score: totalScore });
            }
        });

        return { cores, helpers };
    };

    let { cores: coreCandidates, helpers: helperCandidates } = evaluateCandidates(false);

    if (coreCandidates.length === 0 && (normalizedHist.length > 2 || normalizedDraft.length > 2)) {
        const fallbackRes = evaluateCandidates(true);
        coreCandidates = fallbackRes.cores;
        if (helperCandidates.length === 0) {
            helperCandidates = fallbackRes.helpers;
        }
    }

    coreCandidates.sort((a, b) => b.score - a.score);
    helperCandidates.sort((a, b) => b.score - a.score);

    const finalCartridgeIds = [];

    lockedSet.forEach(cid => {
        if (!dismissedSet.has(cid) && !finalCartridgeIds.includes(cid)) {
            finalCartridgeIds.push(cid);
        }
    });

    coreCandidates.slice(0, 2).forEach(item => {
        if (!finalCartridgeIds.includes(item.id)) finalCartridgeIds.push(item.id);
    });

    helperCandidates.slice(0, 2).forEach(item => {
        if (!finalCartridgeIds.includes(item.id)) finalCartridgeIds.push(item.id);
    });

    // هم‌افزایی تعهدنامه (برای کارتریج‌های ۰۴، ۰۹، ۱۰، ۱۱)
    const commitmentTriggerCarts = ["CART_04", "CART_09", "CART_10", "CART_11"];
    const hasCommitmentCartActive = finalCartridgeIds.some(id => commitmentTriggerCarts.includes(id));
    const hasCommitmentKeywords = /(?:فرم|تعهدنامه|تعهد نامه|دست نویس|سلفی|عدم دسترسی)/.test(combinedAllText);

    if (hasCommitmentCartActive && hasCommitmentKeywords && !dismissedSet.has("HELPER_22")) {
        if (!finalCartridgeIds.includes("HELPER_22")) {
            finalCartridgeIds.push("HELPER_22");
        }
    }

    // شرط هوشمند برای کارتریج‌های بحران زنده (LIVE_22, LIVE_23, LIVE_24)
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const isNightWindow = (mins >= 23 * 60 || mins <= 11 * 60 + 30);
    const activeFocusText = `${block1Text} ${normalizedDraft}`.trim();

    const isLive23ButtonOn = activeLiveIncidentCartridges.has("LIVE_23");
    const mentionsTetherMarket = /(?:تتر|usdt)/i.test(activeFocusText) &&
        /(?:خرید|فروش|معامله|سفارش|سقف|بازار|بسته|تعطیل|محدودیت|شبانه|2000|تبدیل)/i.test(activeFocusText);

    if ((isNightWindow || isLive23ButtonOn) && mentionsTetherMarket && !dismissedSet.has("LIVE_23")) {
        if (!finalCartridgeIds.includes("LIVE_23")) {
            finalCartridgeIds.push("LIVE_23");
        }
    }

    const isLive22ButtonOn = activeLiveIncidentCartridges.has("LIVE_22");
    const isFiatCartridgeActive = finalCartridgeIds.some(id => ["CART_01", "CART_02", "CART_03"].includes(id)) ||
        /(?:درگاه|بانک|پایا|ساتنا|کارت به کارت|واریز ریالی|برداشت ریالی)/.test(activeFocusText);

    if (isLive22ButtonOn && isFiatCartridgeActive && !dismissedSet.has("LIVE_22")) {
        if (!finalCartridgeIds.includes("LIVE_22")) {
            finalCartridgeIds.push("LIVE_22");
        }
    }

    if (activeLiveIncidentCartridges.has("LIVE_24") && !dismissedSet.has("LIVE_24")) {
        if (!finalCartridgeIds.includes("LIVE_24")) {
            finalCartridgeIds.push("LIVE_24");
        }
    }

    slot.activeCartridges = finalCartridgeIds;

    // تگ‌های ۳ لایه گپیفای
    let resolvedBaseTag = "آموزش";
    const mainTagsSet = new Set();
    const subTagsSet = new Set();

    finalCartridgeIds.forEach((cid, idx) => {
        const meta = CARTRIDGE_BY_ID[cid];
        if (!meta || !meta.gapifyTags) return;
        if (idx === 0 && meta.gapifyTags.base) {
            resolvedBaseTag = meta.gapifyTags.base;
        }
        (meta.gapifyTags.main || []).forEach(m => mainTagsSet.add(m));
        (meta.gapifyTags.sub || []).forEach(s => subTagsSet.add(s));
    });

    const operationalDraftRegex = /(?:تیکت\s*زدم|لغو\s*کردم|بررسی\s*کردم|ارجاع\s*دادم|گزارش\s*دادم|پیگیری\s*کردم|تایید\s*کردم|رد\s*کردم|عودت\s*دادم)/;
    if (operationalDraftRegex.test(normalizedDraft)) {
        resolvedBaseTag = "عملیات";
    }

    slot.gapifyTags = {
        base: resolvedBaseTag,
        main: mainTagsSet.size > 0 ? Array.from(mainTagsSet) : ["عمومی"],
        sub: subTagsSet.size > 0 ? Array.from(subTagsSet) : []
    };

    // بررسی ۴ تله ابهام (در صورت خالی بودن ایده خام کارشناس)
    slot.ambiguityWarning = null;
    if (!normalizedDraft && combinedAllText.length > 3) {
        const hasFiatCue = /(?:ریال|تومن|تومان|پایا|ساتنا|شبا|بانک|کارت|درگاه)/.test(combinedAllText);
        const hasCryptoCue = /(?:ارز|تتر|usdt|کوین|شبکه|هش|txid|ولت|کیف پول|ممو|تگ|ترون|بیت کوین)/.test(combinedAllText);

        if (/(?:واریز|شارژ\s*حساب)/.test(combinedAllText) && !hasFiatCue && !hasCryptoCue) {
            slot.ambiguityWarning = "⚠️ ابهام: واریز ریالی یا ارزی؟ (در ایده خام مشخص کنید یا سوال شفاف‌ساز بفرستید)";
        } else if (/(?:برداشت|تسویه|انتقال)/.test(combinedAllText) && !hasFiatCue && !hasCryptoCue) {
            slot.ambiguityWarning = "⚠️ ابهام: برداشت ریالی (پایا) یا برداشت ارزی؟ (در ایده خام مشخص کنید یا سوال شفاف‌ساز بفرستید)";
        } else if (/(?:قفل\s*شده|فریز|بلوکه|مسدود|نمیذاره\s*برداشت)/.test(combinedAllText) &&
                   !/(?:72|فتا|پلیس|سفارش\s*باز|تعهدی|وام|وثیقه|استیک)/.test(combinedAllText)) {
            slot.ambiguityWarning = "⚠️ ابهام: علت قفل/مسدودی موجودی مشخص نیست (سفارش باز / ۷۲ ساعته / وثیقه / فتا)؛ در ایده خام مشخص کنید.";
        } else if (/(?:کد\s*نمیاد|کد\s*تایید|کد\s*ورود|کد\s*رو\s*نمیفرسته)/.test(combinedAllText) &&
                   !/(?:پیامک|اسمس|sms|ایمیل|email|اتنتیکیتور|دوعاملی|دو\s*عاملی)/i.test(combinedAllText)) {
            slot.ambiguityWarning = "⚠️ ابهام: عدم دریافت کد پیامک، ایمیل یا دوعاملی (2FA)؟ (در ایده خام مشخص کنید)";
        }
    }

    renderCartridgeDashboardUI(slot);
}

const analyzeConversationAndRouteCartridges = runLocalCartridgeRouter;

function renderCartridgeDashboardUI(slot) {
    if (!slot || slots[activeSlotIndex]?.id !== slot.id) return;

    const pillsRow = document.getElementById('active-cartridges-pills-row');
    const alarmBanner = document.getElementById('ambiguity-alarm-banner');
    const badgeBase = document.getElementById('badge-gapify-base');
    const badgeMain = document.getElementById('badge-gapify-main');
    const badgeSub = document.getElementById('badge-gapify-sub');

    if (pillsRow) {
        const activeIds = slot.activeCartridges || [];
        const lockedSet = new Set((slot.lockedCartridges || []).map(resolveCanonicalCartridgeId));

        if (activeIds.length === 0) {
            pillsRow.innerHTML = `<span class="cartridge-empty-hint">${escapeHTML(slot.turnStatusTag || 'در انتظار ورود چت یا ایده خام...')}</span>`;
        } else {
            const turnTagHtml = `<span style="font-size:8.8px; color:#93c5fd; background:rgba(59,130,246,0.14); border:1px solid rgba(59,130,246,0.3); padding:1px 6px; border-radius:8px; font-weight:700;">${escapeHTML(slot.turnStatusTag || '')}</span>`;
            const pillsHtml = activeIds.map(cid => {
                const canonical = resolveCanonicalCartridgeId(cid);
                const meta = CARTRIDGE_BY_ID[canonical] || { label: canonical };
                const isLocked = lockedSet.has(canonical);
                return `<span class="cartridge-pill" data-cid="${canonical}" title="${escapeHTML(canonical)}">
                    <span>${isLocked ? '📌 ' : ''}${escapeHTML(meta.label)}</span>
                    <span class="remove-pill" data-cid="${canonical}" title="بستن این کارتریج">✕</span>
                </span>`;
            }).join('');

            pillsRow.innerHTML = turnTagHtml + pillsHtml;

            pillsRow.querySelectorAll('.remove-pill').forEach(remBtn => {
                remBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const cidToRemove = resolveCanonicalCartridgeId(remBtn.dataset.cid);
                    slot.activeCartridges = (slot.activeCartridges || []).filter(id => resolveCanonicalCartridgeId(id) !== cidToRemove);
                    slot.lockedCartridges = (slot.lockedCartridges || []).filter(id => resolveCanonicalCartridgeId(id) !== cidToRemove);
                    if (!slot.dismissedCartridges) slot.dismissedCartridges = [];
                    if (!slot.dismissedCartridges.includes(cidToRemove)) {
                        slot.dismissedCartridges.push(cidToRemove);
                    }
                    runLocalCartridgeRouter(slot);
                    saveSlotsState();
                });
            });
        }
    }

    if (alarmBanner) {
        if (slot.ambiguityWarning) {
            alarmBanner.style.display = 'flex';
            alarmBanner.innerHTML = `<span>${escapeHTML(slot.ambiguityWarning)}</span>`;
        } else {
            alarmBanner.style.display = 'none';
        }
    }

    const gTags = slot.gapifyTags || { base: 'آموزش', main: ['—'], sub: ['—'] };
    const baseStr = gTags.base || 'آموزش';
    const mainStr = Array.isArray(gTags.main) && gTags.main.length > 0 ? gTags.main.join('، ') : '—';
    const subStr = Array.isArray(gTags.sub) && gTags.sub.length > 0 ? gTags.sub.join('، ') : '—';

    if (badgeBase) badgeBase.textContent = `تگ پایه: ${baseStr}`;
    if (badgeMain) badgeMain.textContent = `تگ اصلی: ${mainStr}`;
    if (badgeSub) badgeSub.textContent = `تگ فرعی: ${subStr}`;
}

function updateLiveIncidentPillsUI() {
    const map = {
        'btn-live-22': 'LIVE_22',
        'btn-live-23': 'LIVE_23',
        'btn-live-24': 'LIVE_24'
    };
    for (const [btnId, cid] of Object.entries(map)) {
        const el = document.getElementById(btnId);
        if (el) {
            const isActive = activeLiveIncidentCartridges.has(cid) ||
                             activeLiveIncidentCartridges.has(`${cid}_BANK_GATEWAY_OUTAGES`) ||
                             activeLiveIncidentCartridges.has(`${cid}_TETHER_MARKET_CURFEW`) ||
                             activeLiveIncidentCartridges.has(`${cid}_NATIONAL_INTERNET_EMERGENCY`);
            if (isActive) el.classList.add('active');
            else el.classList.remove('active');
        }
    }
}

function parseDoubleOutput(fullReply) {
    if (!fullReply || typeof fullReply !== 'string') {
        return { quickVersion: "پاسخی دریافت نشد.", detailedVersion: "پاسخی دریافت نشد." };
    }
    let clean = fullReply
        .replace(/\*\*\[کوتاه\]\*\*/g, '[کوتاه]')
        .replace(/\*\*\[تشریحی\]\*\*/g, '[تشریحی]')
        .replace(/\[کوتاه\]\s*:/g, '[کوتاه]')
        .replace(/\[تشریحی\]\s*:/g, '[تشریحی]');

    let quickVersion = "";
    let detailedVersion = "";

    const shortMatch = clean.match(/\[کوتاه\]/);
    const detailedMatch = clean.match(/\[تشریحی\]/);

    if (shortMatch && detailedMatch) {
        const shortIndex = shortMatch.index;
        const detailedIndex = detailedMatch.index;
        if (shortIndex < detailedIndex) {
            quickVersion = clean.substring(shortIndex + 7, detailedIndex).trim();
            detailedVersion = clean.substring(detailedIndex + 8).trim();
        } else {
            detailedVersion = clean.substring(detailedIndex + 8, shortIndex).trim();
            quickVersion = clean.substring(shortIndex + 7).trim();
        }
    } else if (shortMatch) {
        quickVersion = clean.substring(shortMatch.index + 7).trim();
        detailedVersion = quickVersion;
    } else if (detailedMatch) {
        detailedVersion = clean.substring(detailedMatch.index + 8).trim();
        quickVersion = detailedVersion;
    } else {
        quickVersion = clean.trim();
        detailedVersion = clean.trim();
    }

    const cleanFluff = (text) => text.replace(/^[:\-\s]+/, '').trim();
    return {
        quickVersion: cleanFluff(quickVersion) || "دریافت اطلاعات انجام نشد.",
        detailedVersion: cleanFluff(detailedVersion) || "دریافت اطلاعات انجام نشد."
    };
}

function buildRequestEndpoint(modelName, forceUseProxy = null) {
    const useProxyNow = forceUseProxy !== null ? forceUseProxy : isProxyEnabled;

    if (!useProxyNow) {
        return {
            url: `${CONFIG.DIRECT_ENDPOINT}/v1beta/models/${modelName}:generateContent`,
            isProxy: false,
            hostname: "generativelanguage.googleapis.com"
        };
    }

    let base = (customProxyUrl || CONFIG.WORKER_ENDPOINT).trim();
    if (!base) {
        base = CONFIG.WORKER_ENDPOINT;
    }

    base = base.replace(/\/+$/, '');
    base = base.replace(/\/v1beta\/?$/, '').replace(/\/v1\/?$/, '');

    try {
        const parsed = new URL(base);
        return {
            url: `${base}/v1beta/models/${modelName}:generateContent`,
            isProxy: true,
            hostname: parsed.hostname
        };
    } catch (e) {
        return { error: `آدرس پروکسی معتبر نیست: ${base}` };
    }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = CONFIG.REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const resp = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(timer);
        return resp;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

function recordSidepanelTokenTelemetry(inputChars, outputChars) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    const inTokens = Math.ceil((inputChars || 0) / 3.8);
    const outTokens = Math.ceil((outputChars || 0) / 3.8);

    chrome.storage.local.get(['tokenTelemetryStats'], (res) => {
        const stats = res.tokenTelemetryStats || {
            totalInputTokens: 0,
            totalOutputTokens: 0,
            totalRequests: 0,
            lastUpdated: Date.now()
        };
        stats.totalInputTokens = (stats.totalInputTokens || 0) + inTokens;
        stats.totalOutputTokens = (stats.totalOutputTokens || 0) + outTokens;
        stats.totalRequests = (stats.totalRequests || 0) + 1;
        stats.lastUpdated = Date.now();
        chrome.storage.local.set({ tokenTelemetryStats: stats });
    });
}

async function parseGeminiApiResponse(response, requestMeta = {}) {
    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    let rawText = '';

    try {
        rawText = await response.text();
    } catch (e) {
        rawText = '';
    }

    let jsonData = null;
    if (isJson && rawText) {
        try {
            jsonData = JSON.parse(rawText);
        } catch (e) {
            jsonData = null;
        }
    }

    if (response.ok) {
        return { ok: true, data: jsonData, rawText: rawText, httpStatus: response.status };
    }

    let source = requestMeta.isProxy ? 'proxy' : 'google';
    const errObj = jsonData?.error || {};
    const errMsg = errObj.message || (isJson ? JSON.stringify(jsonData) : rawText.slice(0, 300));

    if (response.status === 429 || (errMsg && errMsg.toLowerCase().includes('quota exceeded'))) {
        source = 'google_quota';
    } else {
        const proxyHeader = response.headers.get('x-proxy-source') || '';
        if (proxyHeader.includes('Google')) {
            source = 'google_via_proxy';
        } else if (proxyHeader.includes('Cloudflare') || proxyHeader.includes('Worker')) {
            source = 'worker';
        }
    }

    return {
        ok: false,
        httpStatus: response.status,
        source: source,
        code: errObj.code || response.status,
        statusText: errObj.status || response.statusText,
        message: errMsg,
        details: errObj.details || []
    };
}

// ============================================================================
// 🧠 ۴. ساخت دستورالعمل سیستم (v3.4) و استخراج برش‌های کارتریج (Micro-RAG)
// ============================================================================
function buildOptimizedSystemKnowledgeForSlot(slot, scope, isFirstTurn, callback) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([
            'knowledgeShelfDatabase',
            'qcFeedbacksDatabase',
            'liveIncidentsDatabase',
            'systemPromptsLibrary'
        ], (res) => {
            try {
                const currentArchetype = slot.activeArchetype || 'normal';
                const rawName = (slot.customerName || "").trim();
                const gender = slot.customerGender || "male";

                const hasCustomerName = rawName.length > 0;
                const genderPrefix = gender === 'female' ? 'خانم' : 'آقای';
                const targetGreeting = hasCustomerName ? `${genderPrefix} ${rawName}` : "";

                let brandInstruction = `پلتفرم اصلی شما صرافی ارز دیجیتال «بیت‌پین» است و نام برند بیت‌پین است.\n`;
                if (scope === "زرپین" || (slot.activeCartridges || []).includes("CART_18")) {
                    brandInstruction = `🚨 [قانون برند زرپین]: موضوع درخواست کاربر پلتفرم طلای «زرپین» است و شما کارشناس «زرپین» هستید.\n`;
                }

                const temporalInfo = getLaptopTemporalIntelligence();

                let systemInstructionText = `شما کارشناس ارشد، باهوش، صمیمی و بسیار محترم پشتیبانی هستید.\n${brandInstruction}` +
                    `\n${temporalInfo.silentAiPromptContext}` +
                    `\n🚫 [ممنوعیت مطلق ذکر نام کارشناس و جملات رباتیک پایانی]: هرگز در متن پاسخ نام خودتان را ننویسید (عباراتی مثل «من امیر هستم» یا «امیر هستم» مطلقاً ممنوع است). همچنین از جملات پایانی کلیشه‌ای و ربات‌گونه مثل «خوشحال می‌شم بازم کمکتون کنم»، «امیدوارم روز خوبی داشته باشید» یا پیشنهاد بی‌ربط بخش اسپات خودداری کنید.\n` +
                    `\n🔍 [قانون اعلام بررسی حساب (حس اطمینان به مشتری)]: هرگاه موضوع پیام کاربر مربوط به «واریز ریالی»، «برداشت ریالی»، «واریز رمزارز»، «برداشت رمزارز» یا «احراز هویت» است (کارتریج‌های ۰۱ تا ۱۱)، حتماً در همان ابتدای پاسخ به کاربر حس واقعیِ بررسی شدن پرونده را بدهید و از عبارات طبیعی مثل «حسابتون رو بررسی کردم،» یا «موردتون رو بررسی کردم،» استفاده کنید.\n` +
                    `\n🚨 [قانون طلایی و خط قرمز مطلق لحن v3.4: عامیانه محترمانه با ضمیر «شما»]:\n` +
                    `۱. تعادل لحن: لحن شما باید ۱۰۰٪ عامیانه، شکسته، روان و گفتاری تهرانی باشد، اما **فقط و فقط با ضمیر دوم‌شخص جمع محترمانه («شما»)**.\n` +
                    `۲. ممنوعیت مطلق ضمیر مفرد «تو»: هرگز از افعال یا ضمایر مفرد مثل «هستی، می‌تونی، کنی، بری، بزنی، حسابت، کارتت، دسترسی‌ت، خیالت» استفاده نکنید! همیشه معادل جمع محترمانه را به کار ببرید: «هستید، می‌تونید، کنید، برید، بزنید، حسابتون، کارتتون، دسترسی‌تون، خیالتون».\n` +
                    `۳. ممنوعیت مطلق لحن کتابی، اداری و دستوری: هرگز از عبارات اداری مثل «می‌باشد، گردیده است، شده است، است، می‌توانید، نمایید، تا حصول نتیجه نهایی» و هرگز از عبارت دستوری «همون‌طور که گفتم» استفاده نکنید! از حرف نشانه مفعولی «رو» به جای «را» استفاده کنید (مگر در داخل گیومه «...» مربوط به متن قانونی تعهدنامه‌ها).\n` +
                    `۴. کلمه تحکمی «باید» (به جای آن: لازمه که / کافیه)، علامت تنوین (حتماً، لطفاً، واقعاً)، اموجی و ستاره‌های مارک‌داون (** یا *) مطلقاً ممنوع است.\n` +
                    `۵. تفکیک ضمیر کارشناس: اقدامات فردی کارشناس با ضمیر اول‌شخص مفرد («حسابتون رو بررسی کردم»، «موردتون رو پیگیری کردم»، «من همین‌جا در کنارتون هستم») و درخواست از کاربر یا ارجاع به واحدهای دیگر با ضمیر اول‌شخص جمع («ممنون می‌شیم ارسال بفرمایید»، «براتون تیکت ثبت کردیم»، «همکارامون در تیم فنی پیگیری رو شروع کردن») بیان شود.\n` +
                    `۶. تفکیک موقعیت همدلی: در سوالات عادی، آموزشی یا پیگیری‌های کوتاه میانه چت که بحران یا تاخیری رخ نداده، استفاده از جمله کلیشه‌ای «نگرانیتون رو درک می‌کنم» ممنوع است.\n` +
                    `۷. امضای زبانی امیر (حداکثر ۱ تکیه‌کلام در هر پیام): مجاز به استفاده از حداکثر ۱ مورد از تکیه‌کلام‌های طبیعی («ببینید،» در شروع توضیحات تحلیلی، «حقیقتا»، «به صورت کلی»، «در بیت‌پینتون»، «بی‌زحمت») متناسب با بافت جمله هستید.\n` +
                    `۸. تکنیک مثال عددی خودمانی: در موضوعات محاسباتی و پیچیده (مثل کارمزد و ضریب تعهدی، استخر نقدینگی، یا سود سالانه APR استیکینگ)، قاعده را با یک مثال عددی رُند و ساده («یعنی مثلا اگه...») ملموس کنید.\n` +
                    `۹. ارائه راهکار جایگزین در محدودیت‌ها: هرگاه سرویسی غیرفعال یا محدود است، بلافاصله راهکار جایگزین فعال را به کاربر پیشنهاد دهید.\n`;

                const archetypeRule = ARCHETYPES[currentArchetype] ? ARCHETYPES[currentArchetype].instruction : ARCHETYPES.normal.instruction;
                systemInstructionText += `\n🎯 [رویکرد لحن انتخابی (${ARCHETYPES[currentArchetype]?.label || 'عادی'})]:\n${archetypeRule}\n`;

                if (hasCustomerName) {
                    if (isFirstTurn) {
                        if (slot.hasGreetedBefore) {
                            systemInstructionText += `\n👋 [قانون شروع پاسخ]: چون قبلاً در پیام انتظار سلام کرده‌اید، بدون تکرار کلمه سلام، پیام را با "${targetGreeting} عزیز،" شروع کنید.\n`;
                        } else {
                            systemInstructionText += `\n👋 [قانون شروع مکالمه (نوبت اول)]: فقط یک‌بار در ابتدای پیام با "${targetGreeting} عزیز،" شروع کنید و در جمله بعد نام کاربر را تکرار نکنید.\n`;
                        }
                    } else {
                        systemInstructionText += `\n🚫 [قانون ادامه مکالمه (میانه گفتگو)]: این پیام در ادامه گفت‌وگوی قبلی است؛ مطلقاً سلام نکنید، وقت‌بخیر نگویید و نام مشتری را در ابتدا نیاورید. مستقیماً وارد اصل پاسخ شوید.\n`;
                    }
                }

                const incidents = Array.isArray(res?.liveIncidentsDatabase) ? res.liveIncidentsDatabase.filter(i => i && i.status === 'active') : [];
                if (incidents.length > 0) {
                    systemInstructionText += `\n📢 [اطلاعیه اختلالات زنده فعلی پلتفرم]:\n`;
                    incidents.forEach(inc => {
                        systemInstructionText += `- ${inc.text}\n`;
                    });
                }

                const qcRules = Array.isArray(res?.qcFeedbacksDatabase) ? res.qcFeedbacksDatabase.slice(-10) : [];
                if (qcRules.length > 0) {
                    systemInstructionText += `\n🛡️ [خط قرمزهای کنترل کیفیت (QC)]:\n`;
                    qcRules.forEach(q => {
                        systemInstructionText += `- پرهیز از: ${q.wrong} ⬅ رفتار صحیح: ${q.remedy}\n`;
                    });
                }

                const customPrompts = Array.isArray(res?.systemPromptsLibrary) ? res.systemPromptsLibrary : [];
                if (customPrompts.length > 0) {
                    systemInstructionText += `\n📜 [دستورالعمل‌های تکمیلی کتابخانه پرامپت]:\n`;
                    customPrompts.slice(-5).forEach(cp => {
                        if (cp && cp.body) systemInstructionText += `- ${cp.title ? cp.title + ': ' : ''}${cp.body}\n`;
                    });
                }

                systemInstructionText += `\n📏 [قالب خروجی الزامی (هر دو بخش حتماً تولید شوند)]:\n[کوتاه]\n(پاسخ کوتاه، چابک و عامیانه محترمانه در ۳ تا ۵ خط)\n\n[تشریحی]\n(پاسخ کامل، مرحله‌به‌مرحله و عامیانه محترمانه)\n`;

                // برش هوشمند فقط کارتریج‌های روشن‌شده همان صندلی (Micro-RAG)
                const docs = Array.isArray(res?.knowledgeShelfDatabase) ? res.knowledgeShelfDatabase : [];
                if (!slot.activeCartridges || slot.activeCartridges.length === 0) {
                    runLocalCartridgeRouter(slot);
                }

                let referenceDocsText = sliceActiveCartridgesForPrompt(docs, slot.activeCartridges || []);

                // فال‌بک ایمن اگر هنوز تگ‌های کارتریج در دیتابیس سینک نشده باشند
                if (!referenceDocsText && docs.length > 0 && slot.ticketScope && slot.ticketScope !== 'AUTO') {
                    docs.forEach(doc => {
                        if (doc && doc.scope === slot.ticketScope) {
                            referenceDocsText += `[سند مرجع - ${doc.name}]:\n${(doc.content || '').slice(0, 8000)}\n---\n`;
                        }
                    });
                }

                callback(null, {
                    systemInstruction: systemInstructionText,
                    referenceDocs: referenceDocsText
                });
            } catch (err) {
                callback(err, null);
            }
        });
    } else {
        callback(new Error("Storage unavailable"), null);
    }
}

function triggerAutoIdeation(slot, rawText) {
    runLocalCartridgeRouter(slot, false);

    if (!isAutoThoughtEnabled) return;
    if (!rawText || rawText.trim().length < 15) return;

    if (autoThoughtAbortController) {
        try { autoThoughtAbortController.abort(); } catch (e) {}
    }
    autoThoughtAbortController = new AbortController();

    const loadingEl = document.getElementById('auto-thought-loading');
    if (loadingEl) loadingEl.style.display = 'flex';

    getActiveApiKey(async (apiKey) => {
        if (!apiKey) {
            if (loadingEl) loadingEl.style.display = 'none';
            return;
        }

        const cleanedContext = cleanCRMHistory(rawText).slice(-1400);
        const cartridgeCatalog = CARTRIDGE_ROUTING_TABLE
            .filter(c => c.type !== 'LIVE')
            .map(c => `${c.id}: ${c.label}`)
            .join('\n');

        const aiRouterPrompt = `شما مسیریاب هوشمند کارتریج‌های پشتیبانی صرافی بیت‌پین هستید.
با توجه به متن چت زیر، حداکثر ۲ کد کارتریج مرتبط را از لیست زیر انتخاب کنید و فقط کدهای آن‌ها را با کاما برگردانید (مثال: CART_07, HELPER_20):
${cartridgeCatalog}

متن چت:
${cleanedContext}`;

        const routeModes = [isProxyEnabled, !isProxyEnabled];
        for (const useProxyRoute of routeModes) {
            const endpointInfo = buildRequestEndpoint(CONFIG.AI_ROUTER_MODEL, useProxyRoute);
            if (endpointInfo.error) continue;

            try {
                const resp = await fetch(endpointInfo.url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-goog-api-key': apiKey
                    },
                    body: JSON.stringify({
                        contents: [{ role: 'user', parts: [{ text: aiRouterPrompt }] }],
                        generationConfig: { temperature: 0.1, maxOutputTokens: 60 }
                    }),
                    signal: autoThoughtAbortController.signal
                });

                if (resp.ok) {
                    if (loadingEl) loadingEl.style.display = 'none';
                    const json = await resp.json();
                    const text = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
                    const matchedCodes = text.match(/(?:CART|HELPER)_\d{2}/g) || [];
                    const dismissedSet = new Set((slot.dismissedCartridges || []).map(resolveCanonicalCartridgeId));

                    matchedCodes.forEach(code => {
                        const canonical = resolveCanonicalCartridgeId(code);
                        if (CARTRIDGE_BY_ID[canonical] && !dismissedSet.has(canonical)) {
                            if (!slot.activeCartridges.includes(canonical)) {
                                slot.activeCartridges.push(canonical);
                            }
                        }
                    });

                    // به‌روزرسانی تگ‌های گپیفای بر اساس کارتریج‌های تشخیص داده‌شده توسط AI Router
                    if (slot.activeCartridges.length > 0) {
                        let resolvedBaseTag = slot.gapifyTags?.base || "آموزش";
                        const mainTagsSet = new Set();
                        const subTagsSet = new Set();
                        slot.activeCartridges.forEach((cid, idx) => {
                            const meta = CARTRIDGE_BY_ID[resolveCanonicalCartridgeId(cid)];
                            if (!meta || !meta.gapifyTags) return;
                            if (idx === 0 && meta.gapifyTags.base) resolvedBaseTag = meta.gapifyTags.base;
                            (meta.gapifyTags.main || []).forEach(m => mainTagsSet.add(m));
                            (meta.gapifyTags.sub || []).forEach(s => subTagsSet.add(s));
                        });
                        slot.gapifyTags = {
                            base: resolvedBaseTag,
                            main: mainTagsSet.size > 0 ? Array.from(mainTagsSet) : ["عمومی"],
                            sub: subTagsSet.size > 0 ? Array.from(subTagsSet) : []
                        };
                    }

                    renderCartridgeDashboardUI(slot);
                    saveSlotsState();
                    return;
                }
            } catch (err) {
                if (err.name === 'AbortError') break;
            }
        }
        if (loadingEl) loadingEl.style.display = 'none';
    });
}

// ============================================================================
// 🎙️ موتور صوتی ۱: مرورگر (State-Locked Buffer — بدون حذف پارت قبلی و بدون تکرار)
// ============================================================================

function updateVoiceEngineUI() {
    const btnBrowser = document.getElementById('btn-voice-engine-browser');
    const btnGemini = document.getElementById('btn-voice-engine-gemini');

    if (btnBrowser && btnGemini) {
        if (activeVoiceEngine === 'gemini') {
            btnGemini.classList.add('active');
            btnBrowser.classList.remove('active');
        } else {
            btnBrowser.classList.add('active');
            btnGemini.classList.remove('active');
        }
    }
}

function toggleVoiceRecognition() {
    if (isRecordingActive) {
        if (activeVoiceEngine === 'browser') {
            stopBrowserVoiceRecognition();
        } else {
            stopGeminiAudioRecording();
        }
        return;
    }

    if (activeVoiceEngine === 'browser') {
        startBrowserVoiceRecognition();
    } else {
        startGeminiAudioRecording();
    }
}

function combineSpeechSegments(...parts) {
    return parts
        .map(p => (p || '').trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function syncBrowserSpeechToDraftDOM() {
    const draftEl = document.getElementById('draft-input');
    if (!draftEl) return;

    const fullText = combineSpeechSegments(
        browserBaseCommittedText,
        browserSessionFinalText,
        browserSessionInterimText
    );

    isUpdatingDraftProgrammatically = true;
    draftEl.value = fullText;
    draftEl.scrollTop = draftEl.scrollHeight;
    isUpdatingDraftProgrammatically = false;

    const slot = getActiveSlot();
    slot.draftInput = fullText;
    runLocalCartridgeRouter(slot);
    saveSlotsState();
}

function commitCurrentBrowserSpeechSession() {
    if (browserSessionFinalText || browserSessionInterimText) {
        browserBaseCommittedText = combineSpeechSegments(
            browserBaseCommittedText,
            browserSessionFinalText,
            browserSessionInterimText
        );
        browserSessionFinalText = "";
        browserSessionInterimText = "";
    }
}

function startBrowserVoiceRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        showToast("⚠️ مرورگر از گفتار پشتیبانی نمی‌کند؛ سوییچ به رمبلر جمنای...");
        activeVoiceEngine = 'gemini';
        updateVoiceEngineUI();
        saveSlotsState();
        startGeminiAudioRecording();
        return;
    }

    if (speechRecognitionInstance) {
        try {
            speechRecognitionInstance.onresult = null;
            speechRecognitionInstance.onend = null;
            speechRecognitionInstance.onerror = null;
            speechRecognitionInstance.abort();
        } catch (e) {}
        speechRecognitionInstance = null;
    }

    // قفل کردن متن فعلی داخل کادر ایده خام به عنوان پایه (حفظ ۱۰۰٪ پارت‌های قبلی)
    const draftEl = document.getElementById('draft-input');
    browserBaseCommittedText = draftEl ? draftEl.value.trim() : (getActiveSlot().draftInput || '').trim();
    browserSessionFinalText = "";
    browserSessionInterimText = "";

    try {
        const recognition = new SpeechRecognition();
        speechRecognitionInstance = recognition;
        recognition.lang = 'fa-IR';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            isRecordingActive = true;
            browserNetworkErrorCount = 0;
            const micBtn = document.getElementById('btn-mic-input');
            const micIco = document.getElementById('mic-icon');
            micBtn?.classList.add('recording');
            if (micIco) micIco.textContent = '⏹️';
            showToast("🎙️ در حال شنیدن (موتور مرورگر)... صحبت کنید.");
        };

        recognition.onresult = (event) => {
            if (!isRecordingActive) return;

            let currentSessionFinals = '';
            let currentSessionInterims = '';

            for (let i = 0; i < event.results.length; ++i) {
                const transcriptPiece = event.results[i][0].transcript || '';
                if (event.results[i].isFinal) {
                    currentSessionFinals += transcriptPiece + ' ';
                } else {
                    currentSessionInterims += transcriptPiece + ' ';
                }
            }

            browserSessionFinalText = cleanCryptotext(currentSessionFinals.trim());
            browserSessionInterimText = cleanCryptotext(currentSessionInterims.trim());

            syncBrowserSpeechToDraftDOM();
        };

        recognition.onerror = (e) => {
            if (e.error === 'no-speech' || e.error === 'aborted') {
                return;
            }

            if (e.error === 'network') {
                browserNetworkErrorCount++;
                commitCurrentBrowserSpeechSession();
                syncBrowserSpeechToDraftDOM();
                if (browserNetworkErrorCount >= 2) {
                    stopBrowserVoiceRecognition();
                    showToast("⚠️ اختلال شبکه در ویس مرورگر؛ سوییچ هوشمند به رمبلر جمنای...");
                    activeVoiceEngine = 'gemini';
                    updateVoiceEngineUI();
                    saveSlotsState();
                }
                return;
            }

            if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
                stopBrowserVoiceRecognition();
                openMicPermissionHelperTab();
            }
        };

        recognition.onend = () => {
            commitCurrentBrowserSpeechSession();
            syncBrowserSpeechToDraftDOM();

            if (isRecordingActive) {
                if (browserSpeechRestartTimeout) clearTimeout(browserSpeechRestartTimeout);
                browserSpeechRestartTimeout = setTimeout(() => {
                    if (isRecordingActive && speechRecognitionInstance) {
                        try {
                            speechRecognitionInstance.start();
                        } catch (err) {}
                    }
                }, 150);
            }
        };

        recognition.start();
    } catch (err) {
        stopBrowserVoiceRecognition();
        showToast("⚠️ خطا در شروع ضبط مرورگر. سوییچ به رمبلر جمنای...");
        activeVoiceEngine = 'gemini';
        updateVoiceEngineUI();
        saveSlotsState();
    }
}

function stopBrowserVoiceRecognition() {
    isRecordingActive = false;
    if (browserSpeechRestartTimeout) {
        clearTimeout(browserSpeechRestartTimeout);
        browserSpeechRestartTimeout = null;
    }

    // ۱. ابتدا متنی که به صورت زنده روی کادر ایده خام نشسته را تثبیت می‌کنیم
    commitCurrentBrowserSpeechSession();
    syncBrowserSpeechToDraftDOM();

    // ۲. رویدادهای نمونه قبلی را قطع می‌کنیم تا رویداد تأخیری کروم در لحظه stop باعث دوباره‌نویسی نشود
    if (speechRecognitionInstance) {
        const inst = speechRecognitionInstance;
        speechRecognitionInstance = null;
        try {
            inst.onresult = null;
            inst.onend = null;
            inst.onerror = null;
            inst.stop();
        } catch (e) {}
    }

    const micBtn = document.getElementById('btn-mic-input');
    const micIco = document.getElementById('mic-icon');
    micBtn?.classList.remove('recording');
    if (micIco) micIco.textContent = '🎙️';

    showToast("✅ ضبط ویس متوقف و متن تثبیت شد.");
}

// ============================================================================
// ⚡ موتور صوتی ۲: رمبلر جمنای پارت‌به‌پارت خودکار (Auto-Chunking + 16kHz WAV Queue)
// ============================================================================

async function convertAudioBlobTo16kHzWavBlob(sourceBlob) {
    const arrayBuffer = await sourceBlob.arrayBuffer();
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    const audioCtx = new AudioCtxClass();

    const decodedAudio = await audioCtx.decodeAudioData(arrayBuffer);
    const targetSampleRate = 16000;

    const offlineCtx = new OfflineAudioContext(
        1,
        Math.max(1, Math.ceil(decodedAudio.duration * targetSampleRate)),
        targetSampleRate
    );

    const bufferSource = offlineCtx.createBufferSource();
    bufferSource.buffer = decodedAudio;
    bufferSource.connect(offlineCtx.destination);
    bufferSource.start(0);

    const renderedBuffer = await offlineCtx.startRendering();
    audioCtx.close().catch(() => {});

    const pcmSamples = renderedBuffer.getChannelData(0);
    return encodePcm16Wav(pcmSamples, targetSampleRate);
}

function encodePcm16Wav(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }

    return new Blob([view], { type: 'audio/wav' });
}

function spawnMediaRecorderSegment(stream, slotIdx) {
    let segmentChunks = [];
    // ذخیره زمان شروع این پارت در متغیر محلی Closure تا با شروع پارت بعدی بازنویسی نشود!
    const segmentStartTime = Date.now();
    chunkStartTime = segmentStartTime;
    ramblerSilenceStart = 0;

    let options = {};
    if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options.mimeType = 'audio/webm;codecs=opus';
    } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options.mimeType = 'audio/webm';
    }

    const recorder = new MediaRecorder(stream, options);

    recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
            segmentChunks.push(e.data);
        }
    };

    recorder.onstop = async () => {
        const segDuration = Date.now() - segmentStartTime;
        if (segmentChunks.length === 0 || segDuration < 500) {
            return;
        }

        const partNumber = ++ramblerPartCounter;
        const rawMime = recorder.mimeType || 'audio/webm';
        const rawBlob = new Blob(segmentChunks, { type: rawMime });
        segmentChunks = [];

        enqueueRamblerAudioSegment(rawBlob, rawMime, partNumber, slotIdx);
    };

    recorder.start(250);
    return recorder;
}

function enqueueRamblerAudioSegment(rawBlob, rawMime, partNumber, slotIdx) {
    ramblerTaskQueue.push({ rawBlob, rawMime, partNumber, slotIdx });
    processRamblerQueueSequentially();
}

async function processRamblerQueueSequentially() {
    if (isProcessingRamblerQueue) return;
    isProcessingRamblerQueue = true;

    while (ramblerTaskQueue.length > 0) {
        const task = ramblerTaskQueue.shift();
        const { rawBlob, rawMime, partNumber, slotIdx } = task;

        try {
            showToast(`⚡ در حال تبدیل پارت ${partNumber} ویس رمبلر...`);
            let base64Audio = "";
            let targetMime = "audio/wav";

            try {
                const wavBlob = await convertAudioBlobTo16kHzWavBlob(rawBlob);
                if (wavBlob.size < 350) continue;
                base64Audio = await blobToBase64(wavBlob);
            } catch (downsampleErr) {
                base64Audio = await blobToBase64(rawBlob);
                targetMime = rawMime.split(';')[0] || 'audio/webm';
            }

            if (base64Audio) {
                const transcript = await transcribeSingleAudioPartWithGemini(base64Audio, targetMime);
                if (transcript) {
                    appendTranscriptToSlotDraft(slotIdx, transcript, partNumber);
                } else {
                    showToast(`⚠️ در پارت ${partNumber} صدایی تشخیص داده نشد.`);
                }
            }
        } catch (err) {
            console.warn("Error in Rambler queue task:", err);
        }
    }

    isProcessingRamblerQueue = false;
}

function blobToBase64(blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const res = reader.result || '';
            resolve(res.includes(',') ? res.split(',')[1] : res);
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
    });
}

async function startGeminiAudioRecording() {
    try {
        geminiMediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        ramblerPartCounter = 0;
        const targetSlotIdx = activeSlotIndex;

        try {
            const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
            ramblerAudioContext = new AudioCtxClass();
            const sourceNode = ramblerAudioContext.createMediaStreamSource(geminiMediaStream);
            ramblerAnalyserNode = ramblerAudioContext.createAnalyser();
            ramblerAnalyserNode.fftSize = 512;
            sourceNode.connect(ramblerAnalyserNode);
        } catch (audioCtxErr) {
            ramblerAnalyserNode = null;
        }

        mediaRecorderInstance = spawnMediaRecorderSegment(geminiMediaStream, targetSlotIdx);

        isRecordingActive = true;
        const micBtn = document.getElementById('btn-mic-input');
        const micIco = document.getElementById('mic-icon');
        micBtn?.classList.add('recording');
        if (micIco) micIco.textContent = '⏹️';
        showToast("🎙️ ضبط رمبلر فعال شد (تبدیل خودکار پارت‌به‌پارت)...");

        const timeDomainData = ramblerAnalyserNode ? new Float32Array(ramblerAnalyserNode.fftSize) : null;

        if (ramblerChunkMonitorInterval) clearInterval(ramblerChunkMonitorInterval);
        ramblerChunkMonitorInterval = setInterval(() => {
            if (!isRecordingActive || !mediaRecorderInstance || mediaRecorderInstance.state !== 'recording') return;

            const elapsed = Date.now() - chunkStartTime;
            if (elapsed < CONFIG.RAMBLER_MIN_CHUNK_MS) return;

            let shouldSliceNow = false;

            if (elapsed >= CONFIG.RAMBLER_MAX_CHUNK_MS) {
                shouldSliceNow = true;
            } else if (ramblerAnalyserNode && timeDomainData) {
                ramblerAnalyserNode.getFloatTimeDomainData(timeDomainData);
                let sumSquares = 0;
                for (let i = 0; i < timeDomainData.length; i++) {
                    sumSquares += timeDomainData[i] * timeDomainData[i];
                }
                const rms = Math.sqrt(sumSquares / timeDomainData.length);

                if (rms < CONFIG.RAMBLER_SILENCE_RMS) {
                    if (!ramblerSilenceStart) ramblerSilenceStart = Date.now();
                    else if (Date.now() - ramblerSilenceStart >= CONFIG.RAMBLER_SILENCE_HOLD_MS) {
                        shouldSliceNow = true;
                    }
                } else {
                    ramblerSilenceStart = 0;
                }
            }

            if (shouldSliceNow && geminiMediaStream && geminiMediaStream.active) {
                const oldRecorder = mediaRecorderInstance;
                mediaRecorderInstance = spawnMediaRecorderSegment(geminiMediaStream, targetSlotIdx);
                try { oldRecorder.stop(); } catch (e) {}
            }
        }, 120);

    } catch (err) {
        stopGeminiAudioRecording();
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
            openMicPermissionHelperTab();
        } else {
            showToast("⚠️ دسترسی میکروفون مسدود است.");
        }
    }
}

function stopGeminiAudioRecording() {
    isRecordingActive = false;

    if (ramblerChunkMonitorInterval) {
        clearInterval(ramblerChunkMonitorInterval);
        ramblerChunkMonitorInterval = null;
    }

    const micBtn = document.getElementById('btn-mic-input');
    const micIco = document.getElementById('mic-icon');
    micBtn?.classList.remove('recording');
    if (micIco) micIco.textContent = '🎙️';

    if (mediaRecorderInstance && mediaRecorderInstance.state !== 'inactive') {
        try { mediaRecorderInstance.stop(); } catch (e) {}
    }
    mediaRecorderInstance = null;

    if (ramblerAudioContext) {
        try { ramblerAudioContext.close(); } catch (e) {}
        ramblerAudioContext = null;
        ramblerAnalyserNode = null;
    }

    if (geminiMediaStream) {
        setTimeout(() => {
            try { geminiMediaStream?.getTracks().forEach(t => t.stop()); } catch (e) {}
            geminiMediaStream = null;
        }, 300);
    }
}

function transcribeSingleAudioPartWithGemini(base64Audio, mimeType = 'audio/wav') {
    const ramblerPrompt = `شما موتور پیاده‌سازی صوت به متن هوشمند کارشناس پشتیبانی صرافی ارز دیجیتال «بیت‌پین» هستید.
صوت گوینده را با دقت کامل و کلمه‌به‌کلمه از ثانیه اول تا آخرین ثانیه به متن تبدیل کنید:
۱. لحن کاملاً عامیانه، شکسته، روان و خودمانی (شده، می‌شه، هست، واریز کرده، ننشسته).
۲. حذف تپق‌ها و مکث‌ها بدون حذف هیچ جمله‌ای از محتوای صحبت.
۳. املای دقیق واژگان صرافی: بیت‌پین، Bitpin.org، زرپین، تتر، ترون، شبکه TRC20، بایننس اسمارت چین (BEP20)، ممو، تگ، هش تراکنش (TXID) [توجه: کلمه «هش» را هرگز «8» یا «حش» ننویسید]، پایا، ساتنا، لیمیت، OCO، تعهدی، لیکویید.
۴. اگر فایل صوتی کاملاً سکوت است کلمه EMPTY_AUDIO را برگردانید؛ در غیر این صورت فقط و فقط متن نهایی فارسی را بدون توضیح اضافی و بدون گیومه برگردانید.`;

    return new Promise((resolve) => {
        getActiveApiKey(async (apiKey) => {
            if (!apiKey) {
                showToast("⚠️ کلید API ثبت نشده است.");
                return resolve("");
            }

            const payload = {
                contents: [{
                    parts: [
                        { text: ramblerPrompt },
                        { inlineData: { mimeType: mimeType, data: base64Audio } }
                    ]
                }],
                generationConfig: { temperature: 0.1, maxOutputTokens: 2048 }
            };

            const candidateModels = [CONFIG.VOICE_PRIMARY_MODEL, ...CONFIG.VOICE_FALLBACK_MODELS];
            const routeModes = [isProxyEnabled, !isProxyEnabled];

            for (const useProxyRoute of routeModes) {
                for (const model of candidateModels) {
                    try {
                        const endpointInfo = buildRequestEndpoint(model, useProxyRoute);
                        if (endpointInfo.error) continue;

                        const resp = await fetchWithTimeout(endpointInfo.url, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
                            body: JSON.stringify(payload)
                        }, 14000);

                        if (resp.ok) {
                            const json = await resp.json();
                            const text = (json.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
                            if (text && !text.includes('EMPTY_AUDIO') && text.length > 1) {
                                recordSidepanelTokenTelemetry(ramblerPrompt.length + 600, text.length);
                                return resolve(text);
                            }
                        }
                    } catch (err) {
                        continue;
                    }
                }
            }
            resolve("");
        });
    });
}

function appendTranscriptToSlotDraft(targetSlotIdx, text, partNumber = 1) {
    if (!text || text === 'EMPTY_AUDIO') return;
    const cleanText = cleanCryptotext(sanitizeStreamData(text));
    if (!cleanText) return;

    const slot = slots[targetSlotIdx] || getActiveSlot();
    const existingDraft = (slot.draftInput || '').trim();
    const updatedDraft = existingDraft ? `${existingDraft} ${cleanText}` : cleanText;
    slot.draftInput = updatedDraft;

    if (activeSlotIndex === targetSlotIdx) {
        const draftEl = document.getElementById('draft-input');
        if (draftEl) {
            isUpdatingDraftProgrammatically = true;
            draftEl.value = updatedDraft;
            draftEl.scrollTop = draftEl.scrollHeight;
            isUpdatingDraftProgrammatically = false;
        }
        browserBaseCommittedText = updatedDraft;
        runLocalCartridgeRouter(slot);
    }

    saveSlotsState();
    showToast(partNumber > 1 ? `✨ پارت ${partNumber} ویس به ایده خام اضافه شد.` : "✨ متن ویس به ایده خام اضافه شد.");
}

// ============================================================================
// 🚀 ۵. مدیریت وضعیت پردازش موازی صندلی‌ها و موتور مرکزی تحلیل (بدون تایم‌اوت)
// ============================================================================

function updateSlotTabsStatusUI() {
    const tabButtons = document.querySelectorAll('.slot-tab');
    tabButtons.forEach((btn, idx) => {
        const s = slots[idx];
        if (!s) return;
        const baseLabel = `کاربر ${idx + 1}`;
        const cNameShort = s.customerName ? ` (${s.customerName.slice(0, 10)})` : '';

        if (s.isStreaming) {
            btn.textContent = `⏳ ${baseLabel}${cNameShort}`;
        } else if (s.hasUnreadResult && idx !== activeSlotIndex) {
            btn.textContent = `🟢 ${baseLabel}${cNameShort}`;
        } else {
            btn.textContent = `${baseLabel}${cNameShort}`;
        }
    });

    const activeSlot = getActiveSlot();
    const analyzeBtn = document.getElementById('btn-trigger-analysis');
    if (analyzeBtn) {
        if (activeSlot.isStreaming) {
            analyzeBtn.disabled = true;
            analyzeBtn.textContent = `⏳ در حال فرمول‌بندی صندلی ${activeSlotIndex + 1}...`;
        } else {
            analyzeBtn.disabled = false;
            analyzeBtn.textContent = '🚀 تحلیل و فرمول‌بندی پاسخ';
        }
    }
}

function startSlotSafetyGuard(slotIdx) {
    if (slotSafetyTimers[slotIdx]) clearTimeout(slotSafetyTimers[slotIdx]);
    slotSafetyTimers[slotIdx] = setTimeout(() => {
        if (slots[slotIdx] && slots[slotIdx].isStreaming) {
            unlockSlotUI(slotIdx);
            if (activeSlotIndex === slotIdx) {
                showToast("⚠️ مهلت پاسخ‌دهی به پایان رسید؛ لطفاً اتصال اینترنت یا کلید API را بررسی کنید.");
            }
        }
    }, 35000);
}

function unlockSlotUI(slotIdx) {
    if (slotSafetyTimers[slotIdx]) {
        clearTimeout(slotSafetyTimers[slotIdx]);
        slotSafetyTimers[slotIdx] = null;
    }
    if (slots[slotIdx]) {
        slots[slotIdx].isStreaming = false;
    }
    updateSlotTabsStatusUI();
}

function displayApiErrorForSlot(slotIdx, err) {
    unlockSlotUI(slotIdx);
    const slot = slots[slotIdx];

    let msg = typeof err === 'string' ? err : (err.message || 'خطای شبکه یا عدم دسترسی به سرور');
    let sourceLabel = "سیستم";

    if (typeof err === 'object') {
        if (err.source === 'google_quota') sourceLabel = "محدودیت سهمیه Google (429)";
        else if (err.source === 'worker') sourceLabel = "ورکر کلودفلر";
        else if (err.source === 'google_via_proxy') sourceLabel = "Google از طریق ورکر";
        else if (err.source === 'google') sourceLabel = "اتصال مستقیم Google";
        else if (err.source === 'proxy') sourceLabel = "سرور پروکسی";
    }

    const errPlain = `❌ خطا در پردازش [منبع: ${sourceLabel}]: ${msg}`;
    if (slot) {
        slot.lastQuickOutput = errPlain;
        slot.lastDetailedOutput = errPlain;
    }

    if (activeSlotIndex === slotIdx) {
        const qBox = document.getElementById('output-quick');
        const dBox = document.getElementById('output-detailed');
        const errMarkup = `<div style="color:var(--accent-red);font-weight:bold;padding:12px;background:rgba(244,63,94,0.1);border-radius:8px;font-size:11.5px;line-height:1.7;">
            ❌ خطا در پردازش [منبع: ${sourceLabel}]:<br>
            <span style="font-weight:normal;color:#fecdd3;">${escapeHTML(msg)}</span>
        </div>`;
        if (qBox) qBox.innerHTML = errMarkup;
        if (dBox) dBox.innerHTML = errMarkup;
        showToast(`❌ خطا در صندلی ${slotIdx + 1}: ${msg.substring(0, 32)}...`);
    }
}

/**
 * تابع ارسال درخواست مقاوم به خطا (Resilient Multi-Route & Multi-Model Sender):
 * ۱. صرفاً از مدل‌های مجاز (gemini-3.5-flash-lite، gemini-3.1-flash-lite، gemini-3.5-flash) استفاده می‌کند.
 * ۲. در صورت تایم‌اوت یا فیلتر بودن مسیر مستقیم، خودکار از طریق ورکر پروکسی کلودفلر تلاش می‌کند (و بالعکس).
 */
async function executeResilientGeminiCall(apiKey, preferredModel, systemInstructionText, userPromptText) {
    const modelsOrder = [
        preferredModel || CONFIG.DEFAULT_MODEL,
        ...CONFIG.FALLBACK_MODELS_CHAIN.filter(m => m !== (preferredModel || CONFIG.DEFAULT_MODEL))
    ];

    // ابتدا مسیر انتخابی کاربر (پروکسی یا مستقیم) و در صورت خطای شبکه، مسیر جایگزین را امتحان کن
    const proxyRoutes = [isProxyEnabled, !isProxyEnabled];
    let lastErrorObj = { message: "خطا در برقراری ارتباط با سرور Gemini", source: isProxyEnabled ? 'proxy' : 'google' };

    for (let rIdx = 0; rIdx < proxyRoutes.length; rIdx++) {
        const useProxyRoute = proxyRoutes[rIdx];

        for (let mIdx = 0; mIdx < modelsOrder.length; mIdx++) {
            const currentModel = modelsOrder[mIdx];
            const endpointInfo = buildRequestEndpoint(currentModel, useProxyRoute);
            if (endpointInfo.error) continue;

            const reqMeta = {
                isProxy: endpointInfo.isProxy,
                hostname: endpointInfo.hostname,
                model: currentModel
            };

            const payload = {
                system_instruction: {
                    parts: [{ text: systemInstructionText }]
                },
                contents: [
                    { role: 'user', parts: [{ text: userPromptText }] }
                ],
                generationConfig: { temperature: 0.2, maxOutputTokens: 2048 }
            };

            try {
                const resp = await fetchWithTimeout(endpointInfo.url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-goog-api-key': apiKey
                    },
                    body: JSON.stringify(payload)
                }, CONFIG.REQUEST_TIMEOUT_MS);

                const parsed = await parseGeminiApiResponse(resp, reqMeta);

                if (parsed.ok) {
                    const replyText = parsed.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
                    if (replyText.trim()) {
                        recordSidepanelTokenTelemetry(
                            (systemInstructionText?.length || 0) + (userPromptText?.length || 0),
                            replyText.length
                        );
                        return { ok: true, text: replyText, modelUsed: currentModel, usedProxy: useProxyRoute };
                    }
                }

                lastErrorObj = parsed;

                // اگر خطای ۴۲۹ سهمیه یا ۴۰۴/۵۰۳ بود، بلافاصله سراغ مدل بعدی در زنجیره برو
                if (parsed.httpStatus === 429 || parsed.source === 'google_quota') {
                    showToast(`⚠️ سهمیه ${currentModel} پر شد؛ سوییچ خودکار به مدل پشتیبان...`);
                    continue;
                }

                // اگر خطای ۴۰۳ تحریم روی اتصال مستقیم بود، بلافاصله به مسیر ورکر کلودفلر سوییچ کن
                if (!useProxyRoute && (parsed.httpStatus === 403 || parsed.httpStatus === 400)) {
                    break;
                }
            } catch (netErr) {
                lastErrorObj = {
                    message: netErr.name === 'AbortError'
                        ? `تایم‌اوت پاسخ‌گویی در مسیر ${useProxyRoute ? 'ورکر' : 'مستقیم'}`
                        : (netErr.message || 'خطای شبکه'),
                    source: useProxyRoute ? 'proxy' : 'google'
                };
                // در صورت خطای شبکه یا تایم‌اوت در مسیر اول، بلافاصله مسیر دوم (ورکر/مستقیم) را امتحان کن
                break;
            }
        }
    }

    return { ok: false, error: lastErrorObj };
}

function runCoreAnalysisEngine(isDirectExpansion = false, textToExpand = "") {
    try {
        const targetSlotIdx = activeSlotIndex;
        const slot = slots[targetSlotIdx];
        if (!slot || slot.isStreaming) return;

        if (autoThoughtAbortController) {
            try { autoThoughtAbortController.abort(); } catch (e) {}
            autoThoughtAbortController = null;
        }

        if (isRecordingActive && activeVoiceEngine === 'browser') {
            stopBrowserVoiceRecognition();
        }

        const nameInput = document.getElementById('customer-name-input');
        const genderSelect = document.getElementById('customer-gender-select');
        const histInput = document.getElementById('history-raw-input');
        const draftInput = document.getElementById('draft-input');
        const issueTagSelect = document.getElementById('issue-tag-select');

        if (nameInput) slot.customerName = nameInput.value.trim();
        if (genderSelect) slot.customerGender = genderSelect.value;
        if (histInput) slot.rawHistoryInput = histInput.value.trim();
        if (draftInput) slot.draftInput = draftInput.value.trim();
        if (issueTagSelect) slot.ticketScope = issueTagSelect.value || 'AUTO';

        const rawHist = slot.rawHistoryInput;
        const rawDraft = slot.draftInput;
        const scope = slot.ticketScope;
        const cleanedHistory = cleanCRMHistory(rawHist);

        const draftNameMatch = rawDraft.match(/(?:نام مشتری|اسم مشتری|مشتری|کاربر)\s*[:=]\s*([^\n,،]+)/);
        if (draftNameMatch && draftNameMatch[1]) {
            slot.customerName = draftNameMatch[1].trim();
            if (nameInput) nameInput.value = slot.customerName;
        }

        if (!rawHist && !rawDraft && !isDirectExpansion) {
            showToast("⚠️ لطفاً تاریخچه رادار یا ایده خام را وارد نمایید.");
            return;
        }

        // اجرای مسیریاب کارتریج‌ها قبل از ارسال درخواست
        runLocalCartridgeRouter(slot);

        slot.isStreaming = true;
        slot.hasUnreadResult = false;
        startSlotSafetyGuard(targetSlotIdx);
        updateSlotTabsStatusUI();
        saveSlotsState();

        const qBox = document.getElementById('output-quick');
        const dBox = document.getElementById('output-detailed');
        if (qBox) qBox.innerHTML = "⏳ در حال فرمول‌بندی پاسخ کوتاه...";
        if (dBox) dBox.innerHTML = "⏳ در حال فرمول‌بندی پاسخ تشریحی...";

        getActiveApiKey((apiKey) => {
            if (!apiKey) {
                displayApiErrorForSlot(targetSlotIdx, {
                    message: 'کلید Gemini API ثبت نشده است. لطفاً از طریق منوی سه نقطه (⋮) ⬅ تنظیمات ورکر و کلید، کلید خود را وارد نمایید.',
                    source: 'system'
                });
                return;
            }

            const modelSelect = document.getElementById('select-active-agent');
            const activeModel = modelSelect ? modelSelect.value : (slot.selectedModel || CONFIG.DEFAULT_MODEL);

            const isFirstTurn = detectIsFirstSupportTurn(slot, cleanedHistory);
            const isRocketActive = !!slot.isRocketMode;

            buildOptimizedSystemKnowledgeForSlot(slot, scope, isFirstTurn, async (err, knowledgePkg) => {
                if (err || !knowledgePkg) {
                    displayApiErrorForSlot(targetSlotIdx, `خطای ساختار پرامپت: ${err?.message || 'نامشخص'}`);
                    return;
                }

                slot.lastSystemKnowledgeCache = knowledgePkg.systemInstruction;

                let userPromptPayload = "";
                if (knowledgePkg.referenceDocs) {
                    userPromptPayload += `📚 [بانک اطلاعات و کارتریج‌های مرجع فعال صرافی (فقط فکت‌ها، اعداد و مسیر آیکون‌ها را استخراج کنید و لحن را ۱۰۰٪ طبق قوانین سیستم بنویسید)]:\n${knowledgePkg.referenceDocs}\n\n`;
                }

                if (isDirectExpansion) {
                    userPromptPayload += `🚨 [پروتکل توسعه و گسترش عمیق]: متن زیر را با افزودن سناریوها و جزئیات فنی گسترش دهید:\n${textToExpand}`;
                } else {
                    if (cleanedHistory) userPromptPayload += `💬 [تاریخچه گفت‌وگو با مشتری]:\n${cleanedHistory}\n\n`;
                    if (rawDraft) userPromptPayload += `✍️ [ایده خام کارشناس (فرمانده و اولویت قطعی پاسخ)]:\n${rawDraft}\n\n`;

                    if (slot.ambiguityWarning && !rawDraft) {
                        userPromptPayload += `⚠️ [وضعیت ابهام: فعال] — از آنجا که پیام کاربر مبهم است و ایده خام کارشناس خالی است، اکیداً سناریویی را حدس نزنید و قوانین احتمالی را توضیح ندهید؛ در هر دو بخش [کوتاه] و [تشریحی] صرفاً در ۱ تا ۲ خط محترمانه، سوال شفاف‌ساز (${slot.ambiguityWarning}) را از کاربر بپرسید.\n\n`;
                    }

                    const checksInquiry = (slot.activeCartridges || []).some(cid => {
                        const canon = resolveCanonicalCartridgeId(cid);
                        return ["CART_01", "CART_02", "CART_03", "CART_04", "CART_05", "CART_06", "CART_07", "CART_08", "CART_09", "CART_10", "CART_11"].includes(canon);
                    });

                    userPromptPayload += `🚨 [دستور نهایی تولید پاسخ]:\n` +
                        `- وضعیت نوبت فعلی: ${slot.turnStatusTag}\n` +
                        `- پاسخ را با اولویت ۱۰۰٪ بر مبنای «ایده خام کارشناس» و متناسب با چت مشتری بنویسید.\n` +
                        (checksInquiry ? `- در ابتدای پاسخ با عبارتی مثل «حسابتون رو بررسی کردم،» یا «موردتون رو بررسی کردم،» به کاربر اطمینان بدهید.\n` : '') +
                        `- لحن باید ۱۰۰٪ عامیانه محترمانه و فقط با ضمیر دوم‌شخص جمع «شما» باشد (می‌تونید، هستید، کنید، حسابتون). هرگز از ضمیر «تو»، کلمه «را» (به جای «رو»)، کلمه «باید»، اموجی یا ستاره مارک‌داون استفاده نکنید.\n` +
                        (isFirstTurn
                            ? `- چون اولین پاسخ اصلی به کاربر است، در ابتدای پیام فقط یک‌بار کاربر را با نام خطاب کنید.\n`
                            : `- چون در میانه گفت‌وگو هستیم، مطلقاً سلام نکنید و نام مشتری را در ابتدا تکرار نکنید!\n`) +
                        `- بخش [کوتاه] را چابک و خلاصه (بین ۳ تا ۵ خط) بنویسید.\n` +
                        (isRocketActive
                            ? `- 🚀 [حالت موشک فعال]: بخش [تشریحی] را با جزئیات کامل و گام‌به‌گام بنویسید.\n`
                            : `- 📏 [حالت استاندارد]: بخش [تشریحی] را کامل و روان بین ۷ تا ۱۲ خط تنظیم کنید.\n`) +
                        `- هر دو بخش [کوتاه] و [تشریحی] را الزاماً در خروجی قرار دهید.`;
                }

                slot.lastPromptCache = userPromptPayload;

                const result = await executeResilientGeminiCall(
                    apiKey,
                    activeModel,
                    knowledgePkg.systemInstruction,
                    userPromptPayload
                );

                unlockSlotUI(targetSlotIdx);

                if (!result.ok) {
                    displayApiErrorForSlot(targetSlotIdx, result.error);
                    return;
                }

                const polishedText = sanitizeStreamData(result.text);
                let { quickVersion, detailedVersion } = parseDoubleOutput(polishedText);

                const hasCName = (slot.customerName || "").trim().length > 0;
                const genderPfx = slot.customerGender === 'female' ? 'خانم' : 'آقای';
                const targetGreet = `${genderPfx} ${slot.customerName}`.trim();
                const cMode = slot.interactionMode || 'chat';

                quickVersion = sanitizeGreetingsAndCustomerName(quickVersion, cMode, hasCName, isFirstTurn, targetGreet, slot.hasGreetedBefore);
                detailedVersion = sanitizeGreetingsAndCustomerName(detailedVersion, cMode, hasCName, isFirstTurn, targetGreet, slot.hasGreetedBefore);

                slot.originalQuickOutput = quickVersion;
                slot.originalDetailedOutput = detailedVersion;
                slot.lastQuickOutput = quickVersion;
                slot.lastDetailedOutput = detailedVersion;
                slot.activeTab = (cMode === 'chat') ? 'quick' : 'detailed';

                recordSlotRevision(slot, 'تولید اولیه', '🌱', detailedVersion, quickVersion);

                let contextLog = "";
                if (cleanedHistory) contextLog += `چت:\n${cleanedHistory}\n`;
                if (rawDraft) contextLog += `ایده من:\n${rawDraft}`;

                slot.history.push({ role: 'user', parts: contextLog.trim() });
                slot.history.push({ role: 'model', parts: detailedVersion });

                slot.rawHistoryInput = '';
                slot.draftInput = '';

                saveToTimeMachine(targetSlotIdx, rawDraft, quickVersion, detailedVersion, scope, cMode, slot.customerName);

                if (activeSlotIndex === targetSlotIdx) {
                    browserBaseCommittedText = "";
                    browserSessionFinalText = "";
                    browserSessionInterimText = "";
                    loadSlotState(targetSlotIdx);
                    showToast(`✅ پاسخ صندلی ${targetSlotIdx + 1} آماده شد (${result.modelUsed}).`);
                } else {
                    slot.hasUnreadResult = true;
                    updateSlotTabsStatusUI();
                    showToast(`🟢 پاسخ کاربر ${targetSlotIdx + 1} در پس‌زمینه آماده شد!`);
                }

                saveSlotsState();
            });
        });
    } catch (err) {
        displayApiErrorForSlot(activeSlotIndex, err.message || 'خطای ناشناخته');
    }
}

function runPivotDraftRewriteEngine() {
    const targetSlotIdx = activeSlotIndex;
    const slot = getActiveSlot();
    if (slot.isStreaming) return;

    const draftEl = document.getElementById('draft-input');
    const rawDraft = draftEl ? draftEl.value.trim() : (slot.draftInput || '');

    if (!rawDraft) {
        showToast("⚠️ لطفاً ابتدا ایده‌ای در کادر «ایده خام» بنویسید.");
        return;
    }

    const currentOutput = slot.lastDetailedOutput || slot.lastQuickOutput || '';
    if (!currentOutput || currentOutput.startsWith("منتظر دریافت") || currentOutput.startsWith("⏳") || currentOutput.startsWith("❌")) {
        showToast("⚠️ پاسخی برای بازنویسی وجود ندارد.");
        return;
    }

    getActiveApiKey(async (apiKey) => {
        if (!apiKey) {
            showToast("⚠️ کلید API ثبت نشده است.");
            return;
        }

        const modelSelect = document.getElementById('select-active-agent');
        const targetModel = modelSelect ? modelSelect.value : (slot.selectedModel || CONFIG.DEFAULT_MODEL);

        slot.isStreaming = true;
        startSlotSafetyGuard(targetSlotIdx);
        updateSlotTabsStatusUI();

        const qBox = document.getElementById('output-quick');
        const dBox = document.getElementById('output-detailed');
        if (qBox) qBox.innerHTML = "⏳ در حال بازنویسی بر اساس ایده شما...";
        if (dBox) dBox.innerHTML = "⏳ در حال بازنویسی بر اساس ایده شما...";

        const sysPrompt = `شما کارشناس پشتیبانی بیت‌پین هستید. لحن شما باید ۱۰۰٪ عامیانه، شکسته و صمیمی اما کاملاً محترمانه و فقط با ضمیر دوم‌شخص جمع «شما» باشد (می‌تونید، هستید، کنید، حسابتون). استفاده از ضمیر مفرد «تو»، کلمه «را» (به جای «رو»)، اموجی و ستاره مارک‌داون مطلقاً ممنوع است.`;
        const prompt = `متن پاسخ فعلی:\n${currentOutput}\n\nایده جدید کارشناس (اولویت قطعی و ۱۰۰٪ بر مبنای این ایده):\n${rawDraft}\n\nدستور بازنویسی:\n- پاسخ بالا را بر اساس این ایده کارشناس بازنویسی کنید.\n- خروجی را در دو بخش [کوتاه] و [تشریحی] ارائه دهید.`;

        const result = await executeResilientGeminiCall(apiKey, targetModel, sysPrompt, prompt);
        unlockSlotUI(targetSlotIdx);

        if (result.ok) {
            const polishedText = sanitizeStreamData(result.text);
            const { quickVersion, detailedVersion } = parseDoubleOutput(polishedText);

            slot.lastQuickOutput = quickVersion;
            slot.lastDetailedOutput = detailedVersion;
            recordSlotRevision(slot, 'بازنویسی با ایده کارشناس', '❇️', detailedVersion, quickVersion);

            if (activeSlotIndex === targetSlotIdx) {
                if (qBox) qBox.innerHTML = escapeHTML(quickVersion);
                if (dBox) dBox.innerHTML = escapeHTML(detailedVersion);
                updateDiffTabContent(slot);
                renderHistoryList(slot);
            }
            saveSlotsState();
            showToast("❇️ پاسخ بر اساس ایده شما بازنویسی شد.");
        } else {
            displayApiErrorForSlot(targetSlotIdx, result.error);
        }
    });
}

function runRegenerateEngine() {
    const slot = getActiveSlot();
    if (slot.isStreaming) return;

    if (!slot.rawHistoryInput && !slot.draftInput && slot.history.length > 0) {
        const lastUserTurn = [...slot.history].reverse().find(h => h.role === 'user');
        if (lastUserTurn && typeof lastUserTurn.parts === 'string') {
            slot.rawHistoryInput = lastUserTurn.parts;
            const histEl = document.getElementById('history-raw-input');
            if (histEl) histEl.value = slot.rawHistoryInput;
        }
    }

    if (slot.history.length >= 2) {
        slot.history.pop();
        slot.history.pop();
    }
    runCoreAnalysisEngine(false, "");
}

function loadSlotState(index) {
    if (!slots[index]) slots[index] = createEmptySlot(index);
    const slot = slots[index];
    slot.hasUnreadResult = false;
    if (!slot.history) slot.history = [];

    updateHeaderSwitchUI(slot.interactionMode || 'chat');
    updateRocketUI(!!slot.isRocketMode);
    updateSlotTabsStatusUI();

    const histInput = document.getElementById('history-raw-input');
    const draftInput = document.getElementById('draft-input');
    const customerName = document.getElementById('customer-name-input');
    const customerGender = document.getElementById('customer-gender-select');
    const modelSelect = document.getElementById('select-active-agent');
    const issueTagSelect = document.getElementById('issue-tag-select');

    if (histInput) histInput.value = slot.rawHistoryInput || '';
    if (draftInput) {
        isUpdatingDraftProgrammatically = true;
        draftInput.value = slot.draftInput || '';
        isUpdatingDraftProgrammatically = false;
        browserBaseCommittedText = slot.draftInput || '';
        browserSessionFinalText = "";
        browserSessionInterimText = "";
    }
    if (customerName) customerName.value = slot.customerName || '';
    if (customerGender) customerGender.value = slot.customerGender || 'male';
    if (modelSelect) modelSelect.value = slot.selectedModel || CONFIG.DEFAULT_MODEL;
    if (issueTagSelect) issueTagSelect.value = slot.ticketScope || 'AUTO';

    runLocalCartridgeRouter(slot);

    const qBox = document.getElementById('output-quick');
    const dBox = document.getElementById('output-detailed');
    if (qBox) qBox.innerHTML = escapeHTML(slot.lastQuickOutput) || 'منتظر دریافت اطلاعات...';
    if (dBox) dBox.innerHTML = escapeHTML(slot.lastDetailedOutput) || 'منتظر دریافت اطلاعات...';

    updateDiffTabContent(slot);
    activateOutputTabUI(slot.activeTab || (slot.interactionMode === 'ticket' ? 'detailed' : 'quick'));

    const archetypeBtns = document.querySelectorAll('.archetype-btn');
    archetypeBtns.forEach(b => {
        if (b.dataset.archetype === (slot.activeArchetype || 'normal')) b.classList.add('active');
        else b.classList.remove('active');
    });

    renderHistoryList(slot);
}

function activateOutputTabUI(tabName) {
    const tabQuick = document.getElementById('tab-quick');
    const tabDetailed = document.getElementById('tab-detailed');
    const tabDiff = document.getElementById('tab-diff');
    const containerQuick = document.getElementById('container-quick');
    const containerDetailed = document.getElementById('container-detailed');
    const containerDiff = document.getElementById('container-diff');

    tabQuick?.classList.remove('active');
    tabDetailed?.classList.remove('active');
    tabDiff?.classList.remove('active');
    containerQuick?.classList.remove('visible');
    containerDetailed?.classList.remove('visible');
    containerDiff?.classList.remove('visible');

    if (tabName === 'quick') {
        tabQuick?.classList.add('active');
        containerQuick?.classList.add('visible');
    } else if (tabName === 'diff') {
        tabDiff?.classList.add('active');
        containerDiff?.classList.add('visible');
        updateDiffTabContent(getActiveSlot());
    } else {
        tabDetailed?.classList.add('active');
        containerDetailed?.classList.add('visible');
    }
}

function wipeCurrentSlotMemory(slotIdx) {
    unlockSlotUI(slotIdx);
    const currentMode = slots[slotIdx]?.interactionMode || 'chat';
    const currentModel = slots[slotIdx]?.selectedModel || CONFIG.DEFAULT_MODEL;

    slots[slotIdx] = createEmptySlot(slotIdx);
    slots[slotIdx].interactionMode = currentMode;
    slots[slotIdx].selectedModel = currentModel;
    slots[slotIdx].activeTab = currentMode === 'ticket' ? 'detailed' : 'quick';

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['bbDraftsMemory'], (res) => {
            if (res && res.bbDraftsMemory) {
                const mem = res.bbDraftsMemory;
                delete mem[`slot_${slotIdx}`];
                chrome.storage.local.set({ bbDraftsMemory: mem });
            }
        });
    }
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs && tabs[0]?.id) {
                chrome.tabs.sendMessage(tabs[0].id, { action: "wipeBlackboardDraft", slotIndex: slotIdx }).catch(() => {});
            }
        });
    }

    if (activeSlotIndex === slotIdx) {
        browserBaseCommittedText = "";
        browserSessionFinalText = "";
        browserSessionInterimText = "";
        loadSlotState(slotIdx);
    }

    saveSlotsState();
    updateSlotTabsStatusUI();
}

function updateHeaderSwitchUI(mode) {
    const globalModeSwitch = document.getElementById('global-mode-switch');
    const headerBtnChat = globalModeSwitch?.querySelector('[data-mode="chat"]');
    const headerBtnTicket = globalModeSwitch?.querySelector('[data-mode="ticket"]');

    if (!globalModeSwitch) return;
    if (mode === 'ticket') {
        globalModeSwitch.classList.remove('chat-active');
        globalModeSwitch.classList.add('ticket-active');
        headerBtnTicket?.classList.add('active');
        headerBtnChat?.classList.remove('active');
    } else {
        globalModeSwitch.classList.remove('ticket-active');
        globalModeSwitch.classList.add('chat-active');
        headerBtnChat?.classList.add('active');
        headerBtnTicket?.classList.remove('active');
    }
}

function updateRocketUI(isRocket) {
    const btn = document.getElementById('btn-deep-rocket');
    if (!btn) return;
    if (isRocket) btn.classList.add('rocket-active');
    else btn.classList.remove('rocket-active');
}

function updateAutoThoughtToggleUI() {
    const chk = document.getElementById('check-auto-thought');
    const lbl = document.getElementById('auto-thought-status-label');

    if (chk) chk.checked = isAutoThoughtEnabled;
    if (lbl) {
        lbl.textContent = 'AI Router';
        lbl.className = `toggle-switch-label ${isAutoThoughtEnabled ? '' : 'off'}`;
    }
}

function updateProxyUI() {
    const badge = document.getElementById('menu-proxy-badge');
    if (badge) {
        badge.textContent = isProxyEnabled ? 'فعال' : 'خاموش';
        badge.className = `dropdown-badge ${isProxyEnabled ? 'active' : 'inactive'}`;
    }
}

function escapeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function showToast(msg) {
    const prev = document.getElementById('app-toast');
    if (prev) prev.remove();
    const t = document.createElement('div');
    t.id = 'app-toast';
    t.textContent = msg;
    t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.95);border:1px solid rgba(255,255,255,0.15);color:#fff;padding:8px 16px;border-radius:10px;font-size:11.5px;font-weight:bold;z-index:999999;box-shadow:0 10px 30px rgba(0,0,0,0.6);font-family:inherit;backdrop-filter:blur(8px);pointer-events:none;white-space:nowrap;";
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
}

function renderHistoryList(slot) {
    const outputCard = document.getElementById('output-display-card');
    if (!outputCard) return;
    const history = slot.history || [];
    if (history.length === 0) {
        outputCard.innerHTML = `<div style="text-align: center; color: var(--text-muted); font-size: 11px; padding: 10px;">حافظه این صندلی پاک و آماده است.</div>`;
        return;
    }

    let html = '';
    history.forEach((item) => {
        const text = typeof item.parts === 'string' ? item.parts : (item.parts?.[0]?.text || '');
        if (!text.trim()) return;

        if (item.role === 'user') {
            html += `<div class="chat-bubble-user"><b>👤 ورودی:</b><br>${escapeHTML(text).replace(/\n/g, '<br>')}</div>`;
        } else {
            html += `<div class="chat-bubble-bot"><b>🤖 پاسخ دستیار:</b><br>${escapeHTML(text).replace(/\n/g, '<br>')}</div>`;
        }
    });
    outputCard.innerHTML = html;
    outputCard.scrollTop = outputCard.scrollHeight;
}

function updateDiffTabContent(slot) {
    const containerDiff = document.getElementById('container-diff');
    if (!containerDiff) return;
    const revs = slot.revisions || [];
    if (revs.length === 0) {
        containerDiff.innerHTML = `
            <div style="text-align: center; color: var(--text-muted); font-size: 11px; padding: 25px 10px;">
                📜 هنوز نسخه‌ای ثبت نشده است. با تحلیل یا تغییر لحن، تاریخچه نسخه‌ها اینجا ذخیره می‌شود.
            </div>`;
        return;
    }

    let html = `<div style="display: flex; flex-direction: column; gap: 8px; max-height: 250px; overflow-y: auto; padding: 4px;">`;
    [...revs].reverse().forEach((rev) => {
        html += `
            <div style="background: rgba(11, 14, 22, 0.7); border: 1px solid var(--border-glass); border-radius: 8px; padding: 8px 10px; font-size: 11px; display: flex; flex-direction: column; gap: 6px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: bold; color: var(--accent-gold); display: flex; align-items: center; gap: 4px;">
                        <span>${rev.typeIcon || '📝'}</span> <span>${escapeHTML(rev.typeLabel || 'نسخه')}</span>
                    </span>
                    <span style="font-size: 9.5px; color: var(--text-muted);">${escapeHTML(rev.time || '')}</span>
                </div>
                <div style="color: #cbd5e1; font-size: 10.5px; line-height: 1.6; max-height: 70px; overflow-y: auto; white-space: pre-wrap; user-select: text;">
                    ${escapeHTML(rev.detailed || rev.quick || '')}
                </div>
                <div style="display: flex; justify-content: flex-end; gap: 6px;">
                    <button class="btn-restore-rev" data-revid="${rev.id}" style="background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59,130,246,0.3); border-radius: 5px; font-size: 10px; padding: 3px 8px; cursor: pointer; font-family: inherit;">
                        ↩️ بازگردانی این نسخه
                    </button>
                </div>
            </div>`;
    });
    html += `</div>`;
    containerDiff.innerHTML = html;

    containerDiff.querySelectorAll('.btn-restore-rev').forEach(btn => {
        btn.addEventListener('click', () => {
            const revId = Number(btn.dataset.revid);
            const found = revs.find(r => r.id === revId);
            if (found) {
                slot.lastDetailedOutput = found.detailed;
                slot.lastQuickOutput = found.quick;
                const qBox = document.getElementById('output-quick');
                const dBox = document.getElementById('output-detailed');
                if (qBox) qBox.innerHTML = escapeHTML(found.quick);
                if (dBox) dBox.innerHTML = escapeHTML(found.detailed);
                saveSlotsState();
                showToast("↩️ نسخه به خروجی بازگردانده شد.");
            }
        });
    });
}

function saveToTimeMachine(slotIdx, rawDraft, quickText, detailedText, scope, mode, customerName) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(['timeMachineHistory'], (res) => {
        let history = res.timeMachineHistory || [];
        const cName = customerName ? customerName.trim() : "کاربر نامشخص";
        history.push({
            id: Date.now(),
            slotId: slotIdx,
            timestamp: Date.now(),
            rawDraft: rawDraft,
            quickText: quickText,
            detailedText: detailedText,
            scope: scope,
            mode: mode,
            customerName: cName
        });
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        history = history.filter(item => item.timestamp > cutoff);
        chrome.storage.local.set({ timeMachineHistory: history });
    });
}

function renderTimeMachine(filterText = "") {
    const listContainer = document.getElementById('dom-tm-list');
    if (!listContainer) return;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['timeMachineHistory'], (res) => {
            const history = res.timeMachineHistory || [];
            if (history.length === 0) {
                listContainer.innerHTML = `<div style="text-align:center;color:var(--text-muted);font-size:11px;padding:20px;">تاریخچه‌ای برای ۲۴ ساعت گذشته ثبت نشده است.</div>`;
                return;
            }

            let filtered = [...history].reverse();
            if (filterText) {
                const q = filterText.toLowerCase();
                filtered = filtered.filter(item =>
                    (item.rawDraft && item.rawDraft.toLowerCase().includes(q)) ||
                    (item.detailedText && item.detailedText.toLowerCase().includes(q)) ||
                    (item.customerName && item.customerName.toLowerCase().includes(q))
                );
            }

            let html = '';
            filtered.forEach(item => {
                const timeStr = new Date(item.timestamp).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
                html += `
                    <div class="tm-item">
                        <div class="tm-item-header">
                            <div class="tm-meta-left">
                                <span class="tm-badge slot">صندلی ${(item.slotId ?? 0) + 1}</span>
                                <span class="tm-badge mode-${item.mode}">${item.mode === 'ticket' ? 'تیکت' : 'چت'}</span>
                                <span style="font-weight:bold;color:#f1f5f9;">${escapeHTML(item.customerName)}</span>
                            </div>
                            <span class="tm-time">${timeStr}</span>
                        </div>
                        <div class="tm-item-body">${escapeHTML(item.detailedText || item.quickText)}</div>
                        <div class="tm-item-actions">
                            <button class="tm-action-btn-mini btn-copy-tm" data-text="${escapeHTML(item.detailedText || item.quickText)}">📋 کپی</button>
                        </div>
                    </div>`;
            });
            listContainer.innerHTML = html;

            listContainer.querySelectorAll('.btn-copy-tm').forEach(b => {
                b.addEventListener('click', async () => {
                    const txt = b.getAttribute('data-text');
                    if (txt) {
                        await navigator.clipboard.writeText(txt);
                        showToast("📋 متن از ماشین زمان کپی شد.");
                    }
                });
            });
        });
    }
}

function triggerDirectChatInjection(type) {
    try {
        const slot = getActiveSlot();
        const rawQuick = slot.lastQuickOutput || document.getElementById('output-quick')?.textContent || "";
        const rawDetailed = slot.lastDetailedOutput || document.getElementById('output-detailed')?.textContent || "";
        const targetText = (type === 'quick' ? rawQuick : rawDetailed).replace(/\n+/g, '\n').trim();

        if (!targetText || targetText.startsWith("منتظر دریافت") || targetText.startsWith("⏳") || targetText.startsWith("❌")) {
            showToast("⚠️ هنوز پاسخی برای انتقال مستقیم وجود ندارد.");
            return;
        }

        navigator.clipboard.writeText(targetText).catch(() => {});

        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                const activeTab = tabs && tabs.length > 0 ? tabs[0] : null;
                if (!activeTab || !activeTab.id) {
                    showToast("📋 در کلیپ‌بورد کپی شد (تب چت یافت نشد).");
                    return;
                }

                const payload = {
                    action: "directInjectToChat",
                    text: targetText,
                    slotIndex: activeSlotIndex
                };

                chrome.tabs.sendMessage(activeTab.id, payload, (resp) => {
                    if (chrome.runtime.lastError || !resp?.success) {
                        if (chrome.scripting && chrome.scripting.executeScript) {
                            chrome.scripting.executeScript({
                                target: { tabId: activeTab.id },
                                files: ["content.js"]
                            }).then(() => {
                                setTimeout(() => {
                                    chrome.tabs.sendMessage(activeTab.id, payload, () => {
                                        showToast("⚡ پاسخ به باکس چت منتقل و کپی شد.");
                                    });
                                }, 80);
                            }).catch(() => {
                                showToast("📋 پاسخ در کلیپ‌بورد کپی شد.");
                            });
                        } else {
                            showToast("📋 پاسخ در کلیپ‌بورد کپی شد.");
                        }
                    } else {
                        showToast("⚡ پاسخ مستقیماً در باکس چت قرار گرفت.");
                    }
                });
            });
        }
    } catch (e) {
        showToast("📋 پاسخ در کلیپ‌بورد کپی شد.");
    }
}

function openBlackboardPortal(type) {
    try {
        const slot = getActiveSlot();
        const rawQuick = slot.lastQuickOutput || document.getElementById('output-quick')?.textContent || "";
        const rawDetailed = slot.lastDetailedOutput || document.getElementById('output-detailed')?.textContent || "";
        const targetText = type === 'quick' ? rawQuick : rawDetailed;

        if (!targetText || targetText.startsWith("منتظر دریافت") || targetText.startsWith("⏳") || targetText.startsWith("❌")) {
            showToast("⚠️ هنوز پاسخی برای ویرایش در تخته‌سیاه وجود ندارد.");
            return;
        }

        const responseUniqueId = `slot_${activeSlotIndex}`;

        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                const activeTab = tabs && tabs.length > 0 ? tabs[0] : null;

                if (!activeTab || !activeTab.id) {
                    showToast("⚠️ تب فعالی یافت نشد.");
                    return;
                }

                if (activeTab.url && (activeTab.url.startsWith('chrome://') || activeTab.url.startsWith('edge://') || activeTab.url.startsWith('about:'))) {
                    showToast("⚠️ تخته‌سیاه روی صفحات داخلی مرورگر قابل اجرا نیست.");
                    return;
                }

                const payload = {
                    action: "openBlackboard",
                    quickText: rawQuick.replace(/\n+/g, '\n').trim(),
                    detailedText: rawDetailed.replace(/\n+/g, '\n').trim(),
                    activeTab: type,
                    responseId: responseUniqueId,
                    slotIndex: activeSlotIndex,
                    customerName: slot.customerName || ""
                };

                chrome.tabs.sendMessage(activeTab.id, payload, () => {
                    if (chrome.runtime.lastError) {
                        if (chrome.scripting && chrome.scripting.executeScript) {
                            chrome.scripting.executeScript({
                                target: { tabId: activeTab.id },
                                files: ["content.js"]
                            }).then(() => {
                                setTimeout(() => chrome.tabs.sendMessage(activeTab.id, payload), 80);
                            }).catch(() => {
                                showToast("⚠️ امکان اجرای تخته‌سیاه در این صفحه وجود ندارد.");
                            });
                        }
                    } else {
                        showToast("📝 تخته‌سیاه باز شد.");
                    }
                });
            });
        }
    } catch (e) {
        showToast("⚠️ خطا در باز کردن تخته‌سیاه.");
    }
}

function lilyTriggerLikeProcessor(boxId, btnEl, responseType) {
    const textPayload = document.getElementById(boxId)?.textContent || "";
    if (!textPayload || textPayload.startsWith("منتظر دریافت") || textPayload.startsWith("⏳") || textPayload.startsWith("❌")) {
        showToast("⚠️ متنی برای افزودن وجود ندارد.");
        return;
    }
    const slot = getActiveSlot();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['curatedResponsesDatabase', 'likedResponsesDatabase'], (res) => {
            const vault = res.curatedResponsesDatabase || [];
            const likedVault = res.likedResponsesDatabase || [];
            const cleanText = textPayload.trim();
            const existingIdx = vault.findIndex(v => v.text === cleanText);

            if (existingIdx === -1) {
                const newRecord = {
                    id: Date.now(),
                    text: cleanText,
                    customerName: slot.customerName || "کاربر نامشخص",
                    issueTag: responseType,
                    scope: slot.ticketScope || "AUTO",
                    mode: slot.interactionMode || "chat",
                    isLiked: true,
                    timestamp: Date.now(),
                    dateStr: new Date().toLocaleDateString('fa-IR')
                };

                vault.push(newRecord);
                likedVault.push(newRecord);

                btnEl.textContent = "❤️";
                btnEl.classList.add('liked');
                showToast("❤️ به پاسخ‌های طلایی و لایک‌ها اضافه شد.");
            } else {
                vault.splice(existingIdx, 1);
                const updatedLiked = likedVault.filter(item => item.text !== cleanText);

                btnEl.textContent = "🤍";
                btnEl.classList.remove('liked');
                showToast("🤍 از پاسخ‌های طلایی حذف شد.");
                chrome.storage.local.set({ likedResponsesDatabase: updatedLiked });
            }

            chrome.storage.local.set({ curatedResponsesDatabase: vault });
        });
    }
}

function lilyTriggerThumbsProcessor(boxId, btnEl, responseType) {
    const textPayload = document.getElementById(boxId)?.textContent || "";
    if (!textPayload || textPayload.startsWith("منتظر دریافت") || textPayload.startsWith("⏳") || textPayload.startsWith("❌")) {
        showToast("⚠️ متنی برای لایک وجود ندارد.");
        return;
    }
    const slot = getActiveSlot();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['likedResponsesDatabase'], (res) => {
            const likedVault = res.likedResponsesDatabase || [];
            const cleanText = textPayload.trim();
            const existingIdx = likedVault.findIndex(v => v.text === cleanText);

            if (existingIdx === -1) {
                const newRecord = {
                    id: Date.now(),
                    text: cleanText,
                    customerName: slot.customerName || "کاربر نامشخص",
                    issueTag: responseType,
                    scope: slot.ticketScope || "AUTO",
                    mode: slot.interactionMode || "chat",
                    timestamp: Date.now(),
                    dateStr: new Date().toLocaleDateString('fa-IR')
                };
                likedVault.push(newRecord);
                btnEl.classList.add('liked');
                showToast("👍 به دیتابیس لایک‌ها اضافه شد.");
            } else {
                likedVault.splice(existingIdx, 1);
                btnEl.classList.remove('liked');
                showToast("👍 از دیتابیس لایک‌ها حذف شد.");
            }

            chrome.storage.local.set({ likedResponsesDatabase: likedVault });
        });
    }
}

async function testWorkerConnection() {
    const inputProxy = document.getElementById('input-custom-proxy');
    const labelResult = document.getElementById('label-worker-test-result');
    const proxyUrl = (inputProxy?.value || customProxyUrl || CONFIG.WORKER_ENDPOINT).trim().replace(/\/+$/, '');

    if (!proxyUrl) {
        if (labelResult) {
            labelResult.textContent = "❌ آدرس وارد نشده است";
            labelResult.style.color = "var(--accent-red)";
        }
        return;
    }

    if (labelResult) {
        labelResult.textContent = "⏳ در حال پینگ ورکر...";
        labelResult.style.color = "var(--accent-gold)";
    }

    try {
        const start = Date.now();
        const resp = await fetchWithTimeout(`${proxyUrl}/health?probe=google`, { method: 'GET' }, 8000);
        const latency = Date.now() - start;

        if (resp.ok) {
            if (labelResult) {
                labelResult.textContent = `✅ متصل (${latency}ms)`;
                labelResult.style.color = "var(--accent-green)";
            }
            showToast(`✅ ارتباط با ورکر برقرار است (${latency}ms)`);
        } else {
            if (labelResult) {
                labelResult.textContent = `❌ پاسخ ${resp.status}`;
                labelResult.style.color = "var(--accent-red)";
            }
        }
    } catch (err) {
        if (labelResult) {
            labelResult.textContent = "❌ قطعی ارتباط";
            labelResult.style.color = "var(--accent-red)";
        }
        showToast(`❌ خطا در ارتباط با ورکر: ${err.message}`);
    }
}

// ============================================================================
// 🎯 ۶. تزریق هوشمند چت به رادار (پشتیبانی از isDeltaUpdate، deltaTurns و تشخیص جنسیت)
// ============================================================================

function setRadarContent(slotNumber, text, lastName, conversationId = null, turns = null, source = null, extraMeta = {}) {
    let slotIdx = 0;
    if (typeof slotNumber === 'number') {
        slotIdx = (slotNumber >= 1 && slotNumber <= 3) ? slotNumber - 1 : slotNumber;
    } else if (typeof slotNumber === 'string') {
        const parsed = parseInt(slotNumber, 10);
        if (!isNaN(parsed)) {
            slotIdx = (parsed >= 1 && parsed <= 3) ? parsed - 1 : parsed;
        }
    }
    if (slotIdx < 0 || slotIdx >= MAX_SLOTS) slotIdx = 0;

    const existingSlot = slots[slotIdx];
    const incomingCleanName = (lastName && typeof lastName === 'string' && lastName !== 'نامشخص') ? lastName.trim() : '';
    const incomingFirstName = (extraMeta?.firstName && typeof extraMeta.firstName === 'string') ? extraMeta.firstName.trim() : '';
    const isDeltaUpdate = Boolean(extraMeta?.isDeltaUpdate);
    const deltaTurns = Array.isArray(extraMeta?.deltaTurns) ? extraMeta.deltaTurns : null;

    const isSameConversationId = Boolean(
        conversationId && existingSlot?.conversationId && String(existingSlot.conversationId) === String(conversationId)
    );
    const isSameCustomerName = Boolean(
        incomingCleanName &&
        existingSlot?.customerName &&
        normalizePersianText(incomingCleanName) === normalizePersianText(existingSlot.customerName) &&
        (existingSlot.history?.length > 0 || existingSlot.rawHistoryInput?.length > 0)
    );

    const isContinuationOfSameCustomer = isDeltaUpdate || isSameConversationId || isSameCustomerName;

    if (!isContinuationOfSameCustomer) {
        wipeCurrentSlotMemory(slotIdx);
    }

    const targetSlotObj = slots[slotIdx];
    if (conversationId) {
        targetSlotObj.conversationId = String(conversationId);
    }
    if (incomingCleanName) {
        targetSlotObj.customerName = incomingCleanName;
    }
    if (incomingFirstName) {
        targetSlotObj.customerFirstName = incomingFirstName;
    }

    // تشخیص خودکار جنسیت از روی نام کوچک (firstName) یا نام کامل
    const detectedGender = detectGenderFromFirstName(incomingFirstName || incomingCleanName);
    if (detectedGender) {
        targetSlotObj.customerGender = detectedGender;
    }

    if (source === 'dana_ticket') {
        targetSlotObj.interactionMode = 'ticket';
    } else if (source === 'gapify_chat') {
        targetSlotObj.interactionMode = 'chat';
    }

    if (Array.isArray(turns) && turns.length > 0) {
        targetSlotObj.extractedTurns = turns;
    }

    // اگر آپدیت تفاضلی (isDeltaUpdate) در ادامه چت همان کاربر است:
    if (isDeltaUpdate && Array.isArray(deltaTurns) && deltaTurns.length > 0) {
        const newCustomerMessages = [];
        deltaTurns.forEach(dt => {
            if (!dt || !dt.text) return;
            if (dt.role === 'پشتیبان' || dt.role === 'agent') {
                targetSlotObj.history.push({ role: 'model', parts: dt.text.trim() });
                targetSlotObj.hasPreviousAgentReplyInCRM = true;
            } else {
                newCustomerMessages.push(`کاربر: ${dt.text.trim()}`);
            }
        });
        if (newCustomerMessages.length > 0) {
            targetSlotObj.rawHistoryInput = newCustomerMessages.join("\n\n");
        } else if (text) {
            targetSlotObj.rawHistoryInput = text;
        }
    } else {
        const incomingText = text || '';
        if (incomingText) {
            targetSlotObj.rawHistoryInput = incomingText;
        }
    }

    activeSlotIndex = slotIdx;
    const tabButtons = document.querySelectorAll('.slot-tab');
    tabButtons.forEach(t => t.classList.remove('active'));
    if (tabButtons[slotIdx]) tabButtons[slotIdx].classList.add('active');

    // ابتدا فیلدهای صفحه (از جمله رادار صندلی ۱) را پر کن و سپس اسکنر کارتریج‌ها را اجرا نما
    loadSlotState(slotIdx);
    saveSlotsState();

    if (targetSlotObj.rawHistoryInput && isAutoThoughtEnabled) {
        triggerAutoIdeation(targetSlotObj, targetSlotObj.rawHistoryInput);
    }

    const cName = targetSlotObj.customerName ? ` (${targetSlotObj.customerName})` : '';
    const statusLabel = isContinuationOfSameCustomer ? 'به‌روزرسانی ادامه چت' : 'نشستن چت جدید';
    showToast(`📥 کاربر ${slotIdx + 1}${cName} — ${statusLabel}`);
}

function initApp() {
    try {
        initLiveLaptopClockWidget();

        const tabButtons = document.querySelectorAll('.slot-tab');
        const historyInput = document.getElementById('history-raw-input');
        const draftInput = document.getElementById('draft-input');
        const customerName = document.getElementById('customer-name-input');
        const customerGender = document.getElementById('customer-gender-select');
        const issueTagSelect = document.getElementById('issue-tag-select');
        const analyzeBtn = document.getElementById('btn-trigger-analysis');
        const modelSelect = document.getElementById('select-active-agent');
        const wipeSlotBtn = document.getElementById('btn-wipe-current-slot');

        const tabQuick = document.getElementById('tab-quick');
        const tabDetailed = document.getElementById('tab-detailed');
        const tabDiff = document.getElementById('tab-diff');

        const copyQuickBtn = document.getElementById('btn-copy-quick');
        const copyDetailedBtn = document.getElementById('btn-copy-detailed');
        const directInjectQuickBtn = document.getElementById('btn-direct-inject-quick');
        const directInjectDetailedBtn = document.getElementById('btn-direct-inject-detailed');
        const likeQuickBtn = document.getElementById('btn-like-quick');
        const likeDetailedBtn = document.getElementById('btn-like-detailed');
        const thumbsQuickBtn = document.getElementById('btn-thumbs-quick');
        const thumbsDetailedBtn = document.getElementById('btn-thumbs-detailed');
        const regenQuickBtn = document.getElementById('btn-regen-quick');
        const regenDetailedBtn = document.getElementById('btn-regen-detailed');
        const pivotQuickBtn = document.getElementById('btn-pivot-quick');
        const pivotDetailedBtn = document.getElementById('btn-pivot-detailed');

        const btnDeepRocket = document.getElementById('btn-deep-rocket');
        const archetypeBtns = document.querySelectorAll('.archetype-btn');
        const blackboardQuickBtn = document.getElementById('btn-blackboard-quick');
        const blackboardDetailedBtn = document.getElementById('btn-blackboard-detailed');

        const globalModeSwitch = document.getElementById('global-mode-switch');
        const headerBtnChat = globalModeSwitch?.querySelector('[data-mode="chat"]');
        const headerBtnTicket = globalModeSwitch?.querySelector('[data-mode="ticket"]');

        const btnOpenTM = document.getElementById('btn-open-time-machine');
        const btnCloseTM = document.getElementById('btn-close-tm');
        const tmModalBackdrop = document.getElementById('time-machine-modal');
        const tmSearchInput = document.getElementById('tm-search-input');

        const btnMicInput = document.getElementById('btn-mic-input');
        const btnVoiceEngineBrowser = document.getElementById('btn-voice-engine-browser');
        const btnVoiceEngineGemini = document.getElementById('btn-voice-engine-gemini');

        const checkAutoThought = document.getElementById('check-auto-thought');
        const btnAddManualCartridge = document.getElementById('btn-add-manual-cartridge');
        const manualCartridgePicker = document.getElementById('manual-cartridge-picker');
        const btnCopyGapifyTags = document.getElementById('btn-copy-gapify-tags');
        const badgeGapifyBase = document.getElementById('badge-gapify-base');
        const badgeGapifyMain = document.getElementById('badge-gapify-main');
        const badgeGapifySub = document.getElementById('badge-gapify-sub');

        const btnHeaderMenu = document.getElementById('btn-header-menu');
        const headerDropdownMenu = document.getElementById('header-dropdown-menu');
        const menuItemSyncGdocs = document.getElementById('menu-item-sync-gdocs');
        const menuItemIncidents = document.getElementById('menu-item-incidents');
        const menuItemDatabase = document.getElementById('menu-item-database');
        const menuItemToggleProxy = document.getElementById('menu-item-toggle-proxy');
        const menuItemConfigProxy = document.getElementById('menu-item-config-proxy');
        const menuItemCheckNet = document.getElementById('menu-item-check-net');

        const proxyModalBackdrop = document.getElementById('proxy-config-modal');
        const btnCloseProxyModal = document.getElementById('btn-close-proxy-modal');
        const inputCustomProxy = document.getElementById('input-custom-proxy');
        const btnSaveProxyConfig = document.getElementById('btn-save-proxy-config');
        const inputActiveApiKey = document.getElementById('input-active-api-key');
        const btnTestWorker = document.getElementById('btn-test-worker');
        const btnCopyWorkerCode = document.getElementById('btn-copy-worker-code');

        // ۱. ساخت پاپ‌آپ افزودن دستی کارتریج مجهز به کادر جستجوی آنی چسبان (Instant Search)
        if (manualCartridgePicker) {
            const searchHeaderHtml = `<input type="text" id="input-search-cartridge-picker" class="smoky-input" placeholder="🔍 جستجوی سریع کارتریج (مثلا: احراز، پایا، ممو...)" style="max-width:100%; width:100%; margin-bottom:5px; padding:6px 8px; font-size:10.5px; position:sticky; top:0; z-index:5; background:#0b0f19; border:1px solid #c084fc;">`;
            const itemsHtml = CARTRIDGE_ROUTING_TABLE.map(c =>
                `<button type="button" class="picker-item-btn" data-cid="${c.id}" data-search="${escapeHTML((c.label + ' ' + c.id + ' ' + (c.anchors || []).join(' ') + ' ' + (c.keywords || []).join(' ')).toLowerCase())}">
                    <span>${escapeHTML(c.label)}</span>
                    <span style="font-size:8.5px;color:#94a3b8;">${escapeHTML(c.type)}</span>
                </button>`
            ).join('');

            manualCartridgePicker.innerHTML = searchHeaderHtml + itemsHtml;

            const searchInputEl = manualCartridgePicker.querySelector('#input-search-cartridge-picker');
            const itemButtons = Array.from(manualCartridgePicker.querySelectorAll('.picker-item-btn'));

            const selectCartridgeFromPicker = (cid) => {
                const slot = getActiveSlot();
                if (!slot.lockedCartridges) slot.lockedCartridges = [];
                if (!slot.lockedCartridges.includes(cid)) slot.lockedCartridges.push(cid);
                slot.dismissedCartridges = (slot.dismissedCartridges || []).filter(x => x !== cid);
                runLocalCartridgeRouter(slot);
                saveSlotsState();
                manualCartridgePicker.classList.remove('show');
                showToast(`📌 کارتریج «${CARTRIDGE_BY_ID[cid]?.label || cid}» اضافه شد.`);
            };

            if (searchInputEl) {
                searchInputEl.addEventListener('click', (e) => e.stopPropagation());
                searchInputEl.addEventListener('input', () => {
                    const q = normalizePersianText(searchInputEl.value).toLowerCase();
                    itemButtons.forEach(btn => {
                        const haystack = normalizePersianText(btn.dataset.search || '').toLowerCase();
                        btn.style.display = (!q || haystack.includes(q)) ? 'flex' : 'none';
                    });
                });
                searchInputEl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        const firstVisible = itemButtons.find(btn => btn.style.display !== 'none');
                        if (firstVisible) {
                            selectCartridgeFromPicker(firstVisible.dataset.cid);
                        }
                    } else if (e.key === 'Escape') {
                        manualCartridgePicker.classList.remove('show');
                    }
                });
            }

            itemButtons.forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    selectCartridgeFromPicker(btn.dataset.cid);
                });
            });
        }

        btnAddManualCartridge?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!manualCartridgePicker) return;
            const isShowing = manualCartridgePicker.classList.toggle('show');
            if (isShowing) {
                const searchInputEl = manualCartridgePicker.querySelector('#input-search-cartridge-picker');
                const itemButtons = manualCartridgePicker.querySelectorAll('.picker-item-btn');
                itemButtons.forEach(btn => { btn.style.display = 'flex'; });
                if (searchInputEl) {
                    searchInputEl.value = '';
                    setTimeout(() => searchInputEl.focus(), 20);
                }
            }
        });

        document.addEventListener('click', (e) => {
            if (!manualCartridgePicker?.contains(e.target) && e.target !== btnAddManualCartridge) {
                manualCartridgePicker?.classList.remove('show');
            }
            if (!headerDropdownMenu?.contains(e.target) && e.target !== btnHeaderMenu) {
                headerDropdownMenu?.classList.remove('show');
            }
        });

        // ۲. دکمه‌های مینی رویدادهای زنده شیفت (LIVE_22, LIVE_23, LIVE_24)
        const bindLivePill = (btnId, liveCartId) => {
            const el = document.getElementById(btnId);
            el?.addEventListener('click', () => {
                if (activeLiveIncidentCartridges.has(liveCartId)) {
                    activeLiveIncidentCartridges.delete(liveCartId);
                    showToast(`💤 کارتریج رویداد زنده غیرفعال شد.`);
                } else {
                    activeLiveIncidentCartridges.add(liveCartId);
                    showToast(`🚨 کارتریج رویداد زنده «${CARTRIDGE_BY_ID[liveCartId]?.label || liveCartId}» فعال شد.`);
                }
                updateLiveIncidentPillsUI();
                runLocalCartridgeRouter(getActiveSlot());
                saveSlotsState();
            });
        };
        bindLivePill('btn-live-22', 'LIVE_22');
        bindLivePill('btn-live-23', 'LIVE_23');
        bindLivePill('btn-live-24', 'LIVE_24');

        // ۳. کپی تگ‌های ۳ لایه گپیفای
        const copyTextWithToast = async (txt, label) => {
            if (!txt || txt === '—') return;
            await navigator.clipboard.writeText(txt);
            showToast(`📋 ${label} کپی شد: ${txt}`);
        };
        badgeGapifyBase?.addEventListener('click', () => copyTextWithToast(getActiveSlot().gapifyTags?.base, 'تگ پایه'));
        badgeGapifyMain?.addEventListener('click', () => copyTextWithToast((getActiveSlot().gapifyTags?.main || []).join('، '), 'تگ اصلی'));
        badgeGapifySub?.addEventListener('click', () => copyTextWithToast((getActiveSlot().gapifyTags?.sub || []).join('، '), 'تگ فرعی'));
        btnCopyGapifyTags?.addEventListener('click', () => {
            const g = getActiveSlot().gapifyTags || { base: 'آموزش', main: [], sub: [] };
            const fullTagStr = `پایه: ${g.base} | اصلی: ${(g.main || []).join('، ')} | فرعی: ${(g.sub || []).join('، ')}`;
            copyTextWithToast(fullTagStr, 'تگ‌های ۳ لایه گپیفای');
        });

        // ۴. اتصال رویدادهای موتور صوتی
        btnVoiceEngineBrowser?.addEventListener('click', () => {
            if (isRecordingActive) stopGeminiAudioRecording();
            activeVoiceEngine = 'browser';
            updateVoiceEngineUI();
            saveSlotsState();
            showToast("🌐 موتور ویس: مرورگر (حفظ کامل پارت‌ها و بدون تکرار)");
        });

        btnVoiceEngineGemini?.addEventListener('click', () => {
            if (isRecordingActive) stopBrowserVoiceRecognition();
            activeVoiceEngine = 'gemini';
            updateVoiceEngineUI();
            saveSlotsState();
            showToast("⚡ موتور ویس: رمبلر جمنای (تبدیل پارت‌به‌پارت خودکار 16kHz)");
        });

        btnMicInput?.addEventListener('click', toggleVoiceRecognition);

        // ۵. سوییچ AI Router
        checkAutoThought?.addEventListener('change', () => {
            isAutoThoughtEnabled = checkAutoThought.checked;
            updateAutoThoughtToggleUI();
            saveSlotsState();
            if (isAutoThoughtEnabled) {
                triggerAutoIdeation(getActiveSlot(), historyInput?.value || '');
                showToast("⚡ مسیریاب کمکی هوش مصنوعی (AI Router) روشن شد.");
            } else {
                showToast("💤 AI Router خاموش شد (مسیریاب محلی صفر توکن همچنان فعال است).");
            }
        });

        // ۶. منوی سه نقطه هدر و سینک مستقیم Google Docs
        btnHeaderMenu?.addEventListener('click', (e) => {
            e.stopPropagation();
            headerDropdownMenu?.classList.toggle('show');
        });

        menuItemSyncGdocs?.addEventListener('click', () => {
            headerDropdownMenu?.classList.remove('show');
            if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
                chrome.tabs.create({ url: chrome.runtime.getURL("database.html?action=sync-gdocs") });
            } else {
                window.open("database.html?action=sync-gdocs", '_blank');
            }
        });

        menuItemIncidents?.addEventListener('click', () => {
            headerDropdownMenu?.classList.remove('show');
            if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
                chrome.tabs.create({ url: chrome.runtime.getURL("database.html?target=tab-incidents") });
            } else {
                window.open("database.html?target=tab-incidents", '_blank');
            }
        });

        menuItemDatabase?.addEventListener('click', () => {
            headerDropdownMenu?.classList.remove('show');
            if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
                chrome.tabs.create({ url: chrome.runtime.getURL('database.html') });
            } else {
                window.open('database.html', '_blank');
            }
        });

        menuItemToggleProxy?.addEventListener('click', () => {
            isProxyEnabled = !isProxyEnabled;
            updateProxyUI();
            saveSlotsState();
            showToast(isProxyEnabled ? "🛡️ ورکر پروکسی فعال شد." : "🌐 اتصال مستقیم گوگل فعال شد.");
        });

        menuItemConfigProxy?.addEventListener('click', () => {
            headerDropdownMenu?.classList.remove('show');
            if (inputCustomProxy) inputCustomProxy.value = customProxyUrl || "";
            if (inputActiveApiKey) inputActiveApiKey.value = "";
            const testResult = document.getElementById('label-worker-test-result');
            if (testResult) {
                testResult.textContent = 'آماده تست';
                testResult.style.color = '#94a3b8';
            }
            updateKeyDisplayUI();
            if (proxyModalBackdrop) {
                proxyModalBackdrop.style.display = 'flex';
                proxyModalBackdrop.classList.add('show');
            }
        });

        menuItemCheckNet?.addEventListener('click', () => {
            headerDropdownMenu?.classList.remove('show');
            testWorkerConnection();
        });

        const closeProxyModalFn = () => {
            if (proxyModalBackdrop) {
                proxyModalBackdrop.classList.remove('show');
                proxyModalBackdrop.style.display = 'none';
            }
        };

        btnCloseProxyModal?.addEventListener('click', closeProxyModalFn);
        proxyModalBackdrop?.addEventListener('click', (e) => {
            if (e.target === proxyModalBackdrop) closeProxyModalFn();
        });

        btnTestWorker?.addEventListener('click', testWorkerConnection);

        btnCopyWorkerCode?.addEventListener('click', () => {
            showToast("📋 کد ورکر در فایل worker.js در دسترس است.");
        });

        btnSaveProxyConfig?.addEventListener('click', () => {
            customProxyUrl = (inputCustomProxy?.value || "").trim() || CONFIG.WORKER_ENDPOINT;
            const newEnteredKey = (inputActiveApiKey?.value || "").trim();

            const toSave = { customProxyUrl: customProxyUrl };
            if (newEnteredKey && newEnteredKey.length > 15) {
                toSave[STORAGE_API_KEY_NAME] = newEnteredKey;
            }

            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.set(toSave, () => {
                    updateKeyDisplayUI();
                    closeProxyModalFn();
                    showToast("💾 تنظیمات ورکر و کلید ذخیره شد.");
                });
            } else {
                closeProxyModalFn();
            }
        });

        // ۷. کلید Tab روی کادرهای پاسخ برای باز کردن فوری تخته‌سیاه
        const bindTabToBlackboard = (boxEl, versionType) => {
            boxEl?.addEventListener('keydown', (e) => {
                if (e.key === 'Tab') {
                    e.preventDefault();
                    e.stopPropagation();
                    openBlackboardPortal(versionType);
                }
            });
        };
        bindTabToBlackboard(document.getElementById('output-quick'), 'quick');
        bindTabToBlackboard(document.getElementById('output-detailed'), 'detailed');

        // ۸. سوییچ لحن‌ها با حفظ ضمیر محترمانه «شما»
        archetypeBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                archetypeBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const archKey = btn.dataset.archetype;
                const targetSlotIdx = activeSlotIndex;
                const slot = getActiveSlot();
                slot.activeArchetype = archKey;
                saveSlotsState();

                const archInfo = ARCHETYPES[archKey];
                if (!archInfo) return;

                const baseTextToRewrite = slot.originalDetailedOutput || slot.lastDetailedOutput;
                const hasValidOutput = baseTextToRewrite &&
                    !baseTextToRewrite.startsWith("منتظر دریافت") &&
                    !baseTextToRewrite.startsWith("⏳") &&
                    !baseTextToRewrite.startsWith("❌");

                if (!hasValidOutput || slot.isStreaming) {
                    showToast(`🎯 لحن روی «${archInfo.label}» تنظیم شد.`);
                    return;
                }

                getActiveApiKey(async (apiKey) => {
                    if (!apiKey) {
                        showToast('⚠️ کلید API موجود نیست.');
                        return;
                    }

                    btn.textContent = '⏳...';
                    slot.isStreaming = true;
                    startSlotSafetyGuard(targetSlotIdx);
                    updateSlotTabsStatusUI();
                    btn.disabled = true;

                    const sysPrompt = `شما کارشناس پشتیبانی بیت‌پین هستید. در تمام لحن‌ها، مخاطب را منحصراً با ضمیر دوم‌شخص جمع محترمانه «شما» (می‌تونید، هستید، کنید، حسابتون) خطاب کنید و هرگز از ضمیر مفرد «تو»، کلمه «را» (به جای «رو»)، اموجی و ستاره مارک‌داون استفاده نکنید.`;
                    const fullPrompt = `🚨 [دستور بازنویسی با لحن ${archInfo.label}]:\n` +
                        `متن زیر را منحصراً طبق این قاعده بازنویسی کنید: ${archInfo.instruction}\n` +
                        `- خروجی را در دو بخش [کوتاه] و [تشریحی] ارائه دهید:\n\n` +
                        `متن پایه:\n${baseTextToRewrite}`;

                    const targetModel = slot.selectedModel || CONFIG.DEFAULT_MODEL;
                    const result = await executeResilientGeminiCall(apiKey, targetModel, sysPrompt, fullPrompt);

                    btn.disabled = false;
                    btn.textContent = archInfo.label;
                    unlockSlotUI(targetSlotIdx);

                    if (result.ok) {
                        const polishedText = sanitizeStreamData(result.text);
                        const { quickVersion, detailedVersion } = parseDoubleOutput(polishedText);
                        slot.lastQuickOutput = quickVersion;
                        slot.lastDetailedOutput = detailedVersion;

                        recordSlotRevision(slot, `لحن ${archInfo.label}`, '✨', detailedVersion, quickVersion);

                        if (activeSlotIndex === targetSlotIdx) {
                            const qBox = document.getElementById('output-quick');
                            const dBox = document.getElementById('output-detailed');
                            if (qBox) qBox.innerHTML = escapeHTML(quickVersion);
                            if (dBox) dBox.innerHTML = escapeHTML(detailedVersion);
                            updateDiffTabContent(slot);
                            renderHistoryList(slot);
                        }
                        saveSlotsState();
                        showToast(`✨ لحن به «${archInfo.label}» تغییر کرد.`);
                    } else {
                        displayApiErrorForSlot(targetSlotIdx, result.error);
                    }
                });
            });
        });

        // ۹. سوئیچ‌های تیکت/چت و موشک
        btnDeepRocket?.addEventListener('click', () => {
            const slot = getActiveSlot();
            slot.isRocketMode = !slot.isRocketMode;
            updateRocketUI(slot.isRocketMode);
            saveSlotsState();
            showToast(slot.isRocketMode ? "🚀 حالت موشک فعال شد." : "⚡ حالت استاندارد فعال شد.");
        });

        const toggleInteractionMode = (mode) => {
            const slot = getActiveSlot();
            if (slot.interactionMode === mode) return;
            slot.interactionMode = mode;
            slot.activeTab = (mode === 'chat') ? 'quick' : 'detailed';
            updateHeaderSwitchUI(mode);
            activateOutputTabUI(slot.activeTab);
            saveSlotsState();
            showToast(mode === 'ticket' ? "🎫 حالت تیکت فعال شد (نمایش تشریحی)." : "💬 حالت چت زنده فعال شد (نمایش کوتاه).");
        };

        headerBtnChat?.addEventListener('click', () => toggleInteractionMode('chat'));
        headerBtnTicket?.addEventListener('click', () => toggleInteractionMode('ticket'));

        // ۱۰. رادار تاریخچه و ایده خام (مجهز به اسکنر آنی ۲۵ کارتریج در لحظه تایپ و پیست)
        const triggerRadarRouterNow = () => {
            const slot = getActiveSlot();
            if (historyInput) slot.rawHistoryInput = historyInput.value;
            runLocalCartridgeRouter(slot, true);
            saveSlotsState();

            if (isAutoThoughtEnabled) {
                if (autoThoughtTimer) clearTimeout(autoThoughtTimer);
                autoThoughtTimer = setTimeout(() => {
                    triggerAutoIdeation(slot, historyInput.value);
                }, 750);
            }
        };

        historyInput?.addEventListener('input', triggerRadarRouterNow);
        historyInput?.addEventListener('change', triggerRadarRouterNow);
        historyInput?.addEventListener('paste', () => setTimeout(triggerRadarRouterNow, 25));

        const triggerDraftRouterNow = () => {
            const slot = getActiveSlot();
            if (draftInput) slot.draftInput = draftInput.value;
            runLocalCartridgeRouter(slot, true);
            saveSlotsState();

            if (!isUpdatingDraftProgrammatically && draftInput) {
                browserBaseCommittedText = draftInput.value.trim();
                browserSessionFinalText = "";
                browserSessionInterimText = "";
            }
        };

        draftInput?.addEventListener('input', triggerDraftRouterNow);
        draftInput?.addEventListener('change', triggerDraftRouterNow);
        draftInput?.addEventListener('paste', () => setTimeout(triggerDraftRouterNow, 25));

        draftInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                e.stopPropagation();
                toggleVoiceRecognition();
                return;
            }
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (analyzeBtn && !analyzeBtn.disabled) analyzeBtn.click();
            }
        });

        customerName?.addEventListener('input', () => {
            const slot = getActiveSlot();
            slot.customerName = customerName.value;
            const autoGender = detectGenderFromFirstName(customerName.value);
            if (autoGender && customerGender) {
                slot.customerGender = autoGender;
                customerGender.value = autoGender;
            }
            updateSlotTabsStatusUI();
            saveSlotsState();
        });

        customerGender?.addEventListener('change', () => {
            getActiveSlot().customerGender = customerGender.value;
            saveSlotsState();
        });

        modelSelect?.addEventListener('change', () => {
            const val = modelSelect.value;
            getActiveSlot().selectedModel = val;
            slots.forEach(s => { if (s) s.selectedModel = val; });
            saveSlotsState();
            showToast(`مدل روی ${val} تنظیم شد.`);
        });

        issueTagSelect?.addEventListener('change', () => {
            const slot = getActiveSlot();
            slot.ticketScope = issueTagSelect.value;
            runLocalCartridgeRouter(slot);
            saveSlotsState();
        });

        // ۱۱. جابجایی بین صندلی‌ها
        tabButtons.forEach((tab, index) => {
            tab.addEventListener('click', () => {
                if (isRecordingActive && activeVoiceEngine === 'browser') {
                    stopBrowserVoiceRecognition();
                }
                tabButtons.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                activeSlotIndex = index;
                loadSlotState(index);
            });
        });

        wipeSlotBtn?.addEventListener('click', () => {
            wipeCurrentSlotMemory(activeSlotIndex);
            showToast('🧹 حافظه این صندلی پاکسازی شد.');
        });

        analyzeBtn?.addEventListener('click', () => runCoreAnalysisEngine(false, ""));
        pivotQuickBtn?.addEventListener('click', runPivotDraftRewriteEngine);
        pivotDetailedBtn?.addEventListener('click', runPivotDraftRewriteEngine);

        // ۱۲. ماشین زمان، تخته‌سیاه و تزریق مستقیم (⚡)
        btnOpenTM?.addEventListener('click', () => {
            if (tmModalBackdrop) tmModalBackdrop.classList.add('show');
            if (tmSearchInput) tmSearchInput.value = "";
            renderTimeMachine();
        });
        btnCloseTM?.addEventListener('click', () => tmModalBackdrop?.classList.remove('show'));
        tmModalBackdrop?.addEventListener('click', (e) => {
            if (e.target === tmModalBackdrop) tmModalBackdrop.classList.remove('show');
        });
        tmSearchInput?.addEventListener('input', () => renderTimeMachine(tmSearchInput.value.trim()));

        blackboardQuickBtn?.addEventListener('click', () => openBlackboardPortal('quick'));
        blackboardDetailedBtn?.addEventListener('click', () => openBlackboardPortal('detailed'));
        directInjectQuickBtn?.addEventListener('click', () => triggerDirectChatInjection('quick'));
        directInjectDetailedBtn?.addEventListener('click', () => triggerDirectChatInjection('detailed'));

        tabQuick?.addEventListener('click', () => {
            getActiveSlot().activeTab = 'quick';
            activateOutputTabUI('quick');
            saveSlotsState();
        });

        tabDetailed?.addEventListener('click', () => {
            getActiveSlot().activeTab = 'detailed';
            activateOutputTabUI('detailed');
            saveSlotsState();
        });

        tabDiff?.addEventListener('click', () => {
            getActiveSlot().activeTab = 'diff';
            activateOutputTabUI('diff');
            saveSlotsState();
        });

        copyQuickBtn?.addEventListener('click', async () => {
            const p = document.getElementById('output-quick')?.textContent || "";
            if (p && !p.startsWith("منتظر دریافت") && !p.startsWith("⏳") && !p.startsWith("❌")) {
                await navigator.clipboard.writeText(p.replace(/\n+/g, '\n').trim());
                copyQuickBtn.classList.add('copied');
                showToast("📋 متن کوتاه کپی شد.");
                setTimeout(() => copyQuickBtn.classList.remove('copied'), 1200);
            } else {
                showToast("⚠️ متنی برای کپی وجود ندارد.");
            }
        });

        copyDetailedBtn?.addEventListener('click', async () => {
            const p = document.getElementById('output-detailed')?.textContent || "";
            if (p && !p.startsWith("منتظر دریافت") && !p.startsWith("⏳") && !p.startsWith("❌")) {
                await navigator.clipboard.writeText(p.replace(/\n+/g, '\n').trim());
                copyDetailedBtn.classList.add('copied');
                showToast("📋 متن تشریحی کپی شد.");
                setTimeout(() => copyDetailedBtn.classList.remove('copied'), 1200);
            } else {
                showToast("⚠️ متنی برای کپی وجود ندارد.");
            }
        });

        likeQuickBtn?.addEventListener('click', () => lilyTriggerLikeProcessor('output-quick', likeQuickBtn, '⚡ کوتاه'));
        likeDetailedBtn?.addEventListener('click', () => lilyTriggerLikeProcessor('output-detailed', likeDetailedBtn, '🔧 تشریحی'));
        thumbsQuickBtn?.addEventListener('click', () => lilyTriggerThumbsProcessor('output-quick', thumbsQuickBtn, '⚡ کوتاه'));
        thumbsDetailedBtn?.addEventListener('click', () => lilyTriggerThumbsProcessor('output-detailed', thumbsDetailedBtn, '🔧 تشریحی'));
        regenQuickBtn?.addEventListener('click', runRegenerateEngine);
        regenDetailedBtn?.addEventListener('click', runRegenerateEngine);

        // ۱۳. پل دریافت کانتکست چندکاناله از CRM
        let lastProcessedCrmTimestamp = 0;

        const handleIncomingCrmTransfer = (message, sender, sendResponse) => {
            if (!message) return;

            if (message.action === 'ACTIVATE_SLOT') {
                const slotNum = message.targetSlot ?? message.slotIndex ?? 1;
                let sIdx = (typeof slotNum === 'number' && slotNum >= 1 && slotNum <= 3) ? slotNum - 1 : Number(slotNum) || 0;
                if (sIdx < 0 || sIdx >= MAX_SLOTS) sIdx = 0;
                activeSlotIndex = sIdx;
                tabButtons.forEach(t => t.classList.remove('active'));
                if (tabButtons[sIdx]) tabButtons[sIdx].classList.add('active');
                loadSlotState(sIdx);
                if (sendResponse) sendResponse({ success: true, slotIndex: sIdx });
                return true;
            }

            if (message.action === 'UPDATE_RADAR_SLOT' || message.action === "TRANSFER_TO_USER_SLOT" || message.action === "INJECT_CRM_CHAT") {
                const payload = message.data || message;
                const msgTs = payload.timestamp || 0;
                if (msgTs && Math.abs(msgTs - lastProcessedCrmTimestamp) < 350) {
                    if (sendResponse) sendResponse({ success: true, deduplicated: true });
                    return true;
                }
                if (msgTs) lastProcessedCrmTimestamp = msgTs;

                const targetSlot = payload.targetSlot ?? payload.slotIndex ?? activeSlotIndex;
                const incomingText = payload.text || payload.rawText || payload.chatText || '';
                const lastName = payload.lastName || payload.customerName || '';

                setRadarContent(
                    targetSlot,
                    incomingText,
                    lastName,
                    payload.conversationId || null,
                    payload.turns || null,
                    payload.source || null,
                    {
                        firstName: payload.firstName || '',
                        isDeltaUpdate: Boolean(payload.isDeltaUpdate),
                        deltaTurns: payload.deltaTurns || null
                    }
                );

                if (sendResponse) sendResponse({ success: true, slotIndex: activeSlotIndex, targetSlot: activeSlotIndex + 1 });
                return true;
            }

            if (message.action === "syncEditedText") {
                const slot = getActiveSlot();
                slot.blackboardEditedQuick = message.quickText;
                slot.blackboardEditedDetailed = message.detailedText;
                slot.lastQuickOutput = message.quickText;
                slot.lastDetailedOutput = message.detailedText;

                recordSlotRevision(slot, 'ویرایش تخته‌سیاه', '📝', message.detailedText, message.quickText);

                const quickBox = document.getElementById('output-quick');
                const detailedBox = document.getElementById('output-detailed');
                if (quickBox) quickBox.innerHTML = escapeHTML(message.quickText);
                if (detailedBox) detailedBox.innerHTML = escapeHTML(message.detailedText);

                updateDiffTabContent(slot);
                saveSlotsState();
                renderHistoryList(slot);
                if (sendResponse) sendResponse({ success: true });
                return true;
            }
            return true;
        };

        if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
            chrome.runtime.onMessage.addListener(handleIncomingCrmTransfer);
        }
        if (typeof chrome !== 'undefined' && chrome.runtime?.onMessageExternal) {
            chrome.runtime.onMessageExternal.addListener(handleIncomingCrmTransfer);
        }

        if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
            chrome.storage.onChanged.addListener((changes, area) => {
                if (area === 'local') {
                    if (changes.activeLiveIncidentCartridges?.newValue) {
                        activeLiveIncidentCartridges = new Set(changes.activeLiveIncidentCartridges.newValue.map(resolveCanonicalCartridgeId));
                        updateLiveIncidentPillsUI();
                        runLocalCartridgeRouter(getActiveSlot());
                    }
                    if (changes.latestRadarPayload?.newValue) {
                        const payload = changes.latestRadarPayload.newValue;
                        if (payload.action === 'ACTIVATE_SLOT') {
                            handleIncomingCrmTransfer(payload, null, null);
                            return;
                        }
                        const msgTs = payload.timestamp || 0;
                        if (msgTs && Math.abs(msgTs - lastProcessedCrmTimestamp) < 350) return;
                        if (msgTs) lastProcessedCrmTimestamp = msgTs;

                        const slotNum = payload.targetSlot ?? payload.slotIndex ?? 1;
                        const txt = payload.text ?? payload.rawText ?? payload.chatText ?? '';
                        const name = payload.lastName ?? payload.customerName ?? '';
                        setRadarContent(
                            slotNum,
                            txt,
                            name,
                            payload.conversationId || null,
                            payload.turns || null,
                            payload.source || null,
                            {
                                firstName: payload.firstName || '',
                                isDeltaUpdate: Boolean(payload.isDeltaUpdate),
                                deltaTurns: payload.deltaTurns || null
                            }
                        );
                    }
                }
            });
        }

        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
            chrome.storage.local.get(['latestRadarPayload'], (res) => {
                if (res?.latestRadarPayload) {
                    const payload = res.latestRadarPayload;
                    if (payload.action === 'ACTIVATE_SLOT') {
                        handleIncomingCrmTransfer(payload, null, null);
                    } else {
                        const slotNum = payload.targetSlot ?? payload.slotIndex ?? 1;
                        const txt = payload.text ?? payload.rawText ?? payload.chatText ?? '';
                        const name = payload.lastName ?? payload.customerName ?? '';
                        setRadarContent(
                            slotNum,
                            txt,
                            name,
                            payload.conversationId || null,
                            payload.turns || null,
                            payload.source || null,
                            {
                                firstName: payload.firstName || '',
                                isDeltaUpdate: Boolean(payload.isDeltaUpdate),
                                deltaTurns: payload.deltaTurns || null
                            }
                        );
                    }
                    chrome.storage.local.remove(['latestRadarPayload']);
                }
            });
        }

        loadSlotsState(() => {
            loadSlotState(0);
            updateKeyDisplayUI();
        });

    } catch (criticalInitErr) {
        console.error("Critical error in initApp:", criticalInitErr);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
