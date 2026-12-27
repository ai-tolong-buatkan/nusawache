import { normalizeLocale, type SupportedLocale } from './index';

export type ErrorKind =
    | '400'
    | '401'
    | '403'
    | '404'
    | '405'
    | '408'
    | '413'
    | '419'
    | '422'
    | '429'
    | '500'
    | '502'
    | '503'
    | '504'
    | 'offline'
    | 'server_down'
    | 'timeout'
    | 'client_crash';

export interface ErrorEntry {
    title: string;
    body: string;
    badge: string;
}

export interface ErrorUiStrings {
    diagTitle: string;
    netLabel: string;
    srvLabel: string;
    dbLabel: string;
    timeLabel: string;
    connected: string;
    disconnected: string;
    unreachable: string;
    active: string;
    unknown: string;
    checking: string;
    checkNow: string;
    reloadPage: string;
    reconnectNow: string;
    goBack: string;
    backHome: string;
    openDashboard: string;
    signIn: string;
    viewPreviousOffline: string;
    autoReloadLabel: string;
    detailsSummary: string;
    quickNavAria: string;
    featuresLink: string;
    contactLink: string;
    recoveredBadge: string;
    recoveredTitle: string;
    recoveredBody: string;
    recheckIn: string;
    waitRetry: string;
    dbDownTitle: string;
    dbDownBody: string;
    pathLabel: string;
    statusLabel: string;
    detailLabel: string;
    entries: Record<ErrorKind, ErrorEntry>;
}

const ID: ErrorUiStrings = {
    diagTitle: 'Status Sistem Langsung',
    netLabel: 'Koneksi perangkat',
    srvLabel: 'Server Nusawache',
    dbLabel: 'Database MySQL',
    timeLabel: 'Pemeriksaan terakhir',
    connected: 'Terhubung',
    disconnected: 'Terputus',
    unreachable: 'Tidak merespons',
    active: 'Aktif',
    unknown: 'Belum diketahui',
    checking: 'Memeriksa...',
    checkNow: 'Periksa Status Sekarang',
    reloadPage: 'Muat Ulang Halaman',
    reconnectNow: 'Coba Hubungkan Ulang',
    goBack: 'Halaman Sebelumnya',
    backHome: 'Kembali ke Beranda',
    openDashboard: 'Buka Dashboard',
    signIn: 'Masuk ke Akun',
    viewPreviousOffline: 'Tutup & lihat tampilan terakhir',
    autoReloadLabel: 'Muat ulang otomatis saat layanan pulih',
    detailsSummary: 'Rincian teknis',
    quickNavAria: 'Navigasi pemulihan',
    featuresLink: 'Fitur',
    contactLink: 'Kontak & FAQ',
    recoveredBadge: 'Layanan kembali aktif',
    recoveredTitle: 'Koneksi sudah pulih',
    recoveredBody: 'Server dan database sudah merespons normal. Anda dapat melanjutkan aktivitas seperti semula.',
    recheckIn: 'Memeriksa ulang otomatis dalam {{seconds}} dtk...',
    waitRetry: 'Coba lagi dalam {{seconds}} dtk',
    dbDownTitle: 'Database sedang tidak terhubung',
    dbDownBody:
        'Server Nusawache aktif, tetapi koneksi ke database MySQL terputus. Halaman akan memantau ulang secara otomatis.',
    pathLabel: 'Alamat',
    statusLabel: 'Status',
    detailLabel: 'Pesan',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'Permintaan tidak valid',
            body: 'Data atau parameter alamat yang dikirim tidak dapat dipahami server. Periksa kembali lalu ulangi.',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'Perlu masuk ke akun',
            body: 'Sesi Anda belum aktif untuk membuka halaman ini. Silakan masuk terlebih dahulu dengan akun toko atau Google.',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'Akses ditolak',
            body: 'Peran akun Anda saat ini tidak memiliki izin untuk membuka halaman atau menjalankan tindakan tersebut.',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'Halaman tidak ditemukan',
            body: 'Tautan yang Anda buka tidak tersedia, sudah dipindahkan, atau salah ketik.',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'Metode tidak diizinkan',
            body: 'Alamat ini tidak mendukung metode permintaan yang dikirim. Buka halaman langsung dari tautan menu.',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'Waktu permintaan habis',
            body: 'Permintaan melewati batas waktu tunggu server. Periksa koneksi lalu coba kirim kembali.',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'Ukuran berkas terlalu besar',
            body: 'Berkas CSV atau foto bukti melebihi batas unggahan. Perkecil ukurannya lalu unggah ulang.',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'Sesi halaman berakhir',
            body: 'Token keamanan halaman sudah kedaluwarsa karena terlalu lama diam. Muat ulang halaman lalu ulangi tindakan Anda.',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'Data belum dapat diproses',
            body: 'Ada kolom atau format data yang belum sesuai aturan. Periksa masukan Anda lalu kirim ulang.',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'Terlalu banyak permintaan',
            body: 'Batas percobaan sementara telah tercapai untuk menjaga kestabilan server. Tunggu sebentar sebelum mencoba lagi.',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'Terjadi gangguan di server',
            body: 'Server gagal menyelesaikan permintaan ini. Pantau status layanan secara langsung di panel samping.',
        },
        '502': {
            badge: 'HTTP 502',
            title: 'Gerbang server bermasalah',
            body: 'Perantara jaringan belum menerima respons yang sah dari server Nusawache.',
        },
        '503': {
            badge: 'HTTP 503',
            title: 'Layanan sedang tidak tersedia',
            body: 'Server mungkin sedang dalam pemeliharaan atau database terputus. Halaman akan memantau pemulihan otomatis.',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'Batas waktu gerbang habis',
            body: 'Server tidak merespons tepat waktu. Status koneksi dipantau ulang secara langsung.',
        },
        offline: {
            badge: 'Perangkat offline',
            title: 'Koneksi internet terputus',
            body: 'Perangkat Anda sedang tidak terhubung ke jaringan. Sambungkan kembali Wi-Fi atau data seluler untuk melanjutkan.',
        },
        server_down: {
            badge: 'Server tidak merespons',
            title: 'Server Nusawache sedang mati atau tidak terjangkau',
            body: 'Perangkat Anda terhubung ke jaringan, tetapi server aplikasi tidak merespons. Sistem terus memeriksa ketersediaan secara langsung.',
        },
        timeout: {
            badge: 'Koneksi habis waktu',
            title: 'Server terlalu lama merespons',
            body: 'Pemeriksaan ke server melewati batas waktu. Coba hubungkan ulang atau tunggu pemeriksaan otomatis berikutnya.',
        },
        client_crash: {
            badge: 'Gangguan tampilan',
            title: 'Tampilan halaman mengalami kendala',
            body: 'Terjadi kesalahan saat merender halaman di browser. Muat ulang halaman untuk memulihkan sesi.',
        },
    },
};

const EN: ErrorUiStrings = {
    diagTitle: 'Live System Status',
    netLabel: 'Device connection',
    srvLabel: 'Nusawache server',
    dbLabel: 'MySQL database',
    timeLabel: 'Last checked',
    connected: 'Connected',
    disconnected: 'Disconnected',
    unreachable: 'Unreachable',
    active: 'Active',
    unknown: 'Unknown',
    checking: 'Checking...',
    checkNow: 'Check Status Now',
    reloadPage: 'Reload Page',
    reconnectNow: 'Reconnect Now',
    goBack: 'Go Back',
    backHome: 'Back to Home',
    openDashboard: 'Open Dashboard',
    signIn: 'Sign in',
    viewPreviousOffline: 'Dismiss & view last screen',
    autoReloadLabel: 'Reload automatically when service recovers',
    detailsSummary: 'Technical details',
    quickNavAria: 'Recovery navigation',
    featuresLink: 'Features',
    contactLink: 'Contact & FAQ',
    recoveredBadge: 'Service recovered',
    recoveredTitle: 'Connection restored',
    recoveredBody: 'The server and database are responding normally. You can continue working.',
    recheckIn: 'Rechecking automatically in {{seconds}}s...',
    waitRetry: 'Retry in {{seconds}}s',
    dbDownTitle: 'Database is disconnected',
    dbDownBody:
        'The Nusawache server is running, but the MySQL database connection is unavailable. Monitoring live below.',
    pathLabel: 'Path',
    statusLabel: 'Status',
    detailLabel: 'Message',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'Bad request',
            body: 'The server could not understand the submitted data or address. Review and try again.',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'Sign in required',
            body: 'Your session is not active for this page. Please sign in with your store or Google account.',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'Access denied',
            body: 'Your current account role does not have permission to view this page or run this action.',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'Page not found',
            body: 'The link you opened is unavailable, moved, or mistyped.',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'Method not allowed',
            body: 'This address does not accept that request method. Open the page directly from the menu.',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'Request timed out',
            body: 'The request exceeded the server timeout. Check your connection and try again.',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'File too large',
            body: 'The CSV or evidence image exceeds the upload limit. Reduce the file size and re-upload.',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'Session expired',
            body: 'Your page security token expired after inactivity. Refresh the page and submit again.',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'Unable to process request',
            body: 'Some fields do not match the expected format. Review your input and resubmit.',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'Too many requests',
            body: 'A temporary rate limit was reached to protect server stability. Wait before trying again.',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'Internal server error',
            body: 'The server failed to complete this request. Check live service health on the side panel.',
        },
        '502': {
            badge: 'HTTP 502',
            title: 'Bad gateway',
            body: 'The network gateway did not receive a valid response from the Nusawache server.',
        },
        '503': {
            badge: 'HTTP 503',
            title: 'Service unavailable',
            body: 'The server may be under maintenance or the database may be disconnected. Checking live for recovery.',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'Gateway timeout',
            body: 'The server did not answer in time. Availability is being monitored live.',
        },
        offline: {
            badge: 'Device offline',
            title: 'Internet connection lost',
            body: 'Your device is not connected to a network. Reconnect Wi-Fi or mobile data to continue.',
        },
        server_down: {
            badge: 'Server unreachable',
            title: 'Nusawache server is stopped or unreachable',
            body: 'Your device is online, but the application server is not responding. Checking availability live.',
        },
        timeout: {
            badge: 'Connection timed out',
            title: 'The server took too long to respond',
            body: 'The probe timed out waiting for a reply. Reconnect now or wait for the next check.',
        },
        client_crash: {
            badge: 'Display error',
            title: 'This view ran into a problem',
            body: 'An unexpected error occurred while rendering this page in your browser. Reload to recover.',
        },
    },
};

const AR: ErrorUiStrings = {
    diagTitle: 'حالة النظام المباشرة',
    netLabel: 'اتصال الجهاز',
    srvLabel: 'خادم Nusawache',
    dbLabel: 'قاعدة بيانات MySQL',
    timeLabel: 'آخر فحص',
    connected: 'متصل',
    disconnected: 'غير متصل',
    unreachable: 'لا يستجيب',
    active: 'نشط',
    unknown: 'غير معروف',
    checking: 'جارٍ الفحص...',
    checkNow: 'إعادة الفحص الآن',
    reloadPage: 'إعادة تحميل الصفحة',
    reconnectNow: 'إعادة الاتصال الآن',
    goBack: 'الصفحة السابقة',
    backHome: 'العودة إلى الرئيسية',
    openDashboard: 'فتح لوحة التحكم',
    signIn: 'تسجيل الدخول',
    viewPreviousOffline: 'إغلاق وعرض الشاشة السابقة',
    autoReloadLabel: 'إعادة التحميل تلقائياً عند عودة الخدمة',
    detailsSummary: 'التفاصيل التقنية',
    quickNavAria: 'تنقل الاستعادة',
    featuresLink: 'الميزات',
    contactLink: 'التواصل والأسئلة',
    recoveredBadge: 'عادت الخدمة للعمل',
    recoveredTitle: 'تمت استعادة الاتصال',
    recoveredBody: 'الخادم وقاعدة البيانات يعملان بشكل طبيعي. يمكنك المتابعة الآن.',
    recheckIn: 'إعادة الفحص تلقائياً خلال {{seconds}} ثانية...',
    waitRetry: 'أعد المحاولة خلال {{seconds}} ث',
    dbDownTitle: 'قاعدة البيانات غير متصلة',
    dbDownBody: 'خادم Nusawache نشط، لكن الاتصال بقاعدة بيانات MySQL منقطع. تتم المراقبة مباشرة.',
    pathLabel: 'المسار',
    statusLabel: 'الحالة',
    detailLabel: 'الرسالة',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'الطلب غير صالح',
            body: 'لم يتمكن الخادم من فهم البيانات أو الرابط المرسل. تحقق ثم أعد المحاولة.',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'يجب تسجيل الدخول',
            body: 'جلستك غير نشطة لهذه الصفحة. سجّل الدخول بحساب متجرك أو Google أولاً.',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'الوصول مرفوض',
            body: 'لا يملك دور حسابك الحالي صلاحية فتح هذه الصفحة أو تنفيذ هذا الإجراء.',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'الصفحة غير موجودة',
            body: 'الرابط الذي فتحته غير متاح أو تم نقله أو كُتب بشكل خاطئ.',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'طريقة الطلب غير مسموحة',
            body: 'هذا المسار لا يدعم نوع الطلب المرسل. افتح الصفحة من القائمة مباشرة.',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'انتهت مهلة الطلب',
            body: 'تجاوز الطلب مهلة انتظار الخادم. تحقق من الاتصال وأعد المحاولة.',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'حجم الملف كبير جداً',
            body: 'يتجاوز ملف CSV أو صورة الإثبات الحد المسموح به. قلّص الحجم وأعد الرفع.',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'انتهت صلاحية الجلسة',
            body: 'انتهى رمز الأمان بعد فترة خمول. حدّث الصفحة ثم أعد الإرسال.',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'تعذّر معالجة البيانات',
            body: 'بعض الحقول غير مطابقة للصيغة المطلوبة. راجع المدخلات وأعد الإرسال.',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'طلبات كثيرة جداً',
            body: 'تم بلوغ الحد المؤقت لحماية استقرار الخادم. انتظر قليلاً قبل المحاولة مجدداً.',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'خطأ داخلي في الخادم',
            body: 'فشل الخادم في إتمام الطلب. تابع حالة الخدمة مباشرة في اللوحة الجانبية.',
        },
        '502': {
            badge: 'HTTP 502',
            title: 'بوابة غير صالحة',
            body: 'لم تتلقَّ بوابة الشبكة استجابة صحيحة من خادم Nusawache.',
        },
        '503': {
            badge: 'HTTP 503',
            title: 'الخدمة غير متاحة حالياً',
            body: 'قد يكون الخادم قيد الصيانة أو انقطع الاتصال بقاعدة البيانات. نراقب الاستعادة مباشرة.',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'انتهت مهلة البوابة',
            body: 'لم يرد الخادم في الوقت المحدد. نراقب التوافر تلقائياً.',
        },
        offline: {
            badge: 'الجهاز غير متصل',
            title: 'انقطع الاتصال بالإنترنت',
            body: 'جهازك غير متصل بالشبكة. أعد توصيل Wi-Fi أو بيانات الجوال للمتابعة.',
        },
        server_down: {
            badge: 'الخادم لا يستجيب',
            title: 'خادم Nusawache متوقف أو غير متاح',
            body: 'جهازك متصل بالشبكة، لكن خادم التطبيق لا يستجيب. يتم الفحص مباشرة.',
        },
        timeout: {
            badge: 'انتهت المهلة',
            title: 'استغرق الخادم وقتاً طويلاً للرد',
            body: 'انتهت مهلة الاتصال بالخادم. أعد الاتصال الآن أو انتظر الفحص التلقائي.',
        },
        client_crash: {
            badge: 'خلل في العرض',
            title: 'حدث خطأ أثناء عرض الصفحة',
            body: 'حدث عطل غير متوقع في المتصفح. أعد تحميل الصفحة لاستعادة الجلسة.',
        },
    },
};

const ZH: ErrorUiStrings = {
    diagTitle: '实时系统状态',
    netLabel: '设备网络',
    srvLabel: 'Nusawache 服务器',
    dbLabel: 'MySQL 数据库',
    timeLabel: '上次检测',
    connected: '已连接',
    disconnected: '已断开',
    unreachable: '无响应',
    active: '运行中',
    unknown: '未知',
    checking: '检测中...',
    checkNow: '立即检测状态',
    reloadPage: '重新加载页面',
    reconnectNow: '立即重连',
    goBack: '返回上一页',
    backHome: '返回首页',
    openDashboard: '打开控制台',
    signIn: '登录账户',
    viewPreviousOffline: '关闭并查看上一画面',
    autoReloadLabel: '服务恢复后自动刷新',
    detailsSummary: '技术详情',
    quickNavAria: '恢复导航',
    featuresLink: '功能',
    contactLink: '联系与 FAQ',
    recoveredBadge: '服务已恢复',
    recoveredTitle: '连接已恢复',
    recoveredBody: '服务器和数据库已恢复正常响应，您可以继续操作。',
    recheckIn: '{{seconds}} 秒后自动重新检测...',
    waitRetry: '{{seconds}} 秒后重试',
    dbDownTitle: '数据库未连接',
    dbDownBody: 'Nusawache 服务器正在运行，但 MySQL 数据库连接已断开，正在实时监测。',
    pathLabel: '路径',
    statusLabel: '状态',
    detailLabel: '信息',
    entries: {
        '400': { badge: 'HTTP 400', title: '请求无效', body: '服务器无法识别提交的数据或地址，请检查后重试。' },
        '401': { badge: 'HTTP 401', title: '需要登录', body: '访问此页面需要先登录您的店铺或 Google 账户。' },
        '403': { badge: 'HTTP 403', title: '无访问权限', body: '您当前的账户角色没有权限查看此页面或执行该操作。' },
        '404': { badge: 'HTTP 404', title: '页面未找到', body: '您访问的链接不可用、已移动或地址有误。' },
        '405': {
            badge: 'HTTP 405',
            title: '不支持的请求方法',
            body: '此地址不支持当前请求方法，请从菜单直接打开页面。',
        },
        '408': { badge: 'HTTP 408', title: '请求超时', body: '请求超过服务器等待时间，请检查网络后重试。' },
        '413': { badge: 'HTTP 413', title: '文件过大', body: '上传的 CSV 或凭证图片超过限制，请缩小后重新上传。' },
        '419': {
            badge: 'HTTP 419',
            title: '页面会话已过期',
            body: '页面安全令牌因长时间未操作已失效，请刷新后重新提交。',
        },
        '422': { badge: 'HTTP 422', title: '无法处理数据', body: '部分字段格式不符合要求，请核对后重新提交。' },
        '429': { badge: 'HTTP 429', title: '请求过于频繁', body: '已触发临时限流以保障服务器稳定，请稍后再试。' },
        '500': { badge: 'HTTP 500', title: '服务器内部错误', body: '服务器未能完成此请求，可在右侧查看实时系统状态。' },
        '502': { badge: 'HTTP 502', title: '网关错误', body: '网关未能收到 Nusawache 服务器的有效响应。' },
        '503': {
            badge: 'HTTP 503',
            title: '服务暂不可用',
            body: '服务器可能正在维护或数据库断开，正在实时监测恢复情况。',
        },
        '504': { badge: 'HTTP 504', title: '网关超时', body: '服务器未能及时响应，系统正在自动监测。' },
        offline: {
            badge: '设备离线',
            title: '网络连接已断开',
            body: '您的设备当前未联网，请重新连接 Wi-Fi 或移动数据。',
        },
        server_down: {
            badge: '服务器无响应',
            title: 'Nusawache 服务器已停止或不可达',
            body: '您的设备已联网，但应用服务器无响应，正在实时检测恢复状态。',
        },
        timeout: { badge: '连接超时', title: '服务器响应过慢', body: '连接探测超时，请立即重连或等待自动重检。' },
        client_crash: {
            badge: '界面异常',
            title: '页面渲染出现问题',
            body: '浏览器在渲染该页面时发生意外错误，请刷新页面恢复。',
        },
    },
};

const HI: ErrorUiStrings = {
    diagTitle: 'लाइव सिस्टम स्थिति',
    netLabel: 'डिवाइस कनेक्शन',
    srvLabel: 'Nusawache सर्वर',
    dbLabel: 'MySQL डेटाबेस',
    timeLabel: 'अंतिम जांच',
    connected: 'जुड़ा है',
    disconnected: 'टूटा है',
    unreachable: 'जवाब नहीं',
    active: 'सक्रिय',
    unknown: 'अज्ञात',
    checking: 'जांच हो रही है...',
    checkNow: 'अभी स्थिति जांचें',
    reloadPage: 'पेज रीलोड करें',
    reconnectNow: 'फिर से कनेक्ट करें',
    goBack: 'पिछला पेज',
    backHome: 'होम पर लौटें',
    openDashboard: 'डैशबोर्ड खोलें',
    signIn: 'साइन इन करें',
    viewPreviousOffline: 'बंद करें और पिछली स्क्रीन देखें',
    autoReloadLabel: 'सेवा बहाल होते ही अपने आप रीलोड करें',
    detailsSummary: 'तकनीकी विवरण',
    quickNavAria: 'रिकवरी नेविगेशन',
    featuresLink: 'सुविधाएँ',
    contactLink: 'संपर्क और FAQ',
    recoveredBadge: 'सेवा बहाल',
    recoveredTitle: 'कनेक्शन फिर जुड़ गया',
    recoveredBody: 'सर्वर और डेटाबेस सामान्य रूप से जवाब दे रहे हैं। अब आप आगे बढ़ सकते हैं।',
    recheckIn: '{{seconds}} सेकंड में फिर जांच होगी...',
    waitRetry: '{{seconds}} सेकंड बाद प्रयास करें',
    dbDownTitle: 'डेटाबेस जुड़ा नहीं है',
    dbDownBody: 'Nusawache सर्वर चल रहा है, लेकिन MySQL डेटाबेस कनेक्शन टूट गया है। लाइव जांच जारी है।',
    pathLabel: 'पता',
    statusLabel: 'स्थिति',
    detailLabel: 'संदेश',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'अनुरोध मान्य नहीं है',
            body: 'भेजे गए डेटा या लिंक को सर्वर समझ नहीं पाया। जांच कर फिर प्रयास करें।',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'लॉग इन आवश्यक है',
            body: 'इस पेज को खोलने के लिए अपने स्टोर या Google खाते से लॉग इन करें।',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'पहुंच अस्वीकृत',
            body: 'आपकी वर्तमान भूमिका को इस पेज या कार्रवाई की अनुमति नहीं है।',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'पेज नहीं मिला',
            body: 'आपने जो लिंक खोला है वह उपलब्ध नहीं है या स्थानांतरित हो चुका है।',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'विधि अनुमत नहीं है',
            body: 'यह पता इस अनुरोध विधि को स्वीकार नहीं करता। मेनू से पेज खोलें।',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'अनुरोध का समय समाप्त',
            body: 'अनुरोध ने सर्वर की प्रतीक्षा सीमा पार कर दी। फिर से प्रयास करें।',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'फ़ाइल बहुत बड़ी है',
            body: 'CSV या प्रमाण फ़ोटो अपलोड सीमा से बड़ी है। आकार कम करके फिर अपलोड करें।',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'सत्र समाप्त हो गया',
            body: 'सुरक्षा टोकन की समय सीमा समाप्त हो गई है। पेज रीफ्रेश कर फिर भेजें।',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'डेटा प्रोसेस नहीं हो सका',
            body: 'कुछ फ़ील्ड सही प्रारूप में नहीं हैं। जांच कर दोबारा भेजें।',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'बहुत अधिक अनुरोध',
            body: 'सर्वर स्थिरता के लिए अस्थायी सीमा लग गई है। थोड़ी देर बाद प्रयास करें।',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'सर्वर में त्रुटि',
            body: 'सर्वर इस अनुरोध को पूरा नहीं कर सका। दाईं ओर लाइव स्थिति देखें।',
        },
        '502': { badge: 'HTTP 502', title: 'बैड गेटवे', body: 'गेटवे को Nusawache सर्वर से मान्य जवाब नहीं मिला।' },
        '503': {
            badge: 'HTTP 503',
            title: 'सेवा अभी उपलब्ध नहीं है',
            body: 'सर्वर रखरखाव में हो सकता है या डेटाबेस टूटा हो सकता है। लाइव जांच जारी है।',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'गेटवे टाइमआउट',
            body: 'सर्वर ने समय पर जवाब नहीं दिया। उपलब्धता लाइव जांची जा रही है।',
        },
        offline: {
            badge: 'डिवाइस ऑफ़लाइन',
            title: 'इंटरनेट कनेक्शन टूट गया',
            body: 'आपका डिवाइस नेटवर्क से जुड़ा नहीं है। Wi-Fi या मोबाइल डेटा फिर से चालू करें।',
        },
        server_down: {
            badge: 'सर्वर से जवाब नहीं',
            title: 'Nusawache सर्वर बंद या अनुपलब्ध है',
            body: 'आपका डिवाइस ऑनलाइन है, पर सर्वर जवाब नहीं दे रहा है। लाइव स्थिति जांची जा रही है।',
        },
        timeout: {
            badge: 'कनेक्शन टाइमआउट',
            title: 'सर्वर ने बहुत देर से जवाब दिया',
            body: 'जांच का समय समाप्त हो गया। अभी पुनः कनेक्ट करें या अगली जांच की प्रतीक्षा करें।',
        },
        client_crash: {
            badge: 'डिस्प्ले त्रुटि',
            title: 'पेज दिखाने में समस्या आई',
            body: 'ब्राउज़र में पेज रेंडर करते समय त्रुटि हुई। ठीक करने के लिए पेज रीलोड करें।',
        },
    },
};

const ES: ErrorUiStrings = {
    diagTitle: 'Estado del sistema en vivo',
    netLabel: 'Conexión del dispositivo',
    srvLabel: 'Servidor Nusawache',
    dbLabel: 'Base de datos MySQL',
    timeLabel: 'Última comprobación',
    connected: 'Conectado',
    disconnected: 'Desconectado',
    unreachable: 'Sin respuesta',
    active: 'Activo',
    unknown: 'Desconocido',
    checking: 'Comprobando...',
    checkNow: 'Comprobar estado ahora',
    reloadPage: 'Recargar página',
    reconnectNow: 'Reconectar ahora',
    goBack: 'Volver',
    backHome: 'Volver al inicio',
    openDashboard: 'Abrir panel',
    signIn: 'Iniciar sesión',
    viewPreviousOffline: 'Cerrar y ver pantalla anterior',
    autoReloadLabel: 'Recargar automáticamente cuando el servicio vuelva',
    detailsSummary: 'Detalles técnicos',
    quickNavAria: 'Navegación de recuperación',
    featuresLink: 'Funciones',
    contactLink: 'Contacto y FAQ',
    recoveredBadge: 'Servicio recuperado',
    recoveredTitle: 'Conexión restablecida',
    recoveredBody: 'El servidor y la base de datos responden con normalidad.',
    recheckIn: 'Comprobando de nuevo en {{seconds}} s...',
    waitRetry: 'Reintentar en {{seconds}} s',
    dbDownTitle: 'Base de datos desconectada',
    dbDownBody: 'El servidor está activo, pero MySQL no responde. Monitoreando en vivo.',
    pathLabel: 'Ruta',
    statusLabel: 'Estado',
    detailLabel: 'Mensaje',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'Solicitud no válida',
            body: 'El servidor no pudo interpretar los datos o la dirección enviada.',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'Inicio de sesión requerido',
            body: 'Inicia sesión con tu tienda o cuenta Google para abrir esta página.',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'Acceso denegado',
            body: 'Tu rol actual no tiene permiso para ver esta página o ejecutar la acción.',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'Página no encontrada',
            body: 'El enlace que abriste no está disponible o fue movido.',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'Método no permitido',
            body: 'Esta ruta no acepta ese método. Abre la página desde el menú.',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'Tiempo de espera agotado',
            body: 'La solicitud tardó demasiado. Comprueba tu conexión e inténtalo de nuevo.',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'Archivo demasiado grande',
            body: 'El CSV o imagen supera el límite permitido. Reduce su tamaño y vuelve a subirlo.',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'Sesión expirada',
            body: 'El token de seguridad caducó por inactividad. Recarga la página y reenvía.',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'No se pudo procesar',
            body: 'Algunos campos no cumplen el formato esperado. Revísalos e inténtalo de nuevo.',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'Demasiadas solicitudes',
            body: 'Se alcanzó el límite temporal para proteger el servidor. Espera unos segundos.',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'Error interno del servidor',
            body: 'El servidor no pudo completar la solicitud. Revisa el estado en vivo.',
        },
        '502': {
            badge: 'HTTP 502',
            title: 'Puerta de enlace incorrecta',
            body: 'La red no recibió una respuesta válida del servidor de Nusawache.',
        },
        '503': {
            badge: 'HTTP 503',
            title: 'Servicio no disponible',
            body: 'El servidor puede estar en mantenimiento o sin base de datos. Monitoreando recuperación.',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'Tiempo agotado de puerta de enlace',
            body: 'El servidor no respondió a tiempo. Se monitorea en vivo.',
        },
        offline: {
            badge: 'Sin conexión',
            title: 'Conexión a internet perdida',
            body: 'Tu dispositivo no está conectado a ninguna red. Reconecta Wi-Fi o datos móviles.',
        },
        server_down: {
            badge: 'Servidor sin respuesta',
            title: 'El servidor de Nusawache está detenido o inaccesible',
            body: 'Tienes conexión, pero el servidor no responde. Comprobando en vivo.',
        },
        timeout: {
            badge: 'Conexión agotada',
            title: 'El servidor tardó demasiado',
            body: 'La comprobación expiró. Reconecta ahora o espera el siguiente intento.',
        },
        client_crash: {
            badge: 'Error de interfaz',
            title: 'Esta pantalla tuvo un problema',
            body: 'Ocurrió un error inesperado al mostrar la página. Recarga para recuperar.',
        },
    },
};

const FR: ErrorUiStrings = {
    diagTitle: 'État du système en direct',
    netLabel: 'Connexion de l’appareil',
    srvLabel: 'Serveur Nusawache',
    dbLabel: 'Base de données MySQL',
    timeLabel: 'Dernière vérification',
    connected: 'Connecté',
    disconnected: 'Déconnecté',
    unreachable: 'Inaccessible',
    active: 'Actif',
    unknown: 'Inconnu',
    checking: 'Vérification...',
    checkNow: 'Vérifier maintenant',
    reloadPage: 'Recharger la page',
    reconnectNow: 'Reconnecter',
    goBack: 'Retour',
    backHome: 'Retour à l’accueil',
    openDashboard: 'Ouvrir le tableau de bord',
    signIn: 'Se connecter',
    viewPreviousOffline: 'Fermer et revoir l’écran précédent',
    autoReloadLabel: 'Recharger automatiquement dès le retour du service',
    detailsSummary: 'Détails techniques',
    quickNavAria: 'Navigation de secours',
    featuresLink: 'Fonctionnalités',
    contactLink: 'Contact & FAQ',
    recoveredBadge: 'Service rétabli',
    recoveredTitle: 'Connexion retrouvée',
    recoveredBody: 'Le serveur et la base de données répondent normalement.',
    recheckIn: 'Nouvelle vérification dans {{seconds}} s...',
    waitRetry: 'Réessayer dans {{seconds}} s',
    dbDownTitle: 'Base de données déconnectée',
    dbDownBody: 'Le serveur est actif, mais MySQL ne répond pas. Surveillance en direct.',
    pathLabel: 'Chemin',
    statusLabel: 'Statut',
    detailLabel: 'Message',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'Requête invalide',
            body: 'Le serveur n’a pas compris les données ou l’adresse envoyée.',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'Connexion requise',
            body: 'Connectez-vous avec votre boutique ou compte Google pour ouvrir cette page.',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'Accès refusé',
            body: 'Votre rôle actuel ne permet pas d’ouvrir cette page ou d’exécuter cette action.',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'Page introuvable',
            body: 'Le lien ouvert n’est pas disponible ou a été déplacé.',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'Méthode non autorisée',
            body: 'Cette adresse n’accepte pas ce type de requête. Ouvrez-la depuis le menu.',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'Délai dépassé',
            body: 'La requête a expiré. Vérifiez votre connexion et réessayez.',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'Fichier trop volumineux',
            body: 'Le CSV ou l’image dépasse la taille autorisée. Réduisez le fichier et renvoyez.',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'Session expirée',
            body: 'Le jeton de sécurité a expiré. Rechargez la page et renvoyez.',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'Traitement impossible',
            body: 'Certains champs sont incomplets ou mal formatés. Vérifiez puis renvoyez.',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'Trop de requêtes',
            body: 'Une limite temporaire protège le serveur. Patientez quelques secondes.',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'Erreur interne du serveur',
            body: 'Le serveur n’a pas pu traiter la demande. Suivez l’état en direct.',
        },
        '502': {
            badge: 'HTTP 502',
            title: 'Passerelle invalide',
            body: 'La passerelle n’a pas reçu de réponse valide de Nusawache.',
        },
        '503': {
            badge: 'HTTP 503',
            title: 'Service indisponible',
            body: 'Maintenance en cours ou base de données déconnectée. Surveillance en direct.',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'Délai passerelle dépassé',
            body: 'Le serveur n’a pas répondu à temps. Surveillance automatique.',
        },
        offline: {
            badge: 'Appareil hors ligne',
            title: 'Connexion internet interrompue',
            body: 'Reconnectez le Wi-Fi ou les données mobiles pour continuer.',
        },
        server_down: {
            badge: 'Serveur inaccessible',
            title: 'Le serveur Nusawache ne répond pas',
            body: 'Votre appareil est connecté, mais le serveur semble arrêté. Vérification en direct.',
        },
        timeout: {
            badge: 'Délai dépassé',
            title: 'Le serveur met trop de temps à répondre',
            body: 'La vérification a expiré. Reconnectez ou attendez le prochain contrôle.',
        },
        client_crash: {
            badge: 'Erreur d’affichage',
            title: 'Un problème est survenu',
            body: 'Une erreur inattendue s’est produite dans le navigateur. Rechargez la page.',
        },
    },
};

const PT: ErrorUiStrings = {
    diagTitle: 'Status do sistema ao vivo',
    netLabel: 'Conexão do dispositivo',
    srvLabel: 'Servidor Nusawache',
    dbLabel: 'Banco de dados MySQL',
    timeLabel: 'Última verificação',
    connected: 'Conectado',
    disconnected: 'Desconectado',
    unreachable: 'Sem resposta',
    active: 'Ativo',
    unknown: 'Desconhecido',
    checking: 'Verificando...',
    checkNow: 'Verificar agora',
    reloadPage: 'Recarregar página',
    reconnectNow: 'Reconectar agora',
    goBack: 'Voltar',
    backHome: 'Voltar ao início',
    openDashboard: 'Abrir painel',
    signIn: 'Entrar',
    viewPreviousOffline: 'Fechar e ver tela anterior',
    autoReloadLabel: 'Recarregar automaticamente quando o serviço voltar',
    detailsSummary: 'Detalhes técnicos',
    quickNavAria: 'Navegação de recuperação',
    featuresLink: 'Recursos',
    contactLink: 'Contato e FAQ',
    recoveredBadge: 'Serviço recuperado',
    recoveredTitle: 'Conexão restabelecida',
    recoveredBody: 'O servidor e o banco de dados voltaram a responder normalmente.',
    recheckIn: 'Verificando novamente em {{seconds}} s...',
    waitRetry: 'Tentar em {{seconds}} s',
    dbDownTitle: 'Banco de dados desconectado',
    dbDownBody: 'O servidor está ativo, mas o MySQL não responde. Monitorando ao vivo.',
    pathLabel: 'Caminho',
    statusLabel: 'Status',
    detailLabel: 'Mensagem',
    entries: {
        '400': {
            badge: 'HTTP 400',
            title: 'Solicitação inválida',
            body: 'O servidor não entendeu os dados ou o endereço enviado.',
        },
        '401': {
            badge: 'HTTP 401',
            title: 'Login necessário',
            body: 'Entre com sua loja ou conta Google para abrir esta página.',
        },
        '403': {
            badge: 'HTTP 403',
            title: 'Acesso negado',
            body: 'Seu perfil atual não tem permissão para ver esta página ou executar esta ação.',
        },
        '404': {
            badge: 'HTTP 404',
            title: 'Página não encontrada',
            body: 'O link aberto não está disponível ou foi movido.',
        },
        '405': {
            badge: 'HTTP 405',
            title: 'Método não permitido',
            body: 'Este endereço não aceita esse método. Abra a página pelo menu.',
        },
        '408': {
            badge: 'HTTP 408',
            title: 'Tempo esgotado',
            body: 'A solicitação demorou demais. Verifique a conexão e tente novamente.',
        },
        '413': {
            badge: 'HTTP 413',
            title: 'Arquivo muito grande',
            body: 'O CSV ou imagem ultrapassa o limite. Reduza o tamanho e envie novamente.',
        },
        '419': {
            badge: 'HTTP 419',
            title: 'Sessão expirada',
            body: 'O token de segurança expirou. Recarregue a página e envie novamente.',
        },
        '422': {
            badge: 'HTTP 422',
            title: 'Não foi possível processar',
            body: 'Alguns campos estão em formato inválido. Revise e reenvie.',
        },
        '429': {
            badge: 'HTTP 429',
            title: 'Muitas solicitações',
            body: 'Um limite temporário protege o servidor. Aguarde alguns segundos.',
        },
        '500': {
            badge: 'HTTP 500',
            title: 'Erro interno do servidor',
            body: 'O servidor não concluiu a solicitação. Acompanhe o status ao vivo.',
        },
        '502': {
            badge: 'HTTP 502',
            title: 'Gateway inválido',
            body: 'A rede não recebeu resposta válida do servidor Nusawache.',
        },
        '503': {
            badge: 'HTTP 503',
            title: 'Serviço indisponível',
            body: 'Manutenção ou queda do banco de dados. Monitorando recuperação.',
        },
        '504': {
            badge: 'HTTP 504',
            title: 'Tempo esgotado do gateway',
            body: 'O servidor não respondeu a tempo. Monitorando automaticamente.',
        },
        offline: {
            badge: 'Dispositivo offline',
            title: 'Conexão com a internet perdida',
            body: 'Reconecte o Wi-Fi ou os dados móveis para continuar.',
        },
        server_down: {
            badge: 'Servidor sem resposta',
            title: 'O servidor Nusawache não responde',
            body: 'Seu dispositivo está conectado, mas o servidor parece parado. Verificando ao vivo.',
        },
        timeout: {
            badge: 'Conexão expirada',
            title: 'O servidor demorou para responder',
            body: 'A verificação expirou. Reconecte agora ou aguarde o próximo ciclo.',
        },
        client_crash: {
            badge: 'Erro de exibição',
            title: 'Ocorreu um erro nesta tela',
            body: 'Um erro inesperado ocorreu no navegador. Recarregue a página.',
        },
    },
};

const ALL_ERROR_COPY: Record<SupportedLocale, ErrorUiStrings> = {
    id: ID,
    en: EN,
    ar: AR,
    zh: ZH,
    hi: HI,
    es: ES,
    fr: FR,
    pt: PT,
};

export function getErrorCopy(locale?: string | null): ErrorUiStrings {
    return ALL_ERROR_COPY[normalizeLocale(locale)] ?? ID;
}

export function resolveErrorKind(status?: number | null, fallback: ErrorKind = '500'): ErrorKind {
    const code = String(status ?? '');
    if (code in ID.entries) {
        return code as ErrorKind;
    }
    if (status && status >= 500) return '500';
    if (status && status >= 400) return '400';
    return fallback;
}
